import test from 'node:test';
import assert from 'node:assert/strict';
import { labelTable, southAfrica } from '../docs/sa-food.js';
import { lookUp } from '../docs/barcode.js';

const code = '6009171079987';
const table = (rows) => '<table>' + rows.map((row) => '<tr>' + row.map((v) => '<td>' + v + '</td>').join('') + '</tr>').join('') + '</table>';
const milk = table([['Name','Unit','Per 100ml','Per 250ml'],['Energy','kJ','281','703'],['Protein','g','3,7','9.3'],
  ['Glycaemic Carbohydrate','g','5','13'], ['Total fat','g','3.5','8.7'],['saturated fat','g','2.4','6']]);
const cereal = table([['','','Per 100 g'],['Energy','(kJ)','1 480'],['Protein','(g)','12.4'],['Carbohydrate','(g)','63'],['Total fat','(g)','2.9']]);
const get = (p, foods = []) => async (url) => Response.json(url.includes('/product/') ? { product: p } : { foods });
const wool = 'https://www.woolworths.co.za/prod/_/A-' + code;
const item = {
  page: '<link rel="canonical" href="' + wool + '"><div class="prod-name">Full Cream Milk</div>',
  nutrition: [['Average Values','Per 100 g','g'],['Protein','3.6','g'],['Energy','278','kJ'],['Carbohydrate','5','g'],['Total fat','3.4','g']]
    .map(([text, element1, element3],sequence) => ({ sequence, text, element1, element3, element2: '100' }))
};

test('SA label parsing requires complete per-100 data with units, not serving values', () => {
  assert.deepEqual(labelTable(milk), { liquid: true, kcal: 67, protein: 3.7, carbs: 5, fat: 3.5 });
  assert.equal(labelTable(cereal).kcal, 354);
  for (const bad of [milk.replace('100ml','25ml'), milk.replace('3,7',''), milk.replace('kJ',''), milk.replace('281','2800'), milk.replace('Total fat','of which saturated fat')]) assert.equal(labelTable(bad), null);
});

test('Woolworths must confirm the exact barcode and one label before filling the food', async () => {
  const requests = [];
  const result = await lookUp(code, get(null), { page: async (url) => { requests.push(url); return item; } });
  assert.deepEqual(requests, [wool]);
  assert.equal(result.food.source, 'Woolworths');
  assert.equal(result.food.kcal, 66);
  assert.equal(result.food.barcode, code);
  const mismatch = await southAfrica(code, '', async () => ({ ...item, page: item.page.replace(code, '6001275000003') }));
  assert.equal(mismatch.exact, undefined);
  const ambiguous = await southAfrica(code, '', async () => ({ ...item, nutrition: [...item.nutrition, ...item.nutrition] }));
  assert.equal(ambiguous.exact.kcal, undefined);
});

test('manufacturer name search is only a proposal and retains the scanned product', async () => {
  const url = 'https://www.clover.co.za/product/dairy/milk/clover-fresh-full-cream-milk-1l-bottle/';
  const page = async (u) => {
    if (u === wool) throw Error('timeout');
    if (u.endsWith('sitemap.xml')) return { page: '<loc>https://wrong.example/fake</loc><loc>' + url + '</loc>' };
    if (u === url) return { page: '<title>Clover Fresh Full Cream Milk - 1L Bottle | Clover Corporate</title>' + milk };
  };
  const result = await lookUp(code, get({ product_name: 'Fresh Full Cream Milk', brands: 'Clover' }), { page });
  assert.equal(result.food.kcal, null);
  assert.equal(result.suggestion.source, 'Clover');
  assert.equal(result.suggestion.url, url);
  assert.equal(result.suggestion.liquid, true);
});

test('retailer matches require the same variant even when the search returns a similar one', async () => {
  const page = async () => ({ page: '<h1>Health Connection Organic Black Beans</h1>' + cereal });
  assert.equal((await southAfrica(code, 'Health Connection Black Beans', page)).suggestion, undefined);
  assert.equal((await southAfrica(code, 'Health Connection Organic Black Beans', page)).suggestion.source, 'Faithful to Nature');
});

test('complete OFF and USDA records skip local websites, and a cancelled scan stops waiting', async () => {
  let calls = 0;
  const page = () => { calls++; return new Promise(() => {}); };
  await lookUp(code, get({ nutriments: { energy_100g: 281, proteins_100g: 3.7, carbohydrates_100g: 5, fat_100g: 3.5 } }), { page });
  await lookUp(code, get(null, [{ gtinUpc: code, servingSizeUnit: 'g', foodNutrients: [3.7,3.5,5,67].map((value,i) =>
    ({ nutrientId: [1003,1004,1005,1008][i], value, unitName: i === 3 ? 'kcal' : 'g' })) }]), { page });
  assert.equal(calls, 0);
  const controller = new AbortController();
  const lookup = southAfrica(code, 'Jungle Oats', page, controller.signal);
  controller.abort();
  assert.deepEqual(await lookup, {});
});
