from pathlib import Path

ROOT = Path(__file__).resolve().parent
DB = ROOT / 'reports.sqlite'
RESULTS = ROOT / 'results'
HOST, PORT = '127.0.0.1', 8000
SCENARIOS = {1:'Khác đặc tính (cơ bản)', 2:'Cùng đặc tính', 3:'Nước dâng trễ',
             4:'Mưa thay đổi đột ngột', 5:'Thoát nước kém dần', 6:'Nhiễu và mất tín hiệu'}
SEEDS, TRAIN, TOTAL = 10, 20, 100
# Hệ số dòng chảy, thời gian trễ, năng lực thoát, hệ số tập trung
TANKS = [(0.9, 7, .48, .64), (.86, 10, .50, .65), (.84, 13, .49, .68)]
PULSES, LENGTH, GAP, INTENSITY = (1,3), (9,25), (3,17), (.25,2.3)
START, TAIL = 5, 65
SLOW, DECAY, JUMP = 2, .55, (1.8, .2)
NOISE, BAD_NOISE, LOSS = (.045,.18), (.32,1.6), .09
FLOOD, CLEAR, TREND, QUORUM = 10, 15, .25, 2
WINDOW, MEAN, H = 30, 5, 15
DEFAULT, LAG, WEIGHT = 28.5, 30, 2
CUTS, POINTS, PENALTY = (.8, 1), (.1,.4,.8), 20
LEVELS = ['Thấp','Vừa','Cao']


# Tọa độ x, y trên bản đồ minh họa Leaflet CRS.Simple.
ZONES = [('Nguyễn Trãi', 344, 487),('Thái Hà', 469, 220),('Láng Hạ', 691, 378)]
A, B = [165,365], [847,305]
ROUTES = [
    ('Qua Nguyễn Trãi',15,[(0,6)], [A,[228,403],[344,487],[454,564],[522,601],[650,515],[712,472],[790,417],B]),
    ('Qua Thái Hà',18,[(1,9)], [A,[236,271],[319,168],[397,199],[469,220],[605,255],[714,280],B]),
    ('Qua Láng Hạ',13,[(2,11)], [A,[295,351],[415,332],[523,337],[609,356],[691,378],[790,417],B])]
LABELS = ['Mưa dự kiến','Mưa tương lai thật • không dùng được trong thực tế']


DEMO_SEED, DEMO_MINUTE, MAX_SEED = 0, 75, 99999
REPORT_TTL = 15
MAP_HEIGHT, MAP_WIDTH = 760, 1000


STORY_SCENARIO, STORY_SEED, STORY_ZONE, STEP_SECONDS = 1, 30, 0, 15
