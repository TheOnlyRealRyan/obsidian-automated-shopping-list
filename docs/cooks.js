// What the cooking history says about each cook besides its date: the scores, the minutes and what to change next time.
// They are extra columns in the table of the note "Cooking History", made with the first value, so Obsidian and the
// planner there go on reading and adding rows as before. Also works out the badges, the passport and the monthly report.
// Pure text and numbers: no page, no network.
//
//   | Cooked           | Recipe      | Rating        | Minutes | Next time     | Photo                      |
//   | 2026-12-26 18:30 | [[Lasagna]] | Ryan 4, Sam 5 | 95      | Less nutmeg   | [[Lasagna 2026-12-26.jpg]] |
// A score without a name belongs to the household.
import { history } from './vault-scripts.js';
import { norm } from './vault.js';

const two = (n) => String(n).padStart(2, '0');
export const dayOf = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const number = (day) => { const [y, m, d] = day.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000; };
const dayAt = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
const weekOf = (day) => Math.floor((number(day) + 3) / 7); // weeks start on Monday
export const at = (x) => (x.day + ' ' + x.time).trim();

// ---------- the table ----------

const COLUMNS = { ratings: 'Rating', minutes: 'Minutes', next: 'Next time', photo: 'Photo' };
const cellsOf = (l) => (/^\s*\|/.test(l ?? '') ? l.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '').split(/(?<!\\)\|/).map((c) => c.trim()) : null);
const person = (s) => String(s ?? '').replace(/[|,\r\n]/g, ' ').replace(/\s+/g, ' ').trim();

function table(lines) {
  for (let i = 0; i < lines.length; i++) {
    const head = cellsOf(lines[i]), rule = cellsOf(lines[i + 1]);
    if (!head || !rule || !rule.every((c) => /^:?-+:?$/.test(c))) continue;
    const col = (name) => head.findIndex((c) => norm(c) === norm(name)), cooked = col('Cooked'), recipe = col('Recipe');
    if (cooked < 0 || recipe < 0) continue;
    const rows = [];
    for (let n = i + 2, c; (c = cellsOf(lines[n])); n++) {
      const when = history.split(c[cooked]), cell = c[recipe] ?? '', name = cell.match(/\[\[([^\]|\\#]+)/)?.[1].trim().split('/').pop() ?? cell;
      rows.push({ cells: c, when, name });
    }
    return { from: i, head, rule, rows, col };
  }
  return null;
}

const readRatings = (cell) => String(cell ?? '').split(',').map((p) => p.trim().match(/^(.*?)\s*(\d(?:\.\d+)?)(?:\s*\/\s*5)?$/)).filter((m) => m && m[2] >= 1 && m[2] <= 5).map((m) => ({ who: m[1].trim(), n: Number(m[2]) }));
const writeRatings = (list) => list.map((r) => `${person(r.who)} ${r.n}`.trim()).join(', ');

export function readCooks(text) { // [{ name, day, time, ratings: [{ who, n }], score, minutes, next, photo }], oldest first
  const t = table(text.split(/\r?\n/));
  if (!t) return [];
  const [ratings, minutes, next, photo] = Object.values(COLUMNS).map(t.col);
  return t.rows.filter((r) => r.when && r.name).map(({ cells, when, name }) => {
    const list = readRatings(cells[ratings]), min = Number(String(cells[minutes] ?? '').match(/^\d+/)?.[0]);
    return { name, ...when, ratings: list, score: list.length ? list.reduce((n, r) => n + r.n, 0) / list.length : null, minutes: min > 0 ? min : null, next: (cells[next] ?? '').replace(/<br\s*\/?>/gi, '\n').replace(/\\\|/g, '|'), photo: (cells[photo] ?? '').match(/\[\[([^\]|\\]+)/)?.[1].trim() ?? '' };
  }).sort((a, b) => (at(a) < at(b) ? -1 : at(a) > at(b) ? 1 : 0));
}

// Changes only what is given. `rating` is one person's (0 takes it away), `ratings` replaces everyone's
export function setCook(text, { name, at: when, who = '', rating, ratings, minutes, next, photo }) {
  const lines = text.split(/\r?\n/), t = table(lines), day = history.split(when);
  const row = day && t?.rows.find((r) => r.when && norm(r.name) === norm(name) && r.when.day === day.day && r.when.time === day.time);
  if (!row) return text;
  const put = {};
  if (ratings) put.ratings = writeRatings(ratings);
  if (rating !== undefined) {
    const list = readRatings(row.cells[t.col(COLUMNS.ratings)]), mine = list.find((r) => norm(r.who) === norm(person(who)));
    if (mine) mine.n = rating; else list.push({ who: person(who), n: rating });
    put.ratings = writeRatings(list.filter((r) => r.n));
  }
  if (minutes !== undefined) put.minutes = minutes ? String(minutes) : '';
  if (next !== undefined) put.next = String(next).trim().replace(/\s*\r?\n\s*/g, '<br>').replace(/\\?\|/g, '\\|');
  if (photo !== undefined) put.photo = photo ? `[[${String(photo).replace(/[[\]|\r\n]/g, '')}]]` : '';
  let changed = false;
  for (const k in put) {
    let c = t.col(COLUMNS[k]);
    if (c < 0 && !put[k]) continue;
    if (c < 0) { c = t.head.push(COLUMNS[k]) - 1; while (t.rule.length < t.head.length) t.rule.push('---'); }
    while (row.cells.length <= c) row.cells.push('');
    if (row.cells[c] !== put[k]) { row.cells[c] = put[k]; changed = true; }
  }
  if (!changed) return text;
  const line = (c) => '| ' + Array.from({ length: Math.max(t.head.length, c.length) }, (_, i) => c[i] ?? '').join(' | ') + ' |';
  lines.splice(t.from, t.rows.length + 2, line(t.head), line(t.rule), ...t.rows.map((r) => line(r.cells)));
  return lines.join(text.includes('\r\n') ? '\r\n' : '\n');
}

// ---------- what the rows add up to ----------
// `book` answers for a recipe by its name: { r, goal }, with goal the minutes the recipe itself gives. `parts` are the
// types that are not a dinner on their own, so a spice mix does not keep a streak going.

export const bookOf = (recipes, goalOf = (r) => r.minutes) => { const by = new Map(recipes.map((r) => [norm(r.name), { r, goal: goalOf(r) }])); return (name) => by.get(norm(name)) ?? { goal: null }; };
export const dinnersOf = (rows, book, parts) => rows.filter((x) => !book(x.name).r?.types.some((t) => parts.includes(t)));
const beat = (x, book) => x.minutes && book(x.name).goal && x.minutes < book(x.name).goal;
export const best = (rows, name) => rows.filter((x) => norm(x.name) === norm(name) && x.minutes).reduce((a, x) => (!a || x.minutes < a.minutes ? x : a), null);

// How long each dinner takes here: the average of its last three times on the clock, in whole minutes, by its name in lower case
export function ownTimes(rows) {
  const by = new Map();
  for (const x of rows) if (x.minutes) by.set(norm(x.name), [...(by.get(norm(x.name)) ?? []), x.minutes].slice(-3));
  return new Map([...by].map(([k, list]) => [k, Math.round(list.reduce((a, b) => a + b, 0) / list.length)]));
}

function runs(list) { // numbers in order -> the longest row without a gap, and the one that is at its end
  let top = 0, now = 0, last = null;
  for (const n of [...new Set(list)].sort((a, b) => a - b)) { now = n - 1 === last ? now + 1 : 1; last = n; top = Math.max(top, now); }
  return { top, now, last };
}

const WEEKLY = 3; // dinners that make a week count for the streak of weeks
function weeks(dinners) { // week -> its days with a dinner, in order
  const by = new Map();
  for (const x of dinners) { const w = weekOf(x.day); if (!by.has(w)) by.set(w, new Set()); by.get(w).add(x.day); }
  return by;
}

export function streaks(dinners, today) { // yesterday, or last week, still keeps a streak alive
  const d = runs(dinners.map((x) => number(x.day))), w = runs([...weeks(dinners)].filter(([, days]) => days.size >= WEEKLY).map(([n]) => n));
  return { days: number(today) - d.last <= 1 ? d.now : 0, bestDays: d.top, weeks: weekOf(today) - w.last <= 1 ? w.now : 0, bestWeeks: w.top };
}

export function firsts(rows) { // the first recorded cook of each recipe
  const seen = new Set();
  return rows.filter((x) => !seen.has(norm(x.name)) && seen.add(norm(x.name)));
}

// Every badge with how far it is: { id, title, text, n, of, day }, where day is when it was earned, or ''
export function badges(rows, book, parts) {
  const dinners = dinnersOf(rows, book, parts), out = [];
  const add = (id, title, text, of, days) => out.push({ id, title, text, of, n: Math.min(of, days.length), day: days[of - 1] ?? '' }); // days: when each step was made
  const longest = (id, title, text, of, list, dayOfStep) => { // a row of steps without a gap; until it is earned it shows the longest so far
    let now = 0, last = null, top = 0, day = '';
    for (const n of [...new Set(list)].sort((a, b) => a - b)) { now = n - 1 === last ? now + 1 : 1; last = n; top = Math.max(top, now); if (now === of && !day) day = dayOfStep(n); }
    out.push({ id, title, text, of, n: Math.min(of, top), day });
  };
  const by = weeks(dinners), full = [...by.values()].map((s) => [...s].sort()), five = full.filter((d) => d.length >= 5).sort((a, b) => (a[0] < b[0] ? -1 : 1))[0];
  const tried = firsts(rows).map((x) => x.day), places = firsts(rows.filter((x) => book(x.name).r?.cuisine.trim()).map((x) => ({ ...x, name: book(x.name).r.cuisine }))).map((x) => x.day);
  const all = dinners.map((x) => x.day), scored = rows.filter((x) => x.ratings?.length).map((x) => x.day), wins = rows.filter((x) => beat(x, book)).map((x) => x.day);
  add('first', 'First attempt', 'Cook a recipe for the first time', 1, tried);
  out.push({ id: 'week5', title: 'Full house', text: 'Five home-cooked dinners in one week', of: 5, n: Math.min(5, Math.max(0, ...full.map((d) => d.length))), day: five?.[4] ?? '' });
  longest('days3', 'Hat-trick', 'Cook three days in a row', 3, dinners.map((x) => number(x.day)), dayAt);
  longest('days7', 'Seven straight', 'Cook seven days in a row', 7, dinners.map((x) => number(x.day)), dayAt);
  longest('weeks4', 'Steady month', `Four weeks in a row with ${WEEKLY} or more dinners`, 4, [...by].filter(([, d]) => d.size >= WEEKLY).map(([w]) => w), (w) => [...by.get(w)].sort()[WEEKLY - 1]);
  add('new10', 'Explorer', 'Cook ten different recipes', 10, tried);
  add('new30', 'Cover to cover', 'Cook thirty different recipes', 30, tried);
  add('all25', 'Regular', 'Cook 25 dinners', 25, all);
  add('all100', 'Centurion', 'Cook 100 dinners', 100, all);
  add('place5', 'Traveller', 'Collect five cuisines', 5, places);
  add('place10', 'World tour', 'Collect ten cuisines', 10, places);
  add('clock1', 'Beat the clock', 'Finish faster than the recipe says', 1, wins);
  add('clock10', 'Speed cook', 'Beat the clock ten times', 10, wins);
  add('score10', 'Food critic', 'Score ten dinners', 10, scored);
  const back = [], last = new Map();
  for (const x of dinners) { const k = norm(x.name); if (last.has(k) && number(x.day) - number(last.get(k)) >= 180) back.push(x.day); last.set(k, x.day); }
  add('back', 'Welcome back', 'Cook something you had not made for six months', 1, back);
  return out;
}

export function passport(rows, recipes) { // each cuisine in the book: { label, n, day, name, of }, the stamped ones first, in the order they came
  const by = new Map();
  for (const r of recipes) if (r.cuisine.trim()) { const k = norm(r.cuisine); if (!by.has(k)) by.set(k, { key: k, label: r.cuisine.trim(), of: 0, n: 0, day: '', name: '' }); by.get(k).of++; }
  const place = new Map(recipes.map((r) => [norm(r.name), norm(r.cuisine)]));
  for (const x of rows) { const p = by.get(place.get(norm(x.name))); if (p) { if (!p.n++) Object.assign(p, { day: x.day, name: x.name }); } }
  return [...by.values()].sort((a, b) => !a.n - !b.n || (a.n ? a.day.localeCompare(b.day) : 0) || a.label.localeCompare(b.label));
}

// What was cooked on this date in an earlier year, or up to three days from it: the closest date, then the latest year
export function onThisDay(dinners, today) {
  const near = [];
  for (const x of dinners) {
    const years = Number(today.slice(0, 4)) - Number(x.day.slice(0, 4));
    for (const y of [years, years - 1, years + 1]) { // around New Year the day is in the year next door
      if (y < 1) continue;
      const [, m, d] = today.split('-').map(Number), off = number(x.day) - Date.UTC(Number(today.slice(0, 4)) - y, m - 1, d) / 86400000;
      if (Math.abs(off) <= 3) near.push({ ...x, years: y, off });
    }
  }
  return near.sort((a, b) => Math.abs(a.off) - Math.abs(b.off) || a.years - b.years)[0] ?? null;
}

// ---------- the monthly report ----------

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthName = (m) => `${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;
const monthBefore = (m) => (m.endsWith('-01') ? `${Number(m.slice(0, 4)) - 1}-12` : m.slice(0, 5) + two(Number(m.slice(5)) - 1));
export const monthsOf = (rows) => [...new Set(rows.map((x) => x.day.slice(0, 7)))].sort().reverse();
export function reportMonth(rows, today) { // in the first week of a month the one that just ended is the one to read
  const list = monthsOf(rows), before = monthBefore(today.slice(0, 7));
  return Number(today.slice(8)) <= 7 && list.includes(before) ? before : list[0] ?? today.slice(0, 7);
}

const most = (rows, keyOf) => { // [{ label, n }] by how often, a tie going to the latest
  const by = new Map();
  for (const x of rows) { const label = keyOf(x); if (!label) continue; const k = norm(label), v = by.get(k) ?? { label, n: 0 }; v.n++; v.last = at(x); by.set(k, v); }
  return [...by.values()].sort((a, b) => b.n - a.n || b.last.localeCompare(a.last));
};

export function report(rows, recipes, month, today, { parts, goalOf }) {
  const book = bookOf(recipes, goalOf), upTo = rows.filter((x) => x.day.slice(0, 7) <= month), mine = upTo.filter((x) => x.day.startsWith(month));
  const dinners = dinnersOf(mine, book, parts), before = dinnersOf(rows.filter((x) => x.day.startsWith(monthBefore(month))), book, parts);
  const [y, m] = month.split('-').map(Number), over = month < today.slice(0, 7), end = over ? `${month}-${two(new Date(y, m, 0).getDate())}` : today;
  const known = rows.some((x) => x.day.slice(0, 7) < month); // without an earlier month there is nothing to compare with
  const last = new Map(); for (const x of dinnersOf(upTo, book, parts)) if (book(x.name).r) last.set(norm(x.name), x);
  const wait = [...last.values()].map((x) => ({ name: x.name, day: x.day, days: number(end) - number(x.day) })).filter((x) => x.days >= 30).sort((a, b) => b.days - a.days);
  const scored = mine.filter((x) => x.score !== null && x.score !== undefined).sort((a, b) => b.score - a.score || (at(a) < at(b) ? 1 : -1));
  const wins = mine.filter((x) => beat(x, book)).map((x) => ({ ...x, by: book(x.name).goal - x.minutes })).sort((a, b) => b.by - a.by);
  const untried = recipes.filter((r) => !last.has(norm(r.name)) && !r.types.some((t) => parts.includes(t)));
  return {
    month, over, end, total: dinners.length, diff: known ? dinners.length - before.length : null, different: new Set(dinners.map((x) => norm(x.name))).size,
    top: most(dinners, (x) => x.name), cuisines: most(mine, (x) => book(x.name).r?.cuisine.trim()), wait, untried,
    score: scored.length ? scored.reduce((n, x) => n + x.score, 0) / scored.length : null, scored, wins,
    tried: firsts(upTo).filter((x) => x.day.startsWith(month)), streak: runs(dinners.map((x) => number(x.day))).top,
    badges: badges(upTo, book, parts).filter((b) => b.day.startsWith(month)), notes: mine.filter((x) => x.next),
  };
}

const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : n + ' times'), num = (n) => String(Math.round(n * 10) / 10);
export const howLong = (days) => (days < 60 ? days + ' days' : days < 730 ? Math.floor(days / 30.4) + ' months' : Math.floor(days / 365) + ' years');

// The report as a story: [{ over, big, text, rows }]. The last slide has the whole month on it
export function slides(r) {
  const out = [], title = monthName(r.month), top = r.top[0], wait = r.wait[0], many = (n, one) => `${n} ${n === 1 ? one : one + 's'}`;
  const change = r.diff === null ? '' : r.diff === 0 ? 'The same as the month before' : `${Math.abs(r.diff)} ${r.diff > 0 ? 'more' : 'fewer'} than the month before`;
  out.push({ over: title, big: many(r.total, 'dinner'), text: ['cooked at home' + (r.over ? '' : ' so far'), change].filter(Boolean).join('\n') });
  if (top) out.push({ over: 'Top dish', big: top.label, text: 'Cooked ' + times(top.n) });
  if (r.scored[0] && r.scored[0].name !== top?.label) out.push({ over: 'Best score', big: r.scored[0].name, text: `${num(r.scored[0].score)} out of 5` });
  if (r.cuisines.length > 1) out.push({ over: 'Around the world', big: many(r.cuisines.length, 'cuisine'), rows: r.cuisines.slice(0, 5).map((c) => [c.label, String(c.n)]) });
  if (r.wins[0]) out.push({ over: 'Beat the clock', big: many(r.wins[0].by, 'minute') + ' faster', text: r.wins[0].name + ' in ' + r.wins[0].minutes + ' min' });
  if (wait) out.push({ over: 'Longest neglected', big: wait.name, text: `Last cooked ${howLong(wait.days)} ago` });
  else if (r.untried[0]) out.push({ over: 'Still to try', big: r.untried[0].name, text: r.untried.length > 1 ? `and ${many(r.untried.length - 1, 'other recipe')} not cooked yet` : 'The last one not cooked yet' });
  out.push({ over: 'The month in short', big: title, rows: [['Dinners', String(r.total)], ['Different dishes', String(r.different)], ['Top dish', top?.label ?? 'None'], ...(r.score === null ? [] : [['Average score', num(r.score) + ' of 5']]), ['Best streak', many(r.streak, 'day')], ...(r.badges.length ? [['Badges earned', String(r.badges.length)]] : []), ...(wait ? [['Longest neglected', wait.name]] : [])] });
  return out;
}
