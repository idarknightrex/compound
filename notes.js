/* Compound notes: the things no export records. Shoe for each run, lane for each swim.
   Asked after an import for the new sessions only, and editable any time from the Notes button. */
(function(){
  'use strict';
  const el = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => { if (k === 'class') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (v != null && v !== false) n.setAttribute(k, v === true ? '' : v); });
    kids.flat().forEach(k => n.append(k)); return n;
  };
  const md = d => new Date(d + 'T12:00:00Z').toLocaleDateString(undefined, {month: 'short', day: 'numeric', timeZone: 'UTC'});
  const hhmm = r => String(r.start || '').slice(11, 16);
  const LANES = [['clear', 'Clear'], ['shared', 'Shared (2)'], ['busy', 'Busy (3+)'], ['', 'Not sure']];
  /* what was underfoot, for any activity whose hills are read. No export records it, and the temperature cannot tell bare pavement from ice */
  const FOOTING = [['dry', 'Dry'], ['wet', 'Wet'], ['snow', 'Snow'], ['ice', 'Ice, or snow over ice']];
  const groundPicker = r => !(CompoundSports.own(r.kind) ? CompoundSports.byKind(r.kind) : CompoundSports.of(r.note.type || r.type)).hills ? null : el('select', {'aria-label': 'Footing for ' + md(r.date)},
    el('option', {value: ''}, 'Footing not recorded'), ...FOOTING.map(([v, t]) => el('option', {value: v, selected: (r.note.footing || '') === v}, t)));
  /* effort, rated the way the Apple Watch asks: 1-3 easy, 4-6 moderate, 7-8 hard, 9-10 all out */
  const BAND = n => n <= 3 ? 'easy' : n <= 6 ? 'moderate' : n <= 8 ? 'hard' : 'all out';
  const effortPicker = (r) => el('select', {'aria-label': 'Effort for ' + md(r.date)},
    el('option', {value: ''}, 'Effort not rated'),
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => el('option', {value: String(n), selected: String(r.note.effort || '') === String(n)}, n + ' · ' + BAND(n))));

  function lengthsOf(r){
    const n = (+r.breast_len || 0) + (+r.free_len || 0);
    return n > 0 ? n : Math.round((+r.distance_m || 0) / 25) || 40;
  }
  const CODE = {clear: 'C', shared: 'S', busy: 'B'}, LANE_OF = {C: 'clear', S: 'shared', B: 'busy'};
  /* "C30,S10" -> the lane at the start, and each change: after which length, to which lane */
  function parseSeq(seq){
    const parts = (String(seq || '').match(/[CSB]\d+/g) || []).map(p => [LANE_OF[p[0]], +p.slice(1)]).filter(p => p[1] > 0);
    let at = 0; const changes = [];
    parts.forEach((p, i) => { if (i) changes.push({after: at, to: p[0]}); at += p[1]; });
    return {start: parts.length ? parts[0][0] : '', changes};
  }
  function laneFields(start, changes, total){
    if (!start) return {lane: '', clear_pct: '', lane_seq: ''};
    const runs = [[start, 0]]; let at = 0;
    changes.forEach(c => { runs[runs.length - 1][1] += c.after - at; at = c.after; if (c.to !== runs[runs.length - 1][0]) runs.push([c.to, 0]); });
    runs[runs.length - 1][1] += total - at;
    const sum = l => runs.filter(r => r[0] === l).reduce((x, r) => x + r[1], 0), pct = Math.round(sum('clear') / total * 100);
    // a swim counts as clear when three quarters or more of its lengths were clear, otherwise the busier lane
    return {lane: pct >= 75 ? 'clear' : sum('busy') ? 'busy' : 'shared', clear_pct: pct, lane_seq: runs.map(r => CODE[r[0]] + r[1]).join(',')};
  }

  async function open(opts){
    opts = opts || {};
    const all = await CompoundStore.sessions();
    let list = all;
    if (opts.onlyNew){
      // new sessions from this import that have no note yet, from the last two weeks of data
      const keys = new Set(opts.onlyNew), newest = all.length ? all[0].date : '';
      const cutoff = newest ? new Date(Date.parse(newest + 'T00:00:00Z') - 13 * 864e5).toISOString().slice(0, 10) : '';
      list = all.filter(r => keys.has(r.start + '|' + r.kind) && r.date >= cutoff &&
        (r.terrain && r.terrain.hills.length && !r.note.footing ? true : r.kind === 'run' ? !r.note.shoe || ((r.temp_c === '' || r.temp_c == null) && r.note.temp_c == null) : r.kind === 'swim' ? !r.note.lane : (r.type === 'Session' && !r.note.type)));
    } else if (opts.date) list = all.filter(r => r.date === opts.date && (!opts.kind || r.kind === opts.kind) && (!opts.start || hhmm(r) === opts.start));
    else list = all.filter(r => r.kind === 'run' || r.kind === 'swim' || (r.type === 'Session' && !r.note.type)).slice(0, 20);
    if ((opts.onlyNew || opts.date) && !list.length) return false;

    const settings = CompoundSettings.read() || {};
    // shoes you have set colours for, plus any you have noted before
    const shoes = Array.from(new Set(Object.keys(settings.shoes || {}).concat(CompoundStore.notes.read().map(n => n.shoe).filter(Boolean))));
    const lastShoe = (all.find(r => r.kind === 'run' && r.note.shoe) || {}).note?.shoe || shoes[0] || '';
    const dlg = el('dialog', {class: 'settings notes', 'aria-labelledby': 'notes-title'});
    const rows = el('div', {class: 'nt-rows'});
    const added = new Set();

    list.forEach(r => {
      const head = el('div', {class: 'nt-head'},
        el('strong', {}, md(r.date) + ' · ' + (r.kind === 'run' ? 'Run' : r.kind === 'swim' ? 'Swim' : (r.note.type || (r.type === 'Session' ? 'Workout (unnamed)' : r.type)))),
        el('span', {}, r.kind === 'swim' ? (r.distance_m ? r.distance_m + ' m' : '') : r.kind === 'run' ? (r.distance_km ? r.distance_km + ' km' : '') : (r.minutes ? Math.round(r.minutes) + ' min' : '') + (r.avg_hr_bpm ? ', HR ' + r.avg_hr_bpm + (r.max_hr_bpm ? ' (max ' + r.max_hr_bpm + ')' : '') : '')),
        el('span', {class: 'nt-t'}, hhmm(r)));
      let get, check = () => ''; const gp = groundPicker(r), ground = out => { if (gp && gp.value !== (r.note.footing || '')) out.footing = gp.value; };
      if (r.kind === 'run'){
        const sel = el('select', {'aria-label': 'Shoe for ' + md(r.date)});
        const fill = () => {
          const cur = sel.value || r.note.shoe || (opts.onlyNew ? lastShoe : '');
          sel.replaceChildren(el('option', {value: ''}, 'Not recorded'),
            ...Array.from(new Set(shoes.concat([...added]).concat(r.note.shoe ? [r.note.shoe] : []))).map(s => el('option', {value: s, selected: s === cur}, s)),
            el('option', {value: '__add'}, 'Add a shoe…'));
        };
        fill();
        const add = el('input', {type: 'text', placeholder: 'Shoe name', hidden: true, 'aria-label': 'New shoe name'});
        sel.addEventListener('change', () => { if (sel.value === '__add'){ add.hidden = false; add.focus(); } else add.hidden = true; });
        add.addEventListener('change', () => { const v = add.value.trim(); if (!v) return; added.add(v); shoes.includes(v) || shoes.push(v); add.hidden = true; document.querySelectorAll('dialog.notes select[aria-label^="Shoe"]').forEach(s => s.dispatchEvent(new Event('refill'))); sel.value = v; });
        sel.addEventListener('refill', () => { const v = sel.value; fill(); if (v && v !== '__add') sel.value = v; });
        const eff = effortPicker(r);
        // only when the files hold no temperature, or you have entered one already
        const had = r.temp_c === '' || r.temp_c == null, was = r.note.temp_c == null ? '' : String(r.note.temp_c);
        const temp = had || was !== '' ? el('input', {type: 'number', step: '0.1', min: -50, max: 50, value: was, placeholder: '–', 'aria-label': 'Temperature for ' + md(r.date) + ', degrees Celsius', class: 'set-num'}) : null;
        // the air: no export carries these, so they are yours to add when they matter (smoke, strong sun)
        const air = (k, lab, step) => el('input', {type: 'number', step, min: 0, max: 15, value: r.note[k] == null ? '' : String(r.note[k]), placeholder: '–', 'aria-label': lab + ' for ' + md(r.date), class: 'set-num'});
        const aqhi = air('aqhi', 'AQHI', '1'), uv = air('uv', 'UV index', '0.1'), odd = i => i.validity.badInput || +i.value < 0 || +i.value > 15;
        check = () => odd(aqhi) ? 'AQHI runs from 1 to 10+.' : odd(uv) ? 'that UV index does not look right.' : temp && (temp.validity.badInput || Math.abs(+temp.value) > 60) ? 'that temperature does not look right.' : '';
        get = () => {
          const v = sel.value === '__add' ? add.value.trim() : sel.value, out = {};
          if (v !== (r.note.shoe || '')) out.shoe = v;
          if (eff.value !== String(r.note.effort || '')) out.effort = eff.value;
          if (temp && temp.value !== was) out.temp_c = temp.value; ground(out);
          [['aqhi', aqhi], ['uv', uv]].forEach(([k, i]) => { if (i.value !== (r.note[k] == null ? '' : String(r.note[k]))) out[k] = i.value; });
          return Object.keys(out).length ? out : null;
        };
        rows.append(el('div', {class: 'nt-row'}, head, el('div', {class: 'nt-in'}, sel, add, eff, ...(gp ? [gp] : []), ...(temp ? [el('label', {class: 'nt-t'}, had ? 'No temperature in files. Add: ' : 'Temperature ', temp, ' °C')] : []), el('label', {class: 'nt-t'}, 'AQHI ', aqhi), el('label', {class: 'nt-t'}, 'UV ', uv))));
      } else if (r.kind !== 'swim'){
        // any other session: what it was (the export may only say "Workout") and its effort
        const known = Array.from(new Set(['Hockey', 'Skating', 'Yoga', 'Rolling', 'Strength', 'Cycling', 'Hiking', 'Walking'].concat(all.map(x => x.note.type || (x.kind !== 'run' && x.kind !== 'swim' && x.type !== 'Session' ? x.type : '')).filter(Boolean)))).sort();
        const listId = 'nt-types-' + Math.random().toString(36).slice(2, 8);
        const name = el('input', {type: 'text', list: listId, value: r.note.type || (r.type === 'Session' ? '' : r.type), placeholder: r.type === 'Session' ? 'What was it? e.g. Hockey' : r.type, 'aria-label': 'Activity for ' + md(r.date)});
        const dl = el('datalist', {id: listId}, ...known.map(k => el('option', {value: k})));
        const eff = effortPicker(r);
        get = () => {
          const v = name.value.trim(), out = {}, was = r.note.type || (r.type === 'Session' ? '' : r.type);
          if (v !== was) out.type = v; ground(out);
          if (eff.value !== String(r.note.effort || '')) out.effort = eff.value;
          return Object.keys(out).length ? out : null;
        };
        rows.append(el('div', {class: 'nt-row'}, head, el('div', {class: 'nt-in'}, name, dl, eff, ...(gp ? [gp] : []))));
      } else {
        const total = lengthsOf(r), name = 'lane-' + r.start, was = parseSeq(r.note.lane_seq), first = was.start || r.note.lane || '';
        const radios = LANES.map(([v, t]) => el('label', {class: 'nt-pill'}, el('input', {type: 'radio', name, value: v, checked: first === v}), t));
        const picked = () => (radios.map(l => l.querySelector('input')).find(i => i.checked) || {}).value || '';
        const list = el('div', {class: 'nt-changes'});
        const addChange = c => {
          const after = el('input', {type: 'number', inputmode: 'numeric', value: c.after || '', 'aria-label': 'Lane changed after length'});
          const to = el('select', {'aria-label': 'Lane changed to'}, ...LANES.slice(0, 3).map(([v, t]) => el('option', {value: v, selected: c.to === v}, t)));
          const line = el('div', {class: 'nt-change'}, el('span', {class: 'nt-t'}, 'after length'), after, el('span', {class: 'nt-t'}, 'of ' + total + ', '), to,
            el('button', {type: 'button', class: 'set-x', 'aria-label': 'Remove this change', onclick: () => line.remove()}, '×'));
          line._get = () => ({after: after.value.trim() === '' ? NaN : +after.value, to: to.value}); list.append(line); return after;
        };
        was.changes.forEach(addChange);
        const more = el('button', {type: 'button', class: 'nt-more', onclick: () => {
          const all = Array.from(list.children).map(x => x._get()), prev = all.length ? all[all.length - 1].to : picked();
          addChange({after: '', to: prev === 'clear' || !prev ? 'shared' : 'clear'}).focus();
        }}, 'Lane changed partway');
        const eff = effortPicker(r), read = () => laneFields(picked(), Array.from(list.children).map(x => x._get()), total), before = JSON.stringify(read());
        check = () => {
          const ch = Array.from(list.children).map(x => x._get()); if (!ch.length) return '';
          if (!picked()) return 'pick the lane you started in.';
          let at = 0, prev = picked();
          for (const c of ch){ if (!Number.isInteger(c.after) || c.after <= at || c.after >= total) return 'the lane change has to be after a length between ' + (at + 1) + ' and ' + (total - 1) + '.'; if (c.to === prev) return 'the change after length ' + c.after + ' goes to the same lane it was already in.'; at = c.after; prev = c.to; }
          return '';
        };
        get = () => {
          const f = read(), out = {};
          if (JSON.stringify(f) !== before) Object.assign(out, f);
          if (eff.value !== String(r.note.effort || '')) out.effort = eff.value;
          return Object.keys(out).length ? out : null;
        };
        rows.append(el('div', {class: 'nt-row'}, head, el('div', {class: 'nt-in'}, el('div', {class: 'nt-pills', role: 'radiogroup', 'aria-label': 'Lane at the start'}, ...radios),
          list, ...(total > 1 ? [more] : []), eff)));
      }
      rows.lastChild._check = () => { const m = check(); return m && md(r.date) + (hhmm(r) ? ' ' + hhmm(r) : '') + ': ' + m; };
      rows.lastChild._save = () => { const f = get(); return f ? Object.assign({date: r.date, start: hhmm(r), kind: r.kind}, f) : null; };
    });

    const msg = el('p', {class: 'set-msg', role: 'status'});
    ['input', 'change', 'click'].forEach(t => rows.addEventListener(t, () => { msg.textContent = ''; }));
    // nothing is ever refused silently: the first problem is named, and its session is brought into view
    const store = () => {
      const all = Array.from(rows.children), bad = all.find(x => x._check());
      if (bad){ msg.textContent = 'Not saved yet. ' + bad._check(); bad.scrollIntoView({block: 'nearest'}); return false; }
      const updates = all.map(x => x._save()).filter(Boolean);
      if (updates.length) CompoundStore.notes.upsert(updates);
      return true;
    };
    const save = () => { if (store()){ dlg.close(); location.reload(); } };
    const download = () => {
      if (!store()) return;
      const a = el('a', {href: URL.createObjectURL(new Blob([CompoundStore.notes.csv()], {type: 'text/csv'})), download: 'compound-notes.csv'});
      document.body.append(a); a.click(); a.remove();
      msg.textContent = 'Saved compound-notes.csv to your downloads. Put it in your exports folder to keep your notes with your data.';
    };
    dlg.append(el('form', {method: 'dialog', novalidate: true, onsubmit: e => { e.preventDefault(); save(); }},
      el('h2', {id: 'notes-title'}, opts.onlyNew ? 'A few notes on the new sessions' : 'Notes'),
      el('p', {class: 'note'}, opts.onlyNew
        ? 'Your files do not record these. Pick what applies, or skip; you can change them later from Notes.'
        : opts.date ? 'What your files do not record for this session.' : 'The 20 most recent runs, swims and unnamed workouts. Shoe for runs; lane at the start for swims, and any change partway; a name for a workout your watch saved only as "Workout".'),
      el('p', {class: 'note'}, 'Effort works like the Apple Watch rating: 1–3 easy, 4–6 moderate, 7–8 hard, 9–10 all out. Most sessions land in 4–6. When you rate a session, its load uses your rating (minutes × effort); without one, it falls back on heart rate, which undercounts hard swim sets.'),
      list.length ? rows : el('p', {class: 'note'}, 'No sessions imported yet.'),
      msg,
      el('div', {class: 'set-actions'},
        el('button', {type: 'button', class: 'quiet', onclick: download}, 'Save a copy to file'),
        el('span', {class: 'grow'}),
        el('button', {type: 'button', onclick: () => { dlg.close(); if (opts.onlyNew) location.reload(); }}, opts.onlyNew ? 'Skip' : 'Cancel'),
        el('button', {type: 'submit', class: 'primary'}, 'Save'))));
    dlg.addEventListener('close', () => dlg.remove());
    document.body.append(dlg); dlg.showModal();
    return true;
  }

  window.CompoundNotes = {open, _laneFields: laneFields};
})();
