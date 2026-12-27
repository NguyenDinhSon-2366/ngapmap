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

def routes():
    geo_path=ROOT/'static/hanoi.geojson'
    roads=[]
    if geo_path.exists():
        for f in json.loads(geo_path.read_text('utf8'))['features']:
            p=f['properties']
            if f['geometry']['type']=='LineString' and p.get('n') and p.get('k') in ('primary','secondary','trunk','tertiary') and not p['n'].startswith('Cầu vượt'):
                roads.append((p['n'],f['geometry']['coordinates']))
    result=[]
    for i,d in [(17,'Thanh Nhàn'),(0,'Vĩnh Tuy')]:
        url,raw=json.loads((ROOT/'data'/f'osrm{i}.json').read_text('utf8'))
        paths=[]
        for idx,r in enumerate(raw['routes']):
            xy=r['geometry']['coordinates']
            durations=r['legs'][0]['annotation']['duration']
            visits=[]
            for z,p in enumerate(points):
                distances=[math.hypot((x-float(p['kinh_do']))*104000,(y-float(p['vi_do']))*111000) for x,y in xy]
                if min(distances)<=50:
                    visits.append((z,max(1,round(sum(durations[:distances.index(min(distances))])/60))))
            if visits:
                name='Qua '+['Minh Khai','Mạc Thị Bưởi','Bạch Mai','Bà Triệu','Hàng Chuối','Đại Cồ Việt'][visits[0][0]]
            else:
                road=main_road(xy,roads)
                name=('Qua '+road) if road else f'Tuyến {idx+1}'
            paths.append([name,round(r['duration']/60,2),visits,xy])
        if not any(p[2] for p in paths):raise ValueError(d)
        result.append(dict(name=d,url=url,paths=paths))
    (ROOT/'data/routes.json').write_text(json.dumps(result,ensure_ascii=False),encoding='utf8')

if __name__=='__main__':routes()
