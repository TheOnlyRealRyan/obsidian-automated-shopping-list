// The people who share the plan, and what each would like to eat: the note "Dinner People". Pure text in, text out.
//
//   ## People     one name per bullet
//   ## Votes      "[[Lasagna]]: Ryan yes 2026-12-27"
//   ## Matches    "[[Lasagna]]: 2026-12-27", the dinners everyone said yes to
import { norm, readPlan, setPlan } from './vault.js';
import { gone, rowDates } from './dates.js';

export const PEOPLE = '# Dinner people\n\n## People\n\n## Votes\n\n## Matches\n';
export const LASTS = 14; // days a vote or a match counts, so that a no is a "not now"

const BULLET = /^\s*[-*+]\s+(.*\S)\s*$/;
const DATE = '(\\d{4}-\\d{2}-\\d{2})';
const VOTE = new RegExp(`^\\[\\[([^\\]|#]+)[^\\]]*\\]\\]:\\s+(.+)\\s+(yes|no)\\s+${DATE}$`, 'i');
const MATCH = new RegExp(`^\\[\\[([^\\]|#]+)[^\\]]*\\]\\]:\\s+${DATE}$`);
const baseName = (s) => s.split('/').pop().trim();

export const dayOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const lapsed = (at, today) => (Date.parse(today) - Date.parse(at)) / 86400000 >= LASTS;

export const cleanPerson = (s) => String(s ?? '').replace(/[[\]|#*`<>:\r\n]/g, '').replace(/\s+/g, ' ').trim().slice(0, 30);

function under(all, title) { // [first, end) of the lines under a heading, or null
  const start = all.findIndex((l) => /^#{1,6}\s/.test(l) && norm(l.replace(/^#+\s*/, '')) === norm(title));
  if (start < 0) return null;
  const end = all.findIndex((l, i) => i > start && /^#{1,6}\s/.test(l));
  return [start + 1, end < 0 ? all.length : end];
}
const bullets = (all, title) => { const s = under(all, title); return s ? all.slice(...s).map((l) => l.match(BULLET)?.[1]).filter(Boolean) : []; };

export function readPeople(text) { // { people: [name], votes: [{ name, who, yes, at }], matches: [{ name, at }] }
  const all = text.split(/\r?\n/);
  return {
    people: [...new Map(bullets(all, 'People').map(cleanPerson).filter(Boolean).map((n) => [norm(n), n])).values()],
    votes: bullets(all, 'Votes').map((l) => l.match(VOTE)).filter(Boolean).map((m) => ({ name: baseName(m[1]), who: m[2].trim(), yes: norm(m[3]) === 'yes', at: m[4] })),
    matches: bullets(all, 'Matches').map((l) => l.match(MATCH)).filter(Boolean).map((m) => ({ name: baseName(m[1]), at: m[2] })),
  };
}

function edit(text, title, drop, add) { // takes out the bullets that `drop` picks and puts one at the end of the section
  const all = text.split(/\r?\n/), eol = text.includes('\r\n') ? '\r\n' : '\n';
  let s = under(all, title);
  if (!s) {
    if (!add) return text;
    while (all.length && !all.at(-1).trim()) all.pop();
    all.push(...(all.length ? [''] : []), '## ' + title, '');
    s = [all.length - 1, all.length];
  }
  const kept = all.slice(...s).filter((l) => { const b = l.match(BULLET)?.[1]; return !b || !drop(b); });
  if (add) {
    let at = kept.findLastIndex((l) => BULLET.test(l)) + 1;
    if (!at) { while (kept.length && !kept.at(-1).trim()) kept.pop(); at = kept.length; if (!at) kept.push(''), at = 1; }
    kept.splice(at, 0, '- ' + add);
    if (kept.at(-1).trim()) kept.push('');
  }
  all.splice(s[0], s[1] - s[0], ...kept);
  return all.join(eol);
}

export function setPerson(text, { who, on }) { // someone who leaves takes their votes along
  const there = readPeople(text).people.some((p) => norm(p) === norm(who));
  if (on) return there ? text : edit(text, 'People', () => false, who);
  const out = edit(text, 'People', (b) => norm(cleanPerson(b)) === norm(who));
  return edit(out, 'Votes', (b) => norm(b.match(VOTE)?.[2]) === norm(who));
}

// One vote for each person and dinner. `yes` null takes it back. Votes that have lapsed go at the same time.
export function setVote(text, { who, name, yes, at }) {
  const old = (b) => { const m = b.match(VOTE); return !!m && ((norm(m[2]) === norm(who) && norm(baseName(m[1])) === norm(name)) || lapsed(m[4], at)); };
  return edit(text, 'Votes', old, yes === null ? '' : `[[${name}]]: ${who} ${yes ? 'yes' : 'no'} ${at}`);
}

export const clearVotes = (text, { who }) => edit(text, 'Votes', (b) => norm(b.match(VOTE)?.[2]) === norm(who));

export function agreed(text, today) { // the dinners that everyone said yes to, in the order they were settled
  const { people, votes } = readPeople(text), yes = new Map();
  if (people.length < 2) return [];
  for (const v of votes) {
    if (!v.yes || lapsed(v.at, today) || !people.some((p) => norm(p) === norm(v.who))) continue;
    const e = yes.get(norm(v.name)) ?? { name: v.name, who: new Set(), last: 0 };
    e.who.add(norm(v.who)); e.last = votes.indexOf(v); yes.set(norm(v.name), e);
  }
  return [...yes.values()].filter((e) => e.who.size === people.length).sort((a, b) => a.last - b.last).map((e) => e.name);
}

export function setMatch(text, { name, at }) { // from a vote by everyone to a match. Done already, or no longer so: nothing changes
  if (!agreed(text, at).some((n) => norm(n) === norm(name))) return text;
  const same = (re) => (b) => { const m = b.match(re); return !!m && norm(baseName(m[1])) === norm(name); };
  return edit(edit(text, 'Votes', same(VOTE)), 'Matches', same(MATCH), `[[${name}]]: ${at}`);
}

export const recent = (matches, today) => matches.filter((m) => !lapsed(m.at, today));

// Puts a dinner on the first free day of the newest plan that is not over; `start` is the date of its first row. Two devices that do this at once plan it once.
export function planFree(text, { name, start = '', today }) {
  const days = readPlan(text) ?? [];
  if (days.some((d) => norm(d.name) === norm(name))) return { text };
  const dates = rowDates(days, start, today), row = days.findIndex((d, i) => !d.name && !gone({ date: dates[i] }, today));
  return row < 0 ? { refused: `${name} is a match, but no day is free. It waits under Swipe to match.` }
    : setPlan(text, { row, day: days[row].day, from: '', to: name, link: true });
}
