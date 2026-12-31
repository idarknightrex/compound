/* Compound settings: the personal constants, kept in this browser.
   Nothing here is sent anywhere. A copy can be saved as compound-settings.json
   next to your exports, so the settings travel with your data. */
(function(){
  'use strict';
  const KEY = 'compound-settings-v1';
  const TYPES = {build: 'Build', maintain: 'Maintain', recovery: 'Recovery', injury: 'Injury or illness', returning: 'Returning', unstructured: 'Unstructured'};
  const DEFAULT_EDGES = [4.9, 5.7, 7.6, 10];

  function read(){
    try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && typeof v === 'object' ? v : null; }
    catch (e) { return null; }
  }
  function write(s){
    try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch (e) { return false; }
  }

  /* Distance classes: edges in km -> a function from km to a label. */
  function classOf(edges){
    const e = (Array.isArray(edges) && edges.length ? edges : DEFAULT_EDGES)
      .map(Number).filter(x => x > 0).sort((a, b) => a - b);
    const f = x => String(Math.round(x * 10) / 10);
    return km => {
      if (km < e[0]) return 'under ' + f(e[0]) + ' km';
      for (let i = 1; i < e.length; i++) if (km < e[i]) return f(e[i - 1]) + ' to ' + f(e[i]) + ' km';
      return f(e[e.length - 1]) + ' km+';
    };
  }

  /* ---------- the panel ---------- */
  const el = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (k === 'class') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (v != null) n.setAttribute(k, v);
    });
    kids.flat().forEach(k => n.append(k));
    return n;
  };
  const field = (label, input, hint) => el('label', {class: 'set-f'}, el('span', {class: 'set-l'}, label), input, hint ? el('span', {class: 'set-h'}, hint) : '');

  function open(current, shoesInData, typesInData, extra){
    const s = JSON.parse(JSON.stringify(current || {}));
    s.blocks = Array.isArray(s.blocks) ? s.blocks : [];
    s.shoes = s.shoes || {};
    const dlg = el('dialog', {class: 'settings', 'aria-labelledby': 'set-title'});

    const who = el('input', {type: 'text', value: s.name || '', placeholder: 'Optional', autocomplete: 'given-name', maxlength: 40});
    const hrMax = el('input', {type: 'number', min: 120, max: 230, step: 1, value: s.hrMax || '', placeholder: '185', inputmode: 'numeric'});
    const hrRest = el('input', {type: 'number', min: 30, max: 100, step: 1, value: s.hrRest || '', placeholder: '60', inputmode: 'numeric'});
    const tz = el('input', {type: 'text', value: s.timeZone || '', placeholder: Intl.DateTimeFormat().resolvedOptions().timeZone, spellcheck: 'false'});
    const edges = el('input', {type: 'text', value: (s.classEdges || DEFAULT_EDGES).join(', '), spellcheck: 'false'});

    const blockRows = el('div', {class: 'set-rows'});
    const addBlock = b => {
      const name = el('input', {type: 'text', value: b.name || '', placeholder: 'Name', 'aria-label': 'Block name'});
      const type = el('select', {'aria-label': 'Block type'}, Object.keys(TYPES).map(t => { const o = el('option', {value: t}, TYPES[t]); if (t === CompoundSync.blockType(b.type)) o.selected = true; return o; }));
      const from = el('input', {type: 'date', value: b.from || '', 'aria-label': 'Starts'});
      const to = el('input', {type: 'date', value: b.to || '', 'aria-label': 'Ends (optional)'});
      const why = el('input', {type: 'text', value: b.why || '', placeholder: 'What it is for (optional)', maxlength: 140, 'aria-label': 'What this block is for'});
      const goal = el('input', {type: 'date', value: b.goal || '', 'aria-label': 'Goal date (optional)'}), goalBox = el('label', {class: 'set-chk'}, 'goal ', goal);
      const kind = () => { goalBox.hidden = type.value !== 'build'; }; type.addEventListener('change', kind); kind();
      const row = el('div', {class: 'set-row block'}, name, type, el('label', {class: 'set-chk'}, 'from ', from), el('label', {class: 'set-chk'}, 'to ', to), why, goalBox,
        el('button', {type: 'button', class: 'set-x', 'aria-label': 'Remove block', onclick: () => row.remove()}, '×'));
      const id = b.from ? CompoundSync.blockId(b) : 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      row._get = () => ({id, name: name.value.trim(), type: type.value, from: from.value, to: to.value || undefined, why: why.value.trim() || undefined, goal: type.value === 'build' && goal.value || undefined, arch: b.arch});
      blockRows.append(row); return row;
    };
    s.blocks.forEach(addBlock);

    /* shoes: colour, whether it is in the everyday rotation, whether it is the cold-weather shoe,
       km it had on a given date (runs after that are added), the km you plan to retire it at, and whether it is retired */
    s.shoeInfo = s.shoeInfo || {};
    const shoeRows = el('div', {class: 'set-rows'});
    const names = Array.from(new Set(Object.keys(s.shoes).concat(shoesInData || []))).filter(Boolean);
    const auto = (window.CFG && CFG.shoeColors) || {};
    const chk = (on, label) => { const b = el('input', {type: 'checkbox'}); b.checked = !!on; return [b, el('label', {class: 'set-chk'}, b, ' ' + label)]; };
    const addShoe = n => {
      const i = s.shoeInfo[n] || {};
      const c = el('input', {type: 'color', value: s.shoes[n] || auto[n] || '#9ca3af', 'aria-label': 'Colour for ' + n});
      const [rot, rotL] = chk(i.rot, 'Rotation'), [cold, coldL] = chk(i.cold, 'Cold'), [ret, retL] = chk(i.retired, 'Retired');
      const before = el('input', {type: 'number', min: 0, step: 1, value: i.before || '', placeholder: '0', inputmode: 'numeric', 'aria-label': 'km so far on ' + n, class: 'set-num'});
      let asOf = CompoundSync.shoeAsOf(s, n) || '';
      const now = () => CompoundSync.localStamp(Date.now(), s.timeZone), on = el('input', {type: 'date', value: asOf.slice(0, 10), 'aria-label': 'Date the km so far on ' + n + ' was true'});
      before.addEventListener('input', () => { asOf = +before.value ? now() : ''; on.value = asOf.slice(0, 10); });
      on.addEventListener('change', () => { asOf = !on.value ? '' : on.value === now().slice(0, 10) ? now() : on.value + 'T23:59'; });
      const at = el('input', {type: 'number', min: 0, step: 10, value: i.retireKm || '', placeholder: '700', inputmode: 'numeric', 'aria-label': 'Retire ' + n + ' at km', class: 'set-num'});
      const row = el('div', {class: 'set-row shoe'}, el('span', {class: 'set-shoe'}, n), c, rotL, coldL,
        el('label', {class: 'set-chk'}, 'km so far ', before), el('label', {class: 'set-chk'}, 'as of ', on), el('label', {class: 'set-chk'}, 'retire at ', at), retL);
      row._get = () => [n, c.value, {rot: rot.checked || undefined, cold: cold.checked || undefined, retired: ret.checked || undefined,
        before: +before.value || undefined, asOf: +before.value && asOf ? asOf : undefined, retireKm: +at.value || undefined}];
      shoeRows.append(row);
    };
    names.forEach(addShoe);
    const shoeKm = el('details', {class: 'how'}, el('summary', {}, 'Kilometres on each shoe'), el('div', {class: 'rt chart'}));
    const newShoe = el('input', {type: 'text', placeholder: 'New shoe name', 'aria-label': 'New shoe name'});
    const addNew = () => { const v = newShoe.value.trim(); if (!v || names.includes(v)) return; names.push(v); addShoe(v); newShoe.value = ''; };
    const coldBelow = el('input', {type: 'number', step: 1, value: s.coldBelow != null ? s.coldBelow : '', placeholder: '0', inputmode: 'numeric'});
    const copyOn = el('input', {type: 'checkbox'}); copyOn.checked = !!s.copyOnSave;

    /* main activities: runs and swims start ticked; anything in your data can be ticked or unticked */
    const mainSet = new Set(Array.isArray(s.main) && s.main.length ? s.main : typeof CFG === 'undefined' ? [] : CFG.main || []);
    const types = Array.from(new Set((typesInData || []).concat(Array.from(mainSet)))).filter(t => t && t !== 'Session');
    const mainBoxes = types.map(t => {
      const b = el('input', {type: 'checkbox', value: t});
      b.checked = mainSet.has(t);
      return el('label', {class: 'set-chk'}, b, ' ' + t);
    });

    const off = new Set(Array.isArray(s.mainOff) ? s.mainOff : []);
    const ownBoxes = CompoundSports.SPORTS.filter(q => q.table !== 'other').map(q => [q.kind, q.noun[1][0].toUpperCase() + q.noun[1].slice(1)]).map(([k, t]) => { const b = el('input', {type: 'checkbox', value: k}); b.checked = !off.has(k); return el('label', {class: 'set-chk'}, b, ' ' + t); });

    const msg = el('p', {class: 'set-msg', role: 'status'});
    const collect = () => {
      // keep anything this panel does not edit (for example a start date from compound-settings.json)
      const out = {};
      ['start', 'swimHrDrop'].forEach(k => { if (s[k] != null) out[k] = s[k]; });
      if (who.value.trim()) out.name = who.value.trim();
      if (+hrMax.value) out.hrMax = +hrMax.value;
      if (+hrRest.value) out.hrRest = +hrRest.value;
      if (tz.value.trim()) out.timeZone = tz.value.trim();
      const e = edges.value.split(/[,\s]+/).map(Number).filter(x => x > 0);
      if (e.length) out.classEdges = e.sort((a, b) => a - b);
      out.blocks = Array.from(blockRows.children).map(r => r._get()).filter(b => b.from);
      const sh = Array.from(shoeRows.children).map(r => r._get());
      out.shoes = Object.fromEntries(sh.map(r => [r[0], r[1]]));
      out.shoeInfo = Object.fromEntries(sh.map(r => [r[0], JSON.parse(JSON.stringify(r[2]))]).filter(r => Object.keys(r[1]).length));
      if (coldBelow.value !== '') out.coldBelow = +coldBelow.value;
      if (copyOn.checked) out.copyOnSave = true;
      out.savedAt = new Date().toISOString();
      out.main = mainBoxes.map(l => l.querySelector('input')).filter(b => b.checked).map(b => b.value);
      const no = ownBoxes.map(l => l.querySelector('input')).filter(b => !b.checked).map(b => b.value); if (no.length) out.mainOff = no;
      return out;
    };
    const check = o => {
      if (o.hrMax && o.hrRest && o.hrRest >= o.hrMax) return 'Resting heart rate has to be below maximum.';
      if (o.timeZone) { try { Intl.DateTimeFormat('en', {timeZone: o.timeZone}); } catch (e) { return 'Time zone not recognised. Use a name like America/Toronto.'; } }
      for (const b of o.blocks) if (b.to && b.to < b.from) return 'A block ends before it starts: ' + (b.name || b.from) + '.';
      return '';
    };

    /* what the panel showed when it opened: only what you change from here gets a new edit time */
    const opened = collect();
    const stamped = o => CompoundSync.stampSettings(read(), opened, o, Date.now());
    const save = () => {
      const raw = collect(), bad = check(raw), o = stamped(raw);
      if (bad) { msg.textContent = bad; return; }
      if (!write(o)) { msg.textContent = 'This browser would not save settings (private window?).'; return; }
      if (o.copyOnSave){ fileOut(o); setTimeout(() => { dlg.close(); location.reload(); }, 400); return; }
      dlg.close(); location.reload();
    };
    const download = () => {
      const raw = collect(), bad = check(raw), o = stamped(raw);
      if (bad) { msg.textContent = bad; return; }
      write(o); fileOut(o);
      msg.textContent = 'Saved compound-settings.json. If it went to Downloads, move it into your exports folder; the next import on any device picks it up.';
    };
    const reset = () => {
      try { localStorage.removeItem(KEY); } catch (e) {}
      dlg.close(); location.reload();
    };

    dlg.append(
      el('form', {method: 'dialog', onsubmit: e => { e.preventDefault(); save(); }},
        el('h2', {id: 'set-title'}, 'Settings'),
        el('p', {class: 'note'}, 'These stay in this browser. Nothing is sent anywhere.'),
        el('fieldset', {}, el('legend', {}, 'You'),
          el('div', {class: 'set-grid'}, field('Name', who, 'Shown in the heading. Stays in this browser.'))),
        el('fieldset', {}, el('legend', {}, 'Heart rate'),
          el('div', {class: 'set-grid'},
            field('Maximum', hrMax, 'bpm. Used to weight load.'),
            field('Resting', hrRest, 'bpm. A typical morning value.'))),
        el('fieldset', {}, el('legend', {}, 'Where and how'),
          el('div', {class: 'set-grid'},
            field('Time zone', tz, 'Session times are read in this zone.'),
            field('Distance classes', edges, 'Edges in km. Runs are ranked against their class.'))),
        el('fieldset', {}, el('legend', {}, 'Main activities'),
          el('p', {class: 'set-h'}, 'Tick what you train. Each one gets cards, gems, trends, Surroundings, a place in the rings and its own colour in the mosaic. What it shows depends on its files: speed or power and heart rate where they exist, time and heart rate otherwise. Anything unticked still counts in your load and appears in the mosaic.'),
          el('div', {class: 'set-chks'}, ownBoxes, mainBoxes), types.length ? '' : el('p', {class: 'set-h'}, 'Other activities appear here once they are imported.')),
        el('fieldset', {}, el('legend', {}, 'Training blocks'),
          el('p', {class: 'set-h'}, 'The type decides what the page leads with and which earlier block counts as last time: builds with builds, a return with the level before the injury. Travel or a race is part of a block, not a type. Leave the end empty and a block runs until the next one starts. Days in no block are unstructured.'),
          blockRows,
          el('button', {type: 'button', class: 'set-add', onclick: () => addBlock({})}, 'Add a block')),
        el('fieldset', {}, el('legend', {}, 'Shoes'),
          el('p', {class: 'set-h'}, 'A run without a shoe note gets a likely shoe: the cold shoe when the run was colder than the line below, otherwise the next shoe in your rotation after the last one you wore. Likely shoes are marked as likely everywhere and counted apart from the ones you noted. For “km so far”, enter the total another app shows; only runs after that date are added.'),
          shoeRows, shoeKm,
          el('div', {class: 'set-row'}, newShoe, el('button', {type: 'button', class: 'set-add', onclick: addNew}, 'Add a shoe')),
          el('div', {class: 'set-grid'}, field('Cold shoe below', coldBelow, '°C. Runs colder than this get the cold shoe.'))),
        el('fieldset', {}, el('legend', {}, 'Keeping devices in step'),
          el('p', {class: 'set-h'}, 'Settings live in each browser. To share them, keep compound-settings.json in your exports folder: every import reads it and merges it with this browser, item by item. Each shoe, block and setting remembers when you last changed it, and the latest change wins, so edits on two devices are both kept unless they touch the same item. Safari can save straight into that folder if you set its download location to it (Safari Settings, General, File download location).'),
          el('label', {class: 'set-chk'}, copyOn, ' Save a copy to file every time I save')),
        msg,
        el('div', {class: 'set-actions'},
          el('button', {type: 'button', class: 'quiet', onclick: reset}, 'Reset to defaults'),
          el('span', {class: 'grow'}),
          el('button', {type: 'button', class: 'quiet', onclick: download}, 'Save a copy to file'),
          el('button', {type: 'button', onclick: () => dlg.close()}, 'Cancel'),
          el('button', {type: 'submit', class: 'primary'}, 'Save')))
    );
    dlg.addEventListener('close', () => dlg.remove());
    document.body.append(dlg);
    dlg.showModal();
    if (extra && extra.add) { const r = addBlock(extra.add); r.scrollIntoView({block: 'center'}); r.querySelector('input').focus(); }
    if (window.rt && rt.drawShoes) try { rt.drawShoes(shoeKm.lastChild); } catch (e) { shoeKm.hidden = true; }
  }

  const fileOut = o => {
    const a = el('a', {href: URL.createObjectURL(new Blob([JSON.stringify(o, null, 2)], {type: 'application/json'})), download: 'compound-settings.json'});
    document.body.append(a); a.click(); a.remove();
  };
  window.CompoundSettings = {KEY, read, write, fileOut, TYPES, classOf, open, DEFAULT_EDGES};
})();
