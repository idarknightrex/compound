# Design history

How Compound got to its current shape, and a running log of significant design changes. `design.md` records the decisions; this file records how and why they were reached.

The app was built by one person who trains most days, working with an AI assistant (Claude) as analyst and then as co-developer. The author's own training log was the test data throughout. None of that data is in this repo.

---

## 1. Before there was an app (mid 2026)

It started as analysis, not software. Each morning's workout and sleep exports went into a set of master CSV files, and every read had to answer three questions:

1. What is trending across the whole log?
2. What did the surrounding days (prior sessions, sleep) do to this session?
3. What do conditions (weather, pool, shoes) change about the read?

Early on, single-session summaries were rejected because they repeated what the watch already shows. That became the founding rule: **show what the watch can't.**

Several later features started as analysis rules here:
- excluding heart rate where the optical sensor locks onto step rate (cadence lock);
- spotting unlabelled mobility sessions from their heart-rate profile;
- treating sleep fragmentation and overnight recovery (sleeping HR, HRV) as different signals;
- reading recovery as a long arc across the year, not night by night.

## 2. "Pulse", which stalled at the start (early to mid November 2026)

The first plan was a native iPhone app called Pulse:
- **Build:** SwiftUI, HealthKit and a local database, with no server.
- **Home screen:** three recent-metric tiles, sessions since the app was last opened, and a readiness score.
- **Extras:** a watch complication and Home Screen widget, designed in from the start.

It stalled at the first step. Reading HealthKit on a real device needs a paid Apple Developer membership, so no native code was written.

Design carried on without it. A brief written in mid November set down the visual language that is still in use:
- session cards with a slight lean, so they don't read as standard rectangles;
- a hexagon glyph per session: four stretching measure axes, with shoe colour and weather on the remaining sides;
- a "tapestry" of those hexagons over time, aiming at pattern recognition rather than readback;
- research on weather-adjusted pace (dew point bands, WBGT);
- blending sleep data from more than one sleep app.

## 3. The reframe (late November 2026)

The key observation was that every app keeps each sport in its own ledger. Comparing running efficiency (power per heart beat) and swimming efficiency week by week in the author's log showed they were close to independent. The exception was a stretch after long-haul travel, when both dropped together.

That gave the core idea: **when sports move together, something whole-body is happening; when they diverge, the cause is in the sport.**

Three other things changed the framing:
- **Small and single-purpose is viable.** Talking with the developer of a small running-weather app showed one person can sustain a focused tool.
- **Work in public.** The author works in teaching-and-learning research, so the build became a public research artifact as well as a tool. The process is part of the output.
- **The name.** Pulse became Compound: for the way sessions compound, and for pounding out reps.

## 4. Ideas tested in a prototype dashboard (late November to mid December 2026)

Before any app existed, a dashboard rebuilt from each morning's data became the place to try ideas. Each ingest tested one more:
- training blocks that reset baselines;
- ranks by distance class;
- colour rules: red only for warnings; navy to green for rank;
- peaks and valleys within a session;
- rest shown as earned, never a deficit;
- the mosaic replacing the hexagon tapestry;
- a Main / Mix / All toggle;
- separate baselines for each watch generation;
- explanatory text moved into pop-outs;
- three lane-density tiers for swims;
- backtesting any estimate the app shows.

## 5. The web-app pivot (15–16 December 2026)

An app that reads any export file overtook the HealthKit-only plan. The order became: a web app first, desktop-first, then iOS later.

Its hard rules:
- **No user data leaves the device.** Data is read in the browser and stays there.
- **The repo holds no personal data.** Sample data is synthetic.
- MIT licence.

Building it meant importers for Health Export Kit, HealthFit, FIT, GPX and TCX files; matching sessions on their true start time so one workout from several files isn't counted twice; and a cache that lets new versions actually load.

## 6. Changes from daily use (16–17 December 2026, v0.9.x)

Once the author used it every day, the method changed: a screenshot and a critique in the morning, a fix the same day. That produced:
- **Data:** any activity promotable to "main"; a 1–10 effort rating; a lower heart-rate ceiling for swim load; thirds and middle-80% views of each session.
- **Charts:** a stretched recent axis with a slider; best and weakest marked on each chart; a filled view; repeat charts removed.
- **Mosaic:** links between days, redrawn as a shared tile edge in the colour of the sport that caused it (black for a poor night).
- **Use:** a phone file picker, an import reminder, and a check on whether the night before agreed with the session.

## What the process shows

- **Principles that held throughout:** don't repeat the watch; don't prescribe workouts; keep data on the device; treat rest as earned; show the makeup of a number, not just "graph goes up".
- **Where the AI went wrong:** mostly by building more than the read needed, then cutting back after pushback: canned paragraphs, colours with no key, charts unreadable on a phone, cards too tall, repeated charts. The corrections shaped the app as much as the plans did.
- **A recurring pattern:** something noticed in a morning read (cadence lock, swim lanes, cross-sport links) turned into a feature.

---

## Log

Significant design changes from here on, newest first. One entry per change that alters what the app shows, how it reads data, or a stated principle. Bug fixes and small tweaks stay in the commit history.

Format: `version · date · what changed · why`.

- **0.9.53 · 2027-01-01** · The latest card says in words what was unusual about the newest day and what usually comes next, with options to maintain, improve or protect. A day off has its own card. Four weeks unlike the six before offer a new block. · A commercial post-run email had compared a hill run with flat ones and prescribed 30 easy minutes. The author's point was that people run on patterns, and that the words must never come from a deficit. A small in-browser language model was considered and turned down: patterns are found by counting, and a small model invents. Testing showed that a 28-day window found patterns better than 90 or 120, so a pattern became an unbroken recent stretch, which adapts by itself. An early line, "ones and threes, so this is a new shape", was dropped because the author had to ask what it meant.
- **0.9.52 · 2027-01-01** · Sessions with real hills get a Terrain gem: the outline of the ground, then every climb and descent at one scale, then similar hills over time. Hilly sessions are ranked only among themselves. Footing can be noted. The mosaic draws a line inside the stone for every 10 m climbed. · A run on hills read as a weak finish when it was only the ground. The first idea, hilly means above your average, called 20 of 44 runs hilly; twice the usual called two. The second of those turned out to be a height sensor drifting 21 m and snapping back, which is why jumps are now levelled out. The first design showed a descent only as a fall in heart rate, as if it were rest; the author said the downhill needed respect.
- **0.9.51 · 2026-12-31** · Any activity can be a main activity, and runs and swims can be unticked. Walks, rides, yoga and the rest get the cards, gems, trends, Surroundings, comparison, archive, rings and mosaic colours that only runs and swims had. Rings measure time. Speed counts the whole session, stops included. Heart-rate-only activities are shown but never scored. The sample data gained walks and rides. · 0.9.50 read every sport in full but still drew the page around two of them. Building the walks showed two things: someone who only walks or rides used to get a broken page, because its last date came from runs and swims alone; and a walk with a detailed file ranked above similar ones only because its stops had been left out.
- **0.9.50 · 2026-12-31** · What each sport measures moved out of the code and into one file of descriptions (`sports.js`). One reader now handles every second-by-second session, and running is a description handed to it. Walks, rides, rows and heart-rate-only sessions keep their thirds, range and drift instead of losing them at import. Sliding across the year draws an arrow from that week to the current block. · The author asked whether running and swimming had been hard-coded. They had, about 200 times, and the last few versions had added more, because each was built around one athlete's data. "Good enough for now" was refused: the target is any athlete, so every step has to point there. The page itself still draws gems, Surroundings and rings for runs and swims only; a test now counts those places and fails if the number grows. The change was accepted only when 64,018 imported values and every drawing on the page came out the same as before.
- **0.9.49 · 2026-12-31** · Each gem carries a small shape: this block over the one it is compared with. The counts moved to the tap. Archived blocks are drawn as tree rings, one a week. Pointing at the year reads that week in every row. The comparison says what the heart did at one pace in each block. · A running site's year in review was the prompt. What carried over was the idea of laying one stretch over another and saying effort as beats at a pace; its yearly totals and animation were left out, because they do not show what is moving. The rings are kept to the archive: they are good for recognising a block and poor for comparing weeks, since outer rings look larger than they are. At one strict scale short blocks were specks, so width follows the square root of size.
- **0.9.48 · 2026-12-31** · What a gem opens now sits right under its own row and is brought into view. Ranks, nights and trends are written as counts: how many, of which group, over what stretch ("beats 9 of 21", "a poor night, the 4th in your last 10", "7 of your 9 runs from Dec 2 to Dec 29"). Each session says where it falls in its training block. · 0.9.47 stopped the page moving, and so left the third layer opening below the edge of the screen, where a tap looked like it did nothing; the test had checked that the graph existed, not that it could be seen. "Better", "usual" and "top 18%" were correct but floating: the author asked for groups and spans a person can feel in the body, such as ten days or a block.
- **0.9.47 · 2026-12-30** · The graph of each session's best and weakest is back, behind the Range row, with its two lines thin and pale. The night before says what it holds: on hover, and on a tap with sleep heart rate or HRV over time. Tapping a gem, a column or a dot opens that session over the page, with its written detail beside the card, and the page stays where it was. Columns are wider, so fewer sessions show at once. · Simplifying had reduced best and weakest to a single width, which hid whether the top was rising or the bottom was. The night gems had a colour and no meaning on the page. Opening a session used to rebuild the section above and scroll, which could drop the reader at the mosaic.
- **0.9.46 · 2026-12-30** · Training blocks have six types, a line for what they were for, and an archive. A line above the cards says which block you are in and on what day, and compares it with the last one of its kind; graphs show that block's sessions as rings. Picking an old block takes the whole page back to it. An archived block keeps the author's own words and a summary with the version that made it. · Building up or coming back is judged against last time, not against the best of all time. The first idea was to let blocks reset the baselines; it was dropped, because time does not restart with a block, so ranks keep counting everything. Base and peak phases, and a grade for each block, were left out: the first describe a plan the app does not have, the second would turn a recovery block into a failure.
- **0.9.45 · 2026-12-30** · Three panels: Latest, Mosaic, Surroundings. The latest cards come first and go down three layers: the session's gems, a gem over time (the thirds strip or the year by week), and its dated graph. The year heat map and the strip moved from the page into the second layer. Opened layers use larger type, taller rows and taller graphs. · Two levels had been made a rule one version earlier, and use showed the cost: each opened view had to hold so much that the detail was printed small. A third layer gives each view room, and the page starts with what just happened.
- **0.9.44 · 2026-12-30** · The page became four quiet sections (Trends, Inside each session, Mosaic, Sleep, weather, day before) in place of fifteen. General view first, detail on a click, one open at a time. Trends is a heat map of the year by week. Thirds and the middle 80% have their own strip. Session cards stay as the one way into a session, from the strip and the mosaic too. Big number tiles, sliders, folding sections and filled panels are gone; the shoe tracker moved to Settings. · Measured on the old page: half the ink was panel background, 43% of the words were explanation, the first trend line sat about four screens down, and one swim's SWOLF was printed four times. The heat map was prompted by an activity streak grid in another app; the streak itself was left out, since it makes a rest day look like a failure. A draft that replaced the cards with plain text was rejected: the ranks on the card are the quickest read in the app.
- **0.9.44 · 2026-12-30** · Effects of sleep, weather and the day before are asked as nine questions of one measure, the finish, and answered only when the gap is at least twice its own uncertainty. Humidity is read from exports and used as dew point; AQHI and UV can be added in Notes; UV is shown but not tested. · Adding every influence against every measure would have made 37 comparisons, about a dozen of which would have read "maybe" by chance alone. A draft sentence, "runs maybe finish stronger after a good night", did not survive the higher bar.
- **0.9.43 · 2026-12-30** · Not released: a first pass at surfacing trends, built before the design had been talked through. Its calculations are used in 0.9.44.
- **0.9.42 · 2026-12-29** · Swims can earn the mosaic's yellow edge: SWOLF or total time in the top fifth for the distance and stroke mix. A shared-lane swim can earn it too, judged against clear-lane swims. · The best SWOLF in the author's log looked like any other swim, because only runs were ever given the edge.
- **0.9.41 · 2026-12-29** · Every session has its own shape on the mosaic, on its own edge of the day; logged walks are outlined. Two sessions are only treated as duplicates when they overlap in time. · A start and an end make an activity, whatever its type. The map drew only the longer of two runs, and a short session begun minutes after another could have been merged into it.
- **0.9.40 · 2026-12-29** · Sessions are matched by date and start time everywhere, not date alone. Swims under 900 m are ranked only against swims of the same distance. · Two swims in one morning showed the first one's effort, ranks and stroke mix on both cards, and a 50 m swim was ranked for time against 1000 m swims.
- **0.9.39 · 2026-12-29** · Lane notes rebuilt: the lane at the start plus any number of changes, shown again when reopened. A problem in Notes is named on screen. · Saving failed with no message when an import held a very short swim, and reopening a swim with a lane change then saving erased the change.
- **Tried, not shipped · 2026-12-27** · The whole app as one HTML file that runs from disk (about 600 KB, works in Chrome). · It cannot update itself or be recalled, browsers let local files share storage, and the hosted page already works offline.
- **0.9.38 · 2026-12-27** · A shoe's distance is now "km so far" on a date, and only later runs are added. · The box asked for distance before the log, but the number people have to hand is another app's running total, so every logged run was counted twice.
- **0.9.37 · 2026-12-26** · After an import, runs with no recorded temperature are asked about, alongside shoe and lane. The day panel's running-only load line is gone. An open tab checks for a new version when you return to it. · A weather lookup from the run's GPS was considered and turned down: it would send a location and date to an outside service, and nothing leaves the device. The day panel's figure repeated the load panel with a slightly different number, and a tab left open kept showing the old version.
- **0.9.36 · 2026-12-26** · Load appears once, as an overall ratio across every activity with each main activity beneath it; the running-only figure repeated in the summary line, What stands out and Readiness is gone. A run with no recorded temperature shows a dashed edge and can be given one in Notes. The import's save prompt stands out. · One running number shown four times said nothing about total load, and a blank edge looked like a fault.
- **0.9.35 · 2026-12-26** · Settings and notes merge item by item, each with its own edit time (`sync.js`, with tests); imports always compare them and offer an updated copy when this browser has something the folder does not; numbered copies are read too. · The newer file used to replace the other whole, so edits on two devices overwrote each other, and a blank in a newer notes file could erase a shoe noted elsewhere.
- **0.9.34 · 2026-12-26** · Session cards show two short lines at most (sleep call and effort, cadence-lock share); the night's numbers, thirds, effort wording and notes button open with the card. One reading of the night is now used everywhere, and opposing signals are called mixed. · Cards had grown too tall again; two slightly different 28-night rules let a card contradict itself.
- **0.9.33 · 2026-12-25** · Imports say when an older open copy of the app is holding the storage, and carry on once it is closed; a new version no longer reloads the page under an open dialog; what each file was read for is tracked per file, not for the whole browser. · On a phone an old tab made imports hang in silence, and importing a few files marked every older file as up to date.
- **0.9.32 · 2026-12-25** · Shoe tracker (km per shoe, retire line, km before the log) with likely shoes from a rotation or cold-weather rule; settings and notes kept in step across devices through the exports folder (newer wins); every activity named by the export, with unnamed watch workouts nameable in Notes; the day panel lists every session by time with its heart rate, and leads with the night before; a ⚑ flag and lock share on runs whose heart rate locked onto cadence. · The day panel for a hockey-and-walk day showed only steps; a generic "Workout" had no name; shoes were noted on few runs; and a phone and a laptop drifted apart on settings.
- **0.9.31 · 2026-12-18** · Walking beyond the usual day is now a violet wash, shown in Mix as well as All, and "on foot" days are labelled in violet. · Walking shared the warm amber of rest and glow, so a heavy day on foot read as rest; it is effort and counts in the day's load.
- **0.9.30 · 2026-12-18** · The steps floor became a trailing baseline: the median of the 28 days before each day, shown in the day panel beside the value a month earlier. · A fixed median for the whole window treated a new daily walk as extra forever; the work it adds should count while it is new and become ordinary once it is a habit. A forward-looking window was considered and rejected, since it would let later data rewrite earlier days.
- **0.9.29 · 2026-12-18** · "What came before each run" became "What came before each session": choose the session (run, swim or any main activity) and the activity on the day before; the comparison stays like with like (run power within one distance class, clear-lane SWOLF, activity speed). · Swim-then-run was one pairing hard-coded from one athlete's routine; the question applies to any pair of activities.
- **0.9.28 · 2026-12-18** · Every formula now in the README, with `docs/methods.md` giving full rules, rationale, judgement calls and references. The "did the night call it?" tiles also show the latest session and the last 10 counted. Unused fixed heart-rate classes (135/150 bpm) and a fixed 4.9–5.6 km rank were removed. · An open-source analysis tool should be checkable line by line; a running total alone hides whether the night has been calling it lately.
- **0.9.27 · 2026-12-18** · Daily steps are read from Health Export Kit files. Steps outside runs above the window's median day count as easy walking in the day's load and show as the amber wash; a day with no training but plenty of walking reads "on foot", not "rest". Only the Health Export files are re-read once. · Weekends and holidays on foot were invisible: the mosaic called a 15,000-step day rest. Using the median as the floor keeps ordinary days from adding load.
- **0.9.26 · 2026-12-17** · Trend lines on the pace and stroke charts are now faint and dotted; the sessions themselves carry the emphasis again. · A bold trend line makes the chart say "line go up"; the trend is context for the sessions, not the headline.
- **0.9.25 · 2026-12-17** · Stroke by stroke charts gain a straight-line trend per stroke, stated above each chart (weak or no clear change when swims scatter); the swim-to-swim line is thinned so the trend reads first. · Same reasoning as the pace chart: direction, not just position.
- **0.9.24 · 2026-12-17** · Runs by distance gains an All option (every run in the window) and a straight-line pace trend, labelled weak or no clear change when the runs scatter. · Medians say where pace sits; a trend says which way it is moving.
- **0.9.23 · 2026-12-17** · The 5 km pace chart became "Runs by distance": pick any distance class from Settings and an effort band (Easy, Moderate, Hard: the rating when given, else heart rate as a share of heart-rate reserve). · One fixed class hid how short, mid and long runs moved, and pace means little without the effort it was run at.
- **0.9.22 · 2026-12-17** · Session cards fold thirds, agreement, effort and excluded-HR lines into a "more" row. · Cards had grown too tall to scan.
- **0.9.21 · 2026-12-17** · Peak charts gain a middle-80% band option alongside points and filled views. · The middle 80% was computed but never shown.
- **0.9.20 · 2026-12-17** · Repeat gap charts removed; section renamed "Gap and finish". · Different views of the same data are toggles, not extra charts.
