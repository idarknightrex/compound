/* Getting started: what this page is, which files it reads, and the two-step routine.
   Opens by itself once on sample data; the Getting started button opens it any time. */
(function(){
  'use strict';
  const el = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => { if (k === 'class') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (v != null) n.setAttribute(k, v); });
    kids.flat().forEach(k => n.append(k)); return n;
  };
  function open(mine){
    try { localStorage.setItem('compound-welcomed', '1'); } catch (e) {}
    const dlg = el('dialog', {class: 'settings welcome', 'aria-labelledby': 'wl-title'});
    const close = () => { dlg.close(); dlg.remove(); };
    const step = (n, title, ...body) => el('li', {}, el('strong', {}, title), ...body.map(b => el('p', {class: 'set-h'}, b)));
    dlg.append(
      el('h2', {id: 'wl-title'}, 'Getting started'),
      el('p', {class: 'set-h'}, mine
        ? 'Your own data is loaded. This is the routine, and what each file adds.'
        : 'You are looking at sample data. Compound reads the workout files you already export and looks across runs, swims, sleep and recovery together. Nothing is uploaded: your files are read in this browser and stay on this device.'),
      el('ol', {class: 'wl-steps'},
        step(1, 'Export your workouts',
          'Health Export Kit (iPhone): sessions, sleep and overnight heart rate and HRV. This is the main source.',
          'HealthFit (iPhone): one CSV per workout with second-by-second data. Adds best and weakest minutes, thirds and swim lengths.',
          'Strava or Garmin: FIT, GPX or TCX files work too. Apple Health’s own export.zip is not read yet.'),
        step(2, 'First time: bring in your history on a laptop',
          'Put the exports in one folder, choose Import, then Choose a folder. Large folders kept in iCloud take a while to download on a phone, so the first load is quicker on a laptop.'),
        step(3, 'Every day after: add the new files',
          'Choose Import, then Choose files, and pick only the new ones. A phone is fine for this. The Import button shows how long since the last import.'),
        step(4, 'Add what no export records',
          'Shoe for each run, lane for each swim (clear, shared or busy), and effort from 1 to 10 the way the Apple Watch asks. You are asked after each import, and each session card has a notes button.')),
      el('p', {class: 'set-h'}, 'Each browser keeps its own copy. A phone and a laptop each show only what was imported on that device.'),
      el('div', {class: 'set-actions'},
        mine ? '' : el('button', {type: 'button', class: 'primary', onclick: () => { close(); if (window.CompoundImport) CompoundImport.open(); }}, 'Import my files'),
        el('button', {type: 'button', onclick: close}, mine ? 'Close' : 'Look around the sample first')));
    dlg.addEventListener('cancel', e => { e.preventDefault(); close(); });
    document.body.append(dlg); dlg.showModal();
  }
  window.CompoundWelcome = {open};
})();
