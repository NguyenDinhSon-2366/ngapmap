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
events=rows('tran_mua_phat_lai')
measured=rows('mua_do_duoc')
limits=rows('nguong_cong_bo')
comparison=rows('mua-da-doi-chieu')
if (len(points),len(events),len(history))!=(6,5,44):raise ValueError('Thiếu dữ liệu')
for p in points:
    if not p['ten'] or not 20.990<=float(p['vi_do'])<=21.022 or not 105.835<=float(p['kinh_do'])<=105.882:raise ValueError(p)
for r in history:
    if r['loai'] not in ('ngap','dong_nuoc','nguy_co'):raise ValueError(r)
for r in limits:
    if not (2000<=int(r['nam'])<=2100 and 0<int(r['thoi_luong_phut'])<=4320 and re.fullmatch(r'[<>]?=?\d+(-\d+)?',r['luong_mua_mm'])):raise ValueError(r)
for e in events:
    e['minutes']=int((datetime.fromisoformat(e['den_luc'])-datetime.fromisoformat(e['tu_luc'])).total_seconds()/60)
    if not e['tram'] or not 1<=e['minutes']<=1440 or float(e['luong_mua_mm'])<=0:raise ValueError(e)

def routes():
    result=[]
    for i,d in [(17,'Thanh Nhàn'),(0,'Vĩnh Tuy')]:
        url,raw=json.loads((ROOT/'work'/f'osrm{i}.json').read_text())
        paths=[]
        for r in raw['routes']:
            xy=r['geometry']['coordinates']
            durations=r['legs'][0]['annotation']['duration']
            visits=[]
            for z,p in enumerate(points):
                distances=[math.hypot((x-float(p['kinh_do']))*104000,(y-float(p['vi_do']))*111000) for x,y in xy]
                if min(distances)<=50:
                    visits.append((z,max(1,round(sum(durations[:distances.index(min(distances))])/60))))
            name='Qua '+(['Minh Khai','Mạc Thị Bưởi','Bạch Mai','Bà Triệu','Hàng Chuối','Đại Cồ Việt'][visits[0][0]] if visits else 'tuyến ngoài điểm đo')
            paths.append([name,round(r['duration']/60,2),visits,xy])
        if not any(p[2] for p in paths):raise ValueError(d)
        result.append(dict(name=d,url=url,paths=paths))
    (ROOT/'data/routes.json').write_text(json.dumps(result,ensure_ascii=False),encoding='utf8')

if __name__=='__main__':routes()
