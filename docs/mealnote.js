// The note "Meals": what a dinner without a recipe was, and what Ryan had for breakfast and lunch. Pure text in, text out.
//
//   | Date       | Meal      | What      | From    | Details             | Cost | kcal | Protein | Carbs | Fat |
//   | 2026-12-27 | Dinner    | Takeaways | Nando's | 1/4 chicken, chips  | 240  | 780  | 52      | 60    | 34  |
//   | 2026-12-28 | Breakfast | 2 eggs    |         | 100 g at 143 kcal per 100 g |  | ~143 | 12.6 | 0.7 | 9.5 |
// "What" of a dinner is its name on the plan. Cost is for the whole table of people, in rand; the macros are for one person,
// in grams. "~" before the kcal says that they are an estimate. A dinner has one row; the other meals have a row for each food,
// and a row with several foods in it, as they were kept until 27 December 2026, counts as one. "Details" of a food is how its figures came about.
// "My dinner" is what Ryan had, where that is not the same as the dinner plan. It counts only in Ryan's macros.
// Micaela's and Abby's own meals are in notes of their own. "From" of a food can say "Meal plan: Oats", see eating.js.
import { eolOf, lines, norm, rebuild, tableWith } from './vault.js';

export const MEALS = ['breakfast', 'lunch', 'dinner', 'snacks', 'drinks'];
export const MY_DINNER = 'my dinner';
const KINDS = ['breakfast', 'lunch', 'dinner', MY_DINNER, 'snacks', 'drinks'];
const kindOf = (c) => norm(c).replace(/^(snack|drink)$/, '$1s');
export const MACROS = ['kcal', 'protein', 'carbs', 'fat'];
const HEAD = ['Date', 'Meal', 'What', 'From', 'Details', 'Cost', 'kcal', 'Protein', 'Carbs', 'Fat'];
export const MEAL_NOTE = `# Meals

Dinners without a recipe, such as takeaways and leftovers, and Ryan's breakfasts, lunches, snacks and drinks, one food in each row. My dinner is what Ryan had where that differs from the dinner plan. The Dinners site keeps this note, and rows can be changed by hand. Cost is for everyone, in rand. Macros are for one person, and ~ marks an estimate.

| ${HEAD.join(' | ')} |
|${' --- |'.repeat(HEAD.length)}
`;

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const plain = (c) => (c ?? '').replace(/\\\|/g, '|').replace(/<br\s*\/?>/gi, ', ').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').trim();
const cell = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().replace(/\\?\|/g, '\\|');
export function numberOf(s) { // "R1 240", "38 g" and "~640" are numbers, and so is "12,5"
  const m = String(s ?? '').replace(/(\d)[\s\u00a0](?=\d{3}(?!\d))/g, '$1').match(/^\s*~?\s*R?\s*(\d+(?:[.,]\d+)?)/i);
  return m ? Number(m[1].replace(',', '.')) : null;
}

function table(all) {
  const t = tableWith(all, 'meal');
  if (!t) return null;
  const at = Object.fromEntries(HEAD.map((h) => [norm(h), t.rows[0].cells.findIndex((c) => norm(c) === norm(h))]));
  return at.date < 0 || at.what < 0 ? null : { ...t, at };
}

export function readMeals(text) { // [{ date, meal, name, from, details, cost, kcal, protein, carbs, fat, est }], in the order of the note
  const t = table(lines(text));
  return (t?.rows.slice(2) ?? []).map((r) => mealIn(r, t.at)).filter(Boolean);
}
function mealIn({ cells }, at) { // null for a row that is not a meal
  const get = (k) => cells[at[k]] ?? '', m = { date: get('date'), meal: kindOf(get('meal')), name: plain(get('what')), from: plain(get('from')), details: plain(get('details')), cost: numberOf(get('cost')), ...Object.fromEntries(MACROS.map((k) => [k, numberOf(get(k))])), est: /^\s*~/.test(get('kcal')) };
  return /^\d{4}-\d\d-\d\d$/.test(m.date) && KINDS.includes(m.meal) && m.name ? m : null;
}

const order = (r, at) => r.cells[at.date] + KINDS.indexOf(kindOf(r.cells[at.meal]));

function rowFor(t, old, { date, meal, to }) {
  const cells = [...(old?.cells ?? t.rows[0].cells.map(() => ''))], put = { ...to, date, meal: cap(meal), what: to.name, kcal: to.kcal === null || to.kcal === undefined ? '' : (to.est ? '~' : '') + to.kcal };
  for (const [k, i] of Object.entries(t.at)) if (i >= 0) cells[i] = cell(put[k]);
  return { cells };
}

const alike = (a, b) => norm(a.name) === norm(cell(b.name).replace(/\\\|/g, '|')) && (a.kcal ?? null) === (b.kcal ?? null) && (a.protein ?? null) === (b.protein ?? null);
export const countLike = (list, line) => list.filter((m) => alike(m, line)).length;

// One food of a meal: adds `to`, changes `was` into `to`, or takes `was` away. Notes have no ids, so `have` says how many rows like it
// there were (like `was`, or like `to` for a new one). That keeps a change from being made twice when an answer from Drive got lost.
export function setLine(text, { date, meal, was = null, to = null, have = 0, at = null }) {
  if (!table(lines(text))) { if (!to) return text; text = text.trimEnd() + '\n\n' + MEAL_NOTE.split('\n').slice(-3).join('\n'); }
  const all = lines(text), t = table(all), first = t.rows[0].line, count = t.rows.length;
  const here = t.rows.map((r, i) => ({ r, i, m: i > 1 ? mealIn(r, t.at) : null })).filter((x) => x.m?.date === date && x.m.meal === meal), like = (line) => here.filter((x) => alike(x.m, line));
  const found = was && like(was).length >= Math.max(have, 1) ? like(was)[0] : null;
  if (found) t.rows.splice(found.i, 1, ...(to ? [rowFor(t, found.r, { date, meal, to })] : []));
  else if (!to || like(to).length > (was ? 0 : have)) return text; // gone already, or there already
  else {
    const row = rowFor(t, null, { date, meal, to }), before = at === null ? null : here[at], next = t.rows.findIndex((r, i) => i > 1 && order(r, t.at) > order(row, t.at));
    t.rows.splice(before ? before.i : next < 0 ? t.rows.length : next, 0, row);
  }
  all.splice(first, count, ...rebuild(t));
  return all.join(eolOf(text));
}

export function setMeal(text, { date, meal, to }) { // one row for a date and meal in place of all it has, or none when `to` is null. Columns of your own stay
  if (!table(lines(text))) { if (!to) return text; text = text.trimEnd() + '\n\n' + MEAL_NOTE.split('\n').slice(-3).join('\n'); }
  const all = lines(text), t = table(all), first = t.rows[0].line, count = t.rows.length, is = (r) => r.cells[t.at.date] === date && kindOf(r.cells[t.at.meal]) === meal;
  const old = t.rows.slice(2).find(is);
  if (!to && !old) return text;
  t.rows = t.rows.filter((r, i) => i < 2 || !is(r));
  if (to) {
    const row = rowFor(t, old, { date, meal, to }), next = t.rows.findIndex((r, i) => i > 1 && order(r, t.at) > order(row, t.at));
    t.rows.splice(next < 0 ? t.rows.length : next, 0, row);
  }
  all.splice(first, count, ...rebuild(t));
  return all.join(eolOf(text));
}

export function swapMeals(text, { date, date2 }) { // two dinners trade days, and what is known about them goes along
  const at = (d) => readMeals(text).find((m) => m.date === d && m.meal === 'dinner') ?? null, a = at(date), b = at(date2);
  return setMeal(setMeal(text, { date, meal: 'dinner', to: b }), { date: date2, meal: 'dinner', to: a });
}
