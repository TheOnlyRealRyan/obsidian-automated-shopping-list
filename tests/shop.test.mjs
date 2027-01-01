// Extra items, corrected sections and what is in the kitchen, on the shopping list
import test from 'node:test';
import assert from 'node:assert/strict';
import { readTicks } from '../docs/vault.js';
import { byAisle } from '../docs/aisles.js';
import { shopOps, shopItems, readExtras, readExtra, readSections, readMeals, matchMeals } from '../docs/shop.js';
import { whole } from '../docs/shopping.js';
import { lib } from '../docs/vault-scripts.js';

const NOTE = '# Full List\n\n```dataviewjs\nawait dv.view("x");\n```\n\n> [!info]- Shopping state (ticked = already have; managed by the shopping list)\n> - carrot\n';
const run = (text, ...ops) => ops.reduce((t, op) => shopOps[op.do](t, op), text);
const item = (key, name) => ({ key, name, amounts: ['1'], recipes: [{ recipe: 'Stew', days: [] }] });
const planned = [item('carrot', 'Carrots'), item('onion', 'Onions'), item('spring onion', 'Spring onions'), item('butter beans', 'Butter beans'), item('chicken thigh', 'Chicken thighs')];
const by = (shop, kitchen = '') => Object.fromEntries(shopItems(planned, shop, kitchen).map((i) => [i.key, i]));

test('an extra item is added, takes a new amount and goes, without touching the rest of the note', () => {
  const one = run(NOTE, { do: 'extra', item: 'dishwashing liquid', on: true }, { do: 'extra', item: 'milk', on: true });
  assert.ok(one.startsWith(NOTE));
  assert.deepEqual(readExtras(run(one, { do: 'extra', item: '2 l milk', on: true })).map((x) => [x.name, x.amount]), [['Dishwashing liquid', ''], ['Milk', '2 l']]);
  assert.deepEqual([...readTicks(one)], ['carrot']);
  assert.equal(by(one).milk.aisle, 'Dairy and eggs');
  assert.equal(run(one, { do: 'extra', item: 'milk', on: false }, { do: 'extra', item: 'dishwashing liquid', on: false }).trimEnd(), NOTE.trimEnd());
  assert.equal(readExtra('2x sponges').amount, '2');
  assert.equal(readExtra('7up').name, '7up');
});

test('Windows line ends stay, and a hand-written task counts as an extra item', () => {
  const t = run(NOTE.replace(/\n/g, '\r\n') + '\r\n> [!info] Extra shopping items\r\n> - [ ] milk\r\n', { do: 'extra', item: 'tea', on: true });
  assert.ok(!/[^\r]\n/.test(t));
  assert.deepEqual(readExtras(t).map((x) => x.key), ['milk', 'tea']);
});

test('an extra item that a dinner also needs is one line', () => {
  const o = by(run(NOTE, { do: 'extra', item: '3 onions', on: true }));
  assert.deepEqual([o.onion.amounts, o.onion.extra, o.onions], [['1', '3'], '3 onions', undefined]);
});

test('what is in the kitchen is ticked, lookalikes are not, and unticking lasts until the reset', () => {
  const kitchen = '# In the kitchen\n- onion\n- butter\n- chicken\n';
  const s = by(NOTE, kitchen);
  assert.deepEqual(Object.values(s).filter((i) => i.kitchen).map((i) => i.key), ['chicken thigh', 'onion']);
  assert.ok(s.carrot.have && !s.carrot.kitchen);
  const need = run(NOTE, { do: 'need', item: 'onion', on: true });
  assert.equal(by(need, kitchen).onion.have, false);
  assert.equal(by(run(need, { do: 'tick', item: 'onion', on: true }), kitchen).onion.have, true);
  assert.equal(by(run(need, { do: 'untick' }), kitchen).onion.kitchen, true);
  assert.equal(by(run(NOTE, { do: 'extra', item: 'onions', on: true }), kitchen).onion.have, false);
});

test('a moved item is remembered, and a reset keeps sections and the extra items not bought yet', () => {
  const t = run(NOTE, { do: 'section', item: 'onion', to: 'Pantry' }, { do: 'extra', item: 'milk', on: true }, { do: 'extra', item: 'tea', on: true }, { do: 'tick', item: 'milk', on: true });
  assert.equal(byAisle(shopItems(planned, t, '')).find(([a]) => a === 'Pantry')[1].some((i) => i.key === 'onion'), true);
  const after = run(t, { do: 'untick', extras: ['milk'] });
  assert.deepEqual([readExtras(after).map((x) => x.key), [...readTicks(after)], [...readSections(after)]], [['tea'], [], [['onion', 'Pantry']]]);
  assert.equal(readSections(run(after, { do: 'section', item: 'onion', to: '' })).size, 0);
});

test('meals go on the list and off it, and remember what was bought for them', () => {
  const list = (o) => ({ do: 'list', ...o }), stew = '2026-12-28 dinner: Stew', oats = '2026-12-29 breakfast Ryan: Oats';
  const on = run(NOTE, list({ add: [oats, stew] }));
  assert.ok(on.startsWith(NOTE));
  assert.deepEqual(readMeals(on).map((m) => [m.date, m.meal, m.who, m.name]), [['2026-12-28', 'dinner', '', 'Stew'], ['2026-12-29', 'breakfast', 'Ryan', 'Oats']]);
  assert.equal(run(on, list({ add: [stew] })), on); // twice is once
  const bought = run(on, list({ got: [[stew, 'carrot'], [stew, 'onion']], untick: ['carrot'] }));
  assert.deepEqual([[...readMeals(bought)[0].got], [...readTicks(bought)]], [['carrot', 'onion'], []]);
  assert.equal(run(bought, list({ notgot: [[stew, 'carrot'], [stew, 'onion']], tick: ['carrot'] })), on); // Undo
  assert.equal(run(on, list({ drop: [oats, stew] })).trimEnd(), NOTE.trimEnd());
  const crlf = run(NOTE.replace(/\n/g, '\r\n'), list({ add: [stew] }));
  assert.ok(!/[^\r]\n/.test(crlf) && readMeals(crlf).length === 1);
});

test('a planned meal moved to another day is still on the list, and one planned twice is two', () => {
  const m = (date, name, who = '') => ({ date, meal: 'dinner', who, name }), listed = readMeals(run(NOTE, { do: 'list', add: ['2026-12-28 dinner: Stew', '2026-12-30 dinner: Soup'] }));
  const a = m('2026-12-29', 'Stew'), b = m('2027-01-05', 'Stew'), c = m('2026-12-29', 'Soup', 'Ryan');
  const { found, rest } = matchMeals([a, b, c], listed);
  const any = readMeals(run(NOTE, { do: 'list', add: ['2026-12-28 recipe: Stew'] }));
  assert.deepEqual([...matchMeals([a, b], any).found.keys()], [a]);
  assert.deepEqual([found.has(a), found.has(b), found.has(c), rest.map((x) => x.name)], [true, false, false, ['Soup']]);
});

test('counted items are rounded up after adding up, weights are not', () => {
  const entry = (l, n) => lib.parseItems(l, {}).map((i) => ({ ...i, qty: i.qty * n, recipe: 'Stew', day: '' })), amounts = (...e) => lib.aggregate(whole(e.flat())).map((i) => i.amounts.join());
  assert.deepEqual(amounts(entry('2 carrots', .3), entry('2 carrots', .3)), ['2']);
  assert.deepEqual(amounts(entry('3 carrots', 1 / 3), entry('6 carrots', 1 / 3)), ['3']);
  assert.deepEqual(amounts(entry('500 g beef mince', .5)), ['250 g']);
});

test('a swipe takes an item off when it is far or fast, not when a finger shakes', async () => {
  const { takesOff } = await import('../docs/swipeoff.js');
  assert.deepEqual([takesOff(150, 340, 900), takesOff(-150, 340, 900), takesOff(60, 340, 80), takesOff(60, 340, 600), takesOff(20, 340, 10)], [true, true, true, false, false]);
});
