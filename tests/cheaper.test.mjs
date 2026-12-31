// Cheaper on a recipe, typed and published prices, and Better prices
import test from 'node:test';
import assert from 'node:assert/strict';
import { savings } from '../docs/cheaper.js';
import { bestOf } from '../docs/better.js';
import { estimate, priceOf } from '../docs/costs.js';
import { PUBLISHED, SOURCES, better, rates, typed } from '../docs/pricebook.js';
import { PRICE_NOTE, packOf, randOf, readPrices, setPrice } from '../docs/pricenote.js';

const find = (lines, o = {}) => savings(lines, { cost: estimate, ...o });

test('a cheaper swap keeps the amount and says what it saves', () => {
  const [s] = find(['600 g (2) ribeye steaks, 2.5 cm thick']);
  assert.match(s.to, /^600 g .*rump steak$/);
  assert.equal(s.was - s.now, (priceOf('ribeye steak').rate - priceOf('rump steak').rate) * .6);
  assert.equal(find(['30 ml (2 tbsp) olive oil'])[0].to, '30 ml (2 tbsp) sunflower oil');
  assert.equal(find(['1 red pepper, sliced'])[0].to, '1 green pepper');
  assert.equal(find(['10 g fresh basil leaves'])[0].to, '2½ tsp dried basil');
  assert.match(find(['4 chicken breast fillets'])[0].to, /^1200 g frozen chicken portions$/);
});

test('no swap where it would spoil the dish, save too little or not suit someone', () => {
  assert.deepEqual(find(['250 ml fresh cream'], { dessert: true }), []);
  assert.deepEqual(find(['500 g beef mince'], { name: 'Burgers' }), []);
  assert.deepEqual(find(['500 g chicken breast fillets, diced']), []);
  assert.deepEqual(find(['5 ml olive oil', '# Sauce', '', 'salt and pepper']), []);
  assert.deepEqual(find(['50 g butter'], { suits: (l) => !/margarine/.test(l) }), []);
  assert.ok(find(['500 g beef mince'])[0].off, 'one that changes the dish waits to be chosen');
});

test('the note Grocery Prices: one row for each item in each shop', () => {
  const to = (rand, date = '2026-12-31') => ({ rand, pack: '1 kg', date, note: 'special | loose' });
  let t = setPrice(PRICE_NOTE, { item: 'Rump steak', shop: 'Checkers', to: to(180) });
  t = setPrice(t, { item: 'rump steak', shop: 'Spar', to: to(150) });
  t = setPrice(t, { item: 'rump steak', shop: 'checkers', to: to(170) });
  assert.deepEqual(readPrices(t).map((p) => [p.item, p.rand, p.grams, p.note]), [['rump steak', 150, 1000, 'special | loose'], ['rump steak', 170, 1000, 'special | loose']]);
  t = setPrice(t, { item: 'rump steak', shop: 'Spar' });
  assert.equal(readPrices(t).length, 1);
  assert.equal(readPrices('').length, 0);
});

test('prices and packs as people type them', () => {
  assert.deepEqual(['R89.99', '89,99', '1 250', '', 'free', '0'].map(randOf), [89.99, 89.99, 1250, null, null, null]);
  assert.deepEqual(['1 kg', '6 x 400 g', '1.5l', '4 each', 'each', 'bag'].map(packOf), [{ grams: 1000 }, { grams: 2400 }, { grams: 1500 }, { count: 4 }, { count: 1 }, null]);
});

test('a typed price goes before the list until it is old, and the cheapest shop comes first', () => {
  const rows = [{ item: 'rump steaks', shop: 'Checkers', rand: 160, grams: 1000, pack: '1 kg', date: '2026-12-30' }, { item: 'rump steak', shop: 'Spar', rand: 140, grams: 1000, pack: '1 kg', date: '2026-12-29' }, { item: 'rump steak', shop: 'Makro', rand: 90, grams: 1000, pack: '1 kg', date: '2026-01-01' }];
  const list = typed(rows, priceOf, '2026-12-31'), paid = rates(list);
  assert.equal(paid.get('rump steak'), 140);
  assert.equal(estimate('1 kg rump steak', paid).total, 140);
  const b = better(priceOf('rump steak'), list);
  assert.equal(b.usual, 160); assert.deepEqual(b.options.map((o) => o.where), ['Spar']);
  const [best] = bestOf(['500 g rump steak'], { work: (l) => estimate(l, paid), typed: list });
  assert.equal(best.save, 10);
});

test('every published price is for something in the list, and close to it', () => {
  for (const p of PUBLISHED) { const known = priceOf(p.item); assert.equal(known?.name, p.item); assert.ok(p.rate > known.rate / 3 && p.rate < known.rate * 3, `${p.item}: ${p.rate}`); }
  assert.ok(SOURCES.length && PUBLISHED.every((p) => p.source));
});
