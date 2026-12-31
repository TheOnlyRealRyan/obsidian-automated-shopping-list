// Signing up with the access password, and what the new person can and cannot reach. Against the real Code.gs
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../docs/vault.js';
import * as P from '../docs/people.js';
import { bookOf, goalsOf, logOf } from '../docs/store.js';
import { world } from './sync.test.mjs';

const settle = async (s) => { while (s.busy) await s.busy.catch(() => {}); };
const ask = (w, action, q) => w.post('', { action, ...q });
const join = (w, name, password = 'my own one', access = 'let-me-join') => ask(w, 'join', { access, name, password });
const as = async (w, who, key) => { const s = await w.browser(); s.own = P.PLANNERS[who] ?? ''; s.goals = goalsOf(who); s.log = logOf(who); s.private = who === 'Ryan' ? true : s.goals; s.change((x) => { x.key = key; x.synced = 0; x.files = {}; }); await s.sync(); return s; };
afterEach(() => P.setPeople([]));

test('the access password comes first, then a name nobody has and a password of eight characters', async () => {
  const w = world();
  assert.equal((await ask(w, 'join', { access: 'letmein-1' })).error, 'access');
  assert.equal((await join(w, 'Anna', 'my own one', 'x')).error, 'access');
  assert.deepEqual(await ask(w, 'join', { access: 'let-me-join' }), { ok: true });
  for (const name of ['', 'A, B', 'x|y', '../x', '[[x]]', 'a'.repeat(21)]) assert.match((await join(w, name)).error, /letters/);
  assert.match((await join(w, 'Anna', 'short')).error, /8 characters/);
  for (const name of ['ryan', 'Guest', 'ABBY']) assert.equal((await join(w, name)).error, 'taken');
  const r = await join(w, 'anna Marie');
  assert.deepEqual([r.name, r.key.length, r.people], ['Anna Marie', 64, [{ name: 'Anna Marie', slug: 'annamarie' }]]);
  assert.equal((await join(w, 'Anna-Marie')).error, 'taken');
  assert.ok(!JSON.stringify(w.props).includes('my own one'));
  assert.equal((await join(w, 'constructor')).name, 'Constructor');
  for (let i = 0; i < 20; i++) await ask(w, 'join', { access: 'x' });
  assert.equal((await join(w, 'Ben')).error, 'wait');
});

test('each signs in with their own password, and changing one leaves the others signed in', async () => {
  const w = world(), login = (user, password) => ask(w, 'login', { user, password });
  const { key } = await join(w, 'Anna'), shared = (await login('Ryan', 'letmein-1')).key;
  assert.equal((await login('anna', 'my own one')).key, key); assert.notEqual(key, shared);
  for (const [who, p] of [['Anna', 'letmein-1'], ['Anna', 'let-me-join'], ['Ryan', 'my own one'], ['Nobody', 'letmein-1']]) assert.equal((await login(who, p)).error, 'password');
  assert.equal((await ask(w, 'password', { key, old: 'letmein-1', password: 'another one' })).error, 'password');
  const next = (await ask(w, 'password', { key, old: 'my own one', password: 'another one' })).key;
  assert.equal((await ask(w, 'sync', { key })).error, 'key'); assert.ok((await ask(w, 'sync', { key: next })).files); assert.ok((await ask(w, 'sync', { key: shared })).files);
  await ask(w, 'password', { key: shared, old: 'letmein-1', password: 'something else' });
  assert.ok((await ask(w, 'sync', { key: next })).files); assert.equal((await ask(w, 'sync', { key: shared })).error, 'key');
});

test('a new person has their own plan, lists, recipes and meals, and other browsers hear of them', async () => {
  const w = world(), ryan = await as(w, 'Ryan', (await ask(w, 'login', { password: 'letmein-1' })).key), r = await join(w, 'Zoë');
  P.setPeople(r.people); assert.equal(P.PLANNERS['Zoë'], 'zoe'); assert.equal(P.hasOwnPassword('Zoë'), true); assert.equal(P.hasOwnPassword('Ryan'), false);
  const zoe = await as(w, 'Zoë', r.key); assert.deepEqual([...zoe.view().recipes.keys()], []);
  zoe.add({ doc: 'plan', do: 'plan', row: 1, day: 'Tue', from: '', to: 'Pap', link: true }, { doc: 'kitchen', do: 'kitchen', item: 'egg', on: true }, { doc: 'recipe/pap', do: 'new', name: 'Pap', text: V.newRecipe('Pap', { ingredients: 'maize meal' }) });
  await settle(zoe);
  assert.match(w.obsidian.text('Dinner Plan Zoë'), /Tue \| \[\[Pap\]\]/); assert.match(w.obsidian.text('In the kitchen Zoë'), /- egg/); assert.ok(w.obsidian.text('Pap (Zoë)'));
  assert.doesNotMatch(w.obsidian.text('Dinner Plan'), /Pap/);
  P.setPeople([]); let met = null; ryan.met = (l) => { met = l; };
  await ryan.sync();
  assert.deepEqual(met, [{ name: 'Zoë', slug: 'zoe' }]); assert.ok(P.MEMBERS.includes('Zoë'));
  assert.deepEqual([[...ryan.view().recipes.keys()], [...ryan.view().books[bookOf('Zoë')].keys()]], [['lasagna'], ['pap']]);
});

test('the goals of a new person are for their own key, and that key opens no other goals', async () => {
  const w = world(), { key } = await join(w, 'Anna'), shared = (await ask(w, 'login', { password: 'letmein-1' })).key, guest = (await ask(w, 'login', { user: 'Guest', password: 'look-only' })).key;
  const goals = await ask(w, 'create', { key, kind: 'goals-anna', text: 'secret of Anna' }); await ask(w, 'create', { key: shared, kind: 'goals', text: 'secret of Ryan' });
  const seen = async (k, mine) => (await ask(w, 'sync', { key: k, private: mine, me: 'anna' })).files.filter((f) => f.kind.startsWith('goals')).map((f) => f.kind);
  assert.deepEqual([await seen(key, 'goals-anna'), await seen(key, true), await seen(shared, true), await seen(shared, 'goals-anna'), await seen(guest, 'goals-anna')], [['goals-anna'], [], ['goals'], [], []]);
  assert.match((await ask(w, 'create', { key: shared, kind: 'goals-anna', text: 'x' })).error, /not one the site/);
  assert.match((await ask(w, 'create', { key, kind: 'goals', text: 'x' })).error, /not one the site/);
  assert.match((await ask(w, 'write', { key: shared, id: goals.id, ver: 'x', text: 'x' })).error, /not one the site/);
  assert.equal((await ask(w, 'write', { key, id: goals.id, ver: goals.ver, text: 'new' })).error, undefined);
});
