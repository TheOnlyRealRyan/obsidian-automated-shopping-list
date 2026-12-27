// The macros: reading the ingredient list, amounts to grams, per serving, and figures typed in the note
import test from 'node:test';
import assert from 'node:assert/strict';
import { MACRO_LIST } from '../docs/macro-list.js';
import { lib, macros as M } from '../docs/vault-scripts.js';
import { listFrom, macrosOf, noteOps } from '../docs/macros.js';
import { newRecipe, setProp } from '../docs/vault.js';

const NOTE = `# My list
| Ingredient | kcal | Protein | Carbs | Fat | Weights | Source |
| --- | --- | --- | --- | --- | --- | --- |
| beef mince | 250 | 17 | 0 | 20 | unmeasured 500 | x |
| beef mince 5% fat | 131 | 21 | 0 | 5 | | x |
| bacon | 393 | 13,7 | 0 | 37 | slice 20 | x |

Some words.

| Ingredient | Weights | kcal | Protein | Carbs | Fat |
| --- | --- | --- | --- | --- | --- |
| olive oil | 100 ml 92, unmeasured 15 | 884 | 0 | 0 | 100 |
| eggs | each 50 | 143 | 12.6 | 0.7 | 9.5 |
| egg yolk | each 17 | 322 | 15.9 | 3.6 | 26.5 |
| chicken thigh | each 150, eaten 80% | 221 | 16.5 | 0.3 | 16.6 |
| salt | unmeasured 3 | 0 | 0 | 0 | 0 |
| no numbers | | | | | |
`;
const list = M.parseList(NOTE);
const sum = (...lines) => M.calculate(lines, list, lib);
const kcal = (...lines) => Math.round(sum(...lines).total.kcal);

test('the list reads from any table with an Ingredient column, whatever the order of the columns', () => {
  assert.equal(list.size, 8);
  assert.equal(M.find(list, 'bacon').protein, 13.7);
  assert.equal(M.find(list, 'smoked streaky bacon').name, 'bacon');
  assert.equal(M.find(list, 'bacon jam'), null);
  assert.equal(M.find(list, 'olive oil').weights.ml, .92);
  assert.equal(M.find(list, 'chicken thigh').weights.eaten, .8);
});

test('amounts become grams', () => {
  assert.equal(kcal('500 g beef mince'), 1250);
  assert.equal(kcal('0.5 kg beef mince'), 1250);
  assert.equal(kcal('mince'), 1250); // no amount: the unmeasured weight
  assert.equal(kcal('2 slices bacon'), 157);
  assert.equal(kcal('30 ml (2 tbsp) olive oil'), Math.round(30 * .92 * 8.84));
  assert.equal(kcal('2 eggs'), 143);
  assert.equal(kcal('5 eggs, yolks only'), Math.round(85 * 3.22));
  assert.equal(kcal('2 chicken thighs'), Math.round(240 * 2.21));
  assert.equal(kcal('500 g beef mince, 5% fat'), 655);
  assert.equal(kcal('500 g beef mince, ideally chuck with 20% fat'), 1250); // no row for 20%, so the plain one
  assert.equal(kcal('250 ml water', 'salt, to taste'), 0);
  assert.deepEqual(sum('1 unicorn', '1 egg').unknown, ['unicorn']);
});

test('servings that divide', () => {
  assert.deepEqual(['4', 4, 'Serves 16', '4-6', 'Makes 20 balls', 'Makes 2 tbsp', 'Makes 500 ml', '', '0', undefined].map((s) => { const y = M.yieldOf(s); return y && y.n + y.per; }),
    ['4serving', '4serving', '16serving', '5serving', '20piece', null, null, null, null, null]);
  assert.deepEqual(M.estimate(sum('500 g beef mince'), '4'), { kcal: 310, protein: 21, carbs: 0, fat: 25, macros: 'estimated per serving' });
  assert.equal(M.estimate(sum('500 g beef mince'), ''), null);
});

test('typed figures win, an estimate in the note is worked out again', () => {
  const r = { ingredients: '# Sauce\n500 g beef mince', servings: '4' };
  let text = newRecipe('Test', r);
  const at = () => macrosOf(r, text, list);
  assert.deepEqual([at().own, at().v.kcal, at().stale], [null, 310, true]);
  const put = (values) => { for (const op of noteOps('x', values)) text = setProp(text, op.key, op.value ?? undefined); };
  put(at().now);
  assert.match(text, /^kcal: 310\nprotein: 21\ncarbs: 0\nfat: 25\nmacros: estimated per serving$/m);
  assert.equal(at().stale, false);
  text = setProp(text, 'kcal', '400');
  assert.deepEqual([at().v.kcal, at().stale], [310, true]);
  put({ kcal: '400', protein: '', carbs: '', fat: '', macros: 'own' });
  assert.deepEqual([at().v.kcal, at().v.protein, at().stale], [400, null, false]);
  assert.equal(M.text(at().v), '400 kcal');
});

test('the list of the site holds sound figures, and the note in the vault wins', () => {
  assert.ok(listFrom('').size > 280);
  assert.equal(listFrom(NOTE).size, 8);
  for (const row of M.parseList(MACRO_LIST).values()) { // the energy should follow from the macros. Fibre gives less than 4 kcal
    const calc = row.protein * 4 + row.carbs * 4 + row.fat * 9;
    if (row.kcal > 100 && !/rum|extract/.test(row.name)) assert.ok(row.kcal < calc * 1.3 && row.kcal > calc * .5, `${row.name}: ${row.kcal} against ${Math.round(calc)}`);
  }
});
