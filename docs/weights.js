// What Auto suggest goes by. Each dinner gets points for each empty day, from the options that are on. Nothing here is a
// filter: an option makes some dinners more likely and leaves the rest in play. Only what someone is allergic to, or their diet rules out, is never picked. The week is then judged as a whole, so that
// one good pick does not spoil the days around it. No page, no notes.
import { PARTS, norm } from './vault.js';
import { filters } from './vault-scripts.js';
import { dayName, gone } from './dates.js';
import { covers, mainOf } from './have.js';
import { daysTo } from './useby.js';

const DAY = 86400000;
export const isWeekday = (day) => /^(mon|tue|wed|thu|fri)/.test(dayName(day));
export const isDinner = (r) => !r.types.some((t) => PARTS.includes(t)) && !!r.ingredients.trim();

// Every option is on until someone leaves it out
export const OPTIONS = [
  ['favourites', 'Favourites'], ['likes', 'Fewer dislikes'], ['protein', 'High protein'], ['tonight', 'Fits my macros today'], ['gaps', 'Fills my gaps'], ['swipes', 'Swiped yes'], ['scores', 'Scored well'], ['season', 'In season'],
  ['waited', 'Not had lately'], ['quick', 'Quick on weekdays'], ['variety', 'Variety'], ['kitchen', 'In my fridge'], ['soon', 'Expires first'], ['shared', 'Shares ingredients'], ['cost', 'Lower cost'],
];
// How long a dinner takes: your own time when there is one, with any marinating the recipe adds, as the clock leaves that out
export function minutesOf(r, { took } = {}) {
  const mine = took?.(r) ?? null;
  if (mine === null) return { n: r.minutes, own: false };
  const cooking = filters.minutes(String(r.time ?? '').replace(WAIT, ''));
  return { n: mine + (r.minutes !== null && cooking !== null ? Math.max(0, r.minutes - cooking) : 0), own: true };
}
const WAIT = /\s*\bplus\b.*$/i;
const LUCK = 18; // points at most, so that two rolls differ and still follow the options. A favourite gets 14
const between = (n, low, high) => Math.min(high, Math.max(low, n));

// What makes a dinner cheap to add to the week: ingredients in the kitchen that no other planned dinner uses yet, and
// ingredients another planned dinner needs too. The rarer an ingredient is among the recipes, the more it counts, so
// celery says something and onion hardly does. With `dates` (name at home -> { date }), what is past its date on the day itself no
// longer counts as at home, and what has to go within a week counts extra, more the sooner that is.
// Returns (names, row) -> r -> { mine: [items], shared: [{ item, name }], soon: [{ item, date, own }], home, both, first }
const WEEK = 7;
function saver({ recipes, kitchen = [], dates = new Map(), days = [], today = '' }) {
  const uses = new Map(), byName = new Map(recipes.map((r) => [norm(r.name), r])), found = new Map();
  for (const r of recipes) for (const i of mainOf(r)) uses.set(i, (uses.get(i) ?? 0) + 1);
  const weight = (i) => (recipes.length > 1 ? 1 - Math.log(uses.get(i) ?? 1) / Math.log(recipes.length) : 0), sum = (items) => items.reduce((n, i) => n + weight(i), 0), rare = (a, b) => weight(b) - weight(a);
  const from = (item) => { if (!found.has(item)) found.set(item, kitchen.filter((h) => covers(h, item))); return found.get(item); }; // what at home stands for it
  const until = (h) => (today ? dates.get(h) : undefined);
  return (names, row) => {
    const on = days[row]?.date || today, good = (h) => !until(h) || until(h).date >= on;
    const needed = new Map(), spoken = new Set();
    names.forEach((n, i) => { const o = n && i !== row && byName.get(norm(n)); if (o) for (const item of mainOf(o)) { if (!needed.has(item)) needed.set(item, o.name); for (const h of from(item)) spoken.add(h); } });
    return (r) => {
      const items = mainOf(r), free = (i) => from(i).filter((h) => !spoken.has(h) && good(h)), mine = items.filter((i) => free(i).length).sort(rare), both = items.filter((i) => needed.has(i) && needed.get(i) !== r.name).sort(rare);
      const by = new Map(items.flatMap((item) => free(item).filter(until).map((h) => [h, { item, ...until(h), left: daysTo(until(h).date, today) }]))), soon = [...by.values()].filter((x) => x.left < WEEK).sort((a, b) => a.left - b.left);
      return { mine, soon, first: Math.min(soon.reduce((n, x) => n + 10 * (1 - x.left / WEEK), 0), 18), shared: both.map((item) => ({ item, name: needed.get(item) })), home: Math.min(sum(mine) * 6, 15), both: Math.min(sum(both) * 4, 10) };
    };
  };
}
export const thrift = ({ names, row, ...o }) => { const of = saver(o)(names, row); return (r) => { const t = of(r); return { mine: t.mine, shared: t.shared, worth: t.home + t.both }; }; };

// How well one serving fits what is left of a day's macros, from 0 to 1. `left` holds null for a macro without a target.
// Going over the kcal is worse than staying under, protein only counts when it falls short, and carbs and fat when they go over
export function fit(v, left) {
  if (!v || !left) return null;
  let sum = 0, all = 0;
  const add = (key, weight, over, under, least) => {
    if (left[key] === null || left[key] === undefined || v[key] === null || v[key] === undefined) return;
    const off = (v[key] - Math.max(left[key], 0)) / Math.max(left[key], least); // when nothing is left, the smallest still comes first
    all += weight; sum += weight / (1 + 2 * Math.abs(off) * (off > 0 ? over : under));
  };
  add('kcal', 4, 1.5, .5, 200); add('protein', 4, 0, 1, 10); add('carbs', 1, 1, 0, 20); add('fat', 1, 1, 0, 10);
  return all ? sum / all : null;
}

const BASES = [['pasta', /pasta|spaghetti|penne|macaroni|lasagn|orzo|gnocchi|fusilli|linguin|fettuccin|tagliatelle/], ['noodles', /noodle|udon/], ['rice', /\brice\b/], ['potato', /potato/], ['bread', /\bbuns?\b|\brolls?\b|pita|flatbread|tortilla|\bwraps?\b|bread(?!crumb)/]];
const bases = new WeakMap();
export function baseOf(r) { // what the plate is built on
  if (!bases.has(r)) { const items = mainOf(r).filter((i) => !/vinegar|flour|stock/.test(i)); bases.set(r, BASES.filter(([, re]) => items.some((i) => re.test(i))).map(([k]) => k)); }
  return bases.get(r);
}

const kindOf = (r) => norm(r.name).split(/[^\p{L}]+/u).filter(Boolean).at(-1)?.replace(/s$/, ''); // the last word says what a dish is: Sweet Potato Nachos

// o: { recipes, days: [{ day, date, name }], season, now, kitchen, off: [options left out], luck,
//   fits: r -> false for a dinner that someone cannot have, about: r -> { dislikes: [ingredients], maybe: [what it may contain] },
//   today and dates: what at home is good until when, name -> { date, own },
//   edges: names of the dinners right before and after the week, goal: protein a dinner on average, in grams,
//   gaps: r -> { n: 0 to 1, how well a serving fills what this week was short of } or null (gaps.js),
//   macros: r -> { kcal, protein, ... } or null, tonight: { date, left } or null, cost: r -> rand a serving or null, tight: 0 to 1, how short the food budget is (budget.js),
//   took: r -> the minutes it takes here, by the clock, or null, score: r -> { n, of } or null, swiped: r -> { yes: [who], no: [who], match } or null }
export function scorer(o) {
  const { recipes, days, season, now = Date.now(), luck = () => 0, off = [], edges = [], goal = 0 } = o, on = (k) => !off.includes(k);
  const saves = saver(o), byName = new Map(recipes.map((r) => [norm(r.name), r])), of = (name) => byName.get(norm(name)), chance = new Map(recipes.map((r) => [r, luck(r) * LUCK]));
  const macros = (r) => o.macros?.(r) ?? null, protein = (r) => macros(r)?.protein ?? null;

  const still = new Map(); // the points that do not depend on the rest of the week
  function fixed(r) {
    if (still.has(r)) return still.get(r);
    const p = {}, since = r.madeAt ? (now - r.madeAt) / DAY : 120, grams = protein(r), cost = o.cost?.(r) ?? null, score = o.score?.(r), swiped = o.swiped?.(r); // not made yet counts as a while ago
    if (on('waited')) p.waited = Math.min(since, 180) / 18 - (since < 21 ? 40 : 0);
    if (on('season') && r.season.length && !r.season.includes(season)) p.season = -60;
    if (on('favourites') && r.liked) p.favourites = 14;
    const { dislikes = [], maybe = [] } = o.about?.(r) ?? {};
    if (on('likes') && dislikes.length) p.likes = -Math.min(12 * dislikes.length, 30); // less often, never left out
    if (maybe.length) p.labels = -6; // may hold an allergen, so one that surely does not goes first
    if (on('protein') && grams !== null) p.protein = between((grams - 15) / Math.max(goal - 5, 20), 0, 1.25) * 8;
    if (on('gaps')) { const g = o.gaps?.(r); if (g) p.gaps = g.n * 12; } // points only, so a dinner without them stays in play
    if (on('scores') && score) p.scores = ((score.n * score.of + 3.5 * 2) / (score.of + 2) - 3.5) * 7; // one score says less than five
    if (on('swipes') && swiped) p.swipes = swiped.match ? 14 : swiped.yes.length * 6 - swiped.no.length * 12;
    if (on('cost') && cost !== null) p.cost = between((80 - cost) / 60, 0, 1) * (5 + 15 * (o.tight ?? 0)); // more once the food budget runs out, and still no filter
    still.set(r, p);
    return p;
  }

  function clashes(r, row, names) { // what is too much like the other dinners: [{ n: points it costs, text }]
    const at = (i) => of(i < 0 ? edges[0] : i >= names.length ? edges[1] : names[i]), out = [], type = (x) => (x && x !== r ? r.types.find((t) => x.types.includes(t)) : undefined), cuisine = norm(r.cuisine);
    for (const i of [row - 1, row + 1]) {
      const x = at(i), t = type(x), base = x && baseOf(x).find((b) => baseOf(r).includes(b)), when = i < row ? 'the day before' : 'the day after';
      if (t) out.push({ n: 20, text: `${t} ${when} too` });
      if (base) out.push({ n: 5, text: `${base} ${when} too` }); // pasta two days in a row
    }
    for (const i of [row - 2, row + 2]) { const t = i >= 0 && i < names.length && type(at(i)); if (t) out.push({ n: 3, text: `${t} two days away` }); }
    let same = 0;
    names.forEach((n, i) => {
      const x = n && i !== row ? of(n) : null;
      if (!x) return;
      const t = type(x);
      if (t && same++) out.push({ n: 4, text: `more ${t} in the week` });
      if (cuisine && norm(x.cuisine) === cuisine) out.push({ n: 2, text: `another ${r.cuisine} dinner` });
      if (kindOf(x) === kindOf(r)) out.push({ n: 15, text: `much like ${x.name}` }); // nachos twice in a week, whatever is on them
    });
    return out.sort((a, b) => b.n - a.n);
  }

  function parts(r, row, names) { // the points of a dinner on one day, by option
    const p = { ...fixed(r), luck: chance.get(r) ?? 0 }, d = days[row];
    if (on('quick') && isWeekday(d.day)) { const min = minutesOf(r, o).n; p.quick = min === null ? -4 : min <= 35 ? 4 : min <= 60 ? -3 : -25; }
    if (on('tonight') && o.tonight && d.date === o.tonight.date) { const f = fit(macros(r), o.tonight.left); if (f !== null) p.tonight = (f - .5) * 40; }
    if (on('variety')) p.variety = -clashes(r, row, names).reduce((n, x) => n + x.n, 0);
    if (on('kitchen') || on('shared') || on('soon')) { const s = saves(names, row)(r); if (on('kitchen')) p.kitchen = s.home; if (on('soon') && s.first) p.soon = s.first; if (on('shared')) p.shared = s.both / 2; } // half, as the other day counts it too
    return p;
  }
  const add = (p) => Object.values(p).reduce((a, b) => a + b, 0);

  const average = (names) => { const list = names.flatMap((n) => { const r = n && of(n), g = r ? protein(r) : null; return g === null ? [] : [g]; }); return list.length ? list.reduce((a, b) => a + b, 0) / list.length : null; };
  const short = (names) => { const mean = goal && on('protein') ? average(names) : null; return mean === null ? 0 : Math.max(0, goal - mean) * 3; };
  const week = (names, rows) => rows.reduce((n, row) => n + (of(names[row]) ? add(parts(of(names[row]), row, names)) : 0), 0) - short(names); // `rows`: those that are being filled
  const one = (r, row, names) => { const then = names.with(row, r.name); return add(parts(r, row, then)) - short(then); };
  return { parts, one, week, average, saves, clashes };
}

// The dinners that could go on one day, best first. `names` is what every day holds, suggestions included.
export function rank({ names, row, also = [], ...o }, s = scorer(o)) {
  const taken = new Set([...names.filter((n, i) => n && i !== row), ...also].map(norm)), full = o.days.map((_, i) => names[i] ?? '');
  return o.recipes.filter((r) => isDinner(r) && o.fits?.(r) !== false && !taken.has(norm(r.name))).map((r) => [s.one(r, row, full), r]).sort((a, b) => b[0] - a[0]).map(([, r]) => r);
}

export const shortlist = (list) => list.slice(0, 12).map((r) => r.name);

// [{ row, day, name, seen, among }] for each empty day. among: the best ones for it, the pick first. `keep`: [{ row, name }], days that are not to change
export function fillDays({ keep = [], ...o }, s = scorer(o)) {
  const names = o.days.map((d, i) => d.name || keep.find((k) => k.row === i)?.name || ''), held = (row) => keep.some((k) => k.row === row);
  const empty = o.days.flatMap((d, row) => (d.name || held(row) || gone(d) ? [] : [row])).sort((a, b) => isWeekday(o.days[b].day) - isWeekday(o.days[a].day) || a - b); // weekdays first, so that the weekend does not use up the quick ones
  for (const row of empty) names[row] = rank({ ...o, names, row }, s)[0]?.name ?? '';
  // Then the week as a whole: any dinner that another one beats is replaced, and two days trade when that is better
  const rows = empty.filter((row) => names[row]), pool = o.recipes.filter((r) => isDinner(r) && o.fits?.(r) !== false), also = (o.also ?? []).map(norm);
  let now = s.week(names, rows);
  const better = (next) => { const n = s.week(next, rows); if (n <= now + .01) return false; now = n; names.splice(0, names.length, ...next); return true; };
  for (let round = 0, moved = true; moved && round < 4; round++) {
    moved = false;
    for (const row of rows) for (const r of pool) if (!also.includes(norm(r.name)) && !names.some((n) => norm(n) === norm(r.name)) && better(names.with(row, r.name))) moved = true;
    for (const a of rows) for (const b of rows) if (a < b && better(names.with(a, names[b]).with(b, names[a]))) moved = true;
  }
  return empty.map((row) => { const name = names[row]; return { row, day: o.days[row].day, name, seen: name ? [name] : [], among: name ? [name, ...shortlist(rank({ ...o, names, row }, s)).filter((n) => n !== name)].slice(0, 12) : [] }; }).sort((a, b) => a.row - b.row);
}
