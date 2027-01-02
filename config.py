from pathlib import Path

ROOT = Path(__file__).resolve().parent
DB = ROOT / 'reports.sqlite'
RESULTS = ROOT / 'results'
HOST, PORT = '127.0.0.1', 8000
SCENARIOS = {1:'Khác đặc tính (cơ bản)', 2:'Cùng đặc tính', 3:'Nước dâng trễ',
             4:'Mưa thay đổi đột ngột', 5:'Thoát nước kém dần', 6:'Nhiễu và mất tín hiệu'}
SEEDS, TRAIN, TOTAL = 10, 20, 100
# Hệ số dòng chảy, thời gian trễ, năng lực thoát, hệ số tập trung
TANKS = [(0.9, 7, .48, .64), (.86, 10, .50, .65), (.88, 10, .48, .66), (.79, 15, .60, .53), (.83, 12, .54, .58), (.81, 14, .55, .55)]
PULSES, LENGTH, GAP, INTENSITY = (1,3), (9,25), (3,17), (.25,2.3)
START, TAIL = 5, 65
SLOW, DECAY, JUMP = 2, .55, (1.8, .2)
NOISE, BAD_NOISE, LOSS = (.045,.18), (.32,1.6), .09
FLOOD, CLEAR, TREND, QUORUM = 10, 15, .25, 2
WINDOW, MEAN, H = 30, 5, 15
DEFAULT, LAG, WEIGHT = 34.82, 30, 2
CUTS, POINTS, PENALTY = (.8, 1), (.1,.4,.8), 20
LEVELS = ['Thấp','Vừa','Cao']


import json
from sources import points
ZONES=[(p['ten'],float(p['kinh_do']),float(p['vi_do'])) for p in points]
DESTINATIONS=json.loads((ROOT/'data/routes.json').read_text('utf8'))
ROUTES=DESTINATIONS[0]['paths']
LABELS = ['Mưa dự kiến','Mưa tương lai thật • không dùng được trong thực tế']


DEMO_SEED, DEMO_MINUTE, MAX_SEED = 0, 75, 99999
REPORT_TTL = 15
REPORT_RETENTION_SECONDS = 86400
MAX_REPORT_ROWS = 5000
ROOM_MAX_ROOMS = 50
ROOM_MAX_MEMBERS = 10
ROOM_TTL_SECONDS = 3600
ROOM_INVITE_TTL_SECONDS = 600
ROOM_COOKIE = 'ngapmap_room_member'
WATER_LEVELS = ('duoi_mat_ca', 'den_mat_ca', 'tren_mat_ca', 'chua_ro')
ADMIN_SESSION_TTL_SECONDS = 1200
ADMIN_MAX_FAILURES = 5
ADMIN_LOCKOUT_SECONDS = 900
ADMIN_COOKIE = 'ngapmap_admin'
MAX_CONFIG_ROWS = 500
MAX_FORECAST_ROWS = 10000
MAX_AUDIT_ROWS = 5000
AUDIT_RETENTION_SECONDS = 30 * 86400
REPORT_REVIEW_STATUSES = ('pending', 'verified', 'rejected')
MAP_HEIGHT, MAP_WIDTH = 760, 1000


STORY_SCENARIO, STORY_SEED, STORY_ZONE, STEP_SECONDS = 11, 30, 2, 15
