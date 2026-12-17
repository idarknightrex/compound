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

Early. The views run in the browser on the synthetic sample data. Importing your own files, the settings panel and the installable app are being added now.

## What is here

| Path | What it holds |
|---|---|
| `index.html`, `app.css`, `app.js` | The page, its styling, and the views and calculations |
| `data.js` | Where the tables come from: your imported data, or `sample-data/` |
| `import.js`, `import-worker.js`, `store.js` | Reading export files, and keeping the result in the browser |
| `settings.js` | The settings panel |
| `sw.js`, `manifest.webmanifest`, `icons/` | What makes it installable and able to open offline |
| `runtime.js` | The small layer the views draw through |
| `vendor/` | d3, bundled so the app works offline, with its licence |
| `docs/design.md` | The decisions behind the views: stance, load and recovery, ranks, colour, data-quality rules |
| `docs/design-history.md` | How the design developed, and a log of significant changes |
| `docs/schemas.md` | The tables the views read, column by column |
| `docs/ingest-notes.md` | What real export folders look like and what trips importers up, including Safari limits |
| `tools/make_sample_data.py` | Generates the synthetic data in `sample-data/` |
| `sample-data/` | Invented data in the real schema. No one's health data is in this repo |
| `images/` | Banners and 1280x640 social previews |

## Inputs

Use **Import** and pick (or drop) the folder your exports land in. On an iPhone or iPad, use **Choose files** and select the files instead. Only files not seen before are read, so importing again after new workouts is quick.

Read today:
- **Health Export Kit** JSON or Markdown exports (recommended; turn verbose on): workouts, second-by-second runs and sleep
- **HealthFit** per-workout CSV files: add the stroke of each swim length and cleaner heart rate
- **Strava**: an activity's GPX or original file, or the whole account export zip (its `.fit.gz` files included)
- **Garmin Connect**: Export Original (a zip with a `.fit` file), GPX or TCX
- zip files containing any of the above
- your own `compound-notes.csv` and `compound-settings.json`

Runs and swims are the main activities. In **Settings → Main activities** you can tick any other activity found in your data (walking, hiking, cycling, rowing…) to give it its own button, a section with weekly totals and a place in Recent sessions.

The same session found in several files (or recorded by two apps) is counted once. Planned next: Apple Health's own export (export.zip), AutoSleep's CSV, and a lowest-data mode (time, elevation and temperature, no heart rate) so the app is still useful without a watch.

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

- Adding shoe and lane notes from inside the app (today they come from `compound-notes.csv`).
- Apple Health export.zip and AutoSleep CSV import.
- A native iOS app reading HealthKit directly, with a watch complication and a Home Screen widget.
- Support for other watch brands as first-class sources (Garmin, Suunto and others), starting from FIT files.

## Credits

- Charts are drawn with [d3](https://d3js.org) 7.9.0 (ISC licence), bundled in `vendor/` with its licence.
- The images in `images/` were made with an AI image tool. The people in them are not real.
- Apple, HealthKit, Garmin, Suunto and other names are trademarks of their owners. This project is not affiliated with or endorsed by them.

## Licence

MIT. See `LICENSE`.
