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
| `data.js` | Where the tables come from (today: `sample-data/`) |
| `runtime.js` | The small layer the views draw through |
| `vendor/` | d3, bundled so the app works offline, with its licence |
| `docs/design.md` | The decisions behind the views: stance, load and recovery, ranks, colour, data-quality rules |
| `docs/schemas.md` | The tables the views read, column by column |
| `docs/ingest-notes.md` | What real export folders look like and what trips importers up, including Safari limits |
| `tools/make_sample_data.py` | Generates the synthetic data in `sample-data/` |
| `sample-data/` | Invented data in the real schema. No one's health data is in this repo |
| `images/` | Banners and 1280x640 social previews |

## Inputs

Planned, in this order: Apple Health export, CSV, FIT, GPX. A lowest-data mode (time, elevation and temperature, no heart rate) is intended so the app is still useful without a watch.

## Running it locally (for development)

The page must be served, not opened as a file:

```
python3 -m http.server 8000
```

then open `http://localhost:8000` in Safari or any other browser.

## Privacy

Local-first. There is no backend and no account. Imported files are read in the browser and kept in the browser's own storage.

## Roadmap

- Settings panel: max and resting heart rate, shoes, training blocks, distance classes, time zone.
- A native iOS app reading HealthKit directly, with a watch complication and a Home Screen widget.
- Support for other watch brands as first-class sources (Garmin, Suunto and others), starting from FIT files.

## Credits

- Charts are drawn with [d3](https://d3js.org) 7.9.0 (ISC licence), bundled in `vendor/` with its licence.
- The images in `images/` were made with an AI image tool. The people in them are not real.
- Apple, HealthKit, Garmin, Suunto and other names are trademarks of their owners. This project is not affiliated with or endorsed by them.

## Licence

MIT. See `LICENSE`.
