# Design notes

These are the decisions behind the views, so the reasoning survives the code.

## Stance
- **Descriptive, not prescriptive.** The app reads history and shows what is in it. It does not issue plans or push workouts to a watch.
- **Rest is celebrated.** Good recovery is never shown as a lack. No "unproductive" label, no red for a day off.
- **Look inside the numbers.** The aim is the composition behind a headline figure: the gaps, how a build happened, what one session did to the next.
- **Audience:** people who train most days. The native Fitness or Workout app is plenty for a weekend runner. This is for the person who wants more than "graph goes up, good".

## Quiet first
- **Three panels:** the latest sessions, the mosaic, the surroundings. What just happened comes first, then the whole, then what might have shaped it.
- **Three layers under a session:** its gems, a gem over time, its graph. Each layer gets a full panel's width and full-size type. An earlier version stopped at two layers and had to print the detail small to fit it. One session, one gem and one graph are open at a time.
- **One visual language**, taken from the mosaic: colour is rank (navy, blue, green), a yellow edge is the top fifth, size is amount, warm is recovery, a dashed shape is something missing or poor, and higher is better.
- **Trends over the latest value.** The direction and its certainty come first. Trend lines stay faint, so no chart says "line go up".
- **Say nothing until it is clear.** "No change" and "too few yet" are shown, never hidden.
- **The session card is the one way into a session**, wherever you start from.

## The mosaic
A calendar-like field of hexagonal tiles. Runs are the large patches. Swims, walks and mobility sessions sit inside or beside them. Rest fills the rest.
- **Glow = overnight charge.** A warm glow is how much the night gave back, from sleep heart rate and HRV against the athlete's own window.
- **Drain = what the day used.** Training load, shown as a share of that charge, so you see charge, use and what was left.
- **Thin spots.** When recovery was low, the tile shows a hole in the fabric. It describes the night. It does not scold.
- Tapping a tile opens the day with its numbers in plain words.

## Load
Heart-rate-weighted load (Banister TRIMP) is used instead of minutes. Minutes alone over-count long, easy sessions: a 90-minute yoga day looked bigger than a hard 40-minute run. Maximum and resting heart rate are settings, not constants. METs are a fallback only for sessions with no heart rate.

## Ranks
- Runs are ranked against runs of a similar length (a distance class), on power, cadence and watts per heartbeat. Class edges are settings.
- Pace is ranked only for longer runs. Short runs are effort and feel runs, so no pace comparisons or targets.
- Swim comparisons are only fair when the lane was comparable. Lane density is recorded per length. Compare clear-lane lengths across sessions.

## Peaks and valleys
For each run: the best minute, the best five minutes, and the weakest running minute. The gap between best and weakest, as a share of the run's average power, compares execution with intent. It is not good or bad.

## Data quality
- **Optical heart rate can lock onto cadence**, especially in the cold or on a loose strap. A heart rate within a few beats of cadence (in steps per minute) is treated as lock and excluded, along with the first minute of a run.
- **Weather is a snapshot, not a step.** Hourly observations are points on a drifting curve. Interpolate between them and label the source: observed station, or watch-reported.
- **Say what is missing.** A blank is shown as blank. A figure computed on a different rule is not mixed in.

## Colour
- Rank scale runs from deep navy through blue to a bright green at the top.
- Yellow marks peaks.
- Violet is walking beyond your usual day: effort, kept apart from the warm amber of rest and recovery.
- Inferred values are labelled where they appear (a "likely" shoe, an "about" lock share), and drawn lighter (hatched shoe km).
- Red is for warnings only (one exception: red is a clear lane on swim bands).
- No blue text on grey.

## Blocks and goals
A block says what a stretch of training was for. There are six types: build, maintain, recovery, injury or illness, returning, unstructured. A race is a goal date on a build and travel is a note, so neither needs a type. Base and peak phases are left out.
- **Nothing is closed off.** Every session keeps counting in every rank. A block changes what you look at and what you compare with, never the ranks.
- **Against last time.** The current block is read beside the last one of its kind, day for day; a return is read against the level before the injury. The other block can always be changed by hand.
- **The type decides what leads.** A maintain block leads with evenness. Recovery and injury lead with sleep heart rate and HRV. More distance sooner is never marked better.
- **The archive holds two things:** the athlete's own words, and a summary as it was worked out that day. When today's calculations differ, the page says so and shows both. Blocks get no score or grade.

## Any sport
Compound is for whatever someone trains, not for running and swimming. The code asks `sports.js` what a session is: what its output is (power, speed, SWOLF, or heart rate alone), whether more is better, what makes two sessions comparable, and which extras it has.
- A sport is added by describing it, not by writing code for it.
- Every main activity gets the same page. A part is left out only when the sport cannot answer it: no finish without an output, no rank without five sessions of similar length.
- Runs and swims can be unticked like anything else. What is unticked still counts in load and stays on the mosaic, because the body did it.
- What sports share is time, so views that hold several at once (the rings) measure time.
- Ground is compared with like ground. A hilly session is not a bad flat one, so it is ranked only among hilly ones.
- Going down counts as much as going up, and is described, not scored.
- Heart rate alone is never better or worse. A hard hockey game is not an improvement on an easy one.
- `node tools/test_sports.js` counts where the page still names runs or swims. That number may only go down.

## Words
Every claim names how many, of which group, and over what stretch of time. The stretch should be one a person can feel: the last ten nights, the last four weeks, this block. The count comes first and the judgement, if any, after it.

What a tap opens has to be on the screen when the tap ends.

Sentences describe and never praise or scold. A change of pattern, a long stretch and a day off get the same voice. Facts that matter to the body are still said, plainly. On an ordinary day the page says nothing. One event is a wildcard, twice is worth naming, and only a month of it is a new routine.

## Settings
Maximum and resting heart rate, shoes, blocks, distance classes, time zone, units. Defaults are sensible; nothing personal is baked in.

## Privacy
Local-first. No backend, no account.
