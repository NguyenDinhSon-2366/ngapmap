"""B2 và RQ3 độc lập. Chỉ chạy ngoại tuyến, không ghi vào results/."""
import csv
import json
from collections import Counter, defaultdict
from datetime import datetime, timezone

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


def departures(rain, water, fixed, scores, last_eta=LAST_ETA):
    # Giống frames_for khi chưa có phản ánh. Duy trì trạng thái qua cả các phút không xuất phát.
    last = [None]*len(fixed)
    streams = [m.statuses(w,None) for w in water]
    for t,zones in enumerate(zip(*streams)):
        if t+last_eta>=rain.shape[1]:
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


def avoid_flood(zones, paths):
    clear = [i for i,(_,_,visits,_) in enumerate(paths)
             if visits and all(zones[z]['state']!='Đang ngập' for z,_ in visits)]
    return min(clear,key=lambda i:paths[i][1],default=None)


def picks(zones):
    return FASTEST, avoid_flood(zones,c.ROUTES), m.choose(zones)['best']


def encounter(route,t,depth,paths=c.ROUTES):
    visits=paths[route][2]
    if not visits or any(t+eta>=depth.shape[1] for _,eta in visits):
        return None
    return any(depth[z,t+eta]>=c.FLOOD for z,eta in visits)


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
                hit = bool(encounter(route,t,depth))  # Giữ cách tính đã công bố của v1.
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


SPLITS = {'dev':range(10), 'holdout':range(100,110)}
WINDOWS = {c.H:(0,5,10), 30:(0,5,10,15)}
PENALTIES = (5,10,20,30,60)
HORIZONS = (5,10,15,30)
BOOTSTRAP = 1000
RNG_SEED = 42


def strategy_d(choice):
    best=choice['best']
    return best if best is not None and not choice['routes'][best]['high'] else None


def i5_errors(measured, truth30):
    forecast=m.projected(measured,horizon=max(HORIZONS))
    for h in HORIZONS:
        valid=np.isfinite(measured[:-h])
        yield h,(forecast[:-h,h-1]-truth30[h:])[valid]


def score_wait(row, decision, paths, t, depth):
    options=decision['options']
    row['requests']+=1
    row['recheck_while_flooded']+=any(r['status']=='recheck' for o in options for r in o['routes'])
    now=options[0]['best']
    wait=decision['best_wait']
    if now is None or wait is None:
        return
    selected=next(o for o in options if o['wait']==wait)
    # Hai quyết định đã khóa trước khi tra độ sâu mô phỏng.
    hit0=encounter(now,t,depth,paths)
    hit=encounter(selected['best'],t+wait,depth,paths)
    if hit0 is None or hit is None:
        return
    row['eligible_paired']+=1
    row['choose_wait_gt0']+=wait>0
    row['expected_win']+=selected['expected_win']
    row['actual_sim_win']+=hit0 and not hit
    row['actual_sim_loss']+=hit and not hit0
    row['flooded_w0']+=hit0
    row['flooded_selected']+=hit


def score_rq3(rows, choices, paths, t, depth):
    hits=[encounter(i,t,depth,paths) if i is not None else None for i in choices]
    paired=None not in hits
    for row,i,hit in zip(rows,choices,hits):
        row['requests']+=1
        if i is not None:
            row['suggestions']+=1
            row['minutes_total']+=paths[i][1]
        if hit is not None:
            row['scorable']+=1
            row['flooded']+=hit
            row['paired']+=paired
            row['paired_flooded']+=paired and hit
    for row,hit in zip(rows[2:],hits[2:]):
        if hit is not None:
            for other,ref in zip('AB',hits[:2]):
                if ref is not None:
                    row['paired_'+other]+=1
                    row['diff_'+other]+=int(hit)-int(ref)


def evaluate_v2(sc, seed):
    history=m.train(sc,seed)
    common,fixed=m.profiles(history,True),m.profiles(history)
    b2=np.zeros((2,3),dtype=int)
    errors=defaultdict(Counter)
    rq=defaultdict(lambda:[Counter() for _ in 'ABCD'])
    waits=defaultdict(Counter)
    paths_by_dest=[d['paths'] for d in c.DESTINATIONS]
    fastest=[min(range(len(p)),key=lambda i:p[i][1]) for p in paths_by_dest]
    last=[max(eta for _,_,v,_ in p for _,eta in v) for p in paths_by_dest]
    for event in range(c.TRAIN,c.TOTAL):
        true_rain,depth,rain,water=m.storm(sc,seed,event)
        truth30=m.rolling(true_rain,c.WINDOW)
        scores=[]
        for z,r in enumerate(rain):
            for h,e in i5_errors(r,truth30):
                errors[h].update(n=len(e),absolute=float(abs(e).sum()),signed=float(e.sum()),squared=float(e@e))
            wet=np.flatnonzero(depth[z]>=c.FLOOD)
            onset=int(wet[0]) if wet.size else None
            for i,p in enumerate((common[z],fixed[z])):
                values=m.risk(r,p.theta,p.lag,horizon=max(WINDOWS) if i else c.H)
                b2[i]+=counts(values[:,:c.H].max(axis=1)>=c.CUTS[-1],onset)
                if i:
                    scores.append(values)
        for t,zones in departures(rain,water,fixed,scores,last_eta=0):
            for dest,paths in enumerate(paths_by_dest):
                if t+last[dest]>=rain.shape[1]:
                    continue
                for h,windows in WINDOWS.items():
                    decision=m.evaluate_departures(zones,paths,windows,h)
                    score_wait(waits[dest,h],decision,paths,t,depth)
                    if h==c.H:
                        immediate=decision['options'][0]
                avoid=avoid_flood(zones,paths)
                for penalty in PENALTIES if dest==2 else (c.PENALTY,):
                    choice=immediate if penalty==c.PENALTY else m.choose(zones,paths,penalty)
                    choices=(fastest[dest],avoid,choice['best'],strategy_d(choice))
                    score_rq3(rq[dest,penalty],choices,paths,t,depth)
    f1=[ratio(int(2*tp),int(2*tp+fp+fn)) for tp,fp,fn in b2]
    return f1,rq,waits,errors


def combine(rows):
    total=Counter()
    for row in rows:
        total.update(row)
    return total


def bootstrap(diffs):
    if not diffs or None in diffs:
        return dict(mean_diff=None,ci_low=None,ci_high=None)
    rng=np.random.default_rng(RNG_SEED)
    means=rng.choice(diffs,size=(BOOTSTRAP,len(diffs)),replace=True).mean(axis=1)
    low,high=np.percentile(means,[2.5,97.5])
    return dict(mean_diff=float(np.mean(diffs)),ci_low=float(low),ci_high=float(high))


def label(h):
    return 'experimental' if h>c.H else 'official'


def wait_summary(rows):
    total=combine(rows)
    n=total['eligible_paired']
    return dict(total,skipped=total['requests']-n,wait_gt0_rate=ratio(total['choose_wait_gt0'],n),
                flood_rate_w0=ratio(total['flooded_w0'],n),flood_rate_selected=ratio(total['flooded_selected'],n))


def wait_ci(split,sc,dest,h,rows):
    stats=wait_summary(rows)
    ci=bootstrap([ratio(r['flooded_w0']-r['flooded_selected'],r['eligible_paired']) for r in rows])
    gate=None
    if (split,sc,dest,h)==('holdout','all','all',c.H):
        gate=ci['ci_low'] is not None and stats['wait_gt0_rate']>=0.05 and ci['ci_low']>0
    return dict(split=split,scenario=sc,destination=dest,metric='F3',comparison='W0-selected',
                horizon=h,label=label(h),paired=stats['eligible_paired'],wait_gt0_rate=stats['wait_gt0_rate'],
                **ci,gate0_pass=gate)


def rq_summary(rows):
    r=combine(rows)
    n,k=r['requests'],r['suggestions']
    return dict(requests=n,suggestions=k,scorable=r['scorable'],flooded=r['flooded'],
                flood_rate=ratio(r['flooded'],r['scorable']),minutes=ratio(r['minutes_total'],k),
                abstention=ratio(n-k,n),paired=r['paired'],paired_flooded=r['paired_flooded'],
                paired_rate=ratio(r['paired_flooded'],r['paired']))


def error_summary(rows):
    r=combine(rows)
    n=r['n']
    return dict(n=n,mae=r['absolute']/n,bias=r['signed']/n,rmse=float(np.sqrt(r['squared']/n)))

def run_v2():
    out=c.ROOT/'docs'/'study-v2'
    exports={name:[] for name in ('rq3.csv','departures.csv','i5-errors.csv','confidence.csv')}
    confidence=exports['confidence.csv']
    summary={}
    for split,seeds in SPLITS.items():
        results={}
        for sc in c.SCENARIOS:
            print(f'{split} · {sc}/6 · {c.SCENARIOS[sc]}',flush=True)
            results[sc]=[evaluate_v2(sc,seed) for seed in seeds]
            f1,rq,waits,errors=zip(*results[sc])
            key=dict(split=split,scenario=sc)
            confidence.append(dict(**key,metric='F1',comparison='M1-M0',full_window=0,
                                   **bootstrap([b-a if None not in (a,b) else None for a,b in f1])))
            for dest,penalty in sorted(rq[0]):
                for i,strategy in enumerate('ABCD'):
                    rows=[r[dest,penalty][i] for r in rq]
                    cell=dict(**key,destination=dest,penalty=penalty)
                    exports['rq3.csv'].append(dict(**cell,strategy=strategy,**rq_summary(rows)))
                    if dest==2 and strategy in 'CD':
                        for other in 'AB':
                            diff=[ratio(r['diff_'+other],r['paired_'+other]) for r in rows]
                            confidence.append(dict(**cell,metric='RQ3',comparison=strategy+'-'+other,
                                                   paired=sum(r['paired_'+other] for r in rows),**bootstrap(diff)))
            for dest,h in sorted(waits[0]):
                rows=[w[dest,h] for w in waits]
                exports['departures.csv'].append(dict(**key,destination=dest,horizon=h,label=label(h),
                                                      **wait_summary(rows)))
                confidence.append(wait_ci(split,sc,dest,h,rows))
            for h in HORIZONS:
                exports['i5-errors.csv'].append(dict(**key,h=h,label=label(h),**error_summary(e[h] for e in errors)))

        for h in WINDOWS:
            for dest in (*range(len(c.DESTINATIONS)),'all'):
                rows=[combine(results[sc][i][2][d,h] for sc in c.SCENARIOS
                              for d in range(len(c.DESTINATIONS)) if dest in (d,'all')) for i in range(len(seeds))]
                ci=wait_ci(split,'all',dest,h,rows)
                confidence.append(ci)
                if dest=='all':
                    summary.setdefault(split,{})[label(h)]=dict(**wait_summary(rows),ci=ci)
        all_runs=[run for group in results.values() for run in group]
        summary[split]['rq3_dest2']={s:rq_summary(rq[2,c.PENALTY][i] for _,rq,_,_ in all_runs)
                                     for i,s in enumerate('ABCD')}
        summary[split]['i5']={h:dict(label=label(h),**error_summary(e[h] for _,_,_,e in all_runs)) for h in HORIZONS}

    out.mkdir(parents=True,exist_ok=True)
    for name,rows in exports.items():
        fields=list(dict.fromkeys(k for row in rows for k in row))
        with (out/name).open('w',encoding='utf-8-sig',newline='') as f:
            writer=csv.DictWriter(f,fieldnames=fields)
            writer.writeheader()
            writer.writerows(rows)
    locked={k:getattr(c,k) for k in ('TANKS','CUTS','POINTS','PENALTY','FLOOD','CLEAR','TREND','QUORUM',
                                     'WINDOW','MEAN','H','TRAIN','TOTAL')}
    locked.update(H_exp=30,windows=WINDOWS,penalties=PENALTIES,horizons=HORIZONS,
                  seeds={k:list(v) for k,v in SPLITS.items()},bootstrap=BOOTSTRAP,rng_seed=RNG_SEED,
                  min_wait_rate=0.05,ci=0.95)
    manifest=dict(baseline='972142a',generated_at_utc=datetime.now(timezone.utc).isoformat(),
                  files=[*exports,'manifest.json'],config=locked,summary=summary,
                  f3_gate0_pass=summary['holdout']['official']['ci']['gate0_pass'],
                  notes=['F1 = M1 − M0. RQ3 = tỷ lệ gặp ngập của C/D trừ A/B trên từng cặp cùng lượt.',
                         'paired_rate trong rq3.csv dùng lượt chấm được của cả A/B/C/D. Ô trống là không xác định.',
                         'F3 = tỷ lệ gặp ngập W=0 trừ phương án chọn. Chỉ xét Gate 0 trên holdout chính thức gộp.',
                         'recheck_while_flooded đếm mỗi yêu cầu một lần nếu có nhánh cần kiểm tra lại ở bất kỳ W.',
                         'I5 tính theo mm trên từng vùng và phút có số đo mưa hữu hạn. H=30 là experimental.'])
    (out/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,allow_nan=False,indent=2),encoding='utf8')
    print('F3 Gate 0:',summary['holdout']['official']['ci'])


if __name__=='__main__':
    import argparse
    parser=argparse.ArgumentParser()
    parser.add_argument('--v2',action='store_true')
    if parser.parse_args().v2:
        run_v2()
    else:
        run()
