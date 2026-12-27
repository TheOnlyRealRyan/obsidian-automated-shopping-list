// VAULT=/path/to/Recipes also checks the items of every real recipe
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as V from '../docs/vault.js';
import { lib } from '../docs/vault-scripts.js';
import { AISLES, aisle, byAisle, listText } from '../docs/aisles.js';

test('an item goes where the shop keeps it, not where its name points', () => {
  const want = {
    'Fruit and vegetables': ['Onions', 'Red pepper', 'Fresh coriander', 'Garlic', 'Ginger', 'Sugar snap peas', 'Green beans', 'Lemon juice', 'Peas'],
    'Meat and fish': ['Beef mince', 'Chicken thighs', 'Hake fillets', 'Prawns'],
    'Dairy and eggs': ['Eggs', 'Butter', 'Cream cheese', 'Greek yogurt', 'Milk'],
    Bakery: ['Buns', 'Pita breads', 'Flour tortillas'],
    Pantry: ['Coconut milk', 'Tomato paste', 'Fish sauce', 'Chicken stock', 'Flour', 'Tinned chickpeas', 'Red wine vinegar', 'Dried brown lentils', 'Peanut butter'],
    Spices: ['Garlic powder', 'Black pepper', 'Ground coriander', 'Dried thyme', 'Chilli flakes', 'Salt'],
    Frozen: ['Frozen peas', 'Frozen seafood mix'],
    Household: ['Kitchen foil', 'Dishwashing liquid', 'Washing powder', 'Toilet paper', '2 sponges'],
    Other: ['Birthday candles'],
  };
  for (const [a, names] of Object.entries(want)) for (const n of names) assert.equal(aisle(n), a, n);
});

test('groups follow the shop, leave out empty sections and make a plain list', () => {
  const g = byAisle([{ name: 'Salt', amounts: [] }, { name: 'Onions', amounts: ['3', '200 g'] }]);
  assert.deepEqual(g.map(([a]) => a), ['Fruit and vegetables', 'Spices']);
  assert.equal(listText(g), 'Fruit and vegetables\n- Onions, 3 + 200 g\n\nSpices\n- Salt');
  assert.equal(listText([['', g[1][1]]]), '- Salt');
});

test('the real recipes leave next to nothing in Other', { skip: !process.env.VAULT }, () => {
  const names = new Set();
  for (const f of fs.readdirSync(process.env.VAULT).filter((x) => x.endsWith('.md'))) {
    const r = V.readRecipe(f.slice(0, -3), fs.readFileSync(path.join(process.env.VAULT, f), 'utf8'));
    for (const l of r.ingredients.split('\n').filter((x) => x.trim() && !/^#/.test(x)))
      for (const i of lib.aggregate(lib.parseItems(l, {}).map((x) => ({ ...x, recipe: r.name, day: 'Mon' })))) names.add(i.name);
  }
  const other = [...names].filter((n) => aisle(n) === 'Other');
  assert.ok(names.size > 100 && other.length <= names.size * 0.03, `${other.length} of ${names.size}: ${other.join(', ')}`);
  assert.ok(new Set([...names].map(aisle)).size >= AISLES.length - 2); // recipes need nothing from Household or Other
});

test('an item named in the singular goes with its plural', () => {
  assert.deepEqual(['green bean', 'strawberry', 'cannellini bean', 'corn chip', 'egg noodle', 'beef stock'].map(aisle), ['Fruit and vegetables', 'Fruit and vegetables', 'Pantry', 'Pantry', 'Pantry', 'Pantry']);
});
