/* Compound import: pick or drop your exports folder; only files not seen before are read.
   Files are read in this browser by import-worker.js and kept in its storage (store.js). */
(function(){
  'use strict';
  const FOLDER_KEY = 'compound-folder-v1';
  const WANT = /\.(csv|json|md|zip)$/i;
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
    const seen = new Set(await CompoundStore.keys());
    const fresh = files.filter(f => !seen.has(f.key));
    setFolder({name: folderName || (getFolder() || {}).name || '', at: new Date().toISOString()});
    if (!fresh.length){ ui.status('No new files in ' + (folderName || 'that folder') + '. ' + files.length + ' already imported.'); return; }
    ui.status('Reading ' + fresh.length + ' new file' + (fresh.length === 1 ? '' : 's') + '…');
    const w = new Worker('import-worker.js');
    const result = await new Promise((res, rej) => {
      w.onmessage = ev => {
        if (ev.data.progress != null) ui.progress(ev.data.progress, ev.data.total, ev.data.name);
        if (ev.data.result) res(ev.data.result);
      };
      w.onerror = e => rej(e.message || 'import failed');
      w.postMessage({files: fresh.map(f => ({name: f.name, file: f.file, key: f.key}))});
    }).finally(() => w.terminate());
    await CompoundStore.add(result.records, result.nights, result.done);
    if (result.settings) CompoundSettings.write(result.settings);
    if (result.notes) { try { localStorage.setItem('compound-notes-v1', JSON.stringify(result.notes)); } catch (e) {} }
    // ask the browser to keep this site's storage rather than clear it when space runs low or after a quiet week
    try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) {}
    const merged = await CompoundStore.load(), n = key => merged ? (merged[key] || []).length : 0;
    const lines = [
      'Read ' + result.done.length + ' of ' + fresh.length + ' new files' +
        (result.settings ? ', including your settings file' : '') + (result.notes ? (result.settings ? ' and ' : ', including ') + result.notes.length + ' session notes' : '') + '.',
      'You now have ' + n('runs') + ' runs, ' + n('swims') + ' swims, ' + n('other') + ' other sessions and ' + n('nights') + ' nights. A session that appears in several files is counted once.'
    ];
    if (result.skipped.length) lines.push('Skipped ' + result.skipped.length + ': ' + result.skipped.slice(0, 4).join('; ') + (result.skipped.length > 4 ? '; …' : ''));
    if (result.failed.length) lines.push('Could not read ' + result.failed.length + ': ' + result.failed.slice(0, 3).join('; '));
    ui.done(lines, result.records.filter(r => r.kind === 'run' || r.kind === 'swim').map(r => r.start + '|' + r.kind));
  }

  function open(){
    const f = getFolder();
    const dlg = el('dialog', {class: 'settings importer', 'aria-labelledby': 'imp-title'});
    const status = el('p', {class: 'set-msg', role: 'status'});
    const bar = el('progress', {max: 1, value: 0, hidden: ''});
    const input = el('input', {type: 'file', webkitdirectory: '', multiple: '', hidden: ''});
    const drop = el('div', {class: 'imp-drop', tabindex: '0'},
      el('strong', {}, 'Drop your exports folder here'),
      el('span', {}, 'or'),
      el('button', {type: 'button', onclick: () => input.click()}, f && f.name ? 'Choose “' + f.name + '” again' : 'Choose a folder'));
    const showBtn = el('button', {type: 'button', class: 'primary', hidden: '', onclick: async () => {
      dlg.close();
      const asked = window.CompoundNotes && showBtn._fresh && showBtn._fresh.length ? await CompoundNotes.open({onlyNew: showBtn._fresh}) : false;
      if (!asked) location.reload();
    }}, 'Show my data');
    let busy = false;
    const ui = {
      status: t => { status.textContent = t; },
      progress: (i, n, name) => { bar.hidden = false; bar.max = n; bar.value = i; status.textContent = 'Reading ' + (i + 1) + ' of ' + n + ': ' + name; },
      done: (lines, fresh) => { bar.hidden = true; status.replaceChildren(...lines.map(l => el('span', {class: 'imp-line'}, l))); showBtn.hidden = false; showBtn._fresh = fresh; }
    };
    const go = async (list, name) => {
      if (busy) return; busy = true;
      try { await run(list, name, ui); } catch (e) { ui.status('Import stopped: ' + (e && e.message || e)); }
      busy = false;
    };
    input.addEventListener('change', () => {
      const list = Array.from(input.files).map(file => ({file, path: file.webkitRelativePath || file.name}));
      const name = (list[0] && list[0].path.split('/')[0]) || '';
      go(list, name);
    });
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
      ui.status(c.files ? c.files + ' files imported so far' + (last ? ', last on ' + last : '') + '. Choose the folder again and only new files are read.'
        : 'Pick the folder your watch or health exports land in. Files are read here, in this browser, and stay here.');
    });
    dlg.append(el('div', {},
      el('h2', {id: 'imp-title'}, 'Import'),
      el('p', {class: 'note'}, 'Reads per-workout CSV files, Health Export Kit JSON and Markdown exports, zips of those, and your own compound-notes.csv and compound-settings.json. Your files never leave this computer.'),
      drop, input, bar, status,
      el('div', {class: 'set-actions'}, clearBtn, el('span', {class: 'grow'}), el('button', {type: 'button', onclick: () => dlg.close()}, 'Close'), showBtn)));
    dlg.addEventListener('close', () => dlg.remove());
    document.body.append(dlg); dlg.showModal();
  }

  window.CompoundImport = {open, folder: getFolder};
})();
