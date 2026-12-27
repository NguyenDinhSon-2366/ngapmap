import csv
from collections import defaultdict
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import config as c
from model import storm, profiles, risk, train, observations

FIELDS = ['precision','recall','bo_sot','bao_nham','phut_truoc']
MODELS = ['M0','M1','M2']


def first(mask):
    found = np.flatnonzero(mask)
    return int(found[0]) if found.size else None


def score(start, alert):
    hit = start is not None and alert is not None and alert < start
    missed = start is not None and not hit
    false = start is None and alert is not None
    return int(hit),int(missed),int(false),start-alert if hit else None


def evaluate(scenario, seed, writer):
    history = train(scenario,seed)
    fixed = profiles(history)
    models = [profiles(history,True),fixed,fixed]
    counts = defaultdict(list)
    for event in range(c.TRAIN,c.TOTAL):
        truth,depth,rain,water = storm(scenario,seed,event)
        saved = []
        for mode in range(2):
            for m,group in enumerate(models):
                for z,p in enumerate(group):
                    indices = risk(rain[z],p.theta,p.lag,truth if mode else None)
                    alert = first(indices.max(axis=1) >= 1)
                    saved.append((mode,m,z,p,alert))
        for mode,m,z,p,alert in saved:
            start = first(depth[z] >= c.FLOOD)
            row = score(start,alert)
            writer.writerow([scenario,seed,event+1,z+1,c.LABELS[mode],MODELS[m],p.theta,p.lag,start,alert,*row])
            counts[mode,m].append(row)
        for group,s in zip(history,observations(rain,water)):
            group.append(s)
        models[2] = profiles(history)
    return {key:metrics(values) for key,values in counts.items()}


def metrics(rows):
    hits,missed,false,lead = np.array(rows,float).T
    tp,fn,fp = hits.sum(),missed.sum(),false.sum()
    return np.array([tp/(tp+fp) if tp+fp else np.nan,tp/(tp+fn) if tp+fn else np.nan,
                     fn,fp,np.nanmean(lead) if tp else np.nan])


def write_csv(name,rows):
    with (c.RESULTS/name).open('w',encoding='utf-8-sig',newline='') as f:
        csv.writer(f).writerows([[None if isinstance(v,float) and np.isnan(v) else v for v in row] for row in rows])


def run():
    c.RESULTS.mkdir(exist_ok=True)
    summary = [['kich_ban','nguon','mo_hinh','thong_ke',*FIELDS]]
    pairs = [['kich_ban','seed','nguon','so_sanh',*FIELDS]]
    with (c.RESULTS/'tung_tran.csv').open('w',encoding='utf-8-sig',newline='') as f:
        writer = csv.writer(f)
        writer.writerow(['kich_ban','seed','tran','vung','nguon','mo_hinh','theta','tre','ngap_luc','bao_luc','dung','bo_sot','bao_nham','phut_truoc'])
        for scenario in c.SCENARIOS:
            runs = [evaluate(scenario,s,writer) for s in range(c.SEEDS)]
            for mode,label in enumerate(c.LABELS):
                for m,name in enumerate(MODELS):
                    values = np.array([r[mode,m] for r in runs])
                    for stat,fn in [('TB',np.mean),('SD',np.std)]:
                        summary.append([scenario,label,name,stat,*[fn(x[np.isfinite(x)]) if np.isfinite(x).any() else None for x in values.T]])
                    if m:
                        for s,r in enumerate(runs):
                            pairs.append([scenario,s,label,name+'-'+MODELS[m-1],*(values[s]-r[mode,m-1])])
            print('Xong',scenario,flush=True)
    write_csv('tong_hop.csv',summary)
    write_csv('chenh_lech.csv',pairs)
    for mode,label in enumerate(c.LABELS):
        fig,axes = plt.subplots(2,1,figsize=(10,6),layout='constrained')
        fig.suptitle(label+' • trung bình ± độ lệch chuẩn qua 10 seed')
        for i,ax in enumerate(axes):
            for m,color in zip(MODELS,['#8092aa','#007a83','#e88231']):
                rows = [row[4+i] for row in summary[1:] if row[1]==label and row[2]==m]
                ax.bar(np.arange(1,7)+.24*(int(m[1])-1),rows[::2],.23,yerr=rows[1::2],label=m,color=color,capsize=3)
            ax.set(ylim=(0,1.15),ylabel=['Precision','Recall'][i],xlabel='Kịch bản')
            ax.legend(ncol=3,loc='upper right')
        fig.savefig(c.RESULTS/('doi_chieu.png' if mode else 'du_bao.png'),dpi=150)
        plt.close(fig)


if __name__ == '__main__':
    run()
