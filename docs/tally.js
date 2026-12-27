// The sums behind the Macros section: totals, averages for each day or month, and where the energy comes from. No page, no notes.
import { MACROS as M_KEYS, MEALS } from './mealnote.js';
import { plus } from './dates.js';

export { M_KEYS };
const has = (v, k) => v[k] !== null && v[k] !== undefined;
// null where no figure is known at all, so that a meal with only its kcal does not read as 0 g protein
export const total = (list) => ({ ...Object.fromEntries(M_KEYS.map((k) => [k, list.some((v) => has(v, k)) ? list.reduce((n, v) => n + (v[k] ?? 0), 0) : null])), own: list.every((v) => v.own) });

// The average for each day, or for each meal, that has the figure. list: [{ date, v }]
export function average(list, k, byDay) {
  const known = list.filter((x) => has(x.v, k));
  return known.length ? total(known.map((x) => x.v))[k] / (byDay ? new Set(known.map((x) => x.date)).size : known.length) : null;
}

export function energyShare(v) { // in whole percents that add up to 100
  const part = { protein: v.protein * 4, carbs: v.carbs * 4, fat: v.fat * 9 }, all = part.protein + part.carbs + part.fat;
  if (!all) return { protein: 0, carbs: 0, fat: 0 };
  const protein = Math.round((part.protein / all) * 100), carbs = Math.round((part.carbs / all) * 100);
  return { protein, carbs, fat: Math.max(0, 100 - protein - carbs) };
}

// [{ key, label, month, meals: { breakfast: sums, ... } }], one for each day, or the average day of each month
export function spread(list, { from, to, months }) {
  const sums = (of, days) => Object.fromEntries(MEALS.map((m) => { const t = total(of.filter((x) => x.meal === m && x.v).map((x) => x.v)); return [m, Object.fromEntries(M_KEYS.map((k) => [k, t[k] / days]))]; }));
  const out = [];
  if (!months) { for (let d = from; d <= to; d = plus(d, 1)) out.push({ key: d, meals: sums(list.filter((x) => x.date === d), 1) }); return out; }
  for (let [y, m] = from.split('-').map(Number); `${y}-${String(m).padStart(2, '0')}` <= to.slice(0, 7); m === 12 ? (y++, m = 1) : m++) {
    const key = `${y}-${String(m).padStart(2, '0')}`, of = list.filter((x) => x.date.startsWith(key) && x.v);
    out.push({ key, month: true, label: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1], meals: sums(of, Math.max(1, new Set(of.map((x) => x.date)).size)) });
  }
  return out;
}
