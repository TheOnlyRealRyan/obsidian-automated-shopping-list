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
    names: (place = 'dinners-photos') => [...(boxes.get(place)?.keys() ?? [])].map((u) => decodeURIComponent(u.split('/photo/')[1])),
  };
}
const drive = (answer = (name) => ({ type: 'image/jpeg', data: 'of ' + name })) => {
  const s = { asked: [], small: [], calls: [], connected: true, s: {}, change(fn) { fn(this.s); }, ask: async (action, q) => {
    s.calls.push(q.small ? 'small' : action);
    if (action === 'image') { s.asked.push(q.name); return answer(q.name); }
    (q.small ? s.small : s.asked).push(...q.names);
    return { images: Object.fromEntries(await Promise.all(q.names.map(async (n) => [n, await answer(n, q.small)]))) };
  } };
  return s;
};
const settle = () => new Promise((done) => setTimeout(done, 20));
const either = (name, small) => ({ type: 'image/png', data: (small ? 'small ' : 'sharp ') + name });

test('photos are fetched in the background, the first cards first, and only once', async () => {
  const disk = fakeDisk(), store = drive(), p = photoStore({ store, disk });
  await p.warm(['a.jpg', 'b c.jpg', "mom's.jpg"], ["mom's.jpg"]); await settle();
  assert.deepEqual(store.asked, ["mom's.jpg", 'a.jpg', 'b c.jpg']);
  assert.deepEqual(store.small, store.asked);
  await p.warm(['a.jpg', 'b c.jpg', "mom's.jpg"], ["mom's.jpg"]); await settle();
  assert.equal(store.calls.length, 2);
  const later = drive(), q = photoStore({ store: later, disk }); // the next visit, without a signal
  later.connected = false;
  assert.equal(await q.get('b c.jpg'), 'data:image/jpeg;base64,of b c.jpg');
  assert.equal(await q.get('new.jpg'), '');
  assert.equal(await q.card('new.jpg'), '');
  assert.equal(later.calls.length, 0);
});

test('photos no recipe uses go, and old ones are fetched again', async () => {
  const disk = fakeDisk(), store = drive(); let now = 1e12;
  const p = photoStore({ store, disk, now: () => now });
  await p.warm(['a.jpg', 'b.jpg']); await settle();
  await p.warm(['a.jpg']); await settle();
  assert.deepEqual(disk.names(), ['a.jpg']);
  assert.deepEqual(disk.names('dinners-previews'), ['a.jpg']);
  await p.warm([]); await settle();
  assert.deepEqual(disk.names(), ['a.jpg']); // no recipes read yet is no reason to throw photos away
  now += 8 * 864e5; await p.warm(['a.jpg']); await settle();
  assert.deepEqual(store.asked, ['a.jpg', 'b.jpg', 'a.jpg']);
  assert.deepEqual(store.small, ['a.jpg', 'b.jpg', 'a.jpg']);
});

test('a card shows the small photo first and the sharp one after it, and later the sharp one alone', async () => {
  let arrive;
  const store = drive((n, small) => (small ? either(n, small) : new Promise((done) => { arrive = () => done(either(n)); }))), disk = fakeDisk(), p = photoStore({ store, disk }), seen = [];
  const warm = p.warm(['a']), drawn = p.draw('a', (src) => { seen.push(src.split(',')[1]); });
  await warm; await settle();
  assert.deepEqual(seen, ['small a']);
  assert.equal((await p.card('a')).split(',')[1], 'small a');
  arrive(); await drawn; await settle();
  assert.deepEqual(seen, ['small a', 'sharp a']);
  assert.equal((await p.card('a')).split(',')[1], 'sharp a');
  const again = []; await photoStore({ store, disk }).draw('a', (src) => { again.push(src.split(',')[1]); });
  assert.deepEqual(again, ['sharp a']);
});

test('one that is on its way is not fetched twice, and a missing one is not asked for again', async () => {
  const store = drive((name) => (name === 'gone.jpg' ? { missing: true } : { type: 'image/png', data: 'x' })), p = photoStore({ store, disk: fakeDisk() });
  await Promise.all([p.warm(['a.jpg', 'gone.jpg']), p.warm(['a.jpg', 'gone.jpg'])]); await settle(); await p.warm(['a.jpg', 'gone.jpg']); await settle();
  assert.equal(await p.get('a.jpg'), 'data:image/png;base64,x');
  assert.equal(await p.get('gone.jpg'), '');
  assert.deepEqual([...store.asked].sort(), ['a.jpg', 'gone.jpg']);
  assert.deepEqual([...store.small].sort(), ['a.jpg', 'gone.jpg']);
});

test('without a signal it stops and goes on after the next sync', async () => {
  let off = true;
  const store = drive((name) => { if (off) throw Object.assign(new Error('off'), { offline: true }); return { type: 'image/png', data: name }; }), disk = fakeDisk(), p = photoStore({ store, disk });
  await p.warm(['a', 'b', 'c', 'd']); await settle();
  assert.equal(store.calls.length, 2); // one for the small ones, one for the sharp ones
  off = false; await p.warm(['a', 'b', 'c', 'd']); await settle();
  assert.deepEqual(disk.names().sort(), ['a', 'b', 'c', 'd']);
  assert.deepEqual(disk.names('dinners-previews').sort(), ['a', 'b', 'c', 'd']);
});

test('signing out removes the photos, also one that arrives after it', async () => {
  let arrive;
  const disk = fakeDisk(), store = drive((name, small) => (name === 'slow' && !small ? new Promise((done) => { arrive = () => done({ type: 'image/png', data: 'x' }); }) : { type: 'image/png', data: 'x' })), p = photoStore({ store, disk });
  await p.warm(['a']); await settle(); await p.warm(['a', 'slow']); await settle();
  assert.deepEqual(disk.names(), ['a']);
  await p.clear(); arrive(); await settle();
  assert.deepEqual([...disk.names(), ...disk.names('dinners-previews')], []);
});

test('it works without a place to keep photos', async () => {
  const p = photoStore({ store: drive(), disk: undefined });
  await p.warm(['a']); await settle();
  assert.equal(await p.get('a'), 'data:image/jpeg;base64,of a');
  p.put('b', 'data:mine'); assert.equal(await p.get('b'), 'data:mine'); assert.equal(await p.card('b'), 'data:mine');
});

test('many photos come in few requests, and one that Drive did not send is left out', async () => {
  const names = Array.from({ length: 40 }, (_, i) => i + '.jpg'), disk = fakeDisk(), store = drive((n) => (n === '3.jpg' ? undefined : { type: 'image/png', data: n })), p = photoStore({ store, disk });
  await p.warm(names); await settle();
  assert.deepEqual(store.calls, ['small', 'small', 'small', 'small', 'small', 'images', 'images', 'images', 'images']);
  assert.deepEqual(disk.names().sort(), names.filter((n) => n !== '3.jpg').sort());
});

test('a list asks for the small photos it is missing together, never for sharp ones, and not again for one that does not exist', async () => {
  const store = drive((n, small) => (n === 'gone.jpg' ? { missing: true } : either(n, small))), p = photoStore({ store, disk: fakeDisk() });
  const names = [...'abcdefghi'].map((x) => x + '.jpg').concat('gone.jpg');
  const got = await Promise.all(names.map((n) => p.thumb(n)));
  assert.equal(got[0], 'data:image/png;base64,small a.jpg');
  assert.equal(got[9], '');
  assert.deepEqual(store.calls, ['small', 'small']); // ten photos, eight in a request
  await Promise.all(names.map((n) => p.thumb(n)));
  assert.equal(store.calls.length, 2);
});

test('older sharp photos reopen offline while the recent ones stay in memory', async () => {
  const disk = fakeDisk(), box = await disk.open('dinners-photos');
  for (let i = 0; i < 20; i++) await box.put('./photo/' + i, new Response('photo ' + i));
  const p = photoStore({ disk, store: { connected: false, s: {} } });
  for (let i = 0; i < 20; i++) assert.equal(await p.get(String(i)), 'photo ' + i);
  await box.put('./photo/0', new Response('reread'));
  await box.delete('./photo/19');
  assert.equal(await p.get('0'), 'reread');
  assert.equal(await p.get('19'), 'photo 19');
  await p.clear();
  assert.equal(await p.get('19'), '');
});

test('without disk storage, cycling through photos keeps the only copies', async () => {
  const store = drive(), p = photoStore({ store, disk: null });
  for (let i = 0; i < 20; i++) await p.get(String(i));
  store.connected = false;
  assert.match(await p.get('0'), /of 0$/);
});
