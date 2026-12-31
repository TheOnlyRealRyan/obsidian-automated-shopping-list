// Daily targets, weight, complete days, the protein streak, rings, weekly titles and the month's macros
import test from 'node:test';
import assert from 'node:assert/strict';
import { GOALS, readGoals, setGoal } from '../docs/goalnote.js';
import { byDay, completeDays, favouritePlace, filled, kcalRing, monday, monthOf, proteinStreak, rings, targetOn, titleOf, weightWeeks } from '../docs/goalsums.js';
import { plus } from '../docs/dates.js';
import { world } from './sync.test.mjs';

const settled = async (s) => { while (s.busy) await s.busy.catch(() => {}); };
const T = { kcal: 2000, protein: 150, carbs: null, fat: null };
const v = (kcal, protein, carbs = 0, fat = 0) => ({ kcal, protein, carbs, fat, own: true });
const day = (date, protein, o = {}) => ['breakfast', 'lunch', 'dinner'].map((meal) => ({ date, meal, name: meal + date, v: v(600, protein / 3, 70, 20), ...o[meal] }));

test('the note: targets by date and weights, and the rest of it stays', () => {
  let t = setGoal(GOALS, { do: 'goal', date: '2026-12-28', to: { ...T, kcal: 2200 } });
  t = setGoal(t, { do: 'goal', date: '2026-12-27', to: T });
  t = setGoal(t, { do: 'weigh', date: '2026-12-27', to: { weight: 80.5 } });
  assert.deepEqual(readGoals(t), { targets: [{ date: '2026-12-27', ...T }, { date: '2026-12-28', ...T, kcal: 2200 }], weights: [{ date: '2026-12-27', kg: 80.5 }], micros: {}, about: null });
  assert.match(t, /## Weight/);
  assert.deepEqual(readGoals(setGoal(t, { do: 'weigh', date: '2026-12-27', to: null })).weights, []);
  assert.equal(readGoals(setGoal('My words', { do: 'weigh', date: '2026-12-27', to: { weight: 80 } })).weights[0].kg, 80);
  assert.equal(setGoal('My words', { do: 'weigh', date: '2026-12-27', to: null }), 'My words');
});

test('a target counts from its date, and an empty one switches it off', () => {
  const list = [{ date: '2026-12-27', ...T }, { date: '2026-12-30', kcal: null, protein: null, carbs: null, fat: null }];
  assert.deepEqual(['2026-12-26', '2026-12-29', '2026-12-30'].map((d) => targetOn(list, d)?.kcal ?? null), [null, 2000, null]);
  assert.deepEqual([filled(T).fat, filled(T).carbs], [67, 199]);
  assert.deepEqual(filled({ ...T, carbs: 200, fat: 60 }), { ...T, carbs: 200, fat: 60 });
});

test('only days with all three meals are complete', () => {
  const list = [...day('2026-12-27', 90), ...day('2026-12-28', 90).slice(1), ...day('2026-12-29', 90, { lunch: { v: null } }), ...day('2026-12-30', 90), { date: '2026-12-30', meal: 'snack', name: 'x', v: null }];
  assert.deepEqual([...completeDays(list)], ['2026-12-27']);
  assert.deepEqual(byDay(list).get('2026-12-28').missing, ['breakfast']);
  assert.deepEqual([...completeDays(day('2026-12-27', 90, { breakfast: { name: 'Skipped', v: v(0, 0) } }))], ['2026-12-27']);
});

test('the protein streak: today breaks nothing until it is over', () => {
  const targets = [{ date: '2026-12-21', ...T }], eaten = (o) => byDay(Object.entries(o).flatMap(([d, p]) => day('2026-12-' + d, p)));
  assert.deepEqual(proteinStreak(eaten({ 20: 200, 21: 150, 22: 160, 23: 170, 24: 80, 25: 150, 26: 150, 27: 40 }), targets, '2026-12-27'), { now: 2, best: 3 });
  assert.equal(proteinStreak(eaten({ 25: 150, 26: 150, 27: 150 }), targets, '2026-12-27').now, 3);
  assert.equal(proteinStreak(eaten({ 25: 150 }), targets, '2026-12-27').now, 0);
  assert.deepEqual(proteinStreak(new Map(), [], '2026-12-27'), { now: 0, best: 0 });
});

test('rings close at the protein target, and near the other two', () => {
  assert.deepEqual(rings(T, { protein: 149, carbs: 180, fat: 10 }).map((r) => [r.k, r.closed]), [['protein', false], ['carbs', true], ['fat', false]]);
  assert.deepEqual(rings(T, undefined).map((r) => r.n), [0, 0, 0]);
});

test('the calories ring fills at the target and gives what is over it apart', () => {
  const at = (n) => { const { part, over } = kcalRing({ kcal: 2000 }, { kcal: n }); return [part, over]; };
  assert.deepEqual([at(500), at(2000), at(2500), at(9000)], [[.25, 0], [1, 0], [1, .25], [1, 1]]);
  assert.equal(kcalRing({ kcal: null }, { kcal: 500 }), null);
});

test('a week earns a title from its complete days', () => {
  const start = '2026-12-21', week = (n, protein, o) => byDay(Array.from({ length: n }, (_, i) => day(plus(start, i), protein, o)).flat()), targets = [{ date: start, ...T }];
  assert.equal(monday('2026-12-27'), start);
  assert.equal(titleOf(week(2, 150), start, targets), null);
  assert.equal(titleOf(week(5, 150), start, targets).title, 'Captain Protein');
  assert.equal(titleOf(week(4, 60), start, targets).title, 'Carb Loader');
  assert.equal(titleOf(week(4, 60, { lunch: { v: v(1000, 100, 0, 60) } }), start, []).title, 'Butter Baron');
});

test('weight by week, beside the kcal of complete days', () => {
  const days = byDay([...day('2026-12-21', 90), ...day('2026-12-22', 90).slice(1)]);
  assert.deepEqual(weightWeeks([{ date: '2026-12-15', kg: 82 }, { date: '2026-12-22', kg: 81 }, { date: '2026-12-24', kg: 80 }], days, '2026-12-28'), [{ start: '2026-12-14', kg: 82, kcal: null, days: 0 }, { start: '2026-12-21', kg: 80.5, kcal: 1800, days: 1 }, { start: '2026-12-28', kg: null, kcal: null, days: 0 }]);
});

test('the month: top protein day, repeated lunch and favourite takeaway', () => {
  const same = { lunch: { name: 'Wrap' } }, m = monthOf([...day('2026-11-30', 300, same), ...day('2026-12-01', 90, same), ...day('2026-12-02', 160, same)], '2026-12', [{ date: '2026-12-01', ...T }]);
  assert.deepEqual([m.top.date, m.lunch, m.hits, m.counted], ['2026-12-02', { label: 'Wrap', n: 2 }, 1, 2]);
  const took = (date, from) => ({ date, name: 'Takeaways', e: { from } });
  assert.deepEqual(favouritePlace([took('2026-12-01', 'A'), took('2026-12-02', 'B'), took('2026-12-03', 'b')], '2026-12'), { label: 'B', n: 2 });
});

test('the note reaches Drive, and only the profile that asks for it gets it', async () => {
  const w = world(), s = await w.browser(), other = await w.browser();
  s.private = true;
  s.add({ doc: 'goals', do: 'weigh', date: '2026-12-27', to: { weight: 80 } }); await settled(s); await s.sync();
  assert.equal(readGoals(w.obsidian.text('Macro Goals')).weights[0].kg, 80);
  assert.equal(readGoals(s.view().goals).weights.length, 1);
  await other.sync();
  assert.deepEqual([other.view().goals, other.file('goals')], ['', undefined]);
  const { key } = await w.post('', { action: 'login', user: 'Guest', password: 'look-only' });
  assert.ok(!(await w.post('', { action: 'sync', key, private: true })).files.some((f) => f.kind === 'goals'));
  s.private = false; await s.sync(); // another profile on the same device
  assert.equal(s.view().goals, '');
});
