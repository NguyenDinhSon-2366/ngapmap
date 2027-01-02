import csv, re, json, math
from datetime import datetime
from pathlib import Path
from urllib.parse import urlsplit

ROOT=Path(__file__).resolve().parent

def rows(name):
    with (ROOT/'data'/f'{name}.csv').open(encoding='utf-8-sig') as f:
        data=list(csv.DictReader(f))
    for row in data:
        url=urlsplit(row['url'])
        if url.scheme not in ('http','https') or not url.hostname or None in row or None in row.values():
            raise ValueError(name)
        for k,v in row.items():
            if k in ('ngay','tu_luc','den_luc') and v:
                datetime.fromisoformat(v)
            if k in ('luong_mua_mm','luong_mua_do_mm','open_meteo_cung_khoang_mm') and name!='nguong_cong_bo':
                if not 0<=float(v)<=3000:raise ValueError(v)
            if k=='do_sau_cm' and v and not re.fullmatch(r'\d{1,3}(-\d{1,3})?',v):raise ValueError(v)
    return data

points=rows('diem_ban_do')
history=rows('diem_ngap')
records=rows('diem_lich_su')
events=rows('tran_mua_phat_lai')
measured=rows('mua_do_duoc')
limits=rows('nguong_cong_bo')
comparison=rows('mua-da-doi-chieu')
if (len(points),len(events),len(history))!=(6,5,44):raise ValueError('Thiếu dữ liệu')
for p in points+records:
    if not p['ten'] or not 20.990<=float(p['vi_do'])<=21.022 or not 105.835<=float(p['kinh_do'])<=105.882:raise ValueError(p)
for r in history:
    if r['loai'] not in ('ngap','dong_nuoc','nguy_co'):raise ValueError(r)
for p in records:
    if p['loai'] not in {r['loai'] for r in history if r['ten_duong']==p['ten']}:raise ValueError(p)
for r in limits:
    if not (2000<=int(r['nam'])<=2100 and 0<int(r['thoi_luong_phut'])<=4320 and re.fullmatch(r'[<>]?=?\d+(-\d+)?',r['luong_mua_mm'])):raise ValueError(r)
for e in events:
    e['minutes']=int((datetime.fromisoformat(e['den_luc'])-datetime.fromisoformat(e['tu_luc'])).total_seconds()/60)
    if not e['tram'] or not 1<=e['minutes']<=1440 or float(e['luong_mua_mm'])<=0:raise ValueError(e)

def main_road(xy, roads):
    hits={}
    for x,y in xy:
        best_d,best_n=35.0,None
        for name,coords in roads:
            for cx,cy in coords:
                d=math.hypot((x-cx)*104000,(y-cy)*111000)
                if d<best_d:
                    best_d,best_n=d,name
        if best_n:
            hits[best_n]=hits.get(best_n,0)+1
    if not hits:
        return None
    top=max(hits,key=hits.get)
    return re.sub(r'^(Phố|Đường) ','',top)

def route_visits(r):
    xy=r['geometry']['coordinates']
    durations=[d for leg in r['legs'] for d in leg['annotation']['duration']]
    if len(durations)!=len(xy)-1:
        raise ValueError('Số đoạn OSRM không khớp hình học tuyến')
    visits=[]
    for z,p in enumerate(points):
        distances=[math.hypot((x-float(p['kinh_do']))*104000,(y-float(p['vi_do']))*111000) for x,y in xy]
        if min(distances)<=50:
            visits.append((z,max(1,round(sum(durations[:distances.index(min(distances))])/60))))
    return visits


def routes():
    geo_path=ROOT/'static/hanoi.geojson'
    roads=[]
    if geo_path.exists():
        for f in json.loads(geo_path.read_text('utf8'))['features']:
            p=f['properties']
            if f['geometry']['type']=='LineString' and p.get('n') and p.get('k') in ('primary','secondary','trunk','tertiary') and not p['n'].startswith('Cầu vượt'):
                roads.append((p['n'],f['geometry']['coordinates']))
    inputs=[]
    for i,d in [(17,'Thanh Nhàn'),(0,'Vĩnh Tuy')]:
        url,raw=json.loads((ROOT/'data'/f'osrm{i}.json').read_text('utf8'))
        inputs.append((d,url,raw['routes']))
    branches=json.loads((ROOT/'data/osrm_control.json').read_text('utf-8-sig'))['branches']
    if len(branches)!=2 or any(b['response']['code']!='Ok' or len(b['response']['routes'])!=1 for b in branches):
        raise ValueError('Cần hai nhánh OSRM đối chứng')
    inputs.append(('Ngô Quyền (đối chứng 2 vùng)',[b['url'] for b in branches],
                   [b['response']['routes'][0] for b in branches]))
    result=[]
    for d,url,routes_data in inputs:
        paths=[]
        for idx,r in enumerate(routes_data):
            xy=r['geometry']['coordinates']
            visits=route_visits(r)
            if len(result)==2 and (not any(z==3+idx for z,_ in visits) or any(eta>15 for _,eta in visits)):
                raise ValueError(f'Nhánh {idx+1} sai vùng hoặc vượt 15 phút')
            if visits:
                name='Qua '+['Minh Khai','Mạc Thị Bưởi','Bạch Mai','Bà Triệu','Hàng Chuối','Đại Cồ Việt'][visits[0][0]]
            else:
                road=main_road(xy,roads)
                name=('Qua '+road) if road else f'Tuyến {idx+1}'
            paths.append([name,round(r['duration']/60,2),visits,xy])
        if not any(p[2] for p in paths):raise ValueError(d)
        result.append(dict(name=d,url=url,paths=paths))
    target=ROOT/'data/routes.json'
    prefix=json.dumps(result[:2],ensure_ascii=False).encode('utf8')[:-1]
    if target.exists() and not target.read_bytes().startswith(prefix):
        raise ValueError('Hai điểm đến gốc đã thay đổi')
    target.write_text(json.dumps(result,ensure_ascii=False),encoding='utf8')


HANOI_YEARS = (2025, 2026)
HANOI_FILES = {
    'diem_ngap': 'ten_diem ten_duong quan_huyen mo_ta_vi_tri ngay gio_bat_dau gio_het_ngap do_sau_cm mo_ta_do_sau loai do_tin_cay kiem_tra',
    'tran_mua': 'ngay gio_bat_dau gio_tanh luong_mua_lon_nhat_mm tram_lon_nhat so_diem_ngap thoi_gian_rut',
    'mua_do_duoc': 'tram quan_huyen tu_luc den_luc luong_mua_mm do_tin_cay',
    'nguong_cong_bo': 'noi_dung luong_mua_mm thoi_luong_phut pham_vi nam',
    'du_an_thoat_nuoc': 'ten_cong_trinh khu_vuc_anh_huong ngay_van_hanh mo_ta',
}


def check_field(key, value):
    if key == 'url':
        url = urlsplit(value)
        return url.scheme in ('http', 'https') and url.hostname and not re.search(r'\s', value)
    if key in ('ngay', 'ngay_van_hanh', 'tu_luc', 'den_luc'):
        pattern = '%Y-%m-%d %H:%M' if key in ('tu_luc', 'den_luc') and ' ' in value else '%Y-%m-%d'
        return datetime.strptime(value, pattern).year in HANOI_YEARS
    if key.startswith('gio_'):
        return datetime.strptime(value, '%H:%M')
    if key in ('luong_mua_mm', 'luong_mua_lon_nhat_mm', 'do_sau_cm'):
        number = r'\d{1,3}' if key == 'do_sau_cm' else r'\d+(?:\.\d+)?'
        if not re.fullmatch(fr'(?:[<>]?{number}|{number}-{number})', value):
            return False
        parts = value.lstrip('<>').split('-')
        return 0 <= float(parts[0]) <= float(parts[-1]) <= 3000
    if key == 'so_diem_ngap':
        return re.fullmatch(r'>?\d+(?: \((?:trung tâm|nêu tên)\))?', value)
    if key == 'nam':
        return value in map(str, HANOI_YEARS)
    if key == 'thoi_luong_phut':
        return value.isdecimal() and 0 < int(value) <= 4320
    if key == 'loai':
        return value in ('ngap', 'nguy_co')
    if key == 'do_tin_cay':
        return value in ('A', 'B', 'C')
    return True


def hanoi_rows(name):
    path = ROOT/'data'/'hanoi_2025_2026'/f'{name}.csv'
    columns = HANOI_FILES[name].split() + ['url', 'trich_dan', 'trich_dan_nguyen_van']
    required = {'url', 'ngay', 'nam', 'loai', 'do_tin_cay', 'ten_diem'}
    data = []
    with path.open(encoding='utf-8-sig', newline='') as f:
        reader = csv.DictReader(f, strict=True)
        field = 'tiêu đề'
        try:
            if sorted(reader.fieldnames or []) != sorted(columns):
                raise ValueError('sai cột')
            for row in reader:
                field = 'số cột'
                if None in row or None in row.values():
                    raise ValueError('thiếu hoặc thừa ô')
                for field, value in row.items():
                    if (value or field in required) and not check_field(field, value):
                        raise ValueError('giá trị không hợp lệ')
                data.append(row)
        except (ValueError, csv.Error) as exc:
            raise ValueError(f'{path.name}, dòng {reader.reader.line_num}, {field}: {exc}') from exc
    if not data:
        raise ValueError(f'{path.name}: thiếu dữ liệu')
    return data


if __name__=='__main__':routes()
