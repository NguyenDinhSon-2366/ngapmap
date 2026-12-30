import csv
import json

import pytest
from fastapi.testclient import TestClient

from app import app
import sources

client = TestClient(app)


def test_sources(monkeypatch, tmp_path):
    data = client.get('/api/sources').json()
    assert {'history', 'measured', 'limits', 'comparison'} <= data.keys()
    assert data['historyLatest'] == '2026-09-17'
    monkeypatch.setattr(sources, 'ROOT', tmp_path)
    assert client.get('/api/sources').json() == dict(data, historyLatest=None)
    monkeypatch.setattr(sources, 'hanoi_rows', lambda name: [{'loai': 'nguy_co', 'ngay': '2026-12-31'}])
    assert client.get('/api/sources').json()['historyLatest'] is None


def test_history():
    response = client.get('/api/history')
    assert response.status_code == 200
    data = response.json()
    assert {k: len(v) for k, v in data.items()} == {
        'diem_ngap': 277, 'tran_mua': 21, 'mua_do_duoc': 181,
        'nguong_cong_bo': 13, 'du_an_thoat_nuoc': 12,
    }
    assert sum(r['loai'] == 'nguy_co' for r in data['diem_ngap']) == 11
    assert any(r['do_sau_cm'] == '>20' for r in data['diem_ngap'])
    assert any(r['so_diem_ngap'] == '0 (trung tâm)' for r in data['tran_mua'])
    summary = client.get('/api/history?summary=true').json()
    assert summary['Minh Khai'] == {'count': 5, 'latest': '2026-09-10'}
    assert 'Nguyễn Công Trứ' not in summary
    assert client.post('/api/history').status_code == 405


@pytest.mark.parametrize('name,key,value', [
    ('diem_ngap', 'ngay', '2025-02-29'),
    ('diem_ngap', 'ngay', '2027-01-01'),
    ('diem_ngap', 'do_sau_cm', '30-10'),
    ('diem_ngap', 'gio_het_ngap', '24:01'),
    ('diem_ngap', 'loai', 'khac'),
    ('diem_ngap', 'do_tin_cay', 'D'),
    ('mua_do_duoc', 'luong_mua_mm', 'nan'),
    ('mua_do_duoc', 'den_luc', '2025-13-04'),
    ('tran_mua', 'so_diem_ngap', '-1'),
    ('tran_mua', 'luong_mua_lon_nhat_mm', '3001'),
    ('nguong_cong_bo', 'thoi_luong_phut', '0'),
    ('nguong_cong_bo', 'nam', '2024'),
    ('du_an_thoat_nuoc', 'url', 'javascript:alert(1)'),
])
def test_invalid_history(tmp_path, monkeypatch, name, key, value):
    row = sources.hanoi_rows(name)[0]
    row[key] = value
    folder = tmp_path/'data'/'hanoi_2025_2026'
    folder.mkdir(parents=True)
    with (folder/f'{name}.csv').open('w', encoding='utf-8-sig', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=row)
        writer.writeheader()
        writer.writerow(row)
    monkeypatch.setattr(sources, 'ROOT', tmp_path)
    with pytest.raises(ValueError, match=f'{name}.csv, dòng 2, {key}'):
        sources.hanoi_rows(name)
    if name == 'diem_ngap':
        response = client.get('/api/history')
        assert response.status_code == 500
        assert key in response.json()['detail']
        assert client.get('/api/sources').json()['historyLatest'] is None


def test_places():
    # Chỉ số trong `placed` của static/hanoi.js phải trỏ đúng nơi sau khi tạo lại duong.json.
    roads = json.loads((sources.ROOT/'static/duong.json').read_text('utf8'))
    for name, index, lon, lat in [
        ('Tô Hiệu', 0, 105.777, 20.966), ('Nguyễn Khuyến', 1, 105.840, 21.028), ('Lê Lợi', 0, 105.779, 20.969),
        ('Bà Triệu', 0, 105.850, 21.020), ('Phan Bội Châu', 0, 105.844, 21.026), ('Thành Công', 0, 105.815, 21.021),
        ('Đinh Tiên Hoàng', 0, 105.854, 21.030), ('Nguyễn Trãi', 0, 105.811, 20.997), ('Tây Sơn', 0, 105.824, 21.008),
        ('Huỳnh Thúc Kháng', 0, 105.808, 21.020), ('Lạc Long Quân', 0, 105.809, 21.061), ('Giải Phóng', 0, 105.841, 20.989),
    ]:
        assert roads[name][index] == pytest.approx([lon, lat], abs=.01), name
