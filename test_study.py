import numpy as np
import config as c
import model as m
import study


def test_window_includes_15_not_onset():
    alerts = np.zeros(40,dtype=bool)
    alerts[[0,1,16]] = True
    assert study.counts(alerts,16)==(1,1,14)
    assert study.counts(alerts,None)==(0,3,0)
    assert study.counts(alerts,0)==(0,0,0)
    alerts[-1]=True
    assert study.counts(alerts,None,complete=True)==(0,3,0)


def test_routing_when_all_flooded():
    zones=[dict(data='Bình thường',state='Đang ngập',indices=[1.]*15,dry=None,retreat=10)]*3
    assert study.picks(zones)==(0,None,None)
    truth=np.zeros((3,30))
    truth[2,4]=10
    assert study.encounter(0,2,truth)
    assert not study.encounter(0,3,truth)


def test_study_matches_web(tmp_path,monkeypatch):
    import app
    monkeypatch.setattr(c,'DB',tmp_path/'clean.db')
    for sc in (1,6):
        frames=app.frames_for(sc,0,'a'*32)
        _,_,rain,water=m.storm(sc,0,c.TRAIN)
        fixed=m.profiles(m.train(sc,0))
        scores=[m.risk(r,p.theta,p.lag) for r,p in zip(rain,fixed)]
        for t,zones in study.departures(rain,water,fixed,scores):
            assert study.picks(zones)[2]==m.choose(frames[t]['zones'])['best']
            assert t+study.LAST_ETA<len(frames)


def test_published_summary():
    import csv
    import json
    published=json.loads((c.ROOT/'static/study.json').read_text(encoding='utf8'))
    def read(name):
        with (c.ROOT/'docs/study'/name).open(encoding='utf-8-sig') as f:
            return list(csv.DictReader(f))
    b2,rq=read('b2.csv'),read('rq3.csv')
    assert len(b2)==len(c.SCENARIOS)*c.SEEDS*6
    assert len(rq)==len(c.SCENARIOS)*c.SEEDS*3
    for sc in c.SCENARIOS:
        for seed in range(c.SEEDS):
            rs=[r for r in rq if int(r['scenario'])==sc and int(r['seed'])==seed]
            assert len({r['requests'] for r in rs})==len({r['paired'] for r in rs})==1
            for r in rs:
                assert int(r['paired_flooded'])<=int(r['paired'])<=int(r['suggestions'])<=int(r['requests'])
        for i in range(3):
            rows=[r for r in rq if int(r['scenario'])==sc and r['strategy']=='ABC'[i]]
            assert len(rows)==c.SEEDS
            np.testing.assert_allclose(published[str(sc)]['rq3'][i],
                [np.mean([float(r[k]) for r in rows]) for k in ('flood_rate','minutes','detour','abstention','paired_rate')])
            for flag,key in enumerate(('b2','full')):
                rows=[r for r in b2 if int(r['scenario'])==sc and r['model']=='M'+str(i) and int(r['full_window'])==flag]
                assert len(rows)==c.SEEDS
                np.testing.assert_allclose(published[str(sc)][key][i],
                    [np.mean([float(r[k]) for r in rows]) for k in ('precision','recall','f1')])


def test_baseline_destinations():
    import hashlib
    import json
    baseline=json.dumps(c.DESTINATIONS[:2],ensure_ascii=False).encode('utf8')
    assert hashlib.sha256(baseline).hexdigest()=='5d09d9b2a1dd722f53d7de96dfbf13bfe04adf074d6ee2e8b35906288a6b4699'
    assert (c.ROOT/'data/routes.json').read_bytes().startswith(baseline[:-1]+b', ')


def test_strategy_d_abstains_without_switching():
    paths=c.DESTINATIONS[2]['paths']
    zones=[dict(data='Bình thường',state='Chưa ghi nhận',indices=[.1]*15) for _ in c.ZONES]
    assert study.strategy_d(m.choose(zones,paths))==0
    zones[3]['indices'][-1]=1
    choice=m.choose(zones,paths)
    assert choice['best']==0 and not choice['routes'][1]['high']
    assert study.strategy_d(choice) is None
    assert study.encounter(0,0,np.zeros((6,15)),c.DESTINATIONS[1]['paths']) is None
