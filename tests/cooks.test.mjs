// Scores, minutes and notes in the cooking history, and what is counted from them
import test from 'node:test';
import assert from 'node:assert/strict';
import { history as H } from '../docs/vault-scripts.js';
import { badges, bookOf, onThisDay, passport, readCooks, report, reportMonth, setCook, slides, streaks } from '../docs/cooks.js';
import { world } from './sync.test.mjs';

const NOTE = '# Mine\n\n| Cooked | Recipe |\n| --- | --- |\n| 2026-12-26 18:30 | [[Food/Lasagna\\|Ours]] |\n| 2026-12-26 11:34 | [[Pho]] |\n\nafter\n';
const R = (name, o = {}) => ({ name, types: ['beef'], cuisine: '', minutes: 60, ...o });
const row = (day, name, o = {}) => ({ day, time: '', name, ratings: [], score: null, minutes: null, next: '', ...o });
const day = (n) => new Date(Date.UTC(2026, 0, n)).toISOString().slice(0, 10);

test('a score adds its column, per person, and Obsidian still reads and adds to the table', () => {
  const x = { name: 'lasagna', at: '2026-12-26 18:30' };
  let t = setCook(NOTE, { ...x, rating: 4 });
  assert.match(t, /\| Cooked \| Recipe \| Rating \|\n\| --- \| --- \| --- \|\n\| 2026-12-26 18:30 \| \[\[Food\/Lasagna\\\|Ours\]\] \| 4 \|\n\| 2026-12-26 11:34 \| \[\[Pho\]\] \|  \|\n\nafter/);
  t = setCook(t, { ...x, who: 'Sam', rating: 5, minutes: 95, next: 'Less salt | more\n\nbasil' });
  const got = readCooks(t).at(-1);
  assert.deepEqual(got.ratings, [{ who: '', n: 4 }, { who: 'Sam', n: 5 }]);
  assert.deepEqual([got.score, got.minutes, got.next], [4.5, 95, 'Less salt | more\nbasil']);
  assert.deepEqual(readCooks(setCook(t, { ...x, who: 'sam', rating: 0 })).at(-1).ratings, [{ who: '', n: 4 }]);
  t = H.add(t, { name: 'Pho', at: '2026-12-27T19:00:00' });
  assert.equal(H.read(t).length, 3);
  assert.equal(readCooks(t).find((r) => r.score).name, 'Lasagna');
  assert.equal(setCook(t, { name: 'Pho', at: '2026-12-28 19:00', rating: 3 }), t);
  assert.equal(setCook(NOTE, { ...x, rating: 0, next: '', minutes: 0 }), NOTE);
});

test('cooking and scoring reach Drive together, and undo takes both away', async () => {
  const w = world(), s = await w.browser(), at = '2026-12-26T18:30:00';
  s.add({ doc: 'history', do: 'cook', on: true, name: 'Lasagna', at }, { doc: 'history', do: 'rate', name: 'Lasagna', at: '2026-12-26 18:30', who: 'Ryan', rating: 4 });
  while (s.busy) await s.busy;
  assert.match(w.obsidian.text('Cooking History'), /\| 2026-12-26 18:30 \| \[\[Lasagna\]\] \| Ryan 4 \|/);
  s.add({ doc: 'history', do: 'cook', on: false, name: 'Lasagna', at });
  while (s.busy) await s.busy;
  assert.doesNotMatch(w.obsidian.text('Cooking History'), /Lasagna/);
});

test('streaks and badges', () => {
  const book = bookOf([R('Pho', { cuisine: 'Thai' }), R('Rub', { types: ['spice'] })]);
  // 5 January 2026 is a Monday
  const five = [5, 6, 7, 9, 11].map((n) => row(day(n), 'Pho')), by = (rows) => Object.fromEntries(badges(rows, book, ['spice']).map((b) => [b.id, b]));
  assert.deepEqual([by(five).week5.day, by(five).days3.day, by(five).days7.n], ['2026-01-11', '2026-01-07', 3]);
  assert.equal(by(five.slice(1).concat(row(day(12), 'Pho'))).week5.day, ''); // five days, but over two weeks
  assert.equal(by([row(day(5), 'Rub')]).week5.n, 0);
  assert.equal(by([row(day(5), 'Pho', { minutes: 60 })]).clock1.day, '');
  assert.equal(by([row(day(5), 'Pho', { minutes: 59 })]).clock1.day, day(5));
  assert.equal(by([row(day(5), 'Pho'), row(day(185), 'Pho')]).back.day, day(185));
  const weeks = [0, 1, 2, 3].flatMap((w) => [5, 6, 7].map((n) => row(day(n + w * 7), 'Pho')));
  assert.equal(by(weeks).weeks4.day, day(28));
  assert.deepEqual(streaks(weeks, day(29)), { days: 3, bestDays: 3, weeks: 4, bestWeeks: 4 });
  assert.equal(streaks(weeks, day(30)).days, 0);
  assert.deepEqual(streaks([], day(1)), { days: 0, bestDays: 0, weeks: 0, bestWeeks: 0 });
});

test('the passport, and on this day', () => {
  const p = passport([row(day(9), 'Pho'), row(day(5), 'Gone')], [R('Pho', { cuisine: 'Thai' }), R('Stew', { cuisine: 'thai' }), R('Taco', { cuisine: 'Mexican' }), R('Plain')]);
  assert.deepEqual(p.map((x) => [x.label, x.of, x.n, x.day]), [['Thai', 2, 1, day(9)], ['Mexican', 1, 0, '']]);
  const rows = [row('2025-12-30', 'Pho'), row('2026-06-10', 'Stew'), row('2025-06-11', 'Taco')];
  assert.equal(onThisDay(rows, '2027-06-10').name, 'Stew');
  assert.deepEqual([onThisDay(rows, '2027-01-01').name, onThisDay(rows, '2027-01-01').off], ['Pho', -2]);
  assert.equal(onThisDay(rows, '2026-06-10').name, 'Taco');
  assert.equal(onThisDay([row('2026-06-08', 'Pho')], '2026-06-10'), null);
});

test('the monthly report', () => {
  const recipes = [R('Pho', { cuisine: 'Thai' }), R('Stew'), R('Cake', { types: ['dessert'] }), R('New')], how = { parts: ['dessert'], goalOf: (r) => r.minutes };
  const rows = [row('2026-01-02', 'Stew'), row('2026-03-01', 'Pho'), row('2026-03-02', 'Pho', { score: 4, minutes: 50 }), row('2026-03-03', 'Cake')];
  const r = report(rows, recipes, '2026-03', '2026-04-02', how);
  assert.deepEqual([r.total, r.diff, r.different, r.streak, r.top[0].label, r.top[0].n, r.wait[0].name, r.wait[0].days, r.score, r.wins[0].by], [2, 2, 1, 2, 'Pho', 2, 'Stew', 88, 4, 10]);
  assert.deepEqual(r.untried.map((x) => x.name), ['New']);
  assert.equal(report(rows, recipes, '2026-01', '2026-04-02', how).diff, null);
  assert.deepEqual([reportMonth(rows, '2026-04-02'), reportMonth([...rows, row('2026-04-01', 'Pho')], '2026-04-07'), reportMonth([...rows, row('2026-04-01', 'Pho')], '2026-04-08')], ['2026-03', '2026-03', '2026-04']);
  const s = slides(r);
  assert.deepEqual([s[0].big, s[1].big, s.at(-1).rows[0].join()], ['2 dinners', 'Pho', 'Dinners,2']);
  assert.ok(slides(report([row('2026-03-01', 'Gone')], [], '2026-03', '2026-03-02', how)).length >= 2);
});
