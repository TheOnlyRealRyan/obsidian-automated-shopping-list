import test from 'node:test';
import assert from 'node:assert/strict';
import { suggest, difference } from '../docs/lighter.js';
import { version } from '../docs/makeit.js';
import { listFrom, sumOf } from '../docs/macros.js';
import { macros as M } from '../docs/vault-scripts.js';
import * as P from '../docs/people.js';
import { swapped } from '../docs/diet.js';

const list = listFrom(''), recipe = (ingredients, more = {}) => ({ name: 'Test', types: ['beef'], servings: '4', ingredients: ingredients.join('\n'), ...more });
const lines = (r) => r.ingredients.split('\n'), ask = (r, goal, fine) => suggest({ ...r, lines: lines(r) }, goal, list, fine), find = (l, i) => l.find((s) => s.i === i);

test('lighter: leaner mince, half the oil, and nothing that hardly matters', () => {
  const r = recipe(['#### Sauce', '500 g beef mince, or half pork and half beef', '30 ml (2 tbsp) olive oil', '250 ml (1 cup) fresh cream', '2 garlic cloves, minced', '2.5 ml (1/2 tsp) sesame oil', '80 ml (1/3 cup) olive oil']);
  const s = ask(r, 'lighter');
  assert.deepEqual(s.map((x) => x.i).sort(), [1, 2, 3, 6]);
  assert.equal(find(s, 1).now, '500 g beef mince, 5% fat');
  assert.equal(find(s, 2).now, '15 ml (1 tbsp) olive oil');
  assert.equal(find(s, 3).now, '250 ml (1 cup) evaporated milk');
  assert.equal(find(s, 6).now, '40 ml olive oil', 'no "0.17 cup"');
  assert.ok(s.every((x, i) => !i || s[i - 1].by.kcal <= x.by.kcal), 'the biggest first');
});

test('the difference is that of the macros of the recipe with the new lines', () => {
  const r = recipe(['500 g beef mince', '30 ml olive oil', '400 g tinned crushed tomato']), s = ask(r, 'lighter');
  const after = lines(r); for (const x of s) after[x.i] = x.now;
  const kcal = (l) => sumOf({ ingredients: l.join('\n') }, list).total.kcal / 4;
  assert.ok(Math.abs(kcal(after) - kcal(lines(r)) - s.reduce((n, x) => n + x.by.kcal, 0)) < .01);
});

test('high protein: a better source first, else more of what is there, in whole pieces', () => {
  const s = ask(recipe(['450 g chicken thigh fillets, sliced', '300 g spaghetti', '4 chicken breast fillets', '450 g (2) chicken breast fillets', '250 g basmati rice']), 'protein');
  assert.equal(find(s, 0).now, '450 g chicken breast fillets, sliced');
  assert.equal(find(s, 1).now, '300 g red lentil pasta');
  assert.equal(find(s, 2).now, '5 chicken breast fillets');
  assert.equal(find(s, 3).now, '575 g chicken breast fillets');
  assert.equal(find(s, 4).off, true, 'quinoa for rice is only offered');
  assert.ok(s.every((x) => x.by.protein >= 1));
});

test('a dessert keeps its butter and cream, and a white sauce its butter', () => {
  const cake = recipe(['225 g unsalted butter', '400 g caster sugar', '250 ml fresh cream'], { types: ['dessert'], servings: '8' });
  assert.deepEqual(ask(cake, 'lighter').map((s) => s.now), ['300 g caster sugar']);
  assert.deepEqual(ask(recipe(['60 g butter', '60 g flour', '1 litre full-cream milk']), 'lighter').map((s) => s.now), ['1 litre low-fat milk']);
});

test('no replacement that someone cannot have, and none that cannot be weighed', () => {
  assert.deepEqual(ask(recipe(['250 ml fresh cream']), 'lighter', (now) => !/milk/.test(now)), []);
  assert.equal(difference('2 chicken breast fillets', 'tofu', list), null);
  assert.equal(difference('100 g butter', '100 g unobtainium', list), null);
});

test('saved with commas and all, on again when it opens, and off again', () => {
  const r = recipe(['500 g beef mince', '30 ml olive oil', '100 g sour cream']), own = (text) => (l) => P.readSwaps(text).find((s) => P.sameLine(s.line, l))?.to ?? '';
  const first = version(r, 'lighter', list, () => '');
  assert.ok(first.length === 3 && first.every((s) => s.on && !s.saved));
  let text = P.PEOPLE;
  for (const s of first.slice(0, 2)) text = P.setSwap(text, { who: 'Ryan', name: 'Test', line: s.line, to: s.now });
  assert.equal(swapped('500 g beef mince', own(text)('500 g beef mince')), '500 g beef mince, 5% fat');
  assert.equal(version(r, 'lighter', list, own(text)).filter((s) => s.saved && s.on).length, 2);
  const again = version(r, 'lighter', list, () => 'chicken mince').find((s) => s.line === '500 g beef mince');
  assert.equal(again, undefined, 'their own swap is left alone when there is nothing better');
});

test('a list that Ryan changed wins over the extra rows', () => {
  const own = M.parseList('| Ingredient | kcal | Protein | Carbs | Fat |\n| --- | --- | --- | --- | --- |\n| fresh cream | 340 | 3 | 3 | 36 |\n| low-fat milk | 10 | 1 | 1 | 0 |\n');
  assert.equal(Math.round(difference('100 g fresh cream', '100 g low-fat milk', own).kcal), -330);
});
