# Data schemas

The views read a handful of flat tables. Anything that can produce these tables can feed the app. All dates are `YYYY-MM-DD` in the athlete's local time. Units are metric: km, m, kg, degrees C, bpm, ms (HRV), watts, seconds. Blank means unknown, never zero.

The sample files in `sample-data/` follow these exactly.

## runs.csv — one row per run
`date, distance_km, pace_s_per_km, avg_hr_bpm, avg_power_w, cadence_spm, shoe, temp_c`

## peaks.csv — runs with per-second data
`date, km, avg_power_w, avg_pace_s_per_km, p60_w, p300_w, pace60_s_per_km, pace300_s_per_km, low60_w, lowpace60_s_per_km, hold_pct, hr_drift_bpm`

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
`date, dist_m, best_swolf, worst_swolf, fastest_lap_s, slowest_lap_s, lane`

## strokes.csv — per-stroke averages per swim
`date, stroke, lengths, swolf, time_s, strokes, in_master`

One row per stroke per swim: number of lengths, average SWOLF, seconds per length, strokes per length.

## sleep.csv and nights.csv — overnight signals
- `sleep.csv`: `date, sleep_hr_avg, sleep_hr_floor, hrv_ms`
- `nights.csv`: `date, sleep_hr, hrv`, one row per wake date.

## days.csv — one row per day
`date, steps`

The day's step count, read from the Daily Summary in Health Export Kit files. When several exports cover a day, the highest count is kept, since an export taken mid-day has a partial count. The mosaic uses steps outside runs (the day's count less cadence x run minutes): above the usual day (the median of the 28 days before), they count as easy walking and show as the violet wash.

## other.csv — everything that is not a run or swim
`date, kind, minutes, type`

`kind` is `mob` (yoga, rolling, mobility) or `walk`; `type` is the label (Yoga, Rolling, Walk). A heart-rate column is a planned addition, since load is heart-rate weighted and a fixed value is assumed for these sessions today.

## settings.json — personal constants
Kept beside the data, never in code. Every field is optional.

```
{
  "hrMax": 182, "hrRest": 52,
  "timeZone": "America/Toronto",
  "start": "2025-03-03",
  "blocks": [ {"name": "Base", "type": "building", "from": "2025-03-03"},
              {"name": "Niggle", "type": "injured", "from": "2025-05-05", "to": "2025-05-18"} ],
  "shoes": {"Road trainer A": "#8b5cf6"}
}
```

- `hrMax`, `hrRest`: used for heart-rate-weighted load. Defaults 185 and 60.
- `blocks`: `type` is one of `recovery`, `building`, `maintaining`, `injured`. A block without `to` runs until the next one starts. The latest block is the "current block" the page compares against; injured blocks are shaded on the peak charts. With no blocks, the current block is the last 8 weeks.
- `shoes`: colours by shoe name. Shoes without one get a colour automatically.

## compound-notes.csv — your notes per session
What no export records: the shoe, the lane, a corrected heart rate or temperature, a short note. Keep it beside your exports; it is read on import, and an edited copy is read again.

`date, start, kind, shoe, lane, clear_pct, lane_seq, temp_c, avg_hr_bpm, note`

- `kind` is `run` or `swim`. `start` (HH:MM) is optional; give it only when there are two sessions of that kind on one day.
- Any column left blank keeps what the files say. A filled column wins over the files.
- Lanes as in swims.csv: `clear`, `shared` or `busy`, with `clear_pct` and `lane_seq` when the lane changed during the swim.
