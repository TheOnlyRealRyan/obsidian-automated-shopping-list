// The note "Meals": what a dinner without a recipe was, and what Ryan had for breakfast and lunch. Pure text in, text out.
//
//   | Date       | Meal      | What      | From    | Details             | Cost | kcal | Protein | Carbs | Fat |
//   | 2026-12-27 | Dinner    | Takeaways | Nando's | 1/4 chicken, chips  | 240  | 780  | 52      | 60    | 34  |
//   | 2026-12-28 | Breakfast | 2 eggs    |         |                     |      | ~140 | 13      | 1     | 10  |
// "What" of a dinner is its name on the plan. Cost is for the whole table of people, in rand; the macros are for one person,
// in grams. "~" before the kcal says that they are an estimate. There is one row for each date and meal.
// "My dinner" is what Ryan had, where that is not the same as the dinner plan. It counts only in Ryan's macros.
import { eolOf, lines, norm, rebuild, tableWith } from './vault.js';

export const MEALS = ['breakfast', 'lunch', 'dinner'];
export const MY_DINNER = 'my dinner';
const KINDS = [...MEALS, MY_DINNER];
export const MACROS = ['kcal', 'protein', 'carbs', 'fat'];
const HEAD = ['Date', 'Meal', 'What', 'From', 'Details', 'Cost', 'kcal', 'Protein', 'Carbs', 'Fat'];
export const MEAL_NOTE = `# Meals

Dinners without a recipe, such as takeaways and leftovers, and Ryan's breakfasts and lunches. My dinner is what Ryan had where that differs from the dinner plan. The Dinners site keeps this note, and rows can be changed by hand. Cost is for everyone, in rand. Macros are for one person, and ~ marks an estimate.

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
  return (t?.rows.slice(2) ?? []).map(({ cells }) => {
    const get = (k) => cells[t.at[k]] ?? '';
    return { date: get('date'), meal: norm(get('meal')), name: plain(get('what')), from: plain(get('from')), details: plain(get('details')), cost: numberOf(get('cost')), ...Object.fromEntries(MACROS.map((k) => [k, numberOf(get(k))])), est: /^\s*~/.test(get('kcal')) };
  }).filter((m) => /^\d{4}-\d\d-\d\d$/.test(m.date) && KINDS.includes(m.meal) && m.name);
}

const order = (r, at) => r.cells[at.date] + KINDS.indexOf(norm(r.cells[at.meal]));

export function setMeal(text, { date, meal, to }) { // the row of one date and meal, or none when `to` is null. Columns of your own stay
  if (!table(lines(text))) { if (!to) return text; text = text.trimEnd() + '\n\n' + MEAL_NOTE.split('\n').slice(-3).join('\n'); }
  const all = lines(text), t = table(all), first = t.rows[0].line, count = t.rows.length, is = (r) => r.cells[t.at.date] === date && norm(r.cells[t.at.meal]) === meal;
  const old = t.rows.slice(2).find(is);
  if (!to && !old) return text;
  t.rows = t.rows.filter((r, i) => i < 2 || !is(r));
  if (to) {
    const cells = old?.cells ?? t.rows[0].cells.map(() => ''), put = { ...to, date, meal: cap(meal), what: to.name, kcal: to.kcal === null || to.kcal === undefined ? '' : (to.est ? '~' : '') + to.kcal };
    for (const [k, i] of Object.entries(t.at)) if (i >= 0) cells[i] = cell(put[k]);
    const row = { cells }, next = t.rows.findIndex((r, i) => i > 1 && order(r, t.at) > order(row, t.at));
    t.rows.splice(next < 0 ? t.rows.length : next, 0, row);
  }
  all.splice(first, count, ...rebuild(t));
  return all.join(eolOf(text));
}

export function swapMeals(text, { date, date2 }) { // two dinners trade days, and what is known about them goes along
  const at = (d) => readMeals(text).find((m) => m.date === d && m.meal === 'dinner') ?? null, a = at(date), b = at(date2);
  return setMeal(setMeal(text, { date, meal: 'dinner', to: b }), { date: date2, meal: 'dinner', to: a });
}
