import test from 'node:test';
import assert from 'node:assert/strict';
import { photoStore } from '../docs/pictures.js';

function fakeDisk() { // as much of Cache Storage as the site uses
  const boxes = new Map();
  return {
    open: async (n) => {
      if (!boxes.has(n)) boxes.set(n, new Map());
      const b = boxes.get(n), at = (k) => new URL(k.url ?? k, 'https://site.test/').href;
      return { keys: async () => [...b.keys()].map((url) => ({ url })), match: async (k) => b.get(at(k))?.clone(), put: async (k, r) => { b.set(at(k), r); }, delete: async (k) => b.delete(at(k)) };
    },
    delete: async (n) => boxes.delete(n),
    names: () => [...(boxes.get('dinners-photos')?.keys() ?? [])].map((u) => decodeURIComponent(u.split('/photo/')[1])),
  };
}
const drive = (answer = (name) => ({ type: 'image/jpeg', data: 'of ' + name })) => {
  const s = { asked: [], connected: true, s: {}, change(fn) { fn(this.s); }, ask: async (action, q) => {
    if (action === 'image') { s.asked.push(q.name); return answer(q.name); }
    s.asked.push(...q.names);
    return { images: Object.fromEntries(await Promise.all(q.names.map(async (n) => [n, await answer(n)]))) };
  } };
  return s;
};
const settle = () => new Promise((done) => setTimeout(done, 20));

test('photos are fetched in the background, the first cards first, and only once', async () => {
  const disk = fakeDisk(), store = drive(), p = photoStore({ store, disk });
  await p.warm(['a.jpg', 'b c.jpg', "mom's.jpg"], ["mom's.jpg"]); await settle();
  assert.deepEqual(store.asked, ["mom's.jpg", 'a.jpg', 'b c.jpg']);
  await p.warm(['a.jpg', 'b c.jpg', "mom's.jpg"], ["mom's.jpg"]); await settle();
  assert.equal(store.asked.length, 3);
  const later = drive(), q = photoStore({ store: later, disk }); // the next visit, without a signal
  later.connected = false;
  assert.equal(await q.get('b c.jpg'), 'data:image/jpeg;base64,of b c.jpg');
  assert.equal(await q.get('new.jpg'), '');
  assert.equal(later.asked.length, 0);
});

test('photos no recipe uses go, and old ones are fetched again', async () => {
  const disk = fakeDisk(), store = drive(); let now = 1e12;
  const p = photoStore({ store, disk, now: () => now });
  await p.warm(['a.jpg', 'b.jpg']); await settle();
  await p.warm(['a.jpg']); await settle();
  assert.deepEqual(disk.names(), ['a.jpg']);
  await p.warm([]); await settle();
  assert.deepEqual(disk.names(), ['a.jpg']); // no recipes read yet is no reason to throw photos away
  now += 8 * 864e5; await p.warm(['a.jpg']); await settle();
  assert.deepEqual(store.asked, ['a.jpg', 'b.jpg', 'a.jpg']);
});

test('one asked for while it is on its way is not fetched twice, and a missing one is not asked for again', async () => {
  const store = drive((name) => (name === 'gone.jpg' ? { missing: true } : { type: 'image/png', data: 'x' })), p = photoStore({ store, disk: fakeDisk() });
  const seen = p.get('a.jpg');
  await p.warm(['a.jpg', 'gone.jpg']); await settle(); await p.warm(['a.jpg', 'gone.jpg']); await settle();
  assert.equal(await seen, 'data:image/png;base64,x');
  assert.deepEqual([...store.asked].sort(), ['a.jpg', 'gone.jpg']);
});

test('without a signal it stops and goes on after the next sync', async () => {
  let off = true;
  const store = drive((name) => { if (off) throw Object.assign(new Error('off'), { offline: true }); return { type: 'image/png', data: name }; }), disk = fakeDisk(), p = photoStore({ store, disk });
  await p.warm(['a', 'b', 'c', 'd']); await settle();
  assert.equal(store.asked.length, 4); // one request, not repeated
  off = false; await p.warm(['a', 'b', 'c', 'd']); await settle();
  assert.deepEqual(disk.names().sort(), ['a', 'b', 'c', 'd']);
});

test('signing out removes the photos, also one that arrives after it', async () => {
  let arrive;
  const disk = fakeDisk(), store = drive((name) => (name === 'slow' ? new Promise((done) => { arrive = () => done({ type: 'image/png', data: 'x' }); }) : { type: 'image/png', data: 'x' })), p = photoStore({ store, disk });
  await p.warm(['a']); await settle(); await p.warm(['a', 'slow']); await settle();
  assert.deepEqual(disk.names(), ['a']);
  await p.clear(); arrive(); await settle();
  assert.deepEqual(disk.names(), []);
});

test('it works without a place to keep photos', async () => {
  const p = photoStore({ store: drive(), disk: undefined });
  await p.warm(['a']); await settle();
  assert.equal(await p.get('a'), 'data:image/jpeg;base64,of a');
  p.put('b', 'data:mine'); assert.equal(await p.get('b'), 'data:mine');
});

test('several photos come in one request, and a script that cannot do that yet is asked one by one', async () => {
  const names = Array.from({ length: 20 }, (_, i) => i + '.jpg'), log = [];
  const make = (knows) => ({ connected: true, s: {}, change(fn) { fn(this.s); }, ask: async (action, q) => {
    log.push(action);
    if (action === 'image') return { type: 'image/png', data: q.name };
    if (!knows) throw new Error('unknown request');
    return { images: Object.fromEntries(q.names.filter((n) => n !== '3.jpg').map((n) => [n, { type: 'image/png', data: n }])) }; // one that Drive did not send
  } });
  let disk = fakeDisk(), p = photoStore({ store: make(true), disk });
  await p.warm(names); await settle();
  assert.deepEqual(log, ['images', 'images']);
  assert.deepEqual(disk.names().sort(), names.filter((n) => n !== '3.jpg').sort());
  log.length = 0; disk = fakeDisk(); p = photoStore({ store: make(false), disk });
  await p.warm(names); await settle();
  assert.equal(log.filter((a) => a === 'image').length, 20);
  assert.deepEqual(disk.names().sort(), [...names].sort());
});

test('a card that opens while its photo is on its way waits for it', async () => {
  let arrive; const log = [];
  const p = photoStore({ disk: fakeDisk(), store: { connected: true, s: {}, change() {}, ask: (action) => { log.push(action); return new Promise((done) => { arrive = () => done({ images: { a: { type: 'image/png', data: 'x' } } }); }); } } });
  await p.warm(['a']); await settle();
  const seen = p.get('a'); await settle(); arrive();
  assert.equal(await seen, 'data:image/png;base64,x');
  assert.deepEqual(log, ['images']);
});
