// The meal plan beside the shared dinners: the note, who sees what, and how it reaches Drive
import test from 'node:test';
import assert from 'node:assert/strict';
import { MEAL_PLAN, SAME, mealsOn, planText, readSlots, setSlot } from '../docs/mealplan.js';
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
