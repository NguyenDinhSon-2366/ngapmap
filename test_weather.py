import pytest, httpx
from datetime import datetime,timedelta
from fastapi.testclient import TestClient
import app,weather as w

@pytest.mark.parametrize('error',['timeout','invalid','missing','old'])
def test_weather(monkeypatch,tmp_path,error):
    monkeypatch.setattr(w,'CACHE',tmp_path/'cache')
    now=datetime(2026,1,2,12,15)
    monkeypatch.setattr(w,'now',lambda:now)
    values=dict(current=dict(time=now.isoformat(),temperature_2m=27,relative_humidity_2m=84,wind_speed_10m=6,rain=0,depth=999),
        minutely_15=dict(time=[now.isoformat()],rain=[0]),
        hourly=dict(time=[(now.replace(minute=0)+timedelta(hours=i)).isoformat() for i in range(-24,49)],rain=[1]*73,precipitation_probability=[20]*73))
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
