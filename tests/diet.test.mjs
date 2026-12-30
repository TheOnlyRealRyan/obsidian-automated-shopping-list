import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../docs/diet.js';
import * as P from '../docs/people.js';
import { rank } from '../docs/weights.js';

const eater = (o, who = 'Leandre') => ({ who, ...D.EMPTY, ...o }), gluten = [eater({ allergies: ['gluten'] })];
const level = (line, o) => D.checkLine(line, [eater(o)])?.level ?? '';
const recipe = (ingredients, more = {}) => ({ name: 'Dish', ingredients, directions: '', ...more });

test('gluten is found also where the name does not say it', () => {
  for (const l of ['2 tbsp soy sauce', '1 cup panko', '200 g couscous', '1 cup orzo', '500 g gnocchi', '1/2 cup flour', '4 flour tortillas', '400 g udon', '1 can beer', 'malt vinegar', '6 lasagne sheets', '2 cups all-purpose flour', '4 brioche buns', 'seitan', 'hoisin sauce', '250 g spaghetti']) assert.equal(level(l, { allergies: ['gluten'] }), 'no', l);
  for (const l of ['1 beef stock cube', '2 tbsp Worcestershire sauce', '1 cup rolled oats', '2 tbsp miso paste', '4 pork sausages']) assert.equal(level(l, { allergies: ['gluten'] }), 'maybe', l);
  for (const l of ['2 tbsp cornflour', '300 g rice noodles', '1 cup almond flour', 'gluten-free pasta', 'gluten-free soy sauce', '4 corn tortillas', '2 cups buckwheat flour', '1 cup rice', '3 potatoes', '1 butternut']) assert.equal(level(l, { allergies: ['gluten'] }), '', l);
});
test('a food inside the name of another is not mistaken for it', () => {
  for (const [l, a] of [['1 can coconut milk', 'milk'], ['2 tbsp peanut butter', 'milk'], ['1 butternut', 'nuts'], ['1 tsp nutmeg', 'nuts'], ['1 eggplant', 'egg'], ['oyster mushrooms', 'shellfish'], ['1 can butter beans', 'milk'], ['dairy-free cheese', 'milk']]) assert.equal(level(l, { allergies: [a] }), '', l);
  for (const [l, a] of [['2 tbsp peanut butter', 'peanut'], ['ghee', 'milk'], ['mayonnaise', 'egg'], ['fish sauce', 'fish'], ['tahini', 'sesame'], ['lactose-free milk', 'milk'], ['tofu', 'soy']]) assert.equal(level(l, { allergies: [a] }), 'no', l);
  assert.equal(level('1 tbsp honey (tofu glaze)', { allergies: ['soy'] }), ''); assert.equal(level('1 tbsp avocado oil (beef)', { diet: ['vegetarian'] }), '');
  assert.equal(level('4 chicken breasts (or tofu)', { diet: ['vegetarian'] }), 'no');
});
test('diets can be combined, and each names what is in the way', () => {
  assert.equal(level('200 g cheddar', { diet: ['vegan'] }), 'no'); assert.equal(level('500 g beef mince', { diet: ['vegetarian'] }), 'no'); assert.equal(level('chicken stock', { diet: ['vegetarian'] }), 'no');
  assert.equal(level('salmon', { diet: ['pescatarian'] }), ''); assert.equal(level('1 cup red wine', { diet: ['halal'] }), 'no');
  const { hits } = D.checkRecipe(recipe('bacon\nflour'), [eater({ diet: ['vegetarian', 'halal'], allergies: ['gluten'] })]);
  assert.deepEqual(D.labels(hits, true), { has: ['gluten'], not: ['vegetarian', 'halal'] });
});
test('a replacement suits everyone the dish is held against', () => {
  const all = [eater({ allergies: ['gluten', 'soy'], diet: ['vegan'] })];
  for (const l of ['soy sauce', 'panko', 'beef mince', 'cream', 'eggs', 'spaghetti', 'chicken stock', 'parmesan', 'flour', 'burger buns']) for (const s of D.swapsFor(D.checkLine(l, all), all)) assert.equal(D.checkLine(s, all), null, `${l}: ${s}`);
  assert.ok(D.swapsFor(D.checkLine('soy sauce', gluten), gluten).length); assert.ok(D.swapsFor(D.checkLine('250 g pasta', gluten), gluten).some((s) => /gluten-free/.test(s)));
});
test('gluten only in the directions, linked recipes, and a recipe without ingredients', () => {
  assert.deepEqual(D.checkRecipe(recipe('4 hake fillets', { directions: 'Dust with flour and fry.' }), gluten).hits.map((h) => [h.i, h.level]), [[-1, 'maybe']]);
  const buns = { ...recipe('2 cups flour'), name: 'Buns' };
  assert.equal(D.checkRecipe(recipe('4 [[Buns]]'), gluten, (n) => (n === 'Buns' ? buns : undefined)).level, 'no');
  assert.equal(D.checkRecipe(recipe(''), gluten).unknown, true);
});
test('a dislike is the ingredient itself, a typed allergy any mention of it', () => {
  assert.equal(level('200 g mushrooms, sliced', { dislikes: ['mushroom'] }), 'dislike'); assert.equal(level('1 l chicken stock', { dislikes: ['chicken'] }), '');
  assert.equal(level('2 kiwis', { other: ['kiwi'] }), 'no'); assert.equal(level('2 apples', { other: ['kiwi'] }), '');
});
test('the answers are kept in Dinner People, and typed words cannot break the note', () => {
  assert.equal(P.readPrefs(P.PEOPLE, 'Leandre'), null);
  const at = '2026-12-30', prefs = { diet: ['vegetarian', 'no-pork'], allergies: ['gluten', 'milk'], other: ['kiwi; [[x]]\n- Ryan: y'], dislikes: ['olives'] };
  let t = P.setPrefs(P.PEOPLE, { who: 'Leandre', prefs, at });
  t = P.setPrefs(t, { who: 'Ryan', prefs: D.EMPTY, at });
  assert.deepEqual(P.readPrefs(t, 'Leandre'), { who: 'Leandre', ...prefs, other: ['kiwi x - Ryan: y'] });
  assert.deepEqual(P.readPrefs(t, 'Ryan'), { who: 'Ryan', ...D.EMPTY });
  t = P.setPrefs(t, { who: 'Leandre', prefs: D.EMPTY, at });
  assert.deepEqual(P.readPrefs(t, 'Leandre'), { who: 'Leandre', ...D.EMPTY }); assert.equal(t.match(/Leandre/g).length, 1);
  assert.deepEqual(P.readPeople(P.setFavourite(t, { who: 'Abby', name: 'Curry', on: true })).liked.length, 1);
});
test('a swap is one person\'s own, and can be undone', () => {
  const line = '225 g spaghetti, or [[Buns]]', op = { who: 'Micaela', name: 'Pasta, quick', line };
  let t = P.setSwap(P.PEOPLE, { ...op, to: 'gluten-free pasta' }); t = P.setSwap(t, { ...op, who: 'Ryan', to: 'rice' }); t = P.setSwap(t, { ...op, to: 'rice noodles' });
  assert.deepEqual(P.readSwaps(t), [{ ...op, who: 'Ryan', to: 'rice' }, { ...op, to: 'rice noodles' }]);
  assert.deepEqual(P.readSwaps(P.setSwap(t, { ...op, to: '' })).map((s) => s.who), ['Ryan']);
  assert.deepEqual(['225 g spaghetti', '1 1/2 cups flour, sifted', '2 chicken breasts'].map((l) => D.swapped(l, 'tofu')), ['225 g tofu', '1 1/2 cups tofu', 'Tofu']);
  assert.equal(D.swapped('2 cups flour', 'cornflour, half as much'), 'Cornflour, half as much');
});
test('a swap settles a dish only for who swapped', () => {
  const r = recipe('250 g spaghetti\n1 onion'), both = [eater({ allergies: ['gluten'] }, 'Ryan'), eater({ allergies: ['gluten'] }, 'Micaela')], own = (who) => (who === 'Ryan' ? ['250 g gluten-free pasta', '1 onion'] : D.linesOf(r));
  const c = D.checkEach(r, both, own); assert.equal(c.level, 'no'); assert.deepEqual(c.hits.map((h) => h.reasons.map((x) => x.who)), [['Micaela']]);
  assert.equal(D.checkEach(r, both.slice(0, 1), own).level, '');
});
test('Ryan and Micaela look after each other, the others after themselves', () => {
  let t = P.PEOPLE; for (const who of P.MEMBERS) t = P.setPrefs(t, { who, prefs: D.EMPTY, at: '2026-12-30' });
  const of = (me) => P.eatersOf(t, me).map((p) => p.who);
  assert.deepEqual([of('Ryan'), of('Micaela'), of('Abby'), of('Leandre'), of('')], [['Ryan', 'Micaela'], ['Micaela', 'Ryan'], ['Abby'], ['Leandre'], []]);
});
test('Auto suggest never picks what someone cannot have, and picks a disliked dinner less often', () => {
  const r = (name) => ({ name, tags: ['recipe'], types: [], season: ['summer'], cuisine: '', minutes: 30, madeAt: null, ingredients: '1 thing' }), recipes = [r('Bad'), r('Meh'), r('Good')];
  const o = { recipes, season: 'summer', luck: () => 0, days: [{ day: 'Mon', date: '2027-01-04', name: '' }], names: [''], row: 0, fits: (x) => x.name !== 'Bad', about: (x) => ({ dislikes: x.name === 'Meh' ? ['olives'] : [], maybe: [] }) };
  assert.deepEqual(rank(o).map((x) => x.name), ['Good', 'Meh']);
});
