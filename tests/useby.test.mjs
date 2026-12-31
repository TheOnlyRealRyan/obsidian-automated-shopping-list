// Use-by dates in the fridge, what they do to Auto suggest, and the question on Sunday
import test from 'node:test';
import assert from 'node:assert/strict';
import { apply } from '../docs/store.js';
import { readKitchen } from '../docs/vault.js';
import { datesOf, keeps, readDates, sayDate, stateOf, toCheck } from '../docs/useby.js';
import { groupsOf } from '../docs/freshness.js';
import { useFirst } from '../docs/have.js';
import { scorer } from '../docs/weights.js';

const NOTE = '# In the kitchen\n\n- rice\n- chicken thigh\n', T = '2026-12-31';
const run = (text, ...ops) => ops.reduce((t, op) => apply({ doc: 'kitchen', ...op }, t).text, text);
const on = (item, more) => ({ do: 'kitchen', item, on: true, at: T, ...more }), off = (item) => ({ do: 'kitchen', item, on: false });

test('what goes in gets a date by itself, and what was there before has none', () => {
  const t = run(NOTE, on('milk'), on('flour'));
  assert.deepEqual(readKitchen(t), ['rice', 'chicken thigh', 'milk', 'flour']); // the dates are no ingredients
  assert.deepEqual([...datesOf(t)], [['milk', { date: '2027-01-07', own: false }]]);
  assert.deepEqual([...datesOf(run(t, on('chicken thigh')))][0], ['chicken thigh', { date: '2027-01-02', own: false }]); // bought again
});

test('a date by hand wins, can be none, and goes with the item', () => {
  const t = run(NOTE, on('milk'), { do: 'use-by', item: 'milk', at: T, by: '2027-01-12' });
  assert.deepEqual(datesOf(t).get('milk'), { date: '2027-01-12', own: true });
  assert.equal(datesOf(run(t, { do: 'use-by', item: 'milk', at: T, by: 'none' })).size, 0);
  assert.equal(datesOf(run(t, { do: 'use-by', item: 'milk', at: T, by: '' })).get('milk').date, '2027-01-07');
  assert.equal(run(t, off('milk')).trimEnd(), NOTE.trimEnd());
  assert.equal(run(t.replace('- milk\n', ''), on('eggs')).includes('milk'), false); // taken out in Obsidian
});

test('how long things keep: lookalikes apart, no date for what keeps for months', () => {
  const days = Object.fromEntries(['chicken breast fillets', 'chicken stock', 'beef mince', 'sirloin steak', 'streaky bacon', 'eggs', 'butter', 'butternut', 'cream cheese', 'cheddar', 'coconut milk', 'spring onions', 'red onion', 'sweet potato', 'frozen peas', 'dried basil', 'fresh basil', 'lime juice', 'bread', 'soap'].map((n) => [n, keeps(n)]));
  assert.deepEqual(days, { 'chicken breast fillets': 2, 'chicken stock': null, 'beef mince': 2, 'sirloin steak': 4, 'streaky bacon': 7, eggs: 28, butter: 14, butternut: 30, 'cream cheese': 7, cheddar: 28, 'coconut milk': null, 'spring onions': 4, 'red onion': 30, 'sweet potato': 14, 'frozen peas': null, 'dried basil': null, 'fresh basil': 7, 'lime juice': null, bread: 5, soap: null });
  assert.deepEqual([sayDate({ date: T }, T), sayDate({ date: '2027-01-01', own: true }, T), stateOf('2026-12-30', T), stateOf('2027-01-02', T), stateOf('2027-01-03', T)], ['~today', 'tomorrow', 'past', 'soon', '']);
});

const R = (name, ingredients) => ({ name, tags: [], types: [], season: [], cuisine: '', minutes: 30, madeAt: null, ingredients });
test('Auto suggest favours what has to go first, only on days it is still good', () => {
  const recipes = [R('Schnitzel', '500 g chicken'), R('Tacos', '500 g hake'), R('Dal', '1 cup lentils')], names = ['', '', ''], days = ['2026-12-31', '2027-01-02', '2027-01-06'].map((date) => ({ day: date, date, name: '' }));
  const o = { recipes, days, season: 'summer', kitchen: ['chicken', 'hake'], today: T, dates: new Map([['chicken', { date: '2027-01-02' }], ['hake', { date: '2027-01-05' }]]) };
  const p = (i, row, more) => scorer({ ...o, ...more }).parts(recipes[i], row, names);
  assert.ok(p(0, 0).soon > p(1, 0).soon && p(1, 0).soon > 0);
  assert.equal(p(2, 0).soon, undefined);
  assert.equal(p(0, 1).soon, p(0, 0).soon);
  assert.deepEqual([p(0, 2).soon, p(0, 2).kitchen], [undefined, 0]); // past its date by then
  assert.equal(p(0, 0, { off: ['soon'] }).soon, undefined);
  assert.equal(scorer({ ...o, dates: undefined, today: undefined }).parts(recipes[0], 2, names).kitchen > 0, true);
  assert.equal(scorer(o).parts(recipes[0], 1, ['Schnitzel', '', '']).soon, undefined); // the other day uses it already
});

test('the question comes on Sunday only, once, and not for an empty fridge', () => {
  const sunday = '2027-01-03', done = run(NOTE, { do: 'checked', at: sunday });
  assert.deepEqual([toCheck(NOTE, T), toCheck(NOTE, sunday), toCheck(done, sunday), toCheck(done, '2027-01-04'), toCheck(done, '2027-01-10'), toCheck('# In the kitchen\n', sunday)], [false, true, false, false, true, false]);
  assert.equal(readDates(run(done, on('milk'))).checked, sunday);
  assert.equal(toCheck(run(done, { do: 'checked', was: '' }), sunday), true); // Undo
  const dates = new Map([['milk', { date: '2027-01-01' }]]);
  assert.deepEqual(groupsOf(['rice', 'milk', 'chicken'], dates, [R('Schnitzel', '500 g chicken thighs')], sunday), [['Past the date', ['milk']], ['In this week’s meals', ['chicken']], ['Everything else', ['rice']]]);
  assert.deepEqual(useFirst([{ name: 'a' }, { name: 'rice', stored: 'rice' }, { name: 'milk', stored: 'milk' }], dates).map((i) => i.name), ['milk', 'rice', 'a']);
});
