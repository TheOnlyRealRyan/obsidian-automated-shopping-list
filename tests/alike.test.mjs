// Foods that may be the same as one in My foods
import test from 'node:test';
import assert from 'node:assert/strict';
import { alike, likeness } from '../docs/alike.js';

const foods = ['Cadbury Wholenut Chocolate Slab', 'Cadbury Dairy Milk', 'Jungle Oats', 'Simba Chips Salt & Vinegar', 'Full Cream Milk', 'Koo Baked Beans'].map((name) => ({ name }));
const names = (n) => alike(n, foods).map((f) => f.name);

test('the same food under another name is found', () => {
  for (const n of ['Cadbury wholenut chocolate', 'cadbury whole nut', 'Cadbury Whole Nut Chocolate Slab 80g', 'Cadburry Wholenut Choclate', 'CADBURY WHOLENUT CHOCOLATE SLAB']) assert.equal(names(n)[0], 'Cadbury Wholenut Chocolate Slab', n);
  assert.deepEqual(names('Jungle Oats 1kg'), ['Jungle Oats']);
  assert.deepEqual(names('Koo Baked Beans in Tomato Sauce'), ['Koo Baked Beans']);
});

test('words in another order, and words that say little', () => {
  const mine = [{ name: 'Cadbury Slab Whole Nut' }, { name: 'Nestlé Kit Kat Chocolate Drink' }];
  for (const n of ['cadbury wholenut chocolate', 'Cadbury Wholenut Chocolate Slab', 'Wholenut Cadbury', 'Cadbury Dairy Milk Whole Nut']) assert.deepEqual(alike(n, mine).map((f) => f.name), ['Cadbury Slab Whole Nut'], n);
  assert.deepEqual(alike('Kit Kat drink', mine).map((f) => f.name), ['Nestlé Kit Kat Chocolate Drink']);
  for (const n of ['Cadbury Slab', 'Cadbury Top Deck Slab', 'Chocolate drink', 'Milo']) assert.deepEqual(alike(n, mine), [], n);
});

test('another food is not', () => {
  for (const n of ['', 'Milk', 'Cadbury', 'Chocolate', 'Cadbury Crunchie', 'Simba Chips Cheese & Onion', 'Low Fat Yoghurt', 'Oat Milk', 'Rice']) assert.deepEqual(names(n), [], n);
  assert.equal(likeness('', 'x'), 0);
});
