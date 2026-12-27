import numpy as np
import pytest
import config as c
import model as m
import sources as s

def test_calibration():
    assert m.basins(np.repeat(45/120,120),1,20).max()<10
    assert m.historical(0,30)[1][0].max()>=10
    assert m.historical(3,30)[1][3].max()<10

@pytest.mark.parametrize('i',range(5))
def test_event(i):
    r,w=m.historical(i,30)
    e=s.events[i]
    assert abs(r.sum()-float(e['luong_mua_mm']))<.1
    assert not r[e['minutes']:].any()
    assert w.shape==(6,len(r))
    assert w[:,-1].max()<10
    assert all(p['url'] and 20.990<=float(p['vi_do'])<=21.022 and 105.835<=float(p['kinh_do'])<=105.882 for p in s.points)
