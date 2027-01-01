/* Compound prose: what you usually do, found by counting, and a few plain sentences about it.
   No model and no randomness: the same log always gives the same words.

   A pattern is the most recent unbroken stretch of the same outcome, so it is found again after every change and ends the moment it is broken.
   Nothing here praises or scolds. A change of pattern, a day off and a long stretch are told in the same voice. */
(function(root){
  'use strict';
  const DAY = 864e5, T = d => Date.parse(d + 'T00:00:00Z'), day = (d, n) => new Date(T(d) + n * DAY).toISOString().slice(0, 10), gap = (a, b) => Math.round((T(b) - T(a)) / DAY);
  const wd = d => new Date(T(d)).getUTCDay(), NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const NEED = {weekday: 4, after: 5, stop: 4, like: 4}, MEMORY = 120, FRESH = 28;
  const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], num = n => NUM[n] || String(n);
  const ORD = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'], ord = n => ORD[n] || 'Day ' + n;
  const cap = t => t ? t[0].toUpperCase() + t.slice(1) : t, an = t => (/^[aeiou]/i.test(t) ? 'an ' : 'a ') + t;
  const join = (L, w) => L.length < 2 ? L[0] || '' : L.slice(0, -1).join(', ') + ' ' + w + ' ' + L[L.length - 1];

  /* sessions: [{date, kind, type, size, main}]   opt: {end, reset, words(kind) -> {one, ger}} */
  function reader(sessions, opt){
    const O = opt || {}, by = {}, all = {};
    sessions.forEach(s => { (all[s.date] = all[s.date] || []).push(s); if (s.main) (by[s.date] = by[s.date] || []).push(s); });
    const dates = Object.keys(all).sort(), first = dates[0], end = O.end;
    const floor = [first, day(end, -MEMORY), O.reset || ''].sort().pop();     // patterns never reach behind this day
    const has = (d, k) => (by[d] || []).some(s => s.kind === k), label = d => Array.from(new Set((by[d] || []).map(s => s.kind))).sort().join('+');
    const kinds = Array.from(new Set(sessions.filter(s => s.main).map(s => s.kind)));
    const streak = (d, k) => { let n = 0; while (day(d, -n) >= first && has(day(d, -n), k)) n++; return n; };
    /* finished stretches of one kind, newest first: {from, to, n, next} */
    const stretches = (k, before) => { const L = []; let d = day(before, -1); while (d >= floor){ if (has(d, k)){ const n = streak(d, k); L.push({from: day(d, 1 - n), to: d, n, next: label(day(d, 1))}); d = day(d, -n); } else d = day(d, -1); } return L; };
    /* how many of the same weekday in a row, newest first, hold what f asks */
    const weeks = (d, f) => { let n = 0; for (let x = day(d, -7); x >= floor && f(x); x = day(x, -7)) n++; return n; };

    /* what the patterns say about day d, looking only at the days before it */
    function expect(d){
      const out = [];
      kinds.forEach(k => { const n = weeks(d, x => has(x, k)); if (n >= NEED.weekday) out.push({rule: 'weekday', kind: k, yes: true, n, day: NAMES[wd(d)]}); });
      { const n = weeks(d, x => !label(x)); if (n >= NEED.weekday) out.push({rule: 'weekday', kind: null, yes: false, n, day: NAMES[wd(d)]}); }
      const y = day(d, -1), was = label(y);
      if (was) kinds.filter(k => !was.split('+').includes(k)).forEach(k => {
        let n = 0, fresh = 0; for (let x = day(d, -1); x > floor; x = day(x, -1)){ if (label(day(x, -1)) !== was) continue; if (!has(x, k)) break; n++; if (gap(x, d) <= FRESH) fresh++; }
        if (n >= NEED.after && fresh >= 2) out.push({rule: 'after', kind: k, yes: true, n, was});
      });
      kinds.forEach(k => { const n = streak(y, k); if (n < 2) return; const L = stretches(k, day(y, 1 - n)).filter(s => s.n >= n); let c = 0; while (c < L.length && L[c].n === n) c++; if (c >= NEED.stop && gap(L[0].to, d) <= 42) out.push({rule: 'stop', kind: k, yes: false, n, c, next: Array.from(new Set(L.slice(0, c).map(s => s.next)))}); });
      return out;
    }

    /* the weeks themselves: have the last four been unlike the six before them? Every way of splitting those ten weeks is tried, and the real split has to be among the most different. */
    function changed(d){
      const wk = i => { const o = {}; for (let j = 0; j < 7; j++){ const x = day(d, -7 * i - j), l = label(x) || 'off'; l.split('+').forEach(k => { o[wd(x) + k] = 1; }); } return o; };
      if (day(d, -69) < first) return null; const W = Array.from({length: 10}, (_, i) => wk(i)), K = Array.from(new Set(W.flatMap(Object.keys)));
      const far = S => { let t = 0; K.forEach(k => { let a = 0, b = 0; W.forEach((w, i) => { if (S.has(i)) a += w[k] || 0; else b += w[k] || 0; }); t += Math.abs(a / 4 - b / 6); }); return t; };
      const real = far(new Set([0, 1, 2, 3])); let n = 0, more = 0;
      for (let a = 0; a < 7; a++) for (let b = a + 1; b < 8; b++) for (let c = b + 1; c < 9; c++) for (let e = c + 1; e < 10; e++){ n++; if (far(new Set([a, b, c, e])) >= real - 1e-9) more++; }
      return {p: more / n, from: day(d, -27)};
    }
    return {first, floor, kinds, has, label, streak, stretches, weeks, expect, changed, all, by, day, gap, wd};
  }

  /* the sentences. facts: {end, next, hilly, load, steep, injury, unit(kind), newBlock} */
  function write(sessions, opt){
    if (!sessions.length) return null;
    const R = reader(sessions, opt), E = opt.end, F = opt.facts || {}, w = opt.words, md = opt.md, today = R.all[E] || [], mine = R.by[E] || [], recap = [], exp = R.expect(E), log = gap(R.first, E);
    const nm = l => l ? l.split('+').map(k => w(k).one) : ['day off'], others = today.filter(s => !s.main).map(s => s.type);
    const recent = k => sessions.filter(s => s.kind === k && s.size > 0 && s.date <= E);
    const lead = R.kinds.map(k => [k, Array.from({length: FRESH}, (_, i) => R.has(day(E, -i), k)).filter(Boolean).length]).sort((a, b) => b[1] - a[1])[0], K = lead && lead[1] ? lead[0] : null, name = NAMES[wd(E)];

    /* ---- what happened ---- */
    if (mine.length){
      const broke = exp.find(e => e.rule === 'weekday' && e.yes && !R.has(E, e.kind)), rest = exp.find(e => e.rule === 'weekday' && !e.yes), ks = Array.from(new Set(mine.map(s => s.kind)));
      const back = ks.map(k => { const d = Object.keys(R.by).filter(x => x < E && R.has(x, k)).sort().pop(); return {k, d, n: d ? gap(d, E) : null}; }).find(x => (x.d && x.n >= 60) || (!x.d && log >= 60));
      const wasK = R.kinds.find(k => !R.has(E, k) && !R.has(day(E, -7), k) && ks.some(j => R.has(day(E, -7), j)) && R.weeks(day(E, -7), x => R.has(x, k)) >= NEED.weekday);
      if (back) recap.push('Wildcard: ' + w(back.k).ger + ', your first ' + (back.d ? 'since ' + md(back.d) : 'in this log') + '.');
      else if (broke) recap.push('Wildcard: ' + an(name + ' ' + w(ks[0]).one) + '. Your last ' + num(broke.n) + ' ' + name + 's each had ' + an(w(broke.kind).one) + '.');
      else if (wasK) recap.push('Second ' + name + ' ' + w(ks.find(j => R.has(day(E, -7), j))).one + ' in a row, after ' + num(R.weeks(day(E, -7), x => R.has(x, wasK))) + ' ' + name + 's of ' + w(wasK).ger + '.');
      else if (rest) recap.push('Wildcard: ' + an(name + ' ' + w(ks[0]).one) + '. Your last ' + num(rest.n) + ' ' + name + 's were days off.');
      ks.forEach(k => { const n = R.streak(E, k); if (n < 3) return;
        const from = day(E, 1 - n); let d = day(from, -1), last = null; while (d >= R.first && !last){ if (R.has(d, k)){ const m = R.streak(d, k); if (m >= n) last = d; d = day(d, -m); } else d = day(d, -1); }
        const far = last ? gap(last, E) : log, L = R.stretches(k, from).filter(s => s.n >= 3), sat = s => { for (let i = 0; i < s.n; i++) if ([0, 6].includes(wd(day(s.from, i)))) return true; return false; }; let c = 0; while (c < L.length && sat(L[c])) c++;
        const g = w(k).ger, long = far >= FRESH && n > 3 ? ', your longest stretch ' + (last ? 'since ' + md(last) : 'in this log') : '';
        recap.push((n === 3 ? 'Third day of ' + g + ' in a row' : cap(num(n)) + ' days of ' + g + ' in a row') + long + '.' + (c >= NEED.like && !sat({from, n}) ? ' This one is midweek; your last ' + num(c) + ' like it ran through a weekend.' : '')); });
      if (F.hilly) recap.push(F.hilly);
      mine.forEach(s => { const P = recent(s.kind).filter(q => q.date < E), L = P.filter(q => gap(q.date, E) <= FRESH); if (!(s.size > 0) || L.length < 5 || P.some(q => q.size >= s.size && gap(q.date, E) <= FRESH)) return; const d = P.filter(q => q.size >= s.size).pop(); recap.push('Your longest ' + w(s.kind).one + ' ' + (d ? 'since ' + md(d.date) : 'in this log') + '.'); });
      if (F.best) recap.push(F.best);
    } else {
      let out = 0; while (out <= 8 && day(E, -out) >= R.first && !R.label(day(E, -out))) out++;
      if (out > 7) return null;   // a long break is nobody's business to narrate
      const k = K && R.streak(day(E, -1), K) >= 2 ? K : null, n = k ? R.streak(day(E, -1), k) : 0, usual = exp.find(e => !e.yes), ye = exp.find(e => e.yes);
      recap.push((others.length ? cap(join(Array.from(new Set(others.map(t => t === 'Session' ? 'a workout' : t.toLowerCase()))), 'and')) + ', on a day without ' + join(R.kinds.slice(0, 3).map(q => w(q).ger), 'or') : out > 1 ? cap(num(out)) + ' days off in a row' : 'A day off') + (n ? ' after ' + num(n) + ' days of ' + w(k).ger : '') + (usual && !ye ? ', as usual' : '') + '.' + (out < 2 && ye && ye.rule === 'weekday' && !usual ? ' Your last ' + num(ye.n) + ' ' + ye.day + 's each had ' + an(w(ye.kind).one) + ', so this is a change.' : ''));
      if (F.sleep) recap.push(F.sleep);
    }

    /* ---- what usually comes next ---- */
    let next = '', options = [], N = F.next;
    if (N){
      const X = R.expect(N), tell = e => e.rule === 'after' ? 'each of your last ' + num(e.n) + ' ' + nm(e.was).join(' and ') + ' days was followed by ' + an(w(e.kind).one) : e.rule === 'stop' ? 'the last ' + num(e.c) + ' times you had ' + num(e.n) + ' days of ' + w(e.kind).ger + ' in a row, ' + join(e.next.map(l => l ? nm(l).map(an).join(' and ') : 'a day off'), 'or') + ' came next' : e.yes ? 'your last ' + num(e.n) + ' ' + e.day + 's each had ' + an(w(e.kind).one) : 'your last ' + num(e.n) + ' ' + e.day + 's were days off';
      const yes = X.filter(e => e.yes).sort((a, b) => (b.kind === K) - (a.kind === K) || (a.rule === 'weekday' ? 0 : 1) - (b.rule === 'weekday' ? 0 : 1))[0], no = X.find(e => !e.yes), when = F.when || 'Tomorrow';
      if (yes && no) next = 'Two patterns meet ' + when.toLowerCase() + ': ' + tell(yes) + ', and ' + tell(no) + '.'; else if (yes || no) next = when + ' is a ' + NAMES[wd(N)] + ': ' + tell(yes || no) + '.';
      /* the same weekday going long, short, long, short */
      if (K){ const V = []; for (let x = day(N, -7); x >= R.floor && V.length < 8; x = day(x, -7)){ const q = (R.by[x] || []).filter(s => s.kind === K && s.size > 0); if (!q.length) break; V.push(Math.max(...q.map(s => s.size))); }
        let c = 1; while (c < V.length && Math.abs(V[c] - V[c - 1]) >= Math.max(1, .15 * V[c]) && (c < 2 || (V[c] - V[c - 1]) * (V[c - 1] - V[c - 2]) < 0)) c++;
        if (c >= 5) next += (next ? ' ' : '') + 'Your ' + NAMES[wd(N)] + 's have been going longer, shorter in turn, and the last was the ' + (V[0] > V[1] ? 'longer' : 'shorter') + ' one.'; }
      if (next && yes && yes.kind === K){
        const q = (a, p) => { const s = a.slice().sort((x, y) => x - y), i = (s.length - 1) * p, l = Math.floor(i); return s[l] + (s[Math.ceil(i)] - s[l]) * (i - l); }, P = recent(K).filter(s => s.date >= R.floor), same = P.filter(s => wd(s.date) === wd(N)).slice(-8), near = P.filter(s => gap(s.date, E) <= 42), pool = same.length >= 4 ? same : near;
        if (pool.length >= 4){ const u = F.unit(K), step = u.step, rd = v => Math.round(v / step) * step, a = rd(q(pool.map(s => s.size), .2)), b = rd(q(pool.map(s => s.size), .8));
          options.push(['Maintain', (a === b ? 'about ' + a : a + ' to ' + b) + ' ' + u.name + (F.hilly ? ', on the flat' : '') + ', as on most of your ' + (same.length >= 4 ? NAMES[wd(N)] + 's' : 'recent ' + w(K).many)]);
          const big = near.length >= 6 ? rd(q(near.map(s => s.size), .85)) : 0, last = big && near.filter(s => s.size >= big * .95).pop();
          if (last && big >= b + step && gap(last.date, N) >= 3 && !F.injury && !(F.load >= 1.3)) options.push(['Improve', 'about ' + big + ' ' + u.name + '; your last was ' + md(last.date)]); }
        const stop = no && no.rule === 'stop' ? no.next : [], alt = stop.length ? stop.map(l => l ? nm(l).map(an).join(' and ') : 'a day off') : R.kinds.filter(k => k !== K && P.length && recent(k).some(s => gap(s.date, E) <= FRESH)).slice(0, 1).map(k => an(w(k).one)).concat('a day off');
        options.push(['Protect', join(alt, 'or') + (F.steep ? '; ' + F.steep : '')]);
      }
    }
    /* ---- a new normal: offered, never declared ---- */
    let block = null; if (!F.newBlock){ const c = R.changed(E); if (c && c.p <= .02) block = {from: c.from, say: 'Your weeks have looked different since about ' + md(c.from) + '.'}; }
    return {recap: recap.slice(0, 2), next, options, block, rest: !mine.length, others: Array.from(new Set(others))};
  }
  const api = {reader, write, NEED};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CompoundProse = api;
})(typeof self !== 'undefined' ? self : this);
