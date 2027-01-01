/* Compound import worker: turns export files into rows. Runs off the main thread.
   Input:  {files: [{name, size, file}]}   Output: {records, nights, settings, report}
   Formats understood:
     - per-workout CSV (second-by-second; e.g. "2026-09-10-051128-Outdoor_Running-<device>.csv")
     - Health Export Kit JSON and Markdown exports (workouts and sleep sessions)
     - GPX, TCX and FIT files (Strava, Garmin Connect and most other apps)
     - zip files holding any of the above
     - compound-notes.csv (your own notes per session: shoe, lane, corrected HR or temperature)
     - compound-settings.json (a saved copy of your settings)
   Everything here is computed in memory; nothing leaves the browser. */
'use strict';
importScripts('sports.js');   // what each kind of activity measures
const {of: sportOf, byKind, kindOf} = self.CompoundSports;

/* ---------- small helpers ---------- */
const num = v => { if (v === '' || v == null) return NaN; const x = +v; return Number.isFinite(x) ? x : NaN; };
const r1 = x => Number.isFinite(x) ? Math.round(x * 10) / 10 : '';
const r0 = x => Number.isFinite(x) ? Math.round(x) : '';
const mean = a => { let s = 0, n = 0; for (const v of a) if (Number.isFinite(v)) { s += v; n++; } return n ? s / n : NaN; };

function parseCSV(text){
  const rows = []; let i = 0, field = '', row = [], q = false;
  for (; i < text.length; i++){
    const c = text[i];
    if (q){ if (c === '"'){ if (text[i + 1] === '"'){ field += '"'; i++; } else q = false; } else field += c; }
    else if (c === '"') q = true;
    else if (c === ','){ row.push(field); field = ''; }
    else if (c === '\n'){ row.push(field.replace(/\r$/, '')); rows.push(row); row = []; field = ''; }
    else field += c;
  }
  if (field !== '' || row.length){ row.push(field); rows.push(row); }
  return rows;
}

/* ---------- time zones ----------
   Exports do not agree on a zone: one may write times in America/Resolute, the next in
   America/Edmonton. Every session gets t, its true moment (UTC ms), which is what duplicates are
   matched on, and a start/date in the zone the session itself was recorded in. */
const fmtCache = {};
function wallParts(utc, tz){
  const f = fmtCache[tz] || (fmtCache[tz] = new Intl.DateTimeFormat('en-CA', {timeZone: tz, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'}));
  const o = {}; f.formatToParts(new Date(utc)).forEach(p => { o[p.type] = p.value; });
  return o;
}
function utcToWall(utc, tz){
  try { const o = wallParts(utc, tz); return o.year + '-' + o.month + '-' + o.day + 'T' + o.hour + ':' + o.minute + ':' + o.second; }
  catch (e) { return new Date(utc).toISOString().slice(0, 19); }
}
function wallToUTC(wall, tz){
  const base = Date.parse(wall.slice(0, 19) + 'Z');
  if (!tz) return base;
  try {
    let utc = base;
    for (let i = 0; i < 2; i++){ const w = Date.parse(utcToWall(utc, tz) + 'Z'); utc += base - w; }
    return utc;
  } catch (e) { return base; }
}
const validTZ = tz => { if (!tz) return null; try { Intl.DateTimeFormat('en', {timeZone: tz}); return tz; } catch (e) { return null; } };

function prettyType(type){
  const t = String(type || '').replace(/_/g, ' ').replace(/^(Outdoor|Indoor|Pool|Open Water) /, '').trim();
  if (/^workout$/i.test(t) || /^other$/i.test(t)) return 'Session';
  if (/strength/i.test(t)) return 'Strength';
  const same = {walk: 'Walking', hike: 'Hiking', ride: 'Cycling', biking: 'Cycling', bike: 'Cycling', row: 'Rowing'}[t.toLowerCase()];
  if (same) return same;
  return t ? t[0].toUpperCase() + t.slice(1) : 'Session';
}

/* ---------- per-workout CSV ---------- */
const NAME_RE = /^(\d{4})-(\d\d)-(\d\d)-(\d\d)(\d\d)(\d\d)-(.+?)(?:-[^-]+)?\.csv$/i;

function perSecond(rows, sport){
  const perFoot = !sport || sport.steps ? 2 : 1;   // cadence is counted per foot on foot, as it is elsewhere
  const h = rows[0], idx = n => h.indexOf(n);
  const iT = idx('Since start (second)'), iHR = idx('Heart Rate (bpm)'), iP = idx('Power (watt)'),
        iE = idx('Elevation (meter)'), iK = idx('GCT (ms)'),
        iC = idx('Cadence (count/min)'), iS = idx('Speed (m/s)'), iD = idx('Distance (meter)');
  let maxT = 0; for (let r = 1; r < rows.length; r++){ const t = num(rows[r][iT]); if (t > maxT) maxT = t; }
  const N = Math.floor(maxT) + 1;
  const mk = () => new Float64Array(N).fill(NaN);
  const HR = mk(), P = mk(), C = mk(), S = mk(), E = mk(), K = mk();
  let dist = 0;
  for (let r = 1; r < rows.length; r++){
    const row = rows[r], t = Math.round(num(row[iT]));
    if (!(t >= 0 && t < N)) continue;
    if (iHR >= 0){ const v = num(row[iHR]); if (v > 30) HR[t] = v; }
    if (iP >= 0){ const v = num(row[iP]); if (v >= 0) P[t] = v; }
    if (iC >= 0){ const v = num(row[iC]); if (v > 0) C[t] = v * perFoot; }
    if (iS >= 0){ const v = num(row[iS]); if (v >= 0) S[t] = v; }
    if (iE >= 0){ const v = num(row[iE]); if (Number.isFinite(v)) E[t] = v; }
    if (iK >= 0){ const v = num(row[iK]); if (v > 0) K[t] = v; }
    if (iD >= 0){ const v = num(row[iD]); if (v > dist) dist = v; }
  }
  // carry speed and cadence across short gaps (they are reported every few seconds)
  for (const A of [S, C]){ let last = NaN, age = 0; for (let t = 0; t < N; t++){ if (Number.isFinite(A[t])){ last = A[t]; age = 0; } else if (age++ < 5) A[t] = last; } }
  return {N, HR, P, C, S, E, K, dist, dur: maxT};
}

function cadenceLocked(hr, spm){ return Number.isFinite(hr) && Number.isFinite(spm) && Math.abs(hr - spm) <= 4; }

/* cadence lock by stretch: heart rate that follows the step rate (or half of it), then
   breaks away by 15 bpm or more within a few samples while pace holds. The stretch on the
   cadence side is dropped. Returns [[from, to], ...] in seconds. */
function lockStretches(g){
  const N = g.N, ts = [];
  for (let t = 0; t < N; t++) if (Number.isFinite(g.HR[t])) ts.push(t);
  if (ts.length < 10) return [];
  const lb = x => { let lo = 0, hi = ts.length; while (lo < hi){ const m = (lo + hi) >> 1; if (ts[m] < x) lo = m + 1; else hi = m; } return lo; };
  const isNear = t => Number.isFinite(g.C[t]) && (Math.abs(g.HR[t] - g.C[t]) <= 12 || Math.abs(g.HR[t] - g.C[t] / 2) <= 6);
  const nearf = (a, b) => { let k = 0, n = 0; for (let i = lb(a); i < ts.length && ts[i] < b; i++){ const t = ts[i]; if (!Number.isFinite(g.C[t])) continue; n++; if (isNear(t)) k++; } return [n ? k / n : 0, n]; };
  const med = v => { if (!v.length) return NaN; const s = v.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const medOf = A => (a, b) => { const v = []; for (let t = Math.max(0, a); t < Math.min(N, b); t++) if (Number.isFinite(A[t])) v.push(A[t]); return v.length >= 10 ? med(v) : NaN; };
  const medS = medOf(g.S), medC = medOf(g.C);
  const out = [];
  for (const mode of ['time', 'samples']){
    for (let i = 0; i + 1 < ts.length; i++){
      const t0 = ts[i], t1 = ts[i + 1];
      if (t1 - t0 > 360) continue;
      let A, B;
      if (mode === 'time'){ A = ts.slice(lb(t0 - 60), i + 1); B = ts.slice(i + 1, lb(t1 + 61)); }
      else { A = ts.slice(lb(t0 - 180), i + 1).slice(-5); B = ts.slice(i + 1, lb(t1 + 181)).slice(0, 5); }
      if (A.length < 3 || B.length < 3) continue;
      const a = med(A.map(t => g.HR[t])), b = med(B.map(t => g.HR[t]));
      if (Math.abs(a - b) < 15) continue;
      const aS = mode === 'time' ? t0 - 90 : A[0], bE = mode === 'time' ? t1 + 91 : B[B.length - 1] + 1;
      const sa = medS(aS, t0 + 1), sb = medS(t1, bE);
      if (!(sa >= 1.5) || !(sb > 0) || Math.abs(sa - sb) / sa > 0.10) continue;   // pace held
      if ([medS(t0 - 30, t0 + 1), medS(t1, t1 + 31), medS(t1 + 30, t1 + 61)].some(v => Number.isFinite(v) && Math.abs(v - sa) / sa > 0.10)) continue;   // no slowdown right at the break
      const ca = medC(aS, t0 + 1), cb = medC(t1, bE);
      if (!(ca > 0) || !(cb > 0) || Math.abs(ca - cb) / ca > 0.05) continue;   // and so did the step rate
      if (a > b){
        const hi = nearf(aS, t0 + 1), lo = nearf(t1, bE);
        if (hi[1] < 3 || hi[0] < 0.7 || lo[0] > 0.3) continue;
        let s = t0;
        while (s > 0){ const [f, n] = nearf(s - 60, s); if (n && f < 0.7) break; s -= 60; }
        out.push([s <= 180 ? 0 : s, t1]);   // a lock that starts in the first 3 minutes is a cold start: drop from 0
      } else {
        if (t0 < 300) continue;                       // a rise in the first minutes is the warm-up
        const hi = nearf(t1, bE), lo = nearf(aS, t0 + 1);
        if (hi[1] < 3 || hi[0] < 0.7 || lo[0] > 0.3) continue;
        let e = t1;
        while (e < N){ const [f, n] = nearf(e, e + 60); if (n && f < 0.7) break; e += 60; }
        out.push([t0, Math.min(N, e)]);
      }
    }
  }
  out.sort((x, y) => x[0] - y[0]);
  const m = [];
  for (const [a, b] of out){ if (m.length && a <= m[m.length - 1][1] + 30) m[m.length - 1][1] = Math.max(b, m[m.length - 1][1]); else m.push([a, b]); }
  return m.filter(([a, b]) => b - a >= 20);
}

/* a session in three equal parts, start to finish: mean of each part */
function thirds(xs){
  const n = xs.length; if (n < 6) return ['', '', ''];
  return [0, 1, 2].map(i => { const part = xs.slice(Math.floor(n * i / 3), Math.floor(n * (i + 1) / 3)).filter(Number.isFinite); return part.length ? mean(part) : NaN; });
}
const swimThirds = L => {
  const sw = thirds(L.map(l => l.swolf)), sc = thirds(L.map(l => l.strokes)), tl = thirds(L.map(l => l.time));
  const f = v => Number.isFinite(v) ? r1(v) : '';
  const P = (k, q) => { const v = L.map(l => l[k]).filter(Number.isFinite).sort((a, b) => a - b); if (v.length < 8) return ''; const i = (v.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return r1(v[lo] + (v[hi] - v[lo]) * (i - lo)); };
  return {sw1: f(sw[0]), sw2: f(sw[1]), sw3: f(sw[2]), sc1: f(sc[0]), sc2: f(sc[1]), sc3: f(sc[2]), tl1: f(tl[0]), tl2: f(tl[1]), tl3: f(tl[2]),
    swolf10: P('swolf', .1), swolf90: P('swolf', .9), time10: P('time', .1), time90: P('time', .9)};
};

function runFromCSV(rows, meta){ return runFromGrid(perSecond(rows, byKind('run')), meta); }

/* samples [{t (s since start), hr, p, c (steps/min), s (m/s)}] -> the same 1-second grid as the CSVs */
function gridFromSamples(samples, dist){
  let maxT = 0; samples.forEach(x => { if (x.t > maxT) maxT = x.t; });
  const N = Math.floor(maxT) + 1, mk = () => new Float64Array(N).fill(NaN);
  const HR = mk(), P = mk(), C = mk(), S = mk(), E = mk(), K = mk();
  samples.forEach(x => {
    const t = Math.round(x.t); if (!(t >= 0 && t < N)) return;
    if (x.hr > 30) HR[t] = x.hr; if (x.p >= 0) P[t] = x.p; if (x.c > 0) C[t] = x.c; if (x.s >= 0) S[t] = x.s; if (Number.isFinite(x.e)) E[t] = x.e; if (x.k > 0) K[t] = x.k;
  });
  for (const A of [S, C, HR, P, E]){ let last = NaN, age = 0; for (let t = 0; t < N; t++){ if (Number.isFinite(A[t])){ last = A[t]; age = 0; } else if (age++ < 5) A[t] = last; } }
  return {N, HR, P, C, S, E, K, dist, dur: maxT};
}

/* ---------- the ground: climbs and descents from elevation ----------
   Everything here is counted along the ground (every 5 m), not by the second, so a stop does not look like a flat stretch.
   A hill is a stretch of 4% or steeper that changes height by 5 m or more; a short easier piece (up to 60 m) inside a hill does not split it.
   Position is never read: only height, and height is kept relative to the lowest point of the session. */
const HILL = {cell: 5, grade: 0.04, steep: 0.08, rise: 5, bridge: 60, lag: 40};
function terrainOf(g, sport, hrOK){
  if (!sport.hills || !g.E) return null;
  const N = g.N, D = new Float64Array(N), E = g.E; let has = 0, d = 0;
  for (let t = 0; t < N; t++){ if (Number.isFinite(E[t])) has++; if (Number.isFinite(g.S[t])) d += g.S[t]; D[t] = d; }
  if (has < N * 0.5 || d < 500) return null;
  if (g.dist > 0 && g.dist / d > 0.8 && g.dist / d < 1.25){ const k = g.dist / d; for (let t = 0; t < N; t++) D[t] *= k; d *= k; }
  const C = HILL.cell, n = Math.floor(d / C) + 1, sum = new Float64Array(n), cnt = new Float64Array(n), at = new Int32Array(n).fill(-1);
  for (let t = 0; t < N; t++){ const i = Math.min(n - 1, Math.floor(D[t] / C)); if (at[i] < 0) at[i] = t; if (Number.isFinite(E[t])){ sum[i] += E[t]; cnt[i]++; } }
  const raw = Array.from(sum, (v, i) => cnt[i] ? v / cnt[i] : NaN); let first = raw.findIndex(Number.isFinite);
  for (let i = 0; i < n; i++){ if (at[i] < 0) at[i] = i ? at[i - 1] : 0; if (!Number.isFinite(raw[i])){ if (i < first) raw[i] = raw[first]; else { let j = i; while (j < n && !Number.isFinite(raw[j])) j++; raw[i] = j < n ? raw[i - 1] + (raw[j] - raw[i - 1]) / (j - i + 1) : raw[i - 1]; } } }
  const z = raw.map((_, i) => mean(raw.slice(Math.max(0, i - 2), i + 3)));
  /* a height sensor can drift and then snap back: 30% or steeper, taken at close to the session's ordinary speed, is the sensor and not the ground.
     The snap and the drift that led to it (or followed it) are replaced by a straight line, and the session says so. */
  let mv = 0; for (let t = 0; t < N; t++) if (g.S[t] > (sport.moving || 0)) mv++;
  let fixed = 0; const usualSpeed = d / Math.max(1, mv), W = 4, far = 1000 / C;
  for (let i = 0; i + W < n; i++){
    if (Math.abs(z[i + W] - z[i]) < 0.3 * W * C || W * C / Math.max(1, at[i + W] - at[i]) < 0.8 * usualSpeed) continue;
    const s = Math.sign(z[i + W] - z[i]); let a = i, b = i + W;
    while (a > 0 && (z[a] - z[a - 1]) * s > 0.25) a--; while (b < n - 1 && (z[b + 1] - z[b]) * s > 0.25) b++;
    const from = z[a], to = z[b]; let p = a, q = b;
    while (p > 0 && a - p < far && (z[p] - to) * s < -1) p--; while (q < n - 1 && q - b < far && (z[q] - from) * s > 1) q++;
    const before = (z[p] - to) * s >= -1, after = (z[q] - from) * s <= 1, useP = before && (!after || a - p <= q - b), x = useP ? p : a, y = useP ? b : after ? q : b;
    if (!useP && !after) continue;
    const z0 = z[x], z1 = z[y]; for (let j = x; j <= y; j++) z[j] = z0 + (z1 - z0) * (j - x) / Math.max(1, y - x);
    fixed += (y - x) * C; i = y;
  }
  const G = z.map((_, i) => { const a = Math.max(0, i - 3), b = Math.min(n - 1, i + 3); return b > a ? (z[b] - z[a]) / ((b - a) * C) : 0; });
  // height gained and lost, ignoring ripples under 3 m
  const turns = [0]; let lo = 0, hi = 0, dir = 0;
  for (let i = 1; i < n; i++){
    if (dir >= 0 && z[i] > z[hi]) hi = i;
    if (dir <= 0 && z[i] < z[lo]) lo = i;
    if (dir >= 0 && z[hi] - z[i] > 3){ turns.push(hi); dir = -1; lo = i; } else if (dir <= 0 && z[i] - z[lo] > 3){ turns.push(lo); dir = 1; hi = i; }
  }
  if (dir) turns.push(dir > 0 ? hi : lo);
  let up = 0, down = 0; for (let i = 1; i < turns.length; i++){ const v = z[turns[i]] - z[turns[i - 1]]; if (v > 0) up += v; else down -= v; }
  let su = 0, sd = 0; for (let i = 1; i < n; i++){ const v = z[i] - z[i - 1]; if (G[i] >= HILL.steep && v > 0) su += v; if (G[i] <= -HILL.steep && v < 0) sd -= v; }
  // stretches steep enough, then joined across short easier pieces
  const P = [];
  for (let i = 0; i < n; i++){ const s = G[i] >= HILL.grade ? 1 : G[i] <= -HILL.grade ? -1 : 0, l = P[P.length - 1]; if (!s) continue; if (l && l.s === s && l.b === i - 1) l.b = i; else P.push({s, a: i, b: i}); }
  const J = []; P.forEach(q => { const l = J[J.length - 1];
    if (l && l.s === q.s && (q.a - l.b) * C <= HILL.bridge){ let back = 0, best = z[l.b]; for (let i = l.b; i <= q.a; i++){ best = q.s > 0 ? Math.max(best, z[i]) : Math.min(best, z[i]); back = Math.max(back, (best - z[i]) * q.s); } if (back <= 2 && Math.abs(z[q.b] - z[l.a]) / ((q.b - l.a) * C) >= HILL.grade * 0.85){ l.b = q.b; return; } }
    J.push(q); });
  const moving = t => sport.moving == null || g.S[t] > sport.moving, pick = (A, a, b, ok) => { const v = []; for (let t = Math.max(0, a); t < Math.min(N, b); t++) if (Number.isFinite(A[t]) && (!ok || ok(t))) v.push(A[t]); return v; };
  const top = (A, a, b, w) => { let m = NaN; for (let t = a; t + w <= b; t++){ const v = pick(A, t, t + w); if (v.length >= w * .7){ const q = mean(v); if (!(q <= m)) m = q; } } return m; };
  const hr = t => !hrOK || hrOK(t), gr = t => G[Math.min(n - 1, Math.floor(D[t] / C))];
  const hills = J.filter(q => q.b > q.a && Math.abs(z[q.b] - z[q.a]) >= HILL.rise).map(q => {
    const a = at[q.a], b = Math.max(a + 1, at[q.b]), m = z[q.b] - z[q.a], len = (q.b - q.a) * C, H = pick(g.HR, a + HILL.lag, b + HILL.lag, hr);   // heart rate answers about 40 s late
    return {at: a, sec: b - a, from: q.a * C, len, m: r1(m), grade: r1(m / len * 100), kmh: r1(len / (b - a) * 3.6), w: r0(mean(pick(g.P, a, b, moving))), w20: r0(top(g.P, a, b, 20)), hr: H.length ? r0(mean(H)) : '', hr0: r0(mean(pick(g.HR, a - 5, a + 6, hr))), hrTop: H.length ? r0(Math.max(...H)) : '', gct: r0(mean(pick(g.K, a, b, moving))), cad: r0(mean(pick(g.C, a, b, moving)))};
  });
  // the flat of this same session, to hold each hill against; and a first store of what each gradient costs
  const F = t => moving(t) && t >= 60 && Math.abs(gr(t)) < 0.015, fs = pick(g.S, 0, N, F);
  const flat = fs.length >= 60 ? {sec: fs.length, kmh: r1(mean(fs) * 3.6), w: r0(mean(pick(g.P, 0, N, F))), gct: r0(mean(pick(g.K, 0, N, F))), cad: r0(mean(pick(g.C, 0, N, F)))} : null;
  const edge = [-Infinity, -.08, -.04, -.015, .015, .04, .08, Infinity], bands = [];
  for (let k = 0; k < 7; k++){ const S = [], W = [], H = []; for (let t = 60; t < N; t++){ const q = gr(t); if (!(q >= edge[k] && q < edge[k + 1]) || !moving(t)) continue; if (Number.isFinite(g.S[t])) S.push(g.S[t]); if (Number.isFinite(g.P[t])) W.push(g.P[t]); const u = t + HILL.lag; if (u < N && Number.isFinite(g.HR[u]) && hr(u)) H.push(g.HR[u]); } bands.push([S.length, S.length ? r1(mean(S) * 3.6) : '', W.length ? r0(mean(W)) : '', H.length ? r0(mean(H)) : '']); }
  const k = Math.max(1, Math.ceil(n / 160)), base = Math.min(...z), prof = []; for (let i = 0; i < n; i += k) prof.push(r1(z[i] - base));
  return {km: Math.round(d / 10) / 100, up: r0(up), down: r0(down), steepUp: r0(su), steepDown: r0(sd), step: k * C, prof, hills, flat, bands, fixed};
}

/* Reads any second-by-second session. The sport says what its output is, when it counts as moving, what a steady
   minute looks like and whether heart rate can lock onto a step rate (see sports.js). Running is one such description. */
function readGrid(g, sport){
  const moving = sport.moving == null ? () => true : t => g.S[t] > sport.moving;
  // glitch filter for power: more than 1.5x what the speed supports
  let sp = 0, ss = 0; for (let t = 0; t < g.N; t++) if (moving(t) && Number.isFinite(g.P[t]) && Number.isFinite(g.S[t])){ sp += g.P[t]; ss += g.S[t]; }
  const k = ss ? sp / ss : NaN;
  const Pc = g.P.slice(); if (sport.steps && Number.isFinite(k)) for (let t = 0; t < g.N; t++) if (Pc[t] > 1.5 * k * g.S[t] + 30) Pc[t] = NaN;   // on foot only: a rider climbs slowly at high power
  const locks = sport.lock ? lockStretches(g) : [], inLock = t => locks.some(([a, b]) => t >= a && t < b), locked = t => sport.lock === 'near' && cadenceLocked(g.HR[t], g.C[t]);
  const hrOK = t => t >= 60 && Number.isFinite(g.HR[t]) && !locked(t) && !inLock(t);

  const hrs = [], pw = [], cad = [], spd = [];
  for (let t = 0; t < g.N; t++){ if (hrOK(t)) hrs.push(g.HR[t]); if (moving(t)){ pw.push(Pc[t]); cad.push(g.C[t]); spd.push(g.S[t]); } }
  const out = {hr: mean(hrs), power: mean(pw), speed: mean(spd), cadence: mean(cad), locks, inside: null, terrain: terrainOf(Object.assign({}, g, {P: Pc}), sport, hrOK)};

  // which output this session really has: a reading at least every other second
  const share = A => { let n = 0; for (let t = 0; t < g.N; t++) if (Number.isFinite(A[t])) n++; return n / Math.max(1, g.dur); };
  const has = {power: share(g.P) >= 0.5, speed: share(g.S) >= 0.5};
  out.output = sport.output.find(o => has[o]) || '';
  if (g.dur < 360) return out;
  const A = out.output === 'power' ? Pc : out.output === 'speed' ? g.S : null;

  const win = (A, w, minN) => { // best (max) sliding mean, NaN-tolerant
    let best = -Infinity, s = 0, n = 0;
    for (let t = 0; t < g.N; t++){
      if (Number.isFinite(A[t])){ s += A[t]; n++; }
      if (t >= w){ const o = A[t - w]; if (Number.isFinite(o)){ s -= o; n--; } }
      if (t >= w - 1 && n >= minN){ const m = s / n; if (m > best) best = m; }
    }
    return Number.isFinite(best) ? best : NaN;
  };
  const I = out.inside = {best60: NaN, best300: NaN, fast60: win(g.S, 60, 45), fast300: win(g.S, 300, 240), low60: NaN, slow60: NaN, mid: null, hold: NaN, drift: NaN, lock: NaN, thirds: null};
  if (A){
    I.best60 = win(A, 60, 45); I.best300 = win(A, 300, 240);
    const [meanMin, eachMin] = sport.steady, minute = i => {
      let ssum = 0, sn = 0, smin = Infinity, psum = 0, pn = 0;
      for (let t = i; t < i + 60; t++){
        const s = g.S[t]; if (Number.isFinite(s)){ ssum += s; sn++; if (s < smin) smin = s; }
        const p = A[t]; if (Number.isFinite(p)){ psum += p; pn++; }
      }
      return {sn, speed: ssum / sn, smin, pn, p: psum / pn};
    };
    // weakest minute: after the first minute, moving steadily, with no second near a stop
    let low = Infinity;
    for (let i = 60; i + 60 <= g.N; i++){
      const m = minute(i); if (!m.sn || m.speed < meanMin || m.smin < eachMin || 60 - m.pn > 6) continue;
      if (m.p < low){ low = m.p; I.slow60 = m.speed; }
    }
    if (Number.isFinite(low)) I.low60 = low;
    // the middle 80% of steady minutes: whole minutes after the first with no stop;
    // the 10th and 90th percentile of their output and speed, so one stop or one surge does not set the range
    const mins = [];
    for (let i = 60; i + 60 <= g.N; i += 60){ const m = minute(i); if (m.sn >= 45 && m.speed >= meanMin && m.smin >= eachMin && m.pn >= 54) mins.push({p: m.p, pace: 1000 / m.speed}); }
    const pct = (v, q) => { const s = v.slice().sort((x, y) => x - y), k = (s.length - 1) * q, lo = Math.floor(k), hi = Math.ceil(k); return s[lo] + (s[hi] - s[lo]) * (k - lo); };
    if (mins.length >= 8) I.mid = {p10: pct(mins.map(m => m.p), .1), p90: pct(mins.map(m => m.p), .9), pace10: pct(mins.map(m => m.pace), .1), pace90: pct(mins.map(m => m.pace), .9)};
  }
  // hold and drift: middle 80% of moving time, first half vs second half
  const mv = []; for (let t = 0; t < g.N; t++) if (moving(t)) mv.push(t);
  if (mv.length > 300){
    const a = Math.floor(mv.length * 0.1), b = Math.floor(mv.length * 0.9), mid = Math.floor((a + b) / 2);
    const half = (from, to) => { const p = [], h = []; for (let i = from; i < to; i++){ const t = mv[i]; if (hrOK(t) && (!A || Number.isFinite(A[t]))){ if (A) p.push(A[t]); h.push(g.HR[t]); } } return {p: mean(p), h: mean(h)}; };
    const X = half(a, mid), Y = half(mid, b);
    if (X.h > 0 && Y.h > 0){ if (A){ const e1 = X.p / X.h, e2 = Y.p / Y.h; I.hold = (e2 - e1) / e1 * 100; } I.drift = Y.h - X.h; }
    // thirds of moving time: output and heart rate in each
    const n = mv.length;
    I.thirds = [0, 1, 2].map(i => {
      const p = [], h = [];
      for (let j = Math.floor(n * i / 3); j < Math.floor(n * (i + 1) / 3); j++){ const t = mv[j]; if (A && Number.isFinite(A[t])) p.push(A[t]); if (hrOK(t)) h.push(g.HR[t]); }
      return {o: mean(p), h: h.length > 30 ? mean(h) : NaN};
    });
  }
  // share of moving seconds (with a heart-rate reading, after the first minute) whose heart rate was set aside as locked onto cadence
  if (sport.lock){ let n = 0, k = 0; mv.forEach(t => { if (t >= 60 && Number.isFinite(g.HR[t])){ n++; if (locked(t) || inLock(t)) k++; } }); if (n) I.lock = k / n * 100; }
  return out;
}
const lockText = L => L.map(([a, b]) => Math.floor(a / 60) + '-' + Math.ceil(b / 60)).join(' ');

/* a run, in the columns its own tables use */
function runFromGrid(g, meta){
  const R = readGrid(g, byKind('run')), I = R.inside, km = g.dist / 1000, pace = v => v > 0 ? r0(1000 / v) : '';
  const run = {
    date: meta.date, start: meta.start, t: meta.t, kind: 'run', type: meta.type, src: meta.src || 'csv',
    distance_km: km > 0 ? Math.round(km * 100) / 100 : '',
    pace_s_per_km: km > 0.2 ? r0(g.dur / km) : '',
    avg_hr_bpm: r0(R.hr), avg_power_w: r0(R.power), cadence_spm: r0(R.cadence),
    shoe: '', temp_c: '', minutes: r1(g.dur / 60)
  };
  if (R.terrain) run.terrain = R.terrain;
  if (R.output !== 'power' || !I) return {run, peak: null, R};   // the run peaks are peaks of power
  const M = I.mid;
  const peak = {
    date: meta.date, km: run.distance_km, avg_power_w: run.avg_power_w, avg_pace_s_per_km: run.pace_s_per_km,
    p60_w: r1(I.best60), p300_w: r1(I.best300), pace60_s_per_km: pace(I.fast60), pace300_s_per_km: pace(I.fast300),
    low60_w: r1(I.low60), lowpace60_s_per_km: pace(I.slow60), hold_pct: r1(I.hold), hr_drift_bpm: r1(I.drift),
    p10_w: M ? r1(M.p10) : '', p90_w: M ? r1(M.p90) : '', pace10_s_per_km: M ? r0(M.pace10) : '', pace90_s_per_km: M ? r0(M.pace90) : '',
    hr_excl: lockText(R.locks), lock_pct: r1(I.lock)
  };
  if (I.thirds) I.thirds.forEach((q, i) => { peak['pw' + (i + 1)] = r0(q.o); peak['hr' + (i + 1)] = r0(q.h); });
  return {run, peak, R};
}

/* everything else read second by second: the session's row, and what was inside it. Speed is kept in km/h. */
const r2 = x => Number.isFinite(x) ? Math.round(x * 100) / 100 : '';
function detailOf(R, meta, minutes){
  const I = R.inside; if (!I || !(I.thirds || I.mid)) return null;
  const f = R.output === 'speed' ? v => r2(v * 3.6) : r1, M = I.mid, d = {date: meta.date, type: meta.type, output: R.output, minutes, avg_out: R.output ? f(R[R.output]) : '', avg_hr: r0(R.hr),
    best60: f(I.best60), best300: f(I.best300), low60: f(I.low60), p10: M ? f(M.p10) : '', p90: M ? f(M.p90) : '',
    hold_pct: r1(I.hold), hr_drift_bpm: r1(I.drift), hr_excl: lockText(R.locks), lock_pct: r1(I.lock)};
  [0, 1, 2].forEach(i => { const q = I.thirds && I.thirds[i]; d['o' + (i + 1)] = q ? f(q.o) : ''; d['h' + (i + 1)] = q ? r1(q.h) : ''; });
  return d;
}
function otherFromGrid(g, meta){
  const hrs = []; for (let t = 0; t < g.N; t++) if (Number.isFinite(g.HR[t])) hrs.push(g.HR[t]);
  const rec = {date: meta.date, start: meta.start, t: meta.t, kind: kindOf(meta.type), type: meta.type, src: meta.src || 'csv', minutes: r1(g.dur / 60), avg_hr_bpm: r0(mean(hrs)), max_hr_bpm: hrs.length ? hrs.reduce((m, v) => v > m ? v : m, 0) : '',
    distance_km: g.dist > 0 ? Math.round(g.dist / 10) / 100 : ''};
  const R = readGrid(g, sportOf(meta.type)), d = detailOf(R, meta, rec.minutes); if (d) rec.detail = d; if (R.terrain) rec.terrain = R.terrain;
  return rec;
}

function swimFromCSV(rows, meta){
  const h = rows[0], idx = n => h.indexOf(n);
  const iT = idx('Since start (second)'), iHR = idx('Heart Rate (bpm)'), iD = idx('Distance (meter)'),
        iSt = idx('Stroke Style'), iSC = idx('Stroke Count'), iSW = idx('SWOLF'), iPL = idx('Pool Length');
  const lengths = [], hrs = []; let dist = 0, dur = 0, pool = NaN, prevT = 0;
  for (let r = 1; r < rows.length; r++){
    const row = rows[r], t = num(row[iT]);
    if (t > dur) dur = t;
    const hr = num(row[iHR]); if (hr > 40) hrs.push(hr);
    const d = num(row[iD]); if (d > dist) dist = d;
    if (!Number.isFinite(pool)) pool = num(row[iPL]);
    const sw = num(row[iSW]);
    if (sw > 0){ lengths.push({stroke: String(row[iSt] || '').toLowerCase(), strokes: num(row[iSC]), swolf: sw, time: t - prevT}); prevT = t; }
  }
  // The time between length markers includes any rest at the wall. SWOLF is swim time plus strokes,
  // so swolf - strokes is the time actually swimming; the usual turn adds a couple of seconds on top.
  // A length that took much longer than that had a rest in it, and the rest is left out.
  const extra = lengths.map(l => l.time - (l.swolf - l.strokes)).filter(x => Number.isFinite(x) && x >= 0 && x <= 8).sort((a, b) => a - b);
  const turn = extra.length ? extra[Math.floor(extra.length / 2)] : 2.5;
  lengths.forEach(l => { const active = l.swolf - l.strokes; if (Number.isFinite(active) && active > 0) l.time = Math.min(l.time, active + turn + 4); });
  if (!dist && lengths.length && pool > 0) dist = lengths.length * pool;
  const name = s => /breast/.test(s) ? 'breast' : /free/.test(s) ? 'free' : /back/.test(s) ? 'back' : /fly|butter/.test(s) ? 'fly' : 'mixed';
  const swim = {
    date: meta.date, start: meta.start, t: meta.t, kind: 'swim', type: meta.type, src: 'csv',
    distance_m: r0(dist), avg_swolf: r1(mean(lengths.map(l => l.swolf))), avg_hr_bpm: r1(mean(hrs)),
    lane: '', duration_min: r1(dur / 60),
    breast_len: lengths.filter(l => name(l.stroke) === 'breast').length,
    free_len: lengths.filter(l => name(l.stroke) === 'free').length,
    clear_pct: '', lane_seq: '', minutes: r1(dur / 60)
  };
  const by = {}; lengths.forEach(l => (by[name(l.stroke)] = by[name(l.stroke)] || []).push(l));
  const strokes = Object.entries(by).filter(([k]) => k === 'breast' || k === 'free').map(([k, L]) => ({
    date: meta.date, stroke: k, lengths: L.length, swolf: r1(mean(L.map(l => l.swolf))),
    time_s: r1(mean(L.map(l => l.time))), strokes: r1(mean(L.map(l => l.strokes))), in_master: 'yes'
  }));
  const sws = lengths.map(l => l.swolf), ts = lengths.map(l => l.time).filter(x => x > 0);
  const swimPeak = lengths.length ? {date: meta.date, dist_m: swim.distance_m, best_swolf: Math.min(...sws), worst_swolf: Math.max(...sws),
    fastest_lap_s: r1(Math.min(...ts)), slowest_lap_s: r1(Math.max(...ts)), lane: ''} : null;
  if (swimPeak) Object.assign(swimPeak, swimThirds(lengths));
  return {swim, strokes, swimPeak};
}

function fromWorkoutCSV(name, text){
  const m = NAME_RE.exec(name);
  if (!m) return null;
  const date = m[1] + '-' + m[2] + '-' + m[3], start = date + 'T' + m[4] + ':' + m[5] + ':' + m[6];
  // the file name is the local wall clock; the ISO8601 column carries its offset
  const off = (text.match(/\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?([+-])(\d\d):?(\d\d)/) || []);
  const t = off[1] ? Date.parse(start + 'Z') - (off[1] === '-' ? -1 : 1) * ((+off[2]) * 60 + (+off[3])) * 60e3 : Date.parse(start + 'Z');
  const typeRaw = m[7].replace(/-[^-]*$/, '') === m[7] ? m[7] : m[7];
  const type = prettyType(typeRaw.split('-')[0]);
  const kind = kindOf(typeRaw);
  const rows = parseCSV(text);
  if (rows.length < 3) return {records: [], note: 'empty'};
  const meta = {date, start, type, t};
  if (kind === 'run'){ const {run, peak} = runFromCSV(rows, meta); if (peak) run.peak = peak; return {records: [run]}; }
  if (kind === 'swim'){ const {swim, strokes, swimPeak} = swimFromCSV(rows, meta); swim.strokes = strokes; if (swimPeak) swim.swimPeak = swimPeak; return {records: [swim]}; }
  return {records: [otherFromGrid(perSecond(rows, sportOf(typeRaw)), Object.assign({}, meta, {kind}))]};
}

/* Minimal FIT decoder: reads record (20), session (18), lap (19) and length (101) messages.
   Enough for per-second runs and walks and per-length pool swims. */
function decodeFIT(buf){
  const dv = new DataView(buf instanceof ArrayBuffer ? buf : buf.buffer, buf.byteOffset || 0, buf.byteLength);
  const hlen = dv.getUint8(0);
  if (String.fromCharCode(dv.getUint8(8), dv.getUint8(9), dv.getUint8(10), dv.getUint8(11)) !== '.FIT') throw new Error('not a FIT file');
  const dataSize = dv.getUint32(4, true), end = Math.min(hlen + dataSize, dv.byteLength);
  const defs = {}, out = {record: [], session: [], lap: [], length: [], sport: []};
  const WANT = {20: 'record', 18: 'session', 19: 'lap', 101: 'length', 12: 'sport'};
  let p = hlen, lastTs = 0;
  const read = (type, off, size, le) => {
    const base = type & 0x1f;
    switch (base){
      case 0: case 2: case 10: case 13: return size === 1 ? dv.getUint8(off) : null;  // enum, uint8, uint8z, byte
      case 1: return dv.getInt8(off);
      case 3: return size === 2 ? dv.getInt16(off, le) : null;
      case 4: case 11: return size === 2 ? dv.getUint16(off, le) : null;
      case 5: return size === 4 ? dv.getInt32(off, le) : null;
      case 6: case 12: return size === 4 ? dv.getUint32(off, le) : null;
      case 8: return size === 4 ? dv.getFloat32(off, le) : null;
      case 9: return size === 8 ? dv.getFloat64(off, le) : null;
      default: return null;
    }
  };
  const INVALID = {0: 0xff, 1: 0x7f, 2: 0xff, 3: 0x7fff, 4: 0xffff, 5: 0x7fffffff, 6: 0xffffffff, 10: 0, 11: 0, 12: 0, 13: 0xff};
  while (p < end){
    const h = dv.getUint8(p++);
    if (h & 0x80){                                   // compressed timestamp header
      const local = (h >> 5) & 3, off = h & 0x1f, d = defs[local];
      if (!d){ break; }
      let ts = (lastTs & ~0x1f) + off; if (off < (lastTs & 0x1f)) ts += 0x20; lastTs = ts;
      p = readData(d, p, ts);
      continue;
    }
    const local = h & 0x0f;
    if (h & 0x40){                                   // definition
      p++;                                           // reserved
      const le = dv.getUint8(p++) === 0;
      const gnum = dv.getUint16(p, le); p += 2;
      const n = dv.getUint8(p++), fields = [];
      for (let i = 0; i < n; i++){ fields.push({num: dv.getUint8(p), size: dv.getUint8(p + 1), type: dv.getUint8(p + 2)}); p += 3; }
      let dev = 0;
      if (h & 0x20){ const dn = dv.getUint8(p++); for (let i = 0; i < dn; i++){ dev += dv.getUint8(p + 1); p += 3; } }
      defs[local] = {gnum, le, fields, dev};
    } else {
      const d = defs[local]; if (!d) break;
      p = readData(d, p, null);
    }
  }
  function readData(d, p, ts){
    const name = WANT[d.gnum], o = name ? {} : null;
    for (const f of d.fields){
      if (o){
        const v = read(f.type, p, f.size, d.le);
        if (v != null && v !== INVALID[f.type & 0x1f]) o[f.num] = v;
      }
      p += f.size;
    }
    p += d.dev;
    if (o){
      if (o[253] != null) lastTs = o[253]; else if (ts != null) o[253] = ts;
      out[name].push(o);
    } else {
      // still track timestamps for compressed headers
    }
    return p;
  }
  return out;
}
const FIT_EPOCH = Date.UTC(1989, 11, 31);

/* ---------- GPX, TCX and FIT (Strava, Garmin and most other apps) ---------- */
const R_EARTH = 6371000;
function hav(a, b){
  const toR = x => x * Math.PI / 180, dLat = toR(b.lat - a.lat), dLon = toR(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R_EARTH * Math.asin(Math.sqrt(h));
}
/* points [{ms, lat, lon, dist, hr, p, c, s}] in time order -> one session */
function fromPoints(points, kind, type, src, tz){
  points = points.filter(x => Number.isFinite(x.ms)).sort((a, b) => a.ms - b.ms);
  if (points.length < 10) return null;
  const t0 = points[0].ms;
  // distance and speed from positions when the file does not carry them
  let cum = 0;
  points.forEach((x, i) => {
    if (!Number.isFinite(x.dist)){
      if (i && Number.isFinite(x.lat) && Number.isFinite(points[i - 1].lat)) cum += hav(points[i - 1], x);
      x.dist = cum;
    }
  });
  points.forEach((x, i) => {
    if (Number.isFinite(x.s)) return;
    const a = points[Math.max(0, i - 3)], b = points[Math.min(points.length - 1, i + 3)], dt = (b.ms - a.ms) / 1000;
    x.s = dt > 0 ? Math.max(0, (b.dist - a.dist) / dt) : NaN;
  });
  const dist = Math.max(...points.map(x => x.dist).filter(Number.isFinite), 0);
  const g = gridFromSamples(points.map(x => ({t: (x.ms - t0) / 1000, hr: x.hr, p: x.p, c: x.c, s: x.s, e: x.e, k: x.k})), dist);
  const start = utcToWall(t0, tz), meta = {date: start.slice(0, 10), start, t: t0, type, src};
  if (kind === 'run'){ const {run, peak} = runFromGrid(g, meta); if (peak) run.peak = peak; return run; }
  return otherFromGrid(g, meta);
}
const tag = (blk, re) => { const m = blk.match(re); return m ? m[1] : null; };
function fromGPX(text, tz){
  const kindWord = (tag(text, /<type>([^<]+)<\/type>/) || '').toLowerCase();
  const pts = [];
  text.replace(/<trkpt\b([^>]*)>([\s\S]*?)<\/trkpt>/g, (_, attrs, body) => {
    pts.push({ms: Date.parse(tag(body, /<time>([^<]+)<\/time>/)), lat: +tag(attrs, /lat="([^"]+)"/), lon: +tag(attrs, /lon="([^"]+)"/),
      hr: num(tag(body, /<(?:\w+:)?hr>([\d.]+)</)), p: num(tag(body, /<(?:\w+:)?power>([\d.]+)</)),
      c: num(tag(body, /<(?:\w+:)?cad>([\d.]+)</)), e: num(tag(body, /<ele>([^<]+)</)), dist: NaN, s: NaN});
    return '';
  });
  const kind = kindOf(kindWord), type = prettyType(kindWord || 'Session');
  pts.forEach(x => { if (kind === 'run' && x.c > 0 && x.c < 120) x.c *= 2; });   // cadence per foot -> steps per minute
  return fromPoints(pts, kind, type, 'gpx', tz);
}
function fromTCX(text, tz){
  const sport = (tag(text, /<Activity Sport="([^"]+)"/) || '').toLowerCase();
  const pts = [];
  text.replace(/<Trackpoint>([\s\S]*?)<\/Trackpoint>/g, (_, b) => {
    pts.push({ms: Date.parse(tag(b, /<Time>([^<]+)<\/Time>/)), lat: num(tag(b, /<LatitudeDegrees>([^<]+)</)), lon: num(tag(b, /<LongitudeDegrees>([^<]+)</)),
      dist: num(tag(b, /<DistanceMeters>([^<]+)<\/DistanceMeters>/)), hr: num(tag(b, /<HeartRateBpm>\s*<Value>([^<]+)</)),
      e: num(tag(b, /<AltitudeMeters>([^<]+)</)),
      s: num(tag(b, /<(?:\w+:)?Speed>([^<]+)</)), p: num(tag(b, /<(?:\w+:)?Watts>([^<]+)</)),
      c: num(tag(b, /<(?:\w+:)?RunCadence>([^<]+)</) || tag(b, /<Cadence>([^<]+)</))});
    return '';
  });
  const kind = kindOf(sport);
  pts.forEach(x => { if (kind === 'run' && x.c > 0 && x.c < 120) x.c *= 2; });
  return fromPoints(pts, kind, sport === 'other' ? 'Session' : prettyType(sport), 'tcx', tz);
}
function fromFIT(buf, tz){
  const o = decodeFIT(buf), ses = o.session[0] || {};
    const type = {1: 'Running', 2: 'Cycling', 5: 'Swim', 11: 'Walking', 17: 'Hiking', 15: 'Rowing', 4: 'Strength', 10: 'Training'}[ses[5]] || 'Session', kind = kindOf(type);
  const T = x => FIT_EPOCH + x * 1000;
  if (kind === 'swim' && o.length.length){
    const t0 = T(ses[2] || o.length[0][2]), start = utcToWall(t0, tz), date = start.slice(0, 10);
    const L = o.length.filter(l => l[12] !== 0).map(l => ({stroke: {0: 'free', 1: 'back', 2: 'breast', 3: 'fly'}[l[7]] || 'mixed',
      time: (l[4] != null ? l[4] : l[3]) / 1000, strokes: l[5]}));
    const pool = (ses[44] || 2500) / 100;
    L.forEach(l => { l.swolf = Math.round(l.time + (l.strokes || 0)); });
    const swim = {date, start, t: t0, kind: 'swim', type, src: 'fit', distance_m: r0(L.length * pool), avg_swolf: r1(mean(L.map(l => l.swolf))),
      avg_hr_bpm: ses[16] || '', lane: '', duration_min: r1((ses[7] || 0) / 60000), breast_len: L.filter(l => l.stroke === 'breast').length,
      free_len: L.filter(l => l.stroke === 'free').length, clear_pct: '', lane_seq: '', minutes: r1((ses[7] || 0) / 60000)};
    const by = {}; L.forEach(l => (by[l.stroke] = by[l.stroke] || []).push(l));
    swim.strokes = Object.entries(by).filter(([k]) => k === 'breast' || k === 'free').map(([k, A]) => ({date, stroke: k, lengths: A.length,
      swolf: r1(mean(A.map(l => l.swolf))), time_s: r1(mean(A.map(l => l.time))), strokes: r1(mean(A.map(l => l.strokes))), in_master: 'yes'}));
    const sw = L.map(l => l.swolf), ts = L.map(l => l.time);
    if (L.length) swim.swimPeak = {date, dist_m: swim.distance_m, best_swolf: Math.min(...sw), worst_swolf: Math.max(...sw),
      fastest_lap_s: r1(Math.min(...ts)), slowest_lap_s: r1(Math.max(...ts)), lane: ''};
    if (swim.swimPeak) Object.assign(swim.swimPeak, swimThirds(L));
    return swim;
  }
  const pts = o.record.filter(r => r[253] != null).map(r => ({ms: T(r[253]),
    lat: r[0] != null ? r[0] * 180 / 2147483648 : NaN, lon: r[1] != null ? r[1] * 180 / 2147483648 : NaN,
    dist: r[5] != null ? r[5] / 100 : NaN, s: r[73] != null ? r[73] / 1000 : r[6] != null ? r[6] / 1000 : NaN,
    e: r[78] != null ? r[78] / 5 - 500 : r[2] != null ? r[2] / 5 - 500 : NaN, k: r[41] != null ? r[41] / 10 : NaN,
    hr: r[3], p: r[7], c: r[4] != null ? (kind === 'run' ? r[4] * 2 : r[4]) : NaN}));
  return fromPoints(pts, kind, type, 'fit', tz);
}

/* ---------- Health Export Kit: shared date handling ---------- */
function yearResolver(anchorYear, rangeStart, rangeEnd){
  const lo = rangeStart ? Date.parse(rangeStart) - 3 * 864e5 : -Infinity, hi = rangeEnd ? Date.parse(rangeEnd) + 3 * 864e5 : Infinity;
  return md => { // "MM-dd HH:mm:ss" -> "YYYY-MM-DDTHH:mm:ss"
    const s = String(md).trim();
    if (/^\d{4}-/.test(s)) return s.replace(' ', 'T');
    for (const y of [anchorYear, anchorYear + 1, anchorYear - 1]){
      const iso = y + '-' + s.replace(' ', 'T'), t = Date.parse(iso.slice(0, 10) + 'T12:00:00Z');
      if (t >= lo && t <= hi) return iso;
    }
    return anchorYear + '-' + s.replace(' ', 'T');
  };
}

function nightFromSession(s, endIso, src, fileTZ){
  const v = s.vitals || {}, hr = v.heartRate || {}, hv = v.hrvSDNN || {};
  if (!(hr.avg > 0)) return null;
  const own = validTZ(s.timeZone) || fileTZ;
  const wake = fileTZ && own && own !== fileTZ ? utcToWall(wallToUTC(endIso, fileTZ), own) : endIso;
  return {date: wake.slice(0, 10), source: src, asleepSec: s.asleepSec || 0,
    sleep_hr: hr.avg, sleep_floor: hr.min, hrv: hv.avg != null ? hv.avg : ''};
}

function fromHealthJSON(obj){
  const meta = obj.meta || {};
  const anchorTxt = (obj.sleep && obj.sleep.streams && obj.sleep.streams.anchor) || (meta.notes || '').match(/anchored at (\d{4})-/)?.[0] || '';
  const ay = +((anchorTxt.match(/(\d{4})-/) || [])[1]) || +(String(meta.rangeStart || '').slice(0, 4)) || new Date().getFullYear();
  const Y = yearResolver(ay, meta.rangeStart, meta.rangeEnd);
  const fileTZ = validTZ(meta.timeZone) || validTZ((anchorTxt.match(/\(([^)]+)\)/) || [])[1]) || validTZ(obj.activity && obj.activity.timeZone);
  const records = [], nights = [], days = [];
  ((obj.activity && obj.activity.daily) || []).forEach(d => { if (/^\d{4}-\d\d-\d\d$/.test(d.date || '') && d.steps > 0) days.push({date: d.date, steps: Math.round(d.steps)}); });
  ((obj.activity && obj.activity.workouts) || []).forEach(w => {
    const wall = Y(w.start), t = wallToUTC(wall, fileTZ), own = validTZ(w.timeZone) || fileTZ;
    const start = own && own !== fileTZ ? utcToWall(t, own) : wall;
    const date = start.slice(0, 10), kind = kindOf(w.type), type = prettyType(w.type);
    const base = {date, start, t, kind, type, src: 'json', source: w.source || '', minutes: r1((w.durationSec || 0) / 60), avg_hr_bpm: r0(w.averageHeartRateBpm), max_hr_bpm: r0(w.maxHeartRateBpm)};
    if (kind === 'run') records.push(Object.assign(base, {
      distance_km: w.distanceKm != null ? Math.round(w.distanceKm * 100) / 100 : '',
      pace_s_per_km: r0(w.averagePaceSecPerKm != null ? w.averagePaceSecPerKm : (w.distanceKm > 0.2 ? w.durationSec / w.distanceKm : NaN)),
      avg_power_w: r0(w.averagePowerW), cadence_spm: r0(w.averageCadenceSPM), shoe: '', temp_c: r1(w.weatherTemperatureC), humidity: r0(w.weatherHumidityPercent)}));
    else if (kind === 'swim') records.push(Object.assign(base, {
      distance_m: r0((w.distanceKm || 0) * 1000), avg_swolf: '', lane: '', duration_min: r1((w.durationSec || 0) / 60),
      breast_len: '', free_len: '', clear_pct: '', lane_seq: ''}));
    else records.push(Object.assign(base, {distance_km: w.distanceKm > 0 ? Math.round(w.distanceKm * 100) / 100 : ''}));
  });
  ((obj.sleep && obj.sleep.sessions) || []).forEach(s => {
    const n = nightFromSession(s, Y(s.end), s.source || '', fileTZ); if (n) nights.push(n);
  });
  return {records, nights, days};
}

function fromHealthMD(text){
  const anchor = +((text.match(/anchored at (\d{4})-/) || [])[1]) || new Date().getFullYear();
  const range = text.match(/- range: (\d{4}-\d\d-\d\d) \d\d:\d\d → (\d{4}-\d\d-\d\d)/);
  const Y = yearResolver(anchor, range && range[1] + 'T00:00:00Z', range && range[2] + 'T23:59:59Z');
  const fileTZ = validTZ((text.match(/\n- timezone: ([^\s]+)/) || [])[1]);
  const records = [], nights = [], days = [];
  // daily steps: the Daily Summary table under Activity (columns vary between exports, so read by header)
  const ds = text.match(/### Daily Summary[\s\S]*?```csv\n([\s\S]*?)```/);
  if (ds){ const L = ds[1].trim().split('\n').map(l => l.split(',')), h = L.shift() || [], iD = h.indexOf('date'), iS = h.indexOf('steps');
    if (iD >= 0 && iS >= 0) L.forEach(r => { const v = num(r[iS]); if (/^\d{4}-\d\d-\d\d$/.test(r[iD] || '') && v > 0) days.push({date: r[iD], steps: Math.round(v)}); }); }
  // sleep sessions
  const sess = text.split(/\n(?=## Session \d+ — )/).slice(1);
  sess.forEach(block => {
    const hd = block.match(/^## Session \d+ — (\d\d-\d\d \d\d:\d\d:\d\d) → (\d\d-\d\d \d\d:\d\d:\d\d)/); if (!hd) return;
    const src = (block.match(/\n- source: (.+)/) || [])[1] || '';
    const asleep = block.match(/- asleep (\d+)h (\d+)m/);
    const row = name => { const m = block.match(new RegExp('\\n\\| ' + name + ' \\| [^|]+\\| [^|]+\\| ([\\d.]+) \\| ([\\d.]+) \\|')); return m ? {min: +m[1], avg: +m[2]} : null; };
    const hr = row('heartRate'), hv = row('hrvSDNN');
    if (!hr) return;
    nights.push({date: Y(hd[2]).slice(0, 10), source: src.trim(), asleepSec: asleep ? (+asleep[1] * 60 + +asleep[2]) * 60 : 0,
      sleep_hr: hr.avg, sleep_floor: hr.min, hrv: hv ? hv.avg : ''});
  });
  // workouts
  text.split(/\n(?=#### Workout \d+ — )/).slice(1).forEach(block => {
    const hd = block.match(/^#### Workout \d+ — (.+?) \((?:(\d+):)?(\d+):(\d+)\)/); if (!hd) return;
    const g = re => (block.match(re) || [])[1];
    const start = g(/\n- start: (\d{4}-\d\d-\d\d \d\d:\d\d)/); if (!start) return;
    const secs = (+(hd[2] || 0)) * 3600 + (+hd[3]) * 60 + (+hd[4]);
    const kind = kindOf(hd[1]), type = prettyType(hd[1]);
    const wall = start.replace(' ', 'T') + ':00';
    const base = {date: wall.slice(0, 10), start: wall, t: wallToUTC(wall, fileTZ), kind, type, src: 'md', source: (g(/\n- source: (.+)/) || '').trim(),
      minutes: r1(secs / 60), avg_hr_bpm: r0(num(g(/heart rate: avg (\d+)/))), max_hr_bpm: r0(num(g(/heart rate: avg \d+ bpm · min \d+ · max (\d+)/)))};
    const km = num(g(/\n- distance: ([\d.]+) km/)), m = num(g(/\n- distance: ([\d.]+) m\b/));
    if (kind === 'run'){
      const pace = g(/avg pace: (\d+):(\d\d)/) ? (() => { const p = block.match(/avg pace: (\d+):(\d\d)/); return +p[1] * 60 + +p[2]; })() : (km > 0.2 ? secs / km : NaN);
      records.push(Object.assign(base, {distance_km: Number.isFinite(km) ? km : '', pace_s_per_km: r0(pace),
        avg_power_w: r0(num(g(/avg power: (\d+) W/))), cadence_spm: r0(num(g(/avg cadence: (\d+)/))), shoe: '',
        temp_c: r1(num(g(/\n- weather: (-?[\d.]+)°C/))), humidity: r0(num(g(/\n- weather: [^\n]*?(\d+)% humidity/)))}));
    } else if (kind === 'swim'){
      records.push(Object.assign(base, {distance_m: r0(Number.isFinite(m) ? m : km * 1000), avg_swolf: '', lane: '', duration_min: r1(secs / 60),
        breast_len: '', free_len: '', clear_pct: '', lane_seq: ''}));
    } else records.push(Object.assign(base, {distance_km: Number.isFinite(km) ? km : Number.isFinite(m) ? Math.round(m / 10) / 100 : ''}));
  });
  return {records, nights, days};
}

/* ---------- zip (stored or deflated entries) ---------- */
async function unzip(buf){
  const dv = new DataView(buf), out = [];
  let e = buf.byteLength - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('not a zip');
  const count = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
  for (let i = 0; i < count; i++){
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true),
          nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), lho = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(buf, p + 46, nlen));
    p += 46 + nlen + xlen + clen;
    if (/(^|\/)__MACOSX\/|\/$|(^|\/)\._/.test(name)) continue;
    const ln = dv.getUint16(lho + 26, true), lx = dv.getUint16(lho + 28, true), data = new Uint8Array(buf, lho + 30 + ln + lx, csize);
    let bytes;
    if (method === 0) bytes = data;
    else if (method === 8) bytes = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    else continue;
    out.push({name: name.split('/').pop(), bytes});
  }
  return out;
}

/* ---------- dispatch one file ---------- */
let TZ = 'UTC';
async function handle(name, getText, getBuf){
  if (/\.zip$/i.test(name)){
    const parts = await unzip(await getBuf()), res = [];
    for (const p of parts) res.push(...await handle(p.name, async () => new TextDecoder().decode(p.bytes), async () => p.bytes.slice().buffer));
    return res;
  }
  if (/\.gz$/i.test(name)){
    const bytes = new Uint8Array(await new Response(new Blob([await getBuf()]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    return handle(name.replace(/\.gz$/i, ''), async () => new TextDecoder().decode(bytes), async () => bytes.buffer);
  }
  if (/^compound-settings(?:[ -]?\(?\d+\)?)?\.json$/i.test(name)) return [{settings: JSON.parse(await getText())}];   // numbered copies too: browsers save a second copy as -2 or (1)
  if (/\.json$/i.test(name)){
    const obj = JSON.parse(await getText());
    if (!obj || !obj.meta || !(obj.activity || obj.sleep)) return [{skip: name, why: 'json'}];
    return [fromHealthJSON(obj)];
  }
  if (/\.md$/i.test(name)){
    const text = await getText();
    if (!/^# Health Data Export/.test(text)) return [{skip: name, why: 'md'}];
    return [fromHealthMD(text)];
  }
  if (/^compound-notes(?:[ -]?\(?\d+\)?)?\.csv$/i.test(name)){
    const rows = parseCSV(await getText()), head = rows.shift() || [];
    return [{notes: rows.filter(r => r.length > 1).map(r => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] || '').trim()])))}];
  }
  if (/\.fit$/i.test(name)){ const r = fromFIT(await getBuf(), TZ); return r ? [{records: [r]}] : [{skip: name, why: 'empty'}]; }
  if (/\.gpx$/i.test(name)){ const r = fromGPX(await getText(), TZ); return r ? [{records: [r]}] : [{skip: name, why: 'empty'}]; }
  if (/\.tcx$/i.test(name)){ const r = fromTCX(await getText(), TZ); return r ? [{records: [r]}] : [{skip: name, why: 'empty'}]; }
  if (/\.csv$/i.test(name)){
    if (!NAME_RE.test(name)) return [{skip: name, why: /^autosleep/i.test(name) ? 'autosleep' : 'csv'}];
    return [fromWorkoutCSV(name, await getText())];
  }
  return [{skip: name, why: 'other'}];
}

self.onmessage = async ev => {
  const files = ev.data.files || [];
  TZ = validTZ(ev.data.timeZone) || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const out = {records: [], nights: [], days: [], settings: [], notes: [], done: [], skipped: [], failed: []};
  for (let i = 0; i < files.length; i++){
    const f = files[i];
    self.postMessage({progress: i, total: files.length, name: f.name});
    try {
      const res = await handle(f.name, () => f.file.text(), () => f.file.arrayBuffer());
      res.forEach(r => {
        if (r.skip){ out.skipped.push({name: r.skip, why: r.why || 'other'}); return; }
        if (r.settings){ out.settings.push({data: r.settings, at: f.file.lastModified || 0}); return; }
        if (r.notes){ out.notes.push({data: r.notes, at: f.file.lastModified || 0}); return; }
        ['records', 'nights', 'days'].forEach(k => { if (r[k]) out[k].push(...r[k]); });
      });
      out.done.push(f.key);
    } catch (e){ out.failed.push(f.name + ': ' + (e && e.message || e)); }
  }
  self.postMessage({result: out});
};
