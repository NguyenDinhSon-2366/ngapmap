import json
from collections import Counter

import numpy as np
import pytest
from fastapi.testclient import TestClient

import app
import config as c
import model as m
import sources
import study


def test_control_routes_and_legs():
    paths=c.DESTINATIONS[2]['paths']
    raw=json.loads((c.ROOT/'data/osrm_control.json').read_text('utf-8-sig'))
    assert len(paths)==len(raw['branches'])==2
    for z,(path,branch) in enumerate(zip(paths,raw['branches']),3):
        route=branch['response']['routes'][0]
        assert len(route['legs'])==2
        assert path[2]==[[z,3 if z==3 else 4]] and path[2][0][1]<=c.H
        assert path[3]==route['geometry']['coordinates']
        assert sources.route_visits(route)==[tuple(path[2][0])]
    _,x,y=c.ZONES[3]
    route=dict(geometry=dict(coordinates=[[0,0],[1,1],[x,y]]),
               legs=[dict(annotation=dict(duration=[seconds])) for seconds in (120,180)])
    assert sources.route_visits(route)==[(3,5)]
    route['legs'].pop()
    with pytest.raises(ValueError,match='OSRM'):
        sources.route_visits(route)


@pytest.mark.parametrize('h,windows',study.WINDOWS.items())
def test_no_future_observations(h,windows):
    t=20
    fixed=m.profiles(m.train(1,0))
    rain=np.ones((6,60))
    water=np.zeros_like(rain)
    paths=c.DESTINATIONS[2]['paths']

    def decide():
        scores=[m.risk(r,p.theta,p.lag,horizon=h) for r,p in zip(rain,fixed)]
        zones=next(z for minute,z in study.departures(rain,water,fixed,scores) if minute==t)
        result=m.evaluate_departures(zones,paths,windows,h)
        now=m.choose(zones,paths,horizon=h)
        option=result['options'][0]
        assert option['best']==now['best'] is not None
        assert [r['score'] for r in option['routes']]==[r['score'] for r in now['routes']]
        return result

    before=decide()
    rain[:,t+1:]=100
    water[:,t+1:]=50
    assert decide()==before


def test_horizon_missing_and_recheck():
    paths=[('test',6,[(0,10)],[])]
    zone=dict(data='Bình thường',state='Chưa ghi nhận',indices=[.1]*30)
    def options(h=15):
        return [o['status'] for o in m.evaluate_departures([zone],paths,(0,5,10,15),h)['options']]
    assert options()==['eligible','eligible','out_of_horizon','out_of_horizon']
    assert options(30)==['eligible']*4
    zone.update(state='Đang ngập',dry=1,retreat=16)
    assert options(30)==['blocked','recheck','recheck','recheck']
    zone.update(dry=None)
    assert options(30)==['blocked']*4
    zone.update(indices=[.1]*9)
    assert options(30)==['insufficient']*4
    assert m.evaluate_departures([zone],paths)['best_wait'] is None


def test_wait_cost_tie_and_simulated_loss():
    paths=[('test',6,[(0,1)],[])]
    zone=dict(data='Bình thường',state='Chưa ghi nhận',indices=[1]+[0]*14)
    result=m.evaluate_departures([zone],paths)
    assert result['best_wait']==5
    best=result['options'][1]
    assert best['expected_win'] and best['expected_score']==8 and best['total_cost']==13
    depth=np.zeros((1,15))
    depth[0,6]=10
    row=Counter()
    study.score_wait(row,result,paths,0,depth)
    assert row['actual_sim_loss']==row['expected_win']==1 and row['actual_sim_win']==0
    assert m.evaluate_departures([zone],paths,penalty=5)['best_wait']==0
    zone['indices'][0]=.8
    tied=m.evaluate_departures([zone],paths,windows=(5,0),penalty=50/3)
    assert tied['options'][0]['total_cost']==pytest.approx(tied['options'][1]['total_cost'])
    assert tied['best_wait']==0


def test_uniform_rain_i5():
    rain=np.ones(90)
    rain[:5]=0
    for h,e in study.i5_errors(rain,m.rolling(rain,30)):
        np.testing.assert_allclose(e[9:],0)
        assert len(e)==len(rain)-h


def test_destination_api(monkeypatch):
    monkeypatch.setenv('NGAPMAP_ENABLE_REPORTS','0')
    client=TestClient(app.app)
    params=dict(scenario=1,seed=0,minute=10,session='a'*32)
    for url in ('/api/routes','/api/state'):
        default=client.get(url,params=params).json()
        assert default==client.get(url,params=dict(params,destination=0)).json()
        data=client.get(url,params=dict(params,destination=2)).json()
        assert [r['path'] for r in data['routes']]==[p[3] for p in c.DESTINATIONS[2]['paths']]
        for invalid in (-1,3):
            assert client.get(url,params=dict(params,destination=invalid)).status_code==422


def test_gate_only_on_paired_official_holdout():
    rows=[Counter(requests=200,eligible_paired=100,choose_wait_gt0=5,flooded_w0=3,flooded_selected=2)
          for _ in range(10)]
    def gate(h=15):
        return study.wait_ci('holdout','all','all',h,rows)['gate0_pass']
    assert gate() is True and gate(30) is None
    rows[0]['choose_wait_gt0']=4
    assert gate() is False
    rows[0]['choose_wait_gt0']=5
    rows[0]['flooded_selected']=20
    assert gate() is False
