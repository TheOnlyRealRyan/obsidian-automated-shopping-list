// What the till asks for whole packs, corrected pack sizes, and the food budget of the month
import test from 'node:test';
import assert from 'node:assert/strict';
import { PRICES } from '../docs/prices.js';
import { needsOf } from '../docs/costs.js';
import { PACKS, fill, freshRest, packsText, readPacks, readSizes, setPack, till } from '../docs/packs.js';
import { PRICE_NOTE, readPrices, setPrice } from '../docs/pricenote.js';
import { rates, typed } from '../docs/pricebook.js';
import { priceOf } from '../docs/costs.js';
import { PEOPLE, readBudget, readPeople, setBudget, setFavourite } from '../docs/people.js';
import { endOf, monthOf, sumsOf, tightOf } from '../docs/budget.js';
import { scorer } from '../docs/weights.js';
import { lib } from '../docs/vault-scripts.js';

const items = (text, more) => text.split('\n').flatMap((l) => lib.parseItems(l, {})).map((i) => ({ ...i, more }));
const sum = (text, o) => till(needsOf(items(text), o).needs);
const size = (grams) => ({ grams, text: grams + ' g' });

test('every item with a price has a pack size that can be read, once', () => {
  const rows = PACKS.split('\n').filter((l) => l.includes('|')).map((l) => l.split('|').map((s) => s.trim())), names = rows.flatMap(([, n]) => n.split(',').map((s) => s.trim()));
  assert.deepEqual(names.toSorted(), PRICES.split('\n').filter((l) => l.includes('|')).map((l) => l.split('|')[0].trim()).sort());
  for (const [sizes] of rows) assert.ok(readSizes(sizes), sizes);
});

test('the packs leave as little as possible, and a spoon too much does not need another one', () => {
  const buy = (need, ...sizes) => { const f = fill(need, sizes.map(size)); return [f.grams, packsText(f.packs)]; };
  assert.deepEqual(buy(100, 250, 500), [250, '250 g']);
  assert.deepEqual(buy(500, 250, 500), [500, '500 g']);
  assert.deepEqual(buy(700, 250, 500), [750, '500 g + 250 g']);
  assert.deepEqual(buy(255, 250), [250, '250 g']);
  assert.deepEqual(buy(900, 400), [1200, '3 x 400 g']);
  assert.deepEqual(fill(130, []), { grams: 130, packs: [] });
});

test('the till counts the whole pack, the meals only what they use, and two recipes share one', () => {
  const cream = sum('100 ml fresh cream'), both = sum('100 ml fresh cream\n100 ml fresh cream'), rate = priceOf('fresh cream').rate;
  assert.equal(Math.round(cream.pay), Math.round(rate / 4));
  assert.equal(Math.round(cream.used), Math.round(rate / 10));
  assert.equal(both.pay, cream.pay);
  assert.equal(sum('3 eggs').items[0].packs[0].size.count, 6);
  const hand = till(needsOf(items('2 milk', true)).needs); // typed in: two packs, and no meal uses them
  assert.deepEqual([hand.items[0].buy, hand.used], [2000, 0]);
  assert.deepEqual(needsOf(items('1 unicorn')).unknown, ['unicorn']);
});

test('a typed price brings its own pack, and a corrected size goes before it', () => {
  const note = setPrice(PRICE_NOTE, { item: 'fresh cream', shop: 'Checkers', to: { rand: 35, pack: '300 ml', date: '2026-12-30', note: '' } }), list = typed(readPrices(note), priceOf, '2026-12-31'), o = { paid: rates(list), list };
  assert.equal(Math.round(sum('100 ml fresh cream', o).pay), 35);
  assert.equal(Math.round(sum('100 ml fresh cream', { ...o, own: new Map([['fresh cream', '600 ml']]) }).pay), 70);
});

test('pack sizes in the note come and go, and leave the prices alone', () => {
  const crlf = setPrice(PRICE_NOTE, { item: 'milk', shop: 'Spar', to: { rand: 20, pack: '1 l', date: '', note: '' } }).replace(/\n/g, '\r\n');
  const one = setPack(setPack(crlf, { item: 'Fresh cream', sizes: '250 ml, 1 l' }), { item: 'rice', sizes: 'Loose' });
  assert.ok(!/[^\r]\n/.test(one));
  assert.deepEqual([...readPacks(one)], [['fresh cream', '250 ml, 1 l'], ['rice', 'loose']]);
  assert.equal(setPack(one, { item: 'rice', sizes: 'loose' }), one);
  assert.equal(setPack(one, { item: 'rice', sizes: 'a lot' }), one);
  assert.equal(readPrices(one).length, 1);
  const more = setPrice(one, { item: 'eggs', shop: 'Spar', to: { rand: 40, pack: '12 each', date: '', note: '' } });
  assert.deepEqual([readPrices(more).length, readPacks(more).size], [2, 2]);
  assert.deepEqual([...readPacks(setPack(one, { item: 'rice' })).keys()], ['fresh cream']);
  const bare = setPack('# Grocery prices\n', { item: 'rice', sizes: '5 kg' }), then = setPrice(bare, { item: 'eggs', shop: 'Spar', to: { rand: 40, pack: '12 each', date: '', note: '' } }); // without a table yet
  assert.deepEqual([readPrices(then).length, readPacks(setPack(then, { item: 'milk', sizes: '2 l' })).size], [1, 2]);
});

test('only fresh food adds the rest of its pack to the budget', () => {
  assert.equal(freshRest(needsOf(items('1 tbsp olive oil\n1 tsp salt\n30 g butter')).needs), 0);
  assert.ok(freshRest(needsOf(items('100 ml fresh cream')).needs) > 10);
});

test('the budget is one line in Dinner People, and the rest of the note stays', () => {
  const note = setFavourite(PEOPLE, { who: 'Abby', name: 'Lasagna', on: true }), set = setBudget(note, { rand: 4000 });
  assert.match(set, /## Budget\n\n- Ryan and Micaela: R4000 a month/);
  assert.equal(readBudget(set), 4000);
  assert.equal(setBudget(set, { rand: 4000 }), set);
  assert.equal(readBudget(setBudget(set, { rand: 3500 })), 3500);
  assert.equal(readBudget(setBudget(set, { rand: null })), null);
  assert.equal(setBudget(note, { rand: null }), note);
  assert.equal(readPeople(set).liked.length, 1);
  assert.equal(readBudget(set.replace('R4000', 'R4 000')), 4000);
});

test('the month of a week, and what counts in it', () => {
  const week = (first) => Array.from({ length: 7 }, (_, i) => ({ date: new Date(Date.parse(first) + i * 864e5).toISOString().slice(0, 10) }));
  assert.equal(monthOf(week('2026-12-28'), '2026-12-31'), '2026-12');
  assert.equal(monthOf(week('2027-01-04'), '2026-12-31'), '2027-01');
  assert.equal(monthOf(week('2026-12-28'), '2027-01-05'), '2026-12'); // four of its days are in December
  assert.deepEqual([endOf('2026-12'), endOf('2027-02'), endOf('2028-02')], ['2026-12-31', '2027-02-28', '2028-02-29']);
  const s = sumsOf([{ name: 'A', cost: 100, done: true }, { name: 'B', cost: 200, done: false }, { name: 'Takeaways', cost: 300, sold: true, done: true }, { name: 'Leftovers', cost: null, sold: true }], { budget: 500, rest: 50 });
  assert.deepEqual([s.cooked, s.planned, s.sold, s.total, s.over, s.unknown], [100, 200, 300, 650, 150, ['Leftovers']]);
});

test('Auto suggest leans to cheaper dinners as the budget runs out, and leaves none out', () => {
  assert.equal(tightOf({ total: 1000, budget: 4000 }, 10, 150), 0);
  assert.equal(tightOf({ total: 4000, budget: 4000 }, 10, 150), 1);
  assert.equal(tightOf({ total: 5000, budget: 4000 }, 10, 150), 1);
  assert.equal(tightOf({ total: 3250, budget: 4000 }, 10, 150), .5);
  const r = (name) => ({ name, types: [], season: [], tags: [], ingredients: name, time: '', cuisine: '', minutes: null, madeAt: null }), a = r('cheap'), b = r('dear');
  const points = (tight) => { const s = scorer({ recipes: [a, b], days: [{ day: 'Sat' }], season: 'summer', tight, cost: (x) => (x === a ? 20 : 80) }); return s.parts(a, 0, ['']).cost - s.parts(b, 0, ['']).cost; };
  assert.deepEqual([points(undefined), points(1)], [5, 20]);
});
