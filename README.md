![Compound](images/compound-swim-banner-1280x720.jpg)

# Compound

*Yet another fitness app. This one looks inside the numbers.* (YAFA, if you like acronyms.)

A descriptive, not prescriptive, local-first web app (PWA) for people who train daily. Looks inside the "headline numbers" to provide insight into your goals, not just "chart go up". Drop in your Apple Health export, FIT, GPX or CSV files and see how runs, swims, sleep and rest affect each other over time. Your data stays on your machine.

## What it is, and what it isn't

- **An exploration tool.** It is for feeling your way through your own training data: how a swim shows up in the next day's run, what a short night does to a long session, where the best minute of a run sits against its weakest one.
- **Descriptive, not prescriptive.** No plans, no "do this tomorrow", no push-to-watch. It reads your history and shows you what is in it.
- **Rest is not a deficit.** A rest day is a day with recovery in it, and it is drawn that way.
- **Not a coach, not a measuring instrument, and not medical advice.** The recovery and load figures are approximations. Treat them as a way to look, not a verdict.

## Status

Pre-1.0 and in daily use. It imports your own files, keeps them in the browser, installs as an app and works offline. The synthetic sample data shows until you import.

## What is here

| Path | What it holds |
|---|---|
| `index.html`, `app.css`, `app.js` | The page, its styling, and the views and calculations |
| `data.js` | Where the tables come from: your imported data, or `sample-data/` |
| `import.js`, `import-worker.js`, `store.js` | Reading export files, and keeping the result in the browser |
| `settings.js` | The settings panel |
| `sync.js` | Merging settings and notes between devices; `node tools/test_sync.js` checks it |
| `prose.js` | Finds your patterns and writes the sentences; `node tools/test_prose.js` checks it |
| `tools/test_terrain.js` | Checks how climbs and descents are read |
| `sw.js`, `manifest.webmanifest`, `icons/` | What makes it installable and able to open offline |
| `runtime.js` | The small layer the views draw through |
| `vendor/` | d3, bundled so the app works offline, with its licence |
| `docs/design.md` | The decisions behind the views: stance, load and recovery, ranks, colour, data-quality rules |
| `docs/methods.md` | Every formula in full, the reasoning behind each, and the research it draws on |
| `docs/design-history.md` | How the design developed, and a log of significant changes |
| `docs/schemas.md` | The tables the views read, column by column |
| `docs/ingest-notes.md` | What real export folders look like and what trips importers up, including Safari limits |
| `tools/make_sample_data.py` | Generates the synthetic data in `sample-data/` |
| `sample-data/` | Invented data in the real schema. No one's health data is in this repo |
| `images/` | Banners and 1280x640 social previews |

## What the page shows

Three panels, and three layers beneath the first.

1. **Latest.** The newest day in words when there is something to say: what was unusual, and what usually comes next for you. It is written by counting, with no AI model, and nothing leaves the device. Then the latest session cards. Open one and you go down a layer at a time:
   - **its gems:** the thirds, the middle 80%, and each main measure, coloured by rank, with how many of the others it beats and how many of your last four weeks were better;
   - **its ground,** when it had a real hill: every climb and descent, held against the flat of the same session and, once you have recorded the footing, against similar hills;
   - **a gem over time:** every session by thirds, with its range and the night before, or the year week by week. Tap a session there and it opens over the page;
   - **its graph:** each session on a dated chart, with splits by distance, effort or stroke. Sliding across the year draws an arrow from that week to your current block. Range shows the best and weakest of every session together.
2. **Mosaic.** Every day, every session, and the night before. A day opens, and a session in it opens the same way as a card.
3. **Surroundings.** Whether sleep, weather or the day before shows up in how a session finishes. It says so only when the gap is clear. A dot opens its session.

**Training blocks.** Name a stretch of training in Settings, with a type (build, maintain, recovery, injury or illness, returning, unstructured) and what it was for. The line above the cards says where you are in it and compares it with the last block of its kind, or any other you pick. **Archive** in the time menu lists every block: each drawn as rings, one a week, thicker where you ran more. Open one to take the page back to it, or archive it with your own words and a saved summary. Ranks count every session from your start date on, whichever block it was in.

## Inputs

Use **Import** and pick (or drop) the folder your exports land in. On an iPhone or iPad, use **Choose files** and select the files instead. Only files not seen before are read, so importing again after new workouts is quick.

Read today:
- **Health Export Kit** JSON or Markdown exports (recommended; turn verbose on): every workout by name, second-by-second runs, sleep and daily steps
- **HealthFit** per-workout CSV files: add the stroke of each swim length and cleaner heart rate
- **Strava**: an activity's GPX or original file, or the whole account export zip (its `.fit.gz` files included)
- **Garmin Connect**: Export Original (a zip with a `.fit` file), GPX or TCX
- zip files containing any of the above
- your own `compound-notes.csv` and `compound-settings.json`, read on every import and merged item by item; the latest edit of each shoe, block, setting or note field wins

Any activity in your data can be a main activity, runs and swims included: tick or untick them in **Settings → Main activities**. Each one gets the same cards, gems, trends, Surroundings, rings and mosaic colours, from whatever its files hold: power or speed with heart rate, or time and heart rate alone (see [Any sport](docs/design.md#any-sport)). With no runs or swims and nothing ticked, the page starts with the activity you do most.

The same session found in several files (or recorded by two apps) is counted once. Planned next: Apple Health's own export (export.zip), AutoSleep's CSV, and a lowest-data mode (time, elevation and temperature, no heart rate) so the app is still useful without a watch.

## How the numbers are made

Every figure is computed in your browser from your own files. The formulas are below. [`docs/methods.md`](docs/methods.md) has the full rules (thresholds, minimum counts, edge cases), why each was chosen, and the research behind it, and says plainly where a number is a judgement call rather than taken from a study.

Notation: HRR = (HR − HRrest) / (HRmax − HRrest), with HRmax and HRrest from Settings. A **percentile rank** is the share of comparable sessions a value beats, given only when there are 5 or more.

**Cleaning**
- Same session in several files: same kind, start within 10 minutes and overlapping → one session (one that starts after another ends is always its own); the most detailed source wins and fills its blanks from the others.
- Moving: speed > 0.8 m/s. Running minute: mean ≥ 1.8 m/s, no second < 1.0 m/s, after the first minute.
- Power glitch: drop a second where power > 1.5 × (Σpower / Σspeed) × speed + 30 W.
- Heart rate left out: the first 60 s; any second with |HR − steps per minute| ≤ 4; and stretches where heart rate followed the step rate (or half of it), then broke away by ≥ 15 bpm while pace (±10%) and cadence (±5%) held.
- Lock share = seconds of heart rate set aside as cadence lock ÷ moving seconds with heart rate (after the first minute); 1% or more is flagged ⚑.
- Swim length time = min(time between markers, (SWOLF − strokes) + median turn + 4 s), so a rest at the wall is not a slow length.
- Lane: clear when ≥ 75% of lengths were clear.

**Shoes**
- Likely shoe (runs with none noted, from your first noted shoe on): the cold shoe if colder than the cold line, else the next shoe in your rotation. Always labelled likely.
- Shoe km = the km so far you entered, on its date + noted and likely km from runs after that, against the retire line from Settings.

**Per run**
- Pace = elapsed time / distance. Watts per beat = average power / average HR.
- Best minute and best 5 minutes = highest rolling 60 s and 300 s mean power (and speed, for pace).
- Weakest minute = lowest 60 s mean power among running minutes. Gap = best − weakest.
- Middle 80% = 10th to 90th percentile of minute power and minute pace.
- Thirds change = (power₃ / HR₃) ÷ (power₁ / HR₁) − 1, over thirds of moving time.
- Hold = (e₂ − e₁) / e₁ × 100 and drift = HR₂ − HR₁, where e = power / HR over the first and second halves of the middle 80% of moving time.

**Per swim**
- SWOLF = seconds + strokes per length. Seconds per length and strokes per length are kept apart, per stroke.
- Thirds change = SWOLF of the last third of lengths − SWOLF of the first third.
- Middle 80% = 10th to 90th percentile of length SWOLF and length time.

**Air**
- Dew point (Magnus) = 243.12g / (17.62 − g), where g = ln(humidity / 100) + 17.62T / (243.12 + T).
- Temperature and humidity come from the exports. AQHI and UV are yours to add in Notes; UV is shown, not tested.

**Comparisons and trends**
- Runs ranked within distance class (edges in Settings) on power, cadence and watts per beat; pace only for runs of 10 km or more.
- Swims ranked against clear-lane swims of the same distance group and stroke mix; lower SWOLF and time rank higher.
- Four weeks against four: d = median(last 28 days) − median(28 days before), se = 1.25 × s × √(1/n₁ + 1/n₂), where s = the pooled interquartile range / 1.35. |d| / se under 1 reads "No change", 1 to 2 "Probably", 2 or more is stated. Needs 3 on each side.
- Heat map: a run is ranked within its distance class, the week takes the median rank, and weeks are ranked against each other. Swims and nights use the week's median value. Nights are ranked separately on each side of a change of sleep app.
- What might affect it: each session's finish minus the median finish of the five before it, compared between two groups with the same d / se. An effect is stated only at 2 or more, with at least 4 sessions on each side. Nine questions, one measure.
- Trend line on an opened chart = least-squares line over the sessions shown, drawn faint.
- Effort band = your rating (1–3 easy, 4–6 moderate, 7–10 hard), else HRR (< 65% easy, 65–80% moderate, above hard).

**Load**
- Heart-rate load (Banister TRIMP) = minutes × x × 0.64 × e^(1.92x), x = HRR.
- Swims: HRR against HRmax − 10 bpm (Settings), because heart rate runs lower in the water.
- Rated session = minutes × rating × KEFF, where KEFF = median of TRIMP / (minutes × rating) over your rated runs (0.3 until there are 5).
- Steps: extra = max(0, steps outside runs − usual day), where the usual day is the median of the 28 days before; load adds TRIMP(extra / 100 minutes, 86 bpm).
- Load ratio = 7-day load ÷ (28-day load / 4), overall (every activity plus extra walking) and for each main activity. Context, not an injury predictor.

**Recovery and the mosaic**
- Night read, against the median of the 28 nights before: HRV ±15% and sleep HR ±1.5 bpm, each scoring ±1. Leads the day panel; session cards say so only when it called the session (predictive or not predictive), with the numbers one tap away.
- Session read: watts per beat ±3% against up to 15 earlier runs of its class; SWOLF ±1 against up to 15 earlier swims of its lane tier and distance. Agreed when both stood out the same way.
- Glow: charge = 1 − mean(rank of sleep HR, 1 − rank of HRV); the day spends min(1, day load / 90th-percentile day) of it.
- Hole when the recovery shortfall is above 0.72 (about the worst quarter of nights). Shared edge when a day in the top 30% of load is followed by a poor session or a hole.

## Installing it

Once it is online, open the page in Safari and choose **File → Add to Dock** (on iPhone or iPad: **Share → Add to Home Screen**). It then opens like an app and works offline. Chrome and Edge offer an install button in the address bar.

## Running it locally (for development)

The page must be served, not opened as a file:

```
python3 -m http.server 8000
```

then open `http://localhost:8000` in Safari or any other browser.

## Privacy

Local-first. There is no backend and no account. Imported files are read in the browser and kept in the browser's own storage. The page carries a security policy that blocks it from connecting to any address other than the one it was loaded from, so your data cannot be sent anywhere, even by mistake.

## Roadmap

- Apple Health export.zip and AutoSleep CSV import.
- A native iOS app reading HealthKit directly, with a watch complication and a Home Screen widget.
- Support for other watch brands as first-class sources (Garmin, Suunto and others), starting from FIT files.

## Credits

- Charts are drawn with [d3](https://d3js.org) 7.9.0 (ISC licence), bundled in `vendor/` with its licence.
- The images in `images/` were made with an AI image tool. The people in them are not real.
- Apple, HealthKit, Garmin, Suunto and other names are trademarks of their owners. This project is not affiliated with or endorsed by them.

## Licence

MIT. See `LICENSE`.
