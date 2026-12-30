// Recipes read from web pages, and pictures in recipe notes
import test from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../docs/vault.js';
import { filters } from '../docs/vault-scripts.js';
import { fetchRecipe, linkIn, readPage, readSaved, timeText } from '../docs/import.js';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const url = 'https://www.allrecipes.com/recipe/269500/creamy-garlic-pasta/';
const saved = JSON.stringify({ '@type': 'Recipe', name: 'Pasta', url, recipeIngredient: ['1 onion'], recipeInstructions: [{ text: 'Dice.' }] });
const html = '<script>throw Error()</script><script type="application/ld+json">[' + saved + ']</script>';

test('saved HTML and recipe JSON fill the same fields without rendering HTML', () => {
  assert.deepEqual(readSaved(html), readSaved(saved));
  assert.equal(readSaved(saved).source, url);
  assert.equal(readSaved(html, 'https://example.com/').source, 'https://example.com/');
  assert.equal(readSaved(saved.replace(url, 'javascript:alert(1)')).source, '');
  assert.equal(readSaved('<html>Access denied</html>'), null);
});

test('page fetch retries a refusal once and reports a persistent failure', () => {
  const code = readFileSync(new URL('../backend/Code.gs', import.meta.url), 'utf8');
  const calls = [], codes = [402, 200, 403, 403, 404];
  const UrlFetchApp = { fetch(address, options) {
    assert.equal(address, url);
    calls.push(options.headers);
    const status = codes.shift();
    return { getResponseCode: () => status, getContentText: () => html };
  } };
  const page = runInNewContext(code + '\npage_', { UrlFetchApp });
  assert.equal(readPage({ ...page({ url }), url }).ingredients, '1 onion');
  assert.notEqual(calls[0]['User-Agent'], calls[1]['User-Agent']);
  assert.equal(page({ url }).refused, 'The site answered 403');
  assert.equal(page({ url }).refused, 'The site answered 404');
  assert.equal(calls.length, 5);
});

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

test('Allrecipes uses only the public recipe path and keeps the pasted source', async () => {
  const source = url + '?tracking=x#review';
  const { recipe } = await fetchRecipe(source, {}, async (endpoint, options) => {
    assert.equal(endpoint, 'http://127.0.0.1:47831/recipe');
    assert.equal(options.credentials, 'omit');
    assert.deepEqual(JSON.parse(options.body), { url });
    return new Response(saved);
  });
  assert.equal(recipe.source, source);
  assert.equal(recipe.directions, 'Dice.');
});

test('other sites skip the helper and unavailable readers fall back to Apps Script', async () => {
  let tries = 0;
  const ask = async () => ({ blocks: [saved] });
  for (const address of [url, 'https://www.allrecipes.com.example.com/recipe/123/test/', 'https://allrecipes.com/private']) {
    const { recipe } = await fetchRecipe(address, { ask }, async () => { tries++; throw Error('offline'); });
    assert.equal(recipe.name, 'Pasta');
  }
  assert.equal(tries, 1);
});

test('type suggestions use the main ingredients and avoid broth and seasoning false positives', async () => {
  const { inferTypes } = await import('../docs/import.js');
  assert.deepEqual(inferTypes('Pasta', 'chicken broth\nspaghetti'), []);
  assert.deepEqual(inferTypes('Stew', 'beef chuck\nbacon'), ['beef', 'pork']);
  assert.deepEqual(inferTypes('Dinner', '2 salmon fillets'), ['seafood']);
  assert.deepEqual(inferTypes('Vegan chicken curry', 'tofu'), ['vegetarian']);
  assert.deepEqual(inferTypes('Chicken seasoning', 'salt'), ['spice']);
  assert.deepEqual(inferTypes('Potatoes', 'salt', 'Side Dish'), ['side']);
  assert.deepEqual(inferTypes('Peach smoothie', 'peach'), ['drink']);
  assert.deepEqual(inferTypes('Apple pie', '', 'Desserts'), ['dessert']);
});

test('embedded dish photos are accepted without loading external images from saved copies', () => {
  const base = JSON.parse(saved);
  assert.equal(read({...base, image:'data:image/jpeg;base64,AAAA'}).image, 'data:image/jpeg;base64,AAAA');
  assert.equal(read({...base, image:'https://example.com/tracking.jpg'}).image, undefined);
  assert.equal(read({...base, image:'data:image/svg+xml;base64,AAAA'}).image, undefined);
});

test('a scanned card keeps ingredient quantities, wrapped steps and total time', async () => {
  const { parseScan } = await import('../docs/scan.js');
  const r = parseScan('Lemon Chicken\nPrep time: 5 min\nTotal time: 1 hr 10 mins\nServes 4\nCuisine: Italian\nIngredients:\n2 chicken breasts\n1/2 lemon\nMethod\n1. Slice the\nlemon.\n2. Cook.\nNutrition Facts\n500 calories');
  assert.deepEqual(r, { name: 'Lemon Chicken', time: '1 h 10 min', servings: '4', cuisine: 'Italian', ingredients: '2 chicken breasts\n1/2 lemon', directions: 'Slice the lemon.\nCook.' });
});

test('only same-site recipe images go through the authenticated reader', () => {
  const image = 'https://www.allrecipes.com/thmb/example.jpg';
  const r = read({ '@type': 'Recipe', recipeInstructions: [{ text: 'Serve.', image: [{ url: image }] }] }, url);
  assert.equal(r.photoUrl, image);
  const code = readFileSync(new URL('../backend/Code.gs', import.meta.url), 'utf8');
  const UrlFetchApp = { fetch(address, options) {
    assert.equal(address, image);
    assert.equal(options.followRedirects, false);
    return { getResponseCode: () => 200, getBlob: () => ({ getContentType: () => 'image/jpeg', getBytes: () => [1,2,3] }) };
  } };
  const page = runInNewContext(code + '\npage_', { UrlFetchApp, Utilities: { base64Encode: a => Buffer.from(a).toString('base64') } });
  assert.equal(page({ url, photo: image }).image, 'data:image/jpeg;base64,AQID');
  assert.equal(page({ url, photo: 'https://example.org/x.jpg' }).missing, true);
});

test('a transient reader error retries once before falling back to Google', async () => {
  let attempts = 0;
  const { recipe } = await fetchRecipe(url, {}, async () => ++attempts === 1 ? new Response(null, { status: 502 }) : new Response(saved));
  assert.equal(recipe.name, 'Pasta');
  assert.equal(attempts, 2);
});
