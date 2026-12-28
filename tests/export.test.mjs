import test from 'node:test';
import assert from 'node:assert/strict';
import { contentOf, mailTo, textOf } from '../docs/export.js';
import { PAGE, layout, pdf, plain, widthOf, wrap } from '../docs/pdf.js';
import * as V from '../docs/vault.js';
import { world } from './sync.test.mjs';

const recipe = (o = {}) => ({ ...V.readRecipe('Pie', V.newRecipe('Pie', { ingredients: '# Dough\n100 g flour\n1 cup [[Stock|broth]]', directions: '- **Step 1:** Bake at 180 C.\nServe.', servings: '4', notes: 'Use **less** salt.', time: '1 h', source: 'https://www.pies.example/a(b)' })), ...o });
const opened = (bytes) => Buffer.from(bytes).toString('latin1');

test('the export has the amounts and units that the page shows, without Markdown', () => {
  const c = contentOf(recipe({ scale: 2 }), { serves: '8 people', units: 'metric' });
  assert.deepEqual(c.ingredients, [{ head: 'Dough' }, { text: '200 g flour' }, { text: '500 ml broth' }]);
  assert.deepEqual(c.steps, ['Bake at 180 C.', 'Serve.']);
  assert.equal(textOf(c), 'Pie\n\nTime: 1 h\nServings: 8 people\n\nIngredients\n\nDough\n- 200 g flour\n- 500 ml broth\n\nDirections\n1. Bake at 180 C.\n2. Serve.\n\nNotes\nUse less salt.\n\nSource: https://www.pies.example/a(b)');
});

test('letters that the PDF lacks become something close', () => {
  assert.equal(plain('1⅓ cup, 25-\u206035 “Crème” ½ → 😀 ok'), '1 1/3 cup, 25-35 “Crème” ½ -> ok');
});

test('lines and pages: nothing runs over an edge, and a long recipe goes on', () => {
  for (const l of wrap('a few words and https://example.com/' + 'x'.repeat(200), 120, 10)) assert.ok(widthOf(l, 10) <= 120, l);
  const c = contentOf(recipe({ directions: Array(60).fill('Stir it well and wait until it is done. '.repeat(4)).join('\n') }), { serves: '4 people', units: 'original' }), pages = layout({ ...c, photo: null });
  assert.ok(pages.length > 2);
  for (const x of pages.flat()) assert.ok(x.x >= 0 && x.x + x.w <= PAGE.w - 47 && x.y < PAGE.h - 30, JSON.stringify(x));
  assert.equal(pages.flat().filter((x) => /^\d+$/.test(x.s)).length, 60);
});

test('the file: every object is where its table says, and brackets are safe', () => {
  const c = contentOf(recipe({ name: 'Pie (old) \\ é' }), { serves: '4 people', units: 'original' }), photo = { data: Buffer.from('\xff\xd8photo', 'latin1').toString('base64'), w: 4, h: 3 };
  const t = opened(pdf(layout({ ...c, photo }), { title: c.name, photo }));
  const at = Number(t.match(/startxref\n(\d+)/)[1]), table = t.slice(at).split('\n').slice(3).filter((l) => / 00000 n /.test(l));
  assert.ok(t.startsWith('%PDF-1.4') && t.slice(at).startsWith('xref'));
  table.forEach((l, i) => assert.ok(t.slice(Number(l.slice(0, 10))).startsWith(`${i + 1} 0 obj\n`)));
  assert.ok(t.includes('(Pie \\(old\\) \\\\ \xe9) Tj') && t.includes('/URI (https://www.pies.example/a\\(b\\))'));
});

test('Gmail opens with the recipe, or with one line when that is too long for an address', () => {
  assert.equal(new URL(mailTo('Mac & Cheese', 'a & b')).searchParams.get('body'), 'a & b');
  const long = mailTo('Pie', 'x'.repeat(9000));
  assert.ok(long.length < 6000 && new URL(long).searchParams.get('body').includes('attached PDF'));
});

test('Drive: a PDF goes in its own folder, once for each recipe, and not from a guest', async () => {
  const w = world(), s = await w.browser(), data = (t) => Buffer.from('%PDF-1.4\n' + t).toString('base64'), files = () => [...w.obsidian.drive.values()].filter((f) => /\.pdf$/.test(f.name));
  const one = await s.ask('pdf', { name: "Mom's pie", data: data('one') }), two = await s.ask('pdf', { name: "Mom's pie", data: data('two') });
  assert.equal(one.id, two.id);
  assert.deepEqual(files().map((f) => [f.name, f.text]), [["Mom's pie.pdf", '%PDF-1.4\ntwo']]);
  const folders = [...w.obsidian.drive.values()].filter((f) => f.name === 'Recipe PDFs');
  assert.deepEqual(folders.map((f) => [f.parents[0], f.id]), [['root', files()[0].parents[0]]]);
  await assert.rejects(s.ask('pdf', { name: 'x', data: 'PHN2Zz4=' }), /not a PDF/);
  const { key } = await w.post('', { action: 'login', user: 'Guest', password: 'look-only' });
  assert.match((await w.post('', { action: 'pdf', key, name: 'x', data: data('x') })).error, /guest/);
});
