// The greeting on the way in, and the photos it waits for.
import test from 'node:test';
import assert from 'node:assert/strict';
import { greeting, lines } from '../docs/welcome.js';
import { photoStore } from '../docs/pictures.js';

test('the greeting follows the hour', () => {
  assert.deepEqual([4, 5, 11, 12, 17, 18, 23].map(greeting), ['Good evening', 'Good morning', 'Good morning', 'Good afternoon', 'Good afternoon', 'Good evening', 'Good evening']);
});

test('the welcome hears of every small photo, those of the first dinners first, and can show them without asking again', async () => {
  const names = Array.from({ length: 20 }, (_, i) => i + '.jpg'), asked = [], heard = [];
  const store = { connected: true, s: {}, change() {}, ask: async (action, q) => { if (q.small) asked.push(...q.names); return { images: Object.fromEntries(q.names.map((n) => [n, { type: 'image/jpeg', data: 'x' }])) }; } };
  const p = photoStore({ store, disk: undefined }); // a private window keeps nothing
  await p.warm(names, ['15.jpg'], (here, of) => { heard.push(...here); assert.equal(of, 20); });
  assert.equal(asked[0], '15.jpg');
  assert.deepEqual([...heard].sort(), [...names].sort());
  assert.equal(await p.thumb('3.jpg'), 'data:image/jpeg;base64,x');
  assert.equal(asked.length, 20);
});

test('the chef speaks of the person\'s own things, and never of photos', () => {
  const mine = lines('Ryan', { recipes: 61, tonight: 'Lasagna', next: null, favourites: 4 }), guest = lines('', { recipes: 1, tonight: '', next: { name: 'Nachos', day: 'Thursday' }, favourites: 0 });
  assert.deepEqual([mine.length, guest.length], [5, 5]);
  assert.match(mine.join('\n'), /61 recipes[^]*Ryan[^]*Lasagna tonight[^]*4 favourites[^]*Ryan!/);
  assert.match(guest.join('\n'), /^1 recipe,[^]*Nachos on Thursday/);
  assert.doesNotMatch([...mine, ...guest, ...lines('Abby', { recipes: 0, tonight: '', next: null, favourites: 1 })].join(' '), /photo|image|picture|undefined/i);
});
