/* Compound data adapter: where the tables come from.
   The views only ever ask for tables by name (runs, swims, sleep, nights, peaks,
   strokes, swimPeaks, other). Columns are listed in docs/schemas.md.
   Today the source is the synthetic set in sample-data/. Imported data replaces it
   once the importers land. */
(function(){
  'use strict';
  const TABLES = {
    runs: 'runs.csv', swims: 'swims.csv', sleep: 'sleep.csv', nights: 'nights.csv',
    peaks: 'peaks.csv', strokes: 'strokes.csv', swimPeaks: 'swimpeaks.csv', other: 'other.csv', days: 'days.csv', details: 'details.csv', terrain: 'terrain.csv'
  };
  const SHOE_PALETTE = ['#8b5cf6', '#10b981', '#ec4899', '#84cc16', '#f59e0b', '#06b6d4', '#ef4444', '#64748b'];
  const DAY = 864e5;
  const iso = t => new Date(t).toISOString().slice(0, 10);
  const shift = (d, n) => iso(Date.parse(d + 'T00:00:00Z') + n * DAY);

  /* CSV -> array of objects with string values. (d3.csvParse builds code with new Function,
     which the page's security policy does not allow.) */
  function csvObjects(text){
    const rows = []; let field = '', row = [], q = false;
    for (let i = 0; i < text.length; i++){
      const c = text[i];
      if (q){ if (c === '"'){ if (text[i + 1] === '"'){ field += '"'; i++; } else q = false; } else field += c; }
      else if (c === '"') q = true;
      else if (c === ','){ row.push(field); field = ''; }
      else if (c === '\n'){ row.push(field.replace(/\r$/, '')); rows.push(row); row = []; field = ''; }
      else field += c;
    }
    if (field !== '' || row.length){ row.push(field); rows.push(row); }
    const head = rows.shift() || [];
    return rows.filter(r => r.length > 1 || r[0] !== '').map(r => Object.fromEntries(head.map((h, i) => [h, r[i] == null ? '' : r[i]])));
  }

  async function fetchText(url){
    const r = await fetch(url, {cache: 'no-cache'});
    if (!r.ok) throw new Error(url + ': ' + r.status);
    return r.text();
  }

  async function loadSample(base){
    const tables = {};
    await Promise.all(Object.entries(TABLES).map(async ([name, file]) => {
      try { tables[name] = csvObjects(await fetchText(base + file)); }
      catch (e) { tables[name] = []; }
    }));
    let settings = {};
    try { settings = JSON.parse(await fetchText(base + 'settings.json')); } catch (e) {}
    return {tables, settings, label: 'Showing the synthetic sample data. None of it is a real person’s.'};
  }

  /* no runs or swims and nothing ticked yet: start with the activity you do most, so the page is never empty */
  const often = t => {
    if ((t.runs || []).length || (t.swims || []).length) return [];
    const n = {}; (t.other || []).forEach(r => { if (r.type) n[r.type] = (n[r.type] || 0) + 1; });
    return Object.keys(n).sort((a, b) => n[b] - n[a]).slice(0, 1);
  };

  /* Turn saved settings plus the data into the constants the views use. */
  function config(t, s){
    s = s || {};
    const dates = k => (t[k] || []).map(r => r.date).filter(Boolean).sort();
    const all = dates('runs').concat(dates('swims'), dates('other')).sort();
    const asof = all.length ? all[all.length - 1] : iso(Date.now());
    const start = s.start || dates('runs')[0] || all[0] || asof;

    const blocks = (Array.isArray(s.blocks) ? s.blocks : [])
      .filter(b => b && /^\d{4}-\d\d-\d\d$/.test(b.from))
      .map(b => Object.assign({}, b))
      .sort((a, b) => a.from < b.from ? -1 : 1);
    blocks.forEach((b, i) => {
      b.key = CompoundSync.blockId(b);   // the name it keeps in settings
      b.id = 'blk' + i;
      b.type = CompoundSync.blockType(b.type);
      b.name = b.name || b.type[0].toUpperCase() + b.type.slice(1);
      if (!b.to && blocks[i + 1]) b.to = shift(blocks[i + 1].from, -1);
    });
    const current = blocks.filter(b => b.from <= asof).pop();
    const cut = current ? current.from : shift(asof, -55);   // no blocks: the last 8 weeks

    const shoeColors = Object.assign({}, s.shoes || {});
    let n = Object.keys(shoeColors).length;
    (t.runs || []).forEach(r => {
      if (r.shoe && !shoeColors[r.shoe]) shoeColors[r.shoe] = SHOE_PALETTE[n++ % SHOE_PALETTE.length];
    });

    return {
      classOf: CompoundSettings.classOf(s.classEdges),
      hrMax: +s.hrMax > 0 ? +s.hrMax : 185,
      hrRest: +s.hrRest > 0 ? +s.hrRest : 60,
      name: s.name || '',
      timeZone: s.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone,
      start, asof, cut, blocks, shoeColors,
      // shoe roles from Settings: rotation, cold, km so far and when that was true, retire at, retired
      shoeInfo: Object.fromEntries(Object.entries(s.shoeInfo || {}).map(([n, i]) => [n, Object.assign({}, i, {asOf: CompoundSync.shoeAsOf(s, n)})])), coldBelow: s.coldBelow != null && s.coldBelow !== '' ? +s.coldBelow : 0,
      // your main activities besides runs and swims (Settings, Main activities)
      main: (Array.isArray(s.main) && s.main.length ? s.main : often(t)).map(String).filter(Boolean),
      mainOff: (Array.isArray(s.mainOff) ? s.mainOff : []).map(String),   // runs or swims you have unticked
      // heart rate runs lower in the water: swims are scored against a ceiling this many bpm below hrMax
      swimHrDrop: Number.isFinite(+s.swimHrDrop) && s.swimHrDrop !== '' && s.swimHrDrop != null ? +s.swimHrDrop : 10
    };
  }

  /* A run with no shoe noted, from the first noted run on, gets a likely shoe (marked shoe_src: 'likely'):
     the cold shoe when the run was colder than the cold line, otherwise the next shoe in the rotation
     after the last rotation shoe worn. Retired shoes are skipped. Noted shoes are never changed. */
  function likelyShoes(runs, s){
    s = s || {};
    const info = s.shoeInfo || {}, live = n => info[n] && !info[n].retired;
    const rot = Object.keys(info).filter(n => live(n) && info[n].rot), cold = Object.keys(info).filter(n => live(n) && info[n].cold);
    const below = s.coldBelow != null && s.coldBelow !== '' ? +s.coldBelow : 0;
    const order = (runs || []).slice().sort((a, b) => (a.date + (a.start || '')) < (b.date + (b.start || '')) ? -1 : 1);
    let lastRot = null, lastCold = null;
    // a rotation needs an anchor: likely shoes start from the first run with a shoe noted
    const first = order.findIndex(r => r.shoe);
    order.forEach((r, i) => {
      if (first < 0 || i < first) return;
      if (r.shoe){ r.shoe_src = 'noted'; if (rot.includes(r.shoe)) lastRot = r.shoe; if (cold.includes(r.shoe)) lastCold = r.shoe; return; }
      const t = r.temp_c === '' || r.temp_c == null ? null : +r.temp_c;
      let pick = '';
      if (cold.length && t != null && t < below) pick = cold[(cold.indexOf(lastCold) + 1) % cold.length];
      else if (rot.length) pick = rot[(rot.indexOf(lastRot) + 1) % rot.length];
      if (pick){ r.shoe = pick; r.shoe_src = 'likely'; if (rot.includes(pick)) lastRot = pick; if (cold.includes(pick)) lastCold = pick; }
    });
    return runs;
  }

  window.CompoundData = {
    tables: TABLES,
    config, likelyShoes,
    async load(){
      const saved = CompoundSettings.read();
      let mine = null;
      try { mine = window.CompoundStore ? await CompoundStore.load() : null; } catch (e) { console.warn(e); }
      if (mine){
        likelyShoes(mine.runs, saved);
        const n = k => (mine[k] || []).length;
        return {tables: mine, settings: saved || {}, mine: true,
          label: 'Your data: ' + n('runs') + ' runs, ' + n('swims') + ' swims, ' + n('other') + ' other sessions, ' + n('nights') + ' nights. Kept only in this browser.'};
      }
      const out = await loadSample('sample-data/');
      if (saved) out.settings = saved;
      likelyShoes(out.tables.runs, out.settings);           // your saved settings win over the sample's
      out.label += ' Use Import to see your own.';
      return out;
    }
  };
})();
