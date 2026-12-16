/* Compound import worker: turns export files into rows. Runs off the main thread.
   Input:  {files: [{name, size, file}]}   Output: {records, nights, settings, report}
   Formats understood:
     - per-workout CSV (second-by-second; e.g. "2026-09-10-051128-Outdoor_Running-<device>.csv")
     - Health Export Kit JSON and Markdown exports (workouts and sleep sessions)
     - zip files holding any of the above
     - compound-notes.csv (your own notes per session: shoe, lane, corrected HR or temperature)
     - compound-settings.json (a saved copy of your settings)
   Everything here is computed in memory; nothing leaves the browser. */
'use strict';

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

/* activity type -> kind used by the views */
function kindOf(type){
  const t = String(type || '').toLowerCase();
  if (/run/.test(t)) return 'run';
  if (/swim/.test(t)) return 'swim';
  if (/walk|hik/.test(t)) return 'walk';
  return 'mob';
}
function prettyType(type){
  const t = String(type || '').replace(/_/g, ' ').replace(/^(Outdoor|Indoor|Pool|Open Water) /, '').trim();
  if (/^workout$/i.test(t) || /^other$/i.test(t)) return 'Session';
  if (/strength/i.test(t)) return 'Strength';
  return t || 'Session';
}

/* ---------- per-workout CSV ---------- */
const NAME_RE = /^(\d{4})-(\d\d)-(\d\d)-(\d\d)(\d\d)(\d\d)-(.+?)(?:-[^-]+)?\.csv$/i;

function perSecond(rows){
  const h = rows[0], idx = n => h.indexOf(n);
  const iT = idx('Since start (second)'), iHR = idx('Heart Rate (bpm)'), iP = idx('Power (watt)'),
        iC = idx('Cadence (count/min)'), iS = idx('Speed (m/s)'), iD = idx('Distance (meter)');
  let maxT = 0; for (let r = 1; r < rows.length; r++){ const t = num(rows[r][iT]); if (t > maxT) maxT = t; }
  const N = Math.floor(maxT) + 1;
  const mk = () => new Float64Array(N).fill(NaN);
  const HR = mk(), P = mk(), C = mk(), S = mk();
  let dist = 0;
  for (let r = 1; r < rows.length; r++){
    const row = rows[r], t = Math.round(num(row[iT]));
    if (!(t >= 0 && t < N)) continue;
    if (iHR >= 0){ const v = num(row[iHR]); if (v > 30) HR[t] = v; }
    if (iP >= 0){ const v = num(row[iP]); if (v >= 0) P[t] = v; }
    if (iC >= 0){ const v = num(row[iC]); if (v > 0) C[t] = v * 2; }      // per foot -> steps per minute
    if (iS >= 0){ const v = num(row[iS]); if (v >= 0) S[t] = v; }
    if (iD >= 0){ const v = num(row[iD]); if (v > dist) dist = v; }
  }
  // carry speed and cadence across short gaps (they are reported every few seconds)
  for (const A of [S, C]){ let last = NaN, age = 0; for (let t = 0; t < N; t++){ if (Number.isFinite(A[t])){ last = A[t]; age = 0; } else if (age++ < 5) A[t] = last; } }
  return {N, HR, P, C, S, dist, dur: maxT};
}

function cadenceLocked(hr, spm){ return Number.isFinite(hr) && Number.isFinite(spm) && Math.abs(hr - spm) <= 4; }

function runFromCSV(rows, meta){
  const g = perSecond(rows);
  const moving = t => g.S[t] > 0.8;
  // glitch filter for power: more than 1.5x what the speed supports
  let sp = 0, ss = 0; for (let t = 0; t < g.N; t++) if (moving(t) && Number.isFinite(g.P[t]) && Number.isFinite(g.S[t])){ sp += g.P[t]; ss += g.S[t]; }
  const k = ss ? sp / ss : NaN;
  const Pc = g.P.slice(); if (Number.isFinite(k)) for (let t = 0; t < g.N; t++) if (Pc[t] > 1.5 * k * g.S[t] + 30) Pc[t] = NaN;
  const hrOK = t => t >= 60 && Number.isFinite(g.HR[t]) && !cadenceLocked(g.HR[t], g.C[t]);

  const hrs = [], pw = [], cad = [];
  for (let t = 0; t < g.N; t++){ if (hrOK(t)) hrs.push(g.HR[t]); if (moving(t)){ pw.push(Pc[t]); cad.push(g.C[t]); } }
  const km = g.dist / 1000;
  const run = {
    date: meta.date, start: meta.start, t: meta.t, kind: 'run', type: meta.type, src: 'csv',
    distance_km: km > 0 ? Math.round(km * 100) / 100 : '',
    pace_s_per_km: km > 0.2 ? r0(g.dur / km) : '',
    avg_hr_bpm: r0(mean(hrs)), avg_power_w: r0(mean(pw)), cadence_spm: r0(mean(cad)),
    shoe: '', temp_c: '', minutes: r1(g.dur / 60)
  };

  // peaks need power at least every few seconds
  let haveP = 0; for (let t = 0; t < g.N; t++) if (Number.isFinite(g.P[t])) haveP++;
  if (haveP / Math.max(1, g.dur) < 0.5 || g.dur < 360) return {run, peak: null};

  const win = (A, w, minN) => { // best (max) sliding mean, NaN-tolerant
    let best = -Infinity, s = 0, n = 0;
    for (let t = 0; t < g.N; t++){
      if (Number.isFinite(A[t])){ s += A[t]; n++; }
      if (t >= w){ const o = A[t - w]; if (Number.isFinite(o)){ s -= o; n--; } }
      if (t >= w - 1 && n >= minN){ const m = s / n; if (m > best) best = m; }
    }
    return Number.isFinite(best) ? best : NaN;
  };
  const p60 = win(Pc, 60, 45), p300 = win(Pc, 300, 240);
  const s60 = win(g.S, 60, 45), s300 = win(g.S, 300, 240);

  // weakest running minute: after the first minute, mean speed >= 1.8 m/s, no second under 1.0 m/s
  let low = Infinity, lowPace = NaN;
  for (let i = 60; i + 60 <= g.N; i++){
    let ssum = 0, sn = 0, smin = Infinity, psum = 0, pn = 0;
    for (let t = i; t < i + 60; t++){
      const s = g.S[t]; if (Number.isFinite(s)){ ssum += s; sn++; if (s < smin) smin = s; }
      const p = Pc[t]; if (Number.isFinite(p)){ psum += p; pn++; }
    }
    if (!sn || ssum / sn < 1.8 || smin < 1.0 || 60 - pn > 6) continue;
    const m = psum / pn;
    if (m < low){ low = m; lowPace = 1000 / (ssum / sn); }
  }

  // hold and drift: middle 80% of moving time, first half vs second half
  const mv = []; for (let t = 0; t < g.N; t++) if (moving(t)) mv.push(t);
  let hold = '', drift = '';
  if (mv.length > 300){
    const a = Math.floor(mv.length * 0.1), b = Math.floor(mv.length * 0.9), mid = Math.floor((a + b) / 2);
    const half = (from, to) => { const p = [], h = []; for (let i = from; i < to; i++){ const t = mv[i]; if (hrOK(t) && Number.isFinite(Pc[t])){ p.push(Pc[t]); h.push(g.HR[t]); } } return {p: mean(p), h: mean(h)}; };
    const A = half(a, mid), B = half(mid, b);
    if (A.h > 0 && B.h > 0){ const e1 = A.p / A.h, e2 = B.p / B.h; hold = r1((e2 - e1) / e1 * 100); drift = r1(B.h - A.h); }
  }
  const peak = {
    date: meta.date, km: run.distance_km, avg_power_w: run.avg_power_w, avg_pace_s_per_km: run.pace_s_per_km,
    p60_w: r1(p60), p300_w: r1(p300),
    pace60_s_per_km: s60 > 0 ? r0(1000 / s60) : '', pace300_s_per_km: s300 > 0 ? r0(1000 / s300) : '',
    low60_w: Number.isFinite(low) ? r1(low) : '', lowpace60_s_per_km: Number.isFinite(lowPace) ? r0(lowPace) : '',
    hold_pct: hold, hr_drift_bpm: drift
  };
  return {run, peak};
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
  // other sessions: minutes and average heart rate
  const g = perSecond(rows), hrs = []; for (let t = 0; t < g.N; t++) if (Number.isFinite(g.HR[t])) hrs.push(g.HR[t]);
  return {records: [{date, start, t, kind, type, src: 'csv', minutes: r1(g.dur / 60), avg_hr_bpm: r0(mean(hrs))}]};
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
  const records = [], nights = [];
  ((obj.activity && obj.activity.workouts) || []).forEach(w => {
    const wall = Y(w.start), t = wallToUTC(wall, fileTZ), own = validTZ(w.timeZone) || fileTZ;
    const start = own && own !== fileTZ ? utcToWall(t, own) : wall;
    const date = start.slice(0, 10), kind = kindOf(w.type), type = prettyType(w.type);
    const base = {date, start, t, kind, type, src: 'json', source: w.source || '', minutes: r1((w.durationSec || 0) / 60), avg_hr_bpm: r0(w.averageHeartRateBpm)};
    if (kind === 'run') records.push(Object.assign(base, {
      distance_km: w.distanceKm != null ? Math.round(w.distanceKm * 100) / 100 : '',
      pace_s_per_km: r0(w.averagePaceSecPerKm != null ? w.averagePaceSecPerKm : (w.distanceKm > 0.2 ? w.durationSec / w.distanceKm : NaN)),
      avg_power_w: r0(w.averagePowerW), cadence_spm: r0(w.averageCadenceSPM), shoe: '', temp_c: r1(w.weatherTemperatureC)}));
    else if (kind === 'swim') records.push(Object.assign(base, {
      distance_m: r0((w.distanceKm || 0) * 1000), avg_swolf: '', lane: '', duration_min: r1((w.durationSec || 0) / 60),
      breast_len: '', free_len: '', clear_pct: '', lane_seq: ''}));
    else records.push(base);
  });
  ((obj.sleep && obj.sleep.sessions) || []).forEach(s => {
    const n = nightFromSession(s, Y(s.end), s.source || '', fileTZ); if (n) nights.push(n);
  });
  return {records, nights};
}

function fromHealthMD(text){
  const anchor = +((text.match(/anchored at (\d{4})-/) || [])[1]) || new Date().getFullYear();
  const range = text.match(/- range: (\d{4}-\d\d-\d\d) \d\d:\d\d → (\d{4}-\d\d-\d\d)/);
  const Y = yearResolver(anchor, range && range[1] + 'T00:00:00Z', range && range[2] + 'T23:59:59Z');
  const fileTZ = validTZ((text.match(/\n- timezone: ([^\s]+)/) || [])[1]);
  const records = [], nights = [];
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
      minutes: r1(secs / 60), avg_hr_bpm: r0(num(g(/heart rate: avg (\d+)/)))};
    const km = num(g(/\n- distance: ([\d.]+) km/)), m = num(g(/\n- distance: ([\d.]+) m\b/));
    if (kind === 'run'){
      const pace = g(/avg pace: (\d+):(\d\d)/) ? (() => { const p = block.match(/avg pace: (\d+):(\d\d)/); return +p[1] * 60 + +p[2]; })() : (km > 0.2 ? secs / km : NaN);
      records.push(Object.assign(base, {distance_km: Number.isFinite(km) ? km : '', pace_s_per_km: r0(pace),
        avg_power_w: r0(num(g(/avg power: (\d+) W/))), cadence_spm: r0(num(g(/avg cadence: (\d+)/))), shoe: '',
        temp_c: r1(num(g(/\n- weather: (-?[\d.]+)°C/)))}));
    } else if (kind === 'swim'){
      records.push(Object.assign(base, {distance_m: r0(Number.isFinite(m) ? m : km * 1000), avg_swolf: '', lane: '', duration_min: r1(secs / 60),
        breast_len: '', free_len: '', clear_pct: '', lane_seq: ''}));
    } else records.push(base);
  });
  return {records, nights};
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
async function handle(name, getText, getBuf){
  if (/\.zip$/i.test(name)){
    const parts = await unzip(await getBuf()), res = [];
    for (const p of parts) res.push(...await handle(p.name, async () => new TextDecoder().decode(p.bytes), async () => p.bytes.buffer));
    return res;
  }
  if (/^compound-settings\.json$/i.test(name)) return [{settings: JSON.parse(await getText())}];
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
  if (/^compound-notes\.csv$/i.test(name)){
    const rows = parseCSV(await getText()), head = rows.shift() || [];
    return [{notes: rows.filter(r => r.length > 1).map(r => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] || '').trim()])))}];
  }
  if (/\.csv$/i.test(name)){
    if (!NAME_RE.test(name)) return [{skip: name, why: /^autosleep/i.test(name) ? 'autosleep' : 'csv'}];
    return [fromWorkoutCSV(name, await getText())];
  }
  return [{skip: name, why: 'other'}];
}

self.onmessage = async ev => {
  const files = ev.data.files || [];
  const out = {records: [], nights: [], settings: null, notes: null, done: [], skipped: [], failed: []};
  for (let i = 0; i < files.length; i++){
    const f = files[i];
    self.postMessage({progress: i, total: files.length, name: f.name});
    try {
      const res = await handle(f.name, () => f.file.text(), () => f.file.arrayBuffer());
      res.forEach(r => {
        if (r.skip){ out.skipped.push({name: r.skip, why: r.why || 'other'}); return; }
        if (r.settings){ out.settings = r.settings; return; }
        if (r.notes){ out.notes = r.notes; return; }
        ['records', 'nights'].forEach(k => { if (r[k]) out[k].push(...r[k]); });
      });
      out.done.push(f.key);
    } catch (e){ out.failed.push(f.name + ': ' + (e && e.message || e)); }
  }
  self.postMessage({result: out});
};
