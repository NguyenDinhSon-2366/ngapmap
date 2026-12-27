import json, math, re, sys, urllib.parse, urllib.request, gzip, time
from collections import defaultdict
from pathlib import Path

def fetch(q):
    for host in ['overpass-api.de','overpass.private.coffee','overpass.kumi.systems']:
        try:
            url='https://'+host+'/api/interpreter?data='+urllib.parse.quote(q)
            with urllib.request.urlopen(urllib.request.Request(url, headers={'Accept-Encoding':'gzip','User-Agent':'NgapMap/1.0 (Hanoi research)'}),timeout=40) as r:
                raw=r.read()
                if raw.startswith(b'\x1f\x8b'): raw=gzip.decompress(raw)
                return json.loads(raw)['elements']
        except Exception as e:print(host,e,flush=True)
    raise RuntimeError('Không lấy được dữ liệu')

def build():
    features={}
    q='[out:json][timeout:60][bbox:20.990,105.835,21.022,105.882];(way[highway];way[building];way[natural=water];way[leisure=park];way[waterway];);out geom qt;'
    raw=Path('work/osm.json')
    elements=json.loads(raw.read_bytes())['elements'] if raw.exists() else fetch(q)
    for way in elements:
        t=way['tags']
        pts=[[round(a['lon'],5),round(a['lat'],5)] for a in way['geometry']]
        kind=t.get('highway') or ('building' if 'building' in t else 'park' if 'leisure' in t else 'water')
        polygon=kind in ('building','park','water') and len(pts)>3 and pts[0]==pts[-1]
        features[way['id']]=dict(type='Feature',properties=dict(k=kind,n=t.get('name','')),geometry=dict(type='Polygon' if polygon else 'LineString',coordinates=[pts] if polygon else pts))
    if not features:raise ValueError('Không có dữ liệu')
    Path('static/hanoi.geojson').write_text(json.dumps(dict(type='FeatureCollection',features=list(features.values())),ensure_ascii=False,separators=(',',':')),encoding='utf8')

def places(points):
    # Các đoạn cách nhau dưới 1,5 km là cùng một đường. Nơi có nhiều đoạn nhất đứng đầu.
    left,groups=set(points),[]
    while left:
        group=[left.pop()]
        for a in group:
            near={b for b in left if math.hypot((a[0]-b[0])*103.8,(a[1]-b[1])*110.6)<1.5}
            left-=near;group+=near
        x,y=(sum(p[i] for p in group)/len(group) for i in (0,1))
        groups.append((-len(group),min(group,key=lambda p:((p[0]-x)**2+(p[1]-y)**2,p))))
    return [list(p) for _,p in sorted(groups)]

def streets():
    q='[out:json][timeout:60];area["ISO3166-2"="VN-HN"]->.h;way(area.h)[highway~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street)$"][name][name!~"^(Ngõ|Ngách|Hẻm|Ngo |Kiệt)"];out tags center qt;'
    raw=Path('work/ways.json')
    names=defaultdict(list)
    for way in json.loads(raw.read_bytes()) if raw.exists() else fetch(q):
        c=way['center']
        names[re.sub('^(Phố|Đường) ','',way['tags']['name'])].append((round(c['lon'],5),round(c['lat'],5)))
    if not names:raise ValueError('Không có dữ liệu')
    Path('static/duong.json').write_text(json.dumps({n:places(names[n]) for n in sorted(names)},ensure_ascii=False,separators=(',',':')),encoding='utf8')

if __name__=='__main__':streets() if sys.argv[1:]==['duong'] else build()
