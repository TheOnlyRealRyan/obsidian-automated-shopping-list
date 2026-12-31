// The plants of a week, the ingredient album, what the chef earns, and the map of the passport.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HATS, TOOLS, album, cardsOf, gardens, meant, mondayOf, outfit } from '../docs/plants.js';
import { FOOD, icon, plant } from '../docs/plantart.js';
import { claims, mapHtml, placeOf } from '../docs/passport.js';
import { COUNTRIES } from '../docs/world.js';
import { say } from '../docs/garden.js';

const R = (name, ingredients, o = {}) => ({ name, ingredients: ingredients.join('\n'), types: [], cuisine: '', ...o });
const is = (name) => { const m = meant(name); return m && [m.card.name, m.points]; };

test('an ingredient is known by any of its names, and counts for what it is', () => {
  for (const [name, want] of Object.entries({
    'red onion': ['Onion', 1], 'onion powder': ['Onion', .25], 'tinned crushed tomatoes': ['Tomato', 1], 'tomato paste': ['Tomato', 1], 'red pepper': ['Pepper', 1], 'black pepper': ['Black pepper', .25],
    garlic: ['Garlic', .25], 'fresh coriander': ['Coriander', .25], 'ground coriander': ['Coriander seed', .25], 'lemon juice': ['Lemon', 0], 'lemon zest': ['Lemon', .25], 'smooth peanut butter': ['Peanuts', 1],
    rice: ['Rice', 0], 'brown rice': ['Brown rice', 1], 'white bread': ['Bread', 0], 'brown bread': ['Whole wheat', 1], 'coconut milk': ['Coconut milk', 0], butter: ['Butter', 0], 'tinned butter beans': ['White beans', 1],
    'chicken stock': ['Stock', 0], 'chicken thigh fillet': ['Chicken', 0], 'red wine vinegar': ['Vinegar', 0], tofu: ['Soya', 1], 'orange juice': ['Orange', 0], gochujang: ['Gochujang', 0], 'corn chip': ['Corn chip', 0],
  })) assert.deepEqual(is(name), want, name);
  assert.equal(meant('water'), null);
  assert.equal(meant('ice'), null);
});

test('a week starts on Monday, and a plant counts once in it', () => {
  assert.deepEqual(['2026-12-28', '2027-01-03', '2027-01-04'].map(mondayOf), ['2026-12-28', '2026-12-28', '2027-01-04']);
  const stew = R('Stew', ['# Base', '2 carrots, sliced', '1 onion', '2 cloves garlic', '1 tsp ground cumin', '500 g beef mince']), soup = R('Soup', ['1 onion', '1 cup dried brown lentils']);
  const weeks = gardens([
    { date: '2026-12-27', name: 'Soup', r: soup }, { date: '2026-12-28', name: 'Stew', r: stew }, { date: '2027-01-02', name: 'Soup', r: soup },
    { date: '2027-01-03', name: '80 g oats, 1 banana and 1 apple juice', r: null }, { date: '2027-01-03', name: 'Takeaways', r: null, e: { details: 'Burger, chips and coleslaw' } }, { date: '2027-01-03', name: 'Skipped', r: null },
  ]);
  assert.deepEqual([...weeks.keys()], ['2026-12-21', '2026-12-28']);
  const now = weeks.get('2026-12-28'), names = now.plants.map((p) => p.card.name);
  assert.equal(weeks.get('2026-12-21').points, 2);
  for (const n of ['Carrot', 'Onion', 'Garlic', 'Cumin', 'Lentils', 'Oats', 'Banana', 'Cabbage']) assert.ok(names.includes(n), n);
  assert.ok(!names.includes('Apple'));
  assert.deepEqual(now.plants.find((p) => p.card.name === 'Onion').from.map((f) => f.name), ['Stew', 'Soup']);
  assert.equal(now.points, now.plants.reduce((n, p) => n + p.points, 0));
  assert.deepEqual([0, .25, 1, 17.5, 30].map(say), ['0', '¼', '1', '17½', '30']);
});

test('the album has the whole book, and marks what only one recipe asks for', () => {
  const book = [R('Curry', ['1 stalk lemongrass', '1 onion', '1 cup milk']), R('Pie', ['1 onion', '1 egg'])], rows = [{ day: '2026-12-01', name: 'pie' }, { day: '2026-12-09', name: 'Pie' }, { day: '2026-12-10', name: 'Gone' }];
  const by = Object.fromEntries(album(rows, book).map((x) => [x.card.name, x]));
  assert.deepEqual([by.Onion.uses, by.Onion.n, by.Onion.day, by.Onion.rare], [2, 2, '2026-12-01', false]);
  assert.deepEqual([by.Lemongrass.n, by.Lemongrass.rare, by.Milk.rare], [0, true, false]);
  assert.deepEqual(album([], []), []);
});

test('every ingredient can be drawn', () => {
  for (const name of ['tomato', 'oats', 'basil', 'olives', 'prawns', 'gochujang', 'gruyere', 'hot honey', 'white rum', 'sourdough']) { const { card } = meant(name); assert.ok(FOOD[card.art], name); assert.doesNotMatch(icon(card), /undefined|NaN/); }
  const all = cardsOf(R('All', ['1 leek', '1 pumpkin', '100 g peas', '1 beetroot', '1 mango', '1 cup quinoa', '1 tsp turmeric', '1 lettuce', '4 mushrooms']));
  assert.equal(all.length, 9);
  for (const { card } of all) assert.doesNotMatch(plant(card), /undefined|NaN/);
});

test('hats come with dinners, tools with the best week, and a choice stays', () => {
  const start = outfit({ dinners: 0, best: 0 });
  assert.deepEqual([start.hat, start.tool, start.level], ['toque', 'pan', 1]);
  const later = outfit({ dinners: 16, best: 30 });
  assert.deepEqual([later.hat, later.tool], ['beret', 'gold']);
  assert.deepEqual([outfit({ dinners: 16, best: 9, worn: { hat: 'straw', tool: 'gold' } })].map((o) => [o.hat, o.tool])[0], ['straw', 'pan']);
  assert.equal(outfit({ dinners: 1000, best: 40 }).level, HATS.length + TOOLS.length - 1);
});

test('a cuisine finds its countries, and one of its own comes before a region', () => {
  assert.deepEqual([placeOf('Sicilian').codes, placeOf('Indian-inspired').codes, placeOf('Tex-Mex').codes], [[380], [356], [840]]);
  assert.equal(placeOf('Western'), null);
  assert.equal(placeOf('Singaporean').dot[0], 'Singapore');
  const s = (label, n) => ({ label, key: label.toLowerCase(), n, of: 1 }), { by, none } = claims([s('Asian', 0), s('Thai', 0), s('Mediterranean', 2), s('Greek', 0), s('Italian', 1), s('Western', 3)]);
  assert.deepEqual([764, 156, 300, 380].map((c) => by.get(c).x.label), ['Thai', 'Asian', 'Mediterranean', 'Italian']); // a stamp of a region goes before a country still to cook
  assert.deepEqual(none.map((x) => x.label), ['Western']);
  for (const c of ['African', 'Asian', 'European', 'Latin American', 'Middle Eastern', 'Nordic', 'Caribbean']) for (const code of placeOf(c).codes) assert.ok(COUNTRIES[code], `${c} ${code}`);
  const html = mapHtml([s('<Thai>', 1), s('Thai', 1)], { esc: (x) => String(x).replace(/</g, '&lt;'), href: (x) => '#' + x.key, ink: () => 'red' });
  assert.match(html, /1 country coloured in/);
  assert.match(html, /Not on the map: &lt;Thai>/);
});
