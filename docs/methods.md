# Methods

Every number Compound shows, how it is computed, why it is computed that way, and what research (if any) stands behind it. The README lists the formulas in short form; this file gives the rules in full, the reasoning, and the references.

Conventions used below:

- **HRmax, HRrest** are settings (defaults 185 and 60 bpm). **HRR** is heart-rate reserve: `(HR − HRrest) / (HRmax − HRrest)` (Karvonen et al., 1957).
- **Percentile rank** of a value within a group of *n* sessions: the share of the *other* sessions it beats, `count(others worse) / (n − 1)`. No rank is given when *n* < 5.
- **Median** is the middle value; **10th and 90th percentiles** use linear interpolation between ordered values.
- **Window**: the period picked in the window bar (last 6, 12 or 24 weeks, all data, or a training block; picking a block also takes the session cards back to its last sessions). Charts, averages and the mosaic follow the window. Ranks and class medians use the whole log.
- **Straight-line fit**: ordinary least squares, with Pearson's *r* reported. Wording: |r| < 0.2 is "no real link" or "no clear change", |r| < 0.4 is "weak".

Where a rule is a judgement call rather than something taken from a study, it says so.

---

## 1. Reading the files

### 1.1 One session, many files
The same workout can arrive as a per-workout CSV, inside a Health Export Kit JSON or Markdown export, and from a second app (Strava, Garmin). Sessions of the same kind (run, swim, or anything else) that start within 10 minutes of each other and overlap in time are one session. The record kept is the one with the highest score:

```
score = 100 if per-second CSV, 50 if FIT/TCX/GPX, 0 otherwise
      + number of filled fields
      − 20 if the type is a generic "Session"
```

Blank fields in the kept record are filled from the others. Start times are compared as true instants (UTC), so a session recorded while travelling is not split.

### 1.2 Per-second grid
Per-workout files are resampled to one row per second. Speed and cadence are reported every few seconds, so a value is carried forward for up to 5 seconds. Cadence in the files is per foot and is doubled to steps per minute (SPM).

### 1.3 Moving
A second is **moving** when speed > 0.8 m/s. A **running minute** is a whole minute after the first, with at least 45 speed readings, mean speed ≥ 1.8 m/s, no second under 1.0 m/s, and at least 54 power readings. That rule leaves out stops, walk breaks and the start.

Those are the figures for running. Every other sport uses the same method with its own thresholds from `sports.js`: walking counts as moving above 0.5 m/s with steady minutes from 0.8, cycling above 1.5 with steady minutes from 2.5. Output is power where the file has it, otherwise speed, and the efficiency figure is watts per beat or metres per beat. Without either, only heart rate is read. On walks, a heart rate close to the step rate is normal, so it is set aside only when it ends in a sudden break away.

*Judgement call.* 1.8 m/s is a 9:16 /km pace, slower than almost any run and faster than almost any walk.

### 1.4 Power glitches
Running power occasionally spikes for a second or two. With

```
k = Σ power / Σ speed   (over moving seconds)
```

a second is dropped when `power > 1.5 × k × speed + 30 W`. That is, more than half again what the runner's own power-to-speed relationship supports at that speed.

*Judgement call*, set by inspecting spikes in real files.

### 1.5 Heart rate that locked onto cadence
Optical (wrist) heart-rate sensors can lock onto the arm swing, reporting the step rate or half of it instead of the heart rate. This happens especially at the start of a run, in the cold, or with a loose strap. Motion artefacts are a known source of error in wearable optical sensors (Bent et al., 2020). Heart rate is excluded from every heart-rate figure in three ways:

1. **The first 60 seconds**, always.
2. **Single seconds** where `|HR − SPM| ≤ 4`.
3. **Locked stretches.** A stretch is found where heart rate tracks the step rate (within 12 bpm) or half of it (within 6 bpm), then breaks away by 15 bpm or more while the runner's pace and cadence hold. The check is made two ways: medians over 60–90 seconds either side of a reading, and over the 5 readings either side. A break counts only when:
   - speed before and after agree within 10%, and also at 30 seconds and 60 seconds after;
   - cadence before and after agree within 5%;
   - at least 70% of readings on the locked side are near cadence, and no more than 30% on the other side.

   The locked stretch is extended back (or forward) a minute at a time while at least 70% of readings stay near cadence. A lock that starts within the first 3 minutes is taken from 0 (a cold start). A rise in heart rate within the first 5 minutes is treated as warm-up, not lock. Stretches less than 30 seconds apart are merged, and stretches shorter than 20 seconds are dropped. The minutes excluded are listed on the session card.

**Lock share.** `lock share = locked seconds / moving seconds with a heart-rate reading (after the first minute)`, counting both single locked seconds and locked stretches. A run with a lock share of 1% or more carries a ⚑ flag on its card and in the day panel. For runs imported before version 0.9.32 the share is estimated from the excluded minutes and marked "about".

*Judgement call*, tuned against manually marked runs.

### 1.6 Swim lengths
A length is any row with SWOLF > 0. SWOLF is swim time in seconds plus stroke count, so `SWOLF − strokes` is the time spent swimming. The time between length markers also includes any rest at the wall. For each swim:

```
turn  = median of (marker time − (SWOLF − strokes)) over lengths where that is 0–8 s
length time = min(marker time, (SWOLF − strokes) + turn + 4 s)
```

A rest at the wall therefore does not count as a slow length. Strokes are grouped as breaststroke, freestyle, backstroke, butterfly or mixed. The stroke charts use breaststroke and freestyle.

### 1.7 Lane
Lane state is recorded per length in notes: C clear, S shared (2 swimmers), B busy (3 or more). A swim is **clear** when 75% or more of its lengths were clear. Otherwise it takes the worse state. Lane crowding changes turns and pacing more than technique does, so most swim comparisons use clear lanes only.

### 1.8 Nights
One night per wake date. Among that date's sleep sessions of 3 hours or more (or all of them, if none is that long), the longest one recorded by the watch is used. If the watch has none, the longest from any other sleep app (AutoSleep, for example) is used. Sleep heart rate is the session's average, the floor is its minimum, and HRV is the session's average SDNN.

### 1.9 Daily steps
Steps come from the Daily Summary table in Health Export Kit files, which already removes overlap between phone and watch. When several exports cover a day, the highest count is kept, because an export taken mid-day only has a partial count.

### 1.10 Activity names
Activities are named by the export, never by a list in the code: whatever Health Export Kit, a CSV, FIT, GPX or TCX file calls a session (Hockey, Yoga, Cycling, Underwater Diving…) is the name you see. A few spellings are merged (Walk and Walking, Ride and Cycling). A session your watch saved as a plain "Workout" or "Other" arrives without a name and shows as "Workout (unnamed)" until you name it in Notes; the name then applies everywhere.

### 1.11 Likely shoes
Most runs are not noted with a shoe. From the first run that has a shoe noted, a run without one gets a **likely** shoe:

1. If the run was colder than the cold line (Settings, default 0 °C) and a shoe is marked cold, that shoe (taking turns if there are several).
2. Otherwise, the next shoe in your rotation after the last rotation shoe worn, noted or likely.

Retired shoes are skipped, and a noted shoe is never changed. Likely shoes are labelled as likely wherever they appear and counted apart from noted ones in the shoe tracker. Runs before the first noted shoe stay blank, because a rotation needs a starting point.

**Shoe distance** is the "km so far" entered in Settings plus noted and likely runs that started after that figure was entered (or after the date set beside it). The figure is a total to date, as another app or a worn-in guess would give it, so earlier logged runs are already inside it. Figures entered before 0.9.38 had no date and use the time that shoe's settings were last saved. When runs noted up to that date add up to more than the figure, the tracker says so.

*Judgement call.* Strict alternation is a simplification; real rotations skip turns. The "likely" label is there so it is never read as a record.

### 1.12 Climbs and descents
For running, walking and cycling, from files that carry elevation (CSV, GPX, TCX, FIT). Height is read every 5 m along the ground, not every second, so a stop changes nothing. It is kept relative to the lowest point of the session; position is not read.

- **Climbed and descended:** rises and falls, ignoring ripples under 3 m.
- **Hill:** a stretch of 4% or steeper (over 30 m) that changes height by at least 5 m. A gentler piece of up to 60 m, with no more than 2 m the other way, does not split it.
- **Steep:** 8% or more.
- **Flat:** under 1.5%, in the same session. Each hill's speed, power, ground contact and cadence are held against it, which cancels shoes, fatigue and general conditions. It does not cancel ice that matters more on a slope.
- **Heart rate on a hill** is read 40 s later than the hill, because that is about how late it answered in the run this was built on. One run is thin evidence for that figure.
- **Pushed, held steady, eased off:** mean power on the climb at 110% or more of the flat, between, or 95% or less.
- **Sensor jumps.** A change of 30% or steeper at close to the session's ordinary speed is the height sensor, not the ground. The jump and the drift that goes with it are levelled out, and the session says how many metres that was.

**Hilly** means at least one hill and at least twice your usual climb (or descent, if more) per km. Usual is the middle of your last 15 sessions of that sport that were not hilly, and needs 5. Leaving hilly ones out keeps a month of hills from becoming the new ordinary. A hilly session is ranked only among hilly ones of similar length, from five, and is left out of trends, comparisons, heart rate at one pace and Surroundings.

**Similar hills** share direction, gradient (4 to 8%, 8 to 12%, 12% or steeper), length (half to double) and footing. Climbs are ranked, from five, on metres climbed per 100 heartbeats. Descents are never ranked: faster is not always better. Descending is not in the load score either, since any number for it would be a guess; the metres are shown beside it.

### 1.13 Settings and notes across devices
Each imported file is stored with the version of the reader that read it. When a new version reads more from a kind of file, those files are read once more the next time you select them; files you leave out stay marked as due.

Each browser keeps its own settings and notes. The copies in the exports folder are compared with the browser's on every import and merged **item by item**. An item is one shoe, one training block, one main activity, one single setting (maximum heart rate, say), or one field of one note.

- Every item carries the time it was last edited. When the two copies differ, the later edit wins.
- An empty value replaces a filled one only when it was cleared on purpose, meaning the clearing has its own time. A blank with no time never erases anything.
- Removing a block is an edit too, so an older copy does not bring it back.
- Same time but a different value means the file was changed by hand, so the file wins.
- Settings saved before 0.9.35 count as edited when that copy was saved. Notes from before then have no times: a filled field beats an empty one, and where both are filled the more recently edited list wins.
- Numbered copies (`compound-settings-2.json`, `compound-notes (1).csv`), which browsers create when a file of that name exists, are read and merged as well.

When the browser holds something the folder does not, the import says so and offers the updated file to save. Edit times come from each device's own clock.

---

## 2. Per-run figures

| Figure | Formula |
|---|---|
| Distance | maximum cumulative distance |
| Pace | elapsed time / distance (s per km, stops included) |
| Average heart rate | mean HR over seconds that pass 1.5 |
| Average power, cadence | mean over moving seconds (power after 1.4) |
| Watts per beat | average power / average heart rate |

### 2.1 Best and weakest minutes (peaks and valleys)
Peaks are computed only when power is present for at least half the seconds and the run is at least 6 minutes long.

- **Best 60 s and 300 s power**: the highest rolling mean over 60 s (≥ 45 readings) and 300 s (≥ 240 readings).
- **Best 60 s and 300 s pace**: `1000 / highest rolling mean speed` over the same windows.
- **Weakest running minute**: the lowest 60-second mean power among stretches that start after the first minute, average ≥ 1.8 m/s, have no second under 1.0 m/s and miss at most 6 power readings. Its pace is the pace during that minute. It is not the slowest minute.
- **Gap** = best minute power − weakest minute power (W). **Pace gap** = weakest-minute pace − best-minute pace.
- **Burst share** = best-minute power / run average − 1.

The gap describes how evenly a run was held. A wide gap is not good or bad. It separates a steady run from one with surges or a fade.

### 2.2 Middle 80%
Over the running minutes (1.3), with at least 8 of them: the 10th and 90th percentiles of minute power and minute pace. One stop or one surge cannot set the range. The range shows how the bulk of the run was held.

### 2.3 Thirds
Moving seconds are split into three equal parts by time. Each part gets mean power and mean heart rate (heart rate needs at least 30 valid readings).

```
thirds change = (power₃ / HR₃) / (power₁ / HR₁) − 1
```

### 2.4 Hold and drift
Over the middle 80% of moving seconds (from the 10th to the 90th percentile of the run's moving time), split into first and second halves:

```
e = mean power / mean HR          (seconds with valid heart rate and power)
hold  = (e₂ − e₁) / e₁ × 100      (%)
drift = HR₂ − HR₁                 (bpm)
```

When heart rate rises while power holds, that is cardiovascular drift. It comes from heat, dehydration and fatigue rather than from a harder effort (Coyle & González-Alonso, 2001). When power and heart rate rise together, the effort went up. Hold separates the two.

---

## 3. Per-swim figures

| Figure | Formula |
|---|---|
| Average SWOLF | mean SWOLF over lengths |
| Seconds per length, strokes per length | mean per stroke type (length time from 1.6) |
| Best and worst SWOLF, fastest and slowest length | min and max over lengths |
| SWOLF thirds | lengths split into three equal parts by count; change = third₃ − third₁ |
| Middle 80% | 10th and 90th percentiles of SWOLF and length time (≥ 8 lengths) |

Seconds per length is the speed side of a length and strokes per length is the glide side. SWOLF adds the two. Splitting them follows the long-standing view that swimming speed is the product of stroke rate and distance per stroke (Craig & Pendergast, 1979).

---

## 4. Ranks and comparisons

### 4.1 Distance classes
Runs are compared with runs of a similar length. Class edges are a setting (default 4.9, 5.7, 7.6 and 10 km).

### 4.2 Run ranks
Within a class: percentile ranks of power, cadence, pace (faster ranks higher) and watts per beat. The colour of a run in the mosaic is the mean of its power, cadence and watts-per-beat ranks, plus its pace rank **only when the run is 10 km or longer**. Shorter runs are effort-and-feel runs, so pace is not judged for them.

### 4.3 Burst ranks
Best-minute power and best-minute pace are ranked against every run with per-second data.

### 4.4 Swim ranks
Swims are grouped by distance (under 900 m, only with the same distance; then under 1,100 m, under 1,400 m, otherwise longer) and by stroke mix, using the freestyle share of lengths: under 15% is mostly breaststroke, under 40% is mixed, otherwise half freestyle. Within a group of clear-lane swims, SWOLF and total time are ranked, with lower values better. Shared and busy swims are shown but not ranked.

In the mosaic, a swim earns the yellow edge when its SWOLF or total time beats at least 80% of the *other* swims in its group (at least 4 of them, shared and busy lanes left out of the comparison). A shared or busy swim is still not ranked, but it can earn the edge against clear-lane swims, since the conditions were harder. Water temperature is not recorded, so it is not allowed for.

---

### 4.5 Every other main activity
Read from the same descriptions as runs (`sports.js`):

- **Output.** Power when most of that activity's sessions have it, otherwise speed. **Speed is distance over the whole session, stops included**, because many exports hold only that; ranking one file's moving speed against another's whole-session speed would flatter the first. When the two differ by more than 3%, the moving speed is given in the session's detail.
- **Output per beat.** Watts per beat, or metres per beat (speed over heart rate). Thirds, range and finish use moving time from the second-by-second file, and are missing without one.
- **Similar sessions.** By distance, in your distance classes, for activities that cover ground; by time (under 20, 45 and 75 minutes, or longer) for the rest. A rank needs at least 5 in the group.
- **Good or poor after the night.** Output per beat against the middle of up to 15 earlier similar sessions (at least 5): good or poor from 3% either way.
- **Heart rate at one speed.** As for runs at one pace, with speed rounded to 0.5 km/h.
- **Heart rate only** (yoga, strength, rolling). Time, heart rate and its thirds. No finish, no rank, no colour, and the words are higher and lower.

In the mosaic their size is time and their colour the average of the two ranks, grey when there is none. The yellow edge marks a rank in the top fifth. The archive's rings are as thick as the week's training time across all main activities.

---

## 5. Trends

### 5.1 The year as a heat map
Reached from a session's gems. A gem's own colour is that session's rank: run power and watts per beat within the distance class, each third against the same third of your other sessions, and everything else against every session or night of its kind. The words under it are the four-week comparison in 5.2, which describes the measure, not that session.

One row per measure, one column per Monday-to-Sunday week, up to 53 weeks (26 on a phone). It always shows the whole log, whatever window is picked; the window is marked under the months.

- **Runs (power, watts per beat).** Each run is ranked within its distance class over the whole log. The week takes the median of those ranks, and the weeks are then ranked against each other. Ranking within the class first keeps a week of long, slow runs from reading as a poor week.
- **Swims.** The week's median for your main stroke. Shared and busy lanes are left out when both four-week spans have at least 3 swims without them.
- **Run finish, swim finish.** The week's median thirds change (2.3, 3).
- **Sleep heart rate, HRV.** The week's median night. Two sleep apps read these differently, so when the source changes and both sides hold 8 weeks or more, each side is ranked by itself and a dotted line marks the join.
- **Distance (runs, swims, other main activities).** Drawn by size, not colour, because more distance is not better in itself.

A week has a colour only when there are 5 or more weeks to rank it against. Colour shows order, not amount: a green week may be 1% better or 10% better. That is why the words and the opened chart sit beside it.

### 5.2 Four weeks against four
```
d  = median(last 28 days) − median(the 28 days before)
s  = pooled interquartile range / 1.35
se = 1.25 × s × √(1/n₁ + 1/n₂)          (large-sample standard error of a median)
```
`|d| / se` under 1 reads "no more than your runs differ anyway", from 1 to 2 "a little more", and 2 or more "clearly more". The archive and the block comparison keep the short forms. Each side needs 3 sessions. Runs here come from the distance class with the most runs in both spans. "Last n better" means the newest sessions all fall outside the middle half of the ones before them.

**In words.** The page gives the count before any verdict: how many of the last four weeks' sessions were better than the middle value of the four weeks before. The rule above only decides how the gap is described (no more than, a little more than, or clearly more than sessions differ anyway). Fewer than three on either side is called too few. A count near half means nothing has moved. Ranks are counts too: "beats 9 of 21" is the share beaten times the number of others, rounded. Run ranks on cards count from the `start` date in `compound-settings.json`, and the page says "since" that date when your log is older.

### 5.3 The opened chart
Each dot is a session, the two bars are the four-week medians, and the dotted line is a least-squares fit, drawn faint on purpose: the sessions are the content. Better is always higher, so SWOLF, sleep heart rate and pace are drawn upside down.

Runs can be split by distance class and by effort, and the power row can show average power, best minute, weakest minute or pace. Swims can be split by stroke. Effort uses your rating (1–3 easy, 4–6 moderate, 7–10 hard); unrated runs use average heart rate as a share of HRR: under 65% easy, 65–80% moderate, above that hard.

*Judgement call.* The HRR cut-offs are a starting point. They sit in the range commonly used for easy, steady and hard zones but are not taken from a specific study, and they are not fitted to each person.

### 5.4 Inside each session
Each third is ranked against the same third of your other sessions of that kind: first with first, last with last. A usual fade therefore does not make every last third look poor. Width shows how uneven the session was (the rank of its middle-80% range).

The **Range** row opens one graph of the best and weakest minute (or length) of every session in the window, with the middle 80% as a stem between them. The two pale lines are centred five-session medians (two before, two after, fewer at the ends), drawn only with five sessions or more. They are context for the sessions, not a forecast.

The **night before** row shows the reading in 7.1: a full gem is better than usual, an outline below usual, a small one about usual or mixed, a blank has no sleep record.

### 5.5 What might affect a session
Nine questions, always of one measure, the **finish** (thirds change for runs, SWOLF change for swims):

| | Compared |
|---|---|
| Runs | good or poor night before · below or above the window's median temperature · dew point 10 °C and above or below · AQHI 4 and above or 1–3 · ran the day before or not · swam the day before or not |
| Swims (shared and busy lanes left out) | good or poor night before · ran the day before or not · swam the day before or not |

Each session is first compared with the median of the five before it, which takes out the slow rise or fall of a season. The two groups are then compared as in 5.2. An effect is stated only when `|d| / se` is 2 or more and each side has at least 4 sessions.

**Why so few questions, and so high a bar.** Checking every influence against every measure would make 37 comparisons. With nothing going on, a bar of 1 would still be passed by about a third of them. At 2, about one in twenty passes, so nine questions still turn up one false answer roughly a third of the time. The other measures are listed under each question as exploring only, without a verdict. Nothing is controlled for (surface, session type, planned hard days), so an effect is a pattern, not a cause.

**The air.** Temperature and humidity come from the exports. Humidity alone says little in cold air, so it is turned into dew point with the Magnus formula:
```
g = ln(humidity / 100) + 17.62 T / (243.12 + T)
dew point = 243.12 g / (17.62 − g)
```
Heat and moisture together slow endurance running more than temperature alone does (Mantzios et al., 2022; see also Ely et al., 2007; El Helou et al., 2012). 10 °C is a judgement call: running calculators commonly treat dew points below it as negligible. No export carries AQHI, so it is entered in Notes; 4 is where Canada's index moves from low to moderate risk. UV can be noted and is shown on the session, but it is not tested: strong sun nearly always arrives with heat and a later start, so its share could not be told apart. A lookup by location was turned down, because it would send a place and a date to an outside service.

---

### 5.6 Against last time
The current block is compared with an earlier one.

**Which one.** Build, maintain, recovery and injury use the latest earlier block of the same type. Returning uses the latest build or maintain block before the injury, then the last return. Unstructured uses none. Any other block can be picked, and the choice is remembered in this browser only.

**Which days.** Three ways, chosen in a menu:
- *day for day*: the first N days of each, where N is the length of the shorter one so far (the default);
- *last 4 weeks against all of it*: the default for a return against the level before the injury, shown as a share of that level for distance, power and watts per beat;
- *whole block against whole block*: the default once a block has ended.

**Which sessions.** Power and watts per beat use one distance class, the one both stretches have most runs in (the fuller of the two decides ties). Under a session's gem, "last time" uses that session's own class. Everything else uses all its sessions or nights in the stretch. The figure is the middle value.

**What is said.** The same rule as four weeks against four (5.2), and nothing is judged with fewer than three on either side. Distance is given per week and called more, less or about the same (within 10%), never better or worse.

**Maintain blocks** add two rows. *Run evenness* is the width of the middle 80% of power within a run (2.2). *Week to week* is the middle half of weekly distance as a share of the middle week, over whole weeks from the block's first day, with at least four weeks. A gap under 8 points is called about the same; that threshold is a judgement call.

**Graphs.** The earlier block's sessions are drawn as rings, moved so that both blocks start on the same day. Weekly distance is counted in sevens from each block's own first day, and an unfinished week is paler.

**Small shapes.** The solid line is the current block and the dashed line the one it is compared with, each from its own day 1; with nothing to compare, they are the last four weeks and the four before. Distance is the total of the last 7 days, nights are the median of 7, and sessions the median of 3 with the sessions as dots. Power and watts per beat use runs of the session's own distance class. Each shape has its own scale, so shapes show direction, not size. Under Finish, the solid line is the session's own three thirds and the dashed one the median thirds of the other stretch (at least 3 sessions).

**Heart rate at one pace.** Heart rate is fitted against pace with one slope shared by both stretches, using runs faster than 8:00 /km with usable heart rate, at least 5 on each side. Both are read at the median pace, rounded to 15 seconds, and only if both stretches include runs on either side of it. The gap over its standard error is worded as in 5.2. The cost of 30 seconds a kilometre is given only when the slope is at least twice its standard error. Temperature is shown beside it and not corrected for, and hills and fatigue are not considered.

**Rings.** One ring is one week, Monday first and clockwise. A week adds a thin base all round plus its running distance, spread around the weekday it was run on. Colour is the mean watts-per-beat rank of the week's runs. On the card, a trunk's width follows the square root of its size, down to a minimum.

**From a chosen week to now.** Sliding across the year compares that week's middle value with the middle of the current block, or of the time window when the block holds fewer than three readings of that measure (for distance, a block shorter than a week). The arrow's rise is the gap divided by twice the usual spread (interquartile range / 1.35 of the last 60 readings, or 26 weeks for distance). Under a quarter of full height it is drawn flat and called about the same.

### 5.7 In words
`prose.js` reads only which main activities were done on which days, and their size. It uses no model and no randomness.

**A pattern** is the same outcome several times running, counted back from the newest and ending at the first exception. It looks back at most 120 days, and never behind the end of the last injury block (or the start of the current one).

| Pattern | Needs |
|---|---|
| The same weekday held the activity, or was a day off | 4 in a row |
| The day after the same kind of day held the activity | 5 in a row, 2 of them in the last 28 days |
| Stretches of the activity that reached this length ended at it | 4 in a row, the last within 42 days |

On the log this was built on, each day from March to December was predicted from the days before it only. Patterns spoke on 119 of 307 days and came true 97 times in 121. That is one person's log, so the sentences say what happened and how often, never what will.

- **Wildcard:** a session on a weekday whose pattern says another activity or a day off, or the first of its kind in 60 days. The same change a second week running is named as the second.
- **Stretch:** told from three days in a row; called the longest since a date when nothing matched it for 28 days.
- **Maintain:** the 20th to 80th percentile of up to 8 sessions on that weekday, or of the last 42 days when there are fewer than 4. **Improve:** the 85th percentile of the last 42 days, when it is clearly above that and was not done in the last two days; left out in an injury block or when load is 1.3 times the usual or more. **Protect:** what usually follows, or your other activity, or a day off. These describe your own range. They are not a training plan.
- **Different weeks:** the last 4 weeks against the 6 before, by weekday and activity. All 210 ways of splitting the ten weeks are tried, and the real split has to be among the most different 2%. It then offers a new block. It never makes one.
- **Days off** are described like any other day, with the sleep heart rate of the night after. After a week without a main activity it says nothing.
- A day counts as over once it holds a session, or once something later is on record. When the newest data is older than yesterday, nothing is said about what comes next.

### 5.8 The archive
Archiving saves the block's totals, the middle value of each measure over its first and last stretch (14 days each for blocks of six weeks or more, otherwise a third of the block, at least 4 days; blocks under 12 days get totals only), its longest run, its best watts per beat rank and its best SWOLF over at least 900 m. The app version is saved with it. The archive works the same figures out again each time it is opened and says where they differ, which happens when the rules change or older files are added.

## 6. Load

### 6.1 Heart-rate load (TRIMP)
Banister's training impulse weights minutes by how hard the heart worked (Banister, 1991; Morton, Fitz-Clarke & Banister, 1990):

```
x = HRR, clipped to 0–1
TRIMP = minutes × x × 0.64 × e^(1.92 x)
```

The 0.64 and 1.92 constants are Banister's values for men (0.86 and 1.67 for women). The male constants are used for everyone at present, and making them a setting is planned. Minutes alone overstate long easy sessions: a 90-minute yoga day would outweigh a hard 40-minute run. TRIMP corrects that.

Heart rate used per activity:

- runs: the session average;
- swims: the session average, against a ceiling of **HRmax − 10 bpm** (setting, see 6.2);
- any other activity (yoga, strength, hockey…): its average heart rate, or 72 bpm if none was recorded; a session you rated uses the rating instead (6.3);
- walking: 86 bpm.

The 72 and 86 bpm figures are assumed typical values. They are judgement calls, not measured.

### 6.2 Swims
Heart rate runs lower in the water for the same effort. Peak heart rate in tethered swimming was about 12 bpm below treadmill running, and the authors recommend reducing land-based heart rates by that much for swimming (DiCarlo et al., 1991). Other studies report gaps of roughly 8–14 bpm. The default drop is 10 bpm and can be changed in Settings.

An average-HR load also treats a swim as one steady effort. Easy recovery swims are scored fairly, but interval sets with rest between them are undercounted, because the rest pulls the average down (García-Ramos et al., 2015). Session RPE is a valid load measure for swimming (Wallace, Slattery & Coutts, 2009), which is why effort ratings exist (6.3).

### 6.3 Effort ratings (session RPE)
A session can be rated 1–10, the same scale the Apple Watch uses. Session RPE load is minutes × rating (Foster et al., 2001). To mix rated and unrated sessions on one scale, ratings are converted to TRIMP units with the runner's own data:

```
KEFF = median over rated runs of TRIMP / (minutes × rating)   (needs ≥ 5 rated runs, otherwise 0.3)
rated load = minutes × rating × KEFF
```

A rated session uses its rating. An unrated session keeps its heart-rate load.

### 6.4 Steps beyond an ordinary day
For each day with a step count:

```
steps outside runs = steps − Σ(run cadence × run minutes)     (160 SPM when cadence is missing)
usual day = median of steps outside runs over the 28 days before   (needs ≥ 7 days with a count)
extra = max(0, steps outside runs − usual day)
walking minutes = extra / 100
load += TRIMP(walking minutes, 86 bpm)
```

100 steps per minute is the widely used threshold for moderate-intensity walking in adults (Tudor-Locke et al., 2019, 2020). Using a median as the floor means an ordinary day adds nothing, while a big weekend or holiday on foot counts. The floor trails behind you, so a new habit (a daily noon walk, say) counts as extra for its first weeks and becomes the usual day within about a month. The day panel shows the usual day beside the usual day a month earlier, so you can see the floor drift. Only past days set the floor, never later ones, so a day's reading does not change as new data comes in. *Judgement call:* 28 days and the 7-day minimum. A day with no training and at least 5,000 extra steps is labelled "on foot" instead of "rest". Days without a step count fall back to logged walks.

### 6.5 Load ratio, overall and per main activity
```
ratio = load in the last 7 days / (load in the last 28 days / 4)
```

Load is the measure from 6.1 to 6.4: heart-rate load, or minutes × rating × KEFF for a rated session.

- **Overall** adds every activity, plus walking beyond the usual day (6.4). On days without a step count, logged walks are used instead.
- **Runs, Swims and each other main activity** get the same ratio from their own sessions, shown with distance (or minutes, when there is none) in the last 7 days against the weekly average.

A run or swim with no heart rate borrows the median of your runs or swims, so it is not counted as nothing. The ratio needs 28 days of data. It always uses the latest data, whatever window is picked.

The two levels answer different questions: overall can hold steady while running rises, if swimming or walking falls by as much. This has the shape of the acute:chronic workload ratio (Hulin et al., 2016), which has well-documented statistical and conceptual problems as a risk predictor (Impellizzeri et al., 2020). It is shown as context, not as an injury risk, and has no warning line.

---

## 7. Recovery

### 7.1 Sleep signals
Sleep heart rate and HRV, as gems and as rows in the year (5.1). HRV and resting heart rate measured in sleep are standard markers of how training is being absorbed. Trends over days mean more than any single night (Plews et al., 2013; Buchheit, 2014).

### 7.2 Did the night call it?
For each run and swim, the night before and the session are each read as good, typical or poor.

**Night**, against the median of the 28 nights before it (needs ≥ 10):
- HRV ≥ 115% of median: +1. HRV ≤ 85%: −1.
- Sleep HR ≤ median − 1.5 bpm: +1. Sleep HR ≥ median + 1.5 bpm: −1.
- A total of +1 or more is good, −1 or less is poor, and anything else is typical. When HRV and sleep HR point opposite ways they cancel out: the night counts as typical and is described as mixed.

This one reading is used on session cards, in the day panel and in the strip. It is written as counts: how many of the 28 nights before had a lower HRV or a higher sleep heart rate, and how many of the last 10 nights read the same way. The sleep gems under a session are coloured by that same count out of 28; the year ranks weeks. Cards shorten the result to, say, "Poor night, good run", and only when both stood out.

**Run**, against the median watts per beat of up to 15 earlier runs in the same class (needs ≥ 5): +3% or more is good, −3% or less is poor.

**Swim**, against the median SWOLF of up to 15 earlier swims in the same lane tier (clear, or crowded: shared or busy) within 100 m of the distance (needs ≥ 4): at least 1 lower is good, at least 1 higher is poor.

A session where both sides stood out is **agreed** when they match and **split** when they don't. Sessions where either side was typical are not counted. The agreed count for the window is shown under Night before, once opened.

*Judgement call.* The ±15%, ±1.5 bpm, ±3% and ±1 SWOLF cut-offs are set to roughly the night-to-night and session-to-session noise in one person's data. They are not from a study.

---

## 8. The training mosaic

Each day is a hexagonal tile. Week rows wrap like lines of text.

- **Glow (overnight charge).** Within the window, rank the night's sleep HR (higher ranks worse) and HRV (lower ranks worse):
  ```
  recovery shortfall  rec = mean(rank of sleep HR, 1 − rank of HRV)
  charge              ch  = 1 − rec
  ```
- **What the day used.** `use = min(1, day load / P90) × ch`, where P90 is the 90th percentile of non-zero day loads in the window. The glow shrinks by that share. A rest day keeps its glow whole.
- **Holes (recovery lagged).** When `rec > 0.72`, roughly the worst quarter of nights, the tile has a hole sized `(rec − 0.72) / 0.28`.
- **Shared edges.** A day is **hard** when its load is at or above the 70th percentile of non-zero day loads in the window. If the next day's session was read as poor (7.2), the edge between the two days is drawn in the colour of the hard day's main sport. If the next night had a hole, it is drawn in black. An edge pairs two days. It does not show that one caused the other.
- **Run colour.** The rank from 4.2, from deep navy (bottom) through blue to green (top).

---

## 9. What is not here yet

- A per-person check of the HRR effort bands, the 72 and 86 bpm assumptions and the agreement cut-offs.
- Female TRIMP constants as a setting.
- Interval-aware swim load (TRIMPc) for files that mark work and rest.
- Separate baselines for each watch generation, since sensor changes shift HRV and heart rate (a change of sleep app is handled, a change of watch is not).
- A weather-adjusted pace.
- What each gradient costs you, and how you run in the two days after steep descents. Speed, output and heart rate by gradient are stored from 0.9.52 on, but not shown until there are enough hilly sessions.
- Recognising the same hill again, and pairing the way in and out of a valley.

---

## References

- Banister, E. W. (1991). Modeling elite athletic performance. In J. D. MacDougall, H. A. Wenger & H. J. Green (Eds.), *Physiological testing of the high-performance athlete* (2nd ed., pp. 403–424). Human Kinetics.
- Bent, B., Goldstein, B. A., Kibbe, W. A., & Dunn, J. P. (2020). Investigating sources of inaccuracy in wearable optical heart rate sensors. *npj Digital Medicine, 3*, 18.
- Buchheit, M. (2014). Monitoring training status with HR measures: Do all roads lead to Rome? *Frontiers in Physiology, 5*, 73.
- Coyle, E. F., & González-Alonso, J. (2001). Cardiovascular drift during prolonged exercise: New perspectives. *Exercise and Sport Sciences Reviews, 29*(2), 88–92.
- Craig, A. B., & Pendergast, D. R. (1979). Relationships of stroke rate, distance per stroke, and velocity in competitive swimming. *Medicine and Science in Sports, 11*(3), 278–283.
- DiCarlo, L. J., Sparling, P. B., Millard-Stafford, M. L., & Rupp, J. C. (1991). Peak heart rates during maximal running and swimming: Implications for exercise prescription. *International Journal of Sports Medicine, 12*(3), 309–312.
- El Helou, N., Tafflet, M., Berthelot, G., et al. (2012). Impact of environmental parameters on marathon running performance. *PLoS ONE, 7*(5), e37407.
- Ely, M. R., Cheuvront, S. N., Roberts, W. O., & Montain, S. J. (2007). Impact of weather on marathon-running performance. *Medicine & Science in Sports & Exercise, 39*(3), 487–493.
- Foster, C., Florhaug, J. A., Franklin, J., et al. (2001). A new approach to monitoring exercise training. *Journal of Strength and Conditioning Research, 15*(1), 109–115.
- García-Ramos, A., Feriche, B., Calderón, C., et al. (2015). Training load quantification in elite swimmers using a modified version of the training impulse method. *European Journal of Sport Science, 15*(2), 85–93.
- Hulin, B. T., Gabbett, T. J., Lawson, D. W., Caputi, P., & Sampson, J. A. (2016). The acute:chronic workload ratio predicts injury: High chronic workload may decrease injury risk in elite rugby league players. *British Journal of Sports Medicine, 50*(4), 231–236.
- Impellizzeri, F. M., Tenan, M. S., Kempton, T., Novak, A., & Coutts, A. J. (2020). Acute:chronic workload ratio: Conceptual issues and fundamental pitfalls. *International Journal of Sports Physiology and Performance, 15*(6), 907–913.
- Karvonen, M. J., Kentala, E., & Mustala, O. (1957). The effects of training on heart rate: A longitudinal study. *Annales Medicinae Experimentalis et Biologiae Fenniae, 35*(3), 307–315.
- Mantzios, K., Ioannou, L. G., Panagiotaki, Z., et al. (2022). Effects of weather parameters on endurance running performance: Discipline-specific analysis of 1258 races. *Medicine & Science in Sports & Exercise, 54*(1), 153–161.
- Morton, R. H., Fitz-Clarke, J. R., & Banister, E. W. (1990). Modeling human performance in running. *Journal of Applied Physiology, 69*(3), 1171–1177.
- Plews, D. J., Laursen, P. B., Stanley, J., Kilding, A. E., & Buchheit, M. (2013). Training adaptation and heart rate variability in elite endurance athletes: Opening the door to effective monitoring. *Sports Medicine, 43*(9), 773–781.
- Tudor-Locke, C., Aguiar, E. J., Han, H., et al. (2019). Walking cadence (steps/min) and intensity in 21–40 year olds: CADENCE-adults. *International Journal of Behavioral Nutrition and Physical Activity, 16*, 8.
- Tudor-Locke, C., Ducharme, S. W., Aguiar, E. J., et al. (2020). Walking cadence (steps/min) and intensity in 41 to 60-year-old adults: The CADENCE-adults study. *International Journal of Behavioral Nutrition and Physical Activity, 17*, 137.
- Wallace, L. K., Slattery, K. M., & Coutts, A. J. (2009). The ecological validity and application of the session-RPE method for quantifying training loads in swimming. *Journal of Strength and Conditioning Research, 23*(1), 33–38.
