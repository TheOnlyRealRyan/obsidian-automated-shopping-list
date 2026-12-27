// People, their swipes and what becomes of a match.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../docs/vault.js';
import * as P from '../docs/people.js';
import { deckFor } from '../docs/match.js';
import { world } from './sync.test.mjs';

const at = '2026-12-27';
const vote = (who, name, yes = true, day = at) => ({ doc: 'people', do: 'vote', who, name, yes, at: day });
const person = (who, on = true) => ({ doc: 'people', do: 'person', who, on });
const settle = async (s) => { while (s.busy) await s.busy.catch(() => {}); };

test('the note: people, one vote each, and the rest of it left alone', () => {
  let t = P.setPerson(P.setPerson(P.PEOPLE, { who: 'Ryan', on: true }), { who: 'Sam Lee', on: true });
  t = P.setVote(t, vote('Sam Lee', 'Lasagna', false));
  t = P.setVote(t, vote('Sam Lee', 'Lasagna'));
  assert.equal(t, '# Dinner people\n\n## People\n\n- Ryan\n- Sam Lee\n\n## Votes\n\n- [[Lasagna]]: Sam Lee yes 2026-12-27\n\n## Matches\n');
  assert.deepEqual(P.readPeople(t).votes, [{ name: 'Lasagna', who: 'Sam Lee', yes: true, at }]);
  assert.deepEqual(P.readPeople(P.setPerson(t, { who: 'sam lee', on: false })), { people: ['Ryan'], votes: [], matches: [] });
  assert.deepEqual(P.readPeople(P.setVote(t, vote('Sam Lee', 'Lasagna', null))).votes, []);
  assert.equal(P.setPerson('My own note', { who: 'Ryan', on: true }), 'My own note\n\n## People\n\n- Ryan\n');
  assert.equal(P.setPerson(P.PEOPLE.replace(/\n/g, '\r\n'), { who: 'Ryan', on: true }).replace(/\r\n/g, '').includes('\n'), false);
});

test('a match needs everyone, at least two people, and votes that have not lapsed', () => {
  let t = P.setVote(P.setPerson(P.PEOPLE, { who: 'Ryan', on: true }), vote('Ryan', 'Lasagna'));
  assert.deepEqual(P.agreed(t, at), []);
  t = P.setPerson(t, { who: 'Sam', on: true });
  assert.deepEqual(P.agreed(P.setVote(t, vote('Sam', 'Lasagna', false)), at), []);
  t = P.setVote(t, vote('Sam', 'lasagna'));
  assert.equal(P.agreed(t, at).length, 1);
  assert.deepEqual(P.agreed(t, '2027-01-10'), []);
  assert.deepEqual(P.agreed(P.setPerson(t, { who: 'Kim', on: true }), at), []);
  const done = P.setMatch(t, { name: 'Lasagna', at });
  assert.deepEqual(P.readPeople(done), { people: ['Ryan', 'Sam'], votes: [], matches: [{ name: 'Lasagna', at }] });
  assert.equal(P.setMatch(done, { name: 'Lasagna', at }), done);
});

test('two devices swipe at once: both votes are kept, and the match is planned once', async () => {
  const w = world();
  w.obsidian.add('Curry.md', 'R', V.newRecipe('Curry', { ingredients: '1 onion' }));
  const a = await w.browser(), b = await w.browser();
  a.add(person('Ryan')); await settle(a); b.add(person('Sam')); await settle(b);
  a.add(vote('Ryan', 'Curry')); b.add(vote('Sam', 'Curry'));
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
  const note = { people: ['Ryan', 'Sam'], votes: [vote('Ryan', 'B', false), vote('Sam', 'E')], matches: [{ name: 'C', at }] };
  assert.deepEqual(deck(note), ['E', 'D']);
  assert.ok(deck({ ...note, votes: [vote('Ryan', 'B', false, '2026-12-01')] }).includes('B'));
});

test('clearing swipes: one person’s or everyone’s, and the matches go with them', () => {
  let text = P.PEOPLE;
  for (const who of ['Ryan', 'Sam']) text = P.setPerson(text, { who, on: true });
  for (const who of ['Ryan', 'Sam']) text = P.setVote(text, { who, name: 'Curry', yes: true, at });
  text = P.setMatch(text, { name: 'Curry', at });
  for (const who of ['Ryan', 'Sam']) text = P.setVote(text, { who, name: 'Soup', yes: false, at });
  const one = P.readPeople(P.clearSwipes(text, { who: 'Ryan' })), none = P.readPeople(P.clearSwipes(text, {}));
  assert.deepEqual([one.votes.map((v) => v.who), one.matches.length], [['Sam'], 0]);
  assert.deepEqual([none.votes.length, none.people.length, none.matches.length], [0, 2, 0]);
});
