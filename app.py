import csv
import os
import sqlite3
import time
from contextlib import closing, contextmanager
from functools import lru_cache
import numpy as np
import uvicorn
from fastapi import FastAPI, HTTPException, Depends, Query
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field
from starlette.middleware.gzip import GZipMiddleware
import config as c
import sources as src
from model import historical
from model import storm, statuses, profiles, train, risk, choose

import weather as weather_mod
app = FastAPI()
app.add_middleware(GZipMiddleware, minimum_size=1000)
app.get('/api/weather')(weather_mod.weather)
app.mount('/static',StaticFiles(directory=c.ROOT/'static'),name='static')


@app.middleware('http')
async def security_headers(request, call_next):
    response = await call_next(request)
    response.headers['X-Content-Type-Options'] = 'nosniff'
    response.headers['Referrer-Policy'] = 'strict-origin-when-cross-origin'
    return response


@app.get('/')
def home():
    return FileResponse(c.ROOT/'static/index.html',headers={'Cache-Control':'no-cache'})


def reports_enabled():
    return os.getenv('NGAPMAP_ENABLE_REPORTS', '0') == '1'


@contextmanager
def database():
    try:
        with closing(sqlite3.connect(c.DB)) as db:
            db.execute('''CREATE TABLE IF NOT EXISTS session_reports(
            session TEXT,
            scenario INTEGER, seed INTEGER, minute INTEGER, zone INTEGER,
            device TEXT, flooded INTEGER, created_at INTEGER DEFAULT 0,
            PRIMARY KEY(session,scenario,seed,minute,zone,device))''')
            if not any(row[1]=='created_at' for row in db.execute('PRAGMA table_info(session_reports)')):
                db.execute('ALTER TABLE session_reports ADD COLUMN created_at INTEGER DEFAULT 0')
            yield db
    except sqlite3.Error as exc:
        raise HTTPException(503, 'Cơ sở dữ liệu tạm thời không khả dụng') from exc


@lru_cache(maxsize=12)
def demo(scenario,seed):
    if scenario>=11:
        rain,depth=historical(scenario-11,seed)
        return np.tile(rain,(len(c.ZONES),1)),depth,profiles(train(1,seed))
    _,_,rain,depth = storm(scenario,seed,c.TRAIN)
    return rain,depth,profiles(train(scenario,seed))


def validate(scenario,seed,minute):
    if (scenario not in c.SCENARIOS and scenario-11 not in range(len(src.events))) or not 0 <= seed <= c.MAX_SEED:
        raise HTTPException(422,'Kịch bản hoặc seed không hợp lệ')
    rain,depth,ps = demo(scenario,seed)
    if not 0 <= minute < rain.shape[1]:
        raise HTTPException(422,'Phút ngoài trận mô phỏng')
    return rain,depth,ps


class Report(BaseModel):
    model_config = ConfigDict(extra='forbid',strict=True)
    scenario: int
    seed: int
    minute: int
    zone: int = Field(ge=0,lt=len(c.ZONES))
    flooded: bool
    session: str = Field(pattern=r'^[a-f0-9]{32}$')
    device: str = Field(pattern=r'^[a-f0-9]{32}$')


@app.post('/api/reports')
def report(body:Report):
    if not reports_enabled():
        raise HTTPException(403, 'Chức năng gửi phản ánh đang tắt trên bản công khai')
    validate(body.scenario,body.seed,body.minute)
    with database() as db, db:
        now=int(time.time())
        db.execute('INSERT OR REPLACE INTO session_reports VALUES (?,?,?,?,?,?,?,?)',
                   (body.session,body.scenario,body.seed,body.minute,body.zone,body.device,body.flooded,now))
        db.execute('DELETE FROM session_reports WHERE created_at > 0 AND created_at < ?',
                   (now-c.REPORT_RETENTION_SECONDS,))
        excess=db.execute('SELECT COUNT(*) FROM session_reports').fetchone()[0]-c.MAX_REPORT_ROWS
        if excess>0:
            db.execute('''DELETE FROM session_reports WHERE rowid IN (
                SELECT rowid FROM session_reports ORDER BY created_at ASC, rowid ASC LIMIT ?)''',(excess,))
    return {'ok':True}


def series(values):
    return [round(float(v),6) if np.isfinite(v) else None for v in values]


def frames_for(scenario, seed, session, minute=None):
    rain, depth, ps = validate(scenario, seed, minute or 0)
    n = rain.shape[1] if minute is None else minute+1
    rows = []
    if reports_enabled():
        with database() as db:
            rows = db.execute('''SELECT zone,minute,device,flooded FROM session_reports
                WHERE session=? AND scenario=? AND seed=? AND minute<?
                AND (created_at = 0 OR created_at >= ?) ORDER BY minute''',
                (session,scenario,seed,n,int(time.time())-c.REPORT_RETENTION_SECONDS)).fetchall()
    frames = [dict(minute=t,rain=v,zones=[]) for t,v in enumerate(series(rain[0,:n]))]
    for z,(name,x,y) in enumerate(c.ZONES):
        r,w,p = rain[z,:n],depth[z,:n],ps[z]
        votes = [{} for _ in range(n)]
        for area,t,device,flooded in rows:
            if area==z:
                for box in votes[t:t+c.REPORT_TTL]:
                    box[device] = bool(flooded)
        forecast = risk(r,p.theta,p.lag)
        last_rain = update = None
        for t,info in enumerate(statuses(w,[list(v.values()) for v in votes])):
            if not np.isfinite(r[t]) and info['data']!='Mâu thuẫn':
                info['data']='Không có dữ liệu'
            if r[t]>0:
                last_rain=t
            if np.isfinite(w[t]):
                update=t
            valid = info['data']=='Bình thường'
            level = int(np.searchsorted(c.CUTS,forecast[t].max(),side='right')) if valid else -1
            frames[t]['zones'].append(dict(**info,name=name,x=x,y=y,minute=update,
                indices=forecast[t].tolist() if valid else None,retreat=p.retreat,
                dry=None if last_rain in (None,t) else t-last_rain-1,
                risk=level,low=p.low,votes=len(votes[t])))
    return frames


def milestones(frames,z):
    # Chỉ chọn các khung đã dự báo xong. Lịch trình diễn không đi vào mô hình.
    def find(start,condition):
        return next(i for i in range(start,len(frames)) if condition(i,frames[i]))
    try:
        rain = find(0, lambda i,f: (f['rain'] or 0)>0)
        warning = find(rain+1, lambda i,f: f['zones'][z]['risk']==2)
        switch = find(warning+1,lambda i,f: not f['routes'][0]['blocked'] and f['routes'][0]['score'] is not None
                      and frames[i-1]['routes'][0]['score'] is not None
                      and f['routes'][0]['score']>frames[i-1]['routes'][0]['score'])
        flood = find(switch+1,lambda i,f: f['zones'][z]['state']=='Đang ngập' and f['routes'][0]['blocked'])
        stopped = find(flood+1,lambda i,f: f['rain']==0 and f['zones'][z]['state']=='Đang ngập')
        clear = find(stopped+1,lambda i,f: f['zones'][z]['state']=='Đã rút')
        return [rain,warning,switch,flood,stopped,clear]
    except StopIteration:
        return []


@app.get('/api/replay')
def replay(scenario:int,seed:int,destination:int=Query(0,ge=0,lt=len(c.DESTINATIONS)),session:str=Query(pattern='^[a-f0-9]{32}$')):
    frames=frames_for(scenario,seed,session)
    routes=c.DESTINATIONS[destination]['paths']
    for f in frames:
        f.update(choose(f['zones'],routes))
        for zone in f['zones']:
            del zone['indices']
        for route in f['routes']:
            del route['path']
    story = milestones(frames,c.STORY_ZONE) if destination==0 and (scenario,seed)==(c.STORY_SCENARIO,c.STORY_SEED) else []
    return JSONResponse(dict(scenario=scenario,seed=seed,end=len(frames)-1,frames=frames,
                             destination=destination,paths=[r[3] for r in routes],focus=c.STORY_ZONE,story=story))


def snapshot(scenario:int,seed:int,minute:int,session:str=Query(pattern='^[a-f0-9]{32}$')):
    frames=frames_for(scenario,seed,session,minute)
    rain,depth,_=demo(scenario,seed)
    return dict(scenario=scenario,seed=seed,minute=minute,end=rain.shape[1]-1,zones=frames[-1]['zones'],
                rain=series(rain[0,:minute+1]),depth=[series(w[:minute+1]) for w in depth])


@app.get('/api/state')
def state(data=Depends(snapshot)):
    return dict(**data,**choose(data['zones']))


@app.get('/api/routes')
def routes(data=Depends(snapshot)):
    return choose(data['zones'])


@app.get('/api/health')
def health():
    data='ok' if (len(src.points),len(src.events),len(src.history))==(6,5,44) else 'error'
    try:
        src.hanoi_rows('diem_ngap')
    except (OSError, ValueError):
        data='error'
    cache=weather_mod.cache_status()
    enabled=reports_enabled()
    readable=None
    try:
        if c.DB.exists():
            with closing(sqlite3.connect(f'{c.DB.as_uri()}?mode=ro', uri=True, timeout=0.5)) as db:
                db.execute('SELECT 1 FROM sqlite_master LIMIT 1').fetchone()
            readable=True
    except (OSError, sqlite3.Error):
        readable=False
    status='ok'
    for name in src.HANOI_FILES:
        if name=='diem_ngap':
            continue
        try:
            src.hanoi_rows(name)
        except (OSError, ValueError):
            status='degraded'
    if not cache['present'] or cache['stale'] or (enabled and readable is False):
        status='degraded'
    if data=='error':
        status='error'
    return JSONResponse(dict(status=status,data=data,weatherCache=cache,
                             reports=dict(enabled=enabled,dbReadable=readable)),
                        status_code=503 if status=='error' else 200)


@app.get('/api/settings')
def settings():
    return dict(reportsEnabled=reports_enabled(),storyScenario=c.STORY_SCENARIO,storySeed=c.STORY_SEED,stepSeconds=c.STEP_SECONDS,
                flood=c.FLOOD, horizon=c.H, scenarios=c.SCENARIOS,seed=c.DEMO_SEED,minute=c.DEMO_MINUTE,maxSeed=c.MAX_SEED,
                levels=c.LEVELS,points=c.POINTS,penalty=c.PENALTY, events=src.events,locations=src.points,records=src.records,destinations=[d['name'] for d in c.DESTINATIONS])


@app.get('/api/sources')
def sources():
    try:
        latest=max((r['ngay'] for r in src.hanoi_rows('diem_ngap') if r['loai']=='ngap'),default=None)
    except (OSError,ValueError):
        latest=None
    return dict(history=src.history,measured=src.measured,limits=src.limits,comparison=src.comparison,
                historyLatest=latest)


@app.get('/api/history')
def hanoi_history(summary: bool = False):
    try:
        if not summary:
            return {name: src.hanoi_rows(name) for name in src.HANOI_FILES}
        dates = {}
        for row in src.hanoi_rows('diem_ngap'):
            if row['loai'] == 'ngap' and row['ten_duong']:
                dates.setdefault(row['ten_duong'], set()).add(row['ngay'])
        return {name: dict(count=len(days), latest=max(days)) for name, days in dates.items()}
    except ValueError as exc:
        raise HTTPException(500, str(exc)) from exc
    except OSError as exc:
        raise HTTPException(500, 'Không đọc được tệp lịch sử Hà Nội') from exc


@app.get('/api/results')
def results():
    path = c.RESULTS/'tong_hop.csv'
    if not path.exists():
        return []
    with path.open(encoding='utf-8-sig') as f:
        return list(csv.DictReader(f))


if __name__=='__main__':
    uvicorn.run(app,host=c.HOST,port=int(os.getenv('PORT', c.PORT)))

