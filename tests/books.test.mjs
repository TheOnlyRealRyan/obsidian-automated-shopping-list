// Each person's own recipes, and sharing them. Against the real Code.gs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../docs/vault.js';
import * as S from '../docs/share.js';
import * as T from '../docs/take.js';
import { PLANNERS, setPeople } from '../docs/people.js';
import { bookOf } from '../docs/store.js';
import { world } from './sync.test.mjs';

const settle = async (s) => { while (s.busy) await s.busy.catch(() => {}); };
const as = async (w, who) => { const s = await w.browser(); if (who === 'Guest') s.all = true; else s.own = PLANNERS[who] ?? ''; s.change(() => {}); return s; };
const fresh = (name, more = {}) => ({ doc: 'recipe/' + V.norm(name), do: 'new', name, text: V.newRecipe(name, { ingredients: '1 onion', directions: 'Cook.', ...more }) });
const names = (s) => [...s.view().recipes.values()].map((r) => r.name).sort();
const give = (from, me, to, name) => { const kind = bookOf(to), text = from.view().recipes.get(V.norm(name)).text, p = S.plan(from.view().books[kind], name, text, me); if (!p.has) from.add({ doc: `${kind}/${V.norm(p.name)}`, do: 'new', name: p.name, text: S.copyFor(text, me), ours: true }); return p; };
const read = (s, name) => V.readRecipe(name, s.view().recipes.get(V.norm(name)).text);

test('Abby and Leandre start with an empty book, Ryan and Micaela share one, and a guest sees all of them', async () => {
  const w = world(), [ryan, micaela, abby, leandre, guest] = await Promise.all(['Ryan', 'Micaela', 'Abby', 'Leandre', 'Guest'].map((p) => as(w, p)));
  assert.deepEqual([ryan, micaela, abby, leandre, guest].map(names), [['Lasagna'], ['Lasagna'], [], [], ['Lasagna']]);
  abby.add(fresh('Lasagna', { servings: '2' })); micaela.add(fresh('Curry')); leandre.add(fresh('Pap')); for (const s of [abby, micaela, leandre]) await settle(s);
  for (const s of [ryan, micaela, abby, leandre, guest]) await s.sync();
  assert.deepEqual([ryan, micaela, abby, leandre, guest].map(names), [['Curry', 'Lasagna'], ['Curry', 'Lasagna'], ['Lasagna'], ['Pap'], ['Curry', 'Lasagna', 'Lasagna (Abby)', 'Pap']]);
  assert.deepEqual([read(ryan, 'Lasagna').servings, read(abby, 'Lasagna').servings], ['4', '2']);
  const folder = [...w.obsidian.drive.values()].filter((f) => f.name === 'Recipes Abby'); assert.deepEqual([folder.length, folder[0].parents], [1, ['F']]);
  assert.equal([...w.obsidian.drive.values()].find((f) => f.name === 'Lasagna (Abby).md').parents[0], folder[0].id);
});

test('two versions of a recipe are edited, favourited and deleted apart', async () => {
  const w = world(), ryan = await as(w, 'Ryan'), abby = await as(w, 'Abby'), before = w.obsidian.text('Lasagna');
  abby.add(fresh('Lasagna')); await settle(abby);
  abby.add({ doc: 'recipe/lasagna', do: 'edit', fields: { ingredients: '9 eggs' } }, { doc: 'recipe/lasagna', do: 'prop', key: 'cost', value: 'R90' }, { doc: 'recipe/lasagna', do: 'photo', file: 'Mine.jpg' }); await settle(abby);
  assert.equal(w.obsidian.text('Lasagna'), before);
  assert.match(w.obsidian.text('Lasagna (Abby)'), /cost: R90[^]*Mine\.jpg[^]*9 eggs/);
  ryan.add({ doc: 'recipe/lasagna', do: 'edit', fields: { ingredients: '2 eggs' } }); await settle(ryan); await abby.sync();
  assert.equal(read(abby, 'Lasagna').ingredients, '9 eggs');
  const file = await abby.trash('Lasagna'); await ryan.sync();
  assert.deepEqual([names(abby), names(ryan)], [[], ['Lasagna']]);
  await abby.untrash(file); assert.deepEqual(names(abby), ['Lasagna']);
});

test('sharing gives a copy, replaces nothing, and is not done twice', async () => {
  const w = world(), ryan = await as(w, 'Ryan'), abby = await as(w, 'Abby');
  ryan.add({ doc: 'recipe/lasagna', do: 'tag', tag: 'favourite', on: true }, { doc: 'recipe/lasagna', do: 'prop', key: 'last made', value: '2026-12-20' }, { doc: 'recipe/lasagna', do: 'prop', key: 'scale', value: 2 });
  assert.deepEqual(give(ryan, 'Ryan', 'Abby', 'Lasagna'), { name: 'Lasagna', taken: false });
  assert.deepEqual(give(ryan, 'Ryan', 'Abby', 'Lasagna'), { has: true });
  await settle(ryan); await abby.sync();
  const got = read(abby, 'Lasagna'); assert.deepEqual([got.from, got.made, got.sized, got.tags.includes('favourite'), got.ingredients], ['Ryan', '', false, false, '1 egg']);
  assert.deepEqual(names(ryan), ['Lasagna']);
  abby.add({ doc: 'recipe/lasagna', do: 'edit', fields: { ingredients: '5 eggs' } }); await settle(abby); await ryan.sync();
  assert.equal(read(ryan, 'Lasagna').ingredients, '1 egg');
  assert.deepEqual(give(ryan, 'Ryan', 'Abby', 'Lasagna'), { name: 'Lasagna from Ryan', taken: true });
  assert.deepEqual(give(ryan, 'Ryan', 'Abby', 'Lasagna'), { has: true });
  await settle(ryan); await abby.sync(); assert.deepEqual([names(abby), read(abby, 'Lasagna').ingredients], [['Lasagna', 'Lasagna from Ryan'], '5 eggs']);
  give(abby, 'Abby', 'Micaela', 'Lasagna'); give(abby, 'Abby', 'Leandre', 'Lasagna'); await settle(abby); await ryan.sync();
  assert.deepEqual(names(ryan), ['Lasagna', 'Lasagna from Abby']);
  assert.deepEqual(names(await as(w, 'Leandre')), ['Lasagna']);
  assert.deepEqual(S.booksFor('Abby').map((b) => b.label), ['Ryan and Micaela', 'Leandre']); assert.deepEqual(S.booksFor('Micaela').map((b) => b.label), ['Abby', 'Leandre']);
});

test('a copy that gets another name in Drive does not rename the dinner on one’s own plan', async () => {
  const w = world(), ryan = await as(w, 'Ryan'), abby = await as(w, 'Abby');
  abby.add(fresh('Lasagna')); await settle(abby); // Ryan's browser has not heard of it
  w.server.down = true;
  give(ryan, 'Ryan', 'Abby', 'Lasagna'); ryan.add({ doc: 'plan', do: 'plan', row: 1, day: 'Sat', from: '', to: 'Lasagna', link: true }); await settle(ryan);
  w.server.down = false; await ryan.sync(); await abby.sync();
  assert.equal(V.readPlan(w.obsidian.text('Dinner Plan'))[1].name, 'Lasagna'); assert.deepEqual(names(abby), ['Lasagna', 'Lasagna 2']);
  assert.match(ryan.notes[0], /the shared copy was saved as Lasagna 2/);
});

test('with an older script a recipe of Abby waits, and never lands with the shared ones', async () => {
  const w = world({ old: true }), abby = await as(w, 'Abby');
  abby.add(fresh('Curry')); await settle(abby);
  assert.deepEqual([names(abby), abby.held, w.obsidian.text('Curry')], [['Curry'], 1, undefined]);
  w.update(); await abby.sync();
  assert.deepEqual([abby.waiting, !!w.obsidian.text('Curry (Abby)'), w.obsidian.text('Curry')], [0, true, undefined]);
});

test('a guest can add nothing, and a folder that is gone is made again', async () => {
  const w = world(), abby = await as(w, 'Abby'), ryan = await as(w, 'Ryan'), { key } = await w.post('', { action: 'login', user: 'Guest', password: 'look-only' });
  assert.match((await w.post('', { action: 'create', key, kind: 'recipe-abby', name: 'X', text: 'x' })).error, /guest/);
  assert.equal((await w.post('', { action: 'create', key: ryan.s.key, kind: 'recipe-x', name: 'X', text: 'x' })).error, 'unknown request');
  abby.add(fresh('Curry')); await settle(abby);
  const { drive } = w.obsidian, folder = [...drive.values()].find((f) => f.name === 'Recipes Abby');
  drive.delete(folder.id); for (const f of [...drive.values()]) if (f.parents[0] === folder.id) drive.delete(f.id);
  await ryan.sync(); await abby.sync(); assert.deepEqual([names(ryan), names(abby)], [['Lasagna'], []]);
  abby.add(fresh('Soup')); await settle(abby); await abby.sync(); assert.deepEqual(names(abby), ['Soup']);
});

test('importing copies what is picked from other profiles, and offers nothing that is there already', async () => {
  const w = world(), ryan = await as(w, 'Ryan'), abby = await as(w, 'Abby'), leandre = await as(w, 'Leandre');
  abby.add(fresh('Lasagna', { ingredients: '9 eggs' }), fresh('Pap')); leandre.add(fresh('Pap', { ingredients: '1 pap' })); for (const s of [abby, leandre]) await settle(s);
  for (const s of [ryan, abby, leandre]) await s.sync();
  const all = () => T.offers(ryan.view().books, 'Ryan');
  assert.deepEqual([all().list.map((o) => o.name + ' ' + o.label), all().labels.map((l) => l.label), all().had], [['Lasagna Abby', 'Pap Abby', 'Pap Leandre'], ['Abby', 'Leandre'], 0]);
  ryan.add(...T.copies(all().list, ryan.view().books, 'Ryan')); await settle(ryan);
  assert.deepEqual(names(ryan), ['Lasagna', 'Lasagna from Abby', 'Pap', 'Pap from Leandre']);
  assert.deepEqual([read(ryan, 'Lasagna').ingredients, read(ryan, 'Lasagna from Abby').ingredients, read(ryan, 'Pap').from], ['1 egg', '9 eggs', 'Abby']);
  assert.deepEqual([all().list.length, all().had], [0, 3]);
  ryan.add({ doc: 'recipe/pap', do: 'edit', fields: { ingredients: '2 pap' } }); await settle(ryan); await abby.sync();
  assert.equal(read(abby, 'Pap').ingredients, '1 onion');
  leandre.add(...T.copies(T.offers(leandre.view().books, 'Leandre').list, leandre.view().books, 'Leandre')); await settle(leandre); await abby.sync();
  assert.ok(names(leandre).includes('Lasagna')); assert.deepEqual(names(abby), ['Lasagna', 'Pap']);
});

test('who signed up can be imported from, and can import', async () => {
  setPeople([{ name: 'Zed', slug: 'zed' }]);
  const book = (...l) => new Map(l.map(([n, t]) => [V.norm(n), { name: n, text: V.newRecipe(n, { ingredients: t, directions: '' }) }]));
  const books = { recipe: book(['Curry', '1 onion']), 'recipe-abby': book(), 'recipe-leandre': book(), 'recipe-zed': book(['Soup', '1 leek']) };
  assert.deepEqual([T.offers(books, 'Micaela').list.map((o) => o.label), T.offers(books, 'Zed').list.map((o) => o.label)], [['Zed'], ['Ryan and Micaela']]);
  setPeople([]);
});
