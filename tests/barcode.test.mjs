// Barcodes: the check digit, what Open Food Facts answers, and the reader that is kept in the site
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { codeOf, foodFrom, lookUp } from '../docs/barcode.js';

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
