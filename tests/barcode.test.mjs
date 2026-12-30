// Barcodes: the check digit, what Open Food Facts answers, and the reader that is kept in the site
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { codeOf, foodFrom, lookUp, remainder } from '../docs/barcode.js';

const docs = new URL('../docs/', import.meta.url);
const OATS = { status: 1, product: { product_name: 'Jungle Oats', brands: 'Jungle', product_quantity_unit: 'g', serving_quantity: '40', nutriments: { energy_100g: 1584, 'energy-kcal_100g': 378.226577437858, proteins_100g: 13.1, carbohydrates_100g: 57, fat_100g: 7.9, fiber_100g: 11.6 } } };
const product = (p, n = {}) => ({ status: 1, product: { product_name: 'X', ...p, nutriments: n } });

test('a number is a barcode only with the right check digit', () => {
  assert.equal(codeOf('6001275000003'), '6001275000003');
  assert.equal(codeOf(' 6 001275 000003 '), '6001275000003');
  assert.equal(codeOf('6001275000004'), '');
  assert.equal(codeOf('6001257000003'), '', 'two digits the wrong way round');
  assert.equal(codeOf('20026875'), '20026875');
  assert.equal(codeOf('036000291452'), '0036000291452', 'an American number is the same with a zero in front');
  for (const bad of ['', null, '12345', '0000000000000', '600127500000a', '60012750000031']) assert.equal(codeOf(bad), '');
});

test('a product becomes a food per 100 g', () => {
  assert.deepEqual(foodFrom(OATS, '6001275000003'), { food: { name: 'Jungle Oats', kcal: 378, protein: 13.1, carbs: 57, fat: 7.9, portion: 40, liquid: false, barcode: '6001275000003', source: 'Open Food Facts' }, doubt: false });
  assert.equal(foodFrom(product({ product_name: 'Baked | Beans', brands: 'Koo,Tiger Brands' }), '1').food.name, 'Koo Baked Beans', 'nothing that breaks the table of the note');
  assert.equal(foodFrom(product({}, { energy_100g: 418.4 }), '1').food.kcal, 100, 'only kJ');
  assert.equal(foodFrom(product({ product_quantity_unit: 'ml' }), '1').food.liquid, true);
});

test('missing products and missing or impossible figures', () => {
  assert.equal(foodFrom({ status: 0 }, '1'), null);
  const { food, doubt } = foodFrom(product({ product_name: undefined }), '1');
  assert.deepEqual([food.name, food.kcal, food.protein, food.portion, doubt], ['', null, null, null, false]);
  assert.equal(foodFrom(product({}, { proteins_100g: 131 }), '1').food.protein, null);
  assert.equal(foodFrom(product({}, { 'energy-kcal_100g': 0, proteins_100g: 0, carbohydrates_100g: 0, fat_100g: 0 }), '1').food.kcal, 0, 'water has figures');
});

test('figures that do not add up are in doubt', () => {
  assert.equal(foodFrom(product({}, { energy_100g: 404, 'energy-kcal_100g': 197, proteins_100g: 9, carbohydrates_100g: 11, fat_100g: 0 }), '1').doubt, true);
  assert.equal(foodFrom(product({}, { 'energy-kcal_100g': 300, alcohol_100g: 40, proteins_100g: 0, carbohydrates_100g: 0, fat_100g: 0 }), '1').doubt, false, 'alcohol has energy of its own');
});

test('looking up sends only the number', async () => {
  const asked = [], answer = (status, body) => async (url, o) => { asked.push([url, o]); return new Response(JSON.stringify(body), { status }); };
  assert.equal((await lookUp('6001275000003', answer(200, OATS))).food.kcal, 378);
  assert.match(asked[0][0], /^https:\/\/world\.openfoodfacts\.org\/api\/v2\/product\/6001275000003\?fields=[a-z_,]+$/);
  assert.equal(asked[0][1].credentials, 'omit');
  assert.equal(await lookUp('6001275000003', answer(404, { status: 0 })), null);
  await assert.rejects(lookUp('6001275000003', answer(503, {})), 'busy is not the same as unknown');
});

test('the reader matches its stamp, and the page may use it', () => {
  const wasm = createHash('sha256').update(fs.readFileSync(new URL('zxing-reader.wasm', docs))).digest('hex').slice(0, 10);
  assert.ok(fs.readFileSync(new URL('barcode.js', docs), 'utf8').includes('zxing-reader.wasm?v=' + wasm));
  const page = fs.readFileSync(new URL('index.html', docs), 'utf8');
  assert.match(page, /script-src [^;]*'wasm-unsafe-eval'/);
  assert.match(page, /connect-src [^;]*https:\/\/world\.openfoodfacts\.org/);
  assert.ok(!page.includes('modulepreload" href="zxing-reader.js'), 'loaded only when it is needed');
});

const code = '6001275100864';
const first = product({ brands: 'Jungle', product_name: 'Oats' });
const row = (gtinUpc = '0' + code, servingSizeUnit = 'GRM') => ({
  gtinUpc, description: 'Oat cereal', servingSizeUnit, servingSize: 40,
  foodNutrients: [[1008, 350], [1003, 12], [1004, 6], [1005, 62]].map(([nutrientId, value]) =>
    ({ nutrientId, value, unitName: nutrientId === 1008 ? 'KCAL' : 'G' }))
});
function catalogue(primary, foods = [], hits = []) {
  const urls = [];
  const get = async (url, options) => {
    const u = new URL(url);
    urls.push(u);
    assert.equal(options.credentials, 'omit');
    assert.equal(options.referrerPolicy, 'no-referrer');
    const answer = u.hostname === 'world.openfoodfacts.org' ? primary :
      u.hostname === 'search.openfoodfacts.org' ? { hits } :
      typeof foods === 'function' ? foods(u.searchParams.get('query')) : { foods };
    return typeof answer === 'number' ? new Response(null, { status: answer }) : Response.json(answer);
  };
  return { urls, get };
}

test('name-only search uses public name and code, ignoring a different GTIN returned first', async () => {
  const { get, urls } = catalogue(first, (q) => ({ foods: q.includes('Jungle Oats') ? [row('6001275000003'), row()] : [] }));
  const { food } = await lookUp(code, get);
  assert.ok(urls.some((u) => u.searchParams.get('query') === 'Jungle Oats'));
  assert.deepEqual(food, { name: 'Jungle Oats', barcode: code, kcal: 350, protein: 12, carbs: 62, fat: 6, liquid: false, portion: 40, source: 'USDA FoodData Central' });
});

test('a partial record keeps its energy and zeroes when a compatible exact match fills gaps', async () => {
  const partial = product({}, { 'energy-kcal_100g': 349, proteins_100g: 12 });
  const { get, urls } = catalogue(partial, [row()]);
  const { food } = await lookUp(code, get);
  assert.deepEqual([food.kcal, food.carbs, food.fat], [349, 62, 6]);
  assert.equal(urls.length, 2);
  const water = catalogue(product({}, { 'energy-kcal_100g': 0, proteins_100g: 0, carbohydrates_100g: 0, fat_100g: 0 }));
  await lookUp(code, water.get);
  assert.equal(water.urls.length, 1);
});

test('serving-only macros are normalized with explicit units and no guessed serving weight', () => {
  const n = { proteins_serving: 3, fat_serving: 0, carbohydrates_serving: 2, 'energy-kcal_serving': 20 };
  const { food } = foodFrom(product({ serving_quantity: 25, serving_quantity_unit: 'ml' }, n), code);
  assert.deepEqual([food.protein, food.carbs, food.fat, food.kcal, food.liquid], [12, 8, 0, 80, true]);
  assert.equal(foodFrom(product({ serving_quantity: 25 }, n), code).food.protein, null);
});

test('outages, exact UPC equivalents, mixed units and unresolved partial results', async () => {
  const upc = '0016000275287';
  assert.equal((await lookUp(upc, catalogue(503, [row('016000275287')]).get)).food.barcode, upc);
  assert.equal((await lookUp(code, catalogue(first, [row(undefined, 'MLT')]).get)).food.liquid, true);
  const partial = product({ product_quantity_unit: 'g' }, { proteins_100g: 0 });
  for (const fallback of [[row(undefined, 'MLT')], () => 429, [row('6001275000003')]]) {
    const { food } = await lookUp(code, catalogue(partial, fallback).get);
    assert.deepEqual([food.protein, food.kcal], [0, null]);
  }
});

test('a same-brand identical name with another barcode is only offered for review', async () => {
  const alt = { ...OATS.product, brands: ['xx:Jungle'], code: '6001275000003' };
  const hits = [{ ...alt, product_name: 'Strawberry oats' }, { ...alt, brands: ['xx:Other'] }];
  assert.equal((await lookUp(code, catalogue(first, [], hits).get)).suggestion, undefined);
  const result = await lookUp(code, catalogue(first, [], [...hits, alt]).get);
  assert.equal(result.food.kcal, null);
  assert.equal(result.suggestion.barcode, alt.code);
  assert.equal(result.suggestion.kcal, 378);
});
test('repeat scans keep complete foods local and offer missing figures without changing saved data', async (t) => {
  const { barcodes } = await import('../docs/barcode.js');
  const saved = { ...foodFrom(OATS, code).food, name: 'Private breakfast', each: false };
  const { get, urls } = catalogue(first, [row()]);
  t.mock.method(globalThis, 'fetch', get);
  const forms = {}, opened = [];
  barcodes({ $: () => null, forms, acts: {}, toast: () => {} }, {
    foods: () => [saved], knownFood: () => opened.push('known'), editFood: (food, opts) => opened.push({ food, opts })
  });
  const scan = () => forms.barcode(null, new Map([['code', code]]));
  scan();
  assert.deepEqual(opened, ['known']);
  assert.equal(urls.length, 0);
  saved.protein = null;
  scan();
  await new Promise(setImmediate);
  assert.equal(opened[1].food.protein, 12);
  assert.equal(opened[1].food.name, saved.name);
  assert.equal(opened[1].opts.edit, saved);
  assert.equal(saved.protein, null);
  assert.ok(urls.every((u) => !u.href.includes('Private')));
});

test('the review buttons keep the scanned code and only copy figures on confirmation', async (t) => {
  const { barcodes } = await import('../docs/barcode.js');
  const alt = { ...OATS.product, code: '6001275000003' };
  t.mock.method(globalThis, 'fetch', catalogue(first, [], [alt]).get);
  const acts = {}, forms = {}, opened = [];
  barcodes({ $: () => ({}), forms, acts, sheet: () => {} }, {
    foods: () => [], shut: () => {}, editFood: (food) => opened.push(food)
  });
  forms.barcode(null, new Map([['code', code]]));
  await new Promise(setImmediate);
  assert.equal(opened.length, 0);
  acts['scan-label']();
  assert.equal(opened[0].protein, null);
  acts['scan-match']();
  assert.equal(opened[1].protein, 13.1);
  assert.equal(opened[1].barcode, code);
  assert.ok(opened[1].source.includes(alt.code));
});

test('conflicting figures are flagged and never combined with a different formulation', async () => {
  const partial = product({}, { 'energy-kcal_100g': 200, fat_100g: 2 });
  const result = await lookUp(code, catalogue(partial, [row()]).get);
  assert.equal(result.conflict, true);
  assert.deepEqual([result.food.kcal, result.food.fat], [350, 6]);
});

test('a bare UPC search finds an exact match even without a product name', async () => {
  const { get } = catalogue(404, q => ({ foods: q === '016000275287' ? [row(q)] : [] }));
  const result = await lookUp('0016000275287', get);
  assert.equal(result.food.protein, 12);
});

test('USDA full label supplies missing nutrients per serving only for the scanned GTIN', async () => {
  const summary = { ...row(), fdcId: 123, foodNutrients: row().foodNutrients.slice(0, 1) };
  const cat = catalogue(first, [summary]);
  const labelNutrients = { fat: { value: 2.4 }, protein: { value: 4.8 }, carbohydrates: { value: 24.8 } };
  for (const gtinUpc of [code, '6001275000003']) {
    const result = await lookUp(code, (url, opts) => url.includes('/food/123?') ?
      Response.json({ ...summary, gtinUpc, labelNutrients }) : cat.get(url, opts));
    assert.deepEqual([result.food.kcal, result.food.protein, result.food.carbs, result.food.fat],
      gtinUpc === code ? [350, 12, 62, 6] : [350, null, null, null]);
  }
});

test('barcode-only index lookup recovers a failed primary request', async () => {
  const { get, urls } = catalogue(503, [], [{ ...OATS.product, code }]);
  const result = await lookUp(code, get);
  assert.equal(result.food.kcal, 378);
  assert.ok(urls.some(u => u.searchParams.get('q') === code));
});

test('local macro matches require confirmation, keep the barcode and preserve existing figures', async t => {
  const { barcodes } = await import('../docs/barcode.js');
  const cat = catalogue(product(first.product, { proteins_100g: 13 }));
  t.mock.method(globalThis, 'fetch', cat.get);
  const forms = {}, acts = {}, opened = [];
  barcodes({ $: () => ({}), forms, acts, sheet: () => {} }, {
    foods: () => [], ingredients: () => [foodFrom(OATS, code).food], shut: () => {}, editFood: f => opened.push(f)
  });
  forms.barcode(null, new Map([['code', code]]));
  await new Promise(setImmediate);
  assert.equal(opened.length, 0);
  acts['scan-match']();
  assert.deepEqual([opened[0].barcode, opened[0].protein, opened[0].fat], [code, 13, 7.9]);
});

test('incomplete saved pieces use their own weight and never assume a serving is a piece', async t => {
  const { barcodes } = await import('../docs/barcode.js');
  const saved = { ...foodFrom(OATS, code).food, each: true, portion: 50, kcal: 189, protein: null, fat: null, carbs: null };
  t.mock.method(globalThis, 'fetch', catalogue(OATS).get);
  const forms = {}, opened = [];
  barcodes({ $: () => null, forms, acts: {}, toast: () => {} }, {
    foods: () => [saved], editFood: f => opened.push(f)
  });
  for (const portion of [50, null]) {
    saved.portion = portion;
    forms.barcode(null, new Map([['code', code]]));
    await new Promise(setImmediate);
  }
  assert.deepEqual(opened.map(f => f.carbs), [28.5, null]);
});

test('one missing macro is worked out from the energy, and only when that is no guess', () => {
  const food = { kcal: 300, protein: 2.8, carbs: 72, fat: null, liquid: false };
  assert.deepEqual(remainder(food), { key: 'fat', value: 0.1 });
  assert.deepEqual(remainder({ ...food, kcal: 540, fat: 30, protein: 7, carbs: null }), { key: 'carbs', value: 60.5 });
  assert.deepEqual(remainder({ ...food, kcal: 350, carbs: 60 }, { fibre: 10 }), { key: 'fat', value: 8.8 });
  assert.equal(remainder({ ...food, protein: null }), null, 'two are missing');
  assert.equal(remainder({ ...food, kcal: null }), null);
  assert.equal(remainder({ ...food, kcal: 200 }), null, 'the others have more energy than the product');
  assert.equal(remainder({ ...food, kcal: 900, protein: 0, carbs: 40 }), null, 'more than 100 g');
  assert.equal(remainder({ ...food, kcal: 43, protein: .5, carbs: 3.6, liquid: true }), null, 'beer: the rest is alcohol');
  assert.deepEqual(remainder({ ...food, kcal: 42, protein: 0, carbs: 10.6, liquid: true }), { key: 'fat', value: 0 });
  assert.equal(remainder(food, { alcohol: 5 }), null);
});

test('a scan fills the missing fat, says so in the source, and warns no more', async (t) => {
  const { barcodes } = await import('../docs/barcode.js');
  const mallows = product({ product_name: 'Beacon marshmallows', serving_quantity: 25 }, { 'energy-kcal_100g': 300, proteins_100g: 2.8, carbohydrates_100g: 72 });
  t.mock.method(globalThis, 'fetch', catalogue(mallows, () => 429).get);
  const got = await lookUp('6001120627034', fetch, { page: () => assert.fail('the shops are slow, and not needed here') });
  assert.equal(got.food.fat, null, 'the record itself stays as it is');
  const forms = {}, opened = [], said = [], list = [];
  barcodes({ $: () => null, forms, acts: {}, toast: (x) => said.push(x) }, { foods: () => list, editFood: (f) => opened.push(f) });
  const scan = async () => { forms.barcode(null, new Map([['code', '6001120627034']])); await new Promise(setImmediate); };
  await scan();
  list.push({ ...got.food, each: false });
  await scan();
  for (const f of opened) assert.deepEqual([f.fat, f.source], [0.1, 'Open Food Facts, fat worked out from the energy']);
  assert.equal(opened.length, 2);
  assert.deepEqual(said, []);
});
