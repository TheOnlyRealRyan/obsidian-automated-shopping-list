// The meal plan beside the shared dinners: the note, who sees what, and how it reaches Drive
import test from 'node:test';
import assert from 'node:assert/strict';
import { MEAL_PLAN, SAME, mealsOn, planText, readSlots, setSlot } from '../docs/mealplan.js';
import { PLANNED, stillPlanned } from '../docs/eating.js';
import { PEOPLE, setMacros, wantsMacros } from '../docs/people.js';
import { goalsOf, logOf } from '../docs/store.js';
import { world } from './sync.test.mjs';

const settled = async (s) => { while (s.busy) await s.busy.catch(() => {}); };
const slot = (meal, who, name, link = false, date = '2026-12-28') => ({ date, meal, who, name, link });
const OATS = slot('breakfast', ['Ryan'], 'Oats'), TACOS = slot('lunch', ['Ryan', 'Micaela'], 'Fish Tacos', true), SOLO = slot('dinner', ['Micaela'], 'Pho', true);
const put = (...list) => list.reduce((t, to) => setSlot(t, { to }).text, MEAL_PLAN);

test('the note: in the order of the days and meals, and the same change twice does nothing', () => {
  const t = put(SOLO, TACOS, slot('snack', ['Ryan'], 'Apple', false, '2026-12-27'), OATS);
  assert.deepEqual(readSlots(t).map((s) => s.name), ['Apple', 'Oats', 'Fish Tacos', 'Pho']);
  assert.match(t, /\| Lunch +\| Ryan, Micaela \| \[\[Fish Tacos\]\] \|/);
  assert.equal(setSlot(t, { to: OATS }).text, t);
  const moved = { ...OATS, date: '2026-12-30' }, u = setSlot(t, { was: OATS, to: moved }).text;
  assert.equal(readSlots(u).at(-1).date, '2026-12-30');
  assert.equal(setSlot(u, { was: OATS, to: moved }).text, u);
  assert.deepEqual(readSlots(setSlot(u, { was: moved, to: OATS }).text), readSlots(t));
  assert.equal(readSlots(setSlot(t, { was: OATS }).text).length, 3);
  assert.deepEqual(setSlot(t, { was: { ...OATS, name: 'Eggs' }, to: moved }), { refused: true });
  assert.equal(readSlots(setSlot('Only words', { to: OATS }).text).length, 1);
});

test('who sees what', () => {
  const see = (me, slots, more = {}) => mealsOn('2026-12-28', { slots, me, ...more }).map((m) => [m.meal, m.name, m.with]), dinners = [{ name: 'Lasagna' }];
  assert.deepEqual(see('Ryan', [OATS, TACOS], { dinners }), [['breakfast', 'Oats', ''], ['lunch', 'Fish Tacos', 'With Micaela'], ['dinner', 'Lasagna', '']]);
  assert.deepEqual(see('Micaela', [OATS, TACOS], { dinners }), [['lunch', 'Fish Tacos', 'With Ryan'], ['dinner', 'Lasagna', '']]);
  assert.deepEqual(see('Ryan', [SOLO], { dinners }), [['dinner', 'Lasagna', 'Just me'], ['dinner', 'Pho', 'Micaela only']]);
  assert.deepEqual(see('Micaela', [SOLO], { dinners }), [['dinner', 'Pho', 'Just me'], ['dinner', 'Lasagna', 'Ryan only']]);
  const join = slot('dinner', ['Abby'], SAME);
  assert.deepEqual(see('Abby', [OATS, TACOS, SOLO, join], { theirs: 'Lasagna' }), [['dinner', 'Lasagna', 'With Ryan and Micaela']]);
  assert.deepEqual(see('Abby', [OATS, TACOS, SOLO], { theirs: 'Lasagna' }), []);
  assert.deepEqual(see('Ryan', [join], { dinners }), [['dinner', 'Lasagna', 'With Abby']]);
  const also = slot('dinner', ['Leandre'], SAME), hers = slot('lunch', ['Abby'], 'Soup');
  assert.deepEqual(see('Ryan', [join, also], { dinners }), [['dinner', 'Lasagna', 'With Abby and Leandre']]);
  assert.deepEqual(see('Leandre', [join, hers, OATS], { theirs: 'Lasagna' }), []); assert.deepEqual(see('Abby', [also, hers], { theirs: 'Lasagna' }), [['lunch', 'Soup', '']]);
  assert.deepEqual(see('', [OATS, TACOS], { dinners }), [['lunch', 'Fish Tacos', 'Ryan and Micaela'], ['dinner', 'Lasagna', '']]);
});

test('the plan as text', () => {
  const day = (day, ...meals) => ({ day, meals });
  assert.equal(planText([day('Sat', { meal: 'dinner', name: 'Pho', with: '' }), day('Sun')]), 'Sat: Pho');
  assert.equal(planText([day('Sat', { meal: 'lunch', name: 'Eggs', with: 'With Abby' }, { meal: 'dinner', name: 'Pho', with: 'Micaela only' })]), 'Sat\nLunch: Eggs (with Abby)\nDinner: Pho (Micaela only)');
});

test('it reaches one note in Drive from every profile, and Abby can plan the shared dinner', async () => {
  const w = world(), s = await w.browser(), plan = w.obsidian.text('Dinner Plan');
  s.add({ doc: 'mealplan', do: 'slot', was: null, to: OATS }); await settled(s);
  assert.equal(w.obsidian.text('Dinner Plan'), plan);
  s.own = 'abby'; s.shown = null;
  assert.match(s.view().ours.plan, /Lasagna/);
  assert.doesNotMatch(s.view().plan, /Lasagna/);
  s.add({ doc: 'mealplan', do: 'slot', was: null, to: slot('dinner', ['Abby'], SAME) }, { doc: 'plan', do: 'plan', row: 1, day: 'Sat', from: '', to: 'Pho', link: true, ours: true });
  assert.match(s.view().ours.plan, /Pho/);
  await settled(s);
  assert.equal(readSlots(w.obsidian.text('Meal Plan')).length, 2);
  assert.match(w.obsidian.text('Dinner Plan'), /\[\[Pho\]\]/);
});

test('a planned meal shows on the Macros page until a line there stands for it', () => {
  const line = (name, from = '') => ({ name, from }), names = ['Oats', 'Chicken wrap'];
  assert.deepEqual(stillPlanned(names, []), names);
  assert.deepEqual(stillPlanned(names, [line('1 apple')]), names);
  assert.deepEqual(stillPlanned(names, [line('80 g oats')]), ['Chicken wrap']);
  assert.deepEqual(stillPlanned(names, [line('2 eggs', PLANNED + 'Oats')]), ['Chicken wrap']); // changed into something else
  assert.deepEqual(stillPlanned(names, [line('Skipped', PLANNED + 'chicken wrap')]), ['Oats']); // taken away
  assert.deepEqual(stillPlanned(names, [line('Skipped')]), []); // the whole meal
  assert.deepEqual(stillPlanned(['Oats, eggs'], [line('80 g oats'), line('2 eggs')]), []);
  assert.deepEqual(stillPlanned(['Oats', 'Oats and milk'], [line('80 g oats')]), ['Oats and milk']);
});

test('macros are on for Ryan and off for the others until they say otherwise', () => {
  assert.deepEqual(['Ryan', 'Micaela', 'Abby', ''].map((p) => wantsMacros('', p)), [true, false, false, false]);
  const t = setMacros(setMacros(PEOPLE, { who: 'Ryan', on: false }), { who: 'Micaela', on: true });
  assert.deepEqual(['Ryan', 'Micaela', 'Abby'].map((p) => wantsMacros(t, p)), [false, true, false]);
  const back = setMacros(t, { who: 'Ryan', on: true });
  assert.equal(wantsMacros(back, 'Ryan'), true);
  assert.equal(setMacros(back, { who: 'Ryan', on: true }), back);
});

test('each person logs in a note of their own, and gets only their own goals', async () => {
  const w = world(), s = await w.browser(), egg = { name: '1 egg', from: '', details: '', cost: null, kcal: 72, protein: 6, carbs: 0, fat: 5, est: true };
  s.log = logOf('Micaela'); s.goals = goalsOf('Micaela'); s.private = s.goals; s.shown = null;
  s.add({ doc: s.log, do: 'line', date: '2026-12-28', meal: 'lunch', to: egg, have: 0 }, { doc: s.goals, do: 'weigh', date: '2026-12-28', to: { weight: 60 } });
  assert.match(s.view().log, /1 egg/); assert.equal(s.view().meals, '');
  await settled(s); await s.sync();
  assert.match(w.obsidian.text('Meals Micaela'), /Micaela's breakfasts[^]*1 egg/); assert.equal(w.obsidian.text('Meals'), undefined);
  assert.match(s.view().goals, /60/);
  s.log = logOf('Ryan'); s.goals = goalsOf('Ryan'); s.private = true; await s.sync();
  assert.deepEqual([s.view().log, s.view().goals], ['', '']);
  assert.ok(!Object.values(s.s.files).some((f) => f.kind === 'goals-micaela'));
});

test('sides and desserts go with the dinner of whoever has them', () => {
  const BREAD = slot('side', ['Ryan', 'Micaela'], 'Garlic Bread', true), CAKE = slot('dessert', ['Ryan'], 'Cake', true), dinners = [{ name: 'Lasagna' }], join = slot('dinner', ['Abby'], SAME);
  const t = put(slot('snack', ['Ryan'], 'Apple'), CAKE, BREAD, SOLO);
  assert.deepEqual(readSlots(t).map((s) => s.meal), ['dinner', 'side', 'dessert', 'snack']);
  const see = (me, slots, more = {}) => mealsOn('2026-12-28', { slots, me, ...more }).map((m) => [m.name, ...(m.sides ?? []).map((s) => `${s.name}|${s.with}|${!!s.other}`)]);
  assert.deepEqual(see('Ryan', [CAKE, BREAD], { dinners }), [['Lasagna', 'Cake|Just me|false', 'Garlic Bread||false']]);
  assert.deepEqual(see('Micaela', [CAKE, BREAD], { dinners }), [['Lasagna', 'Cake|Ryan only|true', 'Garlic Bread||false']]);
  assert.deepEqual(see('Ryan', [SOLO, CAKE, BREAD, slot('side', ['Micaela'], 'Salad')], { dinners }), [['Lasagna', 'Cake||false', 'Garlic Bread||false'], ['Pho', 'Salad||true']]); // a separate dinner has its own
  assert.deepEqual(see('Abby', [join, BREAD, slot('side', ['Abby'], 'Rice')], { theirs: 'Lasagna' }), [['Lasagna', 'Garlic Bread||true', 'Rice|Just me|false']]);
  assert.deepEqual(see('Abby', [BREAD], { dinners: [{ name: 'Soup' }] }), [['Soup']]);
  assert.deepEqual(see('Ryan', [BREAD]), [['Garlic Bread']]); // never lost when there is no dinner
  assert.equal(planText([{ day: 'Sat', meals: mealsOn('2026-12-28', { slots: [BREAD, slot('dessert', ['Ryan', 'Micaela'], 'Cake')], me: 'Ryan', dinners }) }]), 'Sat: Lasagna with Garlic Bread and Cake');
});
