// The features that sit beside the sync: groups, suggestions, the switcher and "What can I make"
import test from 'node:test';
import assert from 'node:assert/strict';
import { groupOf, groupsBy } from '../docs/sidebar.js';

const R = (name, o = {}) => ({ name, tags: ['recipe'], types: [], season: [], cuisine: '', minutes: null, madeAt: null, scale: 1, ingredients: '', ...o });
const NOW = new Date(2026, 11, 26, 12).getTime(), ago = (days) => new Date(NOW - days * 86400000);
const LIST = [
  R('Arayes', { types: ['beef', 'lamb'], cuisine: 'Lebanese', minutes: 30, madeAt: ago(3), tags: ['recipe', 'Braai', 'favourite'] }),
  R('Curry', { types: ['beef'], cuisine: 'indian', minutes: 61, madeAt: ago(90), tags: ['recipe', 'braai', 'winter'], season: ['winter'] }),
  R('Soup', { cuisine: 'Indian', minutes: 45 }),
];
const shape = (by) => groupsBy(LIST, by, NOW).map((g) => [g.label, g.list.map((r) => r.name).join()]);

test('recipes in groups', () => {
  assert.deepEqual(shape('type'), [['Beef', 'Arayes,Curry'], ['Lamb', 'Arayes'], ['No type', 'Soup']]);
  assert.deepEqual(shape('season'), [['Winter', 'Curry'], ['No season', 'Arayes,Soup']]);
  assert.deepEqual(shape('cuisine'), [['indian', 'Curry,Soup'], ['Lebanese', 'Arayes']]);
  assert.deepEqual(shape('time'), [['30 min or less', 'Arayes'], ['30 min to 1 hour', 'Soup'], ['Over 1 hour', 'Curry']]);
  assert.deepEqual(shape('made'), [['In the last 2 weeks', 'Arayes'], ['Over 2 months ago', 'Curry'], ['Not made yet', 'Soup']]);
  assert.deepEqual(shape('tag'), [['Braai', 'Arayes,Curry']]);
  assert.equal(groupsBy([R('x')], 'cuisine')[0].label, 'No cuisine');
  assert.deepEqual([groupOf(LIST, 'favourites').list.length, groupOf(LIST, 'type:beef').list.length, groupOf(LIST, 'nope:x'), groupOf(LIST, '')], [1, 2, null, null]);
});
