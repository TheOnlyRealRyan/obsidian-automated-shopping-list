// Labels: figures from the text of real photos, as docs/label/reader.js gave it in Chrome, with its mistakes
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { nutrientOf, readLabel, valuesIn } from '../docs/label.js';
import { FILES, figuresOf, noteOf } from '../docs/labelscan.js';

const photos = Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync(new URL('label-lines.json', import.meta.url), 'utf8'))).map(([k, list]) => [k, list.map(([text, x, y, w, h, a]) => ({ text, x, y, w, h, a }))]));
const four = (r) => [r.food.kcal, r.food.protein, r.food.carbs, r.food.fat];
const table = (rows, heads = ['Per 100 g', 'Per 50 g serving']) => [['', ...heads], ...rows].flatMap((r, i) => r.map((text, j) => ({ text, x: j ? 300 + j * 200 : 100, y: 40 + i * 40, w: text.length * 14, h: 30, a: 0 }))).filter((l) => l.text);

test('the files of the reader match their stamps', () => {
  for (const [f, v] of Object.entries({ ...FILES, 'ort.js': fs.readFileSync(new URL('../docs/label/reader.js', import.meta.url), 'utf8').match(/ort\.js\?v=(\w+)/)[1] })) assert.equal(createHash('sha256').update(fs.readFileSync(new URL(`../docs/label/${f}`, import.meta.url))).digest('hex').slice(0, 10), v, `put the new start of the SHA-256 of ${f} in FILES of docs/labelscan.js (ort.js: in reader.js)`);
});

test('rows and figures of a label', () => {
  assert.equal(nutrientOf('Crbohyrte/idrotas deCarbono'), 'carbs');
  assert.equal(nutrientOf('Total fat of which:'), 'fat');
  assert.equal(nutrientOf('of which Saturated fat'), 'sub');
  assert.equal(nutrientOf('Ingredients: sugar'), 'sub');
  assert.equal(nutrientOf('Store in a cool, dry place'), '');
  assert.deepEqual(valuesIn('2180 kJ / 521 kcal').map((v) => [v.n, v.unit]), [[2180, 'kJ'], [521, 'kcal']]);
  assert.deepEqual(valuesIn('<0,1 g').map((v) => [v.n, v.less]), [[.1, true]]);
  assert.equal(valuesIn('Per 100 g'), null);
});

test('real photos', () => {
  const choc = readLabel(photos.chocolate);
  assert.deepEqual(four(choc), [537, 8.7, 52, 32], 'the point of 8.7 was lost, and the energy gives it back');
  assert.deepEqual([choc.fixed, choc.food.portion, choc.fits], [[{ key: 'protein', was: '87', now: 8.7 }], 25, true]);
  assert.match(noteOf(choc), /read as 87\. 8\.7 fits/);
  assert.deepEqual(four(readLabel(photos.cup)), [80, 5.1, 10, 2.1], 'a round cup, with the g read as a 9');
  assert.deepEqual(four(readLabel(photos.pouch)), [384, 9.7, 55, 14.1], 'a bent pouch in three languages');
  assert.deepEqual(four(readLabel(photos.badges)), [322, 10.5, 64, 3.2], 'not the badges of one serving above the table');
  assert.deepEqual(four(readLabel(photos.coffee)), [364, 5.6, 81, 0], 'not the column of a serving');
  assert.deepEqual(four(readLabel(photos.nrv)), [358, 18.7, 58, 2.6]);
});

test('a photo that is too blurred leaves gaps in place of guesses', () => {
  const r = readLabel(photos.blurred);
  assert.notEqual(r.fits, true);
  assert.deepEqual(four(r), [null, .2, 70, null]);
  assert.match(noteOf(r), /energy and fat could not be read/);
});

test('only a serving, one missing figure, figures that clash, and no table', () => {
  const one = readLabel(table([['Energy', '1000 kJ'], ['Protein', '10 g'], ['Carbohydrate', '30 g'], ['Total fat', '8.6 g']], ['Per 50 g serving']));
  assert.deepEqual([...four(one), one.food.portion, one.basis], [478, 20, 60, 17.2, 50, 'serving']);
  const gap = readLabel(table([['Energy', '2000 kJ', '1000 kJ'], ['Protein', '20 g', '10 g'], ['Carbohydrate', '60 g', '30 g'], ['Sodium', '10 mg', '5 mg']]));
  assert.equal(gap.food.fat, null);
  assert.equal(gap.extra.key, 'fat');
  const clash = readLabel(table([['Energy', '2000 kJ'], ['Protein', '3 g'], ['Carbohydrate', '4 g'], ['Total fat', '5 g']], ['Per 100 g']));
  assert.equal(clash.fits, false);
  assert.equal(readLabel(table([['Energy', '180 kJ'], ['Protein', '0 g'], ['Carbohydrate', '10.6 g'], ['Total fat', '0 g']], ['Per 100 ml'])).food.liquid, true);
  assert.equal(readLabel([]), null);
  assert.equal(readLabel(table([['Store in a cool place', '100 g']])), null);
});

test('more looks only when they are needed, also upside down', async () => {
  const asked = [], seen = (lines) => ({ lines, width: 1000, height: 1000, tall: 0 });
  const ask = (good) => async (how) => { asked.push(how); return seen(how.turn === good ? photos.nrv : []); };
  assert.equal((await figuresOf(ask(0))).food.kcal, 358);
  assert.equal(asked.length, 1);
  assert.equal((await figuresOf(ask(180))).view.turn, 180);
  assert.equal(await figuresOf(ask(-1)), null);
});
