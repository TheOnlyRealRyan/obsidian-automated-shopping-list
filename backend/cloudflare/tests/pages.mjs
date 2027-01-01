// The pages in a real browser: an old browser with changes that wait, the first sign-in, photos, live ticks, reset, alerts, signing out, the download
import assert from 'node:assert/strict'; import fs from 'node:fs'; import { execFileSync as run } from 'node:child_process'; import { chromium } from 'playwright-core'; import { rig } from './rig.mjs';
const { w, url, page, post, stop } = await rig(); const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' }), shots = process.env.SHOTS; let p;
const shot = (n) => shots && p.screenshot({ path: shots + '/' + n + '.png' });
try {
  const errs = [], went = new Set();
  const open = async (who, size, seed) => {
    const c = await b.newContext({ viewport: size, permissions: ['notifications'], acceptDownloads: true }); if (seed) await c.addInitScript(seed.f, seed.v); p = await c.newPage(); p.setDefaultTimeout(9000);
    p.on('pageerror', (e) => errs.push(who + ' PAGE ' + e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(who + ' ' + m.text().slice(0, 200))); p.on('request', (r) => went.add(new URL(r.url()).origin)); await p.goto(page); await p.waitForSelector('.door form'); return p; };
  const pick = async (who) => { await p.locator('.names button').first().click(); await p.getByText(who, { exact: true }).last().click(); };
  const word = async (pw) => { await p.fill('.door [name=password]', pw); await p.click('.door .btn.main'); };
  const own = async (pw) => { await p.fill('dialog[open] [name=a]', pw); await p.fill('dialog[open] [name=b]', pw); await p.click('dialog[open] .btn.main'); };
  const inside = async () => { await p.waitForFunction(() => !document.body.classList.contains('out') && document.querySelector('[data-act=me]')); await p.waitForTimeout(1800); await p.evaluate(() => { const s = document.querySelector('#sheet'); if (s.open) s.close(); }); };
  // as Ryan's browser was before the move: the script's address, its key, the notes, and an item that could not be saved yet
  const drive = w.obsidian.drive, shop = [...drive.values()].find((f) => f.name === 'Master Shopping List.md');
  const files = Object.fromEntries([...drive.values()].filter((f) => /\.md$/.test(f.name) && f.parents[0] === 'R' && !f.name.includes('conflict')).map((f) => [f.id, { id: f.id, name: f.name.slice(0, -3), kind: 'recipe', ver: 'old', text: f.text }]));
  files[shop.id] = { id: shop.id, name: 'Master Shopping List', kind: 'shop', ver: 'old', text: shop.text };
  const r = await open('Ryan', { width: 1100, height: 760 }, { f: (v) => { if (!localStorage.recipes) { localStorage.recipes = v.recipes; localStorage['site:person'] = '"Ryan"'; } }, v: { recipes: JSON.stringify({ url: 'https://script.google.com/macros/s/x/exec', key: 'oldkey', files, ops: [{ id: 'w1', doc: 'shop', do: 'extra', item: 'Waiting candles', on: true }] }) } });
  await shot('1-door'); console.log('door:', (await p.innerText('.door')).replace(/\n+/g, ' | ')); await word('wrong'); await p.waitForFunction(() => document.querySelector('.door .problem')?.textContent); console.log(await p.textContent('.door .problem'));
  await word('letmein-1'); await p.waitForSelector('dialog[open] [name=a]'); await shot('2-choose'); await own('letmein-1'); assert.match(await p.textContent('dialog[open] .problem'), /another one/); await own('ryan-own-1'); await inside(); await shot('3-in');
  const left = await p.evaluate(() => { const s = JSON.parse(localStorage.recipes); return [s.url, s.ops.length, Object.keys(s.files).length]; }); console.log('after:', JSON.stringify(left)); assert.equal(left[0], url + '/api'); assert.equal(left[1], 0);
  const m = await open('Micaela', { width: 390, height: 800 }); await pick('Micaela'); await word('letmein-1'); await p.waitForSelector('dialog[open] [name=a]'); await own('mica-own-1'); await inside();
  const menu = async (x) => { await x.waitForTimeout(400); if (!await x.locator('#me').isVisible()) await x.click('[data-act=me]'); };
  const close = (x) => x.evaluate(() => { const s = document.querySelector('#sheet'); if (s.open) s.close(); });
  for (const x of [r, m]) { await x.goto(page + '#/shopping'); await x.waitForTimeout(600); await close(x); }
  console.log('waiting item there:', await m.locator('[data-part=shop] li', { hasText: 'Waiting candles' }).count());
  await r.click('[data-act=shop-own]'); await r.fill('#sheet [name=extra]', 'Live lemons'); const t = Date.now(); await r.press('#sheet [name=extra]', 'Enter'); await m.locator('[data-part=shop] li', { hasText: 'lemons' }).waitFor(); console.log('item on the other phone after', Date.now() - t, 'ms'); await r.click('#sheet [data-act=close]');
  p = r; await r.goto(page + '#/recipe/Dish%201'); await r.waitForFunction(() => [...document.querySelectorAll('#main img')].some((i) => /^(data|blob):/.test(i.src))); await shot('4-recipe');
  // the status window, and everything
  await r.evaluate(() => document.querySelector('[data-act=status],[data-act=settings],[data-part=status]')?.click()); await r.waitForTimeout(500); await shot('5-status'); console.log('status:', (await r.innerText('#sheet')).replace(/\n+/g, ' | ').slice(0, 900)); await close(r);
  await menu(r); await r.click('[data-extra=everything]'); const [d] = await Promise.all([r.waitForEvent('download'), r.click('[data-go]')]); const zip = await d.path(); console.log(d.suggestedFilename(), run('unzip', ['-l', zip], { encoding: 'utf8' }).split('\n').slice(-2)[0].trim()); await r.evaluate(() => document.querySelector('dialog[open] [data-no]')?.click());
  // a code, alerts, signing out
  await menu(r); await r.click('[data-extra=people]'); await r.waitForSelector('[data-do^="reset micaela"]'); await r.click('[data-do="reset micaela"]'); await r.waitForTimeout(400); await r.click('[data-do="reset micaela"]'); await r.waitForSelector('text=Give this code');
  const code = (await r.innerText('dialog[open]')).match(/[A-Z2-9]{4}-[A-Z2-9]{4}/)[0]; p = m; await m.reload(); await m.waitForSelector('.door [name=password]'); await word('forgotten'); await m.waitForFunction(() => /code/.test(document.querySelector('.door .problem')?.textContent)); await word(code); await m.waitForSelector('dialog[open] [name=a]'); await own('mica-own-2'); await inside();
  await menu(m); await m.click('[data-extra=alerts]'); await m.waitForSelector('dialog[open] [name=timers]');
  const cdp = await m.context().newCDPSession(m); let reg = ''; cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => { reg = e.registrations[0]?.registrationId ?? reg; }); await cdp.send('ServiceWorker.enable'); await m.waitForTimeout(400);
  await cdp.send('ServiceWorker.deliverPushMessage', { origin: new URL(page).origin, registrationId: reg, data: JSON.stringify({ title: 'Time is up: 10 min', body: 'Step 2 of Lasagna', tag: 't', url: '#/plan' }) }); await m.waitForTimeout(700); assert.deepEqual(await m.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => n.title)), ['Time is up: 10 min']);
  await m.click('dialog[open] [data-no]'); const key = await m.evaluate(() => JSON.parse(localStorage.recipes).key); await menu(m); await m.click('#me [data-act=signout]'); await m.waitForSelector('.door form'); await m.waitForTimeout(500); assert.equal((await post({ action: 'sync', key })).error, 'key');
  const g = await open('Guest', { width: 390, height: 800 }); await pick('Guest'); await word('look-only'); await inside(); await g.click('[data-act=me]'); console.log('guest menu:', (await g.innerText('#me')).replace(/\n+/g, ' | '));
  console.log('addresses', [...went], 'errors', [...new Set(errs)]); console.log('all page checks passed');
} catch (e) { console.log(e.stack.slice(0, 900)); p && await p.screenshot({ path: (shots || '/tmp') + '/x.png' }); } finally { await b.close(); await stop(); process.exit(); }
