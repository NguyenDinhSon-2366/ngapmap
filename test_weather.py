import json
import pytest, httpx
from datetime import datetime,timedelta
from fastapi.testclient import TestClient
import app,weather as w

def weather_data(now):
    return dict(current=dict(time=now.isoformat(),temperature_2m=27,relative_humidity_2m=84,wind_speed_10m=6,rain=0,depth=999),
        minutely_15=dict(time=[now.isoformat()],rain=[0]),
        hourly=dict(time=[(now.replace(minute=0)+timedelta(hours=i)).isoformat() for i in range(-24,49)],rain=[1]*73,precipitation_probability=[20]*73))

@pytest.mark.parametrize('error',['timeout','invalid','missing','old'])
def test_weather(monkeypatch,tmp_path,error):
    monkeypatch.setattr(w,'CACHE',tmp_path/'cache')
    now=datetime(2026,1,2,12,15)
    monkeypatch.setattr(w,'now',lambda:now)
    values=weather_data(now)
    client=TestClient(app.app)
    def api(*a,**kw):
        assert kw['timeout']==5
        return httpx.Response(200,json=values,request=httpx.Request('GET','https://example.org'))
    monkeypatch.setattr(httpx,'get',api)
    r=client.get('/api/weather').json()
    assert 'depth' not in str(r) and len(r['hours'])==48 and r['totals']==[1,3,24]
    def fail(*a,**kw):
        if error in ('timeout','old'):raise httpx.TimeoutException('timeout')
        return httpx.Response(200,content='{}' if error=='missing' else 'bad',request=httpx.Request('GET','https://example.org'))
    monkeypatch.setattr(httpx,'get',fail)
    assert not client.get('/api/weather').json()['fallback']
    now+=timedelta(minutes=125 if error=='old' else 11)
    cached=client.get('/api/weather').json()
    assert cached['fallback'] and cached['old']==(error=='old')
    w.CACHE.unlink()
    assert client.get('/api/weather').status_code==503

def test_rain_tomorrow():
    values=weather_data(datetime(2026,1,2,12,15))
    values['hourly']['rain']=[0]*73
    values['hourly']['rain'][48]=9
    result=w.parse(values)
    assert result['rain']==result['quarter']==0 and result['totals']==[0,0,0]
    assert [h for h in result['hours'] if h[1]]==[['2026-01-03T12:00',9,20]]

def test_health(monkeypatch,tmp_path):
    monkeypatch.setenv('NGAPMAP_ENABLE_REPORTS','1')
    monkeypatch.setattr(app.c,'DB',tmp_path/'reports.db')
    monkeypatch.setattr(w,'CACHE',tmp_path/'weather-cache.json')
    monkeypatch.setattr(httpx,'get',lambda *a,**kw:pytest.fail('Unexpected network request'))
    now=datetime(2026,1,2,12,15)
    monkeypatch.setattr(w,'now',lambda:now)
    client=TestClient(app.app)
    def check(status):
        response=client.get('/api/health')
        assert response.status_code==(503 if status=='error' else 200)
        body=response.json()
        assert body['status']==status and tmp_path.name not in response.text
        return body
    missing=check('degraded')
    assert not missing['weatherCache']['present']
    assert missing['reports']==dict(enabled=True,dbReadable=None)
    assert not list(tmp_path.iterdir())
    w.CACHE.write_text('invalid')
    assert check('degraded')['weatherCache']['stale']
    old=now-timedelta(hours=3)
    for updated,source in [(old,now),(now,old),(now,now)]:
        raw=json.dumps(dict(updated=updated.isoformat(),raw=weather_data(source)))
        w.CACHE.write_text(raw)
        stale=old in (updated,source)
        cache=check('degraded' if stale else 'ok')['weatherCache']
        assert cache==dict(present=True,ageSeconds=int((now-updated).total_seconds()),stale=stale)
        assert w.CACHE.read_text()==raw
    assert not app.c.DB.exists()
    app.c.DB.write_bytes(b'broken sqlite')
    assert check('degraded')['reports']['dbReadable'] is False
    assert app.c.DB.read_bytes()==b'broken sqlite'
    monkeypatch.setenv('NGAPMAP_ENABLE_REPORTS','0')
    assert check('ok')['reports']==dict(enabled=False,dbReadable=False)
    assert client.get('/api/replay',params=dict(scenario=1,seed=0,session='a'*32)).status_code==200
    monkeypatch.setattr(app.src,'ROOT',tmp_path)
    assert check('error')['data']=='error'
