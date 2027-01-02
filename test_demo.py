import numpy as np
import pytest
from model import threshold, sample, projected, storm, cost, risk, status, choose, rolling
import config as c


def test_threshold():
    data = [(25, False), (32, True)]
    assert threshold(data) == 28.5
    data.append((80, True))
    assert threshold(data) == 28.5
    data.append((42, False))
    assert threshold(data) == 32
    assert threshold([(8, False)]) == c.DEFAULT


def test_peak():
    assert sample(np.array([0, 40, 20]), np.array([0, 0, 10])).peak == 40


def test_projection():
    rain = np.array([.8]*10 + [1.2]*5)
    assert projected(rain)[-1, 14] == pytest.approx(32)
    rain = np.repeat([0., 2, 2, 0, 0, 1], 5)
    assert max(projected(rain)[-1]) == 30


def test_cost():
    assert cost(15, [('A', .7)]) == 29
    assert cost(22, [('A', .05)]) == 23
    for n in (1, 5, 10):
        assert cost(15, [('A', .7)]*n) == 29


def test_causal():
    rain = np.ones(70)
    first = risk(rain, 20, 10)
    rain[21:] = 10
    np.testing.assert_equal(first[:21], risk(rain, 20, 10)[:21])


def test_simulation():
    for scenario in c.SCENARIOS:
        r, d, x, y = storm(scenario, 9, 0)
        np.testing.assert_equal((x,y), storm(scenario,9,0)[2:])
        assert d.min() >= 0 and d[:,-1].max() < 10


def test_missing():
    assert status([11, np.nan], [])['state'] == 'Đang ngập'
    assert status([11]+[0]*14, [])['state'] == 'Đang ngập'
    assert status([11]+[0]*15, [])['state'] == 'Đã rút'
    assert choose([dict(data='Không có dữ liệu')]*6)['routes'][0]['score'] is None

def test_update_order(monkeypatch):
    import experiment as e
    calls = []
    fit,score = e.profiles,e.score
    def record_fit(history,*args):
        calls.append(('fit',len(history[0])))
        return fit(history,*args)
    def record_score(*args):
        calls.append('score')
        return score(*args)
    class Writer:
        def writerow(self,row):
            calls.append('saved')
    monkeypatch.setattr(e,'profiles',record_fit)
    monkeypatch.setattr(e,'score',record_score)
    monkeypatch.setattr(c,'TOTAL',c.TRAIN+2)
    e.evaluate(1,0,Writer())
    assert calls == [('fit',20)]*2 + ['score','saved']*36 + [('fit',21)] + ['score','saved']*36 + [('fit',22)]


def test_reset_and_missing():
    r = np.r_[np.ones(30),np.zeros(60)]
    values = risk(r,28,6)
    assert values[34].max()>=1 and values[60].max()<.8
    r[31]=np.nan
    assert np.isnan(risk(r,28,6)[31]).all()


def test_arrival_and_flood():
    base = dict(data='Bình thường',state='Chưa ghi nhận',indices=[.1]*14+[1.1])
    other = dict(data='Mâu thuẫn')
    assert choose([other,other,base])['routes'][0]['score'] == c.ROUTES[0][1]+2
    wet = dict(base,state='Đang ngập',dry=None,retreat=15)
    assert choose([other,other,wet])['routes'][0]['blocked']
    wet['dry']=14
    r=choose([other,other,wet])
    assert r['best'] is None and 'kiểm tra lại' in r['routes'][0]['reasons'][0]
    assert r['routes'][1]['score'] is None and 'Chưa có điểm theo dõi trên tuyến này' in r['routes'][1]['reasons'][0]


def test_high_risk_route_is_flagged():
    routes = [('Tuyến có điểm', 4.0, [(0, 2)], [])]
    zone = lambda late: dict(data='Bình thường',state='Chưa ghi nhận',indices=[.1]*14+[late])
    assert choose([zone(1.)], routes)['routes'][0]['high'] is True
    assert choose([zone(.99)], routes)['routes'][0]['high'] is False


def test_history_points_have_sources_but_no_simulation():
    import sources as src
    assert len(src.records) == 9 and len(c.ZONES) == 6
    assert not {p['ten'] for p in src.records} & {p['ten'] for p in src.points}


def test_unmonitored_route_never_best():
    ok = dict(data='Bình thường',state='Chưa ghi nhận',indices=[.1]*15)
    wet = dict(data='Bình thường',state='Đang ngập',indices=[1.2]*15,dry=None,retreat=15)
    miss = dict(data='Không có dữ liệu')
    routes = [('Tuyến có điểm', 8.0, [(0, 2)], []), ('Tuyến không điểm', 3.0, [], [])]
    r_ok = choose([ok], routes)
    assert r_ok['best'] == 0 and r_ok['routes'][1]['score'] is None
    assert r_ok['routes'][1]['reasons'] == ['Chưa có điểm theo dõi trên tuyến này']
    r_wet = choose([wet], routes)
    assert r_wet['best'] is None and r_wet['routes'][0]['blocked'] and r_wet['routes'][1]['score'] is None
    assert choose([miss], routes)['best'] is None
    assert choose([ok], [('Không điểm A', 2.0, [], []), ('Không điểm B', 4.0, [], [])])['best'] is None


@pytest.mark.parametrize('flag',[None,'0','true'])
def test_reports_disabled(tmp_path,monkeypatch,flag):
    from fastapi.testclient import TestClient
    import app
    monkeypatch.delenv('NGAPMAP_ENABLE_REPORTS',raising=False)
    if flag is not None:
        monkeypatch.setenv('NGAPMAP_ENABLE_REPORTS',flag)
    monkeypatch.setattr(c,'DB',tmp_path/'reports.db')
    client=TestClient(app.app)
    report=dict(scenario=1,seed=0,minute=0,zone=0,session='a'*32,device='b'*32,flooded=True)
    assert client.get('/api/settings').json()['reportsEnabled'] is False
    assert client.post('/api/reports',json=report).status_code==403
    assert not c.DB.exists()


def test_report_retention(tmp_path,monkeypatch):
    import sqlite3
    from contextlib import closing
    from fastapi.testclient import TestClient
    import app
    monkeypatch.setenv('NGAPMAP_ENABLE_REPORTS','1')
    monkeypatch.setattr(c,'DB',tmp_path/'reports.db')
    monkeypatch.setattr(c,'MAX_REPORT_ROWS',2)
    client=TestClient(app.app)
    assert client.get('/api/settings').json()['reportsEnabled'] is True
    report=dict(scenario=1,seed=0,zone=0,session='a'*32,device='b'*32,flooded=True)
    with closing(sqlite3.connect(c.DB)) as db:
        db.execute('''CREATE TABLE session_reports(session TEXT,scenario INTEGER,seed INTEGER,
            minute INTEGER,zone INTEGER,device TEXT,flooded INTEGER,
            PRIMARY KEY(session,scenario,seed,minute,zone,device))''')
        with db:
            db.execute("INSERT INTO session_reports VALUES ('legacy',1,0,9,0,'old',1)")
        before=c.DB.read_bytes()
        assert client.get('/api/health').json()['reports']['dbReadable'] is True
        assert c.DB.read_bytes()==before
        def send(minute):
            assert client.post('/api/reports',json=dict(report,minute=minute)).status_code==200
        send(0)
        assert db.execute('SELECT created_at FROM session_reports WHERE minute=9').fetchone()==(0,)
        assert db.execute('SELECT created_at FROM session_reports WHERE minute=0').fetchone()[0]>0
        with db:
            db.execute('UPDATE session_reports SET created_at=1 WHERE minute=0')
        send(1)
        assert db.execute('SELECT minute FROM session_reports ORDER BY minute').fetchall()==[(1,),(9,)]
        send(2)
        with db:
            db.execute('UPDATE session_reports SET created_at=created_at-60 WHERE minute=2')
        send(3)
        assert db.execute('SELECT minute FROM session_reports ORDER BY minute').fetchall()==[(1,),(3,)]
        with db:
            db.execute('UPDATE session_reports SET created_at=(SELECT created_at FROM session_reports WHERE minute=1)')
        send(4)
        assert db.execute('SELECT minute FROM session_reports ORDER BY minute').fetchall()==[(3,),(4,)]


def test_report_expiry_on_read(tmp_path,monkeypatch):
    import app
    monkeypatch.setenv('NGAPMAP_ENABLE_REPORTS','1')
    monkeypatch.setattr(c,'DB',tmp_path/'reports.db')
    monkeypatch.setattr(app.time,'time',lambda: c.REPORT_RETENTION_SECONDS+100)
    session='a'*32
    with app.database() as db, db:
        db.executemany('''INSERT INTO session_reports
                       (session,scenario,seed,minute,zone,device,flooded,created_at) VALUES (?,1,0,0,?,?,1,?)''',
                       [(session,0,'expired',99),(session,1,'boundary',100),(session,2,'legacy',0)])
    zones=app.frames_for(1,0,session,0)[0]['zones']
    assert [z['votes'] for z in zones[:3]]==[0,1,1]
    with app.database() as db:
        assert db.execute('SELECT COUNT(*) FROM session_reports').fetchone()==(3,)


def test_response_headers():
    from fastapi.testclient import TestClient
    import app
    client=TestClient(app.app)
    for path in ('/api/settings','/static/duong.json','/'):
        response=client.get(path)
        assert response.status_code==200
        assert response.headers['X-Content-Type-Options']=='nosniff'
        assert response.headers['Referrer-Policy']=='strict-origin-when-cross-origin'
        if path=='/':
            assert response.headers['Cache-Control']=='no-cache'


def test_gzip():
    from fastapi.testclient import TestClient
    import app
    response=TestClient(app.app).get('/static/duong.json',headers={'Accept-Encoding':'gzip'})
    assert response.status_code==200 and response.headers.get('content-encoding')=='gzip'


def test_reports(tmp_path,monkeypatch):
    monkeypatch.setenv('NGAPMAP_ENABLE_REPORTS','1')
    from fastapi.testclient import TestClient
    import app
    monkeypatch.setattr(c,'DB',tmp_path/'tmp.db')
    client=TestClient(app.app)
    params=dict(scenario=1,seed=0,minute=0,session='a'*32)
    def zone():
        return client.get('/api/state',params=params).json()['zones'][0]
    report=dict(**params,device='a'*32,flooded=True,zone=0)
    for _ in range(2):
        assert client.post('/api/reports',json=report).status_code==200
    assert zone()['votes']==1 and zone()['data']=='Bình thường'
    client.post('/api/reports',json=dict(report,device='b'*32))
    assert zone()['data']=='Mâu thuẫn'
    client.post('/api/reports',json=dict(report,flooded=False))
    assert zone()['data']=='Bình thường'
    params['minute']=c.REPORT_TTL
    assert zone()['votes']==0
    for key,value in [('seed',-1),('device','?'),('minute',10000),('zone',6),('scenario',7),('flooded',1)]:
        assert client.post('/api/reports',json=dict(report,**{key:value})).status_code==422
    assert client.get('/api/routes',params=params).status_code==200
    assert client.get('/api/state',params=dict(params,minute=-1)).status_code==422


def test_scoring():
    from experiment import score,metrics
    assert score(20,1)==(1,0,0,19)
    assert score(20,20)==(0,1,0,None)
    assert score(None,5)==(0,0,1,None)
    assert np.isnan(metrics([score(None,None)])[[0,1,4]]).all()


def test_conflicting_reports_preserve_alert():
    assert status([11,np.nan], [[],[True,True,False,False]])['state']=='Đang ngập'
    assert status([np.nan],[[True,True]])['state']=='Đang ngập'


def test_old_peak_is_released_after_subthreshold_storm():
    assert risk(np.r_[np.ones(24),np.zeros(65)],28,6)[-1].max()<.8


def test_replay(tmp_path,monkeypatch):
    monkeypatch.setenv('NGAPMAP_ENABLE_REPORTS','1')
    from fastapi.testclient import TestClient
    import app
    monkeypatch.setattr(c,'DB',tmp_path/'replay.db')
    client = TestClient(app.app)
    params = dict(scenario=c.STORY_SCENARIO,seed=c.STORY_SEED,session='a'*32)
    def fetch(**kw):
        return client.get('/api/replay',params=dict(params,**kw)).json()
    replay = fetch()
    frames = replay['frames']
    assert len(frames)==replay['end']+1
    assert replay['story'] == [0, 42, 45, 62, 120, 179]
    a,b,d,e,f,g = replay['story']
    assert 0<=a<b<d<e<f<g
    z=replay['focus']
    assert frames[a]['rain']>0 and all(p['state']!='Đang ngập' for p in frames[a]['zones'])
    assert frames[b]['zones'][z]['risk']==2 and frames[b]['zones'][z]['state']!='Đang ngập'
    assert frames[d]['routes'][0]['score']>frames[d-1]['routes'][0]['score'] and not frames[d]['routes'][0]['blocked']
    assert frames[d]['routes'][1]['score'] is None
    assert frames[e]['routes'][0]['blocked'] and frames[e]['zones'][z]['state']=='Đang ngập'
    assert frames[f]['rain']==0 and frames[f]['zones'][z]['state']=='Đang ngập'
    assert frames[g]['zones'][z]['state']=='Đã rút'
    for t in [a,b,d,e,f,g]:
        now=client.get('/api/state',params=dict(params,minute=t)).json()
        assert now['best']==frames[t]['best']
        assert [v['risk'] for v in now['zones']]==[v['risk'] for v in frames[t]['zones']]
    assert client.post('/api/reports',json=dict(params,device='b'*32,minute=b,zone=z,flooded=True)).is_success
    own=fetch()['frames']
    assert own[b]['zones'][z]['votes']==1 and own[:b]==frames[:b]
    assert fetch(session='f'*32)['frames']==frames
    assert client.get('/api/replay',params=dict(params,session='bad')).status_code==422


@pytest.mark.parametrize('scenario',list(c.SCENARIOS))
def test_replay_prefix(scenario, tmp_path, monkeypatch):
    """Khung của cả trận phải khớp khi chỉ cấp số đo tới phút t."""
    import app
    monkeypatch.setattr(c,'DB',tmp_path/'prefix.db')
    session='c'*32
    frames=app.frames_for(scenario,0,session)
    for minute in (0,6,25,75,len(frames)-1):
        frame=app.frames_for(scenario,0,session,minute)[-1]
        assert frames[minute]==frame
        assert choose(frames[minute]['zones'])==choose(frame['zones'])


def test_no_experiment_on_request(tmp_path,monkeypatch):
    import app
    from fastapi.testclient import TestClient
    monkeypatch.setattr(c,'RESULTS',tmp_path)
    client=TestClient(app.app)
    assert client.get('/api/results').json()==[]
    assert not list(tmp_path.iterdir())
    assert client.get('/api/replay',params={'scenario':1,'seed':0}).status_code==422
    assert client.get('/api/replay',params={'scenario':7,'seed':0,'session':'a'*32}).status_code==422



@pytest.mark.parametrize('theta', [0, -1, np.nan, np.inf])
def test_invalid_threshold(theta):
    with pytest.raises(ValueError,match='ngưỡng'):
        risk(np.ones(4),theta,10)


def test_database_unavailable(tmp_path, monkeypatch):
    monkeypatch.setenv('NGAPMAP_ENABLE_REPORTS','1')
    import app
    from fastapi.testclient import TestClient
    monkeypatch.setattr(c,'DB',tmp_path)
    client = TestClient(app.app,raise_server_exceptions=False)
    params = dict(scenario=1,seed=0,session='a'*32)
    read = client.get('/api/replay',params=params)
    write = client.post('/api/reports',json=dict(params,device='b'*32,minute=4,zone=0,flooded=True))
    for response in (read,write):
        assert response.status_code==503
        assert str(tmp_path) not in response.text
    monkeypatch.setattr(c,'DB',tmp_path/'ok.db')
    assert client.get('/api/replay',params=params).is_success
