// Till slips: items and prices from the text of two real photos, as docs/label/reader.js gave it in Chrome, with its mistakes
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { dateIn, join, matcher, priceAt, readSlip, shopIn, sizeIn, slipKey } from '../docs/slip.js';
import { onePrice, slipOf } from '../docs/slipscan.js';
import { readNames, setNames } from '../docs/slipnames.js';
import { PRICE_NOTE, readPrices, setPrice } from '../docs/pricenote.js';
import { readPacks, setPack } from '../docs/packs.js';
import { PRICES } from '../docs/prices.js';

const NOW = '2026-12-31', photos = Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync(new URL('slip-lines.json', import.meta.url), 'utf8'))).map(([k, list]) => [k, list.map(([text, x, y, w, h, a]) => ({ text, x, y, w, h, a }))]));
const names = PRICES.split('\n').filter((l) => l.includes('|')).map((l) => l.split('|')[0].trim()), is = matcher(names);
const slip = (...rows) => rows.flatMap(([a, b], i) => [[a, 200], [b, 600]].filter(([t]) => t).map(([text, x]) => ({ text, x, y: 40 + i * 40, w: text.length * 14, h: 30, a: 0 })));
const short = (r) => r.items.map((i) => [i.name, i.rand, i.pack, i.off]);

test('a Checkers slip: two of one, specials, and a minus that was not seen', () => {
  const r = readSlip(photos.checkers, NOW);
  assert.deepEqual([r.shop, r.date, r.total, r.sum, r.adds, r.items.length], ['Checkers', '', 352.25, 352.25, true, 8]);
  assert.deepEqual(short(r).slice(0, 4), [['SBRITE ANTBAC', 32.99, '5 each', 25.98], ['STA SFT ULTR', 89.99, '1 L'.toLowerCase(), 79.98], ['ENERGADE', 79.99, '6 each', 20], ['GOLDCREST PESTO', 49.99, '', 0]]);
  assert.equal(r.items[0].n, 2);
  assert.ok(!r.items.some((i) => /XTRASAVE/.test(i.text)));
});

test('a Woolworths slip: tax letters, cut names, a promotion already taken off, and the right date', () => {
  const r = readSlip(photos.woolworths, NOW);
  assert.deepEqual([r.shop, r.date, r.total, r.adds, r.items.length], ['Woolworths', '2024-03-11', 1551.21, true, 16]);
  const by = Object.fromEntries(short(r).map(([n, ...x]) => [n, x]));
  assert.deepEqual(by['FR BF XL Mince'], [71.99, '500 g', 0]);
  assert.deepEqual(by['White Basmati'], [34.99, '250 g', 0], 'the g was read as a 9');
  assert.deepEqual(by['Bulk Watermelon'], [69.99, '', 5]);
  assert.deepEqual(r.items.map((i) => is(i.text)).filter((m) => m?.sure).map((m) => m.name), ['beef mince', 'tomato passata', 'white rice', 'ham', 'olive oil']);
});

test('weighed items cost what a kilogram costs, on either side of the name', () => {
  const r = readSlip(slip(['PICK N PAY'], ['BANANAS LOOSE', '14.64'], ['0.586 KG @ R24.99/KG', ''], ['TOMATOES 0,512 kg x 19,99', '10.23'], ['2 @ 18.99', ''], ['PNP MILK 2L', '37.98'], ['CASH OFF MILK', '5.00-'], ['TOTAL', '57.85'], ['CASH', '60.00'], ['CHANGE', '2.10'], ['31/12/2026 17:20', '']), NOW);
  assert.deepEqual([r.shop, r.date, r.adds], ['Pick n Pay', NOW, true]);
  assert.deepEqual(short(r), [['BANANAS LOOSE', 24.99, '1 kg', 0], ['TOMATOES', 19.99, '1 kg', 0], ['PNP MILK', 18.99, '2 l', 5]]);
});

test('prices, sizes, shops and dates', () => {
  assert.deepEqual(['R1,551.21', '-R15.98', '10.00-', 'R352 25', '1 250,00 A'].map((t) => priceAt('X ' + t)?.n), [1551.21, -15.98, -10, 352.25, 1250]);
  assert.equal(priceAt('Tel 021 624 2120'), null);
  assert.deepEqual(['MINCE 1.5KG', 'COKE 6X330ML', 'EGGS 18S', 'Nutella 350s', 'Everything Sauc 375m', 'NANDS BSHVLD 250', 'Ham 2509'].map((t) => sizeIn(t).pack), ['1.5 kg', '6 x 330 ml', '18 each', '350 g', '375 ml', '', '250 g']);
  const rows = (...t) => t.map((text) => ({ text }));
  assert.equal(shopIn(rows('SHOPRITE CHECKERS (PTY) LTD', 'Shoprite Kenilworth')), 'Shoprite');
  assert.equal(shopIn(rows('WOOLWDRTHS')), 'Woolworths');
  assert.equal(shopIn(rows('Corner Cafe')), '');
  assert.equal(dateIn(rows('LAST DAY FOR REFUND IS 10/05/2026', '2026-12-30'), NOW), '2026-12-30');
  assert.equal(dateIn(rows('Exchange before 31/12/2026', 'Valid until 01.02.2027'), NOW), '');
});

test('short names, and what only looks like an ingredient', () => {
  const said = { 'CKN BRST FLTS': 'chicken breast fillets', 'CLOVER FRSH CRM 250ML': 'fresh cream', 'CHEDDAR CHEESE 400G': 'cheddar', 'ALL GOLD TOM SAUCE 700ML': 'ketchup', 'GRN PEPPERS': 'green pepper', 'PEANUT BUTTER 400G': 'peanut butter', 'CAKE FLOUR 2.5KG': 'flour' };
  for (const [t, name] of Object.entries(said)) assert.deepEqual(is(t), { name, sure: true }, t);
  for (const t of ['CHICKEN PIE', 'ICE CREAM VAN 2L', 'GARLIC BREAD', 'DISHWASHING LIQUID LEMON', 'DOG FOOD CHICKEN', 'SALT & VINEGAR CHIPS', 'FR CHICKEN SCHNITZL']) assert.equal(is(t), null, t);
  assert.equal(is('Crm Spin Honey 350g').sure, false, 'shown, but not ticked');
});

test('a chosen name is known again, and leaves the rest of the note alone', () => {
  const put = (t, names) => setNames(t, { names });
  let t = setPack(setPrice(PRICE_NOTE, { item: 'milk', shop: 'Spar', to: { rand: 20, pack: '1 l', date: NOW, note: '' } }), { item: 'rice', sizes: '5 kg' });
  t = put(put(t, { [slipKey('NANDS BSHVLD 250ML')]: 'sriracha' }), { 'a: b|c': 'milk' });
  assert.deepEqual([...readNames(t)], [['nands bshvld', 'sriracha'], ['a b c', 'milk']]);
  assert.equal(put(t, { 'nands bshvld': 'sriracha' }), t);
  assert.equal(readNames(put(t, { 'nands bshvld': 'chilli oil' })).get('nands bshvld'), 'chilli oil');
  assert.deepEqual([readPrices(t).length, readPacks(t).size, readPacks(setPack(t, { item: 'milk', sizes: '2 l' })).size], [1, 1, 2]);
  assert.deepEqual(matcher(names, readNames(t))('NANDS BSHVLD 250ML'), { name: 'sriracha', sure: true });
  const crlf = put(PRICE_NOTE.replace(/\n/g, '\r\n'), { x: 'milk' }); assert.ok(!/[^\r]\n/.test(crlf));
});

test('one long slip in two photos, with a part in both', () => {
  const all = photos.woolworths, cut = all.find((l) => /^Nutella|Nutella/.test(l.text)).y, a = readSlip(all.filter((l) => l.y < cut + 30), NOW), b = readSlip(all.filter((l) => l.y > cut - 25), NOW), r = join(a, b);
  assert.deepEqual([a.total, b.shop, r.shop, r.date, r.items.length, r.adds], [null, '', 'Woolworths', '2024-03-11', 16, true]);
});

test('of one item in one shop the newest price is kept, then the cheapest', () => {
  const p = (shop, rand, pack, date) => ({ item: 'milk', shop, rand, pack, date });
  assert.deepEqual(onePrice([p('Spar', 20, '1 l', NOW), p('spar', 36, '2 l', NOW), p('Spar', 10, '1 l', '2026-12-01'), p('Checkers', 25, '1 l', NOW)]).map((x) => [x.shop, x.rand]), [['spar', 36], ['Checkers', 25]]);
});

test('one look is enough when the prices add up, and a photo on its side is turned', async () => {
  const asked = [], ask = (upright) => async (how) => { asked.push(how.turn); return how.turn === upright ? { lines: photos.checkers, width: 492, height: 623, tall: 0 } : { lines: [], width: 623, height: 492, tall: 40 }; };
  assert.equal((await slipOf(ask(0), false, NOW)).slip.items.length, 8);
  assert.equal((await slipOf(ask(270), false, NOW)).view.turn, 270);
  assert.deepEqual(asked, [0, 0, 90, 270]);
  assert.equal(await slipOf(ask(45), false, NOW), null);
});

test('a slip that is small in the photo is looked at once more from close by', async () => {
  const part = [], ask = async (how) => { part.push(!!how.part); return { lines: how.part ? photos.checkers : photos.checkers.filter((l) => !/TOTAL|XTRA/.test(l.text)).map((l) => ({ ...l, x: l.x + 900, y: l.y + 900 })), width: how.part ? 492 : 2100, height: how.part ? 623 : 2800, tall: 0 }; };
  assert.deepEqual([(await slipOf(ask, false, NOW)).slip.adds, part], [true, [false, true]]);
});
