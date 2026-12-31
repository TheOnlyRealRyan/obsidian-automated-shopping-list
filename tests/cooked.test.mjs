import test from 'node:test';
import assert from 'node:assert/strict';
import { kindOf, left, readCooking, typedWay, wayOf } from '../docs/cooked.js';
import { MICROS, recipeMicros, sumMicros } from '../docs/micros.js';
import { averageOf, fills, gapsOf, richest } from '../docs/gaps.js';
import { listFrom } from '../docs/macros.js';
import { readRecipe, setProp } from '../docs/vault.js';
import { scorer } from '../docs/weights.js';

const i = (key) => MICROS.find((m) => m.key === key).i, list = listFrom('');
const ways = (names, steps, said) => { const r = readCooking(names.map((n) => { const [name, group = '', line = name] = n.split('|'); return { name, group, line, kind: kindOf(name) }; }), steps, said); return { ...r, by: Object.fromEntries(names.map((n, k) => [n.split('|')[0], r.items[k].raw && r.items[k].way ? 'half' : r.items[k].way || 'raw'])) }; };

test('words that cook, and words that only look like it', () => {
  assert.equal(wayOf('Bring to the boil and simmer for 20 minutes'), 'stew');
  assert.equal(wayOf('Bake for 25 minutes'), 'oven');
  assert.equal(wayOf('Fry the onion until soft'), 'fry');
  for (const s of ['Preheat the oven to 180C', 'Leave to marinate for 30 minutes', 'Take the pan off the heat', 'Do not cook the sauce', 'Serve with the cooked rice', 'Sprinkle with brown sugar', 'Whisk for 3 minutes']) assert.equal(wayOf(s), '', s);
});
test('what goes in after the last heat is raw, and what is cooked is not', () => {
  const r = ways(['onion', 'chicken breast fillets', 'fresh cream', 'fresh coriander', 'limes'], 'Fry the onion in a pan for 5 minutes\nAdd the chicken and cream and simmer for 20 minutes\nScatter over the coriander and serve with lime wedges');
  assert.deepEqual(r.by, { onion: 'fry', 'chicken breast fillets': 'stew', 'fresh cream': 'stew', 'fresh coriander': 'raw', limes: 'raw' });
});
test('a salad beside a cooked dish stays raw, also when it is made first', () => {
  const r = ways(['cucumber|Salad', 'tomatoes|Salad', 'red onion|Salad', 'chicken thigh'], 'Combine the cucumber, tomatoes and red onion in a bowl\nRoast the chicken for 30 minutes\nServe with the salad');
  assert.deepEqual(r.by, { cucumber: 'raw', tomatoes: 'raw', 'red onion': 'raw', 'chicken thigh': 'oven' });
});
test('what is mixed first and baked later is cooked', () => {
  assert.deepEqual(ways(['carrot', 'eggs', 'flour'], 'Whisk the eggs, flour and carrot in a bowl\nPour into a tin\nBake for 40 minutes').by, { carrot: 'oven', eggs: 'oven', flour: 'oven' });
});
test('a part that is kept back counts as half raw, and cooking water that is drained takes more', () => {
  assert.equal(ways(['fresh coriander', 'lentil'], 'Simmer the lentils with half the coriander for 30 minutes\nServe with the rest of the coriander').by['fresh coriander'], 'half');
  assert.equal(ways(['broccoli'], 'Boil the broccoli for 5 minutes, then drain').by.broccoli, 'drain');
  assert.ok(left('vegetable', 'drain').c < left('vegetable', 'stew').c);
});
test('no cooking words, no steps, and what the note says', () => {
  assert.equal(ways(['frozen strawberry', 'lime juice'], 'Blend until smooth\nPour into glasses').cooks, false);
  assert.equal(ways(['beef mince', 'onion'], '').cooks, true); assert.equal(ways(['beef mince', 'onion'], '').read, false);
  assert.equal(ways(['tomatoes', 'cucumber'], '').cooks, false);
  assert.equal(ways(['onion'], 'Fry the onion', 'no').cooks, false);
  assert.equal(ways(['tomatoes'], 'Slice and serve', 'yes').by.tomatoes, 'stew');
});
test('other spellings in the steps are the same food', () => {
  assert.equal(ways(['plain yogurt', 'brinjal'], 'Fry the aubergine for 5 minutes\nServe with the yoghurt').by['plain yogurt'], 'raw');
});
test('a recipe loses vitamin C when it is cooked, and keeps what has no factor', () => {
  const text = (steps, more = '') => `---\nservings: 2\n${more}---\n### Ingredients\n- 200 g broccoli\n- 300 g chicken breast\n\n---\n#### Directions\n${steps}\n`;
  const sum = (t) => { const r = readRecipe('x', t); return sumMicros(recipeMicros(r.ingredients.split('\n'), list, 2, r).parts); };
  const raw = sum(text('1. Mix.')), hot = sum(text('1. Fry the chicken and broccoli for 8 minutes.')), said = sum(setProp(text('1. Fry the chicken and broccoli for 8 minutes.'), 'cooked', 'no'));
  assert.ok(Math.abs(hot[i('c')] / raw[i('c')] - .85) < .01); assert.ok(hot[i('b1')] < raw[i('b1')]);
  assert.equal(hot[i('k')], raw[i('k')]); assert.deepEqual(said, raw);
});
test('a food typed at a meal is cooked when it says so, or when nobody eats it raw', () => {
  assert.equal(typedWay('broccoli', 'vegetable'), ''); assert.equal(typedWay('boiled broccoli', 'vegetable'), 'drain');
  assert.equal(typedWay('2 eggs', 'egg'), 'fry'); assert.equal(typedWay('ham', 'ready'), '');
});

const goals = Object.fromEntries(MICROS.map((m) => [m.key, m.goal])), full = MICROS.map((m) => m.goal), day = (f) => [{ parts: [{ f }] }], low = full.with(i('c'), 10).with(i('iron'), 9);
test('gaps need three complete days, leave sodium out and put the lowest first', () => {
  assert.equal(averageOf([day(low), day(low)]), null);
  assert.deepEqual(gapsOf(averageOf([day(low), day(low), day(low)]), goals).map((g) => g.key), ['c', 'iron']);
  assert.deepEqual(gapsOf(averageOf([day(full.with(i('sodium'), 0)), day(full), day(full)]), goals), []);
  assert.deepEqual(gapsOf(null, goals), []);
});
test('a dinner rich in what is low scores higher, and none is left out', () => {
  const gaps = gapsOf(low, goals), none = MICROS.map(() => 0), a = { name: 'A' }, b = { name: 'B' };
  assert.equal(fills(none, gaps).n, 0); assert.equal(fills(full, gaps).n, 1); assert.deepEqual(fills(none.with(i('c'), 50), gaps).rich.map((g) => g.key), ['c']);
  assert.equal(fills(full, []), null);
  assert.deepEqual(richest([a, b], i('c'), (r) => ({ parts: [{ f: none.with(i('c'), r === a ? 5 : 40) }] })).map((x) => x.r.name), ['B', 'A']);
  const r = (name) => ({ name, types: ['beef'], tags: [], season: [], ingredients: '100 g beef', minutes: 20, cuisine: '' }), rs = [r('Low'), r('Rich')];
  const s = scorer({ recipes: rs, days: [{ day: 'Monday', date: '2027-01-04', name: '' }], gaps: (x) => ({ n: x.name === 'Rich' ? 1 : 0 }) });
  assert.equal(s.parts(rs[1], 0, ['']).gaps, 12); assert.equal(s.parts(rs[0], 0, ['']).gaps, 0);
});
