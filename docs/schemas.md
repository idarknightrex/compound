# Data schemas

The views read a handful of flat tables. Anything that can produce these tables can feed the app. All dates are `YYYY-MM-DD` in the athlete's local time. Units are metric: km, m, kg, degrees C, bpm, ms (HRV), watts, seconds. Blank means unknown, never zero.

The sample files in `sample-data/` follow these exactly.

## runs.csv — one row per run
`date, start, distance_km, pace_s_per_km, avg_hr_bpm, max_hr_bpm, avg_power_w, cadence_spm, shoe, shoe_src, temp_c, humidity, aqhi, uv, effort, lock_pct`

- `humidity`: relative humidity in percent, from the export. `aqhi` and `uv`: air quality (AQHI) and UV index, from your notes.
- `shoe_src`: `noted` when you recorded the shoe, `likely` when it was filled in from your rotation or cold-weather shoe (see methods 1.11). Likely shoes are always shown as likely.
- `lock_pct`: share of the run's moving seconds (after the first minute) whose heart rate was set aside because it followed the step rate. Blank for runs imported before 0.9.32; the app then estimates it from the excluded minutes.

## peaks.csv — runs with per-second data
`date, km, avg_power_w, avg_pace_s_per_km, p60_w, p300_w, pace60_s_per_km, pace300_s_per_km, low60_w, lowpace60_s_per_km, hold_pct, hr_drift_bpm, pw1, pw2, pw3, hr1, hr2, hr3, p10_w, p90_w, pace10_s_per_km, pace90_s_per_km`

- `p60_w` and `p300_w`: best 60-second and 300-second average power. `pace60_s_per_km` and `pace300_s_per_km`: the fastest 60 and 300 seconds of pace.
- `low60_w`, `lowpace60_s_per_km`: the weakest running minute. The lowest 60-second stretch after the first minute, with average speed of at least 1.8 m/s and no second under 1.0 m/s, so stops and walk breaks do not count as running.
- `hold_pct`: change in watts per heartbeat from the first to the second half of the middle 80% of the run, with cadence-locked heart rate removed. `hr_drift_bpm`: the change in average heart rate across the same halves.
- Power glitches are dropped before any of this: seconds where power is above 1.5 x (average power / average speed) x speed + 30 W.
- Any of the last four columns may be blank.

## swims.csv — one row per swim
`date, distance_m, avg_swolf, avg_hr_bpm, lane, duration_min, breast_len, free_len, clear_pct, lane_seq`

- `lane`: `clear`, `shared` or `busy`. A swim is `clear` when 75% or more of its lengths were clear, otherwise the worse state.
- `clear_pct`: share of lengths in a clear lane. `lane_seq`: lane per length in order, run-length coded (`C` clear, `S` shared, `B` busy), for example `C30,S10`.

## swimpeaks.csv — best and worst per swim
`date, dist_m, best_swolf, worst_swolf, fastest_lap_s, slowest_lap_s, lane, sw1, sw2, sw3, sc1, sc2, sc3, swolf10, swolf90`

## strokes.csv — per-stroke averages per swim
`date, stroke, lengths, swolf, time_s, strokes, in_master`

One row per stroke per swim: number of lengths, average SWOLF, seconds per length, strokes per length.

## sleep.csv and nights.csv — overnight signals
- `sleep.csv`: `date, sleep_hr_avg, sleep_hr_floor, hrv_ms`
- `nights.csv`: `date, sleep_hr, hrv, source`, one row per wake date. `source` is the sleep app; the sample data has none.

## days.csv — one row per day
`date, steps`

The day's step count, read from the Daily Summary in Health Export Kit files. When several exports cover a day, the highest count is kept, since an export taken mid-day has a partial count. The mosaic uses steps outside runs (the day's count less cadence x run minutes): above the usual day (the median of the 28 days before), they count as easy walking and show as the violet wash.

## other.csv — everything that is not a run or swim
`date, start, kind, minutes, type, avg_hr_bpm, max_hr_bpm, distance_km, effort, note`

### details (inside every session that is not a run or swim)
`date, start, type, output, minutes, avg_out, avg_hr, best60, best300, low60, p10, p90, hold_pct, hr_drift_bpm, hr_excl, lock_pct, o1, o2, o3, h1, h2, h3`

From second-by-second files of six minutes or more. `output` is `power` (W), `speed` (km/h) or empty when there is only heart rate. `best60` and `low60` are the best and weakest minute, `p10` and `p90` the ends of the middle 80% of steady minutes, `o1` to `o3` the output and `h1` to `h3` the heart rate by thirds of moving time. Runs and swims keep their own tables. `CompoundSports.sessions(tables)` returns all of them in one form. The sample data has its own `details.csv` with the same columns.

`type` is whatever the export calls the activity (Hockey, Yoga, Cycling, Underwater Diving…), or the name you gave it in Notes. Nothing is hard-coded: Settings, the day panel and "what came before" list the types found in your data. A watch session saved without a type arrives as `Session` and shows as "Workout (unnamed)" until you name it. `kind` is `walk` for walking and hiking, `mob` for everything else.

### terrain (inside every run, walk and ride with elevation)
`date, start, kind, type, km, up, down, steepUp, steepDown, step, prof, hills, flat, bands, footing, fixed`

`prof` is height above the lowest point every `step` metres. `hills` lists each climb and descent: `at, sec, from, len, m, grade, kmh, w, w20, hr, hr0, hrTop, gct, cad`. `flat` holds the same session's flat. `bands` holds seconds, km/h, watts and heart rate for seven gradients, split at −8, −4, −1.5, 1.5, 4 and 8%. `fixed` is how many metres of a jumping height sensor were levelled out. In the sample `terrain.csv` the lists are JSON text. No positions are kept.

## settings.json — personal constants
Kept beside the data, never in code. Every field is optional.

```
{
  "hrMax": 182, "hrRest": 52,
  "timeZone": "America/Toronto",
  "start": "2025-03-03",
  "blocks": [ {"name": "Base", "type": "build", "from": "2025-03-03", "why": "Steady distance"},
              {"name": "Niggle", "type": "injury", "from": "2025-05-05", "to": "2025-05-18"} ],
  "shoes": {"Road trainer A": "#8b5cf6", "Trail shoe B": "#84cc16"},
  "shoeInfo": {"Road trainer A": {"rot": true, "before": 120, "retireKm": 700},
               "Trail shoe B": {"cold": true, "retireKm": 800}},
  "coldBelow": -5,
  "savedAt": "2026-12-25T15:40:00.000Z"
}
```

- `hrMax`, `hrRest`: used for heart-rate-weighted load. Defaults 185 and 60.
- `blocks`: training blocks. `type` is one of `build`, `maintain`, `recovery`, `injury`, `returning`, `unstructured`; files from before 0.9.46 say `building`, `maintaining` or `injured` and are read as the new names. A block without `to` runs until the next one starts. Days in no block are unstructured. Optional: `why` (what it is for) and `goal` (a date, on a build). An archived block also has `arch`: `at` (the day it was archived), `v` (the app version), `note` (your words) and `sum`, the saved summary: days, runs, km, swims, swim km, how long the first and last stretches were (`e`, in days), each measure at the start and end (`rows`), and standout sessions (`best`).
- `shoes`: colours by shoe name. Shoes without one get a colour automatically.
- `shoeInfo`: per shoe, `rot` (in the everyday rotation), `cold` (the cold-weather shoe), `before` (km before your log starts), `retireKm`, `retired`. `coldBelow` is the temperature (°C) below which a run gets the cold shoe; default 0.
- `savedAt`: when the settings were last saved.
- `edits`: when each item was last changed, in milliseconds, for example `{"hrMax": 1798294265193, "shoe:Road trainer A": 1798294266858}`. The app writes it; it decides which copy of an item wins on import. Each block also has an `id`, so renaming it does not make a second one.

## compound-notes.csv — your notes per session
What no export records: the shoe, the lane, a corrected heart rate or temperature, a short note. Keep it beside your exports; it is read on import, and an edited copy is read again.

`date, start, kind, type, shoe, lane, clear_pct, lane_seq, effort, temp_c, aqhi, uv, footing, avg_hr_bpm, note, edited`

`footing` is `dry`, `wet`, `snow` or `ice`, for running, walking and cycling.

- `edited` holds the time each field was last changed (`effort:1798294265193 note:1798294266858`). The app writes it; leave it alone when you edit the file by hand.
- `kind` is `run`, `swim`, `walk` or `mob`. `type` names any other session (Hockey, say), which matters most for sessions your watch saved as a plain "Workout".
- The file is read on every import. Notes in the file and in the browser are merged field by field; the latest edit of each field wins, and a blank never erases a value unless you cleared it in the app. `start` (HH:MM) is optional; give it only when there are two sessions of that kind on one day.
- Any column left blank keeps what the files say. A filled column wins over the files.
- Lanes as in swims.csv: `clear`, `shared` or `busy`, with `clear_pct` and `lane_seq` when the lane changed during the swim.
