/* Compound runtime.
   The views were first written for a dashboard host that provided a small `dash` object:
     dash.calc(id, {inputs, fn})  a derived table, computed from other tables
     dash.data(id)                -> {status, data} for a raw or derived table
     dash.draw(id, fn)            render fn(el) into every [data-draw=id] element
     dash.colors                  series colours
   This file provides the same four things in a plain page, so the views run unchanged. */
(function(){
  'use strict';
  let tables = {}, calcs = {}, cache = {};
  const draws = [];

  function runDraw(id, fn){
    document.querySelectorAll('[data-draw="' + id + '"]').forEach(el => {
      try { fn(el); } catch (e) { console.error('draw', id, e); el.textContent = '—'; }
    });
  }

  const dash = {
    colors: ['#2f74d0', '#17a05d', '#d97706', '#8b5cf6', '#db2777', '#0891b2'],
    calc(id, def){ calcs[id] = def; delete cache[id]; },
    data(id){
      if (cache[id]) return cache[id];
      if (Object.prototype.hasOwnProperty.call(tables, id)) return (cache[id] = {status: 'ok', data: tables[id]});
      const def = calcs[id];
      if (!def) return {status: 'ok', data: []};
      cache[id] = {status: 'loading', data: null};           // guards against a cycle
      try {
        const ins = (def.inputs || []).map(i => {
          const g = dash.data(i);
          if (g.status !== 'ok') throw new Error('input ' + i + ' is ' + g.status);
          return g.data;
        });
        cache[id] = {status: 'ok', data: def.fn(...ins)};
      } catch (e) {
        console.error('calc', id, e);
        cache[id] = {status: 'error', data: null, error: String(e)};
      }
      return cache[id];
    },
    draw(id, fn){ draws.push([id, fn]); runDraw(id, fn); }
  };

  function redrawAll(){ draws.forEach(([id, fn]) => runDraw(id, fn)); }
  let t = null, lastW = window.innerWidth;
  window.addEventListener('resize', () => {
    if (Math.abs(window.innerWidth - lastW) < 40) return;  // ignore small jitters
    clearTimeout(t); t = setTimeout(() => { lastW = window.innerWidth; redrawAll(); }, 250);
  });

  window.dash = dash;
  window.Compound = window.Compound || {};
  Compound.setTables = function(next){ tables = next || {}; cache = {}; };
  Compound.redraw = redrawAll;
  Compound.boot = async function(){
    let loaded;
    try { loaded = await CompoundData.load(); }
    catch (e) { console.error(e); document.querySelector('.rt').insertAdjacentHTML('afterbegin', '<p class="note">Could not load data: ' + String(e).replace(/</g, '&lt;') + '</p>'); return; }
    window.CFG = CompoundData.config(loaded.tables, loaded.settings);
    Compound.setTables(loaded.tables);
    const V = window.COMPOUND_VERSION, ver = document.getElementById('ver');
    if (V && ver) ver.textContent = '· v' + V.version + ' · ' + V.built;
    const who = String((loaded.settings || {}).name || '').trim();
    if (who) {
      const h1 = document.querySelector('.rt h1');
      if (h1) h1.textContent = who + '\u2019s training';
      document.title = who + '\u2019s training · Compound';
    }
    const note = document.getElementById('src-note');
    if (note) note.textContent = loaded.label || '';
    const btn = document.getElementById('open-settings');
    if (btn) btn.addEventListener('click', () => {
      const shoes = Array.from(new Set((loaded.tables.runs || []).map(r => r.shoe).filter(Boolean)));
      const types = Array.from(new Set((loaded.tables.other || []).map(r => r.type).filter(Boolean))).sort();
      CompoundSettings.open(loaded.settings, shoes, types);
    });
    const imp = document.getElementById('open-import');
    if (imp) {
      imp.addEventListener('click', () => CompoundImport.open());
      /* the button says how long since the last import, and stands out after a day,
         so new workouts get brought in without a pop-up asking */
      const label = () => {
        let last = 0; try { last = +localStorage.getItem('compound-last-import') || 0; } catch (e) {}
        if (!loaded.mine) { imp.textContent = 'Import your data'; imp.classList.add('due'); imp.title = 'This is sample data. Import your own exports to see yours.'; return; }
        if (!last) { imp.textContent = 'Import'; imp.classList.remove('due'); imp.title = ''; return; }
        const h = (Date.now() - last) / 36e5, d = Math.floor(h / 24);
        const ago = h < 1 ? 'just now' : h < 24 ? Math.floor(h) + ' h ago' : d === 1 ? 'yesterday' : d + ' days ago';
        imp.replaceChildren(document.createTextNode('Import'), Object.assign(document.createElement('span'), {className: 'ago', textContent: ' · ' + ago}));
        imp.classList.toggle('due', h >= 24);
        imp.title = h >= 24 ? 'Last import was ' + ago + '. Bring in any new workout files.' : 'Last import ' + ago + '.';
      };
      label(); setInterval(label, 10 * 60 * 1000);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) label(); });
    }
    const nb = document.getElementById('open-notes');
    if (nb) { nb.hidden = !loaded.mine; nb.addEventListener('click', () => CompoundNotes.open()); }
    window.COMPOUND_MINE = !!loaded.mine;
    const help = document.getElementById('open-help');
    if (help) help.addEventListener('click', () => CompoundWelcome.open(loaded.mine));
    // first visit on sample data: say what this is and what to export
    let seen = false; try { seen = !!localStorage.getItem('compound-welcomed'); } catch (e) {}
    if (!loaded.mine && !seen) setTimeout(() => CompoundWelcome.open(false), 600);
    window.startApp();
  };
  document.addEventListener('DOMContentLoaded', () => Compound.boot());

  /* Offline copy of the app itself (not your data). Only on http(s); a file:// page cannot have one. */
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded && navigator.serviceWorker.controller) { reloaded = true; location.reload(); } });
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js', {updateViaCache: 'none'}).catch(e => console.warn('offline copy unavailable', e)); });
  }
})();
