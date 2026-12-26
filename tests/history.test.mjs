// The cooking history: the table itself, the Obsidian side of it, and the counts on the Analytics tab
import test from 'node:test';
import assert from 'node:assert/strict';
import { history as H } from '../docs/vault-scripts.js';
import { example, kindOf, missing, running, tally } from '../docs/analytics.js';
import { ticks } from '../docs/charts.js';

const flat = (text) => H.read(text).map((r) => [r.day, r.time, r.name].filter(Boolean).join(' '));

test('rows: added once, the stand-in date never', () => {
  let t = H.add('', { name: 'Lasagna', at: '2026-12-26T18:30:00', was: '2026-01-01T00:00:00' });
  assert.deepEqual(flat(t), ['2026-12-26 18:30 Lasagna']);
  assert.equal(H.add(t, { name: 'lasagna', at: '2026-12-26T18:30:40' }), t);
  t = H.add(t, { name: 'Lasagna', at: '2027-01-05T19:00:00', was: '2026-12-26T18:30:00' }); // that day is already there
  assert.deepEqual(flat(t), ['2026-12-26 18:30 Lasagna', '2027-01-05 19:00 Lasagna']);
  assert.equal(H.remove(t, { name: 'Pho', at: '2027-01-05T19:00' }), t);
  assert.deepEqual(flat(H.remove(t, { name: 'Lasagna', at: '2027-01-05T19:00' })), ['2026-12-26 18:30 Lasagna']);
});

test('a table edited by hand is read, and the rest of the note is left alone', () => {
  const note = '# Mine\r\n\r\n| Recipe | Cooked | With |\r\n|:--|--|--|\r\n| [[Food/Pho\\|Soup]] | 2026-3-4 | Sam |\r\n| Toast | 2026-02-30 | |\r\n| Lasagna | 2025-12-01 | |\r\n\r\nafter\r\n';
  assert.deepEqual(flat(note), ['2025-12-01 Lasagna', '2026-03-04 Pho']);
  const t = H.add(note, { name: 'Pho', at: '2026-05-06T18:00:00' });
  assert.equal(t, note.replace('\r\n\r\nafter', '\r\n| [[Pho]] | 2026-05-06 18:00 |  |\r\n\r\nafter'));
  assert.deepEqual(flat(H.add('Only words\n', { name: 'Pho', at: '2026-05-06' })), ['2026-05-06 Pho']);
});

test('in the vault: the note is made when missing, and a name used twice gets its path', async () => {
  const notes = new Map(), files = [{ path: 'Personal/Food/Recipes/Pho.md', basename: 'Pho' }, { path: 'Old/Pho.md', basename: 'Pho' }];
  const app = { vault: { getMarkdownFiles: () => files, getAbstractFileByPath: (p) => (notes.has(p) ? { path: p } : null), create: async (p, t) => (notes.set(p, t), { path: p }), process: async (f, fn) => { notes.set(f.path, fn(notes.get(f.path))); } } };
  const when = new Date(2026, 11, 26, 18, 5);
  await H.log(app, files[0], when, null);
  assert.match(notes.get(H.PATH), /\| 2026-12-26 18:05 \| \[\[Personal\/Food\/Recipes\/Pho\\\|Pho\]\] \|/);
  assert.deepEqual(flat(notes.get(H.PATH)), ['2026-12-26 18:05 Pho']);
  await H.unlog(app, files[0], when);
  assert.deepEqual(flat(notes.get(H.PATH)), []);
});

test('counts for one year', () => {
  const R = (name, o = {}) => ({ name, types: ['beef'], season: ['winter'], cuisine: 'x', time: '1 h', servings: '4', source: 'x', ...o });
  const rows = [['2025-12-31', 'Pho'], ['2026-01-02', 'pho'], ['2026-01-09', 'Stew'], ['2026-03-01', 'Pho'], ['2026-03-02', 'Gone']].map(([day, name]) => ({ day, time: '', name }));
  const t = tally(rows, [R('Pho'), R('Stew'), R('Cake')], '2026');
  assert.deepEqual([t.total, t.months.map((m) => m.length).join('')], [4, '202000000000']);
  assert.deepEqual(t.cooked.map((x) => [x.name, x.dates.length, !!x.r]), [['Pho', 2, true], ['Gone', 1, false], ['Stew', 1, true]]);
  assert.deepEqual(t.never.map((r) => r.name), ['Cake']);
  assert.deepEqual(missing([R('A'), R('B', { cuisine: '', source: '' }), R('C', { types: ['spice'], season: [] })]).map((x) => [x.r.name, x.gaps.join()]), [['B', 'cuisine,source']]);
});

test('the running total, one kind per recipe, and example dates', () => {
  const rows = ['2026-01-01', '2026-01-03', '2026-01-03', '2027-01-01'].map((day) => ({ day, time: '', name: 'Pho' }));
  assert.deepEqual(running(rows, '2026-01-01', '2026-01-04'), [1, 1, 3, 3]);
  assert.equal(running([], '2026-01-01', '2026-12-31').length, 365);
  assert.deepEqual([['recipe', 'Lamb', 'beef'], ['recipe', 'side'], []].map((tags) => kindOf({ tags })), ['lamb', '', '']);
  assert.equal(kindOf(undefined), '');
  const made = example([{ name: 'Pho', types: ['beef'] }, { name: 'Rub', types: ['spice'] }], '2026-02-01');
  assert.ok(made.length > 50 && made.every((x) => x.name === 'Pho' && x.day >= '2025-01-03' && x.day <= '2026-02-01'));
  assert.equal(tally(rows, []).total, 4);
});

test('axis steps are round and reach the top', () => {
  assert.deepEqual([0, 1, 3, 7, 23, 140].map((n) => ticks(n).join()), ['0,1', '0,1', '0,1,2,3', '0,2,4,6,8', '0,10,20,30', '0,50,100,150']);
});
