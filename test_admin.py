import csv
import hashlib
import io
import json

import pytest
from fastapi.testclient import TestClient

import app
import config as c


USER=dict(username='owner',password='test-only-pass')
POINT=dict(scenario=1,seed=0,minute=10,zone=0)
CONFIG=dict(kind='threshold',entity_key="x'; DROP TABLE forecast_logs;--",payload={'theta':999},reason="' OR 1=1 --")
WRITES=[('POST','/api/admin/logout'),('PATCH','/api/admin/reports/1'),
        ('POST','/api/admin/configs'),('POST','/api/admin/configs/1/activate'),('POST','/api/forecasts/issue')]
PROTECTED=WRITES+[('GET','/api/admin/'+name) for name in ('me','overview','reports','configs','forecasts','audit')]


@pytest.fixture(scope='module')
def password_hash():
    return app.hash_admin_password(USER['password'])


@pytest.fixture
def client(tmp_path,monkeypatch,password_hash):
    monkeypatch.setattr(c,'DB',tmp_path/'test.db')
    monkeypatch.setenv('NGAPMAP_ADMIN_PASSWORD_HASH',password_hash)
    monkeypatch.setenv('NGAPMAP_ADMIN_USER',USER['username'])
    monkeypatch.setattr(app,'admin_sessions',{})
    monkeypatch.setattr(app,'admin_failures',0)
    monkeypatch.setattr(app,'admin_locked_until',0)
    monkeypatch.setenv('NGAPMAP_ENABLE_REPORTS','1')
    with TestClient(app.app,base_url='https://testserver') as browser:
        yield browser


@pytest.fixture
def logged(client):
    response=client.post('/api/admin/login',json=USER)
    assert response.is_success
    client.headers['X-CSRF-Token']=response.json()['csrfToken']
    return client


def test_disabled(client,monkeypatch,password_hash):
    for value in ('','broken',password_hash.replace('$16384$','$1025$'),password_hash[:-2],
                  password_hash.replace('$8$','$999999999$'),password_hash.replace('$1$','$0$')):
        if value:
            monkeypatch.setenv('NGAPMAP_ADMIN_PASSWORD_HASH',value)
        else:
            monkeypatch.delenv('NGAPMAP_ADMIN_PASSWORD_HASH')
        for method,url in PROTECTED+[('GET','/admin'),('POST','/api/admin/login')]:
            assert client.request(method,url).status_code==404
    assert not c.DB.exists()
    assert client.post('/api/admin/login',content='{',headers={'content-type':'application/json'}).status_code==404
    for path in ('/api/replay','/api/routes','/api/health'):
        assert client.get(path,params=dict(POINT,session='c'*32)).is_success


def test_login_required(client):
    for method,url in PROTECTED:
        assert client.request(method,url).status_code==401
    assert not c.DB.exists()


def test_page_headers(client,tmp_path,monkeypatch):
    monkeypatch.setattr(c,'ROOT',tmp_path)
    assert client.get('/admin').status_code==503
    # Tệp giả nằm trong thư mục tạm của pytest.
    page=tmp_path/'static'/'admin.html'
    page.parent.mkdir()
    page.write_text('admin test',encoding='utf8')
    result=client.get('/admin')
    assert result.text=='admin test'
    assert result.headers['cache-control']=='no-store'
    assert result.headers['x-frame-options']=='DENY'
    assert "frame-ancestors 'none'" in result.headers['content-security-policy']


def test_lockout(client,monkeypatch):
    now=int(app.time.time())
    monkeypatch.setattr(app.time,'time',lambda:now)
    for _ in range(5):
        assert client.post('/api/admin/login',json=dict(USER,password='wrong')).status_code==401
    assert client.post('/api/admin/login',json=USER).status_code==429
    now+=c.ADMIN_LOCKOUT_SECONDS
    assert client.post('/api/admin/login',json=USER).is_success
    token=client.cookies[c.ADMIN_COOKIE]
    now+=c.ADMIN_SESSION_TTL_SECONDS
    assert client.get('/api/admin/me').status_code==401
    assert not app.admin_sessions
    client.cookies.set(c.ADMIN_COOKIE,token)
    assert client.get('/api/admin/me').status_code==401


def test_origin_csrf_and_rotation(client,password_hash):
    bad={'Origin':'https://elsewhere.invalid'}
    assert client.post('/api/admin/login',headers=bad,json=USER).status_code==403
    invalid=client.post('/api/admin/login',json=dict(USER,bogus=True))
    assert invalid.status_code==422 and USER['password'] not in invalid.text
    first=client.post('/api/admin/login',json=USER,headers={'Origin':'https://testserver'})
    token=client.cookies[c.ADMIN_COOKIE]
    assert all(k in first.headers['set-cookie'].lower() for k in ('httponly','samesite=strict','secure','path=/'))
    assert token not in first.text and USER['password'] not in first.text and password_hash not in first.text
    assert hashlib.sha256(token.encode()).hexdigest() in app.admin_sessions
    assert token not in str(app.admin_sessions)
    second=client.post('/api/admin/login',json=USER)
    assert client.cookies[c.ADMIN_COOKIE]!=token and len(app.admin_sessions)==1
    me=client.get('/api/admin/me').json()
    assert me['csrfToken']==second.json()['csrfToken']!=first.json()['csrfToken']
    csrf={'X-CSRF-Token':me['csrfToken']}
    for method,url in WRITES:
        for headers in ({},{'X-CSRF-Token':'invalid'},dict(csrf,**bad),dict(csrf,Origin='http://testserver')):
            assert client.request(method,url,headers=headers,json={}).status_code==403
    token=client.cookies[c.ADMIN_COOKIE]
    assert client.post('/api/admin/logout',headers=csrf).is_success
    assert c.ADMIN_COOKIE not in client.cookies
    client.cookies.set(c.ADMIN_COOKIE,token)
    assert client.get('/api/admin/me').status_code==401


def test_review_and_config(logged,monkeypatch):
    device='abcdef0123456789'*2
    assert logged.post('/api/reports',json=dict(POINT,flooded=True,session='b'*32,device=device)).is_success
    reports='/api/admin/reports'
    result=logged.get(reports,params={'status':'pending'})
    item=result.json()['items'][0]
    assert device not in result.text and 'device' not in item and item['deviceMasked']=='***'+device[-6:]
    assert logged.get(reports,params={'status':CONFIG['reason']}).status_code==422
    review=dict(review_status='verified',reason=CONFIG['reason'])
    assert logged.patch(reports+'/99',json=review).status_code==404
    assert logged.patch(reports+'/1',json=dict(review,reason='x'*301)).status_code==422
    assert logged.patch(reports+'/1',json=review).is_success
    assert logged.get(reports,params={'status':'verified'}).json()['total']==1
    configs='/api/admin/configs'
    assert logged.post(configs,json=dict(CONFIG,payload={'x':'á'*2048})).status_code==422
    for v in (1,2):
        created=logged.post(configs,json=CONFIG).json()
        assert created['version']==v and not created['active']
        assert logged.post(f'{configs}/{v}/activate').is_success
    monkeypatch.setattr(c,'MAX_CONFIG_ROWS',2)
    assert logged.post(configs,json=CONFIG).status_code==409
    data=logged.get(configs).json()
    assert [i['active'] for i in data['items']]==[1,0]
    assert data['items'][0]['entity_key']==CONFIG['entity_key']
    assert logged.get(configs+'?limit=1&offset=1').json()['items'][0]['id']==1
    logs=logged.get('/api/admin/audit').json()
    assert logs['total']==5 and logs['items'][-1]['reason']==CONFIG['reason']
    assert logs['items'][-1]['report_id']==1
    assert json.loads(logs['items'][0]['before_json'])=={'active_id':1}
    overview=logged.get('/api/admin/overview').json()
    assert overview['counts']==dict(session_reports=1,config_versions=2,forecast_logs=0,admin_audit_logs=5)
    assert overview['reportsEnabled'] and overview['health']['status'] in ('ok','degraded')
    for name in ('reports','configs','forecasts','audit'):
        for query in ('limit=0','limit=101','offset=-1'):
            assert logged.get('/api/admin/'+name+'?'+query).status_code==422


def test_forecast_issue_and_csv(logged):
    url='/api/forecasts/issue'
    logs='/api/admin/forecasts'
    config_id=logged.post('/api/admin/configs',json=CONFIG).json()['id']
    assert logged.post(url,json=dict(POINT,theta=999,risk_level=0)).status_code==422
    assert logged.post(url,json=dict(POINT,config_version_id=99)).status_code==404
    assert logged.post(url,json=dict(POINT,horizon=25)).status_code==422
    params=dict(POINT,session='d'*32)
    reference=logged.get('/api/state',params=params).json()['zones'][0]
    for h in (15,30):
        result=logged.post(url,json=dict(POINT,horizon=h,config_version_id=config_id))
        assert result.is_success
        snap=result.json()['snapshot']
        assert snap['experimental']==(h==30) and snap['theta']!=999
        assert len(snap['indices'])==h and snap['indices'][:15]==reference['indices']
        if h==15:
            assert snap['risk_level']==reference['risk']
    for path in ('/api/replay','/api/routes','/api/health'):
        assert logged.get(path,params=params).is_success
    data=logged.get(logs).json()
    assert data['total']==2 and json.loads(data['items'][0]['snapshot_json'])==snap
    audits=logged.get('/api/admin/audit').json()
    assert [r['action'] for r in audits['items']]==['forecast.issue','forecast.issue','config.create']
    markers=['=SUM(1,2)','+1','-1','@a','\tx','\rx']
    with app.database() as db,db:
        db.executemany("""INSERT INTO forecast_logs(issued_at,scenario,seed,event,minute,zone,theta,horizon,risk_level,high,snapshot_json)
                       VALUES (0,1,0,?,0,0,1,15,1,0,'{}')""",[(v,) for v in markers])
    csv_response=logged.get(logs+'?format=csv')
    assert csv_response.headers['content-type'].startswith('text/csv; charset=utf-8')
    assert csv_response.headers['content-disposition']=='attachment; filename="forecast-logs.csv"'
    rows=list(csv.DictReader(io.StringIO(csv_response.text,newline='')))
    assert [r['event'] for r in rows[:6]]==["'"+v for v in reversed(markers)]


def test_audit_retention_and_rollback(logged,monkeypatch):
    monkeypatch.setattr(c,'MAX_AUDIT_ROWS',2)
    with app.database() as db,db:
        db.execute("INSERT INTO admin_audit_logs(actor,action,created_at) VALUES ('test','expired',1)")
    url='/api/admin/configs'
    assert logged.post(url,json=CONFIG).is_success
    assert logged.get('/api/admin/audit').json()['total']==1
    for _ in range(2):
        assert logged.post(url,json=CONFIG).is_success
    assert [r['config_version_id'] for r in logged.get('/api/admin/audit').json()['items']]==[3,2]
    with app.database() as db,db:
        db.execute("CREATE TRIGGER fail_audit BEFORE INSERT ON admin_audit_logs BEGIN SELECT RAISE(ABORT,'fail'); END")
    assert logged.post(url,json=CONFIG).status_code==503
    assert logged.get(url).json()['total']==3
