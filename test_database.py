import sqlite3
from contextlib import closing

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

import app
import config as c


@pytest.fixture(autouse=True)
def isolated(tmp_path,monkeypatch):
    monkeypatch.setattr(c,'DB',tmp_path/'db.sqlite')
    monkeypatch.setenv('NGAPMAP_ENABLE_REPORTS','1')


def legacy(size):
    columns=['session TEXT','scenario INTEGER','seed INTEGER','minute INTEGER','zone INTEGER',
             'device TEXT','flooded INTEGER','created_at INTEGER','water_level TEXT'][:size]
    with closing(sqlite3.connect(c.DB)) as db,db:
        db.execute('CREATE TABLE session_reports('+','.join(columns)+')')
        db.executemany('INSERT INTO session_reports VALUES ('+','.join('?'*size)+')',
                       [('old',1,0,t,0,'device',1,123,'chua_ro')[:size] for t in (0,1)])


@pytest.mark.parametrize('size',[7,8,9])
def test_legacy_migration(size):
    legacy(size)
    before=c.DB.read_bytes()
    assert TestClient(app.app).get('/api/health').status_code==200
    assert c.DB.read_bytes()==before
    for _ in range(2):
        with app.database() as db:
            assert db.execute('PRAGMA user_version').fetchone()==(1,)
            assert db.execute('PRAGMA foreign_keys').fetchone()==(1,)
            assert db.execute('PRAGMA foreign_key_check').fetchall()==[]
            assert db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").fetchall()==[(t,) for t in sorted(app.TABLES)]
            rows=db.execute('SELECT session,scenario,seed,minute,zone,device,flooded,created_at,water_level,review_status FROM session_reports ORDER BY minute')
            assert rows.fetchall()==[('old',1,0,t,0,'device',1,123 if size>=8 else 0,
                                      'chua_ro' if size==9 else None,'pending') for t in (0,1)]


def test_rollback_after_rename():
    legacy(7)
    with closing(sqlite3.connect(c.DB)) as db:
        db.execute('CREATE TABLE config_versions(old TEXT)')
    with pytest.raises(HTTPException) as error:
        with app.database():
            pytest.fail('Migration should fail')
    assert error.value.status_code==503
    with closing(sqlite3.connect(c.DB)) as db:
        assert db.execute('PRAGMA user_version').fetchone()==(0,)
        assert len(db.execute('PRAGMA table_info(session_reports)').fetchall())==7
        assert db.execute('SELECT count(*) FROM session_reports').fetchone()==(2,)
        assert not db.execute('PRAGMA table_info(session_reports_v1)').fetchall()


def test_report_upsert_audit_and_retention(monkeypatch):
    client=TestClient(app.app)
    body=dict(scenario=1,seed=0,minute=0,zone=0,session='a'*32,device='b'*32,flooded=True)
    assert client.post('/api/reports',json=body).is_success
    with app.database() as db,db:
        rid=db.execute('SELECT id FROM session_reports').fetchone()[0]
        db.execute("UPDATE session_reports SET review_status='verified'")
        db.execute("INSERT INTO admin_audit_logs(actor,action,report_id,created_at) VALUES ('admin','review',?,1)",(rid,))
    assert client.post('/api/reports',json=dict(body,flooded=False,water_level='chua_ro')).is_success
    with app.database() as db:
        assert db.execute('SELECT id,flooded,water_level,review_status FROM session_reports').fetchall()==[(rid,0,'chua_ro','verified')]
        assert db.execute('SELECT report_id FROM admin_audit_logs').fetchone()==(rid,)
    monkeypatch.setattr(c,'MAX_REPORT_ROWS',1)
    assert client.post('/api/reports',json=dict(body,minute=1)).is_success
    with app.database() as db:
        assert db.execute('SELECT report_id FROM admin_audit_logs').fetchone()==(None,)


def test_index_fk_and_immutable_triggers():
    with app.database() as db,db:
        insert="INSERT INTO config_versions(kind,entity_key,version,payload_json,active,created_at) VALUES ('point','x',?,'{}',1,0)"
        key=db.execute(insert,(1,)).lastrowid
        with pytest.raises(sqlite3.IntegrityError):
            db.execute(insert,(2,))
        log="""INSERT INTO forecast_logs(id,issued_at,scenario,seed,minute,zone,config_version_id,theta,
               horizon,risk_level,high,snapshot_json) VALUES (1,0,1,0,0,0,?,1,15,0,0,'{}')"""
        with pytest.raises(sqlite3.IntegrityError):
            db.execute(log,(99,))
        db.execute(log,(key,))
        with pytest.raises(sqlite3.IntegrityError):
            db.execute('DELETE FROM config_versions')
        for sql in ('UPDATE forecast_logs SET high=1','DELETE FROM forecast_logs',log.replace('INSERT','INSERT OR REPLACE')):
            with pytest.raises(sqlite3.IntegrityError,match='immutable'):
                db.execute(sql,(key,) if '?' in sql else ())
        assert db.execute('SELECT high FROM forecast_logs').fetchall()==[(0,)]


def test_forecast_cap(monkeypatch):
    monkeypatch.setattr(c,'MAX_FORECAST_ROWS',1)
    monkeypatch.setenv('NGAPMAP_ADMIN_PASSWORD_HASH',app.hash_admin_password('local'))
    monkeypatch.setenv('NGAPMAP_ADMIN_USER','admin')
    monkeypatch.setattr(app,'admin_sessions',{})
    with TestClient(app.app) as client:
        auth=client.post('/api/admin/login',json={'username':'admin','password':'local'}).json()
        client.headers['X-CSRF-Token']=auth['csrfToken']
        body=dict(scenario=1,seed=0,zone=0,minute=1)
        assert client.post('/api/forecasts/issue',json=body).is_success
        assert client.post('/api/forecasts/issue',json=dict(body,minute=2)).status_code==409
    with app.database() as db:
        assert db.execute('SELECT minute FROM forecast_logs').fetchall()==[(1,)]
        assert db.execute('SELECT count(*) FROM admin_audit_logs').fetchone()==(1,)
