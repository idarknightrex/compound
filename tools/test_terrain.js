/* Checks of how climbs and descents are read, on invented ground. Run: node tools/test_terrain.js */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path'), root = path.join(__dirname, '..');
const ctx = {self: {}, console, Intl, Date, Float64Array, Int32Array, Uint8Array, DataView, TextDecoder};
ctx.importScripts = f => vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx); vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'import-worker.js'), 'utf8') + '\nself.T = terrainOf; self.S = typeof CompoundSports === "undefined" ? self.CompoundSports : CompoundSports;', ctx);
const T = ctx.self.T, SP = ctx.self.S; let n = 0, bad = 0;
const ok = (c, t) => { n++; if (!c){ bad++; console.log('FAILED: ' + t); } };
/* ground: [[metres along, height], ...]; speed in m/s; stops: [[second, length]] */
function grid(ground, v, stops){
  const end = ground[ground.length - 1][0], D = []; let d = 0, t = 0;
  while (d < end){ const s = (stops || []).some(([a, l]) => t >= a && t < a + l); if (!s) d += v; D.push([d, s ? 0 : v]); t++; }
  const h = x => { let i = 1; while (i < ground.length - 1 && ground[i][0] < x) i++; const [a, p] = ground[i - 1], [b, q] = ground[i]; return p + (q - p) * Math.min(1, Math.max(0, (x - a) / (b - a))); };
  const A = f => Float64Array.from(D, f);
  return {N: D.length, S: A(q => q[1]), E: A((q, i) => h(q[0]) + Math.sin(i / 7) * .2), HR: A((q, i) => 130 + i % 3), P: A(() => 210), C: A(() => 164), K: A(() => 280), dist: d, dur: D.length};
}
const run = SP.of('Running'), read = (g, v, s) => T(grid(g, v || 2.7, s), run), near = (a, b, e) => Math.abs(a - b) <= e;
let r = read([[0, 700], [1000, 700], [1200, 718], [2200, 718], [2400, 700], [3400, 700]]);
ok(r.hills.length === 2 && r.hills[0].m > 0 && r.hills[1].m < 0, 'one climb and one descent'); ok(near(r.hills[0].m, 18, 1.5) && near(r.hills[0].grade, 9, 1.2), 'height and gradient of the climb');
ok(near(r.up, 18, 2) && near(r.down, 18, 2) && near(r.steepDown, 18, 5), 'totals'); ok(r.flat && near(r.flat.kmh, 9.7, .2), 'the flat of the same session'); ok(Math.min(...r.prof) === 0, 'height is kept relative to the lowest point');
ok(read([[0, 700], [4000, 712]]).hills.length === 0, 'a long gentle rise is not a hill'); ok(read([[0, 700], [1000, 700], [1060, 703.5], [1120, 700], [3000, 700]]).hills.length === 0, 'a bridge is not a hill');
r = read([[0, 700], [800, 700], [950, 712], [995, 712.5], [1145, 725], [2500, 725]]); ok(r.hills.length === 1 && near(r.hills[0].m, 25, 2), 'a landing does not split a hill');
r = read([[0, 700], [800, 700], [950, 712], [1150, 712], [1300, 724], [2500, 724]]); ok(r.hills.length === 2, 'a long flat does');
const g = [[0, 700], [1000, 700], [1200, 718], [3000, 718]]; ok(near(read(g, 2.7, [[420, 90]]).hills[0].m, read(g).hills[0].m, .5), 'a stop on the hill changes nothing');
r = read([[0, 700], [1500, 700], [2000, 722], [2045, 700], [3500, 700]]); ok(r.hills.length === 0 && r.fixed > 0 && r.up < 5, 'a drifting height sensor that snaps back is not a hill');
ok(T(grid(g, 2.7), SP.of('Yoga')) === null, 'no ground for a sport without hills');
const e = grid(g, 2.7); e.E.fill(NaN); ok(T(e, run) === null, 'no elevation, no ground');
if (bad) process.exit(1); console.log(n + ' terrain checks passed');
