// Dinners without a recipe, breakfast and lunch: the note, the macros, and what counts for a day
import test from 'node:test';
import assert from 'node:assert/strict';
import { MEAL_NOTE, numberOf, readMeals, setMeal, swapMeals } from '../docs/mealnote.js';
import { dinnersOn, foods, isSold, settle, weigh } from '../docs/meals.js';
import { energyShare, spread, total } from '../docs/tally.js';
import { factsOf } from '../docs/facts.js';
import { world } from './sync.test.mjs';

const settled = async (s) => { while (s.busy) await s.busy.catch(() => {}); };
const TAKE = { name: 'Takeaways', from: 'Pizza | Co', details: '2 large pizzas', cost: 240, kcal: 900, protein: 40, carbs: 100, fat: 35, est: false };
const EGGS = { name: '2 eggs', from: '', details: '', cost: null, kcal: 140, protein: 13, carbs: 1, fat: 10, est: true };

test('the note: one row for each date and meal, in order, and columns of your own stay', () => {
  let t = setMeal(MEAL_NOTE, { date: '2026-12-28', meal: 'dinner', to: TAKE });
  t = setMeal(t, { date: '2026-12-28', meal: 'breakfast', to: EGGS });
  assert.deepEqual(readMeals(t), [{ date: '2026-12-28', meal: 'breakfast', ...EGGS }, { date: '2026-12-28', meal: 'dinner', ...TAKE }]);
  assert.match(t, /~140/);
  assert.equal(readMeals(setMeal(t, { date: '2026-12-28', meal: 'dinner', to: { ...TAKE, cost: null } })).length, 2);
  assert.equal(readMeals(setMeal(t, { date: '2026-12-28', meal: 'dinner', to: null })).length, 1);
  const mine = 'Mine\n\n| Mood | Meal | Date | What | kcal |\n| --- | --- | --- | --- | --- |\n| good | Lunch | 2026-12-27 | [[Food/Lasagna\\|Ours]] | 1 200 |\n\nafter\n';
  assert.deepEqual([readMeals(mine)[0].name, readMeals(mine)[0].kcal], ['Ours', 1200]);
  const changed = setMeal(mine, { date: '2026-12-27', meal: 'lunch', to: { ...EGGS, kcal: 300 } });
  assert.match(changed, /\| good +\| Lunch \| 2026-12-27 \| 2 eggs \| ~300 +\|\n\nafter/);
  assert.equal(setMeal(mine, { date: '2026-01-01', meal: 'lunch', to: null }), mine);
  assert.equal(readMeals(setMeal('Only words', { date: '2026-12-27', meal: 'lunch', to: EGGS })).length, 1);
  assert.deepEqual(['R1 240', '~640', '38 g', '12,5', ''].map(numberOf), [1240, 640, 38, 12.5, null]);
});

test('details go along when two days trade dinners, and back again', () => {
  const t = setMeal(MEAL_NOTE, { date: '2026-12-28', meal: 'dinner', to: TAKE }), swap = { date: '2026-12-28', date2: '2026-12-30' };
  assert.deepEqual(readMeals(swapMeals(t, swap)).map((m) => [m.date, m.from]), [['2026-12-30', 'Pizza | Co']]);
  assert.deepEqual(readMeals(swapMeals(swapMeals(t, swap), swap)), readMeals(t));
});

test('amounts give an estimate, and anything unknown gives none', () => {
  const list = foods('');
  assert.deepEqual(weigh('2 eggs, 1 slice toast and 10 g butter', list).v, { kcal: 300, protein: 15, carbs: 17, fat: 19 });
  assert.equal(weigh('200 g cooked rice', list).v.kcal, 260);
  assert.equal(weigh('a banana', list).v.kcal, 110);
  assert.deepEqual([weigh('2 eggs with milk', list).v, weigh('2 eggs with milk', list).loose], [null, ['milk']]);
  assert.deepEqual(weigh('1 dragon', list).unknown, ['dragon']);
  assert.equal(weigh('', list).v, null);
  assert.equal(weigh('1 slice toast', foods('| Ingredient | kcal | Protein | Carbs | Fat | Weights |\n| --- | --- | --- | --- | --- | --- |\n| toast | 1000 | 0 | 0 | 0 | slice 30 |')).v.kcal, 300);
});

test('typed macros win over the suggestion', () => {
  const s = { kcal: 300, protein: 20, carbs: 30, fat: 10, est: true };
  assert.deepEqual(settle({}, s), s);
  assert.deepEqual(settle({}, { ...s, est: false }), { ...s, est: false });
  assert.deepEqual(settle({ kcal: '500' }, null), { kcal: 500, protein: null, carbs: null, fat: null, est: false });
  assert.deepEqual(settle({ protein: '10', carbs: '10', fat: '10' }, null), { kcal: 170, protein: 10, carbs: 10, fat: 10, est: false });
  assert.ok(settle({ protein: '10' }, null).wrong);
  assert.ok(settle({ kcal: 'lots' }, null).wrong);
  assert.deepEqual(settle({}, null), { kcal: null, protein: null, carbs: null, fat: null, est: false });
});

test('what counts as the dinner of a day', () => {
  const o = { cooked: [{ name: 'Soup', day: '2026-12-26' }], plan: [{ date: '2026-12-25', name: 'Lasagna' }, { date: '2026-12-26', name: 'Takeaways' }, { date: '2026-12-27', name: 'Lasagna' }, { date: '2026-12-28', name: 'Takeaways' }], weeks: { days: new Map([['2026-12-20', { name: 'Leftovers', said: '' }], ['2026-12-19', { name: 'Braai', said: 'no' }]]) }, isRecipe: (n) => n === 'Lasagna', today: '2026-12-27' };
  assert.deepEqual(dinnersOn('2026-12-25', o), []); // nobody said that it was cooked
  assert.deepEqual(dinnersOn('2026-12-26', o), [{ name: 'Soup', planned: false }, { name: 'Takeaways', planned: false }]);
  assert.deepEqual(dinnersOn('2026-12-27', o), [{ name: 'Lasagna', planned: true }]);
  assert.deepEqual(dinnersOn('2026-12-28', o), [{ name: 'Takeaways', planned: true }]);
  assert.deepEqual([dinnersOn('2026-12-20', o).length, dinnersOn('2026-12-19', o).length], [1, 0]);
  assert.deepEqual(['takeaways', 'Eating out', 'Leftovers'].map(isSold), [true, true, false]);
});

test('sums for days and months', () => {
  const v = (kcal) => ({ kcal, protein: 10, carbs: null, fat: 10, own: true }), list = [{ date: '2026-11-30', meal: 'lunch', v: v(400) }, { date: '2026-12-01', meal: 'dinner', v: v(600) }, { date: '2026-12-03', meal: 'dinner', v: v(800) }, { date: '2026-12-03', meal: 'lunch', v: null }];
  assert.deepEqual(total([v(1), v(2)]), { kcal: 3, protein: 20, carbs: null, fat: 20, own: true });
  assert.deepEqual(spread(list, { from: '2026-11-30', to: '2026-12-03' }).map((d) => d.meals.dinner.kcal), [0, 600, 0, 800]);
  assert.deepEqual(spread(list, { from: '2026-11-30', to: '2026-12-03', months: true }).map((m) => [m.label, m.meals.lunch.kcal, m.meals.dinner.kcal]), [['Nov', 400, 0], ['Dec', 0, 700]]);
  assert.deepEqual(energyShare({ protein: 25, carbs: 25, fat: 0 }), { protein: 50, carbs: 50, fat: 0 });
  assert.deepEqual(energyShare({ protein: 0, carbs: 0, fat: 0 }), { protein: 0, carbs: 0, fat: 0 });
});

test('the week in numbers counts a dinner without a recipe once it has details', () => {
  const { rows, left } = factsOf([{ date: 'a', name: 'Takeaways', r: null, cost: { n: 240, own: true }, food: { kcal: 900, protein: 40, own: true } }, { date: 'b', name: 'Leftovers', r: null, cost: null, food: null }], { days: 7, rand: (n) => 'R' + n });
  assert.deepEqual([rows.find((r) => r.label === 'Cost').value, rows.find((r) => r.label === 'Protein a serving').value, left], ['R240', '40 g', ['Leftovers']]);
});

test('meals reach their own note in Drive, and wait for a script that does not know it', async () => {
  const w = world(), s = await w.browser(), op = { doc: 'meals', do: 'meal', date: '2026-12-28', meal: 'dinner', to: TAKE };
  s.add(op); await settled(s);
  assert.equal(readMeals(w.obsidian.text('Meals'))[0].cost, 240);
  s.own = 'abby'; s.add(op); await settled(s);
  assert.equal(readMeals(w.obsidian.text('Meals Abby')).length, 1);
  s.own = ''; s.change((x) => { x.kinds = x.kinds.filter((k) => k !== 'meals'); }); s.add({ ...op, to: null });
  assert.deepEqual([s.held, readMeals(s.view().meals).length], [1, 0]);
});

test('a meal with only its kcal leaves the other figures open', async () => {
  const { total, average } = await import('../docs/tally.js');
  const ribs = { kcal: 1100, protein: null, carbs: null, fat: null, own: true }, soup = { kcal: 500, protein: 30, carbs: 50, fat: 20, own: false };
  assert.equal(total([ribs]).protein, null);
  assert.equal(total([ribs, soup]).protein, 30);
  const list = [{ date: '2026-12-25', v: ribs }, { date: '2026-12-26', v: soup }];
  assert.equal(average(list, 'kcal', true), 800);
  assert.equal(average(list, 'protein', true), 30);
  assert.equal(average([list[0]], 'fat', false), null);
});

test('my dinner is a row of its own, beside the dinner of the plan', async () => {
  const { scaled, servingsOf } = await import('../docs/meals.js');
  const put = (text, meal, to) => setMeal(text, { date: '2026-12-28', meal, to }), mine = { name: 'Lasagna', from: '', details: '1.5 servings', cost: null, kcal: 900, protein: 45, carbs: 80, fat: 40, est: true };
  const both = put(put('', 'my dinner', mine), 'dinner', TAKE), list = readMeals(both);
  assert.deepEqual(list.map((m) => m.meal), ['dinner', 'my dinner']);
  assert.equal(servingsOf(list[1]), 1.5);
  assert.deepEqual(readMeals(put(both, 'my dinner', null)), [list[0]]);
  assert.deepEqual(readMeals(swapMeals(both, { date: '2026-12-28', date2: '2026-12-30' })).map((m) => [m.date, m.meal]), [['2026-12-28', 'my dinner'], ['2026-12-30', 'dinner']]);
  assert.deepEqual(scaled({ kcal: 600, protein: 30, carbs: null, fat: 27, own: false }, 1.5), { kcal: 900, protein: 45, carbs: null, fat: 41, own: false });
});

test('a dinner that Ryan sets to takeaways leaves out the soup that was cooked that day', async () => {
  const { partsOf } = await import('../docs/meals.js');
  const day = [{ name: 'Chicken Noodle Soup' }, { name: 'Takeaways' }], names = (name) => partsOf(name, day).map((d) => d.name);
  assert.deepEqual(names('Takeaways'), ['Takeaways']);
  assert.deepEqual(names('Chicken Noodle Soup and Takeaways'), ['Chicken Noodle Soup', 'Takeaways']);
  assert.deepEqual(names('Pizza'), ['Takeaways']);
  assert.deepEqual(partsOf('Pizza', [day[0]]), []);
});

test('the history lists every dinner, the latest first, and finds one', async () => {
  const { dinnerLog, matching } = await import('../docs/pastlog.js');
  const list = dinnerLog([{ date: '2026-12-21', name: 'Big Mac Bowl', e: null }, { date: '2026-12-27', name: 'Takeaways', e: { from: 'Pedros', details: 'Chicken burger' } }], [{ day: '2026-12-21', time: '18:00', name: 'big mac bowl', score: 4 }]);
  assert.deepEqual(list.map((x) => [x.name, x.cooks.length]), [['Takeaways', 0], ['Big Mac Bowl', 1]]);
  const names = (q) => matching(list, q).map((x) => x.name);
  assert.deepEqual([names(''), names('pedros'), names('21 december'), names('soup')], [['Takeaways', 'Big Mac Bowl'], ['Takeaways'], ['Big Mac Bowl'], []]);
});
