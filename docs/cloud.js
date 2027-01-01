// Everything of the page that goes with the server in backend/cloudflare: passwords that never leave the browser as typed, a password
// of one's own for everyone, changes of others at once, alerts on a locked phone, People for Ryan, and Download everything.
// It stands between store.js and the server, so the rest of the site asks the same things as it did when Google Drive was the store.
import { DRIVE_URL } from './config.js';

if (/^https?:.*\/api$/.test(DRIVE_URL)) start(); // not with the pretend servers of the tests

function start() {
  const API = DRIVE_URL, real = globalThis.fetch.bind(globalThis), reply = (r) => new Response(JSON.stringify(r));
  const raw = async (b) => (await real(API, { method: 'POST', body: JSON.stringify(b) })).json(); // without a connection it fails as the request itself would
  const call = async (b) => { const r = await raw(b); if (r.error) throw Error(r.error); return r; };
  const ask = (b) => call(b).catch((e) => ({ error: e.message }));
  const slug = (n) => String(n || '').normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, '');
  const WHY = { password: 'That password is not right.', wait: 'Too many wrong tries. Wait ten minutes and try again.' };
  // The password never leaves the browser as typed. What is sent took 600 000 rounds to make, so a guess is slow
  async function hard(who, password) {
    const e = new TextEncoder(), k = await crypto.subtle.importKey('raw', e.encode(password), 'PBKDF2', false, ['deriveBits']);
    const b = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: e.encode('dinners:' + slug(who)), iterations: 600000 }, k, 256);
    return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
  }

  function box(title, html) {
    const d = document.createElement('dialog');
    d.innerHTML = `<div class="in"><h2>${title}</h2>${html}</div>`;
    document.body.append(d); d.addEventListener('close', () => d.remove()); d.showModal();
    return d;
  }
  const more = G({ API, call, ask, box, hard, WHY, slug });
  const field = (name, label, auto) => `<label style="display:block;margin-top:12px"><span>${label}</span><input class="field" type="password" name="${name}" autocomplete="${auto}" required></label>`;
  const END = '<p class="problem" role="alert"></p><p class="muted" role="status"></p><div class="row" style="margin-top:14px"><button class="btn main">GO</button><button type="button" class="btn" data-no>Cancel</button></div></form>';

  // The first sign-in of each person: resolves to the answer that the sign-in screen is waiting for
  const choose = (user, live) => new Promise((done) => {
    const shared = ['ryan', 'micaela', 'abby', 'leandre'].includes(slug(user)); let out = { error: 'Choose a password of your own to go on.' };
    const d = box('Choose your own password', `<p class="muted">From now on everyone has their own. The password you just typed stops working for you after this.</p><form><input type="text" name="user" autocomplete="username" hidden>${field('a', 'New password, at least 8 characters', 'new-password')}${field('b', 'The same again', 'new-password')}${END.replace('GO', 'Continue')}`);
    const f = d.querySelector('form'), say = f.querySelector('.problem'), tell = f.querySelector('[role=status]'), go = f.querySelector('.main'); f.user.value = user;
    let busy = false;
    d.addEventListener('cancel', (e) => { if (busy) e.preventDefault(); }); d.addEventListener('close', () => done(out));
    f.querySelector('[data-no]').onclick = () => { if (!busy) d.close(); };
    f.onsubmit = async (e) => {
      e.preventDefault(); say.textContent = '';
      if (f.a.value.length < 8) return void (say.textContent = 'It needs at least 8 characters.');
      if (f.a.value !== f.b.value) return void (say.textContent = 'The two are not the same.');
      if (shared && f.a.value === live) return void (say.textContent = 'Choose another one than the password you share.');
      busy = go.disabled = true; tell.textContent = 'One moment';
      try {
        const made = await call({ action: 'first', user, live, password: await hard(user, f.a.value) });
        out = made; busy = false; d.close();
      } catch (x) { say.textContent = WHY[x.message] ?? x.message; tell.textContent = ''; busy = go.disabled = false; }
    };
  });

  let seen = '';
  async function tellAbout(key) { // once for each key: who it is
    if (seen === key) return; seen = key;
    const a = await ask({ action: 'about', key }); if (a.error) { seen = ''; return; }
    more.known(key, a.who);
  }

  globalThis.fetch = async (url, o) => {
    if (url !== API) return real(url, o);
    const b = JSON.parse(o.body);
    if (b.action === 'login') {
      const strong = await hard(b.user, b.password), r = await raw({ ...b, password: strong });
      if (r.key) more.left(r.key);
      if (r.error !== 'first') return reply(more.forgot(b.user, r));
      const c = await raw({ action: 'check', user: b.user, live: b.password });
      if (c.error) return reply(more.forgot(b.user, c));
      more.left('');
      return reply(b.user === 'Guest' ? await raw({ action: 'first', user: b.user, live: b.password, password: strong }) : await choose(b.user, b.password));
    }
    if (b.action === 'password' || (b.action === 'join' && b.name !== undefined)) {
      if (String(b.password).length < 8) return reply({ error: 'The new password needs at least 8 characters.' });
      let who = b.name; if (b.action === 'password') { who = JSON.parse(localStorage.getItem('site:person') ?? '""'); b.old = await hard(who, b.old); }
      b.password = await hard(who, b.password); return real(API, { ...o, body: JSON.stringify(b) });
    }
    if (b.key && b.action === 'sync') tellAbout(b.key);
    return real(API, o);
  };
}

function G({ API, call, ask, box, hard, WHY, slug }) {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const local = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private window */ } return null; };
  const person = () => { try { return JSON.parse(local('site:person')) || ''; } catch { return ''; } };
  let key = '', who = '', ws = null, wait = 1000, again = 0;

  // ---------- live: the others' changes come in at once, instead of at the next check ----------
  function live() {
    clearTimeout(again);
    if (!key || document.hidden || ws) return;
    const s = ws = new WebSocket(API.replace(/^http/, 'ws').replace(/api$/, 'live')); let beat = 0;
    s.onopen = () => { s.send(key); beat = setInterval(() => s.send('ping'), 45000); };
    s.onmessage = (e) => { if (e.data === 'ready') wait = 1000; if (e.data === 'changed') dispatchEvent(new Event('online')); }; // app.js looks for changes on this event
    s.onclose = (e) => { clearInterval(beat); if (ws === s) ws = null; if (e.code !== 1008) again = setTimeout(live, wait = Math.min(wait * 2, 60000)); };
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) ws?.close(); else { wait = 1000; live(); } });

  // ---------- timers and signing out, which the site keeps in localStorage ----------
  const set = Storage.prototype.setItem;
  const spoken = (sec) => { const m = Math.floor(sec / 60), s = sec % 60; return [m && m + ' min', s && s + ' s'].filter(Boolean).join(' '); };
  const tell = () => { if (!key || local('cloud:alerts') !== 'on') return; let t = []; try { t = JSON.parse(local('site:timers')) ?? []; } catch { /* none */ } ask({ action: 'timers', key, list: t.map(({ id, ends, name, step, sec }) => ({ id, ends, name, step, what: spoken(sec) })) }); };
  Storage.prototype.setItem = function (k, v) {
    set.call(this, k, v);
    if (this !== localStorage) return;
    if (k === 'site:timers') tell();
    if (k === 'recipes' && key && /^\{"url":"[^"]*","key":""/.test(v)) { const old = key; key = who = ''; ws?.close(); ask({ action: 'leave', key: old }); } // signed out: the key stops working and alerts end
  };
  addEventListener('online', (e) => { if (e.isTrusted) tell(); });

  // ---------- alerts ----------
  const phone = async () => { const r = await Promise.race([navigator.serviceWorker?.ready, new Promise((d) => setTimeout(d, 6000))]); return r?.pushManager ? r : null; };
  const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const send = (sub, more) => call({ action: 'alerts', key, sub: sub.toJSON(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone, ...more });
  const check = (name, label, on) => `<label class="check"><input type="checkbox" name="${name}"${on ? ' checked' : ''}><span>${label}</span></label>`;
  async function alerts() {
    const d = box('Phone alerts', '<div data-in><p class="muted">One moment</p></div>'), into = d.querySelector('[data-in]'), close = '<div class="row" style="margin-top:14px"><button class="btn" data-no>Close</button></div>';
    d.addEventListener('click', (e) => { if (e.target.closest('[data-no]')) d.close(); });
    const reg = 'Notification' in window && await phone().catch(() => null);
    if (!reg) return void (into.innerHTML = `<p>${/iPhone|iPad/.test(navigator.userAgent) ? 'On an iPhone, first add this site to the home screen and open it from there.' : 'This browser cannot get alerts. Chrome on the phone can.'}</p>${close}`);
    let sub = await reg.pushManager.getSubscription();
    const draw = async (note = '') => {
      const a = await ask({ action: 'alerts', key, endpoint: sub?.endpoint }); if (a.error) return void (into.innerHTML = `<p class="problem">${esc(a.error)}</p>${close}`);
      into.innerHTML = `<p class="muted">They arrive on this device when it is locked or the site is closed.</p><form>${check('timers', 'Cooking timers', a.timers)}${check('defrost', 'Defrost and prepare-ahead reminders, the evening before', a.defrost)}<p class="problem" role="alert"></p><p class="muted" role="status">${esc(note)}</p><div class="row" style="margin-top:14px"><button class="btn main">${a.on ? 'Save' : 'Turn on'}</button>${a.on ? '<button type="button" class="btn" data-test>Send a test alert</button><button type="button" class="btn" data-off>Turn off</button>' : ''}<button type="button" class="btn" data-no>Close</button></div></form>`;
      const f = into.querySelector('form'), say = f.querySelector('.problem'), run = (go) => async (e) => { e.preventDefault(); say.textContent = ''; try { await go(); } catch (x) { say.textContent = x.message; } };
      f.onsubmit = run(async () => {
        if (!f.timers.checked && !f.defrost.checked) throw Error('Choose at least one.');
        if (await Notification.requestPermission() !== 'granted') throw Error('Alerts are blocked for this site in the browser settings.');
        sub = await reg.pushManager.getSubscription() ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(a.key) });
        await send(sub, { timers: f.timers.checked, defrost: f.defrost.checked }); local('cloud:alerts', 'on'); local('cloud:alerts-for', JSON.stringify({ timers: f.timers.checked, defrost: f.defrost.checked })); tell(); await draw('Alerts are on.');
      });
      const t = f.querySelector('[data-test]'), o = f.querySelector('[data-off]');
      if (t) t.onclick = run(async () => { await call({ action: 'alerts', key, endpoint: sub.endpoint, test: true }); f.querySelector('[role=status]').textContent = 'Sent. It should arrive within a few seconds.'; });
      if (o) o.onclick = run(async () => { await call({ action: 'alerts', key, endpoint: sub.endpoint, off: true }); await sub.unsubscribe(); sub = null; local('cloud:alerts', null); await draw('Alerts are off.'); });
    };
    await draw();
  }
  async function keepAlerts() { // after signing in again, this device has another key
    if (local('cloud:alerts') !== 'on') return;
    const sub = await (await phone())?.pushManager.getSubscription(); let want = { timers: true, defrost: true }; try { want = JSON.parse(local('cloud:alerts-for')) ?? want; } catch { /* both */ }
    if (sub) { await send(sub, want).catch(() => {}); tell(); } else local('cloud:alerts', null);
  }

  // ---------- people, for Ryan, and removing one's own profile ----------
  const when = (t) => new Date(t).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), DID = { removed: 'Profile removed', reset: 'Password reset', recovered: 'Before recovering' };
  function people() {
    const d = box('People', '<div data-in><p class="muted">One moment</p></div>'), into = d.querySelector('[data-in]'); let sure = '';
    const row = (a, b, c) => `<li style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px 0"><span style="flex:1 1 150px"><b>${a}</b><br><small class="muted">${b}</small></span>${c}</li>`;
    const btn = (id, label, ask) => `<button type="button" class="btn${sure === id ? ' danger' : ''}" data-do="${id}">${sure === id ? ask : label}</button>`;
    const draw = async (note = '') => {
      const r = await ask({ action: 'people', key }); if (r.error) return void (into.innerHTML = `<p class="problem">${esc(r.error)}</p>`);
      into.innerHTML = `${note}<ul style="list-style:none;padding:0;margin:0">${r.people.map((p) => row(esc(p.name), p.waiting ? 'Waiting for the code to be used' : p.ready ? 'Has a password here' : 'Has not signed in here yet', (p.ready || p.waiting ? btn('reset ' + p.slug, p.waiting ? 'New code' : 'Reset password', 'Sign out and reset') : '') + (p.first ? '' : btn('remove ' + p.slug, 'Remove', 'Remove ' + esc(p.name))))).join('')}</ul>
        <h3 style="margin-top:16px">Snapshots</h3><p class="muted small">Kept each time a password is reset or a profile is removed.</p><ul style="list-style:none;padding:0;margin:0">${r.snapshots.map((s) => row(esc(s.name), `${DID[s.why]}, ${when(s.made)}. ${s.notes} ${s.notes === 1 ? 'note' : 'notes'}`, s.why === 'removed' ? btn('recover ' + s.id + ' all', 'Recover', 'Recover now') : (s.password ? btn('recover ' + s.id + ' password', 'Restore password', 'Put it back') : '') + (s.notes ? btn('recover ' + s.id + ' lists', 'Restore lists', 'Replace the lists') : ''))).join('') || '<li class="muted">None yet.</li>'}</ul><div class="row" style="margin-top:14px"><button type="button" class="btn" data-no>Close</button></div>`;
    };
    d.addEventListener('click', async (e) => {
      if (e.target.closest('[data-no]')) return d.close();
      const b = e.target.closest('[data-do]'); if (!b || b.disabled) return;
      const id = b.dataset.do; if (sure !== id) { sure = id; return draw(); } // the second tap does it
      sure = ''; b.disabled = true; const [action, a, what] = id.split(' ');
      const r = await ask(action === 'recover' ? { action, key, id: a, what } : { action, key, slug: a });
      await draw(r.error ? `<p class="problem" role="alert">${esc(WHY[r.error] ?? r.error)}</p>` : r.code ? `<p role="status">Give this code to the person. They type it as their password within 24 hours, and then choose a new one.</p><p style="font-size:28px;font-weight:700;letter-spacing:.08em;margin:8px 0">${r.code}</p>` : `<p role="status">${action === 'remove' ? 'Removed. A snapshot was kept.' : 'Recovered.'}</p>`);
    });
    draw();
  }
  function removeMe() {
    const d = box('Remove my profile', '<p>Your lists, meals, targets, weights and your own recipes leave the site, and you are signed out everywhere. A snapshot is kept, so Ryan can recover the profile.</p><form><label style="display:block;margin-top:12px"><span>Your password</span><input class="field" type="password" name="a" autocomplete="current-password" required></label><p class="problem" role="alert"></p><div class="row" style="margin-top:14px"><button class="btn danger full">Remove my profile</button><button type="button" class="btn" data-no>Keep it</button></div></form>');
    d.querySelector('[data-no]').onclick = () => d.close();
    d.querySelector('form').onsubmit = async (e) => {
      e.preventDefault(); const say = d.querySelector('.problem'); say.textContent = '';
      try { await call({ action: 'removeme', key, password: await hard(person(), e.target.a.value) }); } catch (x) { return void (say.textContent = WHY[x.message] ?? x.message); }
      key = ''; localStorage.clear(); sessionStorage.clear(); for (const n of await caches.keys()) if (n !== 'dinners') await caches.delete(n); location.replace('./');
    };
  }

  // ---------- everything in one file ----------
  function everything() {
    const d = box('Download everything', '<p>One zip with your recipes, photos, plans, cooking history, meals and weight. It opens without this site, and holds only what you can see here.</p><p class="muted" role="status"></p><p class="problem" role="alert"></p><div class="row" style="margin-top:14px"><button class="btn main" data-go>Make the file</button><button class="btn" data-no>Close</button></div>');
    const go = d.querySelector('[data-go]'), say = d.querySelector('[role=status]'), bad = d.querySelector('.problem'); let url = '', open = true;
    d.querySelector('[data-no]').onclick = () => d.close();
    d.addEventListener('close', () => { open = false; setTimeout(() => URL.revokeObjectURL(url), 60000); });
    go.onclick = async () => {
      go.disabled = true; bad.textContent = '';
      try {
        const r = await (await import('./download.js')).pack({ call: (b) => { if (!open) throw Error('Stopped.'); return call(b); }, key, me: person(), tell: (t) => { say.textContent = t; } });
        url = URL.createObjectURL(r.blob); const a = document.createElement('a'); a.href = url; a.download = r.name; a.className = 'btn main'; a.textContent = 'Save the file';
        go.replaceWith(a); say.textContent = `Ready: ${r.recipes} recipes and ${r.photos} photos, ${Math.max(1, Math.round(r.blob.size / 1e6))} MB.${r.missing ? ` Not found: ${r.missing}.` : ''}`; if (open) a.click();
      } catch (e) { say.textContent = ''; bad.textContent = 'The file could not be made. ' + (WHY[e.message] ?? e.message); go.disabled = false; }
    };
  }

  // The menu under the person icon gets these after "Change password"
  const DO = { alerts, people, everything, removeme: removeMe };
  new MutationObserver(() => {
    const menu = document.querySelector('#me'), at = menu?.querySelector('[data-act=new-password]');
    if (!at || !who || who === 'guest' || menu.querySelector('[data-extra]')) return;
    at.insertAdjacentHTML('afterend', '<button data-extra="alerts">Phone alerts</button><button data-extra="everything">Download everything</button>' + (who === 'ryan' ? '<button data-extra="people">People</button>' : ['micaela', 'abby', 'leandre'].includes(who) ? '' : '<button data-extra="removeme">Remove my profile</button>'));
  }).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('click', (e) => { const b = e.target.closest?.('[data-extra]'); if (!b) return; const m = document.querySelector('#me'); if (m.matches(':popover-open')) m.hidePopover(); DO[b.dataset.extra](); });

  return {
    known(k, name) { if (key === k) return; key = k; who = name; wait = 1000; if (ws) { const s = ws; ws = null; s.close(); } live(); if (name !== 'guest') keepAlerts(); },
    left(k) { if (key && key !== k) { const old = key; key = who = ''; ask({ action: 'leave', key: old }); } }, // another person took over this device
    forgot: (user, r) => (r.error === 'password' && slug(user) !== 'ryan' && user !== 'Guest' ? { error: 'That password is not right. If you forgot it, ask Ryan for a code.' } : r),
  };
}
