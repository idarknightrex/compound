# Notes on importing real export folders

What a real folder of watch and health exports looks like, so importers are written for the mess and not the tidy case.

## The folder
- Flat, large (hundreds of MB over a year), and full of overlap: cumulative exports sit next to daily ones, and some daily files cover overlapping ranges.
- Dedupe by record (type, time, value), never by file.
- Two health-export formats can coexist (markdown and JSON), plus a separate sleep-app CSV and zips. Plan one parser per format; skip zips with a notice in the first version.
- Per-session activity files start with a local timestamp (`YYYY-MM-DD-HHMMSS`), then the activity type, then a device name. Parse from the timestamp. File names may contain spaces and a curly apostrophe. Activity types vary (running, walking, swim, cycling, yoga, strength, "rolling" or other generic workouts), so unknown types must land as "other", not fail.
- Some files are very short: a 1 to 2 km return-from-injury run is a small file. Small is not the same as low-rate.
- Modified times are not reliable, especially on cloud-synced folders. Track what has been imported by file name and size.

## Cloud-synced folders
Files may be cloud-only until read. A first bulk read can stall while the operating system downloads them. Download the folder first.

## Safari
- Safari does not implement `showDirectoryPicker`, so a page cannot remember a folder between visits. A folder picker (`<input type="file" webkitdirectory>`) or dropping a folder onto the page works, but the page must be given the folder again each session.
- Plan: import once into the browser's own storage, then on each visit pick or drop the folder and read only files not already imported.
- Safari can clear a site's stored data after about a week without a visit; whether a web app added to the Dock is exempt on macOS is not documented clearly. If the data is rebuilt from the source folder each time, a clear is an inconvenience, not a loss. Anything the user types in (shoes, blocks, notes) is not in the folder and needs its own plan, for example a small settings file kept alongside the exports.
- Parse large files off the main thread (a Web Worker); a single year-to-date JSON export can be tens of MB.

## Derived per-second figures
Best minute, weakest minute, hold and drift need the per-second stream, which only the per-session activity files carry. Year-to-date health exports often carry summary values only, or power at a much lower sample rate. Decide per run which figures can honestly be computed and leave the rest blank.
