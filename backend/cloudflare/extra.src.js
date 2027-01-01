// Live changes, alerts on a locked phone, resetting a password and removing a profile. One function, as in worker.src.js
function X(DurableObject, { sha, random, HARD }) {
  const enc = (t) => new TextEncoder().encode(t), join = (...a) => { const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { out.set(x, i); i += x.length; } return out; };
  const b64 = (u) => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), un = (s) => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const EC = { name: 'ECDSA', namedCurve: 'P-256' }, PUSH = /^https:\/\/(?:fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)\//;

  // ---------- web push ----------
  async function pushKeys(env) { // made at the first use, and never sent anywhere. Phones get the public half
    const read = () => env.DB.prepare('SELECT private, public FROM push_keys WHERE id = 1').first();
    let k = await read();
    if (!k) {
      const p = await crypto.subtle.generateKey(EC, true, ['sign', 'verify']);
      await env.DB.prepare('INSERT OR IGNORE INTO push_keys VALUES (1, ?1, ?2)').bind(JSON.stringify(await crypto.subtle.exportKey('jwk', p.privateKey)), b64(new Uint8Array(await crypto.subtle.exportKey('raw', p.publicKey)))).run();
      k = await read();
    }
    return k;
  }
  const hkdf = async (salt, from, info, n) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', from, 'HKDF', false, ['deriveBits']), n * 8));
  async function seal(text, p256dh, auth) { // RFC 8291: only the phone can read it
    const dh = { name: 'ECDH', namedCurve: 'P-256' }, ua = un(p256dh), mine = await crypto.subtle.generateKey(dh, true, ['deriveBits']), pub = new Uint8Array(await crypto.subtle.exportKey('raw', mine.publicKey));
    const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', ua, dh, false, []) }, mine.privateKey, 256));
    const from = await hkdf(un(auth), shared, join(enc('WebPush: info\0'), ua, pub), 32), salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await crypto.subtle.importKey('raw', await hkdf(salt, from, enc('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']), iv = await hkdf(salt, from, enc('Content-Encoding: nonce\0'), 12);
    return join(salt, new Uint8Array([0, 0, 16, 0, 65]), pub, new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, join(enc(text), new Uint8Array([2])))));
  }
  async function push(env, a, message) { // whether the push service took it
    const k = await pushKeys(env), part = (o) => b64(enc(JSON.stringify(o)));
    const t = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud: new URL(a.endpoint).origin, exp: Math.floor(Date.now() / 1000) + 43200, sub: env.SITE });
    const sign = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, await crypto.subtle.importKey('jwk', JSON.parse(k.private), EC, false, ['sign']), enc(t));
    const r = await fetch(a.endpoint, { method: 'POST', redirect: 'manual', body: await seal(JSON.stringify(message), a.p256dh, a.auth), headers: { Authorization: `vapid t=${t}.${b64(new Uint8Array(sign))}, k=${k.public}`, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '3600', Urgency: 'high' } });
    if (r.status === 404 || r.status === 410) await env.DB.prepare('DELETE FROM alerts WHERE endpoint = ?1').bind(a.endpoint).run(); // the phone took the permission back
    return r.status < 300;
  }

  // ---------- one object that knows who has the site open, and when each timer ends ----------
  class Hub extends DurableObject {
    constructor(ctx, env) { super(ctx, env); ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); }
    async fetch() {
      const old = Date.now() - 15000, [client, server] = Object.values(new WebSocketPair());
      for (const ws of this.ctx.getWebSockets()) { const a = ws.deserializeAttachment(); if (!a.hash && a.at < old) ws.close(1008, 'no key'); }
      if (this.ctx.getWebSockets().length > 200) return new Response('', { status: 503 });
      this.ctx.acceptWebSocket(server); server.serializeAttachment({ at: Date.now() });
      return new Response(null, { status: 101, webSocket: client });
    }
    async webSocketMessage(ws, text) { // the first message is the key, so that it is never part of an address
      if (ws.deserializeAttachment().hash) return;
      const key = typeof text === 'string' && HARD.test(text) ? text : '', hash = key && await sha(key);
      if (!hash || !await this.env.DB.prepare('SELECT 1 FROM devices WHERE hash = ?1').bind(hash).first()) return ws.close(1008, 'key');
      ws.serializeAttachment({ at: Date.now(), hash }); ws.send('ready');
    }
    webSocketClose() {}
    webSocketError() {}
    changed(by) { // tells the others to look. What changed is not said, because not everyone may read everything
      for (const ws of this.ctx.getWebSockets()) { const { hash } = ws.deserializeAttachment(); if (hash && hash !== by) try { ws.send('changed'); } catch { /* just closed */ } }
    }
    async timers(hash, list) { // the timers one device has now. One that is no longer in the list was stopped
      const s = this.ctx.storage, pre = 't:' + hash + ':', had = await s.list({ prefix: pre }), ids = new Set(list.map((t) => pre + t.id));
      for (const k of had.keys()) if (!ids.has(k)) await s.delete(k);
      for (const t of list) if (t.ends > Date.now()) await s.put(pre + t.id, t);
      await this.next();
    }
    async next() { const ends = [...(await this.ctx.storage.list({ prefix: 't:' })).values()].map((t) => t.ends); if (ends.length) await this.ctx.storage.setAlarm(Math.min(...ends)); else await this.ctx.storage.deleteAlarm(); }
    async alarm() {
      for (const [k, t] of await this.ctx.storage.list({ prefix: 't:' })) {
        if (t.ends > Date.now() + 500) continue;
        await this.ctx.storage.delete(k); // first, so that a failure never rings twice
        const to = await this.env.DB.prepare('SELECT a.* FROM alerts a JOIN devices d ON d.hash = a.hash WHERE a.hash = ?1 AND a.timers = 1').bind(k.split(':')[1]).all();
        for (const a of to.results) await push(this.env, a, { title: 'Time is up: ' + t.what, body: `Step ${t.step} of ${t.name}`, tag: 'timer ' + t.id, url: '#/recipe/' + encodeURIComponent(t.name) }).catch((e) => console.log(e.message));
      }
      await this.next();
    }
  }
  const hub = (env) => { const h = env.PLACE ? env.HUB.jurisdiction(env.PLACE) : env.HUB; return h.get(h.idFromName('site')); };

  // ---------- defrosting: the same rules as backend/Calendar.gs ----------
  const MEAT = /\b(mince|chicken|beef|steaks?|lamb|mutton|pork|sausages?|boerewors|ribs|brisket|oxtail|turkey|duck|ostrich|fish|hake|salmon|prawns?|shrimps?|calamari|mussels)\b/i;
  const NOT_MEAT = /\b(stock|broth|bouillon|cubes?|spice|seasoning|rub|powder|gravy|sauce|soup|smoked salmon)\b/i;
  const day = (date, n) => new Date(Date.parse(date) + n * 864e5).toISOString().slice(0, 10), weekday = (date) => new Date(date).getUTCDay();
  const prop = (text, key) => { const top = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '', l = top.split(/\r?\n/).find((x) => x.toLowerCase().startsWith(key + ':')); return l ? l.slice(key.length + 1).trim().replace(/^(["'])(.*)\1$/, '$2') : ''; };
  function table(text, first) {
    const rows = text.split(/\r?\n/).map((l) => (/^[\s>]*\|/.test(l) ? l.replace(/^[\s>]*\|/, '').trim().replace(/\|$/, '').split(/(?<!\\)\|/).map((c) => c.trim()) : null));
    const at = rows.findIndex((r, i) => r?.some((c) => c.toLowerCase() === 'dinner') && rows[i + 1]?.every((c) => /^:?-{2,}:?$/.test(c)));
    if (at < 0) return [];
    const col = rows[at].findIndex((c) => c.toLowerCase() === 'dinner'), d = first ? rows[at].findIndex((c) => c.toLowerCase() === first) : 0, out = [];
    for (let i = at + 2; rows[i]; i++) { const cell = rows[i][col] || '', link = cell.match(/\[\[([^\]|\\#]+)/); out.push({ day: rows[i][d] || '', name: link ? link[1].trim().split('/').pop() : cell }); }
    return out;
  }
  function dinnerOn(date, today, planText, weeksText) {
    const plan = table(planText), names = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'], days = plan.map((r) => names.indexOf(r.day.toLowerCase().slice(0, 3)));
    let last = '';
    if (days.length && !days.includes(-1)) {
      let at = prop(weeksText, 'start');
      if (!/^\d{4}-\d\d-\d\d$/.test(at) || weekday(at) !== days[0]) at = day(today, -((weekday(today) - days[0] + 7) % 7));
      for (let i = 0; i < plan.length; i++) { if (i) do at = day(at, 1); while (weekday(at) !== days[i]); if (at === date) return plan[i].name; }
      last = at;
    }
    return date > last ? table(weeksText, 'date').find((r) => r.day === date)?.name ?? '' : '';
  }
  function minutes(text) {
    let n = 0; const s = text.toLowerCase().replace(/\bovernight\b/, '8 h').replace(/half an hour/, '30 min').replace(/\ban hour\b/, '1 h').replace(/½/g, '.5').replace(/(\d) \.5/g, '$1.5');
    if (/^\d+$/.test(s.trim())) return Number(s);
    for (const m of s.matchAll(/(\d*[.,]?\d+)\s*(d(?:ays?)?|h(?:(?:ou)?rs?)?|m(?:in(?:ute)?s?)?)(?![a-z])/g)) n += Number(m[1].replace(',', '.')) * { d: 1440, h: 60, m: 1 }[m[2][0]];
    return Math.round(n);
  }
  function before(recipe) { // what to do the evening before: { title, body } or null
    const part = recipe.split(/^#{1,6}\s*ingredients\s*:?\s*$/im)[1] ?? '';
    const meat = part.split(/\r?\n(?:---\s*(?:\r?\n|$)|#{1,6}\s)/)[0].split(/\r?\n/).filter((l) => /^[\s>]*[-*+]\s+/.test(l))
      .map((l) => l.replace(/^[\s>]*[-*+]\s+(\[.\]\s*)?/, '').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/\([^)]*\)/g, '').split(',')[0].replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim()).filter((l) => MEAT.test(l) && !NOT_MEAT.test(l));
    const cook = prop(recipe, 'cook time'), all = minutes(cook), early = all - (minutes(cook.split(/\bplus\b|\+/i)[0]) || all) >= 360;
    if (!meat.length && !early) return null;
    return { title: meat.length ? 'Take out to defrost' : 'Prepare ahead tonight', body: [meat.slice(0, 3).join(', '), early ? (meat.length ? 'and prepare ahead tonight' : 'Total time ' + cook) : ''].filter(Boolean).join(', ') };
  }
  async function scheduled(env, now = Date.now()) { // every ten minutes
    const db = env.DB, want = (await db.prepare('SELECT a.*, d.who FROM alerts a JOIN devices d ON d.hash = a.hash WHERE a.defrost = 1').all()).results;
    for (const a of want) try {
      const [today, time] = new Intl.DateTimeFormat('sv-SE', { timeZone: a.tz, dateStyle: 'short', timeStyle: 'short' }).format(now).split(' '), mins = (t) => Number(t.split(':')[0]) * 60 + Number(t.split(':')[1]);
      if (a.sent === today) continue;
      const own = ['ryan', 'micaela'].includes(a.who) ? '' : '-' + a.who, note = async (k) => (await db.prepare("SELECT text FROM notes WHERE kind = ?1 AND key = '' AND gone = 0").bind(k + own).first())?.text ?? '';
      const weeks = await note('weeks'), set = prop(weeks, 'defrost time'), at = mins(/^\d{1,2}:\d\d$/.test(set) ? set : '20:00');
      if (prop(weeks, 'defrost') === 'off' || mins(time) < at || mins(time) >= at + 120) continue; // a dinner planned a little later the same evening still counts
      const name = dinnerOn(day(today, 1), today, await note('plan'), weeks);
      const recipe = name && (await db.prepare('SELECT text FROM notes WHERE kind = ?1 AND key = ?2 AND gone = 0').bind('recipe' + own, name.toLowerCase()).first())?.text, say = recipe && before(recipe);
      if (!say) continue;
      const mark = await db.prepare('UPDATE alerts SET sent = ?2 WHERE endpoint = ?1 AND (sent IS NULL OR sent <> ?2)').bind(a.endpoint, today).run(); // before sending, so that it never comes twice
      if (mark.meta.changes) await push(env, a, { title: say.title, body: `${say.body}. For ${name} tomorrow.`, tag: 'defrost ' + today, url: '#/recipe/' + encodeURIComponent(name) });
    } catch (e) { console.log(e.message); }
  }

  // ---------- for the Google script that fills the calendar ----------
  async function calendar(request, env) { // reads the plan, the weeks and the recipes in them, with a key that opens nothing else
    const db = env.DB, key = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
    if (!HARD.test(key) || !await db.prepare("SELECT 1 FROM readers WHERE name = 'calendar' AND hash = ?1").bind(await sha(key)).first()) return { error: 'key' };
    const [m, n] = await db.batch([db.prepare('SELECT rev FROM meta'), db.prepare("SELECT kind, text FROM notes WHERE kind IN ('plan', 'weeks') AND key = '' AND gone = 0")]);
    const { plan, weeks = '' } = Object.fromEntries(n.results.map((x) => [x.kind, x.text])), rev = m.results[0]?.rev;
    if (!plan) return { error: 'There is no dinner plan.' }; // never an empty plan, which would empty the calendar
    if (new URL(request.url).searchParams.get('seen') === String(rev)) return { rev, same: true };
    const names = [...new Set([...table(plan), ...table(weeks, 'date')].map((r) => r.name.toLowerCase()).filter(Boolean))];
    return { rev, plan, weeks, recipes: (await db.prepare("SELECT name, text FROM notes WHERE kind = 'recipe' AND gone = 0 AND key IN (SELECT value FROM json_each(?1))").bind(JSON.stringify(names)).all()).results };
  }

  // ---------- requests ----------
  const CODE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', plain = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const codeFits = async (a, typed) => (a.until < Date.now() ? 'That code has expired. Ask Ryan for a new one.' : await sha('code' + a.slug + plain(typed)) === a.reset ? '' : 'password');
  const MINE = "kind LIKE '%-' || ?1", COLS = 'id, kind, name, key, ver, text, readers, guest'; // the notes that are one person's alone
  const requests = ({ q, env, one, who, hash, device, tried, right, account, matches, BUMP }) => {
    const db = env.DB, person = async () => { const a = await account(String(q.slug || '')); return a && !['ryan', 'guest'].includes(a.slug) ? a : null; };
    const snapshot = (s, why) => [one('INSERT INTO snapshots (slug, name, first, salt, pass, why, made) SELECT slug, name, first, salt, pass, ?2, ?3 FROM accounts WHERE slug = ?1', s, why, Date.now()), one(`INSERT INTO snapshot_notes SELECT (SELECT max(id) FROM snapshots), ${COLS} FROM notes WHERE gone = 0 AND ${MINE}`, s)];
    const outs = (s) => [one('DELETE FROM alerts WHERE hash IN (SELECT hash FROM devices WHERE who = ?1)', s), one('DELETE FROM devices WHERE who = ?1', s)];
    const remove = async (s) => { await db.batch([...snapshot(s, 'removed'), ...outs(s), one(`DELETE FROM notes WHERE ${MINE}`, s), one('DELETE FROM accounts WHERE slug = ?1 AND first = 0', s), BUMP]); return { done: true }; };
    return {
      async leave() { await db.batch([one('DELETE FROM alerts WHERE hash = ?1', hash), one('DELETE FROM devices WHERE hash = ?1', hash)]); await hub(env).timers(hash, []); return { done: true }; },
      async timers() {
        const list = (Array.isArray(q.list) ? q.list : []).slice(0, 20).map((t) => ({ id: String(t.id).slice(0, 40), ends: Math.min(Number(t.ends) || 0, Date.now() + 864e5), name: String(t.name).slice(0, 120), step: Number(t.step) || 1, what: String(t.what).slice(0, 40) }));
        await hub(env).timers(hash, list); return { done: true };
      },
      async alerts() {
        const end = String(q.endpoint || q.sub?.endpoint || ''), mine = () => one('SELECT * FROM alerts WHERE endpoint = ?1 AND hash = ?2', end, hash).first();
        if (q.off) { await one('DELETE FROM alerts WHERE endpoint = ?1', end).run(); return { done: true }; }
        if (q.test) { const a = await mine(); return a && await push(env, a, { title: 'Alerts work', body: 'Timers and defrost reminders come like this.', tag: 'test', url: '' }) ? { done: true } : { error: 'The alert could not be sent. Turn alerts off and on again.' }; }
        if (q.sub) {
          if (!PUSH.test(end) || end.length > 1000 || un(q.sub.keys?.p256dh).length !== 65 || un(q.sub.keys?.auth).length !== 16) return { error: 'This browser cannot get alerts.' };
          let tz = String(q.tz); try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch { tz = 'Africa/Johannesburg'; }
          await one('INSERT INTO alerts (endpoint, hash, p256dh, auth, tz, timers, defrost) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) ON CONFLICT (endpoint) DO UPDATE SET hash = ?2, p256dh = ?3, auth = ?4, tz = ?5, timers = ?6, defrost = ?7', end, hash, q.sub.keys.p256dh, q.sub.keys.auth, tz, q.timers ? 1 : 0, q.defrost ? 1 : 0).run();
          return { done: true };
        }
        const a = end && await mine(); return { key: (await pushKeys(env)).public, on: !!a, timers: a ? !!a.timers : true, defrost: a ? !!a.defrost : true };
      },
      async removeme() { // only for who signed up themselves
        const a = await account(who);
        if (a.first) return { error: 'This profile belongs to the household and cannot be removed.' };
        if (await tried('login ' + who, 20)) return { error: 'wait' };
        if (!await matches(a, q.password)) return { error: 'password' };
        await right('login ' + who); return remove(who);
      },
      // ---------- by Ryan only ----------
      async people() {
        const [p, s] = await db.batch([db.prepare("SELECT slug, name, first, pass IS NOT NULL AS ready, reset IS NOT NULL AS waiting FROM accounts WHERE slug NOT IN ('ryan', 'guest') ORDER BY first DESC, name"), db.prepare('SELECT s.id, s.name, s.why, s.made, s.pass IS NOT NULL AS password, (SELECT count(*) FROM snapshot_notes n WHERE n.snap = s.id) AS notes FROM snapshots s ORDER BY s.id DESC LIMIT 30')]);
        return { people: p.results, snapshots: s.results };
      },
      async reset() {
        const a = await person(); if (!a) return { error: 'unknown request' };
        const code = [...crypto.getRandomValues(new Uint8Array(8))].map((n) => CODE[n % 32]).join('');
        await db.batch([...snapshot(a.slug, 'reset'), ...outs(a.slug), one('UPDATE accounts SET salt = NULL, pass = NULL, reset = ?2, until = ?3 WHERE slug = ?1', a.slug, await sha('code' + a.slug + code), Date.now() + 864e5), one('DELETE FROM tries WHERE what = ?1', 'login ' + a.slug)]);
        return { code: code.slice(0, 4) + '-' + code.slice(4) };
      },
      async remove() { const a = await person(); return a && !a.first ? remove(a.slug) : { error: 'Only profiles that were made with Create a new profile can be removed.' }; },
      async recover() { // what is there now gets a snapshot of its own first
        const s = await one('SELECT * FROM snapshots WHERE id = ?1', Number(q.id)).first(); if (!s) return { error: 'unknown request' };
        const all = s.why === 'removed', steps = await account(s.slug) ? snapshot(s.slug, 'recovered') : [];
        if (!all && !steps.length) return { error: 'This profile was removed since. Recover that snapshot first.' };
        if (all) steps.push(one('INSERT OR IGNORE INTO accounts (slug, name, first, made) VALUES (?1, ?2, ?3, ?4)', s.slug, s.name, s.first, Date.now()));
        if (all || q.what === 'password') { if (!s.pass && !all) return { error: 'There was no password yet at that moment.' }; steps.push(one('UPDATE accounts SET salt = ?2, pass = ?3, reset = NULL, until = NULL WHERE slug = ?1', s.slug, s.salt, s.pass)); }
        if (all || q.what === 'lists') steps.push(one(`DELETE FROM notes WHERE ${MINE}`, s.slug), one(`INSERT OR REPLACE INTO notes (${COLS}) SELECT ${COLS} FROM snapshot_notes WHERE snap = ?1`, s.id));
        await db.batch([...steps, BUMP]); return { done: true };
      },
    };
  };
  return { Hub, hub, scheduled, requests, codeFits, calendar };
}
