// Dinners by date: this week from the Dinner Plan note, the others from "Dinner Weeks", and the calendar the script makes of them
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
import * as D from '../docs/dates.js';
import { readPlan } from '../docs/vault.js';
import { world } from './sync.test.mjs';

const NAMES = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const plan = (...names) => NAMES.map((day, i) => ({ day, name: names[i] ?? '' }));
const note = (days) => '> | Day | Dinner |\n> | --- | --- |\n' + days.map((d) => `> | ${d.day} | ${d.name && `[[${d.name}]]`} |`).join('\n') + '\n';
const weeks = (o = {}, start = '2026-12-26') => ({ start, days: new Map(Object.entries(o).map(([k, name]) => [k, { name, cooked: false }])) });

test('each row of the plan has a date', () => {
  const d = D.rowDates(plan(), '', '2026-12-27');
  assert.deepEqual([d[0], d[6], d[7], d[8]], ['2026-12-26', '2027-01-01', '2027-01-02', '2027-01-03']);
  assert.equal(D.rowDates(plan(), '2026-12-26', '2027-01-02')[0], '2026-12-26'); // the second Saturday does not start a week by itself
  assert.equal(D.rowDates(plan(), '2026-12-25', '2026-12-27')[0], '2026-12-26'); // a start on another weekday is not believed
  assert.deepEqual(D.rowDates([{ day: 'Starter' }], ''), [null]);
});

test('the note takes, changes and gives up dates, in order', () => {
  let t = D.WEEKS;
  const set = (day, to, o = {}) => { const r = D.setDate(t, { day, to, from: '', link: true, ...o }); if (r.text) t = r.text; return r; };
  set('2027-01-05', 'Pho'); set('2027-01-04', 'Leftovers', { link: false }); set('2026-12-20', 'Stew', { from: undefined, cooked: true });
  assert.deepEqual([...D.readWeeks(t).days], [['2026-12-20', { name: 'Stew', cooked: true }], ['2027-01-04', { name: 'Leftovers', cooked: false }], ['2027-01-05', { name: 'Pho', cooked: false }]]);
  assert.match(t, /\| 2027-01-05 \| \[\[Pho\]\]/);
  assert.equal(set('2027-01-05', 'Curry').refused, 'Pho');
  set('2027-01-05', '', { from: 'Pho' });
  assert.equal(D.readWeeks(t).days.size, 2);
  assert.equal(D.readWeeks(D.setDate('my own words', { day: '2027-01-04', from: '', to: 'Pho' }).text).days.get('2027-01-04').name, 'Pho');
  assert.equal(D.readWeeks(D.applyWeeks({ do: 'start', from: '', date: '2026-12-26' }, t).text).start, '2026-12-26');
});

test('weeks before and after', () => {
  const o = { plan: plan('a'), weeks: weeks({ '2027-01-04': 'Pho', '2026-12-20': 'Stew' }), cooked: [{ day: '2026-12-20', name: 'Soup' }], today: '2026-12-27' };
  const next = D.daysOf(1, o), past = D.daysOf(-1, o);
  assert.deepEqual([next.length, next[0], next[6].date], [7, { day: '2027-01-04', date: '2027-01-04', name: 'Pho' }, '2027-01-10']);
  assert.deepEqual([past[0].date, past[1].name, past[1].cooked, past.at(-1).date], ['2026-12-19', 'Soup', true, '2026-12-25']);
});

test('a new week brings in what was planned for it', () => {
  const p = plan('a', 'b', 'c', '', '', '', 'f', 'g'), w = weeks({ '2027-01-04': 'Pho', '2027-01-08': 'Fish', '2027-01-03': 'stale' });
  const r = D.roll({ plan: p, weeks: w, ticked: [0, 1], stay: false, today: '2027-01-02' });
  assert.deepEqual([r.start, r.names], ['2027-01-02', ['g', '', 'Pho', '', '', '', 'Fish', '', '']]);
  assert.deepEqual(r.old.map((d) => [d.date, d.name, d.cooked]).slice(0, 3), [['2026-12-26', 'a', true], ['2026-12-27', 'b', true], ['2026-12-28', 'c', false]]);
  assert.equal(r.old.length, 7);
  assert.deepEqual(D.roll({ plan: p, weeks: w, ticked: [0, 1], stay: true, today: '2027-01-02' }).names, ['g', 'c', 'Pho', 'f', '', '', 'Fish', '', '']);
  assert.equal(D.roll({ plan: p, weeks: w, ticked: [], stay: false, today: '2026-12-30' }).start, '2027-01-02');
  assert.equal(D.roll({ plan: p, weeks: w, ticked: [], stay: false, today: '2027-01-20' }).start, '2027-01-16');
});

test('a dinner for another week reaches Drive, and the Dinner Plan note stays as it is', async () => {
  const w = world(), s = await w.browser(), before = w.obsidian.text('Dinner Plan');
  const op = (day, from, to) => ({ doc: 'plan', do: 'plan', row: 0, day, from, to, link: true });
  s.add(op('2027-01-04', '', 'Lasagna')); await s.sync();
  assert.equal(D.readWeeks(w.obsidian.text('Dinner Weeks')).days.get('2027-01-04').name, 'Lasagna');
  s.add({ doc: 'plan', do: 'swap', day: '2027-01-04', from: 'Lasagna', day2: '2027-01-06', to: '', fromLink: true }); await s.sync();
  assert.deepEqual([...D.readWeeks(s.view().weeks).days.keys()], ['2027-01-06']);
  s.add(op('2027-01-06', '', 'Pho')); await s.sync();
  assert.match(s.notes.at(-1), /Wednesday 6 January was changed somewhere else to Lasagna/);
  assert.equal(w.obsidian.text('Dinner Plan'), before);
});

// ---------- the calendar ----------

const RECIPE = (time, lines) => `---\ncook time: ${time}\nscale: 2\n---\n### Ingredients\n> [!info]- Base recipe\n${lines.map((l) => '> - ' + l).join('\n')}\n\n---\n#### Directions\n- chicken\n`;

function calendar(notes, now) {
  const cals = {}, props = {}, triggers = [];
  class Now extends Date { constructor(...a) { super(...(a.length ? a : [now.t])); } }
  const event = (title, start, end, o) => ({ title, start, end, text: o.description, tags: {}, reminders: ['default'], getTag(k) { return this.tags[k] ?? null; }, setTag(k, v) { this.tags[k] = v; }, getStartTime() { return this.start; }, deleteEvent() { cals.c.events = cals.c.events.filter((e) => e !== this); }, removeAllReminders() { this.reminders = []; }, addPopupReminder(n) { this.reminders.push(n); } });
  const cal = { events: [], getId: () => 'c', getEvents(a, b) { return this.events.filter((e) => e.end > a && e.start < b); }, createEvent(...a) { const e = event(...a); this.events.push(e); return e; } };
  const ctx = vm.createContext({
    Date: Now, encodeURIComponent, Session: { getScriptTimeZone: () => 'Africa/Johannesburg' }, LockService: { getUserLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    CalendarApp: { Color: {}, getCalendarById: (id) => cals[id] ?? null, createCalendar: (name) => { cal.name = name; return (cals.c = cal); } },
    ScriptApp: { getProjectTriggers: () => triggers, newTrigger: (f) => ({ timeBased: () => ({ everyMinutes: (n) => ({ create: () => triggers.push([f, n]) }) }) }) },
    props_: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = v; }, deleteProperty: (k) => { delete props[k]; } }),
    hash_: (a, b) => crypto.createHash('md5').update(a + b).digest('hex'), text_: (id) => notes[id].text,
    list_: () => Object.entries(notes).map(([id, n]) => ({ id, name: n.name ?? id, kind: n.kind, ver: n.text })),
  });
  vm.runInContext(fs.readFileSync(new URL('../backend/Calendar.gs', import.meta.url), 'utf8'), ctx);
  return { run: () => ctx.updateCalendar(), start: () => ctx.startCalendar(), cal, ctx, triggers };
}
const at = (e) => `${D.iso(e.start)} ${String(e.start.getHours()).padStart(2, '0')}:${String(e.start.getMinutes()).padStart(2, '0')} ${e.title}`;

test('the script fills a calendar of its own and keeps to it', () => {
  const now = { t: new Date(2026, 11, 27, 14).getTime() };
  const notes = {
    p: { kind: 'plan', text: note(plan('Stew', 'Burgers', 'Leftovers', 'Wings')) },
    w: { kind: 'weeks', text: D.setDate(D.WEEKS.replace('start:', 'start: 2026-12-26\ndinner time: 19:00'), { day: '2027-01-04', from: '', to: 'Burgers', link: true }).text },
    b: { kind: 'recipe', name: 'Burgers', text: RECIPE('45 min', ['500 g beef mince, cold', '1 beef stock cube', '4 [[Buns]]']) },
    c: { kind: 'recipe', name: 'Wings', text: RECIPE('1 h plus overnight in the fridge', ['1 kg chicken wings']) },
  };
  const c = calendar(notes, now), list = () => c.cal.events.map(at).sort();
  c.start();
  assert.equal(c.cal.name, 'Dinners');
  assert.deepEqual(c.triggers, [['updateCalendar', 10]]);
  assert.deepEqual(list(), ['2026-12-27 18:15 Burgers', '2026-12-28 18:30 Leftovers', '2026-12-28 20:00 Defrost 1 kg chicken wings, prepare ahead for Wings', '2026-12-29 18:00 Wings', '2027-01-03 20:00 Defrost 500 g beef mince for Burgers', '2027-01-04 18:15 Burgers']);
  assert.deepEqual(c.cal.events.find((e) => e.title === 'Burgers').reminders, [10]);
  const mine = c.cal.createEvent('Braai at Mom', new Date(2026, 11, 30, 18), new Date(2026, 11, 30, 20), {}), kept = c.cal.events.find((e) => e.title === 'Wings');
  notes.p.text = note(plan('Stew', '', '', 'Wings', 'Burgers'));
  now.t = new Date(2026, 11, 27, 18, 30).getTime(); c.run(); // tonight's has begun, so it stays
  assert.ok(c.cal.events.includes(mine) && c.cal.events.includes(kept));
  assert.ok(list().includes('2026-12-27 18:15 Burgers') && list().includes('2026-12-30 18:15 Burgers') && !list().some((e) => /Leftovers/.test(e)));
  const n = c.cal.events.length; c.run(); assert.equal(c.cal.events.length, n);
  notes.w.text = notes.w.text.replace('start:', 'calendar: off\nstart:'); c.run();
  assert.deepEqual(list(), ['2026-12-27 18:15 Burgers', '2026-12-30 18:00 Braai at Mom']);
});

test('the script and the site give the days the same dates', () => {
  const p = plan('a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i');
  for (const [start, day] of [['', 27], ['2026-12-26', 27], ['2026-12-26', 33], ['2026-12-19', 26]]) {
    const now = { t: new Date(2026, 11, day, 1).getTime() }, today = D.iso(new Date(now.t));
    const got = calendar({}, now).ctx.dinners_(note(p), D.WEEKS.replace('start:', 'start: ' + start), new Date(now.t));
    assert.deepEqual(JSON.parse(JSON.stringify(got)), D.daysOf(0, { plan: readPlan(note(p)), weeks: { start, days: new Map() }, today }).filter((d) => d.date >= today).map((d) => ({ date: d.date, name: d.name })));
  }
});
