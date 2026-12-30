from datetime import datetime,timedelta,timezone
import httpx,json,threading
from fastapi import HTTPException
from config import ROOT

CACHE=ROOT/'weather-cache.json'
lock=threading.Lock()
PARAMS=dict(latitude=21.005,longitude=105.845,timezone='Asia/Bangkok',
            current='temperature_2m,relative_humidity_2m,wind_speed_10m,rain',
            minutely_15='rain',hourly='rain,precipitation_probability',past_days=1,forecast_days=4)

def now():
    return datetime.now(timezone(timedelta(hours=7))).replace(tzinfo=None)

def number(v,low=0,high=1000):
    if type(v) not in (int,float) or not low<=v<=high:raise ValueError()
    return v

def parse(data):
    c,h,m=data['current'],data['hourly'],data['minutely_15']
    at=datetime.fromisoformat(c['time'])
    times=list(map(datetime.fromisoformat,h['time']))
    i=times.index(at.replace(minute=0))+1
    if i<24 or len(times)<i+48 or any(y-x!=timedelta(hours=1) for x,y in zip(times,times[1:])):raise ValueError()
    rain=[number(x) for x in h['rain']]
    if len(rain)!=len(times) or len(m['rain'])!=len(m['time']):raise ValueError()
    j=max(k for k,t in enumerate(m['time']) if datetime.fromisoformat(t)<=at)
    hours=[[times[k].isoformat(timespec='minutes'),rain[k],number(h['precipitation_probability'][k],0,100)] for k in range(i,i+48)]
    return dict(time=c['time'],temp=number(c['temperature_2m'],-90,65),humidity=number(c['relative_humidity_2m'],0,100),
                wind=number(c['wind_speed_10m']),rain=number(c['rain']),quarter=number(m['rain'][j]),
                totals=[round(sum(rain[i-k:i]),2) for k in (1,3,24)],hours=hours)

def read_cache(at):
    disk=json.loads(CACHE.read_bytes())
    age=at-datetime.fromisoformat(disk['updated'])
    return disk,age,parse(disk['raw'])

def cache_status():
    at=now()
    try:
        _,age,previous=read_cache(at)
        source_age=at-datetime.fromisoformat(previous['time'])
        stale=min(age,source_age)<timedelta() or max(age,source_age)>timedelta(hours=2)
        return dict(present=True,ageSeconds=int(age.total_seconds()),stale=stale)
    except (ValueError,OSError,IndexError,KeyError,TypeError,OverflowError,RecursionError):
        return dict(present=False,ageSeconds=None,stale=True)

def weather():
    with lock:
        at=now()
        previous=None
        try:
            disk,age,previous=read_cache(at)
        except (ValueError,OSError,IndexError,KeyError,TypeError):previous=None
        fallback=False
        if previous is None or not timedelta()<=age<timedelta(minutes=10):
            try:
                r=httpx.get('https://api.open-meteo.com/v1/forecast',params=PARAMS,timeout=5)
                r.raise_for_status()
                raw=r.json()
                fresh=parse(raw)
                disk=dict(updated=at.isoformat(timespec='seconds'),raw=raw)
                previous=fresh
                tmp=CACHE.with_suffix('.tmp')
                tmp.write_text(json.dumps(disk),encoding='utf8')
                tmp.replace(CACHE)
            except (httpx.HTTPError,ValueError,OSError,IndexError,KeyError,TypeError):
                if previous is None:raise HTTPException(503,'Chưa có dữ liệu thời tiết')
                fallback=True
        old=at-datetime.fromisoformat(previous['time'])>timedelta(hours=2) or at-datetime.fromisoformat(disk['updated'])>timedelta(hours=2)
        return dict(**previous,updated=disk['updated'],fallback=fallback,old=old)
