// Recipes read from web pages, and pictures in recipe notes
import test from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../docs/vault.js';
import { filters } from '../docs/vault-scripts.js';
import { linkIn, readPage, timeText } from '../docs/import.js';

const read = (o, url = 'https://a.example/x') => readPage({ url, blocks: [typeof o === 'string' ? o : JSON.stringify(o)] });

test('a page as most recipe sites make it', () => {
  const r = read({ '@graph': [{ '@type': 'Article' }, { '@type': ['Recipe', 'NewsArticle'], name: 'Honey &amp; Garlic Chicken', totalTime: 'PT1H30M', recipeYield: ['4', '4 servings'], recipeCuisine: ['Asian', 'Western'], recipeCategory: 'Mains',
    recipeIngredient: ['▢ 500 g chicken breast , sliced', '&frac12; cup  honey', '# salt'],
    recipeInstructions: [{ '@type': 'HowToSection', name: 'Sauce:', itemListElement: [{ '@type': 'HowToStep', text: '1. Mix.' }, { '@type': 'HowToStep', name: 'Simmer.' }] }, { '@type': 'HowToStep', name: 'Cook', text: '<p>Fry the chicken&nbsp;well.</p>' }] }] });
  assert.deepEqual(r, { name: 'Honey & Garlic Chicken', source: 'https://a.example/x', time: '1 h 30 min', servings: '4', cuisine: 'Asian', ingredients: '500 g chicken breast, sliced\n½ cup honey\nsalt', directions: 'Sauce: Mix.\nSimmer.\nFry the chicken well.', types: ['chicken'] });
  const note = V.readRecipe('x', V.newRecipe('x', { ...r, season: [], notes: '' }));
  assert.deepEqual([note.ingredients, note.directions, note.time], [r.ingredients, r.directions, r.time]);
});

test('the untidy ones', () => {
  const r = read('{"@type":"http://schema.org/Recipe","name":"Pie","prepTime":"PT10M","cookTime":"P0DT0H20M","recipeYield":"Serves 4-6","recipeIngredient":["1 egg"],"recipeInstructions":"1. Mix\n the eggs. 2. Bake it."}');
  assert.deepEqual([r.time, r.servings, r.directions], ['30 min', '4-6', 'Mix the eggs.\nBake it.']);
  assert.equal(read({ '@type': 'Recipe', name: 'x', recipeInstructions: '<ol><li>One</li><li>Two</li></ol>' }).directions, 'One\nTwo');
  assert.equal(read({ '@type': 'Recipe', name: 'x', recipeIngredient: ['a'], recipeYield: 12 }).servings, '12');
  assert.equal(read({ '@type': 'Recipe', name: 'only a name' }), null);
  assert.equal(read('not json'), null);
  assert.equal(read([{ '@type': 'Recipe', name: 'teaser' }, { '@type': 'Recipe', name: 'real', recipeIngredient: ['a'] }]).name, 'real');
});

test('times read back as the planner reads them', () => {
  for (const n of [5, 60, 90, 1440, 1530]) assert.equal(filters.minutes(timeText(n)), n);
  assert.equal(timeText(0), '');
});

test('a link in shared text', () => {
  assert.equal(linkIn('Try this! https://a.example/pie?x=1 yum'), 'https://a.example/pie?x=1');
  assert.equal(linkIn('www.a.example/pie'), 'https://www.a.example/pie');
  assert.equal(linkIn('chicken pie'), '');
});

test('a picture takes the place of the old one, or of "insert image"', () => {
  const note = V.newRecipe('Pie', {});
  const one = V.setImage(note, 'Pie.jpg');
  assert.equal(V.readRecipe('Pie', one).image, 'Pie.jpg');
  assert.ok(!one.includes('insert image'));
  assert.equal(V.setImage(one, ''), note); // undo
  assert.equal(V.setImage('---\na: 1\n---\n![[old.png|300]]\nx ![[b.png]]', 'n.jpg'), '---\na: 1\n---\n![[n.jpg|300]]\nx ![[b.png]]');
  assert.equal(V.setImage('# Pie\r\ntext', 'n.jpg'), '![[n.jpg]]\r\n# Pie\r\ntext');
});
