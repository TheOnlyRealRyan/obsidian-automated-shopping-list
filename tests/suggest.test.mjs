// The points Auto suggest goes by, What fits tonight, the wheels of the roulette and the protein leaderboard
import test from 'node:test';
import assert from 'node:assert/strict';
import { OPTIONS, fillDays, fit, minutesOf, rank, scorer } from '../docs/weights.js';
import { ownTimes } from '../docs/cooks.js';
import { icon, reasons, signed } from '../docs/reasons.js';
import { fitting, verdict } from '../docs/fits.js';
import { leaders } from '../docs/value.js';
import { comfort, suits } from '../docs/roulette.js';

const R = (name, o = {}) => ({ name, tags: ['recipe'], types: [], season: ['summer'], cuisine: '', minutes: 30, madeAt: null, ingredients: '1 thing', ...o });
test.before(() => test.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 28, 12) }));
test.after(() => test.mock.timers.reset());
const days = (...names) => ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day, i) => ({ day, date: ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'][i], name: names[i] ?? '' }));
const BOOK = Array.from({ length: 24 }, (_, i) => R(`Dish ${String.fromCharCode(65 + i)}`, { types: [['chicken', 'beef', 'seafood', 'vegetarian'][i % 4]], ingredients: `1 item${i}`, p: 20 + (i * 7) % 24 }));
const macros = (r) => (r.p ? { kcal: 600, protein: r.p, carbs: 50, fat: 20 } : null);
const often = (o, name, runs = 60) => { let n = 0; for (let i = 0; i < runs; i++) n += fillDays({ recipes: BOOK, days: days(), season: 'summer', luck: Math.random, macros, goal: 30, ...o }).some((p) => p.name === name); return n / runs; };

test('a favourite comes up more often, and the others still do', () => {
  const liked = BOOK.map((r) => (r.name === 'Dish A' ? { ...r, liked: true } : r)); // the least protein of all, so nothing else speaks for it
  assert.ok(often({ recipes: liked }, 'Dish A') > often({ recipes: liked, off: ['favourites'] }, 'Dish A') + .2);
  const seen = new Set(); for (let i = 0; i < 60; i++) for (const p of fillDays({ recipes: liked, days: days(), season: 'summer', luck: Math.random, macros, goal: 30 })) seen.add(p.name);
  assert.ok(seen.size > 14, `${seen.size} different dinners`);
});

test('high protein raises the average of the week without leaving the rest out', () => {
  const mean = (off) => { let sum = 0; for (let i = 0; i < 30; i++) { const o = { recipes: BOOK, days: days(), season: 'summer', luck: Math.random, macros, goal: 36, off }; sum += scorer(o).average(fillDays(o).map((p) => p.name)); } return sum / 30; };
  const on = mean([]), without = mean(['protein']);
  assert.ok(on > without + 1.5, `${on} against ${without}`);
  const low = new Set(); for (let i = 0; i < 40; i++) for (const p of fillDays({ recipes: BOOK, days: days(), season: 'summer', luck: Math.random, macros, goal: 36 })) if (BOOK.find((r) => r.name === p.name).p < 30) low.add(p.name);
  assert.ok(low.size > 0);
});

test('a day that was settled by hand stays, also when it was emptied', () => {
  const out = fillDays({ recipes: BOOK, days: days(), season: 'summer', keep: [{ row: 1, name: 'Dish C' }, { row: 3, name: '' }] });
  assert.deepEqual(out.map((p) => p.row), [0, 2, 4, 5, 6]);
  assert.ok(!out.some((p) => p.name === 'Dish C'));
  assert.equal(new Set(out.map((p) => p.name)).size, 5);
});

test('swipes, scores and the days around count, and an option that is off does not', () => {
  const two = [R('Pie'), R('Tart')], o = { recipes: two, days: days(), names: days().map(() => ''), row: 5, season: 'summer' }, first = (x) => rank({ ...o, ...x })[0].name;
  const swiped = (r) => (r.name === 'Tart' ? { yes: ['Ryan'], no: [], match: false } : null), score = (r) => (r.name === 'Tart' ? { n: 1, of: 2 } : null);
  assert.equal(first({}), 'Pie');
  assert.equal(first({ swiped }), 'Tart');
  assert.equal(first({ swiped, off: ['swipes'] }), 'Pie');
  assert.equal(first({ recipes: [two[1], two[0]], score }), 'Pie');
  assert.equal(first({ recipes: [R('Beef Nachos'), R('Tart')], names: ['Sweet Potato Nachos'], days: days('Sweet Potato Nachos') }), 'Beef Nachos'); // no recipe of that name, so nothing to compare with
  assert.equal(first({ recipes: [R('Beef Nachos'), R('Tart'), R('Sweet Potato Nachos')], names: ['Sweet Potato Nachos', '', '', '', '', '', ''] }), 'Tart');
  const beef = R('Stew', { types: ['beef'] });
  assert.equal(rank({ ...o, recipes: [R('Roast', { types: ['beef'] }), R('Fish', { types: ['seafood'] }), beef], row: 0, edges: ['Stew', undefined] })[0].name, 'Fish');
  assert.equal(OPTIONS.length, new Set(OPTIONS.map(([k]) => k)).size);
});

test('what is left of the day decides what fits', () => {
  const left = { kcal: 700, protein: 45, carbs: null, fat: null }, v = (kcal, protein) => ({ kcal, protein, carbs: 40, fat: 20 });
  assert.equal(fit(v(700, 45), left), 1);
  assert.ok(fit(v(600, 45), left) > fit(v(800, 45), left)); // under is better than over
  assert.ok(fit(v(700, 60), left) === 1 && fit(v(700, 30), left) < 1);
  assert.ok(fit(v(300, 20), { ...left, kcal: -100 }) > fit(v(900, 20), { ...left, kcal: -100 })); // over already: the lightest
  assert.deepEqual([fit(null, left), fit(v(1, 1), null), fit(v(1, 1), { kcal: null, protein: null, carbs: null, fat: null })], [null, null, null]);
  const book = [R('Big', { v: v(1200, 60) }), R('Right', { v: v(680, 44) }), R('Cake', { types: ['dessert'], v: v(700, 45) }), R('Winter', { season: ['winter'], v: v(700, 45) }), R('Unknown')];
  assert.deepEqual(fitting(book, { left, season: 'summer', macros: (r) => r.v ?? null }).map((x) => x.r.name), ['Right', 'Big']);
  assert.equal(verdict(v(680, 44), left), 'right on your kcal, 1 g protein short');
  assert.equal(verdict(v(1200, 60), left), '500 kcal over, reaches your protein');
  const tonight = { date: '2026-12-28', left }, o = { recipes: book, days: days(), names: [], season: 'summer', macros: (r) => r.v ?? null, off: ['protein'] };
  assert.equal(rank({ ...o, row: 0, tonight })[0].name, 'Right');
});

test('the wheels: high protein, light and comfort', () => {
  const pool = Array.from({ length: 20 }, (_, i) => R('D' + i, { v: { kcal: 300 + i * 50, protein: i } })), of = (r) => r.v ?? null, names = (m) => suits(pool, m, of).map((r) => Number(r.name.slice(1))).sort((a, b) => a - b);
  assert.equal(suits(pool, '', of), pool);
  assert.deepEqual(names('protein'), [12, 13, 14, 15, 16, 17, 18, 19]);
  assert.deepEqual(names('light'), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(suits([R('No figures')], 'protein', of), []);
  assert.ok(comfort(R('Beef Stew'), null) > comfort(R('Ceviche'), null));
  assert.ok(comfort(R('Ceviche', { tags: ['Comfort-food'] }), null) > comfort(R('Beef Stew'), null));
});

test('protein per rand, the best first, only dinners with both figures', () => {
  const book = [R('Steak', { v: { protein: 57 }, c: 98 }), R('Schnitzel', { v: { protein: 43 }, c: 28 }), R('Cake', { types: ['dessert'], v: { protein: 90 }, c: 1 }), R('No cost', { v: { protein: 50 } }), R('No macros', { c: 10 })];
  const out = leaders(book, { macros: (r) => r.v ?? null, each: (r) => (r.c ? { n: r.c, own: false } : null) });
  assert.deepEqual(out.map((x) => [x.r.name, x.n.toFixed(1)]), [['Schnitzel', '15.4'], ['Steak', '5.8']]);
});

test('the reasons add up to the points, with what counted against it last', () => {
  const book = [R('Beef Nachos', { ingredients: '200 g halloumi', liked: true, types: ['beef'], cuisine: 'Mexican', minutes: 50, p: 40 }), R('Lamb Nachos', { ingredients: '100 g halloumi', types: ['beef'], cuisine: 'Mexican' }), R('Fish', { types: ['seafood'] })];
  const O = { recipes: book, days: days(), season: 'summer', off: [], goal: 40, macros, luck: () => .5, swiped: () => ({ yes: ['Ryan'], no: ['Micaela'], match: false }), cost: () => 35, score: () => null }, S = scorer(O);
  const names = ['Lamb Nachos', 'Beef Nachos', '', '', '', '', ''], list = reasons(book[0], { row: 1, day: 'Tue', names, O, S, me: 'Ryan', dayOf: () => 'Monday', made: () => 'Not made yet', rand: (n) => 'R' + n }), of = (k) => list.find((x) => x.key === k);
  for (const x of list) { assert.equal(x.n, Math.round(S.parts(book[0], 1, names)[x.key] ?? 0) || 0, x.key); assert.match(icon(x.key), /<path|<circle/); }
  assert.deepEqual([of('variety').n, of('variety').text], [-37, 'Beef the day before too, much like Lamb Nachos and another Mexican dinner']);
  assert.deepEqual([of('swipes').text, of('quick').text, of('season').n, of('shared').text], ['You swiped yes, Micaela swiped not now', '50 min on a weekday', 0, 'Shares halloumi with Monday’s dinner']);
  assert.equal(list[0].key, 'favourites'); assert.ok(list.at(-1).n < 0 && list.findIndex((x) => x.n < 0) > list.findIndex((x) => x.key === 'luck'));
  assert.equal(reasons(book[2], { row: 4, day: 'Fri', names: ['', '', '', '', 'Fish', '', ''], O, S, made: () => '', rand: String }).find((x) => x.key === 'variety').text, 'Different from the rest of the week');
  assert.deepEqual([3, 0, -4].map(signed), ['+3', '0', '−4']);
  for (const [k] of OPTIONS) assert.match(icon(k), /<svg/);
});

test('quick on weekdays goes by the times on your own clock', () => {
  const rows = [[90, 'Curry'], [40, 'Curry'], [30, 'curry'], [35, 'Curry'], [null, 'Soup']].map(([minutes, name]) => ({ name, minutes })), times = ownTimes(rows), took = (r) => times.get(r.name.toLowerCase()) ?? null;
  assert.deepEqual([...times], [['curry', 35]]); // the last three
  const slow = R('Curry', { minutes: 70, time: '1 h 10 min' }), soak = R('Curry', { minutes: 215, time: '35 min plus 3 h marinating' }), soup = R('Soup', { minutes: 20 });
  assert.deepEqual([slow, soak, soup].map((r) => minutesOf(r, { took })), [{ n: 35, own: true }, { n: 215, own: true }, { n: 20, own: false }]);
  const O = { recipes: [slow, soup], days: days(), season: 'summer', took, off: [], macros: () => null, luck: () => 0 }, quick = (o) => scorer(o).parts(slow, 0, ['', '', '', '', '', '', '']).quick;
  assert.deepEqual([quick(O), quick({ ...O, took: undefined })], [4, -25]);
  assert.equal(reasons(slow, { row: 0, day: 'Mon', names: ['Curry', '', '', '', '', '', ''], O, S: scorer(O), made: () => '', rand: String }).find((x) => x.key === 'quick').text, 'Takes you 35 min, quick for a weekday');
});
