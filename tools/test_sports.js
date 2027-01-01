/* node tools/test_sports.js   (run from the project folder)
   1. every sport's description is complete   2. activity names land on the right sport
   3. a session of any sport gets the same treatment in the shared list   4. the page may not grow new "is it a run?" checks */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
globalThis.self = globalThis; require(path.join(root, 'sports.js'));
const S = globalThis.CompoundSports; let n = 0;
const ok = (c, m) => { n++; if (!c) { console.error('FAILED: ' + m); process.exitCode = 1; } };

S.SPORTS.concat(S.OTHER).forEach(s => {
  ['id', 'noun', 'kind', 'table', 'reader', 'output', 'moving', 'steady', 'steps', 'lock', 'similar', 'extras'].forEach(k => ok(k in s, s.id + ' lacks ' + k));
  s.output.forEach(o => ok(S.MEASURES[o], s.id + ': unknown output ' + o));
  if (s.reader === 'grid' && s.output.length) ok(Array.isArray(s.steady) && s.steady.length === 2, s.id + ' needs a steady minute');
});
const names = {'Outdoor Running': 'run', 'Trail Run': 'run', 'Pool Swim': 'swim', 'Open Water Swim': 'swim', 'Outdoor Walking': 'walk', Hiking: 'walk', 'Outdoor Cycling': 'ride', biking: 'ride', Rowing: 'row',
  'Cross Country Skiing': 'glide', Yoga: 'other', 'Functional Strength Training': 'other', Hockey: 'other', Rolling: 'other', Session: 'other', '': 'other'};
Object.keys(names).forEach(k => ok(S.of(k).id === names[k], '"' + k + '" is read as ' + S.of(k).id));

const inside = {o1: 20, o2: 21, o3: 22, h1: 120, h2: 125, h3: 130};
const T = {runs: [{date: '2026-01-01', start: '06:00', distance_km: 5, pace_s_per_km: 360, avg_hr_bpm: 140, avg_power_w: 210}], peaks: [{date: '2026-01-01', start: '06:00', pw1: 200, hr1: 130, pw2: 210, hr2: 140, pw3: 220, hr3: 150}],
  other: [{date: '2026-01-02', start: '07:00', type: 'Cycling', minutes: 60, distance_km: 20, avg_hr_bpm: 125}, {date: '2026-01-03', start: '08:00', type: 'Yoga', minutes: 40, avg_hr_bpm: 80}, {date: '2026-01-04', start: '08:00', type: 'Walking', minutes: 30, distance_km: 2.5, avg_hr_bpm: 95}],
  details: [Object.assign({date: '2026-01-02', start: '07:00', type: 'Cycling', output: 'speed', avg_out: 21, avg_hr: 125}, inside)]};
const two = S.sessions({other: [{date: '2026-02-01', start: '09:00', type: 'Walking', minutes: 30, distance_km: 2, avg_hr_bpm: 90}, {date: '2026-02-01', start: '09:00', type: 'Yoga', minutes: 30, avg_hr_bpm: 70}],
  details: [{date: '2026-02-01', start: '09:00', type: 'Yoga', avg_hr: 70, h1: 69, h2: 70, h3: 71}]});
ok(two.find(x => x.type === 'Walking').h === null && two.find(x => x.type === 'Yoga').h.length === 3, 'two activities that start together keep their own details');
const L = S.sessions(T), g = t => L.find(x => x.type === t);
ok(L.length === 4, 'one entry per session'); ok(g('Running').fin === -4.7, 'run finish'); ok(g('Running').eff === 1.5, 'watts per beat');
ok(g('Cycling').a.length === 3 && g('Cycling').fin > 0, 'a ride has thirds and a finish'); ok(g('Cycling').out === 20 && g('Cycling').mv === 21 && g('Cycling').eff === 2.667, 'speed and metres per beat count the whole session, stops included');
ok(g('Yoga').out === null && g('Yoga').outName === 'heart' && g('Yoga').like === '20 to 45 min', 'yoga has time and heart rate, and no score'); ok(S.MEASURES.heart.up === 0, 'heart rate alone is never better or worse');
ok(g('Walking').out === 5 && g('Walking').a === null, 'a walk without a detailed file still has its speed');

/* literal mentions of run and swim in each file. These numbers may only go down: new code asks sports.js. */
const LIMIT = {'app.js': 150, 'import-worker.js': 16, 'import.js': 4, 'notes.js': 13, 'data.js': 5, 'store.js': 2, 'settings.js': 0, 'runtime.js': 0, 'sync.js': 0, 'prose.js': 0};
Object.keys(LIMIT).forEach(f => { const c = (fs.readFileSync(path.join(root, f), 'utf8').match(/'(runs?|swims?)'/g) || []).length; ok(c <= LIMIT[f], f + ' names run or swim ' + c + ' times; the limit is ' + LIMIT[f] + '. Ask sports.js instead.'); if (c < LIMIT[f]) console.log(f + ': down to ' + c + ' from ' + LIMIT[f] + ', lower its limit'); });
if (!process.exitCode) console.log(n + ' sport checks passed');
