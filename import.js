/* Compound import: pick or drop your exports folder; only files not seen before are read.
   Files are read in this browser by import-worker.js and kept in its storage (store.js). */
(function(){
  'use strict';
  const FOLDER_KEY = 'compound-folder-v1';
  const READER = 10, READER_KEY = 'compound-reader';   // 5: middle 80%; 6: daily steps from Health Export files; 7: max heart rate and start time of every session (Health Export files); 8: humidity (Health Export files); 9: the inside of every other sport, from second-by-second files; 10: climbs and descents, from second-by-second files
  // earlier: 2: distance for walks and others; 3: thirds; 4: cadence-lock stretches left out of run heart rate
  const WANT = /\.(csv|json|md|zip|gpx|tcx|fit|gz)$/i;
  const el = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => { if (k === 'class') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (v != null) n.setAttribute(k, v); });
    kids.flat().forEach(k => n.append(k)); return n;
  };
  const getFolder = () => { try { return JSON.parse(localStorage.getItem(FOLDER_KEY) || 'null'); } catch (e) { return null; } };
  const setFolder = v => { try { localStorage.setItem(FOLDER_KEY, JSON.stringify(v)); } catch (e) {} };

  /* folder dropped onto the page: walk it */
  async function walk(entry, path, out){
    if (entry.isFile){ await new Promise(r => entry.file(f => { out.push({file: f, path: path + f.name}); r(); }, r)); return; }
    if (!entry.isDirectory) return;
    const rd = entry.createReader();
    for (;;){
      const batch = await new Promise(r => rd.readEntries(r, () => r([])));
      if (!batch.length) break;
      for (const e of batch) await walk(e, path + entry.name + '/', out);
    }
  }

  async function run(list, folderName, ui){
    const files = list.filter(x => WANT.test(x.file.name) && !/^\._|^\./.test(x.file.name))
      .map(x => ({name: x.file.name, size: x.file.size, file: x.file, key: x.file.name + '|' + x.file.size}));
    /* when a new version reads more from the same files, read them once more. Tracked per file, so importing
       a few files on a phone never marks the rest as done. */
    let reader = 0; try { reader = +localStorage.getItem(READER_KEY) || 0; } catch (e) {}
    const isHealth = k => /\.(md|json)\|/i.test(k), packed = k => /\.(zip|gz|fit|gpx|tcx)\|/i.test(k), readers = await CompoundStore.readers();
    // versions 7 and 8 changed only the Health Export files; 9 and 10 only second-by-second files, and lengths in a pool hold no hills
    const flat = k => CompoundSports.of(k.split('|')[0]).reader === 'lengths';
    const seen = new Set(Array.from(readers).filter(([k, r]) => isHealth(k) ? r >= 8 : packed(k) || !flat(k) ? r >= 10 : (r || reader) >= 5).map(x => x[0]));
    const again = files.some(f => readers.has(f.key) && !seen.has(f.key)), healthOnly = again && reader >= 5 && reader < 8, othersOnly = again && reader >= 8;
    // your settings and notes files are read on every import, so a copy saved on another device is picked up
    const SYNC = /^compound-(settings(?:[ -]?\(?\d+\)?)?\.json|notes(?:[ -]?\(?\d+\)?)?\.csv)$/i;
    const fresh = files.filter(f => !seen.has(f.key) || SYNC.test(f.name));
    const unread = fresh.filter(f => !SYNC.test(f.name)).length;   // settings and notes are compared every time, new or not
    setFolder({name: folderName || (getFolder() || {}).name || '', at: new Date().toISOString()});
    if (!fresh.length){ ui.status('No new files ' + (folderName ? 'in ' + folderName : 'there') + '. ' + files.length + ' already imported.'); return; }
    ui.status(!unread ? 'No new files. Comparing settings and notes with this browser…' : othersOnly ? 'This version reads climbs and descents from your workout files, so ' + fresh.length + ' files are read once more…' : healthOnly ? 'This version reads more from your Health Export files (humidity), so ' + fresh.length + ' files are read once more…'
      : again ? 'This version reads more from your files (thirds, the middle 80% of each session, and heart rate that locked onto the step rate), so ' + fresh.length + ' files are read once more…'
      : 'Reading ' + fresh.length + ' new file' + (fresh.length === 1 ? '' : 's') + '…');
    const w = new Worker('import-worker.js');
    const result = await new Promise((res, rej) => {
      w.onmessage = ev => {
        if (ev.data.progress != null) ui.progress(ev.data.progress, ev.data.total, ev.data.name);
        if (ev.data.result) res(ev.data.result);
      };
      w.onerror = e => rej(e.message || 'import failed');
      const tz = (window.CFG && CFG.timeZone) || ((CompoundSettings.read() || {}).timeZone) || Intl.DateTimeFormat().resolvedOptions().timeZone;
      w.postMessage({timeZone: tz, files: fresh.map(f => ({name: f.name, file: f.file, key: f.key}))});
    }).finally(() => w.terminate());
    await CompoundStore.add(result.records, result.nights, result.done, result.days, READER);
    try { localStorage.setItem(READER_KEY, String(READER)); localStorage.setItem('compound-last-import', String(Date.now())); } catch (e) {}
    /* settings and notes: merged item by item, the latest edit of each item wins (sync.js) */
    const byTime = l => l.slice().sort((a, b) => a.at - b.at), syncLines = [], behind = [];
    if (result.settings.length){
      const mine = CompoundSettings.read(); let m = mine;
      byTime(result.settings).forEach(f => { m = CompoundSync.mergeSettings(m, f.data, f.at); });
      CompoundSettings.write(m);
      if (!CompoundSync.sameItems(mine, m)) syncLines.push('Settings updated from the folder copy.');
      if (!result.settings.some(f => CompoundSync.sameItems(f.data, m))) behind.push(['settings', 'compound-settings.json', 'application/json', () => JSON.stringify(CompoundSettings.read(), null, 2)]);
    }
    if (result.notes.length){
      const mine = CompoundStore.notes.read(), here = +(localStorage.getItem('compound-notes-at') || 0); let m = mine;
      byTime(result.notes).forEach(f => { m = CompoundSync.mergeNotes(m, f.data, here, f.at); });
      try { localStorage.setItem('compound-notes-v1', JSON.stringify(m)); localStorage.setItem('compound-notes-at', String(Math.max(here, ...result.notes.map(f => f.at)))); } catch (e) {}
      if (!CompoundSync.sameNotes(mine, m)) syncLines.push('Notes updated from the folder copy.');
      if (!result.notes.some(f => CompoundSync.sameNotes(f.data, m))) behind.push(['notes', 'compound-notes.csv', 'text/csv', () => CompoundStore.notes.csv()]);
    }
    if (behind.length) syncLines.push(el('div', {class: 'imp-line imp-behind'},
      el('strong', {}, 'Your exports folder is out of date'),
      el('span', {}, 'It is missing ' + behind.map(b => b[0]).join(' and ') + ' changes made in this browser. Download below, then move into the folder so your other devices get them.'),
      el('div', {class: 'imp-btns'}, behind.map(([what, name, type, text]) => el('button', {type: 'button', class: 'save', onclick: ev => {
        const l = el('a', {href: URL.createObjectURL(new Blob([text()], {type})), download: name}); document.body.append(l); l.click(); l.remove();
        ev.target.textContent = 'Downloaded ' + name; ev.target.classList.add('done');
      }}, 'Save ' + what)))));
    // ask the browser to keep this site's storage rather than clear it when space runs low or after a quiet week
    try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) {}
    const merged = await CompoundStore.load(), n = key => merged ? (merged[key] || []).length : 0;
    const lines = [
      !unread && !result.failed.length ? 'No new files ' + (folderName ? 'in ' + folderName : 'there') + '. Settings and notes compared' + (syncLines.length ? '.' : ': nothing to change.') : 'Read ' + result.done.length + ' of ' + fresh.length + ' files' +
        (result.settings.length ? ', including your settings file' : '') + (result.notes.length ? (result.settings.length ? ' and ' : ', including ') + 'your session notes' : '') + '.',
      'You now have ' + n('runs') + ' runs, ' + n('swims') + ' swims, ' + n('other') + ' other sessions and ' + n('nights') + ' nights.'
    ].concat(syncLines);
    const WHY = {
      autosleep: 'AutoSleep\u2019s own CSV export is not read yet. Your health exports already carry the same nights, so nothing is missing.',
      csv: 'These CSVs are not per-workout files (the name does not start with a date and time, then the activity), so they were left alone.',
      json: 'These JSON files are not Health Export Kit exports, so they were left alone.',
      md: 'These Markdown files are not Health Export Kit exports, so they were left alone.',
      empty: 'These activity files had too few points to read as a session.',
      other: 'These file types are not read yet.'
    };
    const groups = {};
    result.skipped.forEach(x => (groups[x.why] = groups[x.why] || []).push(x.name));
    Object.entries(groups).forEach(([why, names]) => lines.push(el('details', {class: 'imp-skip'},
      el('summary', {}, 'Skipped ' + names.length + (names.length === 1 ? ' file. ' : ' files. ') + (WHY[why] || WHY.other) + ' Show the files'),
      el('ul', {}, names.sort().map(n => el('li', {}, n))))));
    if (result.failed.length) lines.push(el('details', {class: 'imp-skip', open: ''},
      el('summary', {}, 'Could not read ' + result.failed.length + (result.failed.length === 1 ? ' file' : ' files') + '. The rest of the import is fine. Show the files and the reason'),
      el('ul', {}, result.failed.map(n => el('li', {}, n)))));
    lines.push('Show my data asks about any new runs or swims missing a shoe, lane or temperature, then opens the page.');
    ui.done(lines, result.records.filter(r => r.kind === 'run' || r.kind === 'swim').map(r => r.start + '|' + r.kind));
  }

  function open(){
    const f = getFolder();
    const dlg = el('dialog', {class: 'settings importer', 'aria-labelledby': 'imp-title'});
    const status = el('p', {class: 'set-msg', role: 'status'});
    const bar = el('progress', {max: 1, value: 0, hidden: ''});
    const input = el('input', {type: 'file', webkitdirectory: '', multiple: '', class: 'imp-file', tabindex: '-1', 'aria-hidden': 'true'});
    /* iPhone and iPad cannot pick a folder, so files can be picked too */
    const pick = el('input', {type: 'file', multiple: '', class: 'imp-file', tabindex: '-1', 'aria-hidden': 'true'});
    const drop = el('div', {class: 'imp-drop', tabindex: '0'},
      el('strong', {}, 'Drop your exports folder or files here'),
      el('span', {}, 'or'),
      el('div', {class: 'imp-btns'},
        el('button', {type: 'button', onclick: () => input.click()}, f && f.name ? 'Choose “' + f.name + '” again' : 'Choose a folder'),
        el('button', {type: 'button', onclick: () => pick.click()}, 'Choose files')),
      el('span', {class: 'note'}, 'On an iPhone or iPad, use Choose files: open your exports folder, tap Select and pick the files (or Select All).'));
    const showBtn = el('button', {type: 'button', class: 'primary', hidden: '', onclick: async () => {
      dlg.close();
      const asked = window.CompoundNotes && showBtn._fresh && showBtn._fresh.length ? await CompoundNotes.open({onlyNew: showBtn._fresh}) : false;
      if (!asked) location.reload();
    }}, 'Show my data');
    let busy = false;
    const blocked = () => { status.textContent = 'Waiting: an older copy of Compound is still open in another tab or from your Home Screen, and it is holding the storage. Close it and this carries on by itself.'; };
    window.addEventListener('compound-blocked', blocked);
    const ui = {
      status: t => { status.textContent = t; },
      progress: (i, n, name) => { bar.hidden = false; bar.max = n; bar.value = i; status.textContent = 'Reading ' + (i + 1) + ' of ' + n + ': ' + name; },
      done: (lines, fresh) => { bar.hidden = true; status.replaceChildren(...lines.map(l => typeof l === 'string' ? el('span', {class: 'imp-line'}, l) : l)); showBtn.hidden = false; showBtn._fresh = fresh; }
    };
    const go = async (list, name) => {
      if (busy) return; busy = true;
      if (window.COMPOUND_BLOCKED) blocked();
      try { await run(list, name, ui); } catch (e) { ui.status('Import stopped: ' + (e && e.message || e)); }
      busy = false;
    };
    input.addEventListener('change', () => {
      const list = Array.from(input.files || []).map(file => ({file, path: file.webkitRelativePath || file.name}));
      ui.status('Got ' + list.length + (list.length === 1 ? ' file' : ' files') + '. Checking which are new…');
      const name = (list[0] && list[0].path.split('/')[0]) || '';
      go(list, name).then(() => { input.value = ''; });
    });
    /* iPhone Safari: say at once what the picker handed over, so a silent picker is visible */
    const picked = () => {
      const list = Array.from(pick.files || []).map(file => ({file, path: file.name}));
      if (!list.length){ ui.status('The picker returned no files. In the Files picker, tap Select, tick the files, then tap Open.'); return; }
      ui.status('Got ' + list.length + (list.length === 1 ? ' file' : ' files') + '. Checking which are new…');
      go(list, '').then(() => { pick.value = ''; });   // cleared only once read: the phone may drop its temporary copies
    };
    pick.addEventListener('change', picked);
    drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('on'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('on'));
    drop.addEventListener('drop', async e => {
      e.preventDefault(); drop.classList.remove('on');
      const items = Array.from(e.dataTransfer.items || []).map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
      const out = []; for (const it of items) await walk(it, '', out);
      go(out, items.length === 1 && items[0].isDirectory ? items[0].name : '');
    });
    let armed = false;
    const clearBtn = el('button', {type: 'button', class: 'quiet', onclick: async () => {
      if (!armed){ armed = true; clearBtn.textContent = 'Press again to remove everything imported'; return; }
      await CompoundStore.clear(); try { localStorage.removeItem(FOLDER_KEY); } catch (e) {}
      dlg.close(); location.reload();
    }}, 'Remove imported data');

    CompoundStore.counts().then(c => {
      const last = f && f.at ? new Date(f.at).toLocaleString() : null;
      ui.status(c.files ? c.files + ' files imported so far' + (last ? ', last on ' + last : '') + '. Choose the folder or files again and only new ones are read.'
        : 'Pick the folder your watch or health exports land in, or the files themselves. Files are read here, in this browser, and stay here.');
    });
    dlg.append(el('div', {},
      el('h2', {id: 'imp-title'}, 'Import'),
      el('p', {class: 'note'}, 'Your files are read here and never leave this device.'),
      el('p', {class: 'note imp-devices'}, 'Your data stays in this browser on this device. Nothing is uploaded, so a phone and a laptop each keep their own copy. To see the same data on both, import the same files on each.'),
      el('details', {class: 'imp-help'}, el('summary', {}, 'Which files work?'),
        el('ul', {},
          el('li', {}, el('strong', {}, 'Health Export Kit'), ' (recommended): its JSON or Markdown exports, with verbose on. One app covers workouts, second-by-second runs and sleep.'),
          el('li', {}, el('strong', {}, 'HealthFit'), ': its per-workout CSV files. They add the stroke of each swim length and cleaner heart rate.'),
          el('li', {}, el('strong', {}, 'Strava'), ': an activity\u2019s GPX or original file, or the whole account export (the zip, including its .fit.gz files).'),
          el('li', {}, el('strong', {}, 'Garmin Connect'), ': Export Original (a zip with a .fit file), or GPX or TCX.'),
          el('li', {}, 'Your own ', el('code', {}, 'compound-notes.csv'), ' and ', el('code', {}, 'compound-settings.json'), ', if you keep them with your exports.'),
          el('li', {}, el('strong', {}, 'Not yet'), ': Apple Health\u2019s own export (export.zip) and AutoSleep\u2019s CSV.')),
        el('p', {class: 'note'}, 'Mix them freely: the most detailed copy of each session is kept.')),
      drop, input, pick, bar, status,
      el('div', {class: 'set-actions'}, clearBtn, el('span', {class: 'grow'}), el('button', {type: 'button', onclick: () => dlg.close()}, 'Close'), showBtn)));
    if (window.COMPOUND_BLOCKED) blocked();
    dlg.addEventListener('close', () => { window.removeEventListener('compound-blocked', blocked); dlg.remove(); });
    document.body.append(dlg); dlg.showModal();
  }

  window.CompoundImport = {open, folder: getFolder};
})();
