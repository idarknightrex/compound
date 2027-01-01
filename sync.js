/* Compound sync: merging two copies of settings or notes, item by item.
   Each shoe, block, main activity and single setting, and each field of each note, carries the time it was
   last edited. When two copies differ, the later edit of that item wins. An empty value only replaces a
   filled one when it was cleared on purpose, that is, when the clearing itself has a time.
   No storage and no page access here: plain functions, so they can be tested on their own. */
(function(root){
  'use strict';
  const J = JSON.stringify, SINGLE = ['name', 'hrMax', 'hrRest', 'timeZone', 'classEdges', 'start', 'swimHrDrop', 'coldBelow', 'copyOnSave'];
  /* the six kinds of block, and the names they had before 0.9.46 */
  const OLD = {building: 'build', maintaining: 'maintain', injured: 'injury'}, KINDS = ['build', 'maintain', 'recovery', 'injury', 'returning', 'unstructured'];
  const blockType = t => { const k = OLD[t] || t; return KINDS.includes(k) ? k : 'build'; };
  const blockId = b => b.id || 'b:' + (b.from || '') + ':' + String(b.name || '').trim().toLowerCase();

  /* ---------- settings ---------- */
  /* a moment as local clock time, "YYYY-MM-DDTHH:MM", the same form a run's own start has */
  function localStamp(ms, tz){
    let f; const o = {year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'};
    try { f = new Intl.DateTimeFormat('en-CA', Object.assign({timeZone: tz || undefined}, o)); } catch (e) { f = new Intl.DateTimeFormat('en-CA', o); }
    const p = {}; f.formatToParts(new Date(ms)).forEach(x => { p[x.type] = x.value; });
    return p.year + '-' + p.month + '-' + p.day + 'T' + p.hour + ':' + p.minute;
  }
  /* when a shoe's "km so far" was true. Figures entered before 0.9.38 carry no date: use the time that shoe was last edited */
  function shoeAsOf(s, n){
    const i = ((s || {}).shoeInfo || {})[n] || {}; if (!i.before) return undefined; if (i.asOf) return i.asOf;
    const t = +((s.edits || {})['shoe:' + n]) || Date.parse(s.savedAt || '') || 0;
    return t ? localStamp(t, s.timeZone) : undefined;
  }
  function items(s){
    s = s || {}; const m = new Map();
    SINGLE.forEach(k => { if (s[k] != null && s[k] !== '') m.set(k, s[k]); });
    (Array.isArray(s.main) ? s.main : []).forEach(t => m.set('main:' + t, true));
    (Array.isArray(s.mainOff) ? s.mainOff : []).forEach(t => m.set('off:' + t, true));
    (Array.isArray(s.blocks) ? s.blocks : []).forEach(b => {
      const v = {id: blockId(b), name: b.name || '', type: blockType(b.type), from: b.from}; ['to', 'why', 'goal', 'arch'].forEach(k => { if (b[k]) v[k] = b[k]; }); m.set('block:' + v.id, v);
    });
    const info = s.shoeInfo || {}, cols = s.shoes || {};
    Object.keys(info).concat(Object.keys(cols)).forEach(n => {
      if (m.has('shoe:' + n)) return; const i = info[n] || {}, v = {color: cols[n] || ''};
      ['rot', 'cold', 'retired', 'before', 'retireKm'].forEach(k => { if (i[k]) v[k] = i[k]; }); const as = shoeAsOf(s, n); if (as) v.asOf = as; m.set('shoe:' + n, v);
    });
    return m;
  }
  const saved = s => Date.parse((s || {}).savedAt || '') || 0;
  const base = (s, at) => s.edits ? 0 : (saved(s) || at || 0);   // copies from before per-item times count as edited when saved
  function build(m, edits, savedAt, extra){
    const out = Object.assign({}, extra), blocks = []; out.shoes = {}; out.shoeInfo = {}; out.main = [];
    // fixed order, so every device lists (and rotates) the shoes the same way
    Array.from(m).sort((x, y) => x[0] < y[0] ? -1 : 1).forEach(([k, v]) => {
      if (k.startsWith('main:')) out.main.push(k.slice(5));
      else if (k.startsWith('off:')) (out.mainOff = out.mainOff || []).push(k.slice(4));
      else if (k.startsWith('block:')) blocks.push(v);
      else if (k.startsWith('shoe:')) { const i = Object.assign({}, v), n = k.slice(5); delete i.color; if (v.color) out.shoes[n] = v.color; if (Object.keys(i).length) out.shoeInfo[n] = i; }
      else out[k] = v;
    });
    out.blocks = blocks.sort((a, b) => String(a.from) < String(b.from) ? -1 : 1);
    out.edits = edits; out.savedAt = new Date(savedAt || Date.now()).toISOString(); return out;
  }
  const KNOWN = new Set(SINGLE.concat(['main', 'mainOff', 'blocks', 'shoes', 'shoeInfo', 'edits', 'savedAt']));
  const extras = s => Object.fromEntries(Object.entries(s || {}).filter(([k]) => !KNOWN.has(k)));
  const sameItems = (a, b) => { const x = items(a), y = items(b); return x.size === y.size && Array.from(x).every(([k, v]) => J(v) === J(y.get(k))); };

  function mergeSettings(local, file, fileAt){
    if (!file) return local;
    const L = local || {}, F = file, li = items(L), fi = items(F), lb = base(L, 0), fb = base(F, fileAt), edits = {}, val = new Map();
    const stamp = (s, i, b, k) => s.edits && s.edits[k] != null ? +s.edits[k] : i.has(k) ? b : -1;
    const newerFile = (saved(F) || fileAt || 0) > saved(L), order = newerFile ? [fi, li] : [li, fi];
    const keys = new Set([...order[0].keys(), ...order[1].keys(), ...Object.keys(L.edits || {}), ...Object.keys(F.edits || {})]);
    keys.forEach(k => {
      const a = li.get(k), b = fi.get(k), ta = stamp(L, li, lb, k), tb = stamp(F, fi, fb, k);
      let v, t;
      if (J(a) === J(b)) { v = a; t = Math.max(ta, tb); }
      else if (tb > ta) { v = b; t = tb; }
      else if (tb < ta) { v = a; t = ta; }
      else if (tb > 0) { v = b; t = Math.max(fileAt || 0, tb + 1); }   // same time, different value: the file was edited by hand
      else { v = a !== undefined ? a : b; t = 0; }
      if (v !== undefined) val.set(k, v);
      if (t > 0) edits[k] = t;
    });
    return build(val, edits, Math.max(saved(L), saved(F) || fileAt || 0), Object.assign(extras(F), extras(L)));
  }
  /* on Save: only what changed in the panel since it opened gets a new time */
  function stampSettings(prev, before, after, now){
    const p = prev || {}, pi = items(p), b = items(before), a = items(after), edits = Object.assign({}, p.edits);
    if (!p.edits && saved(p)) pi.forEach((v, k) => { edits[k] = saved(p); });
    new Set([...a.keys(), ...b.keys()]).forEach(k => { if (J(a.get(k)) !== J(b.get(k))) edits[k] = now; });
    return build(a, edits, now, extras(p));
  }

  /* ---------- notes ---------- */
  const FIELDS = ['type', 'shoe', 'lane', 'clear_pct', 'lane_seq', 'effort', 'temp_c', 'aqhi', 'uv', 'footing', 'avg_hr_bpm', 'note'];
  const str = v => v == null ? '' : String(v).trim();
  const times = n => { const o = {}; str(n && n.edited).split(/\s+/).forEach(p => { const i = p.lastIndexOf(':'), t = +p.slice(i + 1); if (i > 0 && t > 0) o[p.slice(0, i)] = t; }); return o; };
  const pack = o => FIELDS.filter(k => o[k] > 0).map(k => k + ':' + o[k]).join(' ');
  const hm = n => str(n.start).slice(0, 5), kd = n => str(n.kind).toLowerCase();
  /* the note for the same session: same start first, else one side has no start time */
  function findNote(list, n){
    const day = x => x.date === n.date && kd(x) === kd(n);
    const i = list.findIndex(x => day(x) && hm(x) === hm(n)); if (i >= 0) return i;
    return list.findIndex(x => day(x) && (!hm(x) || !hm(n)));
  }
  const sortNotes = l => l.sort((a, b) => (a.date + hm(a)) < (b.date + hm(b)) ? -1 : 1);
  function mergeNotes(local, file, localAt, fileAt){
    const out = (local || []).map(n => Object.assign({}, n));
    (file || []).forEach(f => {
      if (!f || !f.date || !f.kind) return;
      const i = findNote(out, f); if (i < 0) { out.push(Object.assign({}, f)); return; }
      const l = out[i], tl = times(l), tf = times(f), m = Object.assign({}, f, l), t = {}; if (!hm(l) && hm(f)) m.start = f.start;
      FIELDS.forEach(k => {
        const a = str(l[k]), b = str(f[k]), ta = tl[k] || 0, tb = tf[k] || 0;
        let useFile = false, at = Math.max(ta, tb);
        if (a !== b) {
          if (tb !== ta) useFile = tb > ta;
          else if (tb > 0) { useFile = true; at = Math.max(fileAt || 0, tb + 1); }   // edited by hand in the file
          else useFile = !a || (!!b && (fileAt || 0) >= (localAt || 0));             // no times: filled beats blank, else the newer list
        }
        m[k] = useFile ? b : a; if (at) t[k] = at;
      });
      m.edited = pack(t); out[i] = m;
    });
    return sortNotes(out);
  }
  function upsertNotes(list, updates, now){
    const out = list.map(n => Object.assign({}, n));
    updates.forEach(u => {
      const i = findNote(out, u), old = i >= 0 ? out[i] : {}, t = times(old), m = Object.assign({}, old, u);
      FIELDS.forEach(k => { if (k in u && str(u[k]) !== str(old[k])) t[k] = now; });
      m.edited = pack(t); if (i >= 0) out[i] = m; else out.push(m);
    });
    return sortNotes(out);
  }
  const line = n => [n.date, kd(n), hm(n)].concat(FIELDS.map(k => str(n[k]))).join('\u0001');
  const sameNotes = (a, b) => { const x = (a || []).map(line).sort(), y = (b || []).map(line).sort(); return J(x) === J(y); };

  const api = {localStamp, shoeAsOf, mergeSettings, stampSettings, sameItems, mergeNotes, upsertNotes, sameNotes, blockId, blockType, KINDS, isBlank: n => FIELDS.every(k => !str(n[k]))};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CompoundSync = api;
})(this);
