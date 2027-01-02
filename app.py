import csv
import hashlib
import hmac
import io
import json
import os
import secrets
import sqlite3
import threading
import time
from typing import Literal
from urllib.parse import urlsplit
from contextlib import closing, contextmanager
from functools import lru_cache
import numpy as np
import uvicorn
from fastapi import APIRouter, FastAPI, HTTPException, Depends, Path, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.exception_handlers import request_validation_exception_handler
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


def require_reports(response:Response):
    if not reports_enabled():
        raise HTTPException(403,'Chức năng gửi phản ánh đang tắt trên bản công khai')
    response.headers['Cache-Control']='no-store'


reports_api=APIRouter(dependencies=[Depends(require_reports)])


def migrate(db):
    with db:
        db.execute('BEGIN IMMEDIATE')
        if db.execute('PRAGMA user_version').fetchone()[0]!=0:
            return
        columns={row[1] for row in db.execute('PRAGMA table_info(session_reports)')}
        db.execute('''CREATE TABLE session_reports_v1(
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            session TEXT NOT NULL, scenario INTEGER NOT NULL, seed INTEGER NOT NULL,
            minute INTEGER NOT NULL, zone INTEGER NOT NULL, device TEXT NOT NULL,
            flooded INTEGER NOT NULL CHECK(flooded IN (0,1)),
            water_level TEXT CHECK(water_level IS NULL OR water_level IN ('duoi_mat_ca','den_mat_ca','tren_mat_ca','chua_ro')),
            review_status TEXT NOT NULL DEFAULT 'pending' CHECK(review_status IN ('pending','verified','rejected')),
            created_at INTEGER NOT NULL DEFAULT 0,
            UNIQUE(session,scenario,seed,minute,zone,device))''')
        if columns:
            fields='session,scenario,seed,minute,zone,device,flooded'
            for field in ('created_at','water_level'):
                if field in columns:
                    fields+=','+field
            if columns!=set(fields.split(',')):
                raise sqlite3.DatabaseError('Lược đồ phản ánh không hỗ trợ')
            db.execute(f'INSERT INTO session_reports_v1({fields}) SELECT {fields} FROM session_reports ORDER BY rowid')
            db.execute('DROP TABLE session_reports')
        db.execute('ALTER TABLE session_reports_v1 RENAME TO session_reports')
        db.execute('''CREATE TABLE config_versions(
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            kind TEXT NOT NULL CHECK(kind IN ('point','station','threshold')),
            entity_key TEXT NOT NULL, version INTEGER NOT NULL CHECK(version>=1),
            payload_json TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 0 CHECK(active IN (0,1)),
            created_at INTEGER NOT NULL, UNIQUE(kind,entity_key,version))''')
        db.execute('''CREATE UNIQUE INDEX IF NOT EXISTS idx_config_one_active
                      ON config_versions(kind,entity_key) WHERE active=1''')
        db.execute('''CREATE TABLE forecast_logs(
            id INTEGER PRIMARY KEY AUTOINCREMENT, issued_at INTEGER NOT NULL,
            scenario INTEGER NOT NULL, seed INTEGER NOT NULL, event TEXT, minute INTEGER NOT NULL,
            zone INTEGER NOT NULL, destination INTEGER NOT NULL DEFAULT 0,
            config_version_id INTEGER REFERENCES config_versions(id) ON DELETE RESTRICT,
            theta REAL NOT NULL CHECK(theta>0), horizon INTEGER NOT NULL CHECK(horizon IN (15,30)),
            risk_level INTEGER NOT NULL CHECK(risk_level IN (-1,0,1,2)),
            high INTEGER NOT NULL CHECK(high IN (0,1)), snapshot_json TEXT NOT NULL)''')
        for action in ('update','delete'):
            db.execute(f"""CREATE TRIGGER trg_forecast_no_{action} BEFORE {action} ON forecast_logs
                          BEGIN SELECT RAISE(ABORT, 'forecast_logs is immutable'); END""")
        db.execute('''CREATE TABLE admin_audit_logs(
            id INTEGER PRIMARY KEY AUTOINCREMENT, actor TEXT NOT NULL, action TEXT NOT NULL,
            report_id INTEGER REFERENCES session_reports(id) ON DELETE SET NULL,
            config_version_id INTEGER REFERENCES config_versions(id) ON DELETE SET NULL,
            before_json TEXT, after_json TEXT, reason TEXT, created_at INTEGER NOT NULL)''')
        db.execute('PRAGMA user_version=1')


@contextmanager
def database():
    try:
        with closing(sqlite3.connect(c.DB)) as db:
            db.execute('PRAGMA foreign_keys=ON')
            db.execute('PRAGMA recursive_triggers=ON')
            version=db.execute('PRAGMA user_version').fetchone()[0]
            if version==0:
                migrate(db)
            elif version!=1:
                raise sqlite3.DatabaseError('Phiên bản cơ sở dữ liệu không hỗ trợ')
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


class RoomStart(BaseModel):
    model_config = ConfigDict(extra='forbid',strict=True)
    scenario: int
    seed: int
    minute: int


class RoomJoin(BaseModel):
    model_config = ConfigDict(extra='forbid',strict=True)
    inviteCode: str = Field(min_length=1,max_length=128)


rooms={}
rooms_by_session={}
member_tokens={}
room_lock=threading.Lock()


def drop_room(room):
    del rooms[room['room_id']]
    del rooms_by_session[room['session']]
    for key in room['members']:
        del member_tokens[key]


@contextmanager
def room_access(request):
    token=request.cookies.get(c.ROOM_COOKIE,'')
    key=hashlib.sha256(token.encode()).hexdigest()
    with room_lock:
        now=int(time.time())
        for room in list(rooms.values()):
            if now>=room['expires_at']:
                drop_room(room)
        yield now,key,rooms.get(member_tokens.get(key))


def remove_member(room,key):
    del room['members'][key]
    del member_tokens[key]
    if not room['members']:
        drop_room(room)


def add_member(room,request,response):
    token=secrets.token_urlsafe(32)
    key=hashlib.sha256(token.encode()).hexdigest()
    room_id=room['room_id']
    room['members'][key]=hashlib.sha256(f'{room_id}:{key}'.encode()).hexdigest()[:32]
    member_tokens[key]=room_id
    response.set_cookie(c.ROOM_COOKIE,token,httponly=True,samesite='lax',path='/',
                        secure=request.url.scheme=='https')
    return key


def room_info(room,key,now):
    host=key==room['host']
    info=dict(inRoom=True,roomId=room['room_id'],session=room['session'],roomExpiresAt=room['expires_at'],
              scenario=room['scenario'],seed=room['seed'],minute=room['minute'],isHost=host,
              memberCount=len(room['members']),maxMembers=c.ROOM_MAX_MEMBERS,
              memberDevice='***'+room['members'][key][-6:])
    if host and now<room['invite_expires_at']:
        info.update(inviteCode=room['invite_code'],inviteExpiresAt=room['invite_expires_at'])
    return info


@reports_api.post('/api/rooms')
def create_room(body:RoomStart,request:Request,response:Response):
    validate(body.scenario,body.seed,body.minute)
    with room_access(request) as (now,key,current):
        if len(rooms)>=c.ROOM_MAX_ROOMS:
            raise HTTPException(503,'Đã đạt giới hạn phòng thử')
        room_id=secrets.token_hex(8)
        session=secrets.token_hex(16)
        room=dict(**body.model_dump(),room_id=room_id,session=session,members={},
                  invite_code=secrets.token_urlsafe(16),invite_expires_at=now+c.ROOM_INVITE_TTL_SECONDS,
                  expires_at=now+c.ROOM_TTL_SECONDS)
        if current:
            remove_member(current,key)
        rooms[room_id]=room
        rooms_by_session[session]=room_id
        room['host']=add_member(room,request,response)
        return room_info(room,room['host'],now)


@reports_api.post('/api/rooms/join')
def join_room(body:RoomJoin,request:Request,response:Response):
    if request.query_params:
        raise HTTPException(422,'Chỉ nhận mã mời trong nội dung POST')
    code=body.inviteCode.encode()
    with room_access(request) as (now,key,current):
        room=next((r for r in rooms.values() if hmac.compare_digest(r['invite_code'].encode(),code)),None)
        if room is None or now>=room['invite_expires_at']:
            raise HTTPException(404,'Mã mời không hợp lệ hoặc đã hết hạn')
        if current is not room:
            if len(room['members'])>=c.ROOM_MAX_MEMBERS:
                raise HTTPException(409,'Phòng thử đã đầy')
            if current:
                remove_member(current,key)
            key=add_member(room,request,response)
        return room_info(room,key,now)


@reports_api.get('/api/rooms/current')
def current_room(request:Request):
    with room_access(request) as (now,key,room):
        return room_info(room,key,now) if room else {'inRoom':False}


@reports_api.post('/api/rooms/leave')
def leave_room(request:Request,response:Response):
    with room_access(request) as (_,key,room):
        if room:
            remove_member(room,key)
    response.delete_cookie(c.ROOM_COOKIE,path='/',httponly=True,samesite='lax',secure=request.url.scheme=='https')
    return {'ok':True}


class Report(RoomStart):
    zone: int = Field(ge=0,lt=len(c.ZONES))
    flooded: bool
    session: str = Field(pattern=r'^[a-f0-9]{32}$')
    device: str = Field(pattern=r'^[a-f0-9]{32}$')
    water_level: Literal['duoi_mat_ca','den_mat_ca','tren_mat_ca','chua_ro'] | None = None


@reports_api.post('/api/reports')
def report(body:Report,request:Request):
    validate(body.scenario,body.seed,body.minute)
    with room_access(request) as (_,key,room):
        device=body.device
        if body.session in rooms_by_session:
            if not room or room['room_id']!=rooms_by_session[body.session]:
                raise HTTPException(403,'Cần là thành viên của phòng thử này')
            device=room['members'][key]
    with database() as db, db:
        now=int(time.time())
        db.execute('''INSERT INTO session_reports
                   (session,scenario,seed,minute,zone,device,flooded,created_at,water_level)
                   VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(session,scenario,seed,minute,zone,device)
                   DO UPDATE SET flooded=excluded.flooded,water_level=excluded.water_level,
                                 created_at=excluded.created_at''',
                   (body.session,body.scenario,body.seed,body.minute,body.zone,device,body.flooded,now,body.water_level))
        db.execute('DELETE FROM session_reports WHERE created_at > 0 AND created_at < ?',
                   (now-c.REPORT_RETENTION_SECONDS,))
        excess=db.execute('SELECT COUNT(*) FROM session_reports').fetchone()[0]-c.MAX_REPORT_ROWS
        if excess>0:
            db.execute('''DELETE FROM session_reports WHERE id IN (
                SELECT id FROM session_reports ORDER BY created_at ASC, id ASC LIMIT ?)''',(excess,))
    return {'ok':True}


app.include_router(reports_api)


def series(values):
    return [round(float(v),6) if np.isfinite(v) else None for v in values]


def frames_for(scenario, seed, session, minute=None):
    rain, depth, ps = validate(scenario, seed, minute or 0)
    n = rain.shape[1] if minute is None else minute+1
    rows = []
    if reports_enabled():
        with database() as db:
            rows = db.execute('''SELECT zone,minute,device,flooded,water_level FROM session_reports
                WHERE session=? AND scenario=? AND seed=? AND minute<?
                AND (created_at = 0 OR created_at >= ?) ORDER BY minute''',
                (session,scenario,seed,n,int(time.time())-c.REPORT_RETENTION_SECONDS)).fetchall()
    frames = [dict(minute=t,rain=v,zones=[]) for t,v in enumerate(series(rain[0,:n]))]
    for z,(name,x,y) in enumerate(c.ZONES):
        r,w,p = rain[z,:n],depth[z,:n],ps[z]
        votes = [{} for _ in range(n)]
        for area,t,device,flooded,water_level in rows:
            if area==z:
                for box in votes[t:t+c.REPORT_TTL]:
                    box[device] = (bool(flooded),water_level)
        forecast = risk(r,p.theta,p.lag)
        last_rain = update = None
        reports=[[flooded for flooded,_ in box.values()] for box in votes]
        for t,info in enumerate(statuses(w,reports)):
            if not np.isfinite(r[t]) and info['data']!='Mâu thuẫn':
                info['data']='Không có dữ liệu'
            if r[t]>0:
                last_rain=t
            if np.isfinite(w[t]):
                update=t
            valid = info['data']=='Bình thường'
            level = int(np.searchsorted(c.CUTS,forecast[t].max(),side='right')) if valid else -1
            labels={label for _,label in votes[t].values() if label}
            frames[t]['zones'].append(dict(**info,name=name,x=x,y=y,minute=update,
                waterLevels=[label for label in c.WATER_LEVELS if label in labels],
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


def snapshot(scenario:int,seed:int,minute:int,session:str=Query(pattern='^[a-f0-9]{32}$'),
             destination:int=Query(0,ge=0,lt=len(c.DESTINATIONS))):
    frames=frames_for(scenario,seed,session,minute)
    rain,depth,_=demo(scenario,seed)
    return dict(scenario=scenario,seed=seed,minute=minute,destination=destination,end=rain.shape[1]-1,zones=frames[-1]['zones'],
                rain=series(rain[0,:minute+1]),depth=[series(w[:minute+1]) for w in depth])


@app.get('/api/state')
def state(data=Depends(snapshot)):
    return dict(**data,**choose(data['zones'],c.DESTINATIONS[data['destination']]['paths']))


@app.get('/api/routes')
def routes(data=Depends(snapshot)):
    result=choose(data['zones'],c.DESTINATIONS[data['destination']]['paths'])
    result['zones']=[dict(waterLevels=z['waterLevels']) for z in data['zones']]
    return result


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


admin_lock=threading.Lock()
admin_sessions={}
admin_failures=0
admin_locked_until=0


def hash_admin_password(password):
    salt=secrets.token_bytes(16)
    digest=hashlib.scrypt(password.encode(),salt=salt,n=16384,r=8,p=1,dklen=32)
    return f'scrypt$16384$8$1${salt.hex()}${digest.hex()}'


def require_admin_enabled():
    raw=os.getenv('NGAPMAP_ADMIN_PASSWORD_HASH','')
    try:
        algorithm,n,r,p,salt,dk=raw.split('$')
        if algorithm!='scrypt' or not all(s.isascii() and s.isdecimal() for s in (n,r,p)):
            raise ValueError
        n,r,p=int(n),int(r),int(p)
        # Giới hạn cả bộ nhớ và tổng công việc trước khi gọi scrypt.
        if not (1024<=n<=65536 and not n&(n-1) and r>=1 and p>=1 and n*r<=1048576 and n*r*p<=2097152):
            raise ValueError
        if not (32<=len(salt)<=512 and 64<=len(dk)<=512) or any(ch.isspace() for ch in salt+dk):
            raise ValueError
        return n,r,p,bytes.fromhex(salt),bytes.fromhex(dk)
    except ValueError:
        raise HTTPException(404) from None


@app.exception_handler(RequestValidationError)
async def validation_error(request,exc):
    # FastAPI có thể phản chiếu mật khẩu hoặc nội dung JSON lỗi trong trường input.
    if request.url.path.startswith('/api/admin/') or request.url.path=='/api/forecasts/issue':
        try:
            require_admin_enabled()
        except HTTPException:
            return JSONResponse({'detail':'Not Found'},404)
        return JSONResponse({'detail':'Dữ liệu không hợp lệ'},422)
    return await request_validation_exception_handler(request,exc)


def check_origin(request:Request):
    origins=request.headers.getlist('origin')
    if not origins:
        return
    try:
        origin=urlsplit(origins[0])
    except ValueError:
        raise HTTPException(403) from None
    if len(origins)!=1 or (origin.scheme,origin.netloc)!=(request.url.scheme,request.url.netloc) or origin.path or origin.query or origin.fragment:
        raise HTTPException(403,'Origin không hợp lệ')


def admin_key(request):
    return hashlib.sha256(request.cookies.get(c.ADMIN_COOKIE,'').encode()).hexdigest()


def expire_admin_sessions(now):
    for key in list(admin_sessions):
        if admin_sessions[key]['expires_at']<=now:
            del admin_sessions[key]


def current_admin(request:Request, response:Response, credentials=Depends(require_admin_enabled)):
    response.headers['Cache-Control']='no-store'
    key=admin_key(request)
    with admin_lock:
        expire_admin_sessions(time.time())
        session=admin_sessions.get(key)
        if (not session or session['username']!=os.getenv('NGAPMAP_ADMIN_USER','admin')
                or not hmac.compare_digest(session['credential'],hashlib.sha256(credentials[-1]).digest())):
            admin_sessions.pop(key,None)
            raise HTTPException(401,'Cần đăng nhập')
    if request.method!='GET':
        check_origin(request)
        if not hmac.compare_digest(request.headers.get('X-CSRF-Token','').encode(),session['csrf_token'].encode()):
            raise HTTPException(403,'CSRF không hợp lệ')
    return session


@app.get('/admin',dependencies=[Depends(require_admin_enabled)])
def admin_page():
    headers={'Cache-Control':'no-store','X-Frame-Options':'DENY',
             'Content-Security-Policy':"default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"}
    page=c.ROOT/'static/admin.html'
    if not page.is_file():
        raise HTTPException(503,'Chưa có giao diện quản trị',headers=headers)
    return FileResponse(page,headers=headers)


class Login(BaseModel):
    model_config=ConfigDict(extra='forbid',strict=True)
    username: str = Field(max_length=256)
    password: str = Field(max_length=4096)


@app.get('/api/admin/me')
def admin_me(session=Depends(current_admin)):
    return dict(username=session['username'],csrfToken=session['csrf_token'],expiresAt=session['expires_at'])


@app.post('/api/admin/login')
def login(body:Login,request:Request,response:Response,credentials=Depends(require_admin_enabled),
          origin=Depends(check_origin)):
    global admin_failures,admin_locked_until
    n,r,p,salt,expected=credentials
    username=os.getenv('NGAPMAP_ADMIN_USER','admin')
    with admin_lock:
        now=int(time.time())
        if now<admin_locked_until:
            raise HTTPException(429,'Tạm khóa đăng nhập')
        actual=hashlib.scrypt(body.password.encode(),salt=salt,n=n,r=r,p=p,dklen=len(expected),maxmem=160*1024*1024)
        if not hmac.compare_digest(actual,expected) or not hmac.compare_digest(body.username.encode(),username.encode()):
            admin_failures+=1
            if admin_failures>=c.ADMIN_MAX_FAILURES:
                admin_locked_until=now+c.ADMIN_LOCKOUT_SECONDS
                admin_failures=0
            raise HTTPException(401,'Đăng nhập không thành công')
        admin_failures=admin_locked_until=0
        expire_admin_sessions(now)
        admin_sessions.pop(admin_key(request),None)
        token=secrets.token_urlsafe(32)
        session=dict(username=username,csrf_token=secrets.token_urlsafe(32),credential=hashlib.sha256(expected).digest(),
                     expires_at=now+c.ADMIN_SESSION_TTL_SECONDS)
        admin_sessions[hashlib.sha256(token.encode()).hexdigest()]=session
    response.headers['Cache-Control']='no-store'
    response.set_cookie(c.ADMIN_COOKIE,token,httponly=True,samesite='strict',path='/',
                        secure=request.url.scheme=='https',max_age=c.ADMIN_SESSION_TTL_SECONDS)
    return dict(ok=True,**admin_me(session))


@app.post('/api/admin/logout')
def logout(request:Request,response:Response,session=Depends(current_admin)):
    with admin_lock:
        admin_sessions.pop(admin_key(request),None)
    response.delete_cookie(c.ADMIN_COOKIE,path='/',httponly=True,samesite='strict',secure=request.url.scheme=='https')
    return {'ok':True}


TABLES=('session_reports','config_versions','forecast_logs','admin_audit_logs')


@app.get('/api/admin/overview')
def overview(request:Request,session=Depends(current_admin)):
    counts=dict.fromkeys(TABLES,0)
    if c.DB.exists():
        try:
            with closing(sqlite3.connect(f'{c.DB.as_uri()}?mode=ro',uri=True,timeout=0.5)) as db:
                names={row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
                for table in TABLES:
                    if table in names:
                        counts[table]=db.execute(f'SELECT COUNT(*) FROM {table}').fetchone()[0]
        except sqlite3.Error:
            counts=dict.fromkeys(TABLES,None)
    with room_access(request):
        active=len(rooms)
    return dict(health=json.loads(health().body),counts=counts,activeRooms=active,reportsEnabled=reports_enabled())


def pagination(limit:int=Query(50,ge=1,le=100),offset:int=Query(0,ge=0,le=9223372036854775807)):
    return limit,offset


def page(table,bounds,status=None):
    limit,offset=bounds
    assert table in TABLES
    where=' WHERE review_status=?' if status else ''
    args=(status,) if status else ()
    with database() as db, db:
        db.row_factory=sqlite3.Row
        db.execute('BEGIN')
        total=db.execute(f'SELECT COUNT(*) FROM {table}'+where,args).fetchone()[0]
        rows=db.execute(f'SELECT * FROM {table}'+where+' ORDER BY id DESC LIMIT ? OFFSET ?',(*args,limit,offset))
        columns=[col[0] for col in rows.description]
        items=[dict(row) for row in rows]
    return dict(items=items,total=total,limit=limit,offset=offset),columns


@app.get('/api/admin/reports')
def admin_reports(status:str='',bounds=Depends(pagination),session=Depends(current_admin)):
    if status and status not in c.REPORT_REVIEW_STATUSES:
        raise HTTPException(422,'Trạng thái không hợp lệ')
    data,_=page('session_reports',bounds,status)
    for item in data['items']:
        item['deviceMasked']='***'+item.pop('device')[-6:]
        del item['session']
    return data


@app.get('/api/admin/configs')
def admin_configs(bounds=Depends(pagination),session=Depends(current_admin)):
    return page('config_versions',bounds)[0]


@app.get('/api/admin/audit')
def admin_audit(bounds=Depends(pagination),session=Depends(current_admin)):
    return page('admin_audit_logs',bounds)[0]


@app.get('/api/admin/forecasts')
def admin_forecasts(format:Literal['json','csv']='json',bounds=Depends(pagination),session=Depends(current_admin)):
    data,columns=page('forecast_logs',bounds)
    if format=='json':
        return data
    output=io.StringIO(newline='')
    writer=csv.writer(output)
    writer.writerow(columns)
    for item in data['items']:
        cells=['' if value is None else str(value) for value in item.values()]
        writer.writerow(["'"+v if v.startswith(('=','+','-','@','\t','\r')) else v for v in cells])
    return Response(output.getvalue(),media_type='text/csv',headers={
        'Content-Disposition':'attachment; filename="forecast-logs.csv"','Cache-Control':'no-store'})


def encode_json(value):
    return json.dumps(value,ensure_ascii=False,allow_nan=False,separators=(',',':'))


def audit(db,session,action,reason,after,*,before=None,report_id=None,config_id=None):
    now=int(time.time())
    db.execute('''INSERT INTO admin_audit_logs
               (actor,action,report_id,config_version_id,before_json,after_json,reason,created_at)
               VALUES (?,?,?,?,?,?,?,?)''',
               (session['username'],action,report_id,config_id,encode_json(before) if before is not None else None,
                encode_json(after),reason,now))
    db.execute('DELETE FROM admin_audit_logs WHERE created_at<?',(now-c.AUDIT_RETENTION_SECONDS,))
    db.execute('''DELETE FROM admin_audit_logs WHERE id IN
               (SELECT id FROM admin_audit_logs ORDER BY created_at ASC,id ASC
                LIMIT max(0,(SELECT count(*) FROM admin_audit_logs)-?))''',(c.MAX_AUDIT_ROWS,))


class Reason(BaseModel):
    model_config=ConfigDict(extra='forbid',strict=True)
    reason: str = Field(max_length=300)


class Review(Reason):
    review_status: Literal['pending','verified','rejected']


class ConfigVersion(Reason):
    kind: Literal['point','station','threshold']
    entity_key: str = Field(min_length=1,max_length=256)
    payload: dict


class Forecast(RoomStart):
    zone: int = Field(ge=0,lt=len(c.ZONES))
    destination: int = Field(default=0,ge=0,lt=len(c.DESTINATIONS))
    horizon: Literal[15,30] = 15
    config_version_id: int | None = Field(default=None,ge=1,le=9223372036854775807)
    reason: str = Field(default='',max_length=300)


@app.patch('/api/admin/reports/{report_id}')
def review_report(body:Review,report_id:int=Path(ge=1,le=9223372036854775807),session=Depends(current_admin)):
    with database() as db,db:
        db.execute('BEGIN IMMEDIATE')
        row=db.execute('SELECT review_status FROM session_reports WHERE id=?',(report_id,)).fetchone()
        if not row:
            raise HTTPException(404,'Không tìm thấy phản ánh')
        db.execute('UPDATE session_reports SET review_status=? WHERE id=?',(body.review_status,report_id))
        audit(db,session,'report.review',body.reason,dict(review_status=body.review_status),
              before=dict(review_status=row[0]),report_id=report_id)
    return dict(ok=True,id=report_id,review_status=body.review_status)


@app.post('/api/admin/configs')
def create_config(body:ConfigVersion,session=Depends(current_admin)):
    try:
        payload=encode_json(body.payload)
        if len(payload.encode())>4096:
            raise ValueError
    except (ValueError,RecursionError):
        raise HTTPException(422,'Payload JSON không hợp lệ hoặc vượt 4096 byte') from None
    with database() as db,db:
        db.execute('BEGIN IMMEDIATE')
        if db.execute('SELECT count(*) FROM config_versions').fetchone()[0]>=c.MAX_CONFIG_ROWS:
            raise HTTPException(409,'Đã đạt giới hạn cấu hình')
        version=db.execute('SELECT coalesce(max(version),0)+1 FROM config_versions WHERE kind=? AND entity_key=?',
                           (body.kind,body.entity_key)).fetchone()[0]
        config_id=db.execute('''INSERT INTO config_versions(kind,entity_key,version,payload_json,created_at)
                             VALUES (?,?,?,?,?)''',(body.kind,body.entity_key,version,payload,int(time.time()))).lastrowid
        audit(db,session,'config.create',body.reason,dict(kind=body.kind,entity_key=body.entity_key,
              version=version,active=0,payload=body.payload),config_id=config_id)
    return dict(ok=True,id=config_id,version=version,active=0)


@app.post('/api/admin/configs/{config_id}/activate')
def activate_config(config_id:int=Path(ge=1,le=9223372036854775807),body:Reason|None=None,session=Depends(current_admin)):
    with database() as db,db:
        db.execute('BEGIN IMMEDIATE')
        key=db.execute('SELECT kind,entity_key FROM config_versions WHERE id=?',(config_id,)).fetchone()
        if not key:
            raise HTTPException(404,'Không tìm thấy cấu hình')
        previous=db.execute('SELECT id FROM config_versions WHERE kind=? AND entity_key=? AND active=1',key).fetchone()
        db.execute('UPDATE config_versions SET active=0 WHERE kind=? AND entity_key=? AND active=1',key)
        db.execute('UPDATE config_versions SET active=1 WHERE id=?',(config_id,))
        audit(db,session,'config.activate',body.reason if body else '',dict(active_id=config_id),
              before=dict(active_id=previous[0] if previous else None),config_id=config_id)
    return dict(ok=True,id=config_id,active=1)


@app.post('/api/forecasts/issue')
def issue_forecast(body:Forecast,session=Depends(current_admin)):
    rain,water,profiles_at_start=validate(body.scenario,body.seed,body.minute)
    z,t=body.zone,body.minute
    profile=profiles_at_start[z]
    values=risk(rain[z,:t+1],profile.theta,profile.lag,horizon=body.horizon)[-1]
    valid=bool(np.isfinite(water[z,t]) and np.isfinite(values).all())
    level=int(np.searchsorted(c.CUTS,values.max(),side="right")) if valid else -1
    high=level==2
    event=str(body.scenario-11) if body.scenario>=11 else str(c.TRAIN)
    snapshot=dict(scenario=body.scenario,seed=body.seed,minute=t,zone=z,destination=body.destination,
                  config_version_id=body.config_version_id,theta=float(profile.theta),lag=profile.lag,
                  horizon=body.horizon,experimental=body.horizon==30,indices=values.tolist() if valid else None,
                  risk_level=level,high=high)
    with database() as db,db:
        db.execute('BEGIN IMMEDIATE')
        if db.execute('SELECT count(*) FROM forecast_logs').fetchone()[0]>=c.MAX_FORECAST_ROWS:
            raise HTTPException(409,'Đã đạt giới hạn nhật ký dự báo')
        if body.config_version_id is not None and not db.execute(
                'SELECT 1 FROM config_versions WHERE id=?',(body.config_version_id,)).fetchone():
            raise HTTPException(404,'Không tìm thấy cấu hình')
        issued=int(time.time())
        log_id=db.execute('''INSERT INTO forecast_logs
            (issued_at,scenario,seed,event,minute,zone,destination,config_version_id,theta,horizon,risk_level,high,snapshot_json)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)''',
            (issued,body.scenario,body.seed,event,t,z,body.destination,body.config_version_id,
             profile.theta,body.horizon,level,high,encode_json(snapshot))).lastrowid
        audit(db,session,'forecast.issue',body.reason,dict(forecast_id=log_id,issued_at=issued),
              config_id=body.config_version_id)
    return dict(ok=True,id=log_id,issued_at=issued,snapshot=snapshot)


if __name__=='__main__':
    uvicorn.run(app,host=c.HOST,port=int(os.getenv('PORT', c.PORT)))

