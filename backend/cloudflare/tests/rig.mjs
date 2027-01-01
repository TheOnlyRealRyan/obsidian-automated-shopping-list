// The real Worker on this computer (npm i --no-save miniflare playwright-core ws http_ece), the site on an address of its own,
// and the pretend Google Drive of tests/sync.test.mjs. Run one: node backend/cloudflare/tests/api.mjs
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import vm from 'node:vm'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { Miniflare, Response as R } from 'miniflare';
import * as V from '../../../docs/vault.js'; import { out } from '../build.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../../..'), file = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const sync = file('tests/sync.test.mjs'), copy = path.join(here, 'world.tmp.mjs');
fs.writeFileSync(copy, (sync.slice(0, sync.indexOf('\n}\n', sync.indexOf('export function world')) + 3)).replaceAll("'../docs/", "'../../../docs/").replaceAll("'../backend/", "'../../"));
const { world } = await import('./world.tmp.mjs');
export const h = (p) => crypto.createHash('sha256').update(p).digest('hex');
export const KEY = h('the key of the calendar');
const types = { js: 'text/javascript', css: 'text/css', html: 'text/html', svg: 'image/svg+xml', webmanifest: 'application/manifest+json' };
export async function rig({ big = false, move = true } = {}) {
  const w = world(), add = w.obsidian.add, pushes = [], it = { url: '' };
  add('Meals.md','L','ryan ate toast'); add('Macro Goals.md','L','ryan weighs 80'); add('Macro Goals Micaela.md','L','micaela weighs 60'); add('Macro Goals Abby.md','L','abby weighs 55');
  add('Meals Micaela.md','L','micaela ate soup'); add('Meals Abby.md','L','abby ate rice'); add('Dinner Weeks.md','L','# Dinner Weeks\n'); add('Dinner People.md','L','# Dinner people\n\n## Preferences\nAbby: allergies milk; asked 2026-12-30\nRyan: asked 2026-12-30\nMicaela: asked 2026-12-30\n');
  for (let i = 0; i < (big ? 170 : 4); i++) add(`Dish ${i}.md`, 'R', V.newRecipe('Dish ' + i, { ingredients: '1 egg', directions: 'Bake. '.repeat(big ? 600 : 1), servings: '4' }).replace('insert image', `![[p${i}.jpg]]`));
  for (let i = 0; i < 3; i++) add(`p${i}.jpg`, 'I', 'jpegbytes' + i);
  const site = http.createServer((q, a) => {
    const f = new URL(q.url, 'http://x').pathname.slice(1) || 'index.html', p = path.join(root, 'docs', f);
    if (!p.startsWith(path.join(root, 'docs')) || !fs.existsSync(p)) return a.writeHead(404).end();
    let b = fs.readFileSync(p); if (f === 'config.js' || f === 'index.html') b = b.toString().replaceAll('https://dinners.dinners-table.workers.dev', it.url).replaceAll('wss://dinners.dinners-table.workers.dev', it.url.replace('http', 'ws'));
    a.writeHead(200, { 'Content-Type': types[f.split('.').pop()] ?? 'application/octet-stream' }).end(b);
  }); await new Promise((ok) => site.listen(0, '127.0.0.1', ok));
  const origin = 'http://127.0.0.1:' + site.address().port, page = origin + '/';
  const mf = new Miniflare({ modules: true, script: out, compatibilityDate: '2026-01-01', d1Databases: ['DB'], bindings: { PAGE: page, SITE: 'https://dinners.example' }, durableObjects: { HUB: { className: 'Hub', useSQLite: true } }, host: '127.0.0.1',
    outboundService: async (req) => {
      if (new URL(req.url).hostname !== 'fcm.googleapis.com') return new R('blocked', { status: 403 });
      pushes.push({ url: req.url, headers: Object.fromEntries(req.headers), body: Buffer.from(await req.arrayBuffer()) }); return new R('', { status: req.url.includes('gone') ? 410 : 201 });
    } });
  const db = await mf.getD1Database('DB');
  for (const s of file('backend/cloudflare/schema.sql').replace(/--.*$/gm, '').split(';').map((x) => x.trim()).filter(Boolean)) await db.prepare(s).run();
  const url = it.url = (await mf.ready).origin;
  const post = async (b, from = origin) => (await fetch(url + '/api', { method: 'POST', headers: { Origin: from }, body: JSON.stringify(b) })).json();
  // The Google script asks the Worker with curl, as Apps Script waits for each answer
  const ask = (u, o = {}) => { let t; try { t = execFileSync('curl', ['-s', '--noproxy', '127.0.0.1', '-m', '20', '-w', '\n%{http_code}', '-X', (o.method ?? 'get').toUpperCase(), '-H', 'Authorization: ' + o.headers.Authorization, ...(o.payload ? ['--data-binary', '@-'] : []), u], { encoding: 'utf8', input: o.payload, maxBuffer: 1e9 }); } catch { throw Error('Address unavailable'); } const i = t.lastIndexOf('\n'); return { getResponseCode: () => Number(t.slice(i + 1)), getContentText: () => t.slice(0, i) }; };
  const { fetch: drive, fetchAll } = w.ctx.UrlFetchApp, G = w.ctx, said = []; w.props.CLOUD_KEY = KEY;
  const P = G.PropertiesService.getScriptProperties(); G.PropertiesService = { getScriptProperties: () => ({ ...P, deleteProperty: (k) => { delete w.props[k]; } }) };
  G.console = { log: (m) => said.push(m), warn: (m) => said.push(m) }; G.UrlFetchApp = { fetch: (u, o) => (u.startsWith(url) ? ask(u, o) : drive(u, o)), fetchAll };
  vm.runInContext(`var CLOUD = { SITE: '${url}' };\n` + file('backend/Move.gs'), G);
  const mover = () => db.prepare("INSERT OR REPLACE INTO readers VALUES ('mover', ?1)").bind(h(KEY)).run();
  const go = async () => { await mover(); G.moveToCloud(); return said.at(-1); };
  const load = async (rows, kinds = []) => { // other notes than those of the pretend Drive
    await mover(); const send = async (b) => { const r = await (await fetch(url + '/move', { method: 'POST', headers: { Authorization: 'Bearer ' + KEY }, body: JSON.stringify(b) })).json(); if (r.error) throw Error(r.error); };
    await send({ start: true }); await send({ rows }); await send({ notes: rows.length, pictures: 0, kinds, old: Object.fromEntries((await db.prepare('SELECT * FROM old').all()).results.map((x) => [x.name, x.value])) }); };
  if (move) await go();
  return { w, mf, db, url, page, origin, post, pushes, G, go, load, ask, said, stop: async () => { site.closeAllConnections(); site.close(); await mf.dispose(); fs.rmSync(copy, { force: true }); } };
}
