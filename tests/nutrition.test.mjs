// Calories, macros and vitamins from a body and a goal, and the answers in the Macro Goals note
import test from 'node:test';
import assert from 'node:assert/strict';
import { AIMS, ageOn, needsFor, planFor, resting } from '../docs/nutrition.js';
import { GOALS, readGoals, setGoal } from '../docs/goalnote.js';
import { MICROS, goalsWith } from '../docs/micros.js';
import { PEOPLE, saidMacros, setMacros } from '../docs/people.js';

const him = { age: 30, gender: 'male', height: 180, weight: 80, activity: 'moderate', aim: 'maintain', maintenance: null };
const her = { age: 30, gender: 'female', height: 165, weight: 60, activity: 'light', aim: 'maintain', maintenance: null };

test('maintenance: Mifflin-St Jeor by activity, or what someone knows themselves', () => {
  assert.equal(resting(him), 1780);
  assert.equal(resting(her), 1320.25);
  assert.equal(planFor(him).maintenance, 2760);
  assert.equal(planFor(her).maintenance, 1820);
  assert.equal(resting({ ...him, gender: 'unsaid' }), 1697);
  const own = planFor({ ...him, maintenance: 2500, aim: 'lose' });
  assert.deepEqual([own.maintenance, own.known, own.kcal], [2500, true, 2000]);
});

test('each goal moves the calories and macros, and the macros add up', () => {
  const by = Object.fromEntries(AIMS.map(([k]) => [k, planFor({ ...him, aim: k })]));
  assert.deepEqual(Object.values(by).map((p) => p.kcal), [2260, 2510, 2760, 3110, 3260]);
  assert.deepEqual(Object.values(by).map((p) => p.protein), [130, 160, 110, 130, 110]);
  assert.equal(by.lose.week, -.5);
  for (const me of [him, her, { ...her, weight: 140 }, { ...him, age: 90, weight: 45 }]) for (const [aim] of AIMS) { const p = planFor({ ...me, aim }); assert.ok(Math.abs(p.protein * 4 + p.carbs * 4 + p.fat * 9 - p.kcal) <= 4, aim); }
});

test('no deficit for who is underweight, and none under the least', () => {
  const thin = planFor({ ...her, weight: 48, aim: 'lose' });
  assert.deepEqual([thin.note, thin.change], ['light', 0]);
  const small = planFor({ ...her, age: 60, height: 150, weight: 50, activity: 'sitting', aim: 'lose' });
  assert.deepEqual([small.note, small.kcal <= small.maintenance], ['least', true]);
  const low = planFor({ ...him, maintenance: 1600, aim: 'lose' });
  assert.deepEqual([low.kcal, low.note], [1500, 'least']);
});

test('nothing without all answers, or under 18', () => {
  for (const off of [{ age: 17 }, { age: null }, { gender: '' }, { activity: '' }, { aim: 'own targets' }, { weight: 10 }, { maintenance: 90 }]) assert.equal(planFor({ ...him, ...off }), null);
});

test('vitamins and minerals by age, gender and calories, with own goals first', () => {
  assert.deepEqual([needsFor(her).iron, needsFor({ ...her, age: 55 }).iron, needsFor(him).iron, needsFor({ ...him, gender: 'unsaid' }).iron], [18, 8, 8, 18]);
  assert.deepEqual([needsFor({ ...him, kcal: 2000 }).b3, needsFor({ ...him, kcal: 3260 }).b3, needsFor({ ...him, kcal: 3260 }).b1], [16, 21.5, 1.3]);
  assert.deepEqual([needsFor({ ...him, age: 18 }).calcium, needsFor({ ...him, age: 19 }).calcium], [1300, 1000]);
  assert.equal(needsFor({ age: null, gender: 'male' }), null);
  const known = new Set(MICROS.map((m) => m.key)); for (const k of Object.keys(needsFor(him))) assert.ok(known.has(k), k);
  const g = goalsWith({ iron: 12 }, needsFor(her));
  assert.deepEqual([g.iron, g.magnesium, g.sodium, g.potassium], [12, 310, 2000, 3510]);
});

test('the note keeps the answers beside the rest, and the age counts on', () => {
  const to = { age: 30, asked: '2026-12-31', gender: 'male', height: 180, activity: 'moderate', aim: 'lose', maintenance: null };
  let t = setGoal(setGoal(GOALS, { do: 'weigh', date: '2026-12-31', to: { weight: 80 } }), { do: 'about', to });
  assert.deepEqual(readGoals(t).about, to);
  assert.equal(readGoals(t).weights[0].kg, 80);
  t = setGoal(t, { do: 'about', to: { aim: 'own targets' } });
  assert.deepEqual(readGoals(t).about, { ...to, aim: 'own targets' });
  assert.equal(setGoal(t, { do: 'about', to: { aim: 'own targets' } }), t);
  assert.deepEqual([ageOn(to, '2027-12-30'), ageOn(to, '2027-12-31')], [30, 31]);
  assert.equal(readGoals(GOALS).about, null);
});

test('no to macros is remembered for who never had them', () => {
  assert.equal(saidMacros(PEOPLE, 'Micaela'), null);
  assert.equal(saidMacros(setMacros(PEOPLE, { who: 'Micaela', on: false }), 'Micaela'), false);
});
