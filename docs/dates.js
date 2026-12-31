// Dates for the dinner plan: later weeks can be planned while this one runs, and past weeks are kept.
//
// The Dinner Plan note names days, and the vault's scripts and the phone widget find a row by that name, so it stays as it is.
// The note "Dinner Weeks" holds the rest: `start`, the date of the first row of the Dinner Plan, and a table with one row
// per date for the weeks after it and before it. Its Cooked column says yes, no, or nothing while nobody has said. A day of another week has its date as `day`, "2027-01-04".
import { cellName, getProp, lines, norm, eolOf, planTable, rebuild, setProp } from './vault.js';
import { history } from './vault-scripts.js';

export const WEEKS = `---
start:
---
# Dinner Weeks

Dinners by date, for the weeks before and after the one in Dinner Plan. The recipe website keeps this note, and rows can be changed by hand. "Cooked" is yes, no, or empty if it is not known. "start" is the date of the first day in Dinner Plan.

| Date | Dinner | Cooked |
| --- | --- | --- |
`;

export const BACK = 4; // how many weeks back a dinner can still be added
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
export const isDate = (s) => /^\d{4}-\d\d-\d\d$/.test(s);
const two = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
export const plus = (date, n) => new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10);
const apart = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const weekday = (date) => new Date(date).getUTCDay();
const say = (date, o) => new Date(date).toLocaleDateString('en-ZA', { timeZone: 'UTC', ...o });
export const spoken = (date) => say(date, { weekday: 'long' }) + ' ' + dayMonth(date, 'long');
export const dayMonth = (date, month = 'short') => Number(date.slice(8)) + ' ' + say(date, { month });
export const dayName = (day) => (isDate(day) ? DAYS[weekday(day)] : norm(day)); // "mon" for either kind of day
export const shortDay = (d) => { const date = d.date ?? (isDate(d.day) ? d.day : ''), name = dayName(d.day); return date ? name.charAt(0).toUpperCase() + name.slice(1, 3) + ' ' + Number(date.slice(8)) : d.day; };
export const gone = (d, today = iso(new Date())) => !!d.date && d.date < today;

// ---------- the note ----------

function weeksTable(all) {
  const t = planTable(all), at = t ? t.rows[0].cells.findIndex((c) => norm(c) === 'date') : -1;
  return at < 0 ? null : { ...t, at, done: t.rows[0].cells.findIndex((c) => norm(c) === 'cooked') };
}

export function readWeeks(text) { // { start, days: Map(date -> { name, cooked, said: 'yes', 'no' or '' }) }
  const start = String(getProp(text, 'start')), t = weeksTable(lines(text)), days = new Map();
  for (const r of t?.rows.slice(2) ?? []) {
    const name = cellName(r.cells[t.col] ?? '');
    const said = ['yes', 'no'].find((s) => s === norm(r.cells[t.done])) ?? '';
    if (name && isDate(r.cells[t.at])) days.set(r.cells[t.at], { name, cooked: said === 'yes', said });
  }
  return { start: isDate(start) ? start : '', days };
}

// Plans one date: { text } or { refused: what it holds now }. Without `from` it is written whatever is there. '' takes the row out
export function setDate(text, { day, from, to, link, cooked, said = cooked ? 'yes' : '' }) {
  if (!weeksTable(lines(text))) text = text.trimEnd() + '\n\n' + WEEKS.split('\n').slice(-4).join('\n');
  const all = lines(text), t = weeksTable(all), row = t.rows.slice(2).find((r) => r.cells[t.at] === day), now = row ? cellName(row.cells[t.col] ?? '') : '';
  if (from !== undefined) {
    if (norm(now) === norm(to)) return { text };
    if (norm(now) !== norm(from)) return { refused: now };
  }
  const first = t.rows[0].line, count = t.rows.length, name = to.replace(/[|\r\n]/g, ' ').trim();
  t.rows = t.rows.filter((r) => r !== row);
  if (name) {
    const cells = row?.cells ?? Array(t.rows[0].cells.length).fill('');
    cells[t.at] = day; cells[t.col] = link ? '[[' + name + ']]' : name;
    if (t.done >= 0) cells[t.done] = said;
    const next = t.rows.findIndex((r, i) => i > 1 && r.cells[t.at] > day);
    t.rows.splice(next < 0 ? t.rows.length : next, 0, { cells });
  }
  all.splice(first, count, ...rebuild(t));
  return { text: all.join(eolOf(text)) };
}

export function applyWeeks(op, text) {
  if (op.do === 'start') return { text: readWeeks(text).start === op.from ? setProp(text, 'start', op.date) : text }; // another device may have been first
  if (op.do === 'prop') return { text: setProp(text, op.key, op.value ?? undefined) };
  const steps = op.do === 'swap' ? [{ day: op.day, from: op.from, to: op.to, link: op.toLink }, { day: op.day2, from: op.to, to: op.from, link: op.fromLink }] : [op];
  if (op.do === 'swap') {
    const { days } = readWeeks(text), now = steps.map((s) => norm(days.get(s.day)?.name));
    if (now[0] === norm(op.to) && now[1] === norm(op.from)) return { text };
  }
  for (const s of steps) {
    const r = setDate(text, s);
    if (r.text === undefined) return { refused: `${spoken(s.day)} was changed somewhere else${r.refused ? ' to ' + r.refused : ''}, so ${s.to ? s.to + ' was not planned' : 'it was not cleared'}.` };
    text = r.text;
  }
  return { text };
}

// ---------- which date is which ----------

const latest = (day, today) => plus(today, -((weekday(today) - DAYS.indexOf(day) + 7) % 7));

export function rowDates(days, start, today = iso(new Date())) { // a date for each row of the Dinner Plan, or nulls if a row is not a weekday
  const names = days.map((d) => norm(d.day).slice(0, 3));
  if (!names.length || names.some((n) => !DAYS.includes(n))) return days.map(() => null);
  let at = start && DAYS[weekday(start)] === names[0] ? start : latest(names[0], today);
  return names.map((n, i) => { if (i) do at = plus(at, 1); while (DAYS[weekday(at)] !== n); return at; });
}

// Week 0 is the Dinner Plan. 1 is the seven days after it, -1 the seven before
export function daysOf(k, { plan, weeks, cooked = [], today }) {
  const dates = rowDates(plan, weeks.start, today);
  if (!k) return plan.map((d, i) => ({ ...d, ...(dates[i] && { date: dates[i] }) }));
  if (!dates[0]) return [];
  const first = k > 0 ? plus(dates.at(-1), 1 + 7 * (k - 1)) : plus(dates[0], 7 * k);
  return Array.from({ length: 7 }, (_, i) => plus(first, i)).flatMap((date) => {
    const kept = weeks.days.get(date), made = k < 0 ? cooked.filter((c) => c.day === date) : []; // what was cooked, and then what was planned but is not known to be cooked
    if (made.length) return [...made.map((c) => ({ day: date, date, name: c.name, cooked: true })), ...(kept && !kept.cooked && !made.some((c) => norm(c.name) === norm(kept.name)) ? [{ day: date, date, name: kept.name, cooked: false }] : [])];
    return [{ day: date, date, name: kept?.name ?? '', ...(k < 0 && { cooked: !!kept?.cooked }) }];
  });
}

// The Dinner Plan holds one week, Monday to Sunday, and it is the week of today: { start, rows: the new table, was: the old one, old: its days that leave it }.
// null if that is what it holds. A note from before weeks began on Monday is put right the same way, and so is one that is ahead of today.
// Every dinner keeps its date. One nobody ticked is kept with nothing in its Cooked column, so it can still be asked about
const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export function roll({ plan, weeks, cooked = [], today = iso(new Date()) }) {
  const was = daysOf(0, { plan, weeks, today }), start = latest('mon', today);
  if (!was[0]?.date) return null;
  const rows = WEEK.map((day, i) => {
    const date = plus(start, i), d = was.find((x) => x.date === date), note = weeks.days.get(date);
    return { day, date, name: d ? d.name : note && !note.said ? note.name : '' }; // a day on the plan counts as the plan has it, and one that was answered is empty there
  });
  if (was.length === 7 && was.every((d, i) => d.date === rows[i].date)) return null;
  const old = was.filter((d) => !rows.some((r) => r.date === d.date)).flatMap((d) => {
    const note = weeks.days.get(d.date), same = norm(note?.name) === norm(d.name);
    if (!d.name) return note && !note.said ? [{ date: d.date, name: '', said: '' }] : []; // left over from before it was on the plan
    return [{ date: d.date, name: d.name, said: cooked.some((c) => c.day === d.date && norm(c.name) === norm(d.name)) ? 'yes' : same ? note.said : '' }];
  });
  return { start, rows, was: was.map(({ day, name }) => ({ day, name })), old };
}

// The rows that the note still has for the days that are on the Dinner Plan now. The plan is what counts for those days, so they
// only mislead whoever reads the note. One that was answered with yes or no is a record and stays
export function leftovers({ plan, weeks, today = iso(new Date()) }) {
  return daysOf(0, { plan, weeks, today }).flatMap((d) => { const note = d.date && weeks.days.get(d.date); return note && !note.said ? [{ date: d.date, name: note.name }] : []; });
}

// ---------- on the page ----------

export function dated({ isSide, $, esc, store, plan0, veil, recipe, acts, forms, redrawPlan, toast }) { // plan0 is the note as it is, and `veil` is what this person sees of it, from surprise.js
  let at = 0, read = {};
  const noted = () => { const text = store.view().weeks; if (read.text !== text) read = { text, ...readWeeks(text) }; return read; };
  const weeks = () => { const w = noted(); return veil ? { ...w, days: new Map([...w.days].map(([date, d]) => [date, { ...d, name: veil.name(date, d.name) }])) } : w; };
  const cooked = () => history.read(store.view().history);
  const days = (k = at) => { const list = daysOf(k, { plan: plan0(), weeks: weeks(), cooked: k < 0 ? cooked().filter((c) => !isSide(c.day, c.name)) : [] }); return veil ? list.map((d) => veil.show(d, k ? noted().days.get(d.date)?.name : d.name)) : list; };
  const known = () => !!days(0)[0]?.date;
  const range = (k) => { const d = days(k); return d.length ? `${dayMonth(d[0].date)} to ${dayMonth(d.at(-1).date)}` : ''; };
  const title = (k) => (k === 0 ? 'This week' : k === 1 ? 'Next week' : k === -1 ? 'Last week' : k > 0 ? `In ${k} weeks` : `${-k} weeks ago`);
  const oldest = () => { const all = [...weeks().days.keys(), ...cooked().map((c) => c.day)].sort(), first = days(0)[0].date; return all[0] < first ? Math.ceil(apart(all[0], first) / 7) : 0; };

  function nav() {
    if (!known()) return '';
    const go = (k, sign, label, off) => `<button type="button" class="btn" data-act="week" data-to="${k}" aria-label="${label}"${off ? ' disabled' : ''}>${sign}</button>`;
    return `${go(at - 1, '‹', 'Week before', -at >= Math.max(BACK, oldest()))}<div class="which" role="status"><b>${title(at)}</b><small>${range(at)}</small></div>${go(at + 1, '›', 'Week after', at >= 4)}<button type="button" class="btn back" data-act="week" data-to="0" title="Back to this week"${at ? '' : ' disabled'}>Today</button>`;
  }
  const pick = () => (known() ? `<div class="seg" role="group" aria-label="Week">${[0, 1].map((k) => `<button type="button" data-act="shop-week" data-to="${k}" aria-pressed="${Math.max(0, at) === k}">${title(k)}</button>`).join('')}</div>` : '');

  const move = (k) => { at = k; $('#toasts').replaceChildren(); }; // an Undo is about the week that was in view
  acts.week = (b) => { move(Number(b.dataset.to)); redrawPlan(null); };
  acts['shop-week'] = (b) => { move(Number(b.dataset.to)); redrawPlan(); };

  // Puts the week of today in the Dinner Plan, once a week has ended. The server checks both versions and journals the two writes.
  // Without a start date the days are a guess that moves along with today, so that is written down too
  async function begin() {
    if (!store.connected || !store.s.synced || !store.knows('weeks') || !known() || $('#sheet').open) return;
    const from = weeks().start, next = roll({ plan: plan0(), weeks: noted(), cooked: cooked() });
    if (!next) {
      if (from !== days(0)[0].date) store.add({ doc: 'weeks', do: 'start', from, date: days(0)[0].date });
      else if (!store.waiting) store.add(...leftovers({ plan: plan0(), weeks: noted() }).map((d) => ({ doc: 'weeks', do: 'plan', day: d.date, from: d.name, to: '', tidy: true }))); // only once the plan with these dinners is saved
      return;
    }
    const steps = next.old.map(d => ({ doc: 'weeks', do: 'plan', day: d.date, to: d.name, link: !!recipe(d.name), said: d.said }));
    steps.push({ doc: 'weeks', do: 'start', from, date: next.start });
    const moved = await store.rollWeek(steps, { was: next.was, rows: next.rows.map(({ day, name }) => ({ day, name, link: !!recipe(name) })) });
    if (!moved) return false;
    at = 0; redrawPlan(null);
    if (next.old.some((d) => d.name && d.date < next.start)) toast('A new week has started. The dinners of the last one are under Last week.', null, 7000);
  }

  // ---------- the calendar, which the script fills in (backend/Calendar.gs) ----------

  function settings() {
    if (!store.knows('weeks')) return '';
    const text = store.view().weeks, get = (k, d) => getProp(text, k) || d, on = (k) => (norm(get(k, 'on')) === 'off' ? '' : ' checked');
    return `<section><h3>Google Calendar</h3><p class="muted">Dinners go in a calendar of their own, called Dinners, within ten minutes of a change.</p><form data-form="calendar">
      <label class="check"><input type="checkbox" name="calendar"${on('calendar')}><span>Put dinners in the calendar</span></label>
      <label><span>Dinner is at</span><input class="field" type="time" name="dinner time" value="${esc(get('dinner time', '18:30'))}" required><small>The reminder to start cooking comes 10 minutes before the recipe needs you.</small></label>
      <label class="check"><input type="checkbox" name="defrost"${on('defrost')}><span>Remind me to defrost</span></label>
      <label><span>The evening before, at</span><input class="field" type="time" name="defrost time" value="${esc(get('defrost time', '20:00'))}" required></label>
      <div><button class="btn">Save</button></div></form></section>`;
  }
  forms.calendar = (f, d) => {
    const text = store.view().weeks, want = { calendar: d.get('calendar') ? 'on' : 'off', 'dinner time': d.get('dinner time'), defrost: d.get('defrost') ? 'on' : 'off', 'defrost time': d.get('defrost time') };
    const ops = Object.entries(want).filter(([k, v]) => getProp(text, k) !== v).map(([key, value]) => ({ doc: 'weeks', do: 'prop', key, value }));
    if (ops.length) store.add(...ops);
  };

  const name = () => { const t = title(at); return known() ? `${t.charAt(0).toLowerCase() + t.slice(1)}, ${range(at)},` : 'this week'; };

  return { name, days, weeks, raw: () => ({ plan: plan0(), weeks: noted() }), cooked, nav, pick, begin, settings, get at() { return at; } };
}
