/* Checks of the recap and the patterns behind it, on invented logs. Run: node tools/test_prose.js */
'use strict';
const P = require('../prose.js'); let n = 0, bad = 0;
const ok = (c, t) => { n++; if (!c){ bad++; console.log('FAILED: ' + t); } };
const day = (d, k) => new Date(Date.parse(d + 'T00:00:00Z') + k * 864e5).toISOString().slice(0, 10);
const W = k => ({a: {one: 'ride', many: 'rides', ger: 'riding'}, b: {one: 'row', many: 'rows', ger: 'rowing'}})[k];
/* weeks: strings of seven letters, Monday first; '.' is a day off. 2025-01-06 is a Monday */
const log = (...weeks) => weeks.flatMap((w, i) => w.split('').map((c, j) => c === '.' ? null : {date: day('2025-01-06', i * 7 + j), kind: c.toLowerCase(), type: c, size: c === 'A' ? 50 : 30, main: c.toLowerCase() !== 'x'})).filter(Boolean);
const last = (weeks, j) => day('2025-01-06', (weeks - 1) * 7 + j);
const write = (S, end, f, o) => P.write(S.filter(s => s.date <= end), Object.assign({end, words: W, md: d => d, facts: Object.assign({next: day(end, 1), when: 'Tomorrow', newBlock: true, unit: () => ({name: 'km', step: 1})}, f)}, o));
const week = 'ab.ab.a', six = Array(6).fill(week);
let r = write(log(...six), last(6, 5)); ok(/Sunday: your last five Sundays each had a ride/.test(r.next), 'a weekday pattern is counted'); ok(r.options[0][0] === 'Maintain' && /Sundays/.test(r.options[0][1]), 'options come from the same weekday');
r = write(log(...six, 'ab.ab.b'), last(7, 6)); ok(/^Wildcard: a Sunday row\. Your last six Sundays each had a ride\.$/.test(r.recap[0]), 'a change once is a wildcard');
r = write(log(...six, 'ab.ab.b', 'ab.ab.b'), last(8, 6)); ok(/^Second Sunday row in a row, after six Sundays of riding\.$/.test(r.recap[0]), 'the same change twice is named as such');
ok(write(log(...six, 'ab.a..a'), last(7, 4)).recap[0].includes('so this is a change'), 'a day off where there is usually a session is told plainly');
r = write(log('aaa.a.a', 'aaa.a.a', 'aaa.a.a', 'aaa.a.a', 'aaa.a.a', 'aaa'), last(6, 2)); ok(/three days of riding in a row, a day off came next/.test(r.next) || /were days off/.test(r.next), 'the day before rest is announced'); ok(r.options.length === 0, 'no suggestions for a day that is usually off');
r = write(log('a.a.a.a', 'a.a.a.a', 'a.a.a.a', 'a.a.a.a', 'a.a.a.a', 'aaaaa'), last(6, 4)); ok(/Six days of riding in a row, your longest stretch in this log/.test(r.recap.join(' ')), 'a long stretch is named');
r = write(log(...six, '.......'), last(7, 3)); ok(r.rest && /^Four days off in a row\.$/.test(r.recap[0]), 'days off are counted, not judged'); ok(write(log(...six, '.......', '.......'), last(8, 5)) === null, 'a long break is left alone');
r = write(log(...Array(9).fill(week), 'ax'), last(10, 1)); ok(/^X, on a day without riding or rowing/.test(r.recap[0]), 'an activity that is not a main one is still named');
ok(write(log('a..b.a.', '.ab..b.', 'b..a..a'), last(3, 6)).next === '', 'nothing is claimed without a pattern');
ok(write(log(...six), last(6, 5), {injury: true}).options.every(o => o[0] !== 'Improve') && write(log(...six), last(6, 5), {load: 1.5}).options.every(o => o[0] !== 'Improve'), 'no push while injured or already loaded');
ok(!P.reader(log(...six), {end: last(6, 5), reset: last(5, 0)}).expect(last(6, 6)).length, 'patterns never reach behind a reset');
const ch = S => P.reader(S, {end: S[S.length - 1].date}).changed(S[S.length - 1].date);
ok(ch(log(...Array(6).fill(week), ...Array(4).fill('.a.b.ab'))).p <= .02, 'four weeks of a new routine are noticed'); ok(ch(log(...Array(10).fill(week))).p > .02, 'the same routine is not'); ok(ch(log(...Array(9).fill(week), '.a.b.ab')).p > .02, 'one odd week is not');
const say = []; for (const S of [log(...six), log(...six, 'ab.ab.b'), log(...six, '..aaaaa'), log(...six, '.......')]) for (let i = 30; i < 49; i++){ const x = write(S, day('2025-01-06', i)); if (x) say.push(JSON.stringify(x)); }
ok(!/miss|fail|broke|only |behind|should|skip|lost|worse|great|nice|keep it up|!/i.test(say.join(' ')), 'no scolding and no praise'); ok(JSON.stringify(write(log(...six), last(6, 5))) === JSON.stringify(write(log(...six), last(6, 5))), 'the same log gives the same words');
if (bad) process.exit(1); console.log(n + ' prose checks passed');
