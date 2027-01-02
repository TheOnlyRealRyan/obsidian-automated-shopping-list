// Lets the site open without a signal, by keeping a copy of its files in the browser. The recipes themselves are kept by store.js.
//
// With a good signal the page comes from the network, so a release shows on the next opening. On a slow one the kept page opens and the release is offered.
// Files are named by their content (tools/stamp.py), so nothing in here has to change for a release, new files included.
// A release is kept only once every file of it has arrived and matches its stamp. Until then the copy before it stays.
const CACHE = 'dinners', PAGE = new URL('./', self.location).href, WAIT = 400; // ms for the network to bring the page before the kept one opens. A newer one is then offered by offline.js
const PLAIN = ['font.woff2', 'icon.svg', 'icon.png', 'icon-192.png', 'icon-apple.png', 'manifest.webmanifest'].map((f) => new URL(f, PAGE).href);
const stamped = (url) => new URL(url).searchParams.get('v');
const filesOf = (html) => [...new Set([...html.matchAll(/["']((?:\.\/)?[\w./-]+\?v=[0-9a-f]{10})["']/g)].map((m) => new URL(m[1], PAGE).href))];

async function matches(r, v) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', await r.arrayBuffer()));
  return [...d].map((b) => b.toString(16).padStart(2, '0')).join('').startsWith(v);
}

// A stamped file: the kept one, or else from the network. Right after a release GitHub can still send the old file under the
// new name, so one that does not match its stamp is asked for again, and is never kept.
const coming = new Map();
function file(url) {
  if (!coming.has(url)) coming.set(url, (async () => {
    const cache = await caches.open(CACHE), kept = await cache.match(url);
    if (kept) return { r: kept, good: true };
    let r;
    for (const how of ['default', 'reload']) {
      r = await fetch(url, { cache: how });
      if (r.ok && await matches(r.clone(), stamped(url))) { await cache.put(url, r.clone()); return { r, good: true }; }
    }
    return { r, good: false };
  })().finally(() => coming.delete(url)));
  return coming.get(url).then(({ r, good }) => ({ r: r.clone(), good }));
}

async function newest() {
  const r = await fetch(PAGE, { cache: 'no-cache' });
  if (!r.ok || !(await r.clone().text()).includes('type="importmap"')) throw new Error('not the site'); // an error page, or a shop's wifi sign-in
  return r;
}

let saving = Promise.resolve();
const save = (r) => (saving = saving.catch(() => {}).then(async () => {
  const html = await r.clone().text(), cache = await caches.open(CACHE), files = filesOf(html);
  const old = await cache.match(PAGE).then((k) => k?.text());
  if (old !== html) {
    if (!(await Promise.all(files.map(file))).every((f) => f.good)) return;
    await Promise.all(PLAIN.map(async (url) => { const f = await fetch(url, { cache: 'no-cache' }); if (f.ok) await cache.put(url, f); }));
    await cache.put(PAGE, r);
    for (const k of await cache.keys()) if (stamped(k.url) && !files.includes(k.url)) await cache.delete(k);
  }
  for (const c of await self.clients.matchAll({ type: 'window' })) c.postMessage({ release: html }); // app.js offers it if the open page is older
}));

async function page(e) {
  const fresh = newest(), kept = await (await caches.open(CACHE)).match(PAGE);
  e.waitUntil(fresh.then((r) => save(r.clone())).catch(() => {}));
  if (!kept) return fresh.catch(() => fetch(e.request));
  return Promise.race([fresh.then((r) => r.clone()), new Promise((done) => setTimeout(done, WAIT, kept.clone()))]).catch(() => kept);
}

// Kept first, so a weak signal does not hold up the font. They are read again with each release
const plain = async (request) => (await (await caches.open(CACHE)).match(request.url)) ?? fetch(request);

self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(newest().then(save)); });
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('message', (e) => { if (e.data === 'check') e.waitUntil(newest().then(save).catch(() => {})); });
self.addEventListener('fetch', (e) => {
  const { method, mode, url } = e.request, u = new URL(url);
  if (method !== 'GET' || !url.startsWith(PAGE)) return; // the server and everything else goes straight to the network
  if (mode === 'navigate') { if ([PAGE, PAGE + 'index.html'].includes(u.origin + u.pathname)) e.respondWith(page(e)); }
  else if (/^[0-9a-f]{10}$/.test(stamped(url))) e.respondWith(file(url).then((f) => f.r));
  else if (PLAIN.includes(url)) e.respondWith(plain(e.request));
});

// Alerts on a locked phone: timers and defrosting, sent by backend/cloudflare
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data.json(); } catch { /* shown without words */ }
  e.waitUntil((async () => {
    const seen = (await self.clients.matchAll({ type: 'window' })).some((c) => c.visibilityState === 'visible'); // the open page rings by itself
    await self.registration.showNotification(d.title || 'Dinners', { body: d.body || '', tag: d.tag || 'dinners', renotify: !seen, silent: seen, ...(seen ? {} : { vibrate: [300, 150, 300, 150, 300] }), requireInteraction: true, icon: 'icon.png', data: { url: d.url || '' } });
  })());
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: 'window' });
    if (open) return open.focus();
    return self.clients.openWindow('./' + e.notification.data.url);
  })());
});
