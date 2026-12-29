// Dinners by date: this week from the Dinner Plan note, the others from "Dinner Weeks", and the calendar the script makes of them
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
import * as D from '../docs/dates.js';
import { isDish, outcome, unsettled } from '../docs/missed.js';
import { swapsOf } from '../docs/reorder.js';
import { readPlan, setWeek } from '../docs/vault.js';
import { world } from './sync.test.mjs';
import { history } from '../docs/vault-scripts.js';
import { readCooks, setCook } from '../docs/cooks.js';
import { tally } from '../docs/analytics.js';

const NAMES = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const plan = (...names) => NAMES.map((day, i) => ({ day, name: names[i] ?? '' }));
const note = (days) => '> | Day | Dinner |\n> | --- | --- |\n' + days.map((d) => `> | ${d.day} | ${d.name && `[[${d.name}]]`} |`).join('\n') + '\n';
const weeks = (o = {}, start = '2026-12-26') => ({ start, days: new Map(Object.entries(o).map(([k, name]) => [k, { name, cooked: false, said: '' }])) });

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
  assert.deepEqual([...D.readWeeks(t).days], [['2026-12-20', { name: 'Stew', cooked: true, said: 'yes' }], ['2027-01-04', { name: 'Leftovers', cooked: false, said: '' }], ['2027-01-05', { name: 'Pho', cooked: false, said: '' }]]);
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

const MON = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], monday = (...names) => MON.map((day, i) => ({ day, name: names[i] ?? '' }));

test('the plan is the week of today, Monday to Sunday, and no dinner is lost', () => {
  const w = weeks({ '2027-01-05': 'Pho', '2027-01-01': 'stale', '2026-12-30': 'Stew' }, '2026-12-28');
  w.days.get('2026-12-30').said = 'no';
  const at = (today) => D.roll({ plan: monday('a', 'b', '', 'd'), weeks: w, cooked: [{ day: '2026-12-28', name: 'A' }, { day: '2026-12-30', name: 'b' }], today });
  assert.equal(at('2027-01-03'), null);
  const r = at('2027-01-04');
  assert.deepEqual([r.start, r.rows.map((d) => d.name)], ['2027-01-04', ['', 'Pho', '', '', '', '', '']]);
  assert.deepEqual(r.old, [{ date: '2026-12-28', name: 'a', said: 'yes' }, { date: '2026-12-29', name: 'b', said: '' }, { date: '2026-12-31', name: 'd', said: '' }, { date: '2027-01-01', name: '', said: '' }]);
  assert.equal(at('2027-01-20').start, '2027-01-18'); // two weeks were missed
  assert.equal(D.roll({ plan: [{ day: 'Starter', name: '' }], weeks: w }), null);
});

test('a plan of nine days that is ahead of today becomes this week, and its dinners keep their dates', () => {
  const w = weeks({ '2026-12-26': 'Schnitzel', '2026-12-27': 'Soup', '2026-12-28': 'Burgers', '2027-01-06': 'Nachos' }, '2027-01-02');
  for (const d of ['2026-12-26', '2026-12-27']) Object.assign(w.days.get(d), { said: 'yes', cooked: true });
  const p = plan('Tacos', '', 'Pasta', 'Steak', 'Stir Fry', '', '', '', 'Fajita'), r = D.roll({ plan: p, weeks: w, today: '2026-12-27' });
  assert.deepEqual([r.start, r.rows.map((d) => d.day + d.name).join()], ['2026-12-21', MON.join()]);
  assert.deepEqual(r.old.map((d) => [d.date.slice(5), d.name]), [['01-02', 'Tacos'], ['01-04', 'Pasta'], ['01-05', 'Steak'], ['01-06', 'Stir Fry'], ['01-10', 'Fajita']]);
  let text = D.applyWeeks({ do: 'start', from: '', date: '2027-01-02' }, D.WEEKS).text;
  for (const [day, o] of w.days) text = D.setDate(text, { day, to: o.name, said: o.said }).text;
  for (const d of r.old) text = D.setDate(text, { day: d.date, to: d.name, said: d.said }).text;
  text = D.applyWeeks({ do: 'start', from: '2027-01-02', date: r.start }, text).text;
  const table = setWeek(note(p), r).text, now = readPlan(table);
  assert.deepEqual(now, monday());
  assert.equal(setWeek(table, r).text, table); // once is enough
  const next = D.roll({ plan: now, weeks: D.readWeeks(text), today: '2026-12-28' });
  assert.deepEqual(next.rows.map((d) => d.name), ['Burgers', '', '', '', '', 'Tacos', '']);
  assert.deepEqual(outcome(D.daysOf(0, { plan: now, weeks: D.readWeeks(text), today: '2026-12-27' })[5], { weeks: D.readWeeks(text), cooked: [], isRecipe: () => true, today: '2026-12-27' }), { name: 'Schnitzel', is: 'cooked' });
});

test('a dinner put on the plan while the week turns over stays on its weekday', () => {
  const r = { was: monday('a', 'b'), rows: monday('', 'Pho', 'Fish').map((d) => ({ ...d, link: true })) };
  assert.deepEqual(readPlan(setWeek(note(monday('a', 'Wings')), r).text), monday('', 'Wings', 'Fish'));
  assert.deepEqual(setWeek('no table', r), { refused: '' });
});

test('a new order of dinners, as swaps', () => {
  const names = ['a', 'b', '', 'b', 'e'];
  for (const order of [[1, 2, 3, 4, 0], [4, 3, 2, 1, 0], [0, 1, 2, 3, 4], [2, 0, 1, 4, 3]]) {
    const now = [...names];
    for (const [i, j] of swapsOf(names, order)) { assert.notEqual(now[i], now[j]); [now[i], now[j]] = [now[j], now[i]]; }
    assert.deepEqual(now, order.map((i) => names[i]));
  }
  assert.deepEqual(swapsOf(names, [0, 3, 2, 1, 4]), []);
});

test('what became of a planned dinner', () => {
  const w = weeks({ '2026-12-20': 'Pho', '2026-12-21': 'Stew', '2026-12-22': 'Fish', '2026-12-28': 'Curry', '2026-10-01': 'Old', '2027-01-05': 'Fish' });
  for (const d of ['2026-12-21', '2026-12-22', '2026-12-28']) w.days.get(d).said = 'no';
  const o = { weeks: w, cooked: [{ day: '2026-12-26', name: 'A' }, { day: '2026-12-29', name: 'b' }], isRecipe: (n) => n !== 'Leftovers', today: '2026-12-30' };
  const days = D.daysOf(0, { plan: plan('', 'b', '', 'Leftovers', 'e'), weeks: w, today: o.today });
  assert.deepEqual(days.slice(0, 5).map((d) => outcome(d, o)), [{ name: 'A', is: 'cooked' }, { name: 'b', is: 'cooked', on: '2026-12-29' }, { name: 'Curry', is: 'skipped' }, { name: 'Leftovers', is: '' }, null]);
  assert.deepEqual(unsettled({ plan: days, ...o }), [{ date: '2026-12-20', name: 'Pho' }]); // skipped, cooked on another day and Leftovers stay as they are
  assert.deepEqual(unsettled({ plan: D.daysOf(0, { plan: plan('Pho', '', '', '', 'b'), weeks: weeks({}), today: o.today }), ...o, weeks: weeks({}), cooked: [] }), [{ date: '2026-12-26', name: 'Pho' }]); // today is not over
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
    Date: Now, encodeURIComponent, Session: { getScriptTimeZone: () => 'Africa/Johannesburg' }, LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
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

test('a dinner without a recipe counts as cooked, an evening without cooking does not', () => {
  assert.deepEqual(['Braai at home', 'leftovers', 'Takeaways', 'Eating out', ''].map(isDish), [true, false, false, false, false]);
  const cook = { name: 'Braai at home', at: '2026-12-28T18:30' }, text = history.add('', { ...cook, link: cook.name });
  assert.match(text, /\| 2026-12-28 18:30 \| Braai at home \|/); // plain, so Obsidian shows no link to a note that is not there
  assert.equal(tally(readCooks(setCook(text, { ...cook, who: 'Ryan', rating: 4 })), [], '2026').cooked[0].name, 'Braai at home');
  assert.equal(readCooks(history.remove(text, cook)).length, 0);
});

test('a dinner that is on the plan now leaves the note of the other weeks, once the plan is saved', () => {
  const start = D.roll({ plan: monday(), weeks: { start: '2020-01-06', days: new Map() } }).start, day = (n) => D.plus(start, n);
  let text = D.applyWeeks({ do: 'start', from: '', date: start }, D.WEEKS).text;
  for (const [n, to, said] of [[-1, 'Stew', ''], [0, 'Caesar Salad', ''], [2, 'Soup', 'yes'], [6, 'Greek Chicken', ''], [7, 'Pho', '']]) text = D.setDate(text, { day: day(n), to, link: true, said }).text;
  const store = { connected: true, waiting: 1, s: { synced: 1 }, knows: () => true, view: () => ({ weeks: text, history: '' }), add(...ops) { for (const op of ops) text = D.applyWeeks(op, text).text; } };
  const page = D.dated({ $: () => ({ open: false }), store, plan0: () => monday(), acts: {}, forms: {}, redrawPlan() {}, toast() {} }), left = () => [...D.readWeeks(text).days.keys()];
  page.begin();
  assert.equal(left().length, 5); // the plan may still be on its way to Drive
  store.waiting = 0; page.begin();
  assert.deepEqual(left(), [day(-1), day(2), day(7)]);
  const once = text; page.begin();
  assert.equal(text, once);
});

test('Calendar leaves existing events alone while a rollover is incomplete', () => {
  const notes = { p: { kind: 'plan', text: note(plan('Stew', 'Burgers', 'Soup')) } };
  const c = calendar(notes, { t: new Date(2026, 11, 27, 14).getTime() });
  c.start();
  const before = c.cal.events.map(at);
  assert.ok(before.length);
  c.ctx.props_().setProperty('ROLL', 'pending');
  notes.p.text = note(plan('Pie', 'Fish', 'Curry'));
  c.run(); assert.deepEqual(c.cal.events.map(at), before);
  c.ctx.props_().deleteProperty('ROLL');
  c.run(); assert.notDeepEqual(c.cal.events.map(at), before);
});

async function rolloverFixture() {
  const w = world();
  w.obsidian.add('Dinner Weeks.md', 'L', D.WEEKS.replace('start:', 'start: 2026-12-25'));
  const s = await w.browser();
  const steps = [{ doc: 'weeks', do: 'plan', day: '2026-12-25', to: 'Lasagna' },
    { doc: 'weeks', do: 'start', from: '2026-12-25', date: '2026-12-28' }];
  const next = { was: readPlan(s.view().plan), rows: ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(day => ({ day, name: day === 'Mon' ? 'Fish' : '' })) };
  return { w, s, move: () => s.rollWeek(steps, next) };
}

test('either interrupted week write recovers on a fresh device', async () => {
  for (const kind of ['weeks', 'plan']) {
    const { w, s, move } = await rolloverFixture();
    w.server.stopAt = s.file(kind).id;
    assert.equal(await move(), false);
    assert.ok(w.props.ROLL);
    const other = await w.browser();
    assert.equal(w.props.ROLL, '');
    if (kind === 'weeks') {
      assert.equal(D.readWeeks(other.view().weeks).start, '2026-12-25');
      assert.equal(await move(), true);
    }
    await other.sync();
    assert.equal(D.readWeeks(other.view().weeks).start, '2026-12-28');
    assert.equal(D.readWeeks(other.view().weeks).days.get('2026-12-25').name, 'Lasagna');
    assert.equal(readPlan(other.view().plan)[0].name, 'Fish');
  }
});

test('external edit during incomplete rollover pauses recovery instead of overwriting', async () => {
  const { w, s, move } = await rolloverFixture();
  w.server.stopAt = s.file('plan').id;
  await move();
  w.obsidian.edit('Dinner Plan', t => t + ' external');
  await assert.rejects(s.sync(), /paused/);
  assert.ok(w.props.ROLL);
  assert.match(w.obsidian.text('Dinner Plan'), /external$/);
});

test('lost week response, stale second client and restoring a matched pair', async () => {
  const { w, s, move } = await rolloverFixture();
  const original = { plan: s.file('plan'), weeks: s.file('weeks') };
  w.server.lose = 1;
  assert.equal(await move(), false);
  assert.equal(await move(), false);
  assert.equal(readPlan(s.view().plan)[0].name, 'Fish');
  assert.equal(await s.rollWeek([], null, original), true);
  assert.equal(w.obsidian.text('Dinner Plan'), original.plan.text);
  assert.equal(w.obsidian.text('Dinner Weeks'), original.weeks.text);
});
