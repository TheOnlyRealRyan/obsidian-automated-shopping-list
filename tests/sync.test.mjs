// Runs the real backend/Code.gs against a pretend Google Drive, with the site's sync code in front of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
import * as V from '../docs/vault.js';
import { Store, recipeDoc } from '../docs/store.js';
import { history } from '../docs/vault-scripts.js';

const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');
const sha = (s) => crypto.createHash('sha256').update(s).digest('base64');
const PLAN = '> | Day | Dinner |\n> | --- | --- |\n> | Fri | [[Lasagna]] |\n> | Sat |  |\n';

export function world({ old = false } = {}) {
  const drive = new Map(), props = {}, cache = {}, web = {};
  let n = 0;
  const add = (name, parent, text) => { const id = 'id' + ++n; drive.set(id, { id, name, parents: [parent], text, trashed: false, t: n }); return id; };
  const meta = (f) => ({ id: f.id, name: f.name, parents: f.parents, trashed: f.trashed, md5Checksum: md5(f.text), size: '9', mimeType: f.type ?? (/\.jpg$/.test(f.name) ? 'image/jpeg' : 'text/markdown') });
  const answer = (code, body, type = 'application/json') => ({ getResponseCode: () => code, getContentText: () => (typeof body === 'string' ? body : JSON.stringify(body)), getBlob: () => ({ getContentType: () => type, getBytes: () => Buffer.from(body) }) });
  const fetch = (url, o = {}) => {
    const u = new URL(url), id = u.pathname.split('/files/')[1];
    if (u.pathname.startsWith('/broken') || /^\/pngonly.*-rj-l\d+$/.test(u.pathname)) return answer(500, {});
    if (u.hostname === 'lh3.example') return answer(200, 'jpeg ' + url, 'image/jpeg');
    if (web[url]) { assert.equal(o.headers.Authorization, undefined); return web[url]; }
    assert.equal(o.headers.Authorization, 'Bearer token');
    if (u.searchParams.get('uploadType') === 'multipart') {
      const [, m, t] = Buffer.from(o.payload).toString('utf8').split(/--part\w+(?:\r\n|--)/), after = (s) => s.slice(s.indexOf('\r\n\r\n') + 4, -2);
      const j = JSON.parse(after(m)), text = /base64/.test(t) ? Buffer.from(after(t), 'base64').toString('latin1') : after(t), f = drive.get(id || add(j.name, j.parents[0], ''));
      Object.assign(f, { text, type: j.mimeType ?? f.type }); return answer(200, meta(f));
    }
    if (!id && o.method === 'post') { const j = JSON.parse(o.payload), f = drive.get(add(j.name, j.parents[0], '')); f.type = j.mimeType; return answer(200, meta(f)); }
    if (u.pathname.startsWith('/upload/')) {
      if (server.stopAt === id) { server.stopAt = ''; throw Error('interrupted'); }
      const f = drive.get(id); f.text = Buffer.from(o.payload).toString('utf8'); f.t = ++n; return answer(200, meta(f)); }
    if (id) { const f = drive.get(id); if (!f) return answer(404, {}); if (o.method === 'patch') { f.trashed = JSON.parse(o.payload).trashed; return answer(200, meta(f)); } return answer(200, u.searchParams.get('alt') === 'media' ? f.text : meta(f)); }
    const typed = u.searchParams.get('q').match(/^'(\w+)' in parents and name = '((?:\\.|[^'\\])*)' and mimeType = '([^']+)' and trashed = false$/);
    if (typed) return answer(200, { files: [...drive.values()].filter((f) => !f.trashed && f.parents[0] === typed[1] && f.name === typed[2].replace(/\\(.)/g, '$1') && f.type === typed[3]).map(meta) });
    const q = u.searchParams.get('q'), img = /name = '/.test(q);
    if (img) return answer(200, { files: [...q.matchAll(/name = '((?:\\.|[^'\\])*)'/g)].map((m) => m[1].replace(/\\(.)/g, '$1')).flatMap((name) => {
      const f = [...drive.values()].find((x) => x.name === name && x.parents[0] === 'I');
      return name === 'a.png' ? [{ name, thumbnailLink: 'https://lh3.example/x=s220' }] : name === 'png.png' ? [{ name, thumbnailLink: 'https://lh3.example/pngonly=s220' }] : name === 'broken.png' ? [{ name, thumbnailLink: 'https://lh3.example/broken=s220' }] : f ? [{ id: f.id, name, size: '9', mimeType: 'image/jpeg' }] : [];
    }) });
    const parents = [...q.matchAll(/'(\w+)' in parents/g)].map((m) => m[1]);
    if (parents.some((id) => /^id/.test(id) && !drive.has(id))) return answer(404, {}); // as Drive does for a folder that was deleted for good
    return answer(200, { files: [...drive.values()].filter((f) => !f.trashed && parents.includes(f.parents[0])).sort((a, b) => b.t - a.t).map(meta) });
  };
  const ctx = vm.createContext({
    console, JSON, encodeURIComponent,
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = v; }, setProperties: (o) => Object.assign(props, o) }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache[k] ?? null, put: (k, v) => { cache[k] = v; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ScriptApp: { getOAuthToken: () => 'token' },
    Utilities: { getUuid: () => crypto.randomUUID(), DigestAlgorithm: {}, Charset: {}, computeDigest: (a, s) => crypto.createHash('sha256').update(s).digest(), base64Encode: (b) => Buffer.from(b).toString('base64'), newBlob: (s) => ({ getBytes: () => Buffer.from(s) }) },
    UrlFetchApp: { fetch, fetchAll: (list) => list.map((r) => fetch(r.url, r)) },
    ContentService: { MimeType: {}, createTextOutput: (t) => ({ t, setMimeType() { return this; } }) },
  });
  const code = fs.readFileSync(new URL('../backend/Code.gs', import.meta.url), 'utf8')
    .replace("RECIPES: ''", "RECIPES: 'R'").replace("LISTS: ''", "LISTS: 'L'").replace("IMAGES: ''", "IMAGES: 'I'")
    .replace("FIRST_PASSWORD: ''", `FIRST_PASSWORD: 'salt:${sha('saltletmein-1')}'`)
    .replace("GUEST_PASSWORD: ''", `GUEST_PASSWORD: 'salt:${sha('saltlook-only')}'`)
    .replace("ACCESS_PASSWORD: ''", `ACCESS_PASSWORD: 'salt:${sha('saltlet-me-join')}'`);
  if (old) assert.ok(code.includes(", history: 'Cooking History.md'") && code.includes(', kinds: kinds_()'));
  const drop = (c) => c.replace(", history: 'Cooking History.md'", '').replace(', kinds: kinds_()', ''); // the script from before the history
  const start = (c) => vm.runInContext(`{${c.replace(/^const (CONFIG|LISTS_USED|MADE_LATER|FIRST_PEOPLE|slug_|signedUp_|one_|names_|kinds_|OWN_RECIPES|PRIVATE|GUEST_MAY|API|UPLOAD|props_|random_|hash_|query_|text_) /gm, 'var $1 ')}}`, ctx);
  start(old ? drop(code) : code);
  const server = { down: false, log: [], lose: 0 };
  const post = async (url, body) => {
    await null;
    if (server.down) throw new Error('offline');
    server.log.push(body.action);
    const out = JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }).t);
    if (server.lose && body.action !== 'sync') { server.lose--; throw new Error('answer lost'); }
    return out;
  };
  const browser = async () => {
    const mem = {}, notes = [];
    const s = new Store({ storage: { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } }, post, notice: (t) => notes.push(t) });
    s.notes = notes;
    const { key } = await post('', { action: 'login', password: 'letmein-1' });
    s.change((x) => { x.url = 'u'; x.key = key; });
    await s.sync();
    return s;
  };
  const obsidian = { edit: (name, fn) => { const f = [...drive.values()].find((x) => x.name === name + '.md' && !x.trashed); f.text = fn(f.text); f.t = ++n; }, text: (name) => [...drive.values()].find((x) => x.name === name + '.md' && !x.trashed)?.text, add, drive };
  drive.set('R', { id: 'R', name: 'Recipes', parents: ['F'], text: '', trashed: false, t: 0 });
  add('Lasagna.md', 'R', V.newRecipe('Lasagna', { ingredients: '1 egg', directions: 'Bake.', servings: '4' }));
  add('Lasagna (conflict 2026-12-25-22-23-29).md', 'R', 'old');
  add('Dinner Plan.md', 'L', PLAN); add('Master Shopping List.md', 'L', '# Full List\n'); add('Wine List.md', 'L', 'private');
  return { post, server, browser, obsidian, props, web, answer, ctx, update: () => start(code) };
}
const settle = async (s) => { while (s.busy) await s.busy.catch(() => {}); };
const plan = (row, day, from, to) => ({ doc: 'plan', do: 'plan', row, day, from, to, link: true });

test('sign in: password, lockout, key', async () => {
  const w = world(), login = (q) => w.post('', { action: 'login', ...q });
  assert.equal((await w.post('', { action: 'sync', key: '' })).error, 'key');
  assert.equal((await login({ password: 'x' })).error, 'password');
  assert.equal((await w.post('', { action: 'sync' })).error, 'key');
  const { key } = await login({ password: 'letmein-1' });
  assert.equal(key.length, 64);
  assert.equal((await w.post('', { action: 'password', key, old: 'wrong', password: 'something else' })).error, 'password');
  const next = await w.post('', { action: 'password', key, old: 'letmein-1', password: 'something else' });
  assert.notEqual(next.key, key);
  assert.equal((await w.post('', { action: 'sync', key })).error, 'key');
  assert.equal((await login({ password: 'letmein-1' })).error, 'password');
  for (let i = 0; i < 20; i++) await login({ password: 'x' });
  assert.equal((await login({ password: 'something else' })).error, 'wait');
});

test('the site sees recipes, the plan and the ticks, and nothing else', async () => {
  const w = world(), s = await w.browser();
  assert.deepEqual([...s.view().recipes.keys()], ['lasagna']);
  assert.equal(Object.keys(s.s.files).length, 3);
  const wine = [...w.obsidian.drive.values()].find((f) => f.name === 'Wine List.md');
  assert.match((await w.post('', { action: 'write', key: s.s.key, id: wine.id, ver: md5('private'), text: 'x' })).error, /not one the site/);
});

test('Obsidian to site: new, changed and removed notes arrive', async () => {
  const w = world(), s = await w.browser();
  w.obsidian.add('Fish Tacos.md', 'R', V.newRecipe('Fish Tacos', { servings: '2' }));
  w.obsidian.edit('Lasagna', (t) => V.setProp(t, 'cuisine', 'Italian'));
  await s.sync();
  assert.equal(V.readRecipe('', s.view().recipes.get('lasagna').text).cuisine, 'Italian');
  assert.ok(s.view().recipes.has('fish tacos'));
  [...w.obsidian.drive.values()].find((f) => f.name === 'Lasagna.md').trashed = true;
  await s.sync();
  assert.deepEqual([...s.view().recipes.keys()], ['fish tacos']);
});

test('site to Obsidian: a new recipe, a plan, a tick and an edit are written', async () => {
  const w = world(), s = await w.browser();
  s.add({ doc: recipeDoc('Stew é'), do: 'new', name: 'Stew é', text: V.newRecipe('Stew é', { notes: 'crème' }) }, plan(1, 'Sat', '', 'Stew é'), { doc: 'shop', do: 'tick', item: 'eggs', on: true }, { doc: recipeDoc('Lasagna'), do: 'edit', fields: { servings: '6' } });
  assert.equal(V.readPlan(s.view().plan)[1].name, 'Stew é');
  await settle(s);
  assert.match(w.obsidian.text('Stew é'), /crème/);
  assert.match(w.obsidian.text('Dinner Plan'), /\| Sat \| \[\[Stew é\]\]/);
  assert.match(w.obsidian.text('Master Shopping List'), /> - eggs/);
  assert.match(w.obsidian.text('Lasagna'), /servings: 6/);
  assert.equal(s.waiting, 0);
});

test('both sides changed the same note: both edits are kept', async () => {
  const w = world(), s = await w.browser();
  w.obsidian.edit('Lasagna', (t) => V.editRecipe(t, { directions: 'Bake longer.' }));
  s.add({ doc: recipeDoc('Lasagna'), do: 'edit', fields: { servings: '8' } });
  await settle(s);
  const r = V.readRecipe('', w.obsidian.text('Lasagna'));
  assert.deepEqual([r.servings, r.directions], ['8', 'Bake longer.']);
});

test('both sides planned the same day: Obsidian is kept and the site says so', async () => {
  const w = world(), s = await w.browser();
  w.obsidian.edit('Dinner Plan', (t) => t.replace('[[Lasagna]]', '[[Burgers]]'));
  s.add(plan(0, 'Fri', 'Lasagna', 'Fish Tacos'), plan(1, 'Sat', '', 'Lasagna'));
  await settle(s);
  assert.deepEqual(V.readPlan(w.obsidian.text('Dinner Plan')).map((r) => r.name), ['Burgers', 'Lasagna']);
  assert.match(s.notes[0], /Fri was changed on another device to Burgers, so Fish Tacos was not planned/);
});

test('offline changes wait, survive a reload and are sent once', async () => {
  const w = world(), s = await w.browser();
  w.server.down = true;
  s.add({ doc: recipeDoc('Soup'), do: 'new', name: 'Soup', text: V.newRecipe('Soup', {}) }, plan(1, 'Sat', '', 'Soup'));
  await settle(s);
  assert.equal(s.waiting, 2);
  const s2 = new Store({ storage: s.storage, post: w.post });
  assert.ok(s2.view().recipes.has('soup'));
  w.server.down = false; w.server.lose = 2; // the note is made, but the answer never arrives
  await s2.sync().catch(() => {}); await s2.sync().catch(() => {}); await s2.sync();
  assert.equal([...w.obsidian.drive.values()].filter((f) => f.name.startsWith('Soup')).length, 1);
  assert.equal(V.readPlan(w.obsidian.text('Dinner Plan'))[1].name, 'Soup');
  assert.equal(s2.waiting, 0);
});

test('a name that is already taken gets a number, and the plan follows', async () => {
  const w = world(), s = await w.browser();
  w.obsidian.add('Soup.md', 'R', 'theirs');
  s.add({ doc: recipeDoc('Soup'), do: 'new', name: 'Soup', text: V.newRecipe('Soup', {}) }, plan(1, 'Sat', '', 'Soup'), { doc: recipeDoc('Soup'), do: 'edit', fields: { servings: '3' } });
  await settle(s);
  assert.equal(w.obsidian.text('Soup'), 'theirs');
  assert.match(w.obsidian.text('Soup 2'), /servings: 3/);
  assert.equal(V.readPlan(w.obsidian.text('Dinner Plan'))[1].name, 'Soup 2');
});

test('a recipe removed in Obsidian drops its waiting edit with a message', async () => {
  const w = world(), s = await w.browser();
  [...w.obsidian.drive.values()].find((f) => f.name === 'Lasagna.md').trashed = true;
  s.add({ doc: recipeDoc('Lasagna'), do: 'prop', key: 'scale', value: 2 });
  await settle(s);
  assert.equal(s.waiting, 0);
  assert.match(s.notes[0], /not there any more/);
});

test('pictures', async () => {
  const w = world(), s = await w.browser();
  assert.match(Buffer.from((await s.ask('image', { name: 'a.png' })).data, 'base64').toString(), /=s1200-rj-l80$/);
  assert.equal((await s.ask('image', { name: 'b.png' })).missing, true);
  await assert.rejects(s.ask('image', { name: 'broken.png' }), /did not send/);
  await s.ask('photo', { name: "Mom's pie", data: '/9j/4AA=' });
  const { images } = await s.ask('images', { names: ['a.png', "Mom's pie.jpg", 'b.png', 'broken.png'] });
  assert.deepEqual(Object.keys(images).sort(), ["Mom's pie.jpg", 'a.png', 'b.png']); // the one that failed is left out
  assert.match(Buffer.from(images['a.png'].data, 'base64').toString(), /=s1200-rj-l80$/);
  assert.match(Buffer.from((await s.ask('image', { name: 'png.png' })).data, 'base64').toString(), /=s1200$/); // Drive would not make a JPEG of it
  assert.equal(images["Mom's pie.jpg"].type, 'image/jpeg');
  assert.equal(images['b.png'].missing, true);
  const many = await s.ask('images', { small: true, names: ["Mom's pie.jpg", ...Array.from({ length: 30 }, (_, i) => i + '.png')] }); // too many for the address of one search
  assert.equal(many.images["Mom's pie.jpg"].type, 'image/jpeg');
  assert.equal(Object.values(many.images).filter((x) => x.missing).length, 30);
  assert.match(Buffer.from((await s.ask('images', { small: true, names: ['a.png'] })).images['a.png'].data, 'base64').toString(), /=s480-rj-l70$/);
});

test('deleting a recipe: to the trash with its last change saved, back again, and nothing else can go', async () => {
  const w = world(), s = await w.browser(), of = (name) => [...w.obsidian.drive.values()].find((f) => f.name === name + '.md');
  s.add({ doc: recipeDoc('Lasagna'), do: 'edit', fields: { servings: '8' } });
  const file = await s.trash('Lasagna');
  assert.deepEqual([of('Lasagna').trashed, /servings: 8/.test(of('Lasagna').text), s.view().recipes.size], [true, true, 0]);
  assert.match(w.obsidian.text('Dinner Plan'), /Lasagna/);
  await s.untrash(file); await s.sync();
  assert.deepEqual([of('Lasagna').trashed, s.view().recipes.size], [false, 1]);
  w.obsidian.edit('Lasagna', (t) => t + '\nmore');
  await assert.rejects(s.trash('Lasagna'), /just changed on another device/);
  assert.equal(of('Lasagna').trashed, false);
  await s.trash('Lasagna'); w.obsidian.add('Lasagna.md', 'R', 'new');
  await assert.rejects(s.untrash(file), /new recipe with this name/);
  assert.match((await w.post('', { action: 'trash', key: s.s.key, id: s.file('plan').id, ver: s.file('plan').ver })).error, /Only recipes/);
  const guest = await w.post('', { action: 'guest', key: s.s.key });
  assert.match((await w.post('', { action: 'trash', key: guest.key, id: file.id })).error, /guest/);
});

test('a photo: saved under a free name, linked in the note, and shown before Drive has scaled it', async () => {
  const w = world(), s = await w.browser(), data = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString('base64');
  assert.deepEqual([(await s.ask('photo', { name: "Mom's pie", data })).name, (await s.ask('photo', { name: "Mom's pie", data })).name], ["Mom's pie.jpg", "Mom's pie 2.jpg"]);
  assert.equal(Buffer.from([...w.obsidian.drive.values()].find((f) => f.name === "Mom's pie.jpg").text, 'latin1').toString('base64'), data);
  assert.equal((await s.ask('image', { name: "Mom's pie.jpg" })).type, 'image/jpeg');
  await assert.rejects(s.ask('photo', { name: 'x', data: 'PHN2Zz4=' }), /not a JPEG/);
  s.add({ doc: recipeDoc('Lasagna'), do: 'photo', file: 'Lasagna.jpg' }); await settle(s);
  assert.match(w.obsidian.text('Lasagna'), /---\n!\[\[Lasagna\.jpg\]\]\n### Lasagna/);
});

test('a web page: only the recipe comes back, and a refusal is told apart', async () => {
  const w = world(), s = await w.browser();
  const wool = 'https://www.woolworths.co.za/prod/_/A-6009171079987';
  w.web[wool] = w.answer(200, '<p>Milk</p><script>{"data":[{"sequence":1,"element1":"278","element2":"695","element3":"kJ","text":"Energy","type":"NUTRITIONAL"}]}</script>');
  const label = await s.ask('page', { url: wool, nutrition: true });
  assert.equal(label.page, '<p>Milk</p>');
  assert.equal(label.nutrition[0].element1, '278');
  assert.equal(label.nutrition[0].element2, undefined);
  w.web['https://a.example/pie'] = w.answer(200, '<script type="application/ld+json">{"@type":"Recipe"}</script><script type="application/ld+json">{"@type":"Person"}</script>');
  w.web['https://a.example/old'] = w.answer(200, '<style>x</style><p>Pie</p><script>1</script>');
  w.web['https://a.example/no'] = w.answer(403, 'no');
  const ask = async (url) => JSON.parse(JSON.stringify(await s.ask('page', { url })));
  assert.deepEqual(await ask('https://a.example/pie'), { blocks: ['{"@type":"Recipe"}'] });
  assert.deepEqual(await ask('https://a.example/old'), { blocks: [], page: '<p>Pie</p>' });
  assert.match((await ask('https://a.example/no')).refused, /403/);
  await assert.rejects(s.ask('page', { url: 'file:///etc' }), /not the address/);
});

test('changes made on the saved copy reach Drive after connecting', async () => {
  const w = world(), mem = {};
  const s = new Store({ storage: { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } }, post: w.post });
  s.change((x) => { x.files = { c1: { id: 'c1', name: 'Dinner Plan', kind: 'plan', ver: '', text: PLAN }, c2: { id: 'c2', name: 'Lasagna', kind: 'recipe', ver: '', text: 'old' } }; });
  s.add(plan(1, 'Sat', '', 'Lasagna'), { doc: recipeDoc('Lasagna'), do: 'prop', key: 'scale', value: 2 });
  const { key } = await w.post('', { action: 'login', password: 'letmein-1' });
  s.change((x) => { x.url = 'u'; x.key = key; });
  await s.sync();
  assert.equal(V.readPlan(w.obsidian.text('Dinner Plan'))[1].name, 'Lasagna');
  assert.match(w.obsidian.text('Lasagna'), /scale: 2/);
  assert.equal(s.waiting, 0);
});

test('ideas: the note is made once, and an existing one is added to', async () => {
  const w = world(), a = await w.browser(), b = await w.browser();
  const add = (idea) => ({ doc: 'ideas', do: 'idea', idea, on: true });
  a.add(add('Ramen')); await settle(a);
  b.add(add('Kiev')); assert.equal(V.readIdeas(b.view().ideas).length, 1); await settle(b);
  assert.match(w.obsidian.text('Dinner ideas'), /^# Dinner ideas\n\n## To try\n\n- Ramen\n- Kiev\n/);
  assert.equal([...w.obsidian.drive.values()].filter((f) => f.name === 'Dinner ideas.md').length, 1);
  const other = world(); other.obsidian.add('Dinner Ideas.md', 'L', 'Mine\n'); // written another way, still the same note
  const c = await other.browser(); c.add(add('Pho')); await settle(c);
  assert.equal(other.obsidian.text('Dinner Ideas'), 'Mine\n\n## To try\n\n- Pho\n');
  b.add({ doc: 'ideas', do: 'idea', idea: 'Ramen', on: false }); await settle(b); await a.sync();
  assert.deepEqual(V.readIdeas(a.view().ideas).map((i) => i.name), ['Kiev']);
  assert.equal(b.waiting, 0);
});

test('a swap happens whole or not at all, and tags are written', async () => {
  const w = world(), s = await w.browser(), swap = { doc: 'plan', do: 'swap', row: 0, day: 'Fri', from: 'Lasagna', row2: 1, day2: 'Sat', to: '' };
  s.add(swap, { doc: recipeDoc('Lasagna'), do: 'tag', tag: 'favourite', on: true }); await settle(s);
  assert.deepEqual(V.readPlan(w.obsidian.text('Dinner Plan')).map((r) => r.name), ['', 'Lasagna']);
  assert.match(w.obsidian.text('Lasagna'), /  - recipe\n  - favourite\n/);
  w.obsidian.edit('Dinner Plan', (t) => t.replace('[[Lasagna]]', '[[Burgers]]'));
  s.add({ ...swap, from: '', to: 'Lasagna' }); await settle(s);
  assert.deepEqual(V.readPlan(w.obsidian.text('Dinner Plan')).map((r) => r.name), ['', 'Burgers']);
  assert.match(s.notes[0], /not swapped/);
});

const cook = (name, at, was, on = true) => ({ doc: 'history', do: 'cook', on, name, at, was });

test('cooking history: each time is a row, the old date is kept, and undo takes one row out', async () => {
  const w = world(), s = await w.browser();
  s.add(cook('Lasagna', '2026-12-26T18:30:05', '2026-11-02T19:00:00'), { doc: recipeDoc('Lasagna'), do: 'prop', key: 'last made', value: '2026-12-26T18:30:05' });
  await settle(s);
  assert.match(w.obsidian.text('Cooking History'), /\| 2026-11-02 19:00 \| \[\[Lasagna\]\] \|\n\| 2026-12-26 18:30 \| \[\[Lasagna\]\] \|\n$/);
  assert.match(w.obsidian.text('Lasagna'), /last made: 2026-12-26T18:30:05/);
  w.obsidian.edit('Cooking History', (t) => t + '| 2026-12-27 | [[Burgers]] |\n'); // added in Obsidian meanwhile
  s.add(cook('Lasagna', '2026-12-26T18:30:05', undefined, false)); await settle(s);
  assert.deepEqual(history.read(w.obsidian.text('Cooking History')).map((r) => r.day + r.name), ['2026-11-02Lasagna', '2026-12-27Burgers']);
  assert.equal([...w.obsidian.drive.values()].filter((f) => f.name === 'Cooking History.md').length, 1);
});

test('cooking history: with an older script it waits, holds nothing else up, and is saved after the update', async () => {
  const w = world({ old: true }), s = await w.browser();
  s.add(cook('Lasagna', '2026-12-26T18:30:05'), { doc: recipeDoc('Lasagna'), do: 'prop', key: 'last made', value: '2026-12-26T18:30:05' });
  await settle(s); await s.sync();
  assert.match(w.obsidian.text('Lasagna'), /last made: 2026-12-26/);
  assert.deepEqual([s.waiting, s.held, s.error], [1, 1, '']);
  w.update(); await s.sync();
  assert.deepEqual([s.waiting, history.read(w.obsidian.text('Cooking History')).length], [0, 1]);
});

test('cooking history: a renamed new recipe keeps its name in step', async () => {
  const w = world(), s = await w.browser();
  w.obsidian.add('Soup.md', 'R', 'theirs');
  s.add({ doc: recipeDoc('Soup'), do: 'new', name: 'Soup', text: V.newRecipe('Soup', {}) }, cook('Soup', '2026-12-26T18:00:00')); await settle(s);
  assert.match(w.obsidian.text('Cooking History'), /\[\[Soup 2\]\]/);
});

test('what is in the kitchen: one list for every device, in a note Obsidian can edit', async () => {
  const w = world(), a = await w.browser(), b = await w.browser(), op = (item, on = true) => ({ doc: 'kitchen', do: 'kitchen', item, on });
  a.add(op('rice'), op('chicken')); await settle(a);
  b.add(op('Rice'), op('lentils')); await settle(b); // each device had a list of its own before
  assert.equal(w.obsidian.text('In the kitchen'), '# In the kitchen\n\n- rice\n- chicken\n- lentils\n');
  w.obsidian.edit('In the kitchen', (t) => t + '- [ ] Eggs\n'); b.add(op('chicken', false)); await settle(b); await a.sync();
  assert.deepEqual(V.readKitchen(a.view().kitchen), ['rice', 'lentils', 'Eggs']);
  const c = await world({ old: true }).browser(); c.add(op('rice')); await settle(c);
  assert.deepEqual([c.held, c.error, V.readKitchen(c.view().kitchen)], [1, '', ['rice']]);
});

test('a new address for Drive keeps the sign-in and unsaved changes, and test data is left behind', async () => {
  const w = world(), s = await w.browser();
  w.server.down = true; s.add(plan(1, 'Sat', '', 'Lasagna')); await settle(s); w.server.down = false;
  s.connect('v', 'test'); assert.deepEqual([s.s.url, s.connected, s.waiting], ['v', true, 1]);
  await s.sync(); assert.equal(V.readPlan(w.obsidian.text('Dinner Plan'))[1].name, 'Lasagna');
  s.connect('test', 'test'); s.add(plan(0, 'Fri', 'Lasagna', '')); s.connect('v', 'test');
  assert.deepEqual([s.connected, s.waiting, s.view().plan], [false, 0, '']);
});

test('unchanged pulls keep the view and persist only the last check time', async () => {
  const w = world(), s = await w.browser(), view = s.view();
  const writes = [], save = s.storage.setItem;
  s.storage.setItem = (k, v) => { writes.push(k); save(k, v); };
  await s.sync();
  await s.sync();
  assert.deepEqual(writes, ['recipes:checked', 'recipes:checked']);
  assert.equal(s.view(), view);
  const reopened = new Store({ storage: s.storage, post: w.post });
  assert.equal(reopened.s.synced, s.s.synced);
  assert.deepEqual(reopened.view(), view);
  w.obsidian.edit('Lasagna', (t) => t + ' changed');
  await s.sync();
  assert.equal(writes.at(-1), 'recipes');
  assert.match(s.view().recipes.get('lasagna').text, /changed$/);
});

test('an unchanged response still picks up an offline edit queued in another tab', async () => {
  const w = world(), s = await w.browser(), other = new Store({ storage: s.storage, post: w.post });
  other.change((x) => x.ops.push({ id: 'queued', doc: 'plan', do: 'plan', day: 'Fri', to: 'Pie' }));
  await s.pull();
  assert.equal(s.s.ops[0].id, 'queued');
  assert.equal(JSON.parse(s.storage.getItem('recipes')).ops[0].id, 'queued');
});

test('renames and failed timestamp writes take the ordinary save path', async () => {
  const w = world(), s = await w.browser(), save = s.storage.setItem;
  s.storage.setItem = (k, v) => { if (k === 'recipes:checked') throw Error('quota'); save(k, v); };
  await s.sync();
  assert.equal(s.view().recipes.has('lasagna'), true);
  const f = [...w.obsidian.drive.values()].find((x) => x.name === 'Lasagna.md');
  f.name = 'Pasta.md';
  await s.sync();
  assert.equal(s.view().recipes.has('lasagna'), false);
  assert.equal(s.view().recipes.has('pasta'), true);
});

test('recipe conflicts survive reload and resolve without losing independent fields', async () => {
  for (const mine of [true, false]) {
    const w = world(), s = await w.browser();
    w.obsidian.edit('Lasagna', t => V.editRecipe(t, { servings: '6', cuisine: 'Italian' }));
    s.add({ doc: recipeDoc('Lasagna'), do: 'edit', fields: { servings: '8', time: '25 min' } });
    await settle(s);
    assert.equal(s.s.ops[0].conflict.servings, '6');
    const other = new Store({ storage: s.storage, post: w.post });
    other.add(plan(1, 'Sat', '', 'Lasagna'));
    await settle(other);
    assert.match(w.obsidian.text('Dinner Plan'), /Sat.*Lasagna/);
    await other.resolve(other.s.ops[0].id, mine);
    const recipe = V.readRecipe('Lasagna', w.obsidian.text('Lasagna'));
    assert.deepEqual([recipe.servings, recipe.time, recipe.cuisine], [mine ? '8' : '6', '25 min', 'Italian']);
    assert.equal(other.waiting, 0);
  }
});

test('a second competing edit requires a new decision', async () => {
  const w = world(), s = await w.browser();
  w.obsidian.edit('Lasagna', t => V.editRecipe(t, { servings: '6' }));
  s.add({ doc: recipeDoc('Lasagna'), do: 'edit', fields: { servings: '8' } });
  await settle(s);
  w.obsidian.edit('Lasagna', t => V.editRecipe(t, { servings: '9' }));
  await s.resolve(s.s.ops[0].id, true);
  assert.equal(s.s.ops[0].conflict.servings, '9');
});

test('sign out clears the key and cached notes, then replays offline work after authentication', async () => {
  const w = world(), s = await w.browser(), key = s.s.key;
  w.server.down = true;
  s.add(plan(1, 'Sat', '', 'Pie')); await settle(s);
  s.signOut('Ryan');
  const other = new Store({ storage: s.storage, post: w.post });
  assert.deepEqual([other.s.key, other.s.files, other.s.resume, other.waiting], ['', {}, 'Ryan', 1]);
  w.server.down = false;
  other.change(x => { x.key = key; delete x.resume; });
  await other.sync();
  assert.match(w.obsidian.text('Dinner Plan'), /Sat.*Pie/);
  assert.equal(other.waiting, 0);
});

test('failed persistence keeps both edits in memory until storage recovers', async () => {
  const w = world(), s = await w.browser(), save = s.storage.setItem;
  s.storage.setItem = () => { throw Error('full'); };
  w.server.down = true;
  s.add(plan(1, 'Sat', '', 'Pie')); await settle(s);
  s.add(plan(1, 'Sat', 'Pie', 'Fish')); await settle(s);
  assert.equal(s.waiting, 2);
  assert.throws(() => s.signOut('Ryan'));
  s.storage.setItem = save; w.server.down = false;
  await s.sync();
  assert.match(w.obsidian.text('Dinner Plan'), /Sat.*Fish/);
});

test('quiet checks skip the manifest, changed checks fetch only new bodies', async () => {
  const w = world(), s = await w.browser(), calls = [];
  s.post = async (...args) => { const r = await w.post(...args); calls.push([args[1], r]); return r; };
  await s.sync();
  assert.ok(calls[0][0].manifest && !calls[0][0].have);
  assert.deepEqual(calls[0][1], { unchanged: true });
  w.obsidian.edit('Lasagna', t => t + ' changed');
  await s.sync();
  assert.deepEqual(calls.at(-1)[1].files.filter(f => f.text).map(f => f.name), ['Lasagna']);
});

test('note backups restore the previous version and refuse a later competing change', async () => {
  const w = world(), s = await w.browser(), saved = [];
  s.archive = { save: async files => saved.push(...files) };
  const old = w.obsidian.text('Lasagna');
  s.add({ doc: recipeDoc('Lasagna'), do: 'edit', fields: { servings: '8' } });
  await settle(s);
  assert.equal(saved[0].text, old);
  const restore = { doc: recipeDoc('Lasagna'), do: 'restore', was: w.obsidian.text('Lasagna'), text: old };
  s.add(restore); await settle(s);
  assert.equal(w.obsidian.text('Lasagna'), old);
  w.obsidian.edit('Lasagna', t => t + ' more');
  s.add({ ...restore, was: old, text: saved.at(-1).text }); await settle(s);
  assert.match(s.notes.at(-1), /Review the backup/);
  assert.match(w.obsidian.text('Lasagna'), /more$/);
});
