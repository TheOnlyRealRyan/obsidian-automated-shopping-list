// Extra items, corrected sections and what is in the kitchen, on the shopping list
import test from 'node:test';
import assert from 'node:assert/strict';
import { readTicks } from '../docs/vault.js';
import { byAisle } from '../docs/aisles.js';
import { shopOps, shopItems, readExtras, readExtra, readSections } from '../docs/shop.js';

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
