// For how many people a recipe is shown, and its amounts in other units
import test from 'node:test';
import assert from 'node:assert/strict';
import { countOf, scaleFor, sizeOf, usual, words } from '../docs/servings.js';
import { convertLine, convertStep, neat } from '../docs/units.js';
import { readRecipe } from '../docs/vault.js';
import { lib } from '../docs/vault-scripts.js';

const R = (servings, scale, types = ['beef']) => { const r = { name: 'x', servings, types, sized: !!scale, scale }; r.scale ??= usual(r); return r; };

test('a dinner is for 2 people until someone chooses otherwise', () => {
  assert.deepEqual(['4', '2', 'Serves 6', '4-6', '5'].map((s) => countOf(R(s))), [2, 2, 2, 2, 2]);
  assert.deepEqual([R('4').scale, R('2').scale, R('6').scale], [.5, 1, .3333]);
  assert.deepEqual([R('12', undefined, ['dessert']).scale, R('6', undefined, ['side']).scale, R('Makes 20 balls').scale, R('').scale], [1, 1, 1, 1]);
  assert.deepEqual([countOf(R('4', 2)), countOf(R('3', .5))], [8, 1.5]);
});

test('every number of people comes back as itself', () => {
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 16]) for (let to = 1; to <= n * 4; to++) assert.equal(countOf(R(String(n), scaleFor(R(String(n)), to))), to);
  assert.equal(lib.scaleLine('3 eggs', scaleFor(R('6'), 2)), '1 eggs');
});

test('what a recipe makes', () => {
  assert.deepEqual(sizeOf(R('Makes 10 pita halves')), { n: 10, word: 'pita halves' });
  assert.deepEqual([words(R('4')), words(R('4', .25)), words(R(''))], ['people', 'person', 'batch']);
  assert.deepEqual(['scale: 1\n', 'scale: 2\n', ''].map((p) => { const r = readRecipe('x', `---\nservings: 4\n${p}---\n`); return [r.sized, r.scale]; }), [[true, 1], [true, 2], [false, 1]]);
});

test('amounts in metric and in US units', () => {
  const us = (l) => convertLine(l, 'us'), metric = (l) => convertLine(l, 'metric');
  assert.equal(convertLine('250 ml (1 cup) stock', 'original'), '250 ml (1 cup) stock');
  assert.deepEqual([us, metric].map((f) => f('250 ml red wine (1 cup), dry')), ['1 cup red wine, dry', '250 ml red wine, dry']);
  assert.deepEqual([us, metric].map((f) => f('50 g butter (3 1/2 tbsp), or 37.5 ml (2 1/2 tbsp) olive oil')), ['3 1/2 tbsp butter, or 2 1/2 tbsp olive oil', '50 g butter, or 37.5 ml olive oil']);
  assert.deepEqual(['500 g mince, 5% fat', '1 x 340 g can milk', '750 g (4-5) potatoes, in 1.5 cm slices', '4 garlic cloves', '10 g basil'].map(us), ['1 lb 2 oz mince, 5% fat', '1 x 12 oz can milk', '1 lb 10 oz (4-5) potatoes, in 1.5 cm slices', '4 garlic cloves', '0.35 oz basil']);
  assert.deepEqual(['2 lb / 900 g beef', '1 1/2 lb beef', '2 cups milk', '1 tbsp oil', '200-250 ml cream'].map(metric), ['900 g beef', '680 g beef', '500 ml milk', '1 tbsp oil', '200-250 ml cream']);
  assert.equal(us(lib.scaleLine('115 g honey (1/3 cup)', .5)), '3 tbsp honey');
  assert.equal(us('5 g [[Spice|5 g mix]]'), '0.2 oz [[Spice|5 g mix]]');
});

test('scaled weights are round enough to weigh', () => {
  assert.deepEqual(['93.75 g (3/8 cup) yogurt', '11.25 ml (3/4 tbsp) juice', '1.88 ml (3/8 tsp) salt', '1.67 kg beef'].map(neat), ['94 g (3/8 cup) yogurt', '11.5 ml (3/4 tbsp) juice', '1.9 ml (3/8 tsp) salt', '1.67 kg beef']);
});

test('temperatures in the directions', () => {
  assert.equal(convertStep('Heat to 200C (180C fan) for 25-35 min, until 74C', 'us'), 'Heat to 390F (355F fan) for 25-35 min, until 165F');
  assert.equal(convertStep('Bake at 350°F with vitamin C', 'metric'), 'Bake at 175C with vitamin C');
  assert.equal(convertStep('Heat to 200C', 'original'), 'Heat to 200C');
});
