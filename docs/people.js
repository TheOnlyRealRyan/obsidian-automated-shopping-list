// What each of the people who share the plan would like to eat: the note "Dinner People". Pure text in, text out.
//
//   ## Votes        "[[Lasagna]]: Ryan yes 2026-12-27"
//   ## Matches      "[[Lasagna]]: 2026-12-27", the dinners that both who swipe said yes to
//   ## Favourites   "[[Lasagna]]: Micaela, Abby"
//   ## Macros       "Micaela: on", who switched the macros on or off
//   ## Preferences  "Micaela: diet vegetarian; allergies gluten, milk; also allergic to kiwi; dislikes olives; asked 2026-12-30"
//   ## Budget       "Ryan and Micaela: R4000 a month", for dinners and takeaways, see budget.js
//   ## Surprises    "2027-01-02: Ryan, [[Lasagna]]", a dinner that the others see as "Surprise" until that evening, see surprise.js
//   ## Swaps        "Micaela, [[Lasagna]]: 250 g lasagne sheets => gluten-free lasagne sheets", an ingredient one person replaces for themselves. The recipe stays as it is

const norm = (s) => String(s ?? '').trim().toLowerCase(); // the same as in vault.js, which the sign-in screen does not wait for

export const MEMBERS = ['Ryan', 'Micaela', 'Abby', 'Leandre'];
export const MATCHERS = ['Ryan', 'Micaela']; // who swipe, and a match needs a yes from both
export const PLANNERS = { Abby: 'abby', Leandre: 'leandre' }; // who have a plan of their own, and what the kinds of their notes end in
const FIRST = [...MEMBERS];
// Who signed up on the site comes after them, as the script tells it: [{ name, slug }]. Each works like Abby, and has a password of their own.
// The lists above grow in place, so that everything that reads them has the newest
export function setPeople(list) {
  for (const p of MEMBERS.splice(FIRST.length)) delete PLANNERS[p];
  for (const { name, slug } of Array.isArray(list) ? list : []) if (name && /^[a-z0-9]+$/.test(slug) && !MEMBERS.some((p) => norm(p) === norm(name))) { MEMBERS.push(name); PLANNERS[name] = slug; }
}
export const hasOwnPassword = (who) => MEMBERS.includes(who); // everyone but a guest
export const GUEST = 'Guest';
export const users = () => [...MEMBERS, GUEST]; // the names on the sign-in screen
export const nameOf = (slug) => MEMBERS.find((p) => PLANNERS[p] === slug) ?? slug.charAt(0).toUpperCase() + slug.slice(1); // of "plan-abby": Abby
export const OWNER = MEMBERS[0]; // the vault is Ryan's, so his favourites are the `favourite` tag in the recipes, where Obsidian has them too
export const PEOPLE = '# Dinner people\n\n## Votes\n\n## Matches\n\n## Favourites\n';
export const LASTS = 14; // days a vote or a match counts, so that a no is a "not now"

const BULLET = /^\s*[-*+]\s+(.*\S)\s*$/;
const DATE = '(\\d{4}-\\d{2}-\\d{2})';
const VOTE = new RegExp(`^\\[\\[([^\\]|#]+)[^\\]]*\\]\\]:\\s+(.+)\\s+(yes|no)\\s+${DATE}$`, 'i');
const MATCH = new RegExp(`^\\[\\[([^\\]|#]+)[^\\]]*\\]\\]:\\s+${DATE}$`);
const LIKED = /^\[\[([^\]|#]+)[^\]]*\]\]:\s+(.+)$/;
const split = (s) => (s ?? '').split(',').map((x) => x.trim()).filter(Boolean);
const baseName = (s) => s.split('/').pop().trim();

export const dayOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const lapsed = (at, today) => (Date.parse(today) - Date.parse(at)) / 86400000 >= LASTS;

function under(all, title) { // [first, end) of the lines under a heading, or null
  const start = all.findIndex((l) => /^#{1,6}\s/.test(l) && norm(l.replace(/^#+\s*/, '')) === norm(title));
  if (start < 0) return null;
  const end = all.findIndex((l, i) => i > start && /^#{1,6}\s/.test(l));
  return [start + 1, end < 0 ? all.length : end];
}
const bullets = (all, title) => { const s = under(all, title); return s ? all.slice(...s).map((l) => l.match(BULLET)?.[1]).filter(Boolean) : []; };

export function readPeople(text) { // { votes: [{ name, who, yes, at }], matches: [{ name, at }], liked: [{ name, who: [] }] }
  const all = text.split(/\r?\n/);
  return {
    votes: bullets(all, 'Votes').map((l) => l.match(VOTE)).filter(Boolean).map((m) => ({ name: baseName(m[1]), who: m[2].trim(), yes: norm(m[3]) === 'yes', at: m[4] })),
    matches: bullets(all, 'Matches').map((l) => l.match(MATCH)).filter(Boolean).map((m) => ({ name: baseName(m[1]), at: m[2] })),
    liked: bullets(all, 'Favourites').map((l) => l.match(LIKED)).filter(Boolean).map((m) => ({ name: baseName(m[1]), who: split(m[2]) })),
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

export function setFavourite(text, { who, name, on }) {
  const mine = (n) => norm(n) === norm(who), was = readPeople(text).liked.find((l) => norm(l.name) === norm(name))?.who ?? [];
  if (was.some(mine) === on) return text;
  const now = on ? [...was, who] : was.filter((n) => !mine(n));
  return edit(text, 'Favourites', (b) => norm(baseName(b.match(LIKED)?.[1] ?? '')) === norm(name), now.length ? `[[${name}]]: ${now.join(', ')}` : '');
}

// One vote for each person and dinner. `yes` null takes it back. Votes that have lapsed go at the same time.
export function setVote(text, { who, name, yes, at }) {
  const old = (b) => { const m = b.match(VOTE); return !!m && ((norm(m[2]) === norm(who) && norm(baseName(m[1])) === norm(name)) || lapsed(m[4], at)); };
  return edit(text, 'Votes', old, yes === null ? '' : `[[${name}]]: ${who} ${yes ? 'yes' : 'no'} ${at}`);
}

// One person's votes, or everyone's when nobody is named. Every match goes too, as it stood on a yes from both
export const clearSwipes = (text, { who }) => edit(edit(text, 'Votes', (b) => VOTE.test(b) && (!who || norm(b.match(VOTE)[2]) === norm(who))), 'Matches', (b) => MATCH.test(b));

const SWITCH = /^(.+?):\s+(on|off)$/i;
export function saidMacros(text, who) { // what this person chose: true, false, or null when never asked
  const m = bullets(text.split(/\r?\n/), 'Macros').map((l) => l.match(SWITCH)).filter((x) => x && norm(x[1]) === norm(who)).at(-1);
  return m ? norm(m[2]) === 'on' : null;
}
// Whether the site shows this person the macros. Ryan has them until switched off, the others once switched on
export const wantsMacros = (text, who) => MEMBERS.includes(who) && (saidMacros(text, who) ?? who === OWNER);
export const setMacros = (text, { who, on }) => (saidMacros(text, who) === on ? text : edit(text, 'Macros', (b) => norm(b.match(SWITCH)?.[1] ?? '') === norm(who), `${who}: ${on ? 'on' : 'off'}`));

// Diet, allergies and dislikes. Someone without a line has not been asked yet: null
const PARTS = [['diet', 'diet'], ['allergies', 'allergies'], ['other', 'also allergic to'], ['dislikes', 'dislikes']], PREFERS = /^([^:]+):\s+(.*\basked \d{4}-\d{2}-\d{2})$/i;
const word = (s) => String(s).replace(/[;,\r\n[\]]/g, ' ').replace(/\s+/g, ' ').trim();
export function readPrefs(text, who) {
  const m = bullets(text.split(/\r?\n/), 'Preferences').map((l) => l.match(PREFERS)).filter((x) => x && norm(x[1]) === norm(who)).at(-1);
  if (!m) return null;
  const said = m[2].split(';').map((s) => s.trim());
  return { who, ...Object.fromEntries(PARTS.map(([k, lead]) => [k, split(said.find((s) => norm(s).startsWith(lead + ' '))?.slice(lead.length))])) };
}
export function setPrefs(text, { who, prefs, at }) {
  const said = PARTS.map(([k, lead]) => [lead, (prefs[k] ?? []).map(word).filter(Boolean)]).filter(([, l]) => l.length).map(([lead, l]) => `${lead} ${l.join(', ')}`);
  return edit(text, 'Preferences', (b) => norm(b.match(PREFERS)?.[1] ?? '') === norm(who), `${who}: ${[...said, 'asked ' + at].join('; ')}`);
}
const SWAP = /^([^,]+),\s*\[\[(.+?)\]\]:\s+(.*\S)\s+=>\s+(.+)$/;
const plain = (s) => String(s).replace(/=>/g, ' ').replace(/\s+/g, ' ').trim();
const kept = (s) => plain(String(s).replace(/[[\]]/g, ' ')); // with its commas: "500 g beef mince, 5% fat"
export const readSwaps = (text) => bullets(text.split(/\r?\n/), 'Swaps').map((l) => l.match(SWAP)).filter(Boolean).map((m) => ({ who: m[1].trim(), name: baseName(m[2]), line: m[3], to: m[4].trim() }));
export function setSwap(text, { who, name, line, to }) { // `line`: the ingredient as the recipe has it. Without `to` it is as in the recipe again
  const is = (b) => { const m = b.match(SWAP); return m && norm(m[1]) === norm(who) && norm(baseName(m[2])) === norm(name) && norm(m[3]) === norm(plain(line)); };
  return edit(text, 'Swaps', is, to && kept(to) ? `${who}, [[${name}]]: ${plain(line)} => ${kept(to)}` : '');
}
const BUDGET = /^.*:\s+R?\s*(\d+) a month$/i;
export const readBudget = (text) => Number(bullets(text.split(/\r?\n/), 'Budget').map((l) => l.replace(/(\d)[\s\u00a0](?=\d{3})/g, '$1').match(BUDGET)).filter(Boolean).at(-1)?.[1]) || null; // rand, or null without one
export const setBudget = (text, { rand }) => (readBudget(text) === (rand || null) ? text : edit(text, 'Budget', () => true, rand ? `${MATCHERS.join(' and ')}: R${rand} a month` : ''));
const HIDDEN = /^(\d{4}-\d{2}-\d{2}):\s+([^,]+),\s*\[\[(.+?)\]\]$/;
export const readSurprises = (text) => bullets(text.split(/\r?\n/), 'Surprises').map((l) => l.match(HIDDEN)).filter(Boolean).map((m) => ({ date: m[1], who: m[2].trim(), name: m[3].trim() }));
export function setSurprise(text, { date, who, name }) { // one for each date. Without a name it is taken out
  const now = readSurprises(text).filter((s) => s.date === date), to = word(name ?? '');
  if (!to ? !now.length : now.length === 1 && now[0].who === who && now[0].name === to) return text;
  return edit(text, 'Surprises', (b) => b.match(HIDDEN)?.[1] === date, to ? `${date}: ${who}, [[${to}]]` : '');
}
export const sameLine = (a, b) => norm(plain(a)) === norm(plain(b));

// Whose preferences a dish is held against: those who share the dinner plan look after each other, the others after themselves
export const eatersOf = (text, me) => (!me ? [] : MATCHERS.includes(me) ? [me, ...MATCHERS.filter((p) => p !== me)] : [me]).map((p) => readPrefs(text, p)).filter(Boolean);

export function agreed(text, today) { // the dinners that both said yes to, in the order they were settled
  const { votes } = readPeople(text), yes = new Map();
  for (const v of votes) {
    const who = MATCHERS.find((p) => norm(p) === norm(v.who));
    if (!v.yes || !who || lapsed(v.at, today)) continue;
    const e = yes.get(norm(v.name)) ?? { name: v.name, who: new Set(), last: 0 };
    e.who.add(who); e.last = votes.indexOf(v); yes.set(norm(v.name), e);
  }
  return [...yes.values()].filter((e) => e.who.size === MATCHERS.length).sort((a, b) => a.last - b.last).map((e) => e.name);
}

export function setMatch(text, { name, at }) { // from two votes to a match. Done already, or no longer so: nothing changes
  if (!agreed(text, at).some((n) => norm(n) === norm(name))) return text;
  const same = (re) => (b) => { const m = b.match(re); return !!m && norm(baseName(m[1])) === norm(name); };
  return edit(edit(text, 'Votes', same(VOTE)), 'Matches', same(MATCH), `[[${name}]]: ${at}`);
}

export const recent = (matches, today) => matches.filter((m) => !lapsed(m.at, today));
