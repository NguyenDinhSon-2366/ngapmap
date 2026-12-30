from datetime import datetime,timedelta,timezone
import httpx,json,threading
from fastapi import HTTPException
from config import ROOT

CACHE=ROOT/'weather-cache.json'
SOURCE_SKEW=timedelta(minutes=5)
lock=threading.Condition()
fetching=False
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

def parse_cache(at,disk):
    data=parse(disk['raw'])
    age=at-datetime.fromisoformat(disk['updated'])
    source_age=at-datetime.fromisoformat(data['time'])
    old=age<timedelta() or source_age < -SOURCE_SKEW or max(age,source_age)>timedelta(hours=2)
    return age,dict(**data,updated=disk['updated'],old=old)

def read_cache(at):
    try:
        return parse_cache(at,json.loads(CACHE.read_bytes()))
    except (ValueError,OSError,IndexError,KeyError,TypeError,OverflowError,RecursionError):
        return None,None

def cache_status():
    age,previous=read_cache(now())
    if previous is None:
        return dict(present=False,ageSeconds=None,stale=True)
    return dict(present=True,ageSeconds=int(age.total_seconds()),stale=previous['old'])

def weather():
    global fetching
    with lock:
        at=now()
        age,previous=read_cache(at)
        if previous is not None and not previous['old'] and timedelta()<=age<timedelta(minutes=10):
            return dict(**previous,fallback=False)
        if fetching:
            if previous is not None:
                return dict(**previous,fallback=True)
            lock.wait_for(lambda: not fetching,timeout=6)
            _,previous=read_cache(now())
            if previous is None:raise HTTPException(503,'Chưa có dữ liệu thời tiết')
            return dict(**previous,fallback=False)
        fetching=True
    try:
        r=httpx.get('https://api.open-meteo.com/v1/forecast',params=PARAMS,timeout=5)
        r.raise_for_status()
        disk=dict(updated=at.isoformat(timespec='seconds'),raw=r.json())
        _,fresh=parse_cache(at,disk)
        with lock:
            tmp=CACHE.with_suffix('.tmp')
            try:
                tmp.write_text(json.dumps(disk),encoding='utf8')
                tmp.replace(CACHE)
            except OSError:
                pass
        return dict(**fresh,fallback=False)
    except (httpx.HTTPError,ValueError,OSError,IndexError,KeyError,TypeError,OverflowError,RecursionError):
        if previous is None:raise HTTPException(503,'Chưa có dữ liệu thời tiết')
        return dict(**previous,fallback=True)
    finally:
        with lock:
            fetching=False
            lock.notify_all()
