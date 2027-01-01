// The server and the move: who sees what, sync from two devices, sign-up, passwords
import assert from 'node:assert/strict'; import { rig, h } from './rig.mjs'; import { Store, recipeDoc } from '../../../docs/store.js'; import * as V from '../../../docs/vault.js';
const { w, db, url, origin, page, post, go, said, G, stop } = await rig({ move: false }); const before = JSON.stringify([...w.obsidian.drive.values()]);
try {
  assert.match((await post({ action: 'sync', key: '' }, 'https://evil.example')).error, /only to its own site/);
  assert.match((await post({ action: 'check', user: 'Ryan', live: 'letmein-1' })).error, /being moved/);
  const old = await w.post('', { action: 'join', access: 'let-me-join', name: 'Bo', password: 'bo-secret-1' }); await w.post('', { action: 'create', key: old.key, kind: 'goals-bo', text: 'bo weighs' });
  // a wrong key stops nothing, an interrupted move can be repeated, and the script answers nobody afterwards
  const mover = db.prepare("DELETE FROM readers"); await mover.run(); assert.throws(() => G.moveToCloud(), /key/); assert.ok(!w.props.MOVED); assert.ok((await w.post('', { action: 'sync', key: old.key })).files);
  const all = JSON.stringify([...w.obsidian.drive.values()]); const fetchAll = G.UrlFetchApp.fetchAll; G.UrlFetchApp.fetchAll = () => { throw Error('interrupted'); }; await assert.rejects(go, /interrupted/); assert.equal((await db.prepare('SELECT count(*) n FROM notes').first()).n, 0); G.UrlFetchApp.fetchAll = fetchAll;
  console.log(await go()); assert.equal(JSON.stringify([...w.obsidian.drive.values()]), all); assert.match((await w.post('', { action: 'sync', key: old.key })).error, /new home/); assert.throws(() => G.moveToCloud(), /key/);
  const texts = new Map((await db.prepare('SELECT id, text FROM notes').all()).results.map((n) => [n.id, n.text])); let n = 0; for (const f of w.obsidian.drive.values()) if (texts.has(f.id)) { n++; assert.equal(texts.get(f.id), f.text); } assert.equal(n, texts.size); assert.ok([...texts.values()].includes('bo weighs'));
  const r0 = await fetch(url + '/', { redirect: 'manual' }); assert.deepEqual([r0.status, r0.headers.get('Location')], [302, page]); const r1 = await fetch(url + '/api', { method: 'POST', headers: { Origin: origin }, body: '{}' }); assert.equal(r1.headers.get('Access-Control-Allow-Origin'), origin);
  assert.equal((await post({ action: 'login', user: 'Ryan', password: h('x') })).error, 'first');
  for (const [user, live, want] of [['Ryan', 'no', 'password'], ['Stranger', 'letmein-1', 'password'], ['Ryan', 'look-only', 'password'], ['Guest', 'letmein-1', 'password'], ['Bo', 'letmein-1', 'password'], ['Ryan', 'letmein-1'], ['Bo', 'bo-secret-1']]) assert.equal((await post({ action: 'check', user, live })).error, want);
  const ry = await post({ action: 'first', user: 'Ryan', live: 'letmein-1', password: h('ryan-own') }); assert.ok(ry.key);
  const join1 = async (user, pw) => post({ action: 'first', user, live: 'letmein-1', password: h(pw) });
  const mi = await join1('Micaela', 'mic-own'), ab = await join1('Abby', 'abb-own'); assert.ok(mi.key && ab.key);
  assert.equal((await join1('Micaela', 'thief')).error, 'password');
  assert.equal((await post({ action: 'login', user: 'Micaela', password: h('ryan-own') })).error, 'password');
  const gu = await post({ action: 'first', user: 'Guest', live: 'look-only', password: h('look-only') }); assert.ok(gu.key);
  const sees = async (key) => (await post({ action: 'sync', key, private: true, have: {} })).files.map((f) => f.kind).filter((k) => k !== 'recipe').sort().join();
  assert.equal(await sees(ry.key), 'goals,meals,people,plan,shop,weeks'); assert.equal(await sees(mi.key), 'goals-micaela,meals,meals-micaela,people,plan,shop,weeks');
  assert.equal(await sees(ab.key), 'goals-abby,meals-abby,people,plan,shop,weeks'); assert.equal(await sees(gu.key), 'plan,shop,weeks');
  // reading and writing somebody else's by id
  const rg = (await post({ action: 'sync', key: ry.key })).files.find((f) => f.kind === 'goals');
  for (const k of [mi.key, ab.key]) { const r = await post({ action: 'write', key: k, id: rg.id, ver: rg.ver, text: 'x' }); assert.match(r.error, /not one/); assert.ok(!r.text); const s = await post({ action: 'write', key: k, id: rg.id, ver: 'z', text: 'x' }); assert.ok(!s.text); }
  assert.match((await post({ action: 'write', key: gu.key, id: rg.id, ver: rg.ver, text: 'x' })).error, /guest/); assert.match((await post({ action: 'create', key: gu.key, name: 'a', text: 'x' })).error, /guest/);
  assert.equal((await post({ action: 'write', key: h('fake'), id: rg.id, ver: rg.ver, text: 'x' })).error, 'key');
  assert.match((await post({ action: 'create', key: ab.key, kind: 'goals-micaela', text: 'x' })).error, /not one/);
  for (const action of ['read', 'load', 'pull', 'live', 'pdf', 'constructor']) assert.equal((await post({ action, key: ry.key })).error, 'unknown request');
  // the site's own sync code on two devices
  const dev = async (key, own = '') => { const mem = {}, notes = []; const s = new Store({ storage: { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } }, post: (u, b) => post(b), notice: (t) => notes.push(t) }); s.notes = notes; s.own = own; s.change((x) => { x.url = 'u'; x.key = key; }); await s.sync(); return s; };
  const settle = async (...l) => { for (const s of l) while (s.busy) await s.busy.catch(() => {}); };
  const a = await dev(ry.key), b = await dev(mi.key);
  a.add({ doc: recipeDoc('Stew é'), do: 'new', name: 'Stew é', text: V.newRecipe('Stew é', {}) }, { doc: 'plan', do: 'plan', row: 1, day: 'Sat', from: '', to: 'Stew é', link: true });
  b.add({ doc: recipeDoc('Lasagna'), do: 'edit', fields: { servings: '6' } }); await settle(a, b);
  a.add({ doc: recipeDoc('Lasagna'), do: 'prop', key: 'cuisine', value: 'Italian' }); await settle(a); // conflict, merged
  await a.sync(); await b.sync(); assert.equal(a.error, ''); assert.equal(a.waiting + b.waiting, 0);
  for (const s of [a, b]) { const r = V.readRecipe('', s.view().recipes.get('lasagna').text); assert.equal(r.servings, '6'); assert.equal(r.cuisine, 'Italian'); assert.equal(V.readPlan(s.view().plan)[1].name, 'Stew é'); }
  b.add({ doc: recipeDoc('Stew É'), do: 'new', name: 'Stew É', text: V.newRecipe('Stew É', {}) }); await settle(b); assert.ok((await post({ action: 'sync', key: ry.key })).files.some((f) => /^stew é 2$/i.test(f.name)));
  const f1 = await post({ action: 'create', key: ry.key, name: 'Twice', text: 'x', once: 'o1' }), f2 = await post({ action: 'create', key: ry.key, name: 'Twice', text: 'x', once: 'o1' }); assert.deepEqual(f1, f2);
  const c = await dev(ab.key, 'abby'); c.add({ doc: 'plan', do: 'plan', row: 1, day: 'Mon', from: '', to: 'Pie', link: false }); await settle(c); assert.equal(c.waiting, 0); assert.equal(c.error, ''); assert.ok(!(await sees(ry.key)).includes('plan-abby')); assert.ok((await sees(ab.key)).includes('plan-abby'));
  // week change: both or neither
  await a.sync(); const P = a.file('plan'), W = a.file('weeks');
  assert.deepEqual(await post({ action: 'rollover', key: ry.key, own: false, weeks: { ...W, text: 'W2' }, plan: { ...P, ver: 'old', text: 'P2' } }), { stale: true });
  await a.sync(); assert.equal(a.file('weeks').text, W.text);
  assert.deepEqual(await post({ action: 'rollover', key: ry.key, own: false, weeks: { ...W, text: 'W2' }, plan: { ...P, text: 'P2' } }), { done: true });
  await a.sync(); assert.deepEqual([a.file('weeks').text, a.file('plan').text], ['W2', 'P2']);
  // delete and undo
  const gone = await a.trash('Twice'); assert.ok(!a.view().recipes.has('twice')); await a.untrash(gone); assert.ok(a.view().recipes.has('twice'));
  assert.match((await post({ action: 'trash', key: ry.key, id: P.id, ver: P.ver })).error, /Only recipes/);
  // unchanged, photos
  const s1 = await post({ action: 'sync', key: ry.key }); assert.deepEqual(await post({ action: 'sync', key: ry.key, manifest: s1.manifest }), { unchanged: true }); assert.deepEqual(await post({ action: 'sync', key: mi.key, manifest: s1.manifest }), { changed: true });
  const im = await post({ action: 'images', key: gu.key, names: ['P0.jpg', 'p1.jpg'] }); assert.equal(im.images['P0.jpg'].type, 'image/jpeg'); assert.ok(im.images['p1.jpg'].data); assert.ok((await post({ action: 'images', small: true, key: gu.key, names: ['p1.jpg'] })).images['p1.jpg'].data);
  assert.equal((await post({ action: 'photo', key: ry.key, name: 'p0', data: '/9j/AAAA' })).name, 'p0 2.jpg');
  // sign up, new password
  assert.equal((await post({ action: 'join', access: 'bad' })).error, 'access'); assert.deepEqual(await post({ action: 'join', access: 'let-me-join' }), { ok: true });
  assert.equal((await post({ action: 'join', access: 'let-me-join', name: 'Abby', password: h('q') })).error, 'taken');
  const zo = await post({ action: 'join', access: 'let-me-join', name: 'zoë', password: h('q') }); assert.equal(zo.name, 'Zoë'); assert.deepEqual(zo.people.map((p) => p.slug).sort(), ['bo', 'zoe']);
  assert.ok((await post({ action: 'create', key: zo.key, kind: 'goals-zoe', text: 'zoe weighs' })).id);
  assert.equal((await post({ action: 'password', key: mi.key, old: h('no'), password: h('n') })).error, 'password');
  const nk = await post({ action: 'password', key: mi.key, old: h('mic-own'), password: h('mic-2') }); assert.equal((await post({ action: 'sync', key: mi.key })).error, 'key'); assert.ok((await post({ action: 'sync', key: nk.key })).files);
  for (let i = 0; i < 21; i++) await post({ action: 'login', user: 'Abby', password: h('bad' + i) }); assert.equal((await post({ action: 'login', user: 'Abby', password: h('abb-own') })).error, 'wait'); assert.ok((await post({ action: 'login', user: 'Ryan', password: h('ryan-own') })).key);
  const dump = JSON.stringify([(await db.prepare('SELECT * FROM accounts').all()).results, (await db.prepare('SELECT * FROM devices').all()).results]); assert.ok(!dump.includes(ry.key) && !dump.includes('letmein'));
  console.log('all API checks passed');
} catch (e) { console.log(e.stack); } finally { await stop(); process.exit(); }
