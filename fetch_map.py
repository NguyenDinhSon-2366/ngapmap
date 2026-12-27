import json, urllib.parse, urllib.request, gzip, time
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
    raise RuntimeError('KhÃ´ng láº¥y Ä‘Æ°á»£c dá»¯ liá»‡u')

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
if __name__=='__main__':build()
