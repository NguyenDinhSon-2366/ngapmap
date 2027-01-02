import hashlib

import numpy as np
import pytest
from fastapi.testclient import TestClient

import app
import config as c


START=dict(scenario=1,seed=0,minute=0)


@pytest.fixture(autouse=True)
def sandbox(tmp_path,monkeypatch):
    monkeypatch.setenv('NGAPMAP_ENABLE_REPORTS','1')
    monkeypatch.setattr(c,'DB',tmp_path/'rooms.db')
    for name in ('rooms','rooms_by_session','member_tokens'):
        monkeypatch.setattr(app,name,{})


@pytest.fixture
def host():
    return TestClient(app.app)


@pytest.fixture
def room(host):
    response=host.post('/api/rooms',json=START)
    assert response.status_code==200
    return response.json()


def join(client,room):
    return client.post('/api/rooms/join',json={'inviteCode':room['inviteCode']})


def report(client,room,**changes):
    body=dict(**START,session=room['session'],device='a'*32,zone=0,flooded=True)
    body.update(changes)
    return client.post('/api/reports',json=body)


def zone(client,room,minute=0):
    params=dict(START,session=room['session'],minute=minute)
    return client.get('/api/state',params=params).json()['zones'][0]


@pytest.mark.parametrize('sensor,ballots,data,flood',[
    (np.nan,[True],'Không có dữ liệu',False),
    (np.nan,[True,True],'Bình thường',True),
    (0,[True,True],'Mâu thuẫn',False),
    (np.nan,[True,False],'Không có dữ liệu',False),
    (np.nan,[True,True,False,False],'Mâu thuẫn',False),
])
def test_quorum(host,room,monkeypatch,sensor,ballots,data,flood):
    rain,depth,profiles=app.demo(1,0)
    depth=depth.copy()
    depth[0,0]=sensor
    monkeypatch.setattr(app,'demo',lambda *_:(rain,depth,profiles))
    for i,vote in enumerate(ballots):
        client=TestClient(app.app) if i else host
        if i:
            assert join(client,room).is_success
        for device in ('a'*32,'b'*32):
            assert report(client,room,device=device,flooded=vote).is_success
    z=zone(host,room)
    assert z['votes']==len(ballots) and z['data']==data
    assert (z['state']=='Đang ngập')==flood
    assert zone(host,room,c.REPORT_TTL)['votes']==0


def test_isolation_and_identity(host,room):
    outsider=TestClient(app.app)
    assert report(outsider,room).status_code==403
    other=outsider.post('/api/rooms',json=START).json()
    assert report(outsider,room).status_code==report(host,other).status_code==403
    assert not c.DB.exists()
    assert report(host,room,session='f'*32).is_success
    assert report(host,room).is_success
    assert report(host,room,device='b'*32).is_success
    token=host.cookies[c.ROOM_COOKIE]
    key=hashlib.sha256(token.encode()).hexdigest()
    device=hashlib.sha256(f"{room['roomId']}:{key}".encode()).hexdigest()[:32]
    assert app.member_tokens[key]==room['roomId'] and token not in str(app.rooms)
    assert room['memberDevice']=='***'+device[-6:]
    with app.database() as db:
        assert db.execute('SELECT device FROM session_reports WHERE session=?',(room['session'],)).fetchall()==[(device,)]
    assert zone(host,room)['votes']==1


def test_disabled(host,room,monkeypatch):
    monkeypatch.setenv('NGAPMAP_ENABLE_REPORTS','0')
    assert host.post('/api/rooms',json=START).status_code==403
    assert join(host,room).status_code==403
    assert host.get('/api/rooms/current').status_code==403
    assert host.post('/api/rooms/leave').status_code==403
    assert report(host,room).status_code==403
    prefixed=TestClient(app.app,root_path='/demo')
    assert prefixed.post('/demo/api/rooms',json=START).status_code==403
    assert prefixed.post('/demo/api/reports',json={}).status_code==403
    assert not c.DB.exists()


def test_join_capacity_leave(host,room):
    guest=TestClient(app.app)
    assert guest.get('/api/rooms/current').json()=={'inRoom':False}
    assert guest.post('/api/rooms/join',params={'inviteCode':'invalid'}).status_code==422
    assert guest.post('/api/rooms/join',json={'inviteCode':'invalid'}).status_code==404
    data=join(guest,room).json()
    assert data['session']==room['session'] and not data['isHost']
    assert 'inviteCode' not in data and 'inviteExpiresAt' not in guest.get('/api/rooms/current').json()
    token=guest.cookies[c.ROOM_COOKIE]
    for count in range(3,11):
        assert join(TestClient(app.app),room).json()['memberCount']==count
    assert join(TestClient(app.app),room).status_code==409
    assert join(guest,room).json()['memberCount']==c.ROOM_MAX_MEMBERS==10
    assert guest.cookies[c.ROOM_COOKIE]==token
    assert guest.post('/api/rooms/leave').json()=={'ok':True}
    assert c.ROOM_COOKIE not in guest.cookies
    assert host.get('/api/rooms/current').json()['memberCount']==9
    guest.cookies.set(c.ROOM_COOKIE,token)
    assert report(guest,room).status_code==403
    assert host.post('/api/rooms/leave').is_success
    assert room['roomId'] in app.rooms


def test_expiry_and_room_limit(host,room,monkeypatch):
    monkeypatch.setattr(c,'ROOM_MAX_ROOMS',1)
    guest=TestClient(app.app)
    assert guest.post('/api/rooms',json=START).status_code==503
    assert join(guest,room).is_success
    assert host.get('/api/rooms/current').json()['inviteCode']==room['inviteCode']
    monkeypatch.setattr(app.time,'time',lambda:room['inviteExpiresAt'])
    assert join(TestClient(app.app),room).status_code==404
    assert 'inviteCode' not in host.get('/api/rooms/current').json()
    assert report(guest,room).is_success
    monkeypatch.setattr(app.time,'time',lambda:room['roomExpiresAt'])
    assert host.get('/api/rooms/current').json()=={'inRoom':False}
    assert not app.rooms and not app.rooms_by_session and not app.member_tokens
    assert host.post('/api/rooms',json=START).is_success
    assert host.post('/api/rooms/leave').is_success
    assert not app.rooms and not app.member_tokens and not app.rooms_by_session


def test_strict_start_and_cookie(host):
    for changes in (dict(seed='0'),dict(scenario=7),dict(minute=99999),dict(extra=1)):
        assert host.post('/api/rooms',json=dict(START,**changes)).status_code==422
    assert not app.rooms
    for scheme in ('http','https'):
        client=TestClient(app.app,base_url=scheme+'://testserver')
        result=client.post('/api/rooms',json=START)
        assert result.headers['cache-control']=='no-store'
        cookie=result.headers['set-cookie'].lower()
        assert all(s in cookie for s in ('httponly','samesite=lax','path=/'))
        assert ('secure' in cookie)==(scheme=='https')
        data=result.json()
        assert data['isHost'] and len(data['session'])==32 and len(data['roomId'])==16
        assert client.get('/api/rooms/current').json()==data


def test_water_levels(host,room):
    assert report(host,room,water_level='12cm').status_code==422
    for label in c.WATER_LEVELS:
        assert report(host,room,water_level=label).is_success
        assert zone(host,room)['waterLevels']==[label]
    guest=TestClient(app.app)
    assert join(guest,room).is_success
    assert report(guest,room,water_level='chua_ro').is_success
    assert zone(host,room)['waterLevels']==['chua_ro']
    assert report(host,room,minute=1,water_level='den_mat_ca').is_success
    params=dict(scenario=1,seed=0,session=room['session'])
    frames=host.get('/api/replay',params=params).json()['frames']
    for t,labels in [(0,['chua_ro']),(1,['den_mat_ca','chua_ro']),(15,['den_mat_ca']),(16,[])]:
        assert frames[t]['zones'][0]['waterLevels']==labels
        for path in ('/api/routes','/api/state'):
            assert host.get(path,params=dict(params,minute=t)).json()['zones'][0]['waterLevels']==labels
    assert report(host,room,minute=2).is_success
    assert zone(host,room,2)['waterLevels']==['chua_ro']
