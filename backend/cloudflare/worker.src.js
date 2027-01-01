// The server of the Dinners site, a Cloudflare Worker with a D1 database. It answers the requests of docs/store.js and docs/cloud.js.
// env: DB (D1, see schema.sql), HUB (Durable Object, see extra.src.js), PAGE (the address of the site), SITE (its own address),
// PLACE ('eu', where the Durable Object lives). Written as one function, so that it can be uploaded from its own source text
function M(X, DurableObject) {
const FIRST = ['ryan', 'micaela', 'abby', 'leandre'], OWNED = ['plan', 'weeks', 'shop', 'kitchen', 'history', 'meals', 'goals'];
const LISTS = ['plan', 'shop', 'ideas', 'history', 'kitchen', 'people', 'weeks', 'meals', 'goals', 'foods', 'macros', 'mealplan', 'prices'];
const TITLES = { shop: 'Shopping List', plan: 'Dinner Plan', ideas: 'Dinner ideas', history: 'Cooking History', kitchen: 'In the kitchen', people: 'Dinner People', weeks: 'Dinner Weeks', meals: 'Meals', goals: 'Macro Goals', foods: 'My Foods', mealplan: 'Meal Plan', prices: 'Grocery Prices' };
const GUEST_SEES = ['plan', 'shop', 'ideas', 'history', 'kitchen', 'weeks', 'macros', 'mealplan', 'prices'], GUEST_MAY = ['sync', 'image', 'images', 'about', 'leave'];
const GUEST_NO = { error: 'A guest can look, but not change anything.' }, NOT_YOURS = { error: 'This note is not one the site may change.' }, EMPTY = { error: 'The note is empty or too large.' };

const json = (o, status = 200) => new Response(typeof o === 'string' ? o : JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const slug = (n) => String(n || '').normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, '');
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const sha = async (t) => hex(await crypto.subtle.digest('SHA-256', typeof t === 'string' ? new TextEncoder().encode(t) : t));
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const good = (t) => typeof t === 'string' && !!t.trim() && t.length <= 500000;
const clean = (n) => String(n || '').replace(/[\\/:*?"<>|#^[\]]/g, '').replace(/\s+/g, ' ').trim();
const isBook = (k) => /^recipe(-[a-z0-9]+)?$/.test(k), low = (n) => String(n).toLowerCase();
const HARD = /^[0-9a-f]{64}$/; // a password as the browser stretched it

const { Hub, hub, scheduled, requests, codeFits, calendar } = X(DurableObject, { sha, random, HARD });
// The passwords from before the move, as the Google script kept them: "salt:hash", the hash in base64
const old = async (saved, password) => { const [salt, hash] = String(saved || '').split(':'); return !!salt && !!hash && btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + String(password || '').slice(0, 200)))))) === hash; };

function access(kind) { // who may read and change a note
  if (isBook(kind)) return ['', 1];
  const [, base, who] = kind.match(/^([a-z]+)-([a-z0-9]+)$/) ?? [];
  if (who) return [',' + who + ',', 0];
  return [kind === 'goals' ? ',ryan,' : kind === 'meals' ? ',ryan,micaela,' : '', GUEST_SEES.includes(kind) ? 1 : 0];
}
const mayRead = (readers, who) => readers === '' || readers.includes(',' + who + ',');
const SEEN = "EXISTS (SELECT 1 FROM devices d WHERE d.hash = ?1 AND CASE WHEN d.who = 'guest' THEN n.guest = 1 ELSE n.readers = '' OR instr(n.readers, ',' || d.who || ',') > 0 END)";
const OWN = "EXISTS (SELECT 1 FROM devices d WHERE d.hash = ?1 AND d.who <> 'guest' AND (notes.readers = '' OR instr(notes.readers, ',' || d.who || ',') > 0))";

async function handle(q, env) {
  const db = env.DB, one = (s, ...v) => db.prepare(s).bind(...v), WHO = 'SELECT who FROM devices WHERE hash = ?1', BUMP = db.prepare('UPDATE meta SET rev = rev + 1');
  const people = async () => (await db.prepare('SELECT name, slug FROM accounts WHERE first = 0 ORDER BY made, slug').all()).results;

  // ---------- signing in ----------
  // A try is counted before the password is looked at, so many at once do not get around the limit
  const tried = async (what, most) => {
    const now = Date.now(), r = await one('INSERT INTO tries VALUES (?1, 1, ?2) ON CONFLICT (what) DO UPDATE SET n = CASE WHEN since < ?3 THEN 1 ELSE n + 1 END, since = CASE WHEN since < ?3 THEN ?2 ELSE since END RETURNING n', what, now, now - 6e5).first();
    return r.n > most;
  };
  const right = (what) => one('UPDATE tries SET n = max(n - 1, 0) WHERE what = ?1', what).run();
  const before = async (name) => (await one('SELECT value FROM old WHERE name = ?1', name).first())?.value;
  const oldLogin = async (a, password) => { // who has not chosen a password here yet
    if (await tried('live', 15)) return { error: 'wait' };
    if (!a || !await old(await before(a.slug === 'guest' ? 'guest' : a.first ? 'shared' : 'person ' + a.slug), password)) return { error: 'password' };
    await right('live'); return a.first ? {} : { name: a.name, own: true };
  };
  const device = async (who) => { const key = random(); await one('INSERT INTO devices VALUES (?1, ?2, ?3)', await sha(key), who, Date.now()).run(); return key; };
  const account = (s) => one('SELECT * FROM accounts WHERE slug = ?1', s).first();
  const matches = async (a, password) => !!a?.pass && HARD.test(password) && await sha(a.salt + password) === a.pass;

  if (q.action === 'login') {
    const s = slug(q.user), a = await account(s);
    if (!a?.pass) return { error: 'first' };
    if (await tried('login ' + s, 20)) return { error: 'wait' };
    if (!await matches(a, q.password)) return { error: 'password' };
    await right('login ' + s);
    return { key: await device(s), ...(a.first ? {} : { name: a.name, own: true }), people: await people() };
  }
  if (q.action === 'check' || q.action === 'first') { // nobody has a password here yet: the one from before the move says who they are, once
    const s = slug(q.user), a = await account(s);
    if (!s || a?.pass) return { error: 'password' };
    if (!(await db.prepare('SELECT copied FROM meta').first()).copied) return { error: 'The site is being moved. Try again in a few minutes.' };
    if (a?.reset && await tried('login ' + s, 20)) return { error: 'wait' };
    const r = a?.reset ? { error: await codeFits(a, q.live) } : await oldLogin(a, q.live);
    if (a?.reset && !r.error) { await right('login ' + s); if (!a.first) Object.assign(r, { name: a.name, own: true }); }
    if (r.error) return { error: r.error };
    if (q.action === 'check') return { ok: true };
    if (!HARD.test(q.password)) return { error: 'The new password needs at least 8 characters.' };
    const salt = random(), pass = await sha(salt + q.password), now = Date.now();
    const [set] = await db.batch([one('UPDATE accounts SET salt = ?2, pass = ?3, made = ?4, reset = NULL, until = NULL WHERE slug = ?1 AND pass IS NULL', s, salt, pass, now), BUMP]);
    if (!set.meta.changes) return { error: 'password' };
    return { key: await device(s), ...(r.own ? { name: r.name, own: true } : {}), people: await people() };
  }
  if (q.action === 'join') {
    if (await tried('join', 20)) return { error: 'wait' };
    if (!await old(await before('access'), q.access)) return { error: 'access' };
    await right('join');
    if (q.name === undefined) return { ok: true };
    const name = String(q.name).normalize('NFC').replace(/\s+/g, ' ').trim(), s = slug(name), shown = name.charAt(0).toUpperCase() + name.slice(1);
    if (!/^[A-Za-z\u00c0-\u024f]+(?:[ -][A-Za-z\u00c0-\u024f]+)*$/.test(name) || !s || name.length > 20) return { error: 'A name has up to 20 letters. Spaces and hyphens are fine between them.' };
    if (!HARD.test(q.password)) return { error: 'The new password needs at least 8 characters.' };
    if ((await people()).length >= 20) return { error: 'There is no room for more people.' };
    const salt = random(), [made] = await db.batch([one('INSERT OR IGNORE INTO accounts (slug, name, first, salt, pass, made) VALUES (?1, ?2, 0, ?3, ?4, ?5)', s, shown, salt, await sha(salt + q.password), Date.now()), BUMP]);
    if (!made.meta.changes) return { error: 'taken' };
    return { key: await device(s), name: shown, own: true, people: await people() };
  }

  // ---------- everything else needs a key ----------
  if (!HARD.test(q.key)) return { error: 'key' };
  const hash = await sha(q.key);

  if (q.action === 'sync') {
    const head = await db.batch([one(WHO, hash), db.prepare('SELECT rev, kinds FROM meta'), db.prepare('SELECT name, slug FROM accounts WHERE first = 0 ORDER BY made, slug'),
      ...(q.manifest ? [] : [one(`SELECT n.id, n.name, n.kind, n.ver, CASE WHEN h.value = n.ver THEN NULL ELSE n.text END AS text FROM notes n LEFT JOIN json_each(?2) h ON h.key = n.id WHERE n.gone = 0 AND ${SEEN}`, hash, JSON.stringify(q.have ?? {}))])]);
    const who = head[0].results[0]?.who, rev = head[1].results[0].rev, joined = head[2].results;
    if (!who) return { error: 'key' };
    const manifest = who + ':' + rev;
    if (q.manifest) return q.manifest === manifest ? { unchanged: true } : { changed: true };
    const files = head[3].results; for (const f of files) if (f.text === null) delete f.text;
    const slugs = ['abby', 'leandre', ...joined.map((p) => p.slug)];
    return { files, manifest, people: joined, kinds: [...new Set([...LISTS, 'meals-micaela', 'goals-micaela', ...slugs.flatMap((s) => OWNED.map((k) => k + '-' + s)), 'recipe', ...slugs.map((s) => 'recipe-' + s), ...JSON.parse(head[1].results[0].kinds || '[]')])] };
  }
  if (q.action === 'write') {
    if (!good(q.text)) return EMPTY;
    const ver = random().slice(0, 32), [me, , , now] = await db.batch([one(WHO, hash), one(`UPDATE notes SET text = ?2, ver = ?3 WHERE id = ?4 AND ver = ?5 AND gone = 0 AND ${OWN}`, hash, q.text, ver, String(q.id), String(q.ver)), BUMP,
      one('SELECT ver, gone, readers, CASE WHEN ver = ?2 THEN NULL ELSE text END AS text FROM notes WHERE id = ?1', String(q.id), ver)]);
    const who = me.results[0]?.who, f = now.results[0];
    if (!who) return { error: 'key' };
    if (who === 'guest') return GUEST_NO;
    if (!f || f.gone) return { gone: true };
    if (!mayRead(f.readers, who)) return NOT_YOURS;
    return f.ver === ver ? { ver } : { conflict: true, ver: f.ver, text: f.text };
  }
  if (q.action === 'image' || q.action === 'images') {
    const small = q.action === 'images' && !!q.small, names = q.action === 'image' ? [String(q.name || '')] : [...new Set((Array.isArray(q.names) ? q.names : []).map(String))].slice(0, small ? 100 : 10);
    const [me, got] = await db.batch([one(WHO, hash), one(`SELECT key, ${small ? 'small' : 'sharp'} AS pic FROM photos WHERE key IN (SELECT value FROM json_each(?1))`, JSON.stringify(names.map(low)))]);
    if (!me.results[0]) return { error: 'key' };
    const by = new Map(got.results.map((r) => [r.key, r.pic])), pic = (n) => by.get(low(n)) || '{"missing":true}'; // kept as text, so nothing has to be read and written again
    return q.action === 'image' ? pic(names[0]) : '{"images":{' + names.map((n) => JSON.stringify(n) + ':' + pic(n)).join(',') + '}}';
  }

  const who = (await one(WHO, hash).first())?.who;
  if (!who) return { error: 'key' };
  if (who === 'guest' && !GUEST_MAY.includes(q.action)) return GUEST_NO;
  const run = {
    about: () => ({ who }),
    async guest() { return { key: await device('guest') }; },
    async password() {
      const a = await account(who);
      if (await tried('login ' + who, 20)) return { error: 'wait' };
      if (!await matches(a, q.old)) return { error: 'password' };
      if (!HARD.test(q.password)) return { error: 'The new password needs at least 8 characters.' };
      await right('login ' + who);
      const salt = random();
      await db.batch([one('UPDATE accounts SET salt = ?2, pass = ?3 WHERE slug = ?1', who, salt, await sha(salt + q.password)), one('DELETE FROM devices WHERE who = ?1', who)]);
      return { key: await device(who) };
    },
    async create() {
      const kind = String(q.kind || 'recipe'), [readers, guest] = access(kind), [base, owner] = kind.split('-');
      if (!mayRead(readers, who)) return NOT_YOURS;
      if (!good(q.text)) return EMPTY;
      const add = (name, key, once) => db.batch([one('INSERT OR IGNORE INTO notes VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 0, ?9)', crypto.randomUUID(), kind, name, key, random().slice(0, 32), q.text, readers, guest, once), BUMP]);
      if (!isBook(kind)) {
        const known = JSON.parse((await db.prepare('SELECT kinds FROM meta').first()).kinds || '[]').includes(kind); // a note that the site got later
        if (!known && (!TITLES[base] || (owner && !OWNED.includes(base))) || kind === 'plan' || kind === 'shop' || kind === 'macros') return { error: 'unknown request' };
        await add((TITLES[base] ?? base.charAt(0).toUpperCase() + base.slice(1)) + (owner ? ' ' + owner.charAt(0).toUpperCase() + owner.slice(1) : ''), '', null);
        return one("SELECT id, ver, name, text FROM notes WHERE kind = ?1 AND key = '' AND gone = 0", kind).first();
      }
      if (owner && !await account(owner)) return { error: 'unknown request' };
      const wanted = clean(q.name), once = q.once ? String(q.once).slice(0, 100) : random();
      if (!wanted || wanted.length > 120) return { error: 'The recipe needs a name.' };
      const made = () => one('SELECT id, ver, name FROM notes WHERE once = ?1', once).first();
      for (let r = await made(), n = 1; ; n++) {
        if (r) return r;
        const taken = new Set((await one('SELECT key FROM notes WHERE kind = ?1 AND gone = 0', kind).all()).results.map((x) => x.key));
        let name = wanted; for (let i = 2; taken.has(low(name)); i++) name = wanted + ' ' + i;
        await add(name, low(name), once); r = await made();
        if (n > 4 && !r) return { error: 'The recipe could not be saved. Try again.' };
      }
    },
    async rollover() {
      const own = q.own === true ? 'abby' : q.own, end = own ? '-' + own : '', w = q.weeks ?? {}, p = q.plan ?? {};
      if (own && own !== who) return NOT_YOURS;
      if (!good(w.text) || !good(p.text)) return EMPTY;
      const [r] = await db.batch([one(`UPDATE notes SET text = CASE id WHEN ?1 THEN ?3 ELSE ?7 END, ver = CASE id WHEN ?1 THEN ?4 ELSE ?8 END WHERE id IN (?1, ?5) AND (SELECT count(*) FROM notes WHERE gone = 0 AND ((id = ?1 AND ver = ?2 AND kind = ?9) OR (id = ?5 AND ver = ?6 AND kind = ?10))) = 2`,
        String(w.id), String(w.ver), w.text, random().slice(0, 32), String(p.id), String(p.ver), p.text, random().slice(0, 32), 'weeks' + end, 'plan' + end), BUMP]); // both or neither
      return r.meta.changes ? { done: true } : { stale: true };
    },
    async trash() {
      const f = await one('SELECT id, kind, key, ver, gone FROM notes WHERE id = ?1', String(q.id)).first(), back = q.back === true;
      if (!f) return { gone: true };
      if (!isBook(f.kind)) return { error: 'Only recipes can be deleted.' };
      if (!!f.gone === !back) return { done: true };
      const [r] = await db.batch([back ? one('UPDATE OR IGNORE notes SET gone = 0 WHERE id = ?1', f.id) : one('UPDATE notes SET gone = 1 WHERE id = ?1 AND ver = ?2', f.id, String(q.ver)), BUMP]);
      return r.meta.changes ? { done: true } : back ? { error: 'There is a new recipe with this name.' } : { conflict: true };
    },
    async photo() {
      const wanted = clean(q.name).slice(0, 120), data = String(q.data || '');
      if (!wanted) return { error: 'The photo needs the name of a recipe.' };
      if (!data.startsWith('/9j/') || !/^[A-Za-z0-9+/]+=*$/.test(data) || data.length > 1.8e6) return { error: 'The photo is not a JPEG or is too large.' };
      const pic = '{"type":"image/jpeg","data":"' + data + '"}';
      for (let n = 1; n < 100; n++) {
        const name = wanted + (n > 1 ? ' ' + n : '') + '.jpg';
        if ((await one('INSERT OR IGNORE INTO photos (key, name, small, sharp) VALUES (?1, ?2, CASE WHEN length(?3) < 900000 THEN ?3 END, ?3)', low(name), name, pic).run()).meta.changes) return { name };
      }
      return { error: 'Choose another name for this photo.' };
    },
    page: () => page(q),
    ...requests({ q, env, one, who, hash, device, tried, right, account, matches, BUMP }),
  }, ryans = ['people', 'reset', 'remove', 'recover'];
  if (!Object.hasOwn(run, q.action)) return { error: 'unknown request' };
  if (ryans.includes(q.action) && who !== 'ryan') return { error: 'Only Ryan can do this.' };
  return run[q.action]();
}

async function page(q) { // the web page of a recipe, as page_ in Code.gs
  const get = (u, o) => fetch(u, { ...o, signal: AbortSignal.timeout(20000) });
  if (q.photo) {
    const image = String(q.photo), host = /^https:\/\/([a-z0-9.-]+\.[a-z]{2,})\//i, site = host.exec(String(q.url)), target = host.exec(image);
    if (!site || !target || site[1] !== target[1] || image.length > 2000 || /[\\\s]/.test(image)) return { missing: true };
    const r = await get(image, { redirect: 'manual' }).catch(() => null), mime = r?.headers.get('content-type')?.split(';')[0];
    if (r?.status !== 200 || !['image/jpeg', 'image/png', 'image/webp'].includes(mime)) return { missing: true };
    const b = new Uint8Array(await r.arrayBuffer());
    if (b.length > 4e6) return { missing: true };
    let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768));
    return { image: 'data:' + mime + ';base64,' + btoa(s) };
  }
  const url = String(q.url || '');
  if (!/^https?:\/\/[^\s/]+\.[^\s/]+/i.test(url) || url.length > 2000) return { error: 'This is not the address of a web page.' };
  const headers = { Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'en', 'User-Agent': 'Dinners/1.0 (personal recipe importer)' };
  let r; try { r = await get(url, { headers }); } catch (e) { return { refused: String(e.message || e).slice(0, 200) }; }
  if (r.status !== 200) return { refused: 'The site answered ' + r.status };
  const html = (await r.text()).slice(0, 4e6), blocks = [], bare = () => html.replace(/<(script|style|svg|noscript)\b[\s\S]*?<\/\1>/gi, '').slice(0, 800000);
  if (q.nutrition && /^https:\/\/www\.woolworths\.co\.za\/prod\/_\/A-(?:\d{8}|\d{13})$/.test(url)) {
    const nutrition = [];
    for (const m of html.matchAll(/\{[^{}]{0,900}"type":"NUTRITIONAL"\}/g)) { if (nutrition.length >= 100) break; try { const { sequence, text, element1, element3 } = JSON.parse(m[0]); nutrition.push({ sequence, text, element1, element3 }); } catch { /* not a row */ } }
    return { nutrition, page: bare() };
  }
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) if (/Recipe/.test(m[1]) && m[1].length < 500000) blocks.push(m[1]);
  return blocks.length ? { blocks } : { blocks, page: bare() };
}

// ---------- the move from Google Drive ----------
async function move(request, env) { // backend/Move.gs brings everything, with a key that works until the move is done
  const db = env.DB, one = (s, ...v) => db.prepare(s).bind(...v), key = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
  if (!HARD.test(key) || !await one("SELECT 1 FROM readers WHERE name = 'mover' AND hash = ?1", await sha(key)).first()) return { error: 'key' };
  const q = await request.json();
  if (q.start) { await db.batch([db.prepare('DELETE FROM incoming'), db.prepare('DELETE FROM photos')]); return { done: true }; }
  if (q.rows) {
    const rows = q.rows.map((r) => { const kind = String(r.kind), [readers, guest] = access(kind); return { id: r.id, kind, name: r.name, key: isBook(kind) ? low(r.name) : '', ver: r.ver, text: r.text, readers, guest }; });
    await one("INSERT OR REPLACE INTO incoming SELECT value ->> 'id', value ->> 'kind', value ->> 'name', value ->> 'key', value ->> 'ver', value ->> 'text', value ->> 'readers', value ->> 'guest' FROM json_each(?1)", JSON.stringify(rows)).run();
    return { done: true };
  }
  if (q.photos) {
    const text = (p) => (p?.data && p.data.length < 1.8e6 ? JSON.stringify({ type: p.type, data: p.data }) : null);
    await db.batch(q.photos.map((p) => one('INSERT OR REPLACE INTO photos (key, name, small, sharp) VALUES (?1, ?2, ?3, ?4)', low(p.name), p.name, text(p.small), text(p.sharp))));
    return { done: true };
  }
  const n = await db.prepare('SELECT (SELECT count(*) FROM incoming) AS notes, (SELECT count(*) FROM photos WHERE small IS NOT NULL AND sharp IS NOT NULL) AS photos').first();
  if (!n.notes || n.notes !== q.notes || n.photos !== q.pictures) return { error: 'It did not arrive whole, so nothing was replaced: ' + JSON.stringify(n) };
  await db.batch([db.prepare('DELETE FROM notes'), db.prepare('INSERT INTO notes (id, kind, name, key, ver, text, readers, guest) SELECT * FROM incoming'), db.prepare('DELETE FROM incoming'),
    one("INSERT OR IGNORE INTO accounts (slug, name, first, made) SELECT value ->> 'slug', value ->> 'name', 0, ?2 FROM json_each(?1)", JSON.stringify(q.people ?? []), Date.now()),
    one('INSERT OR REPLACE INTO old (name, value) SELECT key, value FROM json_each(?1)', JSON.stringify(q.old)),
    one('UPDATE meta SET rev = rev + 1, copied = ?1, kinds = ?2', Date.now(), JSON.stringify((q.kinds ?? []).map(String))),
    db.prepare("DELETE FROM readers WHERE name = 'mover'")]);
  return { done: true, ...n };
}

const TELL = ['write', 'create', 'rollover', 'trash', 'join', 'remove', 'removeme', 'recover']; // what others should see at once
return { Hub, worker: {
  async scheduled(event, env) { await scheduled(env); },
  async fetch(request, env, ctx) {
    const url = new URL(request.url), page = new URL(env.PAGE).origin, from = request.headers.get('Origin');
    const open = (r) => { const h = new Headers(r.headers); h.set('Access-Control-Allow-Origin', page); h.set('Vary', 'Origin'); return new Response(r.body, { status: r.status, headers: h }); };
    try {
      if (url.pathname === '/live') return request.headers.get('Upgrade') === 'websocket' && from === page ? await hub(env).fetch(request) : new Response('', { status: 403 });
      if (url.pathname === '/calendar') return json(await calendar(request, env));
      if (url.pathname === '/move' && request.method === 'POST') return json(await move(request, env));
      if (url.pathname !== '/api') return Response.redirect(env.PAGE, 302);
      if (request.method !== 'POST' || from !== page) return json({ error: 'This address answers only to its own site.' }, 403);
      const q = await request.json(), r = q && typeof q === 'object' ? await handle(q, env) : { error: 'unknown request' };
      if (TELL.includes(q?.action) && !r.error && !r.conflict && !r.stale && !r.gone) ctx.waitUntil((async () => hub(env).changed(q.key ? await sha(q.key) : ''))().catch((e) => console.log(e.message)));
      return open(r instanceof Response ? r : json(r));
    } catch (e) { console.log(e.message); return open(json({ error: String(e.message || e) })); }
  },
} };
}
