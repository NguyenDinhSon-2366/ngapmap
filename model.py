from bisect import bisect_right
from typing import NamedTuple
import numpy as np
import config as c


def storm(scenario, seed, event):
    rng = np.random.default_rng([seed, event])
    def draw(bounds):
        return int(rng.integers(bounds[0], bounds[1]+1))

    blocks = [np.zeros(c.START)]
    for i in range(draw(c.PULSES)):
        if i:
            blocks.append(np.zeros(draw(c.GAP)))
        pulse = np.full(draw(c.LENGTH), rng.uniform(*c.INTENSITY))
        if scenario == 4:
            pulse *= np.where(np.arange(len(pulse)) < len(pulse)//2, *c.JUMP)
        blocks.append(pulse)

    rain = np.concatenate(blocks)
    tail = max(c.TAIL, int(rain.sum()/min(t[2] for t in c.TANKS)/(1-c.DECAY))+c.CLEAR)
    rain = np.pad(rain, (0,tail))
    depth = basins(rain,scenario,event)
    measured = []
    for values, sigma in zip((rain,depth), c.BAD_NOISE if scenario == 6 else c.NOISE):
        obs = np.maximum(0, values + rng.normal(0,sigma,depth.shape))
        if values is rain:
            obs[:,rain == 0] = 0
        if scenario == 6:
            obs[rng.random(depth.shape) < c.LOSS] = np.nan
        measured.append(obs)
    return rain, depth, *measured

def rolling(rain, k):
    total = np.r_[0., np.cumsum(rain)]
    return total[1:] - total[np.maximum(0,np.arange(1,len(total))-k)]


def fill_gaps(rain):
    # Chỉ dùng số đo gần nhất trong quá khứ cho các khoảng bị mất.
    valid = np.isfinite(rain)
    return np.where(valid, rain, 0)[np.maximum.accumulate(np.where(valid,np.arange(len(rain)),0))]


def projected(rain, oracle=None, horizon=c.H):
    x = fill_gaps(rain)
    sums = np.r_[0., np.cumsum(x)]
    h = np.arange(1,horizon+1)
    start = np.maximum(0, np.arange(1,len(x)+1)[:,None] + h - c.WINDOW)
    past = sums[1:,None] - sums[start]
    if oracle is None:
        return past + rolling(x,c.MEAN)[:,None]/c.MEAN*h
    future = np.cumsum(np.pad(oracle,(0,horizon)))
    return past + future[np.arange(len(x))[:,None]+h] - future[:len(x),None]


def measured30(rain):
    return rolling(fill_gaps(rain), c.WINDOW)


class Sample(NamedTuple):
    peak: float
    wet: bool
    curve: np.ndarray
    retreat: int | None


def sample(r30, water, rain=None):
    hits = np.flatnonzero(water >= c.FLOOD)
    curve = r30[:hits[0]+1] if hits.size else r30
    retreat = None
    if hits.size and rain is not None:
        wet = np.flatnonzero(rain > 0)
        if wet.size:
            below = np.flatnonzero((np.arange(len(water)) > max(hits[-1],wet[-1])) & (water < c.FLOOD))
            if below.size:
                retreat = int(below[0]-wet[-1]-1)
    return Sample(float(curve.max()), bool(hits.size), np.maximum.accumulate(curve), retreat)


def threshold(data, fallback=c.DEFAULT):
    dry = [x for x,y in data if not y]
    wet = [x for x,y in data if y]
    if not dry or not wet:
        return fallback
    if max(dry) < min(wet):
        return (max(dry)+min(wet))/2
    cuts = np.unique(dry+wet)
    fn = np.searchsorted(np.sort(wet),cuts)
    fp = len(dry)-np.searchsorted(np.sort(dry),cuts)
    return float(cuts[np.argmin(c.WEIGHT*fn + fp)])


class Profile(NamedTuple):
    theta: float
    lag: int
    retreat: float | None
    low: bool


def profiles(history, common=False):
    pool = [s[:2] for group in history for s in group]
    base = threshold(pool)
    result = []
    for group in history:
        theta = base if common else threshold([s[:2] for s in group], base)
        lags = [len(s.curve)-1-int(s.curve.searchsorted(theta)) for s in group
                if s.wet and s.peak >= theta]
        times = [s.retreat for s in group if s.retreat is not None]
        result.append(Profile(theta,max(lags,default=c.LAG),float(np.median(times)) if times else None,
                              len({s.wet for s in group}) < 2))
    return result


def observations(x,y):
    return [sample(measured30(r),w,r) for r,w in zip(x,y)]


def train(scenario, seed):
    history = [[] for _ in c.ZONES]
    for event in range(c.TRAIN):
        for group,s in zip(history,observations(*storm(scenario,seed,event)[2:])):
            group.append(s)
    return history


def risk(rain, theta, lag, oracle=None, horizon=c.H):
    if not np.isfinite(theta) or theta <= 0:
        raise ValueError('Cần ngưỡng mưa hữu hạn và dương')
    current = measured30(rain)
    future = projected(rain,oracle,horizon)
    peak = 0.
    last_active = 0
    held = np.zeros(len(rain))
    for i, value in enumerate(current):
        if not np.isfinite(rain[i]):
            continue
        if value >= theta or (peak < theta and value >= peak):
            last_active = i
        elif i-last_active > lag:
            peak = 0.
            last_active = i
        peak = max(peak,value)
        held[i] = peak
    result = np.maximum(held[:,None],future)/theta
    result[~np.isfinite(rain)] = np.nan
    return result


def cost(travel, points, penalty=c.PENALTY):
    by_zone = {}
    for z,point in points:
        by_zone[z] = max(point, by_zone.get(z,0))
    return travel + penalty*sum(by_zone.values())


def statuses(water, reports):
    # reports chứa phiếu mới nhất của từng thiết bị tại phút tương ứng.
    state, below = 'Chưa xác định', 0
    for i,d in enumerate(water):
        votes = reports[i] if reports else []
        flood = votes.count(True) >= c.QUORUM
        dry = votes.count(False) >= c.QUORUM
        known = np.isfinite(d)
        conflict = (flood and dry) or (known and ((d >= c.FLOOD and dry) or (d < c.FLOOD and flood)))
        data = 'Mâu thuẫn' if conflict else ('Bình thường' if known or flood or dry else 'Không có dữ liệu')
        if conflict:
            below = 0
        elif (known and d >= c.FLOOD) or flood:
            state,below = 'Đang ngập',0
        elif known or dry:
            below += 1
            if dry or (state == 'Đang ngập' and below >= c.CLEAR):
                state = 'Đã rút'
            elif state == 'Chưa xác định':
                state = 'Chưa ghi nhận'
        else:
            below = 0
            if state != 'Đang ngập':
                state = 'Chưa xác định'
        trend = 'Chưa rõ'
        if i>0 and known and np.isfinite(water[i-1]):
            diff = d-water[i-1]
            trend = 'Đang dâng' if diff>c.TREND else 'Đang rút' if diff < -c.TREND else 'Ổn định'
        yield dict(state=state,trend=trend,data=data,depth=round(float(d),1) if known else None)


def status(water, reports):
    return list(statuses(water,reports))[-1]


def _rank(zones, routes_config, penalty, horizon, wait):
    routes = []
    for name,travel,visits,path in routes_config:
        reasons,points,blocked,high = [],[],False,False
        status = 'eligible' if visits else 'insufficient'
        if not visits:
            reasons.append('Chưa có điểm theo dõi trên tuyến này')
        for z,eta in visits:
            eta += wait
            zone = zones[z]
            label = c.ZONES[z][0]
            indices = zone.get('indices')
            if eta > horizon or zone['data']!='Bình thường' or indices is None or len(indices)<eta:
                status = 'out_of_horizon' if eta > horizon else 'insufficient'
                reasons.append(label+' · chưa đủ căn cứ')
            elif zone['state']=='Đang ngập':
                if zone['dry'] is None or (zone['retreat'] is not None and zone['dry']+eta < zone['retreat']):
                    reasons.append(label+' · đang ngập, loại tuyến')
                    blocked = True
                    status = 'blocked'
                else:
                    status = 'recheck'
                    reasons.append(label+' · chờ và kiểm tra lại khi nước rút')
            else:
                level = bisect_right(c.CUTS,indices[eta-1])
                points.append((z,c.POINTS[level]))
                # Xét cả chân trời vì giờ tới tính theo ô tô, chưa tính kẹt xe.
                high |= max(indices[:horizon]) >= c.CUTS[-1]
                reasons.append(f'{label} · phút +{eta} · {c.LEVELS[level].lower()}')
        score = cost(travel,points,penalty) if visits and len(points)==len(visits) else None
        routes.append(dict(name=name,minutes=travel,score=score,reasons=reasons,path=path,
                           blocked=blocked,high=bool(high),status='blocked' if blocked else status))
    eligible = [i for i,r in enumerate(routes) if r['score'] is not None]
    return dict(routes=routes,best=min(eligible,key=lambda i:routes[i]['score'],default=None))


def choose(zones, routes_config=c.ROUTES, penalty=c.PENALTY, horizon=c.H):
    result = _rank(zones,routes_config,penalty,horizon,0)
    for route in result['routes']:
        del route['status']
    return result


def evaluate_departures(zones, routes_config, windows=(0,5,10), horizon=c.H, penalty=c.PENALTY):
    if any(w<0 for w in windows):
        raise ValueError('Thời gian chờ phải không âm')
    options = []
    for wait in sorted(set(windows) | {0}):
        option = _rank(zones,routes_config,penalty,horizon,wait)
        best, routes = option['best'],option['routes']
        score = routes[best]['score'] if best is not None else None
        total = None if score is None else score+wait
        statuses = {r['status'] for r in routes}
        status = next((s for s in ('eligible','recheck','blocked','out_of_horizon') if s in statuses),'insufficient')
        win = wait>0 and total is not None and options[0]['total_cost'] is not None and total<options[0]['total_cost']
        options.append(dict(option,wait=wait,status=status,total_cost=total,expected_score=score,expected_win=win))
    eligible = [o for o in options if o['best'] is not None]
    best = min(eligible,key=lambda o:(o['total_cost'],o['wait'])) if eligible else None
    return dict(options=options,best_wait=best['wait'] if best else None)




def basins(rain,scenario,event):
    tanks = [c.TANKS[1]]*len(c.ZONES) if scenario == 2 else c.TANKS
    depth = np.zeros((len(tanks),len(rain)))
    for z,(runoff,delay,drain,scale) in enumerate(tanks):
        if scenario == 3:
            delay *= c.SLOW
        if scenario == 5:
            drain *= 1-c.DECAY*event/(c.TOTAL-1)
        # Đáp ứng bể 1 với phần nước 1/delay chuyển sang bể 2 mỗi phút.
        transfer = np.convolve(rain*runoff, (1-1/delay)**np.arange(len(rain))/delay)[:len(rain)]
        net = np.cumsum(transfer-drain)
        depth[z] = (net - np.minimum.accumulate(np.minimum(net,0))) * scale

    return depth


def historical(index,seed):
    from sources import events
    e=events[index]
    n=e['minutes']
    rng=np.random.default_rng([seed,index])
    blocks=rng.uniform(.2,1.8,(n+9)//10)
    rain=np.repeat(blocks,10)[:n]
    rain*=float(e['luong_mua_mm'])/rain.sum()
    rain=np.pad(rain,(0,int(rain.sum()/.48)+65))
    return rain,basins(rain,1,c.TRAIN)
