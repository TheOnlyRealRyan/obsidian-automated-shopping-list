// What the targets are measured with: complete days, the protein streak, the rings, the weekly title, weight by week and the
// month's macros. Plain numbers, no page. `list` is what was eaten: [{ date, meal, name, v, missing }], with v null where nothing is known
// and `missing` the foods of a meal that have no figures yet.
import { MACROS } from './mealnote.js';
import { energyShare, total } from './tally.js';
import { plus } from './dates.js';
import { norm } from './vault.js';

export const CORE = ['breakfast', 'lunch', 'dinner']; // the meals that make a day complete. Snacks are extra
export const SKIPPED = 'Skipped'; // the name of a meal that was not eaten, with 0 kcal
export const isSkipped = (x) => norm(x.name) === norm(SKIPPED);
const round = (n) => Math.round(n ?? 0);

export function byDay(list) { // Map(date -> { date, list, sum, missing: meals without figures })
  const out = new Map();
  for (const x of list) { if (!out.has(x.date)) out.set(x.date, { date: x.date, list: [] }); out.get(x.date).list.push(x); }
  for (const d of out.values()) {
    d.sum = total(d.list.filter((x) => x.v).map((x) => x.v));
    d.missing = CORE.filter((m) => { const of = d.list.filter((x) => x.meal === m); return !of.length || of.some((x) => !x.v || x.v.kcal === null || x.missing?.length); });
    d.gap = d.missing.length > 0 || d.list.some((x) => !x.v || x.missing?.length);
  }
  return out;
}
export const completeDays = (list) => new Set([...byDay(list).values()].filter((d) => !d.gap).map((d) => d.date));

// ---------- targets ----------

export function targetOn(targets, date) { // the target that counts on a date, or null
  const t = targets.filter((x) => x.date <= date).at(-1);
  return t && (t.kcal || t.protein) ? t : null;
}
// Carbs and fat that were not set follow from the kcal that protein leaves: 30% of the energy from fat, the rest from carbs
export function filled(t) {
  if (!t.kcal || (t.carbs && t.fat)) return t;
  const rest = t.kcal - (t.protein ?? 0) * 4, fat = t.fat ?? Math.max(0, Math.round(t.carbs ? (rest - t.carbs * 4) / 9 : Math.min(rest, t.kcal * .3) / 9));
  return { ...t, fat, carbs: t.carbs ?? Math.max(0, Math.round((rest - fat * 9) / 4)) };
}

// Protein closes at its target. Carbs and fat are no goal to go past, so they close a little before theirs
const CLOSES = { protein: 1, carbs: .9, fat: .9 };
export const rings = (target, sum) => { const t = filled(target); return Object.keys(CLOSES).filter((k) => t[k]).map((k) => { const n = round(sum?.[k]); return { k, n, of: t[k], closed: n >= Math.ceil(t[k] * CLOSES[k]), part: Math.min(1, n / t[k]) }; }); };
// The calories go round once at their target, and what is over it is a part of its own. No goal to reach, so it never counts as closed
export const kcalRing = (target, sum) => { const of = target.kcal, n = round(sum?.kcal); return of ? { k: 'kcal', n, of, part: Math.min(1, n / of), over: Math.min(1, Math.max(0, n - of) / of) } : null; };

export const reached = (sum, target) => !!target?.protein && round(sum?.protein) >= target.protein;
export function proteinStreak(days, targets, today) { // { now, best }. Today counts once it is reached and breaks nothing before that
  let now = 0, best = 0;
  for (let d = targets[0]?.date ?? plus(today, 1); d <= today; d = plus(d, 1)) {
    if (reached(days.get(d)?.sum, targetOn(targets, d))) best = Math.max(best, ++now);
    else if (d < today) now = 0;
  }
  return { now, best };
}

// ---------- weeks ----------

export const monday = (date) => plus(date, -((new Date(date).getUTCDay() + 6) % 7));
const most = (names) => { const by = new Map(); for (const n of names) { const k = norm(n), v = by.get(k) ?? { label: n, n: 0 }; v.n++; by.set(k, v); } return [...by.values()].sort((a, b) => b.n - a.n)[0] ?? null; };

// The title that the week from `start` earned: { title, why }, or null with fewer than three complete days. The first that fits counts
export function titleOf(days, start, targets, { sold = () => false, meatless = () => false } = {}) {
  const week = Array.from({ length: 7 }, (_, i) => days.get(plus(start, i))).filter(Boolean), full = week.filter((d) => !d.gap);
  if (full.length < 3) return null;
  const eaten = week.flatMap((d) => d.list).filter((x) => !isSkipped(x)), share = energyShare(total(full.map((d) => d.sum)));
  const hits = week.filter((d) => reached(d.sum, targetOn(targets, d.date))).length;
  const near = full.filter((d) => { const t = targetOn(targets, d.date)?.kcal; return t && Math.abs(d.sum.kcal - t) <= t * .05; }).length;
  const on = (test) => new Set(eaten.filter((x) => x.meal === 'dinner' && test(x)).map((x) => x.date)).size;
  const same = ['breakfast', 'lunch'].map((m) => most(eaten.filter((x) => x.meal === m).map((x) => x.name))).filter(Boolean).sort((a, b) => b.n - a.n)[0];
  return [
    [hits >= 5, 'Captain Protein', `${hits} days on your protein target`],
    [near >= 4, 'Bullseye', `${near} days within 5% of your kcal target`],
    [share.carbs >= 50, 'Carb Loader', `${share.carbs}% of the energy came from carbs`],
    [share.fat >= 42, 'Butter Baron', `${share.fat}% of the energy came from fat`],
    [on(sold) >= 3, 'Takeaway Tycoon', `${on(sold)} dinners bought`],
    [on(meatless) >= 3, 'Garden Guardian', `${on(meatless)} vegetarian dinners`],
    [same?.n >= 4, 'Creature of Habit', `${same?.label}, ${same?.n} times`],
    [full.length === 7, 'The Bookkeeper', 'Every meal of the week logged'],
    [true, 'All-Rounder', 'No macro took over'],
  ].filter(([fits]) => fits).map(([, title, why]) => ({ title, why }))[0];
}

// [{ start, kg, kcal, days }] for each week from the first weight on: the average weight, and the average kcal of its complete days
export function weightWeeks(weights, days, today, last = 12) {
  if (!weights.length) return [];
  const mean = (l) => (l.length ? l.reduce((n, x) => n + x, 0) / l.length : null), out = [];
  for (let w = monday(weights[0].date); w <= today; w = plus(w, 7)) {
    const inside = (x) => x.date >= w && x.date < plus(w, 7), full = [...days.values()].filter((d) => inside(d) && !d.gap);
    out.push({ start: w, kg: mean(weights.filter(inside).map((x) => x.kg)), kcal: mean(full.map((d) => d.sum.kcal)), days: full.length });
  }
  return out.slice(-last);
}

// ---------- a month ----------

export function monthOf(list, month, targets) { // { top: the day with the most protein, lunch, hits, counted } of what Ryan ate
  const days = [...byDay(list.filter((x) => x.date.startsWith(month))).values()], fed = days.filter((d) => d.sum.protein);
  const lunch = most(days.flatMap((d) => d.list).filter((x) => x.meal === 'lunch' && !isSkipped(x)).map((x) => x.name));
  return { top: fed.sort((a, b) => b.sum.protein - a.sum.protein)[0] ?? null, lunch: lunch?.n > 1 ? lunch : null, hits: days.filter((d) => reached(d.sum, targetOn(targets, d.date))).length, counted: days.filter((d) => targetOn(targets, d.date)?.protein).length };
}
export const favouritePlace = (dinners, month) => most(dinners.filter((x) => x.date.startsWith(month) && norm(x.name) === 'takeaways' && x.e?.from).map((x) => x.e.from));
