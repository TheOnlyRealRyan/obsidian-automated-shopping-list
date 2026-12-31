// People, their swipes and what becomes of a match.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../docs/vault.js';
import * as P from '../docs/people.js';
import { deckFor } from '../docs/match.js';
import { world } from './sync.test.mjs';

const at = '2026-12-27';
const vote = (who, name, yes = true, day = at) => ({ doc: 'people', do: 'vote', who, name, yes, at: day });
const settle = async (s) => { while (s.busy) await s.busy.catch(() => {}); };

test('the note: one vote each, favourites, and the rest of it left alone', () => {
  let t = P.setVote(P.PEOPLE, vote('Micaela', 'Lasagna', false));
  t = P.setVote(t, vote('Micaela', 'Lasagna'));
  assert.equal(t, '# Dinner people\n\n## Votes\n\n- [[Lasagna]]: Micaela yes 2026-12-27\n\n## Matches\n\n## Favourites\n');
  assert.deepEqual(P.readPeople(t).votes, [{ name: 'Lasagna', who: 'Micaela', yes: true, at }]);
  assert.deepEqual(P.readPeople(P.setVote(t, vote('Micaela', 'Lasagna', null))).votes, []);
  let f = P.setFavourite('My own note', { who: 'Abby', name: 'Curry', on: true });
  assert.equal(f, 'My own note\n\n## Favourites\n\n- [[Curry]]: Abby\n');
  f = P.setFavourite(f, { who: 'Micaela', name: 'curry', on: true });
  assert.deepEqual(P.readPeople(f).liked, [{ name: 'curry', who: ['Abby', 'Micaela'] }]);
  assert.equal(P.setFavourite(f, { who: 'Abby', name: 'Curry', on: true }), f);
  assert.deepEqual(P.readPeople(P.setFavourite(P.setFavourite(f, { who: 'Abby', name: 'Curry', on: false }), { who: 'Micaela', name: 'Curry', on: false })).liked, []);
});

test('a match needs both who swipe, and votes that have not lapsed', () => {
  let t = P.setVote(P.setVote(P.PEOPLE, vote('Ryan', 'Lasagna')), vote('Abby', 'Lasagna'));
  assert.deepEqual(P.agreed(t, at), []);
  assert.deepEqual(P.agreed(P.setVote(t, vote('Micaela', 'Lasagna', false)), at), []);
  t = P.setVote(t, vote('Micaela', 'lasagna'));
  assert.equal(P.agreed(t, at).length, 1);
  assert.deepEqual(P.agreed(t, '2027-01-10'), []);
  const done = P.setMatch(t, { name: 'Lasagna', at });
  assert.deepEqual([P.readPeople(done).votes, P.readPeople(done).matches], [[], [{ name: 'Lasagna', at }]]);
  assert.equal(P.setMatch(done, { name: 'Lasagna', at }), done);
});

test('two devices swipe at once: both votes are kept, and the match is planned once', async () => {
  const w = world();
  w.obsidian.add('Curry.md', 'R', V.newRecipe('Curry', { ingredients: '1 onion' }));
  const a = await w.browser(), b = await w.browser();
  a.add(vote('Ryan', 'Curry')); b.add(vote('Micaela', 'Curry'));
  await settle(a); await settle(b);
  await a.sync(); await b.sync();
  for (const s of [a, b]) {
    assert.deepEqual(P.agreed(s.file('people').text, at), ['Curry']);
    s.add({ doc: 'people', do: 'match', name: 'Curry', at });
  }
  await settle(a); await settle(b);
  assert.deepEqual(V.readPlan(w.obsidian.text('Dinner Plan')).map((d) => d.name), ['Lasagna', '']); // the day is theirs to choose
  assert.equal(P.readPeople(w.obsidian.text('Dinner People')).matches.length, 1);
  assert.deepEqual([a.notes, b.notes], [[], []]);
});

test('the deck leaves out what is voted on, planned or matched', () => {
  const r = (name) => ({ ...V.readRecipe(name, V.newRecipe(name, { ingredients: '1 egg' })), minutes: 20, madeAt: null });
  const deck = (note) => deckFor({ recipes: ['A', 'B', 'C', 'D', 'E'].map(r), days: [{ day: 'Mon', name: 'A' }, { day: 'Tue', name: '' }], season: 'summer', me: 'Ryan', today: at, note }).map((x) => x.name);
  const note = { votes: [vote('Ryan', 'B', false), vote('Micaela', 'E')], matches: [{ name: 'C', at }] };
  assert.deepEqual(deck(note), ['E', 'D']);
  assert.ok(deck({ ...note, votes: [vote('Ryan', 'B', false, '2026-12-01')] }).includes('B'));
});

test('clearing swipes: one person’s or everyone’s, and the matches go with them', () => {
  let text = P.PEOPLE;
  for (const who of ['Ryan', 'Micaela']) text = P.setVote(text, { who, name: 'Curry', yes: true, at });
  text = P.setMatch(text, { name: 'Curry', at });
  for (const who of ['Ryan', 'Micaela']) text = P.setVote(text, { who, name: 'Soup', yes: false, at });
  const one = P.readPeople(P.clearSwipes(text, { who: 'Ryan' })), none = P.readPeople(P.clearSwipes(text, {}));
  assert.deepEqual([one.votes.map((v) => v.who), one.matches.length], [['Micaela'], 0]);
  assert.deepEqual([none.votes.length, none.matches.length], [0, 0]);
});

test('Abby has her own plan, list, history and recipes', async () => {
  const w = world(), ryan = await w.browser(), abby = await w.browser();
  abby.own = 'abby'; abby.change(() => {});
  assert.deepEqual(V.readPlan(abby.view().plan).map((d) => d.name), ['', '', '', '', '', '', '']);
  const before = ['Dinner Plan', 'Lasagna', 'Master Shopping List'].map(w.obsidian.text);
  abby.add({ doc: 'plan', do: 'plan', row: 1, day: 'Tue', from: '', to: 'Lasagna', link: true }, { doc: 'plan', do: 'plan', day: '2027-01-12', from: '', to: 'Lasagna', link: true },
    { doc: 'shop', do: 'tick', item: 'egg', on: true }, { doc: 'kitchen', do: 'kitchen', item: 'egg', on: true }, { doc: 'history', do: 'cook', on: true, name: 'Lasagna', at: '2026-12-27T18:00' },
    { doc: 'recipe/lasagna', do: 'prop', key: 'last made', value: '2026-12-27' }, { doc: 'recipe/lasagna', do: 'prop', key: 'scale', value: 2 });
  assert.equal(abby.portions('Lasagna'), 2);
  await settle(abby);
  assert.deepEqual(['Dinner Plan', 'Lasagna', 'Master Shopping List'].map(w.obsidian.text), before);
  assert.match(w.obsidian.text('Dinner Plan Abby'), /Tue \| \[\[Lasagna\]\]/);
  assert.match(w.obsidian.text('Dinner Weeks Abby'), /portions of lasagna: 2[^]*2027-01-12 \| \[\[Lasagna\]\]/);
  assert.match(w.obsidian.text('Cooking History Abby'), /Lasagna/); assert.match(w.obsidian.text('In the kitchen Abby'), /- egg/); assert.match(w.obsidian.text('Shopping List Abby'), /> - egg/);
  assert.deepEqual([abby.portions('Lasagna'), V.readPlan(abby.view().plan)[1].name, abby.notes], [2, 'Lasagna', []]);
  await ryan.sync();
  assert.deepEqual([V.readPlan(ryan.view().plan).map((d) => d.name), V.readTicks(ryan.view().shop).size, ryan.view().kitchen, ryan.view().weeks], [['Lasagna', ''], 0, '', '']);
  abby.add({ doc: 'recipe/curry', do: 'new', name: 'Curry', text: V.newRecipe('Curry', { ingredients: '1 onion' }) }); await settle(abby); await ryan.sync();
  assert.deepEqual([ryan.view().recipes.has('curry'), abby.view().recipes.has('curry'), abby.view().recipes.has('lasagna')], [false, true, false]);
});

test('Leandre has a plan apart from Abby and from the shared one', async () => {
  const w = world(), abby = await w.browser(), leandre = await w.browser();
  abby.own = P.PLANNERS.Abby; leandre.own = P.PLANNERS.Leandre; for (const s of [abby, leandre]) s.change(() => {});
  leandre.add({ doc: 'plan', do: 'plan', row: 1, day: 'Tue', from: '', to: 'Lasagna', link: true }, { doc: 'kitchen', do: 'kitchen', item: 'egg', on: true }); await settle(leandre); await abby.sync();
  assert.match(w.obsidian.text('Dinner Plan Leandre'), /Tue \| \[\[Lasagna\]\]/); assert.match(w.obsidian.text('In the kitchen Leandre'), /- egg/);
  assert.deepEqual([V.readPlan(abby.view().plan)[1].name, abby.view().kitchen.includes('egg')], ['', false]);
});

test('what Abby cooks and removes leaves the shared history and the date in the recipe alone, and the other way round', async () => {
  const w = world(), ryan = await w.browser(), abby = await w.browser(), cook = (on, at) => ({ doc: 'history', do: 'cook', on, name: 'Lasagna', at }), made = (value) => ({ doc: 'recipe/lasagna', do: 'prop', key: 'last made', value });
  abby.own = 'abby'; abby.change(() => {});
  ryan.add(cook(true, '2026-12-20T18:00'), made('2026-12-20T18:00')); await settle(ryan); await abby.sync();
  assert.doesNotMatch(abby.view().history, /Lasagna/);
  const shared = () => ['Cooking History', 'Lasagna'].map(w.obsidian.text), before = shared();
  abby.add(cook(true, '2026-12-27T18:00'), made('2026-12-27T18:00')); await settle(abby);
  assert.deepEqual(shared(), before); assert.match(w.obsidian.text('Cooking History Abby'), /2026-12-27 18:00 \| \[\[Lasagna/);
  assert.doesNotMatch(w.obsidian.text('Cooking History Abby'), /2026-12-20/);
  await ryan.sync(); assert.doesNotMatch(ryan.view().history, /2026-12-27/);
  const hers = w.obsidian.text('Cooking History Abby');
  ryan.add(cook(false, '2026-12-20T18:00'), made(null)); await settle(ryan);
  assert.equal(w.obsidian.text('Cooking History Abby'), hers);
  const after = shared(); await abby.sync();
  abby.add(cook(false, '2026-12-27T18:00'), made(null)); await settle(abby);
  assert.deepEqual(shared(), after); assert.doesNotMatch(w.obsidian.text('Cooking History Abby'), /Lasagna/);
});

test('a guest has another password, reads everything, and the script refuses the rest', async () => {
  const w = world(), login = (user, password) => w.post('', { action: 'login', user, password });
  assert.equal((await login('Guest', 'letmein-1')).error, 'password');
  assert.equal((await login('Ryan', 'look-only')).error, 'password');
  const { key } = await login('Guest', 'look-only'), member = (await login('Abby', 'letmein-1')).key, file = (await w.post('', { action: 'sync', key })).files.find((f) => f.name === 'Lasagna');
  assert.ok(file.text); assert.notEqual(key, member);
  assert.ok((await w.post('', { action: 'image', key, name: 'a.png' })).data);
  for (const q of [{ action: 'write', id: file.id, ver: file.ver, text: 'x' }, { action: 'create', name: 'New', text: 'x' }, { action: 'create', kind: 'people', text: 'x' }, { action: 'photo', name: 'a', data: '/9j/aa' }, { action: 'page', url: 'https://a.example/' }, { action: 'password', old: 'letmein-1', password: 'something else' }, { action: 'guest' }, { action: 'toString' }])
    assert.match((await w.post('', { ...q, key })).error, /guest can look/);
  assert.equal((await w.post('', { action: 'guest', key: member })).key, key);
  assert.notEqual(w.obsidian.text('Lasagna'), 'x');
  await w.post('', { action: 'password', key: member, old: 'letmein-1', password: 'something else' });
  assert.equal((await w.post('', { action: 'sync', key })).error, 'key');
});

test('the swipe card names the few ingredients that say what a dinner is', async () => {
  const { keyItems } = await import('../docs/have.js');
  const of = (...list) => keyItems({ ingredients: list.join('\n') });
  assert.deepEqual(of('pita bread', '1 onion', '500g lamb mince', '2 cloves garlic', 'fresh parsley', 'plain yogurt', 'tahini', 'lemon juice'), ['lamb mince', 'pita bread', 'yogurt', 'tahini']);
  assert.deepEqual(of('chicken breast fillets', 'butter', 'garlic', 'apple cider vinegar', 'soy sauce', 'honey'), ['chicken breast']);
  assert.deepEqual(of('butter', 'garlic'), ['butter', 'garlic']); // nothing else to name
  assert.deepEqual(of('4 mealies, halved'), ['mealies']);
  assert.equal(of('pasta', 'spinach', 'feta', 'peas', 'bacon', 'corn', 'tofu').length, 5);
});
