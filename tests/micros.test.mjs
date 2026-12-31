import test from 'node:test';
import assert from 'node:assert/strict';
import { MICROS, amount, figures, goalsWith, recipeMicros, score, sumMicros } from '../docs/micros.js';
import { EVERYDAY } from '../docs/everyday.js';
import { listFrom } from '../docs/macros.js';
import { GOALS, readGoals, setGoal } from '../docs/goalnote.js';
import { readSaved, setSaved } from '../docs/savednote.js';
import { hadBefore, logStreak, loggedOn, matches } from '../docs/daypage.js';

const i = (key) => MICROS.find((m) => m.name === key).i;

test('every food with macros has vitamins and minerals', () => {
  const none = [...new Map(EVERYDAY).keys()].filter((name) => !figures(name));
  assert.deepEqual(none, []);
  assert.ok(figures('broccoli')[i('Vitamin C')] > 50);
});
test('a serving is a share of the whole recipe', () => {
  const list = listFrom(''), lines = ['500 g chicken breast', '200 g broccoli'], all = sumMicros(recipeMicros(lines, list, 1).parts), one = sumMicros(recipeMicros(lines, list, 4).parts);
  assert.ok(all[i('Vitamin C')] > 0);
  for (const m of MICROS) assert.ok(Math.abs(all[m.i] - one[m.i] * 4) < 1e-6 * (1 + all[m.i]), m.name);
});
test('the percentage stops at the goal for each one and leaves the sodium limit out', () => {
  const g = goalsWith({}), full = MICROS.map(() => 0);
  assert.equal(score(full, 'minerals', g), 0);
  for (const m of MICROS) full[m.i] = m.limit ? 0 : g[m.key] * 3;
  assert.equal(score(full, 'minerals', g), 100); assert.equal(score(full, 'vitamins', g), 100);
});
test('an own goal for a vitamin is kept in the goals note beside the targets', () => {
  let t = setGoal(GOALS, { do: 'goal', date: '2026-12-31', to: { kcal: 2700, protein: 150, carbs: null, fat: null } });
  t = setGoal(t, { do: 'micro', date: 'Vitamin C', to: { goal: 90, unit: 'mg' } });
  assert.deepEqual(readGoals(t).micros, { 'vitamin c': 90 });
  assert.equal(readGoals(t).targets[0].kcal, 2700);
  assert.deepEqual(readGoals(setGoal(t, { do: 'micro', date: 'Vitamin C', to: null })).micros, {});
});

const EGGS = { name: '2 eggs', details: '100 g | big', kcal: 143, protein: 12.6, carbs: .7, fat: 9.5, est: true }, TOAST = { name: 'Toast', details: '', kcal: null, protein: null, carbs: null, fat: null, est: false };
test('a saved meal is read back as it was, renamed in its place and removed', () => {
  let t = setSaved(GOALS, { to: { name: 'Usual', lines: [EGGS, TOAST] } });
  t = setSaved(t, { to: { name: 'Other', lines: [TOAST] } });
  assert.deepEqual(readSaved(t)[0], { name: 'Usual', lines: [EGGS, TOAST] });
  t = setSaved(t, { was: 'Usual', to: { name: 'Weekend', lines: [EGGS] } });
  assert.deepEqual(readSaved(t).map((m) => [m.name, m.lines.length]), [['Weekend', 1], ['Other', 1]]);
  assert.equal(setSaved(t, { to: { name: 'Weekend', lines: [EGGS] } }), t); // the same change twice
  t = setSaved(setSaved(t, { was: 'Weekend' }), { was: 'Other' });
  assert.deepEqual(readSaved(t), []);
  assert.deepEqual(readGoals(t).targets, []);
  assert.equal(setSaved(GOALS, { was: 'Nothing' }), GOALS);
});
test('targets and weight can still change in a note that has saved meals', () => {
  let t = setSaved(GOALS, { to: { name: 'Usual', lines: [EGGS] } });
  t = setGoal(t, { do: 'weigh', date: '2026-12-31', to: { weight: 80 } });
  assert.equal(readGoals(t).weights[0].kg, 80); assert.equal(readSaved(t).length, 1);
});

const row = (date, meal, name, more = {}) => ({ date, meal, name, details: '', from: '', kcal: 100, protein: 1, carbs: 1, fat: 1, est: false, ...more });
test('the streak counts days with something logged, and today does not break it', () => {
  const d = loggedOn([row('2026-12-28', 'lunch', 'a'), row('2026-12-29', 'lunch', 'a'), row('2026-12-30', 'dinner', 'Takeaways'), row('2026-12-30', 'my dinner', 'b')]);
  assert.equal(logStreak(d, '2026-12-31'), 3); assert.equal(logStreak(d, '2026-12-30'), 3); assert.equal(logStreak(d, '2027-01-02'), 0);
  assert.equal(logStreak(loggedOn([row('2026-12-30', 'dinner', 'Takeaways')]), '2026-12-30'), 0);
});
test('history has every food once, the latest first, with its last figures', () => {
  const log = [row('2026-12-28', 'lunch', 'Oats', { kcal: 1 }), row('2026-12-30', 'breakfast', 'oats', { kcal: 2 }), row('2026-12-29', 'lunch', 'Eggs'), row('2026-12-30', 'drinks', 'Coke'), row('2026-12-30', 'drinks', 'Coffee', { details: 'black' }), row('2026-12-30', 'dinner', 'Takeaways'), row('2026-12-30', 'lunch', 'Skipped'), row('2026-12-30', 'lunch', 'Quick add')];
  assert.deepEqual(hadBefore(log).map((x) => [x.line.name, x.line.kcal, x.n]), [['oats', 2, 2], ['Eggs', 100, 1]]);
  assert.deepEqual(hadBefore(log, true).map((x) => x.line.name), ['Coke']);
  assert.deepEqual(hadBefore([...log, row('2026-12-31', 'lunch', 'oats', { kcal: 3 }), row('2026-12-20', 'breakfast', 'Toast')], false, 'breakfast').map((x) => [x.line.name, x.line.kcal, x.n, x.here]), [['oats', 2, 3, true], ['Toast', 100, 1, true], ['Eggs', 100, 1, false]]); // the chosen meal first, as it was there
  assert.ok(matches('chick cur', 'Chicken Curry') && !matches('beef', 'Chicken Curry'));
});
