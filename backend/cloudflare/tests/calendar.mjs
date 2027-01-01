// The Google script against the real Worker code: same events as the script that reads Drive, and nothing is touched on a failure
import assert from 'node:assert/strict'; import fs from 'node:fs'; import vm from 'node:vm'; import crypto from 'node:crypto'; import { execFileSync } from 'node:child_process'; import { rig, h } from './rig.mjs';
const { db, url, origin, stop } = await rig();
await db.batch(['notes', 'readers'].map((t) => db.prepare('DELETE FROM ' + t)));
try {
  const recipe = (time, lines) => `---\ncook time: ${time}\nscale: 2\nservings: 4\n---\n### Ingredients\n${lines.map((l) => '- ' + l).join('\n')}\n\n---\n#### Directions\n- x\n`;
  const table = (first, rows) => `| ${first} | Dinner |\n| --- | --- |\n` + rows.map((r) => `| ${r[0]} | ${r[1]} |`).join('\n') + '\n';
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], plan = (...n) => '# Dinner Plan\n\n' + table('Day', days.map((d, i) => [d, n[i] ?? '']));
  const notes = { p: { kind: 'plan', name: 'Dinner Plan', text: plan('[[Stew]]', '', '', '[[Burgers]]', 'Leftovers', '[[wings]]', 'Surprise') },
    w: { kind: 'weeks', name: 'Dinner Weeks', text: '---\nstart: 2026-12-28\ndinner time: 19:00\n---\n' + table('Date', [['2027-01-05', '[[Burgers]]'], ['2027-01-06', '[[No note]]']]) },
    b: { kind: 'recipe', name: 'Burgers', text: recipe('45 min', ['500 g beef mince, cold', '1 beef stock cube']) }, c: { kind: 'recipe', name: 'Wings', text: recipe('1 h plus overnight', ['1 kg chicken wings']) },
    s: { kind: 'recipe', name: 'Stew', text: recipe('2 h', ['1 onion']) }, g: { kind: 'goals', name: 'Macro Goals', text: 'weighs 80' } };
  const put = async (id) => { const n = notes[id]; await db.batch([db.prepare("INSERT OR REPLACE INTO notes (id, kind, name, key, ver, text, readers, guest) VALUES (?1, ?2, ?3, ?4, 'v', ?5, '', 0)").bind(id, n.kind, n.name, n.kind === 'recipe' ? n.name.toLowerCase() : '', n.text), db.prepare('UPDATE meta SET rev = rev + 1')]); };
  for (const id in notes) await put(id);
  const now = { t: new Date(2026, 11, 31, 12).getTime() }, cals = {}, props = {}, log = []; let triggers = [], address = url;
  class Now extends Date { constructor(...a) { super(...(a.length ? a : [now.t])); } }
  const make = (name) => { const c = { name, events: [], getId: () => name, getEvents: (a, b) => c.events.filter((e) => e.end > a && e.start < b), createEvent(title, start, end, o) { const e = { title, start, end, text: o.description, tags: {}, pop: [], getTag: (k) => e.tags[k] ?? null, setTag(k, v) { e.tags[k] = v; }, getStartTime: () => start, deleteEvent() { c.events = c.events.filter((x) => x !== e); }, removeAllReminders() {}, addPopupReminder(n) { e.pop.push(n); } }; c.events.push(e); return e; } }; return (cals[name] = c); };
  const ctx = vm.createContext({ Date: Now, encodeURIComponent, console: { log: (m) => log.push(m), warn: (m) => log.push(m) }, Session: { getScriptTimeZone: () => 'x' },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }), getUserLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    CalendarApp: { Color: {}, getCalendarById: (id) => cals[id] ?? null, createCalendar: make },
    ScriptApp: { getProjectTriggers: () => triggers.map((n) => ({ getHandlerFunction: () => n })), deleteTrigger: (t) => { triggers = triggers.filter((n) => n !== t.getHandlerFunction()); }, newTrigger: (n) => ({ timeBased: () => ({ everyMinutes: () => ({ create: () => triggers.push(n) }) }) }) },
    Utilities: { getUuid: () => crypto.randomUUID(), DigestAlgorithm: {}, Charset: {}, computeDigest: (a, t) => [...crypto.createHash('sha256').update(t).digest()].map((b) => (b > 127 ? b - 256 : b)) },
    UrlFetchApp: { fetch(u, o) { let out; try { out = execFileSync('curl', ['-s', '--noproxy', '127.0.0.1,localhost', '-m', '8', '-w', '\n%{http_code}', '-H', 'Authorization: ' + o.headers.Authorization, u.replace('https://dinners.dinners-table.workers.dev', address)], { encoding: 'utf8' }); } catch { throw Error('Address unavailable'); } const i = out.lastIndexOf('\n'); return { getResponseCode: () => Number(out.slice(i + 1)), getContentText: () => out.slice(0, i) }; } },
    props_: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = v; }, deleteProperty: (k) => { delete props[k]; } }),
    hash_: (a, b) => h(a + b), text_: (id) => notes[id].text, list_: () => Object.entries(notes).map(([id, n]) => ({ id, name: n.name, kind: n.kind, ver: n.text })) });
  vm.runInContext(fs.readFileSync(new URL('../../Calendar.gs', import.meta.url), 'utf8') + '\n' + fs.readFileSync(new URL('../../CloudCalendar.gs', import.meta.url), 'utf8'), ctx);
  const list = (n) => (cals[n]?.events ?? []).map((e) => [e.start.toString(), e.end.toString(), e.title, e.text.replace(/https:.*#/, '#')].join(' | ')).sort();
  const same = () => { const was = [...cals.Dinners.events]; delete props.CALENDAR_SEEN; ctx.updateCalendar(); assert.ok(was.length); assert.deepEqual(new Set(cals.Dinners.events), new Set(was)); }; // the script that reads Drive finds nothing to change

  ctx.cloudCalendarKey(); const hash = log.pop().slice(6); assert.match(hash, /^[0-9a-f]{64}$/); assert.equal(hash, h(props.CLOUD_KEY));
  ctx.cloudCalendarKey(); assert.equal(log.pop().slice(6), hash); // the same key the second time
  ctx.startCloudCalendar(); assert.match(log.pop(), /Skipped: key/); assert.ok(!cals['Dinners']); // not let in yet
  await db.prepare("INSERT INTO readers VALUES ('calendar', ?1)").bind(hash).run();
  ctx.updateCloudCalendar(); assert.ok(!props.CLOUD_FAILS); same(); assert.ok(list('Dinners').length >= 8); console.log(list('Dinners').map((x) => x.slice(0, 21) + ' ' + x.split(' | ')[2]).join('\n'));
  assert.deepEqual(triggers, ['updateCloudCalendar']); assert.ok(cals.Dinners.events.some((e) => e.text.includes('https://theonlyrealryan.github.io/obsidian-automated-shopping-list/#/recipe/')));
  // the key opens nothing else, and only what the calendar needs comes out
  const got = await (await fetch(url + '/calendar', { headers: { Authorization: 'Bearer ' + props.CLOUD_KEY } })).json();
  assert.deepEqual(got.recipes.map((r) => r.name).sort(), ['Burgers', 'Stew', 'Wings']); assert.ok(!JSON.stringify(got).includes('weighs'));
  assert.equal((await (await fetch(url + '/api', { method: 'POST', headers: { Origin: origin }, body: JSON.stringify({ action: 'sync', key: props.CLOUD_KEY }) })).json()).error, 'key');
  assert.equal((await (await fetch(url + '/calendar')).json()).error, 'key');
  // a change, and an unchanged run
  notes.p.text = plan('', '', '', '[[Stew]]', '', '[[Burgers]]', ''); await put('p'); ctx.updateCloudCalendar(); same();
  const was = list('Dinners'), seen = props.CLOUD_SEEN; ctx.updateCloudCalendar(); assert.equal(props.CLOUD_SEEN, seen);
  // failures: no answer, and a database without a plan
  address = 'http://127.0.0.1:9'; ctx.updateCloudCalendar(); assert.match(log.pop(), /Skipped/); assert.deepEqual(list('Dinners'), was);
  now.t += 90000000; assert.throws(() => ctx.updateCloudCalendar(), /unavailable/); now.t -= 90000000; address = url;
  await db.prepare("DELETE FROM notes WHERE id = 'p'").run(); ctx.updateCloudCalendar(); assert.match(log.pop(), /no dinner plan/); assert.deepEqual(list('Dinners'), was);
  await put('p'); ctx.updateCloudCalendar(); assert.ok(!props.CLOUD_FAILS); same();
  ctx.useDriveCalendar(); assert.deepEqual(triggers, ['updateCalendar']); ctx.startCloudCalendar(); assert.deepEqual(triggers, ['updateCloudCalendar']); same();
  console.log('all calendar checks passed');
} finally { await stop(); }
