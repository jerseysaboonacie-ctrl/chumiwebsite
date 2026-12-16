"""Writes tests/unit/tables/*.json. Run by the test author before any code exists; written from CONTRACTS.md only
(1.4 for prices, 5 for distances, 6 for hours). It uses brute force on purpose (minute scan, exact integers) and
shares no code with src/. The output is frozen: builders never run or edit this.
Usage: python3 tests/oracle/gen_tables.py"""
import json, math, os, random
from datetime import datetime, timedelta

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "unit", "tables")

def write(name, rows):
    with open(os.path.join(OUT, name), "w") as f:
        f.write("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False) for r in rows) + "\n]\n")

# --- prices: size x required option x optional options x qty x reward x fee, every combination
sizes = {"s": 4000, "m": 5000, "l": 6025}
need = {"low": 0, "high": 300}
extras = {"": 0, "a": 1000, "b": 1550, "ab": 2550}
rows = []
for sk, sv in sizes.items():
    for nk, nv in need.items():
        for ek, ev in extras.items():
            for q in (1, 2, 99):
                for reward in (0, 2000, 99999999):
                    for fee in (0, 2550):
                        unit = sv + nv + ev
                        sub = sum([unit] * q)
                        disc = reward if reward < sub else sub
                        rows.append([sk, nk, ek, q, reward, fee, unit, sub, disc, sub - disc + fee])
write("price-combos.json", rows)

# --- distances
R = 6371008.8
def raw(a, b):
    p1, p2 = math.radians(a[0]), math.radians(b[0])
    dp, dl = math.radians(b[0] - a[0]), math.radians(b[1] - a[1])
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * R * math.asin(min(1.0, math.sqrt(h)))
pts = [(1.0, 1.0), (1.00001, 1.0), (1.0, 1.02), (1.01, 1.01), (0.99, 0.98), (13.7563, 100.5018), (13.75, 100.5), (18.7883, 98.9853),
       (-33.8688, 151.2093), (51.5074, -0.1278), (89.9, 10.0), (-89.9, -170.0), (1.0, 179.999), (1.0, -179.999), (0.0, 0.0), (0.0, 180.0)]
d = []
for i, a in enumerate(pts):
    for b in pts[i:]:
        x = raw(a, b)
        assert abs(x - math.floor(x) - 0.5) > 1e-4, (a, b, x)   # no rounding tie: every correct implementation agrees
        d.append([a[0], a[1], b[0], b[1], math.floor(x + 0.5)])
write("distances.json", d)

# pins (5 decimals) whose whole-metre distance from (1,1) is exactly the wanted one, on four bearings
shop = (1.0, 1.0)
wanted = [0, 1, 999, 1000, 1001, 1999, 2000, 2001, 2999, 3000, 3001]
pins = []
for name, dy, dx in (("north", 1, 0), ("east", 0, 1), ("south-west", -1, -1), ("north-east", 1, 1)):
    for w in wanted:
        best = None
        for k in range(0, 4000):
            p = (round(1 + dy * k / 1e5, 5), round(1 + dx * k / 1e5, 5))
            x = raw(shop, p)
            if math.floor(x + 0.5) == w and abs(x - math.floor(x) - 0.5) > 0.02:
                if best is None or x > best[1]: best = (p, x)      # the farthest one: often above the whole metre
        if best: pins.append([name, best[0][0], best[0][1], w])
write("pins.json", pins)

# a pin whose unrounded distance is 3001 m but whose 5-decimal pin is 3000 m, and the reverse
pre = []
for k in range(2600, 2800):
    for e in (4.5e-6, -4.5e-6):
        p = round(1 + k / 1e5, 5); u = p + e
        a, b = raw(shop, (u, 1.0)), raw(shop, (p, 1.0))
        if {math.floor(a + .5), math.floor(b + .5)} == {3000, 3001} and abs(a % 1 - .5) > .02 and abs(b % 1 - .5) > .02:
            pre.append([float("%.7f" % u), p, math.floor(a + .5), math.floor(b + .5)])
write("pins-before-rounding.json", pre)

# --- hours: minute scan over Bangkok wall-clock minutes
EPOCH = datetime(1970, 1, 1)
DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
def mins(t): return int(t[:2]) * 60 + int(t[3:])
def state(h, now_ms):
    local = EPOCH + timedelta(milliseconds=now_ms, hours=7)
    today = datetime(local.year, local.month, local.day)
    start = today - timedelta(days=1)
    total = 62 * 1440                                            # yesterday .. +60 days
    grid = bytearray(total + 1440)
    special = {s["date"]: s["intervals"] for s in h["special"]}
    for i in range(62):
        day = start + timedelta(days=i)
        key = day.strftime("%Y-%m-%d")
        for x in special.get(key, h["weekly"][DAYS[day.weekday()]]):
            a, b = mins(x["open"]), mins(x["close"])
            if b < a: b += 1440
            for m in range(i * 1440 + a, i * 1440 + b): grid[m] = 1
    t = (local - start) // timedelta(minutes=1)
    cur = grid[t]
    end = total
    n = t
    while n < end and grid[n] == cur: n += 1
    if n >= end: change = None
    else: change = (start + timedelta(minutes=n) - timedelta(hours=7) - EPOCH) // timedelta(milliseconds=1)
    return ["open" if cur else "closed", change]

def iv(a, b): return {"open": a, "close": b}
wk = lambda **k: {d: k.get(d, []) for d in DAYS}
configs = {
    "fixture": json.load(open(os.path.join(OUT, "..", "..", "fixtures", "content", "shop.json")))["hours"],
    "nights": {"timezone": "Asia/Bangkok", "weekly": wk(fri=[iv("20:00", "04:00")], sat=[iv("20:00", "04:30")], sun=[iv("21:15", "03:00")]),
               "special": [{"date": "2026-12-31", "intervals": [iv("20:00", "06:00")], "note": None}, {"date": "2027-01-01", "intervals": [], "note": None}]},
    "late-special": {"timezone": "Asia/Bangkok", "weekly": wk(), "special": [{"date": "2027-01-28", "intervals": [iv("09:00", "24:00")], "note": None}, {"date": "2027-01-29", "intervals": [iv("00:00", "12:00")], "note": None}]},
    "always": {"timezone": "Asia/Bangkok", "weekly": {d: [iv("00:00", "24:00")] for d in DAYS}, "special": [{"date": "2027-02-01", "intervals": [iv("00:00", "23:59")], "note": None}]},
}
base = int((datetime(2026, 11, 20) - EPOCH).total_seconds() * 1000) - 7 * 3600_000
rnd = random.Random(20261129)
out = []
names = list(configs)
for i in range(500):
    n = names[i % len(names)]
    ms = base + rnd.randrange(0, 60 * 86400_000)
    if i % 5 == 0: ms -= ms % 900_000                             # on a quarter hour: exact edges
    if i % 10 == 1: ms = ms - ms % 900_000 - 1                     # 1 ms before one
    out.append([n, ms] + state(configs[n], ms))
write("open-states.json", out)
with open(os.path.join(OUT, "open-state-hours.json"), "w") as f: json.dump(configs, f, ensure_ascii=False, indent=1)
