import test from 'node:test';
import assert from 'node:assert/strict';
import { cupIn, cupLine, drinkList, findDrinks, groupCups, isDrink, lastCup } from '../docs/drinks.js';
import { habits, lists } from '../docs/intake.js';
import { MEAL_NOTE, readMeals, setLine } from '../docs/mealnote.js';

const LISTS = lists(''), MALT = { name: 'Castle Double Malt', kcal: 45, protein: .2, carbs: 3, fat: 0, portion: 330, liquid: true, each: false, barcode: '' };
const NUT = { ...MALT, name: 'Whole Nut', liquid: false }, POWDER = { ...MALT, name: 'Kit Kat Chocolate Drink', liquid: false, portion: 33, kcal: 431 };
const row = (date, meal, name, details = '', kcal = 100) => ({ date, meal, name, details, from: '', cost: null, kcal, protein: 1, carbs: 1, fat: 1, est: false });
const ctx = (log = []) => ({ mine: [NUT, MALT, POWDER], lists: LISTS, habits: habits(log), recipe: (n) => (n === 'Daiquiri' ? { name: n, v: { kcal: 200, protein: 1, carbs: 20, fat: 0 }, own: false, pot: null } : null) });

test('a cup keeps its milk and sugar in the note, and the next one is made like the last', () => {
  const cup = { milk: 'low fat milk', ml: 50, sugar: 1.5 }, line = cupLine('coffee', cup, LISTS);
  assert.deepEqual([line.name, line.details, line.kcal, line.est], ['Coffee', '50 ml low fat milk, 1.5 tsp sugar', 51, true]);
  const text = setLine(MEAL_NOTE, { date: '2026-12-28', meal: 'drinks', to: line }), [back] = readMeals(text);
  assert.equal(back.meal, 'drinks');
  assert.deepEqual(cupIn(back), { kind: 'coffee', ...cup });
  assert.deepEqual(cupIn(cupLine('tea', { milk: 'full cream milk', ml: 0, sugar: 0 }, LISTS)), { kind: 'tea', milk: 'full cream milk', ml: 0, sugar: 0 });
  const log = [back, { ...back, date: '2026-12-29', details: 'black' }];
  assert.deepEqual([lastCup('coffee', log, '2026-12-28').ml, lastCup('coffee', log, '2026-12-30').ml, lastCup('tea', log, '2026-12-30')], [50, 0, null]);
  assert.equal(cupIn(row('2026-12-28', 'breakfast', 'coffee', '240 g at 1 kcal per 100 g')), null);
});

test('the same cup twice is two rows', () => {
  const on = { date: '2026-12-28', meal: 'drinks', to: cupLine('tea', { milk: 'full cream milk', ml: 30, sugar: 0 }, LISTS) };
  assert.equal(readMeals(setLine(setLine(MEAL_NOTE, { ...on, have: 0 }), { ...on, have: 1 })).length, 2);
});

test('custom cup volume survives the note and changes calories', () => {
  const cup = { milk: 'skim milk', ml: 35, sugar: 1, volume: 500 };
  const to = cupLine('coffee', cup, LISTS);
  const [back] = readMeals(setLine(MEAL_NOTE, { date: '2026-12-28', meal: 'drinks', to }));
  assert.deepEqual(cupIn(back), { kind: 'coffee', ...cup });
  assert.ok(to.kcal > cupLine('coffee', { ...cup, volume: 100 }, LISTS).kcal);
});

test('only matching cups group, with original edit indices', () => {
  const cup = { milk: 'skim milk', ml: 0, sugar: 0 }, tea = cupLine('tea', cup, LISTS);
  const coffee = cupLine('coffee', cup, LISTS), other = { name: 'Water', details: '1 glass' };
  const lines = [tea, coffee, tea, other, other, coffee, tea, cupLine('tea', { ...cup, volume: 350 }, LISTS)];
  assert.deepEqual(groupCups(lines).map(({ i, count }) => [i, count]), [[0, 3], [1, 2], [3, 1], [4, 1], [7, 1]]);
  assert.equal(lines.length, 8);
});

test('the list has what was logged, the drinks of My foods and drink recipes first', () => {
  assert.deepEqual([NUT, MALT, POWDER].map(isDrink), [false, true, true]);
  assert.ok(isDrink({ ...NUT, source: 'Drink label' }));
  const log = [row('2026-12-27', 'lunch', '3 glasses of coke', '', 400), row('2026-12-27', 'drinks', '500 ml Fanta'), row('2026-12-28', 'drinks', 'Coffee', 'black')], c = ctx(log), all = drinkList({ log, recipes: ['Daiquiri'], ctx: c });
  assert.deepEqual(all.mine.map((x) => x.line.name), ['500 ml Fanta', '330 ml Castle Double Malt', '33 g Kit Kat Chocolate Drink', 'Daiquiri']);
  assert.ok(!all.common.some((x) => /fanta/i.test(x.line.name)));
  assert.ok(all.common.length > 30 && all.common.every((x) => x.line.kcal !== null));
  assert.equal(all.common.find((x) => x.line.name === 'Coke').line.kcal, 139); // one can, not the three glasses of that lunch
  const find = (q) => { const f = findDrinks(q, all, c); return [f.typed, f.mine, f.common].map((l) => l.map((x) => x.line.name)); };
  assert.deepEqual(find('malt'), [[], ['330 ml Castle Double Malt'], []]);
  assert.deepEqual(find('500 ml coke')[0], ['500 ml coke']);
  assert.deepEqual(find('kombucha'), [['kombucha'], [], []]);
});
