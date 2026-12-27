// node --test tests/   (VAULT=/path/to/Recipes also checks every real recipe)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as V from '../docs/vault.js';

import { lib } from '../docs/vault-scripts.js';
const PLAN = `
\`\`\`dataviewjs
await dv.view("Dev/Scripts/dinner-planner");
\`\`\`
> [!info]- Plan data (edited by the dropdowns above)
> | Day | Dinner               |     |     |
> | --- | -------------------- | --- | --- |
> | Sat | [[Lasagna]]          |     |     |
> | Sun | [[Food/Recipes/Beef Bourguignon\\|Stew]] |     |     |
> | Mon | takeaways            |     |     |
> | Sat |                      |     |     |

---
rest
`;
const made = V.newRecipe('Test Bake', { season: ['winter'], types: ['beef'], servings: '4', time: '30 min', source: 'https://a.example/x?y=1', notes: 'one\ntwo', ingredients: '# Sauce\n500 g beef mince\n1/2 onion, chopped\n# Top\ncheese', directions: 'Mix.\n2. Bake for 20 min.' });

test('a new recipe follows the vault template and reads back', () => {
  const r = V.readRecipe('Test Bake', made);
  assert.match(made, /^### Test Bake$/m);
  assert.match(made, /await dv\.view\("Dev\/Scripts\/recipe-scaler"\);/);
  assert.match(made, /> \[!info\]- Base recipe.*\n> #### Sauce\n> - 500 g beef mince\n> - 1\/2 onion, chopped\n> #### Top\n> - cheese\n\n---/);
  assert.match(made, /#### Directions\n\n1\. Mix\.\n2\. Bake for 20 min\.\n\n#### FINISH:/);
  assert.deepEqual([r.season, r.types, r.servings, r.time, r.notes, r.source], [['winter'], ['beef'], '4', '30 min', 'one\ntwo', 'https://a.example/x?y=1']);
  assert.deepEqual(V.getProp(made, 'tags'), ['recipe', 'winter', 'beef']);
  assert.equal(lib.parseIngredients(made, 'Ingredients').filter((e) => e.item).length, 3);
});

test('a changed field changes only its own lines', () => {
  const next = V.editRecipe(made, { cuisine: 'Dutch: east' });
  const diff = next.split('\n').filter((l, i) => l !== made.split('\n')[i]);
  assert.deepEqual(diff, ['cuisine: "Dutch: east"']);
  assert.equal(V.readRecipe('', next).cuisine, 'Dutch: east');
  assert.equal(V.editRecipe(next, { cuisine: '' }), made);
});

test('names with $ and unusual properties are safe', () => {
  assert.match(V.newRecipe("Pay $& Day $'", {}), /^### Pay \$& Day \$'$/m);
  const t = '---\ntags: [recipe, summer]\nother: "a: b"\n---\nx';
  assert.deepEqual(V.readRecipe('', t).season, ['summer']);
  assert.equal(V.setProp(t, 'scale', 2), '---\ntags: [recipe, summer]\nother: "a: b"\nscale: 2\n---\nx');
  assert.equal(V.setProp(V.setProp(t, 'scale', 2), 'scale', undefined), t);
  assert.equal(V.cleanName(' a/b: c?  d. '), 'ab c d');
});

test('CRLF notes stay CRLF', () => {
  const crlf = made.replace(/\n/g, '\r\n');
  const next = V.editRecipe(crlf, { directions: 'One', ingredients: '1 egg', notes: 'n', types: ['pork'] });
  assert.equal(next.replace(/\r\n/g, '').includes('\n'), false);
});

test('the plan is read and written like the planner does', () => {
  assert.deepEqual(V.readPlan(PLAN).map((r) => r.name), ['Lasagna', 'Beef Bourguignon', 'takeaways', '']);
  const { text } = V.setPlan(PLAN, { row: 3, day: 'Sat', from: '', to: 'Fish Tacos', link: true });
  assert.equal(V.readPlan(text)[3].name, 'Fish Tacos');
  assert.match(text, /\| Sat \| \[\[Fish Tacos\]\]/);
  assert.equal(text.split('> |')[0], PLAN.split('> |')[0]);
  assert.match(text, /\n\n---\nrest\n$/);
  assert.equal(V.setPlan(PLAN, { row: 0, day: 'Sat', from: 'Burgers', to: 'X', link: true }).refused, 'Lasagna');
  assert.equal(V.setPlan(PLAN, { row: 1, day: 'Sat', from: 'x', to: 'X' }).refused, '');
  assert.equal(V.readPlan('no table'), null);
});

test('ticks use the shopping planner callout', () => {
  const t = '\n# Full List\n\n> [!info]- Shopping state (ticked = already have; managed by the shopping list)\n';
  const a = V.writeTicks(t, (s) => s.add('salt').add('eggs'));
  assert.deepEqual([...V.readTicks(a)], ['eggs', 'salt']);
  assert.equal(V.writeTicks(a, (s) => s.clear()), t);
  assert.deepEqual([...V.readTicks(V.writeTicks('x', (s) => s.add('a')))], ['a']);
});

test('two days swap whole cells, and only when both are as expected', () => {
  const op = { row: 1, day: 'Sun', from: 'Beef Bourguignon', row2: 3, day2: 'Sat', to: '' };
  const { text } = V.swapPlan(PLAN, op);
  assert.deepEqual(V.readPlan(text).map((r) => r.name), ['Lasagna', '', 'takeaways', 'Beef Bourguignon']);
  assert.match(text, /\| Sat \| \[\[Food\/Recipes\/Beef Bourguignon\\\|Stew\]\]/);
  assert.equal(V.swapPlan(text, op).text, text);
  assert.equal(V.swapPlan(PLAN, { ...op, to: 'Burgers' }).refused, true);
  assert.equal(V.swapPlan(PLAN, { ...op, day2: 'Tue' }).refused, true);
});

test('tags: only the one named changes', () => {
  const t = '---\ntags:\n  - recipe\n  - Dinner\n  - winter\n---\nx';
  const on = V.setTag(t, 'favourite', true);
  assert.deepEqual(V.getProp(on, 'tags'), ['recipe', 'Dinner', 'winter', 'favourite']);
  assert.equal(V.setTag(on, 'favourite', true), on);
  assert.equal(V.setTag(on, 'Favourite', false), t);
  assert.deepEqual(V.ownTags(V.readRecipe('', on).tags), ['Dinner']);
  assert.deepEqual(['#Braai night', 'kid/lunch box', '2026', 'a.b!c', '--', 'crème'].map(V.cleanTag), ['Braai-night', 'kid/lunch-box', '', 'abc', '', 'crème']);
  assert.deepEqual(V.getProp(V.setTag('no properties', 'favourite', true), 'tags'), ['favourite']);
});

test('ideas: added, read and removed without touching the rest of the note', () => {
  const note = '# Dinner ideas\nMine, keep.\n\n## To try\n\n- Ramen: https://a.example/r?x=1\n- [Laksa](https://b.example) with prawns\n  - ask Mom\n- [x] Done already\n- [ ] Kiev - oven\n\n## Other\n- not an idea\n';
  const list = V.readIdeas(note);
  assert.deepEqual(list.map((i) => [i.name, i.note, i.link]), [['Ramen', '', 'https://a.example/r?x=1'], ['Laksa', 'with prawns\nask Mom', 'https://b.example'], ['Kiev', 'oven', '']]);
  const less = V.setIdea(note, { idea: list[1].text, on: false });
  assert.equal(less, note.replace('- [Laksa](https://b.example) with prawns\n  - ask Mom\n', ''));
  assert.equal(V.setIdea(less, { idea: list[1].text, on: true, at: 1 }), note);
  assert.equal(V.setIdea(note, { idea: 'Ramen: https://a.example/r?x=1', on: true }), note);
  assert.equal(V.setIdea('My list\n', { idea: 'Pho', on: true }), 'My list\n\n## To try\n\n- Pho\n');
  assert.equal(V.setIdea('', { idea: 'Pho', on: true }), '## To try\n\n- Pho\n');
  assert.equal(V.setIdea(V.IDEAS, { idea: 'Pho', on: true }), '# Dinner ideas\n\n## To try\n\n- Pho\n');
  assert.equal(V.setIdea('## To try\n\n## Other\nx', { idea: 'Pho', on: true }), '## To try\n\n- Pho\n\n## Other\nx');
  assert.deepEqual(V.readIdeas('no heading\n- x'), []);
  assert.ok(!V.setIdea('a\r\n', { idea: 'Pho', on: true }).replace(/\r\n/g, '').includes('\n'));
});

const dir = process.env.VAULT;
test('every real recipe survives being opened and saved', { skip: !dir }, () => {
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.md'));
  assert.ok(files.length > 0);
  for (const f of files) {
    const text = fs.readFileSync(path.join(dir, f), 'utf8'), r = V.readRecipe(f.slice(0, -3), text);
    assert.equal(V.editRecipe(text, r), text, f + ': saving without changes');
    assert.ok(r.ingredients && r.directions, f + ': has both lists');
    // Retyping the same content must give the same note back, blank lines aside
    const again = V.editRecipe(V.editRecipe(V.editRecipe(text, { ingredients: 'x', directions: 'x', notes: 'x' }), { ingredients: r.ingredients }), { directions: r.directions, notes: r.notes });
    const flat = (s) => s.split('\n').map((l) => l.trimEnd()).filter(Boolean).join('\n').replace(/^ >\s*/gm, ' >').replace(/^ >Notes:[ \t]*(?:\n >)?/m, ' >Notes: ');
    assert.equal(flat(again), flat(text), f + ': rewriting the lists');
    assert.deepEqual(lib.parseIngredients(again, 'Ingredients'), lib.parseIngredients(text, 'Ingredients'), f + ': ingredients');
    assert.deepEqual(V.readRecipe(r.name, V.editRecipe(text, { season: r.season, types: [] })).types, [], f);
  }
});

test('index.html is stamped with the current version of every script', async () => {
  const { createHash } = await import('node:crypto');
  const docs = new URL('../docs/', import.meta.url), page = fs.readFileSync(new URL('index.html', docs), 'utf8');
  const map = JSON.parse(page.match(/<script type="importmap">(.*?)<\/script>/s)[1]).imports;
  for (const f of fs.readdirSync(docs).filter((x) => x.endsWith('.js') && x !== 'sw.js'))
    assert.equal(map['./' + f], `./${f}?v=${createHash('sha256').update(fs.readFileSync(new URL(f, docs))).digest('hex').slice(0, 10)}`, `${f}: run python3 tools/stamp.py`);
});
