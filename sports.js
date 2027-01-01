/* Compound sports: what each kind of activity measures. The import, the storage and the page ask this file
   what a session is, instead of asking "is it a run?". Adding a sport means adding a description here.

   noun      one, many      ger   the doing of it, for sentences
   table     where its rows are kept: 'runs' and 'swims' have tables of their own; the rest share 'other' and 'details'
   kind      the short name saved with each session (older imports and notes files use these, so they stay)
   reader    'grid'    second-by-second samples   'lengths'  one row per pool length
   output    what the body produces, first choice first; an empty list means heart rate and time only
   moving    m/s above which a second counts as moving; null counts every second
   steady    m/s: the mean a whole minute needs, and the least any of its seconds may show
   steps     cadence is counted per foot
   lock      how a heart rate stuck on the step rate is recognised: 'near' any second close to it (running, where the two sit far apart),
             'break' only a stretch that ends in a sudden break away (walking, where the two are often close anyway), null never
   hills     its elevation is read for climbs and descents
   similar   what makes two sessions comparable: 'distance', 'duration' or 'pool' (distance, stroke mix and lane)
   extras    things only this sport has */
(function(root){
  'use strict';
  /* up: 1 more is better, -1 less is better, 0 neither (heart rate at hockey is not a score) */
  const MEASURES = {
    power: {name: 'Power', unit: ' W', dp: 0, up: 1, per: {name: 'Watts per beat', dp: 2, up: 1}},
    speed: {name: 'Speed', unit: ' km/h', dp: 1, up: 1, per: {name: 'Metres per beat', dp: 2, up: 1}},
    swolf: {name: 'SWOLF', unit: '', dp: 1, up: -1, per: null},
    heart: {name: 'Heart rate', unit: ' bpm', dp: 0, up: 0, per: null}
  };
  const SPORTS = [
    {id: 'run', ger: 'running', match: /run/i, noun: ['run', 'runs'], kind: 'run', table: 'runs', reader: 'grid', output: ['power', 'speed'], moving: 0.8, steady: [1.8, 1.0], steps: true, lock: 'near', hills: true, similar: 'distance', extras: ['shoe', 'pace']},
    {id: 'swim', ger: 'swimming', match: /swim/i, noun: ['swim', 'swims'], kind: 'swim', table: 'swims', reader: 'lengths', output: ['swolf'], moving: null, steady: null, steps: false, lock: null, similar: 'pool', extras: ['lane', 'strokes']},
    {id: 'walk', ger: 'walking', match: /walk|hik/i, noun: ['walk', 'walks'], kind: 'walk', table: 'other', reader: 'grid', output: ['speed'], moving: 0.5, steady: [0.8, 0.3], steps: true, lock: 'break', hills: true, similar: 'distance', extras: []},
    {id: 'ride', ger: 'riding', match: /cycl|\bbik|\bride/i, noun: ['ride', 'rides'], kind: 'mob', table: 'other', reader: 'grid', output: ['power', 'speed'], moving: 1.5, steady: [2.5, 1.0], steps: false, lock: null, hills: true, similar: 'distance', extras: []},
    {id: 'row', ger: 'rowing', match: /\brow/i, noun: ['row', 'rows'], kind: 'mob', table: 'other', reader: 'grid', output: ['power', 'speed'], moving: 0.8, steady: [1.2, 0.5], steps: false, lock: null, similar: 'distance', extras: []},
    {id: 'glide', match: /\bski|skat|paddl|kayak|canoe|wheelchair/i, noun: ['session', 'sessions'], kind: 'mob', table: 'other', reader: 'grid', output: ['speed'], moving: 0.8, steady: [1.2, 0.5], steps: false, lock: null, similar: 'distance', extras: []}
  ];
  /* yoga, strength, hockey, and anything not described above */
  const OTHER = {id: 'other', match: null, noun: ['session', 'sessions'], kind: 'mob', table: 'other', reader: 'grid', output: [], moving: null, steady: null, steps: false, lock: null, similar: 'duration', extras: []};

  const of = type => SPORTS.find(s => s.match.test(String(type || ''))) || OTHER;
  const byKind = kind => SPORTS.find(s => s.kind === kind) || OTHER;
  const kindOf = type => of(type).kind;
  /* a sport with a table of its own is matched only with itself when the same session arrives from two apps */
  const own = kind => byKind(kind).table !== 'other';

  /* ---------- every session, whatever the sport, in one form ----------
     {sport, type, kind, date, start, min, km, hr, out, outName, eff, a, h, fin, lo, hi, m1, m2, like}
     out: mean output   eff: output per beat   a: output per beat (or SWOLF) by thirds   h: heart rate by thirds
     fin: last third against the first   lo, hi, m1, m2: weakest, best and the ends of the middle 80%   like: comparison group */
  const num = v => v === '' || v == null || !Number.isFinite(+v) ? null : +v;
  const at = r => r.date + '|' + (r.start || '');
  const r3 = v => Math.round(v * 1000) / 1000, r1 = v => Math.round(v * 10) / 10;
  const perBeat = (name, o, h) => o > 0 && h > 0 ? r3(name === 'speed' ? o / 3.6 * 60 / h : o / h) : null;   // speed is kept in km/h
  const all3 = a => a.every(v => v != null) ? a : null;
  const finish = (a, up) => !a ? null : up < 0 ? r1(a[2] - a[0]) : r1((a[2] / a[0] - 1) * 100);
  function sessions(T, opt){
    const O = opt || {}, dist = O.classOf || (() => 'all'), out = [], idx = rows => { const m = {}; (rows || []).forEach(r => { m[at(r)] = r; if (!r.start) m[r.date + '|'] = r; }); return m; };
    const find = (m, r) => m[at(r)] || m[r.date + '|'] || null;
    const P = idx(T.peaks), Q = idx(T.swimPeaks), D = {};
    // by activity too, so two that start in the same minute keep their own details
    (T.details || []).forEach(r => { (D[r.type] = D[r.type] || []).push(r); }); Object.keys(D).forEach(k => { D[k] = idx(D[k]); });
    const push = (S, type, r, o) => out.push(Object.assign({sport: S.id, type, kind: S.kind, date: r.date, start: r.start || '', hr: num(r.avg_hr_bpm)}, o));
    (T.runs || []).forEach(r => {
      const S = byKind('run'), p = find(P, r), km = num(r.distance_km), w = num(r.avg_power_w), pace = num(r.pace_s_per_km), h = num(r.avg_hr_bpm);
      const raw = p ? all3([1, 2, 3].map(i => { const x = num(p['pw' + i]), y = num(p['hr' + i]); return x > 0 && y > 0 ? x / y : null; })) : null, a = raw && raw.map(r3);
      push(S, 'Running', r, {km, min: km && pace ? r1(km * pace / 60) : null, outName: 'power', out: w, eff: w && h ? r3(w / h) : null, a, h: p ? all3([1, 2, 3].map(i => num(p['hr' + i]))) : null, fin: finish(raw, 1),
        lo: p ? num(p.low60_w) : null, hi: p ? num(p.p60_w) : null, m1: p ? num(p.p10_w) : null, m2: p ? num(p.p90_w) : null, like: dist(km)});
    });
    (T.swims || []).forEach(r => {
      const S = byKind('swim'), p = find(Q, r), sw = num(r.avg_swolf), m = num(r.distance_m), a = p ? all3([1, 2, 3].map(i => num(p['sw' + i]))) : null;
      push(S, 'Swim', r, {km: m == null ? null : m / 1000, min: num(r.duration_min), outName: 'swolf', out: sw, eff: null, a, h: null, fin: finish(a, -1),
        lo: p ? num(p.worst_swolf) : null, hi: p ? num(p.best_swolf) : null, m1: p ? num(p.swolf90) : null, m2: p ? num(p.swolf10) : null, like: (m < 900 ? m : m < 1100 ? 1000 : m < 1400 ? 1250 : 1500) + ' m'});
    });
    (T.other || []).forEach(r => {
      const S = of(r.type), d = find(D[r.type] || {}, r), km = num(r.distance_km), min = num(r.minutes), on = d && d.output || '', a = d ? all3([1, 2, 3].map(i => perBeat(on, num(d['o' + i]), num(d['h' + i])))) : null;
      // speed is distance over the whole session, stops included, so sessions with and without a detailed file rank on one basis; mv is the file's own moving speed
      const whole = S.output.includes('speed') && km > 0 && min > 0 ? r1(km / min * 60) : null, o = d && on !== 'speed' ? num(d.avg_out) : whole != null ? whole : d ? num(d.avg_out) : null, mv = d && on === 'speed' ? num(d.avg_out) : null, name = on || (o != null ? 'speed' : ''), h = d && num(d.avg_hr) || num(r.avg_hr_bpm);
      push(S, r.type, r, {km, min, mv, outName: name || 'heart', out: o, eff: name ? perBeat(name, o, h) : null, a, h: d ? all3([1, 2, 3].map(i => num(d['h' + i]))) : null, fin: finish(a, 1),
        lo: d ? num(d.low60) : null, hi: d ? num(d.best60) : null, m1: d ? num(d.p10) : null, m2: d ? num(d.p90) : null,
        like: S.similar === 'distance' && km > 0 ? dist(km) : min == null ? 'all' : min < 20 ? 'under 20 min' : min < 45 ? '20 to 45 min' : min < 75 ? '45 to 75 min' : '75 min and over'});
    });
    return out.sort((x, y) => x.date + x.start < y.date + y.start ? -1 : x.date + x.start > y.date + y.start ? 1 : 0);
  }

  root.CompoundSports = {SPORTS, OTHER, MEASURES, of, byKind, kindOf, own, sessions};
})(typeof self !== 'undefined' ? self : globalThis);
