// The cost estimates: matching an ingredient to a price, amounts to rand, and a cost typed in the note
import test from 'node:test';
import assert from 'node:assert/strict';
import { estimate, noteCost, ownCost, people, priceOf, round } from '../docs/costs.js';
import { getProp, setProp } from '../docs/vault.js';

const total = (t) => Math.round(estimate(t).total * 100) / 100;

test('an ingredient finds its price, also under a longer name', () => {
  assert.equal(priceOf('beef mince').name, 'beef mince');
  assert.equal(priceOf('smoked streaky bacon').name, 'bacon');
  assert.equal(priceOf('sweet potatoes').name, 'sweet potato');
  assert.equal(priceOf('tomato soup'), null);
  assert.equal(priceOf('unicorn'), null);
});

test('amounts become rand', () => {
  assert.equal(total('500 g beef mince'), total('0.5 kg beef mince'));
  assert.equal(total('500 g beef mince'), priceOf('beef mince').rate / 2);
  assert.equal(total('2 onions'), 2 * total('1 onion'));
  assert.ok(total('2 garlic cloves') < 3);
  assert.equal(total('# Sauce\n250 ml water'), 0);
  assert.ok(total('salt and pepper, to taste') < 1);
  assert.deepEqual(estimate('1 unicorn\n1 egg').unknown, ['unicorn']);
});

test('a typed cost counts, a kept estimate does not', () => {
  const note = (v) => setProp('---\ntags:\n  - recipe\ncost:\n---\n', 'cost', v);
  assert.equal(ownCost(note('R180')), 180);
  assert.equal(ownCost(note('1 250,50')), 1250.5);
  for (const v of ['', '~R185', 'cheap']) assert.equal(ownCost(note(v)), null, v);
  assert.equal(getProp(note('~R185'), 'cost'), '~R185');
  assert.match(noteCost('1 kg beef mince'), /^~R\d+$/);
  assert.equal(noteCost(''), '');
  assert.deepEqual([round(7.4), round(187)], [7, 185]);
});

test('servings that count people', () => assert.deepEqual(['4', 'Serves 16', 'Makes 20 balls', ''].map(people), [4, 16, null, null]));
