#!/usr/bin/env python3
"""Generate synthetic sample data for Compound.

Everything here is invented from a seeded random generator. It has the same
columns as the real tables (see docs/schemas.md) so the app can be developed
and demoed without anyone's health data.

    python3 tools/make_sample_data.py            # writes ./sample-data/*.csv
    python3 tools/make_sample_data.py --seed 7   # a different but repeatable set
"""
import argparse, csv, datetime as dt, json, math, os, random

p = argparse.ArgumentParser()
p.add_argument("--seed", type=int, default=2025)
p.add_argument("--out", default=os.path.join(os.path.dirname(__file__), "..", "sample-data"))
p.add_argument("--days", type=int, default=140)
a = p.parse_args()
rnd = random.Random(a.seed)
os.makedirs(a.out, exist_ok=True)
start = dt.date(2025, 3, 3)

def write(name, header, rows):
    with open(os.path.join(a.out, name), "w", newline="") as f:
        w = csv.writer(f); w.writerow(header); w.writerows(rows)

SHOES = ["Road trainer A", "Road trainer B", "Trail shoe"]
runs, peaks, swims, swimpeaks, strokes, nights, sleep, other = [], [], [], [], [], [], [], []
fitness = 0.0
for i in range(a.days):
    d = start + dt.timedelta(days=i)
    ds = d.isoformat()
    dow = d.weekday()
    fitness += 0.012                       # slow drift upward
    # sleep: every night, with a dip after hard days
    base_hrv = 62 + 6 * math.sin(i / 9) + rnd.gauss(0, 5)
    base_hr = 52 + 2 * math.sin(i / 13) + rnd.gauss(0, 1.2)
    nights.append([ds, round(base_hr), round(base_hrv, 1)])
    sleep.append([ds, round(base_hr, 1), round(base_hr - rnd.uniform(5, 9)), round(base_hrv, 1)])
    # run on most days except two rest days
    if dow in (2, 6) and rnd.random() < 0.8:
        pass                                # rest day
    elif rnd.random() < 0.85:
        km = rnd.choice([5.0, 5.2, 6.1, 7.0, 8.2, 10.1, 12.4, 15.0]) + rnd.uniform(-.2, .2)
        pace = 372 - 6 * fitness + rnd.gauss(0, 9) + (14 if km > 10 else 0)
        power = 212 + 4 * fitness + rnd.gauss(0, 8)
        hr = 132 + rnd.gauss(0, 6) + (4 if km > 10 else 0)
        cad = 160 + rnd.gauss(0, 3)
        temp = round(8 + 12 * math.sin((i - 40) / 55) + rnd.gauss(0, 3), 1)
        runs.append([ds, round(km, 2), round(pace), round(hr), round(power), round(cad),
                     rnd.choice(SHOES), temp])
        p60 = power * rnd.uniform(1.08, 1.2); p300 = power * rnd.uniform(1.03, 1.09)
        low = power * rnd.uniform(.62, .85)
        peaks.append([ds, round(km, 2), round(power), round(pace), round(p60, 1), round(p300, 1),
                      round(pace * rnd.uniform(.9, .96)), round(pace * rnd.uniform(.94, .99)),
                      round(low, 1), round(pace * rnd.uniform(1.05, 1.35)),
                      round(rnd.gauss(-3, 4), 1), round(rnd.gauss(7, 4), 1)])
    # swim two or three mornings a week
    if dow in (0, 3) and rnd.random() < .9:
        lane = rnd.choices(["clear", "shared", "busy"], [.5, .35, .15])[0]
        lengths = 40
        bs = round(lengths * rnd.uniform(.7, 1.0))
        fr = lengths - bs
        swolf = 50 - 0.5 * fitness + {"clear": 0, "shared": 1.5, "busy": 3.5}[lane] + rnd.gauss(0, .8)
        clear = {"clear": 100, "shared": rnd.randint(40, 70), "busy": rnd.randint(0, 30)}[lane]
        c = round(lengths * clear / 100)
        seq = "C%d,S%d" % (c, lengths - c) if 0 < c < lengths else ("C%d" % lengths if c else "S%d" % lengths)
        swims.append([ds, 1000, round(swolf, 1), round(126 + rnd.gauss(0, 4), 1), lane,
                      round(24 + rnd.gauss(0, 1.2), 1), bs, fr, clear, seq])
        swimpeaks.append([ds, 1000, round(swolf - rnd.uniform(8, 14)), round(swolf + rnd.uniform(5, 10)),
                          round(rnd.uniform(24, 30), 1), round(rnd.uniform(38, 44), 1), lane])
        if rnd.random() < .35:
          strokes.append([ds, "breast", bs, round(swolf + 1, 1), round(rnd.uniform(37, 40), 1), round(rnd.uniform(14, 15.5), 1), "yes"])
          if fr:
            strokes.append([ds, "free", fr, round(swolf - 8, 1), round(rnd.uniform(29, 32), 1), round(rnd.uniform(12.5, 14.5), 1), "yes"])
    # a mobility or walking session now and then
    if rnd.random() < .22:
        other.append([ds, "mob", round(rnd.uniform(40, 90), 1), rnd.choice(["Yoga", "Rolling"])])
    elif rnd.random() < .12:
        other.append([ds, "walk", round(rnd.uniform(20, 70), 1), "Walk"])

# daily steps: a second generator, so adding this left every other file unchanged
srnd = random.Random(7)
run_steps = {r[0]: r[5] * r[1] * r[2] / 60 for r in runs if r[5]}   # cadence x minutes
days_rows = []
for i in range(a.days):
    d = start + dt.timedelta(days=i)
    ds = d.isoformat()
    base = srnd.gauss(6500, 1500) + (2500 if d.weekday() >= 5 else 0) + (srnd.uniform(6000, 12000) if srnd.random() < .05 else 0)
    days_rows.append([ds, max(800, round(base + run_steps.get(ds, 0)))])
write("days.csv", "date,steps".split(","), days_rows)

# thirds, the middle 80% and the air: a third generator, for the same reason
trnd = random.Random(11)
hum = {}
for r in runs:
    h = max(30, min(98, round(trnd.gauss(68, 14))))
    smoke = r[0] >= "2025-06-01" and trnd.random() < .35          # a smoky stretch in early summer
    aqhi = trnd.randint(4, 8) if smoke else trnd.choice([2, 2, 3, 3, ""])
    hum[r[0]] = (h, aqhi)
for q, r in zip(peaks, runs):
    pw, hr = r[4], r[3]
    fade = trnd.gauss(4, 4) + (6 if (hum[r[0]][1] or 0) >= 4 else 0)     # heart rate climbs, more on smoky days
    ps = [round(pw * (1 + trnd.gauss(k, .02))) for k in (-.015, 0, .015)]
    hs = [round(hr - 5 + trnd.gauss(0, 1)), round(hr), round(hr + fade + trnd.gauss(0, 1))]
    spread = trnd.uniform(.05, .13)
    q += ps + hs + [round(pw * (1 - spread), 1), round(pw * (1 + spread), 1),
                    round(r[2] * (1 - spread * .7)), round(r[2] * (1 + spread * .7))]
for q, r in zip(swimpeaks, swims):
    sw = [round(r[2] + trnd.gauss(k, 1.1), 1) for k in (-.6, 0, .6)]
    q += sw + [round(x * .29, 1) for x in sw] + [round(r[2] - trnd.uniform(3, 6), 1), round(r[2] + trnd.uniform(3, 6), 1)]
runs = [r + list(hum[r[0]]) + [""] for r in runs]
write("runs.csv", "date,distance_km,pace_s_per_km,avg_hr_bpm,avg_power_w,cadence_spm,shoe,temp_c,humidity,aqhi,uv".split(","), runs)
write("peaks.csv", "date,km,avg_power_w,avg_pace_s_per_km,p60_w,p300_w,pace60_s_per_km,pace300_s_per_km,low60_w,lowpace60_s_per_km,hold_pct,hr_drift_bpm,pw1,pw2,pw3,hr1,hr2,hr3,p10_w,p90_w,pace10_s_per_km,pace90_s_per_km".split(","), peaks)
write("swims.csv", "date,distance_m,avg_swolf,avg_hr_bpm,lane,duration_min,breast_len,free_len,clear_pct,lane_seq".split(","), swims)
write("swimpeaks.csv", "date,dist_m,best_swolf,worst_swolf,fastest_lap_s,slowest_lap_s,lane,sw1,sw2,sw3,sc1,sc2,sc3,swolf10,swolf90".split(","), swimpeaks)
write("strokes.csv", "date,stroke,lengths,swolf,time_s,strokes,in_master".split(","), strokes)
write("nights.csv", "date,sleep_hr,hrv".split(","), nights)
write("sleep.csv", "date,sleep_hr_avg,sleep_hr_floor,hrv_ms".split(","), sleep)

# walks and a weekly ride with what a watch file gives (distance, heart rate, thirds): a fourth generator, for the same reason.
# Yoga and rolling keep time and heart rate only, as they do in real exports.
ornd = random.Random(19)
details, full = [], []
for i in range(3, a.days, 7):
    other.append([(start + dt.timedelta(days=i)).isoformat(), "mob", round(ornd.gauss(62, 8), 1), "Ride"])
for ds, kind, mins, typ in sorted(other):
    form = (dt.date.fromisoformat(ds) - start).days / max(1, a.days)
    if typ in ("Walk", "Ride"):
        ride = typ == "Ride"
        out = (ornd.gauss(118 + 14 * form, 5) if ride else ornd.gauss(5.3 + .3 * form, .2))      # watts, or km/h
        hr = round(ornd.gauss(124 if ride else 98, 4), 1)
        km = round(mins / 60 * (ornd.gauss(24, 1) if ride else out), 2)
        at = "18:45" if ride else "17:30"
        full.append([ds, kind, mins, typ, at, km, hr])
        per = out / hr if ride else out * 1000 / 60 / hr
        fade = ornd.gauss(3, 3)
        hs = [round(hr - fade, 1), hr, round(hr + fade, 1)]
        os3 = [round(out * (1 + ornd.gauss(0, .015)), 2) for _ in range(3)]
        w = ornd.uniform(.05, .12)
        details.append([ds, at, typ, "power" if ride else "speed", mins, round(out, 2), hr, round(out * 1.18, 2), round(out * 1.08, 2),
                        round(out * .8, 2), round(out * (1 - w), 2), round(out * (1 + w), 2)] + os3 + hs)
    else:
        full.append([ds, kind, mins, typ, "20:00", "", round(ornd.gauss(78, 4), 1)])
write("other.csv", "date,kind,minutes,type,start,distance_km,avg_hr_bpm".split(","), full)
write("details.csv", "date,start,type,output,minutes,avg_out,avg_hr,best60,best300,low60,p10,p90,o1,o2,o3,h1,h2,h3".split(","), details)
other = full
# the ground under each run: nearly flat, with a weekly visit to one hill in the last two months. A fifth generator.
trnd = random.Random(23)
terrain, hilly = [], set()
rows = [dict(zip(("date", "distance_km", "pace_s_per_km", "avg_hr_bpm", "avg_power_w"), r)) for r in runs]
for r in rows[-34:]:
    if r["distance_km"] < 8 and (not hilly or (dt.date.fromisoformat(r["date"]) - dt.date.fromisoformat(max(hilly))).days >= 6):
        hilly.add(r["date"])
for r in rows:
    km, w, v = float(r["distance_km"]), int(r["avg_power_w"]), 3600 / float(r["pace_s_per_km"])
    step = 5 * max(1, round(km * 1000 / 5 / 160))
    n = int(km * 1000 / step) + 1
    marks = [(1500, 220, -17.0), (1800, 230, 17.5), (2900, 220, -17.5), (3200, 230, 17.0)] if r["date"] in hilly and km > 3.8 else []
    z, h = [], 24.0
    ph = trnd.uniform(0, 6)
    for i in range(n):
        d = i * step
        h0 = sum(m * min(1, max(0, (d - a) / l)) for a, l, m in marks)
        z.append(h + h0 + 2.2 * math.sin(d / 420 + ph) + .8 * math.sin(d / 130 + 2 * ph))
    low = min(z)
    hs = []
    for p0, l, m in marks:
        up = m > 0
        kmh = v * (trnd.uniform(.68, .8) if up else trnd.uniform(.82, .98))
        sec = round(l / kmh * 3.6)
        hs.append({"at": round(p0 / v * 3.6), "sec": sec, "from": p0, "len": l, "m": m, "grade": round(m / l * 100, 1), "kmh": round(kmh, 1),
                   "w": round(w * (trnd.uniform(.97, 1.18) if up else trnd.uniform(.7, .8))), "w20": "", "hr": round(float(r["avg_hr_bpm"]) + (trnd.uniform(6, 12) if up else -7)),
                   "hr0": round(float(r["avg_hr_bpm"]) - 5), "hrTop": round(float(r["avg_hr_bpm"]) + 14), "gct": round(trnd.gauss(276 if up else 262, 5)), "cad": round(trnd.gauss(164 if up else 172, 2))})
    flat_up = round(km * trnd.uniform(3, 4.4))
    rise, fall = (round(sum(m for _, _, m in marks if m > 0)) + flat_up, round(-sum(m for _, _, m in marks if m < 0)) + flat_up)
    terrain.append([r["date"], "", "run", "", km, rise, fall, 0, 0, step, json.dumps([round(q - low, 1) for q in z], separators=(",", ":")),
                    json.dumps(hs, separators=(",", ":")), json.dumps({"sec": 1200, "kmh": round(v, 1), "w": w, "gct": 255, "cad": 170}, separators=(",", ":")), "dry", 0])
write("terrain.csv", "date,start,kind,type,km,up,down,steepUp,steepDown,step,prof,hills,flat,footing,fixed".split(","), terrain)
print("wrote", a.out, {"runs": len(runs), "swims": len(swims), "nights": len(nights), "other": len(other)})
