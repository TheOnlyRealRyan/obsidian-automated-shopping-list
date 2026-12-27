// What is typed at a meal: separate foods, their macros, and the foods that were saved
import test from 'node:test';
import assert from 'node:assert/strict';
import { complete, habits, intake, kcalOf, lists, potIn, read, servingsIn, servingsText } from '../docs/intake.js';
import { FOOD_NOTE, readFoods, setFood } from '../docs/foodnote.js';
import { MEAL_NOTE, countLike, readMeals, setLine } from '../docs/mealnote.js';
import { EVERYDAY } from '../docs/everyday.js';
import { world } from './sync.test.mjs';

const NUT = { name: 'Cadbury Whole Nut', kcal: 555, protein: 9, carbs: 50, fat: 35, portion: 75, liquid: false, each: false, barcode: '6001065034133', source: 'Label' };
const row = (date, meal, name, kcal, o = {}) => ({ date, meal, name, from: '', details: '', cost: null, kcal, protein: 10, carbs: 10, fat: 10, est: false, ...o });
const LOG = [row('2026-12-27', 'breakfast', '3 wheatbix, 60ml milk, 2.5g sugar', 252), row('2026-12-27', 'lunch', '3 glasses of coke, 150g biltong, 40g chocolate, 75g Cadbury Whole Nut', 1337), row('2026-12-28', 'snacks', '80 g Dairy Milk', 400)];
const ctx = (o = {}) => ({ mine: [], lists: lists(''), habits: habits(LOG), recipe: (n) => (n.toLowerCase() === 'baked potatoes with mince' ? { name: 'Baked Potatoes with Mince', v: { kcal: 700, protein: 30, carbs: 50, fat: 40 }, own: false, pot: null } : null), ...o });
const kcal = (text, c = ctx()) => intake(text, c).map((x) => x.v && x.v.kcal);

test('rice and pasta count as cooked, unless the text says raw, and beer is drunk', () => {
  assert.deepEqual(kcal('150 g rice, 150 g pasta, 150 g raw rice, 150 g cooked rice'), [195, 237, 548, 195]);
  assert.deepEqual(kcal('1 beer'), [146]);
  assert.deepEqual(kcal('1 castle beer'), [146]);
});

test('one unknown food does not hold up the others', () => {
  const got = intake('1 dragon, 2 eggs and 1 slice toast', ctx());
  assert.deepEqual(got.map((x) => [x.text, x.v?.kcal ?? x.ask]), [['1 dragon', 'macros'], ['2 eggs', 143], ['1 slice toast', 87]]);
});

test('every way of writing an amount', () => {
  const as = (s) => { const r = read(s); return [r.qty, r.unit, r.food]; };
  assert.deepEqual(as('chocolate 75g'), [75, 'g', 'chocolate']);
  assert.deepEqual(as('half a chicken wrap'), [0.5, '', 'chicken wrap']);
  assert.deepEqual(as('1,5 cups oats'), [1.5, 'cup', 'oats']);
  assert.deepEqual(as('3 glasses of coke'), [3, 'glass', 'coke']);
  assert.deepEqual(as('handful of nuts'), [1, 'handful', 'nuts']);
  assert.deepEqual(as('flat white'), [null, '', 'flat white']);
  assert.equal(read('yoghurt 850 kJ').kcal, 203);
  assert.equal(intake('cheese and tomato sandwich', ctx()).length, 1);
  assert.equal(intake('2 eggs and a chicken wrap', ctx()).length, 2);
  assert.equal(intake('mac and cheese', ctx()).length, 1);
});

test('the everyday foods that had no estimate have one', () => {
  for (const t of ['flat white', 'chips', 'chicken wrap', '200 g pap', 'boerewors roll', '1 coke', 'cappuccino', '1 packet crisps', 'meat pie', '1 glass red wine', '2 minute noodles', 'grilled chicken breast 200 g']) assert.ok(intake(t, ctx())[0].v?.kcal > 0, t);
  for (const r of EVERYDAY.values()) assert.ok(Math.abs(r.protein * 4 + r.carbs * 4 + r.fat * 9 - r.kcal) < Math.max(45, r.kcal * 0.2) || /beer|lager|wine|cider|savanna|gin|rum|vodka|brandy|whisk|popcorn|bean/.test(r.name), `${r.name} adds up`);
});

test('My foods win, by name or by two words of it, and give the usual portion', () => {
  const c = ctx({ mine: [NUT, { ...NUT, name: 'Woolies wrap', each: true, kcal: 450, portion: null }] });
  assert.deepEqual(kcal('75 g Cadbury Whole Nut, 100 g whole nut, 2 Woolies wraps', c), [416, 555, 900]);
  const [one] = intake('Cadbury Whole Nut', { ...c, habits: habits([]) });
  assert.deepEqual([one.text, one.est, one.details], ['75 g Cadbury Whole Nut', false, '75 g at 555 kcal per 100 g']);
  assert.equal(intake('Woolies wrap', c)[0].v.kcal, 450);
});

test('the usual amount, typed figures in proportion, and a whole meal again', () => {
  assert.equal(intake('chocolate', ctx())[0].text, '40 g chocolate');
  assert.equal(intake('40 g dairy milk', ctx())[0].v.kcal, 200);
  assert.deepEqual(intake('3 wheatbix, 60ml milk, 2.5g sugar', ctx()).map((x) => [x.v.kcal, x.est]), [[252, false]]);
  assert.equal(complete('choc', ctx(), 'lunch')[0].text, '40 g chocolate');
  assert.equal(complete('2 eggs, 50 g choc', ctx(), 'lunch')[0].text, '2 eggs, 50 g chocolate');
  assert.ok(complete('', ctx(), 'breakfast')[0].note);
});

test('a recipe counts by serving, or by its share of the pot', () => {
  const recipe = () => ({ name: 'Lasagna', v: { kcal: 700, protein: 40, carbs: 40, fat: 40 }, own: false, pot: null }), c = ctx({ recipe });
  assert.deepEqual([intake('1.5 servings lasagna', c)[0]].map((x) => [x.text, x.details, x.v.kcal]), [['Lasagna', '1.5 servings', 1050]]);
  assert.equal(intake('350 g lasagna', c)[0].ask, 'pot');
  const share = intake('350 g lasagna', ctx({ recipe: () => ({ ...recipe(), pot: { grams: 2100, servings: 10 } }) }))[0];
  assert.deepEqual([share.details, share.v.kcal], ['1.67 servings, 350 of 2100 g', 1169]);
  assert.deepEqual([servingsIn(share.details), potIn(share.details), servingsText(1)], [1.67, { plate: 350, grams: 2100 }, '']);
  assert.equal(intake('Baked Potatoes with Mince', ctx()).length, 1);
});

test('kJ becomes kcal', () => {
  assert.deepEqual([kcalOf('850', 'kJ'), kcalOf('850 kJ'), kcalOf('203'), kcalOf('12,5'), kcalOf('lots'), kcalOf('')], [203, 203, 203, 12.5, null, null]);
});

test('the note My Foods: one row for each name, in order, and columns of your own stay', () => {
  let t = setFood(FOOD_NOTE, { to: NUT });
  t = setFood(t, { to: { ...NUT, name: 'Amasi | plain', liquid: true, barcode: '' } });
  assert.deepEqual(readFoods(t).map((f) => [f.name, f.liquid]), [['Amasi | plain', true], ['Cadbury Whole Nut', false]]);
  assert.deepEqual(readFoods(t)[1], NUT);
  t = setFood(t, { to: { ...NUT, name: 'cadbury whole nut', kcal: 560 } });
  assert.deepEqual(readFoods(t).map((f) => f.kcal), [555, 560]);
  t = setFood(t, { was: 'cadbury whole nut', to: { ...NUT, name: 'Whole Nut' } });
  assert.deepEqual(readFoods(t).map((f) => f.name), ['Amasi | plain', 'Whole Nut']);
  assert.equal(readFoods(setFood(t, { was: 'Whole Nut', to: null })).length, 1);
});

test('one food of a meal is added, changed and removed without touching the rest', () => {
  const on = { date: '2026-12-28', meal: 'lunch' }, egg = { name: '1 egg', details: '', kcal: 72, protein: 6, carbs: 0, fat: 5, est: true }, nut = { name: '75 g nut', kcal: 416, protein: 7, carbs: 38, fat: 26, est: false };
  const old = '| Date | Meal | What | From | Details | Cost | kcal | Protein | Carbs | Fat | Mine |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |\n| 2026-12-28 | Lunch | 3 coke, 40 g chocolate | | | | 900 | 5 | 100 | 20 | x |\n| 2026-12-28 | Snack | tea | | | | 1 | | | | |\n';
  let t = setLine(setLine(old, { ...on, to: egg }), { ...on, to: nut });
  assert.deepEqual(readMeals(t).map((m) => [m.meal, m.name]), [['lunch', '3 coke, 40 g chocolate'], ['lunch', '1 egg'], ['lunch', '75 g nut'], ['snacks', 'tea']]);
  assert.match(t, /900 .*\| x /);
  assert.equal(setLine(t, { ...on, to: egg, have: 0 }), t); // the answer got lost, and it is sent again
  const two = setLine(t, { ...on, to: egg, have: 1 });
  assert.equal(countLike(readMeals(two), egg), 2);
  const gone = setLine(two, { ...on, was: egg, have: 2 });
  assert.equal(countLike(readMeals(gone), egg), 1);
  assert.equal(setLine(gone, { ...on, was: egg, have: 2 }), gone);
  t = setLine(gone, { ...on, was: egg, to: { ...egg, name: '2 eggs', kcal: 143 }, have: 1 });
  assert.equal(readMeals(t).filter((m) => m.name === '2 eggs').length, 1);
  assert.equal(setLine(t, { ...on, was: egg, to: { ...egg, name: '2 eggs', kcal: 143 }, have: 1 }), t);
  assert.deepEqual(readMeals(setLine(t, { ...on, to: egg, at: 0 })).map((m) => m.name)[0], '1 egg');
  assert.equal(readMeals(setLine(MEAL_NOTE, { ...on, to: egg })).length, 1);
});

test('foods and lines reach Drive once, also when an answer gets lost', async () => {
  const w = world(), s = await w.browser(), settled = async () => { while (s.busy) await s.busy.catch(() => {}); };
  s.add({ doc: 'foods', do: 'food', was: null, to: NUT }); await settled();
  assert.deepEqual(readFoods(w.obsidian.text('My Foods')), [NUT]);
  const on = { doc: 'meals', do: 'line', date: '2026-12-28', meal: 'snacks' }, line = { name: '75 g nut', kcal: 416, protein: 7, carbs: 38, fat: 26, est: false };
  s.add({ ...on, to: { ...line, name: 'tea' } }); await settled();
  w.server.lose = 1; s.add({ ...on, to: line, have: 0 }); await settled(); await s.sync().catch(() => {}); await settled();
  assert.equal(readMeals(w.obsidian.text('Meals')).filter((m) => m.name === '75 g nut').length, 1);
});

test('everyday foods stay out of everything a dinner is picked from', async () => {
  const fs = await import('node:fs');
  for (const f of fs.readdirSync(new URL('../docs/', import.meta.url)).filter((x) => x.endsWith('.js') && x !== 'intake.js')) assert.doesNotMatch(fs.readFileSync(new URL('../docs/' + f, import.meta.url), 'utf8'), /from '\.\/everyday\.js/, f);
});

test('the page opens on the meal of the time', async () => {
  const { mealAt } = await import('../docs/eating.js'), at = (h, m = 0) => mealAt(new Date(2026, 11, 28, h, m));
  assert.deepEqual([at(7), at(10, 29), at(10, 30), at(14, 59), at(15), at(17), at(23)], ['breakfast', 'breakfast', 'lunch', 'lunch', 'snacks', 'dinner', 'dinner']);
});
