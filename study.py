"""B2 và RQ3 độc lập. Chỉ chạy ngoại tuyến, không ghi vào results/."""
import csv
import json
from collections import defaultdict

import numpy as np

import config as c
import model as m

FASTEST = min(range(len(c.ROUTES)), key=lambda i:c.ROUTES[i][1])
LAST_ETA = max(eta for _,_,visits,_ in c.ROUTES for _,eta in visits)


def counts(alerts, onset, complete=False):
    stop = len(alerts) if onset is None else onset
    if complete:
        stop = min(stop, max(0,len(alerts)-c.H))
    cut = stop if onset is None else min(stop,max(0,onset-c.H))
    tp = np.count_nonzero(alerts[cut:stop])
    return tp, np.count_nonzero(alerts[:cut]), stop-cut-tp


def departures(rain, water, fixed, scores):
    # Giống frames_for khi chưa có phản ánh. Duy trì trạng thái qua cả các phút không xuất phát.
    last = [None]*len(fixed)
    streams = [m.statuses(w,None) for w in water]
    for t,zones in enumerate(zip(*streams)):
        if t+LAST_ETA>=rain.shape[1]:
            break
        for z,r in enumerate(rain[:,t]):
            if r>0:
                last[z]=t
        if t%5:
            continue
        for z,zone in enumerate(zones):
            if not np.isfinite(rain[z,t]):
                zone['data']='Không có dữ liệu'
            zone.update(indices=scores[z][t].tolist(),retreat=fixed[z].retreat,
                        dry=None if last[z] in (None,t) else t-last[z]-1)
        yield t,zones


def picks(zones):
    clear = [i for i,(_,_,visits,_) in enumerate(c.ROUTES)
             if visits and all(zones[z]['state']!='Đang ngập' for z,_ in visits)]
    return FASTEST, min(clear,key=lambda i:c.ROUTES[i][1],default=None), m.choose(zones)['best']


def encounter(route,t,depth):
    return any(depth[z,t+eta]>=c.FLOOD for z,eta in c.ROUTES[route][2])


def evaluate(sc,seed):
    history = m.train(sc,seed)
    fixed = m.profiles(history)
    models = [m.profiles(history,True),fixed,fixed]
    b2 = np.zeros((3,2,3),dtype=int)
    rq = np.zeros((3,6),dtype=float)
    for event in range(c.TRAIN,c.TOTAL):
        _,depth,rain,water = m.storm(sc,seed,event)
        for i,group in enumerate(models):
            scores = [m.risk(r,p.theta,p.lag) for r,p in zip(rain,group)]
            if i==1:
                web_scores=scores
            for z,values in enumerate(scores):
                wet = np.flatnonzero(depth[z]>=c.FLOOD)
                start = int(wet[0]) if wet.size else None
                alerts = values.max(axis=1)>=c.CUTS[-1]
                b2[i,0] += counts(alerts,start)
                b2[i,1] += counts(alerts,start,complete=True)
        for t,zones in departures(rain,water,fixed,web_scores):
            choices = picks(zones)
            paired = None not in choices
            for i,route in enumerate(choices):
                rq[i,0] += 1
                if route is None:
                    continue
                hit = encounter(route,t,depth)
                rq[i,1:] += (1,hit,c.ROUTES[route][1],paired,paired and hit)
        for group,obs in zip(history,m.observations(rain,water)):
            group.append(obs)
        models[2] = m.profiles(history)
    return b2,rq


def ratio(a,b):
    return a/b if b else None


def run():
    out=c.ROOT/'docs'/'study'
    out.mkdir(parents=True,exist_ok=True)
    totals=defaultdict(list)
    with (out/'b2.csv').open('w',newline='',encoding='utf-8-sig') as bf, (out/'rq3.csv').open('w',newline='',encoding='utf-8-sig') as rf:
        bw,rw=csv.writer(bf),csv.writer(rf)
        bw.writerow(['scenario','seed','model','full_window','tp','fp','fn','precision','recall','f1'])
        rw.writerow(['scenario','seed','strategy','requests','suggestions','flooded','minutes_total','paired','paired_flooded','flood_rate','minutes','detour','abstention','paired_rate'])
        for sc in c.SCENARIOS:
            for seed in range(c.SEEDS):
                b2,rq=evaluate(sc,seed)
                for i,group in enumerate(b2):
                    for full,(tp,fp,fn) in enumerate(group):
                        stats=[ratio(tp,tp+fp),ratio(tp,tp+fn),ratio(2*tp,2*tp+fp+fn)]
                        bw.writerow([sc,seed,'M'+str(i),full,tp,fp,fn,*stats])
                        totals[sc,'full' if full else 'b2',i].append(stats)
                for i,(n,k,h,time,p,ph) in enumerate(rq):
                    stats=[ratio(h,k),ratio(time,k),ratio(time-k*c.ROUTES[FASTEST][1],k),ratio(n-k,n),ratio(ph,p)]
                    rw.writerow([sc,seed,'ABC'[i],int(n),int(k),int(h),time,int(p),int(ph),*stats])
                    totals[sc,'rq3',i].append(stats)
            print('Xong kịch bản',sc,flush=True)
    summary={}
    for (sc,key,i),rows in totals.items():
        means=[float(np.mean(v)) if (v:=[x for x in col if x is not None]) else None for col in zip(*rows)]
        summary.setdefault(sc,{}).setdefault(key,[]).append(means)
    (c.ROOT/'static'/'study.json').write_text(json.dumps(summary,allow_nan=False,indent=2),encoding='utf8')


if __name__=='__main__':
    run()
