// The amounts of the ingredients inside the cooking steps
import test from 'node:test';
import assert from 'node:assert/strict';
import { putMarks, showMarks, stepAmounts, writtenAmount } from '../docs/amounts.js';

const said = (steps, lines) => { const out = stepAmounts(steps, lines.map((l) => (typeof l === 'string' ? { text: l } : l))); return steps.map((s, i) => showMarks(putMarks(s, out[i].marks), out[i].marks, (a) => ` (${a})`)); };
const lists = (steps, lines) => stepAmounts(steps, lines.map((text) => ({ text }))).map((x) => x.list);

test('an amount shows where an ingredient is first used, and only there', () => {
  assert.deepEqual(said(['Melt the butter and fry the garlic.', 'Stir in the cream until the butter is gone.'], ['30 g butter', '2 garlic cloves, minced', '250 ml (1 cup) fresh cream']),
    ['Melt the butter (30 g) and fry the garlic (2 cloves).', 'Stir in the cream (250 ml) until the butter is gone.']);
  assert.deepEqual(said(['Heat the oil.'], ['15 ml (1 tbsp) olive oil']), ['Heat the oil (15 ml / 1 tbsp).']);
  assert.deepEqual(said(['Top with the lemon wedges and the thyme sprigs.'], ['1 lemon, in wedges', '3 sprigs thyme']), ['Top with the lemon wedges (1) and the thyme sprigs (3 sprigs).']);
});

test('half, the rest, and an amount that the step gives itself', () => {
  assert.deepEqual(said(['Fry with half the oil.', 'Add the rest of the oil.'], ['60 ml oil']), ['Fry with half the oil (30 ml).', 'Add the rest of the oil (30 ml).']);
  assert.deepEqual(said(['Melt 20 g of the butter.', 'Stir in the rest of the butter.'], ['60 g butter']), ['Melt 20 g of the butter.', 'Stir in the rest of the butter.']);
  assert.deepEqual(said(['Use most of the salt.'], ['5 g salt']), ['Use most of the salt (5 g in all).']);
  assert.ok(writtenAmount('Melt 20 g of the butter.')); assert.ok(!writtenAmount('Bake at 180C for 20 minutes.'));
});

test('nothing shows where it is not clear which ingredient is meant', () => {
  assert.deepEqual(said(['Add the chicken.', 'Stir in the onion, then the spring onions.'], ['500 g chicken breasts', '1 litre chicken stock', '4 spring onions']), ['Add the chicken (500 g).', 'Stir in the onion, then the spring onions (4).']);
  assert.deepEqual(said(['Add the salt.'], ['### Chicken', '5 g salt', '### Rice', '2 g salt']), ['Add the salt.']);
  assert.deepEqual(said(['Leave the chicken for 5 minutes.', 'Add a splash of milk.'], ['2 bay leaves', '100 ml milk']), ['Leave the chicken for 5 minutes.', 'Add a splash of milk.']);
});

test('"the marinade ingredients" are listed under the step, and "remaining" leaves out what is in already', () => {
  assert.deepEqual(lists(['Mix the marinade ingredients.', 'Cook the rice.'], ['### Marinade', '30 ml soy sauce', '10 g sugar', '### To serve', '200 g rice']), [['30 ml soy sauce', '10 g sugar'], []]);
  assert.deepEqual(lists(['Brown the mince.', 'Add the remaining sauce ingredients.'], ['500 g beef mince', '400 g tomatoes', '#### To Serve', '300 g spaghetti']), [[], ['400 g tomatoes']]);
});

test('a swapped ingredient shows what goes in instead', () => {
  assert.deepEqual(said(['Stir in the cream.'], [{ text: '200 ml evaporated milk', own: '250 ml cream' }]), ['Stir in the cream (200 ml evaporated milk).']);
});
