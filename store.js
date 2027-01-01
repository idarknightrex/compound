/* Compound store: imported rows kept in this browser (IndexedDB), and the merge
   that turns them into the tables the views read. */
(function(){
  'use strict';
  const DB = 'compound', VER = 2;
  let dbp = null;
  function db(){
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB, VER);
      r.onupgradeneeded = () => {
        const d = r.result;
        ['records', 'nights', 'files', 'days'].forEach(n => { if (!d.objectStoreNames.contains(n)) d.createObjectStore(n); });
      };
      // an older copy of the app, open in another tab or from the Home Screen, holds the storage: say so instead of waiting in silence
      r.onblocked = () => { window.COMPOUND_BLOCKED = true; window.dispatchEvent(new Event('compound-blocked')); };
      r.onsuccess = () => {
        window.COMPOUND_BLOCKED = false;
        window.dispatchEvent(new Event('compound-unblocked'));
        // give way when a newer version opens elsewhere, so this copy never blocks it
        r.result.onversionchange = () => { r.result.close(); dbp = null; };
        res(r.result);
      };
      r.onerror = () => { dbp = null; rej(r.error); };
    });
    return dbp;
  }
  const tx = async (stores, mode, fn) => {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction(stores, mode); let out;
      Promise.resolve(fn(t)).then(v => { out = v; });
      t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    });
  };
  const all = store => tx([store], 'readonly', t => new Promise(r => { const q = t.objectStore(store).getAll(); q.onsuccess = () => r(q.result); }));
  const keys = store => tx([store], 'readonly', t => new Promise(r => { const q = t.objectStore(store).getAllKeys(); q.onsuccess = () => r(q.result); }));

  const recKey = r => [r.src, r.source || '', r.kind, r.type || '', Number.isFinite(r.t) ? r.t : r.start].join('|');
  const nightKey = n => [n.date, n.source || '', n.asleepSec || 0].join('|');

  async function add(records, nights, fileKeys, days, reader){
    return tx(['records', 'nights', 'files', 'days'], 'readwrite', t => {
      const R = t.objectStore('records'), N = t.objectStore('nights'), F = t.objectStore('files'), Dy = t.objectStore('days');
      (days || []).forEach(d => Dy.put(d, d.date + '|' + d.steps));
      records.forEach(r => R.put(r, recKey(r)));
      nights.forEach(n => N.put(n, nightKey(n)));
      const now = Date.now();
      fileKeys.forEach(k => F.put({at: now, r: reader || 0}, k));   // r: which reader version read this file
    });
  }
  async function clear(){
    try { localStorage.removeItem('compound-notes-v1'); } catch (e) {}
    return tx(['records', 'nights', 'files', 'days'], 'readwrite', t => { ['records', 'nights', 'files', 'days'].forEach(n => t.objectStore(n).clear()); });
  }
  async function counts(){
    const [r, n, f] = await Promise.all([keys('records'), keys('nights'), keys('files')]);
    return {records: r.length, nights: n.length, files: f.length};
  }

  /* ---------- merge ---------- */
  const filled = v => v !== '' && v != null && !(typeof v === 'number' && Number.isNaN(v));
  const score = r => (r.src === 'csv' ? 100 : /^(fit|tcx|gpx)$/.test(r.src) ? 50 : 0) + Object.values(r).filter(filled).length - (r.type === 'Session' ? 20 : 0);
  const T = s => Date.parse(s + 'Z');
  const when = r => Number.isFinite(r.t) ? r.t : T(r.start);   // true moment; older imports lack t

  function dedupe(records){
    // the same session can arrive as a per-workout file, in a JSON export, in a Markdown export,
    // and from a second app (e.g. Garmin Connect). Same kind, starts within 10 minutes and overlapping in time: one session.
    // One that starts after the other has ended is a new activity, however soon and whatever its type.
    const groupKey = r => CompoundSports.own(r.kind) ? r.kind : 'other';   // a walk saved as a generic session elsewhere is still one session
    const mins = r => +r.duration_min > 0 ? +r.duration_min : +r.minutes > 0 ? +r.minutes : +r.distance_km > 0 && +r.pace_s_per_km > 0 ? r.distance_km * r.pace_s_per_km / 60 : 0;
    const sameOne = (a, b) => { const gap = when(b) - when(a); return gap <= 10 * 60e3 && (gap <= 60e3 || !mins(a) || gap < mins(a) * 60e3); };   // a starts first
    const sorted = records.slice().sort((a, b) => when(a) - when(b)), out = [];
    const open = {};
    sorted.forEach(r => {
      const g = groupKey(r), cur = open[g];
      if (cur && sameOne(cur[0], r)) cur.push(r);
      else { if (cur) out.push(cur); open[g] = [r]; }
    });
    Object.values(open).forEach(c => out.push(c));
    return out.map(group => {
      group.sort((a, b) => score(b) - score(a));
      const best = Object.assign({}, group[0]);
      group.slice(1).forEach(o => Object.keys(o).forEach(k => { if (!filled(best[k]) && filled(o[k])) best[k] = o[k]; }));
      return best;
    }).sort((a, b) => when(a) - when(b));
  }

  function pickNights(nights){
    // one night per wake date: the watch's longest session if it has one, otherwise the longest of any app.
    const by = {};
    nights.forEach(n => (by[n.date] = by[n.date] || []).push(n));
    return Object.keys(by).sort().map(d => {
      const L = by[d].filter(n => n.asleepSec >= 3 * 3600);
      const pool = L.length ? L : by[d];
      const watch = pool.filter(n => !/autosleep/i.test(n.source));
      const from = watch.length ? watch : pool;
      return from.sort((a, b) => b.asleepSec - a.asleepSec)[0];
    });
  }

  /* Your own notes per session (compound-notes.csv): matched on date and kind, and on start time
     (HH:MM) when the note gives one. */
  function noteFinder(notes){
    const exact = {}, byDay = {};
    (notes || []).forEach(n => {
      const kind = String(n.kind || '').toLowerCase(), date = n.date;
      if (!date || !kind) return;
      if (n.start) exact[date + '|' + kind + '|' + n.start.slice(0, 5)] = n; else byDay[date + '|' + kind] = n;
    });
    return r => exact[r.date + '|' + r.kind + '|' + String(r.start || '').slice(11, 16)] || byDay[r.date + '|' + r.kind] || {};
  }
  const pick = (note, v) => note !== '' && note != null ? note : v;

  /* one name per activity, whichever app it came from */
  const sameName = t => ({Walk: 'Walking', Hike: 'Hiking', Ride: 'Cycling', Biking: 'Cycling', Bike: 'Cycling', Row: 'Rowing'})[t] || t;

  function tables(records, nights, notes, dayRows){
    const A = noteFinder(notes);
    const recs = dedupe(records);
    const runs = [], peaks = [], swims = [], strokes = [], swimPeaks = [], other = [], details = [], terrain = [];
    recs.forEach(r => {
      const a = A(r), start = String(r.start || '').slice(11, 16);
      if (r.terrain) terrain.push(Object.assign({}, r.terrain, {date: r.date, start, kind: r.kind, type: CompoundSports.own(r.kind) ? '' : a.type || sameName(r.type), footing: a.footing || ''}));
      if (r.kind === 'run'){
        runs.push({date: r.date, distance_km: r.distance_km, pace_s_per_km: r.pace_s_per_km, avg_hr_bpm: pick(a.avg_hr_bpm, r.avg_hr_bpm),
          avg_power_w: r.avg_power_w, cadence_spm: r.cadence_spm, shoe: pick(a.shoe, r.shoe || ''), temp_c: pick(a.temp_c, r.temp_c), humidity: r.humidity != null ? r.humidity : '', aqhi: a.aqhi || '', uv: a.uv != null ? a.uv : '', effort: a.effort || '',
          start: String(r.start || '').slice(11, 16), max_hr_bpm: r.max_hr_bpm != null ? r.max_hr_bpm : '', lock_pct: r.peak && r.peak.lock_pct !== undefined ? r.peak.lock_pct : ''});
        if (r.peak) peaks.push(Object.assign({}, r.peak, {start}));
      } else if (r.kind === 'swim'){
        swims.push({date: r.date, distance_m: r.distance_m, avg_swolf: r.avg_swolf, avg_hr_bpm: r.avg_hr_bpm, lane: pick(a.lane, r.lane || ''),
          duration_min: r.duration_min, breast_len: r.breast_len, free_len: r.free_len, clear_pct: pick(a.clear_pct, r.clear_pct), lane_seq: pick(a.lane_seq, r.lane_seq), effort: a.effort || '',
          start: String(r.start || '').slice(11, 16), max_hr_bpm: r.max_hr_bpm != null ? r.max_hr_bpm : ''});
        (r.strokes || []).forEach(s => strokes.push(Object.assign({}, s, {start})));
        if (r.swimPeak) swimPeaks.push(Object.assign({}, r.swimPeak, {start, lane: a.lane || ''}));
      } else {
        other.push({date: r.date, start: String(r.start || '').slice(11, 16), kind: r.kind === 'walk' ? 'walk' : 'mob', minutes: r.minutes,
          type: a.type || sameName(r.type), named: a.type ? 'note' : '', avg_hr_bpm: r.avg_hr_bpm, max_hr_bpm: r.max_hr_bpm != null ? r.max_hr_bpm : '', distance_km: r.distance_km, effort: a.effort || '', note: a.note || ''});
        if (r.detail) details.push(Object.assign({}, r.detail, {start, type: other[other.length - 1].type}));
      }
    });
    const N = pickNights(nights);
    return {
      runs, peaks, swims, strokes, swimPeaks, other, details, terrain,
      nights: N.map(n => ({date: n.date, sleep_hr: n.sleep_hr, hrv: n.hrv, source: n.source || ''})),
      days: (() => { const m = {}; (dayRows || []).forEach(d => { if (!(m[d.date] >= d.steps)) m[d.date] = d.steps; }); return Object.keys(m).sort().map(d => ({date: d, steps: m[d]})); })(),
      sleep: N.map(n => ({date: n.date, sleep_hr_avg: n.sleep_hr, sleep_hr_floor: n.sleep_floor, hrv_ms: n.hrv}))
    };
  }

  function readNotes(){ try { return JSON.parse(localStorage.getItem('compound-notes-v1') || '[]'); } catch (e) { return []; } }
  async function load(){
    const [records, nights, days] = await Promise.all([all('records'), all('nights'), all('days')]);
    if (!records.length && !nights.length) return null;
    return tables(records, nights, readNotes(), days);
  }

  /* ---------- notes ---------- */
  const NOTES = 'compound-notes-v1';
  function writeNotes(list){ try { localStorage.setItem(NOTES, JSON.stringify(list)); localStorage.setItem('compound-notes-at', String(Date.now())); return true; } catch (e) { return false; } }
  function upsertNotes(updates){
    return writeNotes(CompoundSync.upsertNotes(readNotes(), updates, Date.now()));   // each changed field gets its own time
  }
  const COLS = ['date', 'start', 'kind', 'type', 'shoe', 'lane', 'clear_pct', 'lane_seq', 'effort', 'temp_c', 'aqhi', 'uv', 'footing', 'avg_hr_bpm', 'note', 'edited'];
  function notesCSV(){
    const q = v => { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    return [COLS.join(',')].concat(readNotes().map(n => COLS.map(c => q(n[c])).join(','))).join('\n') + '\n';
  }
  /* runs and swims, one per session, newest first, each with its note */
  async function sessions(){
    const find = noteFinder(readNotes());
    return dedupe(await all('records'))
      .map(r => Object.assign({}, r, {type: CompoundSports.own(r.kind) ? r.type : sameName(r.type), note: find(r)})).reverse();
  }

  window.CompoundStore = {add, clear, counts, load, sessions, notes: {read: readNotes, upsert: upsertNotes, csv: notesCSV}, keys: () => keys('files'),
    /* key -> reader version, per file. Entries saved before 0.9.33 are a bare time: read by version 7 only if that build existed by then */
    readers: () => tx(['files'], 'readonly', t => new Promise(r => { const m = new Map(), q = t.objectStore('files').openCursor(); q.onsuccess = () => { const c = q.result; if (!c) return r(m); const v = c.value; m.set(c.key, v && typeof v === 'object' ? v.r : v >= Date.UTC(2026, 11, 25, 15, 53) ? 7 : 0); c.continue(); }; })), _tables: tables};
})();
