// What a new device fetches before its first screen, and the parts that come after it (docs/later.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { later, part } from '../docs/later.js';

const docs = new URL('../docs/', import.meta.url), read = (f) => fs.readFileSync(new URL(f, docs), 'utf8');

test('the Macros page and Analytics are not loaded at the start', () => {
  const by = new Map([['first.js', null], ['app.js', null]]);
  for (const f of by.keys()) for (const [, m] of read(f).matchAll(/(?:\bfrom|^import) '\.\/([\w.-]+\.js)'/gm)) if (!by.has(m)) by.set(m, f);
  const chain = (f) => (f ? [...chain(by.get(f)), f] : []);
  for (const f of ['eating.js', 'daypage.js', 'goals.js', 'nutrients.js', 'micros.js', 'micro-list.js', 'barcode.js', 'labelscan.js', 'slipscan.js', 'slip.js', 'analytics.js', 'tracker.js', 'pastlog.js', 'check.js', 'value.js']) {
    assert.ok(!by.has(f), `${f} is loaded at the start again, through ${chain(f).join(' > ')}. Use import('./${f}') there, or see docs/later.js`);
  }
  const ahead = [...read('index.html').matchAll(/rel="(?:modulepreload|later)" href="([\w.-]+)\?/g)].map((m) => m[1]);
  assert.deepEqual(ahead.sort(), [...by.keys()].sort(), 'index.html fetches ahead what the start needs, and nothing else. Run tools/stamp.py');
});

test('the sign-in form waits for a few small files only', () => {
  const need = new Set(['first.js']);
  for (const f of need) for (const [, m] of read(f).matchAll(/\bfrom '\.\/([\w.-]+\.js)'/g)) need.add(m);
  assert.deepEqual([...need].sort(), ['door.js', 'first.js', 'names.js', 'people.js']);
  const page = read('index.html'), ahead = [...page.matchAll(/rel="modulepreload" href="([\w.-]+)\?/g)].map((m) => m[1]);
  assert.deepEqual(ahead.sort(), [...need].sort(), 'index.html asks for them alone, and first.js for the rest');
  assert.match(page, /<script type="module" src="first\.js\?v=/);
});

test('every script is in the list that sw.js keeps for opening without a signal', () => {
  const map = JSON.parse(read('index.html').match(/<script type="importmap">(.*?)<\/script>/s)[1]).imports;
  assert.deepEqual(Object.keys(map).sort(), fs.readdirSync(docs).filter((f) => f.endsWith('.js') && f !== 'sw.js').map((f) => './' + f).sort());
});

test('a part is made once, and asked for again after it failed', async () => {
  let asked = 0, made = 0, signal = false;
  const p = part(async () => { asked++; if (!signal) throw new TypeError('no signal'); return [1, 2]; }, (a, b) => { made++; return a + b; });
  await assert.rejects(p.load());
  assert.equal(p.it, null);
  signal = true;
  await Promise.all([p.load(), p.load()]);
  assert.deepEqual([asked, made, p.it, p.here], [2, 1, 3, true]);
});

test('a page draws itself once its part is here, and a button waits for its part', async () => {
  const pages = {}, acts = {}, drawn = [], pressed = [], box = {};
  const p = part(async () => [], () => { acts.late = (b) => pressed.push(b.dataset.act); });
  const rest = later({ $: () => box, esc: String, pages, acts, route: () => ['one'], toast: assert.fail, parts: { one: { title: 'One', part: p } }, arrived: (id) => drawn.push(id) });
  assert.match(pages.one.html(), /Opening One/);
  rest.act({ dataset: { act: 'late' } });
  await new Promise((done) => setTimeout(done));
  assert.deepEqual([drawn, pressed], [['one'], ['late']]);
});
