// The features that sit beside the sync: groups, suggestions, the switcher and "In my fridge"
import test from 'node:test';
import assert from 'node:assert/strict';
import { groupOf, groupsBy } from '../docs/sidebar.js';
import { fillDays, isWeekday, rank, thrift } from '../docs/suggest.js';
import { course, deal, pegs, turnTo } from '../docs/roulette.js';
import { fanfare, thump } from '../docs/sounds.js';
import { gapsOf, unhealthy } from '../docs/check.js';
import { readRecipe } from '../docs/vault.js';
import { factsOf, withSides } from '../docs/facts.js';
import { clock, spoken as spell, times as timesIn } from '../docs/cook.js';
import { lookup, score, uses } from '../docs/switcher.js';
import { allItems, byHome, counter, covers, fridgeItems, mainItems, matching, mostHad, mostUsed, rankByHave, sharing, sift } from '../docs/have.js';

const R = (name, o = {}) => ({ name, tags: ['recipe'], types: [], season: [], cuisine: '', minutes: null, madeAt: null, scale: 1, ingredients: '', ...o });
const NOW = new Date(2026, 11, 26, 12).getTime(), ago = (days) => new Date(NOW - days * 86400000);
const LIST = [
  R('Arayes', { types: ['beef', 'lamb'], cuisine: 'Lebanese', minutes: 30, madeAt: ago(3), tags: ['recipe', 'Braai', 'favourite'], liked: true }),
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

const days = (...names) => ['Sat', 'Sun', 'Mon', 'Tue', 'Wed'].map((day, i) => ({ day, name: names[i] ?? '' }));
const D = (name, types, minutes, o = {}) => R(name, { types, minutes, ingredients: '1 egg', season: ['summer'], ...o });
const POOL = [
  D('Roast', ['beef'], 240), D('Steak', ['beef'], 15), D('Wrap', ['chicken'], 30), D('Pie', ['chicken'], 90), D('Fish', ['seafood'], 25), D('Dhal', ['vegetarian'], 30), D('Ribs', ['pork'], 180),
  D('Stew', ['lamb'], 30, { season: ['winter'] }), D('Fresh', ['pork'], 20, { madeAt: ago(2) }), D('Cake', ['dessert'], 20), D('Bare', ['pork'], 10, { ingredients: '' }),
];

test('empty days get different, in-season dinners, quick ones on weekdays', () => {
  for (let run = 0; run < 50; run++) {
    const picks = fillDays({ recipes: POOL, days: days('Steak'), season: 'summer', now: NOW, luck: Math.random }), names = picks.map((p) => p.name);
    assert.deepEqual(picks.map((p) => p.day), ['Sun', 'Mon', 'Tue', 'Wed']);
    assert.equal(new Set(names).size, 4);
    for (const no of ['Steak', 'Cake', 'Bare', 'Stew', 'Fresh']) assert.ok(!names.includes(no), no);
    const types = ['beef', ...names.map((n) => POOL.find((r) => r.name === n).types[0])];
    for (let i = 1; i < types.length; i++) assert.notEqual(types[i], types[i - 1], names.join());
    for (const p of picks.filter((x) => isWeekday(x.day))) assert.ok(POOL.find((r) => r.name === p.name).minutes <= 30, `${p.day} ${p.name}`);
  }
  assert.deepEqual(fillDays({ recipes: [], days: days('a', 'b', 'c', 'd'), season: 'summer' }), [{ row: 4, day: 'Wed', name: '', seen: [], among: [] }]);
  assert.equal(rank({ recipes: POOL, days: days('Steak'), names: days('Steak').map((d) => d.name), row: 1, season: 'summer', now: NOW }).length, 8);
});

test('the switcher finds recipes by ingredient', () => {
  const as = (r) => ({ name: r.name, r });
  const list = [{ name: 'Shopping', sub: 'Page' }, ...[
    R('Soup', { ingredients: '### Base\n- 500 ml chicken stock\n- 2 carrots' }),
    R('Curry', { ingredients: '- 500 g chicken breast\n- 400 ml coconut milk\n- 2 lemons' }),
    R('Chicken Pie', { ingredients: '- 1 roll puff pastry\n- 2 tbsp soy sauce' }),
    R('Pasta', { ingredients: '- 200 g feta\n- 1 lemon\n- 1 tin tomatoes' }),
  ].map(as)];
  const names = (q) => lookup(list, q).map((x) => x.name);
  assert.deepEqual(names('chicken'), ['Chicken Pie', 'Curry', 'Soup']); // the name, the ingredient, then what is made of it
  assert.deepEqual(names('lemon'), ['Curry', 'Pasta']);
  assert.deepEqual(names('Lemons'), ['Curry', 'Pasta']);
  assert.deepEqual(names('feta, tomatoes'), ['Pasta']);
  assert.deepEqual(names('coconut chicken'), ['Curry']);
  assert.deepEqual(names('chicken and feta'), []);
  assert.deepEqual(names('soy sauce'), ['Chicken Pie']);
  assert.deepEqual(names('base'), []); // a heading is not an ingredient
  assert.deepEqual(names('shop'), ['Shopping']);
  assert.match(lookup(list, 'feta')[0].sub, /feta/);
  assert.equal(uses(list[1].r, 'c'), null);
});

test('the switcher finds names by start, words and letters', () => {
  const best = (q) => ['Beef Bourguignon', 'Butter Chicken', 'Chicken Noodle Soup', 'Creme Brûlée', 'Shopping'].map((n) => [score(n, q), n]).filter(([s]) => s).sort((a, b) => b[0] - a[0]).map(([, n]) => n);
  assert.equal(best('chick')[0], 'Chicken Noodle Soup');
  assert.equal(best('soup chi')[0], 'Chicken Noodle Soup');
  assert.equal(best('brulee')[0], 'Creme Brûlée');
  assert.equal(best('bfbg')[0], 'Beef Bourguignon');
  assert.deepEqual(best('zzz'), []);
});

test('what can I make: names match the shopping list, staples stay out', () => {
  assert.deepEqual(mainItems('# Sauce\n2 cloves garlic, crushed\nsalt and pepper\n30 ml olive oil\n1 tsp ground cumin\n250 ml water\n4 chicken breast fillets\n1 cup chicken stock\n2 red pepper'), ['garlic', 'chicken breast fillets', 'chicken stock', 'red pepper']);
  const yes = [['chicken', 'chicken breast fillets'], ['tomato', 'cherry tomatoes'], ['potato', 'baby potato'], ['potatoes', 'potatoes'], ['onion', 'red onion'], ['coconut milk', 'coconut milk'], ['egg', 'eggs'], ['cheese', 'cheese'], ['mince', 'beef mince']];
  const no = [['chicken', 'chicken stock'], ['tomato', 'tomato paste'], ['garlic', 'garlic powder'], ['milk', 'coconut milk'], ['cream', 'cream cheese'], ['beef mince', 'lamb mince'], ['chicken breast', 'chicken thigh'], ['', 'egg'], ['rice', 'rice vinegar']];
  for (const [h, i] of yes) assert.ok(covers(h, i), `${h} covers ${i}`);
  for (const [h, i] of no) assert.ok(!covers(h, i), `${h} does not cover ${i}`);
  const out = rankByHave([{ r: R('A'), items: ['rice', 'peas', 'prawn'] }, { r: R('B'), items: ['rice', 'eggs'] }, { r: R('C'), items: ['tofu'] }, { r: R('D'), items: [] }], ['rice', 'egg']);
  assert.deepEqual(out.map((x) => [x.r.name, x.got, x.total, x.missing.join()]), [['B', 2, 2, ''], ['A', 1, 3, 'peas,prawn']]);
});

test('in my fridge: every ingredient once, ticked by what is at home, and filtered', () => {
  const items = allItems([R('A', { ingredients: '# Sauce\n1 lime\n2 limes\n500 g chicken thighs\nsalt' }), R('B', { ingredients: '2 limes\n1 red onion' })]);
  assert.deepEqual(items.map((i) => [i.key, i.uses]), [['chicken thigh', 1], ['lime', 2], ['red onion', 1], ['salt', 1]]);
  const all = fridgeItems(items, ['chicken', 'Lime', 'Oat bars']), of = (k) => all.find((i) => i.key === k);
  assert.deepEqual(all.filter((i) => i.stored).map((i) => i.stored), ['chicken', 'Lime', 'Oat bars']);
  assert.deepEqual([of('chicken thigh').stored, of('chicken thigh').by, of('lime').by, of('red onion').by], [undefined, 'chicken', undefined, undefined]);
  assert.deepEqual(matching(all, 'oni re').map((i) => i.key), ['red onion']);
  assert.equal(matching(all, '').length, all.length);
  const ranked = rankByHave([{ r: R('Short'), items: ['egg', 'rice'] }, { r: R('Long'), items: ['egg', 'rice', 'peas', 'ham', 'leek', 'corn'] }], ['egg', 'rice', 'peas']);
  assert.deepEqual([ranked, mostHad(ranked)].map((l) => l.map((x) => x.r.name)), [['Short', 'Long'], ['Long', 'Short']]);
  const book = [R('None', { ingredients: 'tofu\nkale\nleek' }), R('Zero', { ingredients: 'tofu' }), R('Long', { ingredients: 'egg\npeas\nham' }), R('Short', { ingredients: 'egg\npeas' })], count = counter(['egg', 'peas']);
  assert.deepEqual([...book].sort(byHome(count)).map((r) => r.name), ['Short', 'Long', 'None', 'Zero']);
  assert.deepEqual(count(book[2]), { got: 2, total: 3 });
  assert.deepEqual(mostUsed(items).map((i) => [i.key, i.uses]), [['lime', 2], ['chicken thigh', 1], ['red onion', 1], ['salt', 1]]);
});

test('in my fridge: the filters add up', () => {
  const I = (key, aisle, uses, o) => ({ key, name: key, aisle, uses, ...o });
  const all = [I('rice', 'Pantry', 9), I('honey', 'Pantry', 1, { stored: 'honey' }), I('leek', 'Fruit and vegetables', 3), I('red onion', 'Fruit and vegetables', 5, { by: 'onion' })];
  const got = (f, kept) => sift(all, f, { needed: new Set(['honey', 'leek']), kept }).map((i) => i.key).join();
  assert.equal(got({}), 'rice,honey,leek,red onion');
  assert.equal(got({ section: 'Pantry' }), 'rice,honey');
  assert.equal(got({ section: 'Pantry', planned: 'yes' }), 'honey');
  assert.equal(got({ often: 'yes', lacking: 'yes' }), 'rice,leek');
  assert.equal(got({ lacking: 'yes' }, new Map([['honey', 'honey']])), 'rice,honey,leek');
});

test('cooking: the times in a step', () => {
  assert.deepEqual(timesIn('Bake for 20-25 min, then rest 5 minutes.'), [1200, 300]);
  assert.deepEqual(timesIn('Simmer 1 h 30 min. Grill 90 seconds'), [5400, 90]);
  assert.deepEqual(timesIn('Cook 1.5 hours or 2 hrs at 180C, 4 minced cloves, 5 minis'), [5400, 7200]);
  assert.deepEqual(timesIn('Heat 30 ml oil in a 20 cm pan to 180C'), []);
  assert.deepEqual([spell(5400), spell(90), clock(5400), clock(65)], ['1 h 30 min', '1 min 30 sec', '1:30:00', '1:05']);
});

test('shared ingredients leave out staples and the recipe itself', () => {
  const a = R('A', { ingredients: '1 egg\n1 celery stick\nsalt' }), b = R('B', { ingredients: '2 eggs\nsalt\n200 g rice' }), of = sharing([a]);
  assert.deepEqual([of(b), of(a)], [['eggs'], []]);
});

test('a drink is never offered as a dinner', () => {
  const r = { ...readRecipe('Daiquiri', '---\ntags:\n  - recipe\n  - drink\n  - summer\ncook time: 10 min\n---\n### Ingredients\n- 250 g frozen strawberries\n'), minutes: 10, madeAt: null };
  assert.deepEqual([r.types, r.ingredients], [['drink'], '250 g frozen strawberries']);
  assert.deepEqual(rank({ recipes: [r], days: days(), names: [], row: 0, season: 'summer', now: NOW }), []);
  assert.deepEqual(deal({ recipes: [r], names: [], season: 'summer' }), []);
});

test('suggestions favour the kitchen and what the week already needs', () => {
  const S = (name, ingredients) => D(name, [], 30, { ingredients });
  const all = [S('Curry', '1 celery stick\n1 onion'), S('Soup', '2 celery sticks\n1 onion'), S('Tart', '1 leek\n1 onion'), S('Tacos', '200 g prawns\n1 onion'), S('Rice', '1 cup rice')];
  const names = ['Curry', ''], o = { recipes: all, days: days('Curry'), names, row: 1, season: 'summer', now: NOW };
  assert.equal(rank(o)[0].name, 'Soup');
  assert.equal(rank({ ...o, kitchen: ['prawns'] })[0].name, 'Tacos');
  const of = thrift({ recipes: all, names, row: 1, kitchen: ['prawns', 'onion'] });
  assert.deepEqual(of(all[3]).mine.length, 1); // the onion is spoken for by the curry
  assert.equal(of(all[1]).shared[0].name, 'Curry');
  assert.ok(of(all[2]).worth < of(all[1]).worth);
});

test('the wheel stops on the chosen dinner, after at least four turns', () => {
  for (const n of [1, 2, 9, 10]) for (let i = 0; i < n; i++) for (const [now, off] of [[0, 0], [1234.5, 0.5], [77, -0.5]]) {
    const end = turnTo(now, i, n, off), under = (((-end % 360) + 360) % 360) / (360 / n);
    assert.equal(Math.floor(under), i); assert.ok(end - now >= 1440 && end - now < 1800.001);
  }
  assert.deepEqual(deal({ recipes: POOL, names: ['steak', ''], season: 'summer' }).map((r) => r.name).sort(), ['Dhal', 'Fish', 'Fresh', 'Pie', 'Ribs', 'Roast', 'Wrap']);
});

test('the recipe check names what is missing', () => {
  const full = { season: ['summer'], minutes: 20, servings: '4', ingredients: '1 egg' };
  assert.deepEqual(gapsOf(R('A', full)), []);
  assert.deepEqual(gapsOf(R('B', { ...full, season: [], types: ['spice'] })), []);
  assert.deepEqual(gapsOf(R('C', { time: 'a while' })), ['season', 'time', 'servings', 'ingredients']);
  assert.deepEqual(unhealthy([R('Cake', { types: ['dessert'] }), R('A', full), R('One', { ...full, servings: '' }), R('Two', { ...full, servings: '', minutes: null })]).map((x) => x.r.name), ['Two', 'One', 'Cake']);
});

test('every peg gets one beat, evenly further apart as the wheel slows down', () => {
  assert.deepEqual([1, 2, 4, 9, 10].map(pegs), [9, 10, 12, 9, 10]);
  for (const [from, to, step] of [[0, 1440.5, 36], [0, 1799, 30], [20, 1600, 40]]) {
    const { length, beats } = course(from, to, step), gaps = beats.slice(1).map((b, i) => b - beats[i]), top = gaps.indexOf(Math.min(...gaps));
    assert.equal(beats.length, Math.floor(to / step) - Math.floor(from / step));
    assert.ok(beats[0] > 0 && beats.at(-1) <= length && Math.min(...gaps) > 50);
    gaps.slice(top + 1).forEach((x, i) => assert.ok(x > gaps[top + i])); // no beat comes early or is left out
  }
});

test('the roulette has one bass thump, without clipping or hard edges', () => {
  const d = thump(48000), power = (f) => { let a = 0, b = 0; d.forEach((v, i) => { const w = 2 * Math.PI * f * i / 48000; a += v * Math.cos(w); b += v * Math.sin(w); }); return a * a + b * b; };
  assert.deepEqual(d, thump(48000));
  assert.ok(Math.max(...d.map(Math.abs)) <= 0.9 && Math.abs(d[0]) < 0.01 && Math.abs(d.at(-1)) < 0.01);
  for (const high of [400, 1000, 2500]) assert.ok(power(70) > 20 * power(high), `${high} Hz`);
});

test('the fanfare rises to a held chord, without clipping or hard edges', () => {
  const rate = 24000, d = fanfare(rate), part = (a, b) => d.slice(a * rate, b * rate).reduce((n, v) => n + v * v, 0) / ((b - a) * rate);
  assert.ok(Math.max(...d.map(Math.abs)) <= 0.85 && Math.abs(d[0]) < 0.01 && Math.abs(d.at(-1)) < 0.01);
  assert.ok(part(0.5, 1) > part(0.1, 0.45) && part(0.5, 1) > 5 * part(1.8, 2));
});

test('the week in numbers', () => {
  const r = (name, minutes) => ({ name, minutes }), rand = (n) => 'R' + Math.round(n);
  const { rows, left } = factsOf([
    { date: 'a', name: 'Pho', r: r('Pho', 90), cost: { n: 200, own: false }, food: { kcal: 700, protein: 40, own: true } },
    { date: 'b', name: 'Stew', r: r('Stew', 30), cost: { n: 100, own: true }, food: { kcal: 500, protein: 40, own: true } },
    { date: 'c', name: 'Leftovers', r: null, cost: null, food: null },
  ], { days: 7, rand });
  assert.deepEqual(left, ['Leftovers']);
  assert.deepEqual(rows, [
    { label: 'Days with a dinner', value: '3 of 7', text: '4 days without one' },
    { label: 'Cost', value: '~R300', text: 'About R150 a dinner. Pho costs the most, R200.' },
    { label: 'Time to cook', value: '2 h', text: 'Pho takes the longest, 1 h 30 min.' },
    { label: 'Protein a serving', value: '40 g', text: '' },
  ]);
});

test('a dinner counts what its sides cost and hold', () => {
  const d = withSides({ date: 'a', name: 'Lasagna', r: {}, cost: { n: 100, own: true }, food: { kcal: 600, protein: 40, own: true } }, [{ n: 20, own: false }, null], [{ kcal: 200, protein: 5, own: false }]);
  assert.deepEqual([d.cost, d.food.protein, d.food.own, d.bare], [{ n: 120, own: false }, 45, false, false]);
  const bare = withSides({ date: 'a', name: 'Out', r: null, cost: null, food: null }, [{ n: 20, own: false }], []);
  assert.deepEqual([bare.cost.n, bare.bare, bare.food], [20, true, null]);
});
