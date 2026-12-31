// The note "Macro Goals": Ryan's daily targets, and in notes such as "Macro Goals Micaela" those of the others and weight. Pure text in, text out.
//
//   | From       | kcal | Protein | Carbs | Fat |      a target counts from its date until the next one, and a row
//   | 2026-12-27 | 2200 | 150     |       |     |      without figures means no targets from then on
//   | Date       | Weight |
//   | 2026-12-27 | 80.5   |
//   | Nutrient  | Goal | Unit |                       a goal of someone's own for a vitamin or mineral (micros.js has the usual ones)
//   | Vitamin C | 90   | mg   |
//   | About me | Answer |                         what the targets were worked out from (nutrition.js), with the latest weight above
//   | Height   | 180    |
import { eolOf, lines, norm, rebuild, tableWith } from './vault.js';
import { MACROS, numberOf } from './mealnote.js';

export const GOALS = `# Macro goals

Ryan's daily targets and weight. The Dinners site keeps this note, and rows can be changed by hand. A target counts from its date until the next one. Weight is in kg.

## Targets

| From | kcal | Protein | Carbs | Fat |
| --- | --- | --- | --- | --- |

## Weight

| Date | Weight |
| --- | --- |
`;

const TABLES = { goal: ['from', '## Targets\n\n| From | kcal | Protein | Carbs | Fat |\n| --- | --- | --- | --- | --- |\n'], weigh: ['weight', '## Weight\n\n| Date | Weight |\n| --- | --- |\n'],
  micro: ['nutrient', '## Vitamins and minerals\n\n| Nutrient | Goal | Unit |\n| --- | --- | --- |\n'],
  about: ['about me', '## About me\n\n| About me | Answer |\n| --- | --- |\n'] };
const FIRST = { goal: 'from', weigh: 'date', micro: 'nutrient', about: 'about me' };
// The rows of About me. `asked` is the day that the age was given, so that it can count on from there
const ABOUT = { age: 'Age', asked: 'Age given on', gender: 'Gender', height: 'Height, cm', activity: 'Activity', aim: 'Goal', maintenance: 'Maintenance, kcal' }; // the column that says which row it is
const DAY = /^\d{4}-\d\d-\d\d$/;
const at = (t, name) => t.rows[0].cells.findIndex((c) => norm(c) === name);

function ownGoals(text) { // { name of a vitamin or mineral, in small letters: goal }
  const t = tableWith(lines(text), 'nutrient'), name = t ? at(t, 'nutrient') : -1;
  return name < 0 ? {} : Object.fromEntries(t.rows.slice(2).map((r) => [norm(r.cells[name]), numberOf(r.cells[at(t, 'goal')])]).filter(([k, n]) => k && n > 0));
}
function aboutMe(text) { // { age, asked, gender, height, activity, aim, maintenance } with null for what is not known, or null before any answer
  const t = tableWith(lines(text), 'about me'), name = t ? at(t, 'about me') : -1, said = t ? at(t, 'answer') : -1;
  if (name < 0 || said < 0) return null;
  const by = new Map(t.rows.slice(2).map((r) => [norm(r.cells[name]), (r.cells[said] ?? '').trim()]).filter(([, v]) => v)), get = (k) => by.get(norm(ABOUT[k])) ?? null;
  if (!by.size) return null;
  return { ...Object.fromEntries(Object.keys(ABOUT).map((k) => [k, get(k)])), ...Object.fromEntries(['age', 'height', 'maintenance'].map((k) => [k, numberOf(get(k) ?? '') || null])) };
}
function read(text, column, day) { // [{ date, get }], by date
  const t = tableWith(lines(text), column), d = t ? at(t, day) : -1;
  return d < 0 ? [] : t.rows.slice(2).filter((r) => DAY.test(r.cells[d])).map((r) => ({ date: r.cells[d], get: (k) => numberOf(r.cells[at(t, k)]) })).sort((a, b) => (a.date < b.date ? -1 : 1));
}
export const readGoals = (text) => ({ // { targets: [{ date, kcal, protein, carbs, fat }], weights: [{ date, kg }], micros: { name: goal } }
  targets: read(text, 'from', 'from').map((r) => ({ date: r.date, ...Object.fromEntries(MACROS.map((k) => [k, r.get(k)])) })),
  weights: read(text, 'weight', 'date').map((r) => ({ date: r.date, kg: r.get('weight') })).filter((w) => w.kg),
  micros: ownGoals(text),
  about: aboutMe(text),
});

// One row for each date. op.do is 'goal' (to: the figures), 'weigh' (to: { weight }) or 'micro' (to: { goal, unit }, with the nutrient as its `date`), and `to` null takes the row out
// 'about' takes several answers at once (to: some of ABOUT), and leaves the others as they are
export function setGoal(text, { do: what, date, to }) {
  if (what === 'about' && !date) return Object.entries(to).filter(([k]) => ABOUT[k]).reduce((s, [k, v]) => setGoal(s, { do: 'about', date: ABOUT[k], to: v === null || v === '' ? null : { answer: v } }), text);
  const [column, fresh] = TABLES[what], day = FIRST[what];
  if (!tableWith(lines(text), column)) { if (!to) return text; text = text.trimEnd() + '\n\n' + fresh; }
  const all = lines(text), t = tableWith(all, column), first = t.rows[0].line, count = t.rows.length, d = at(t, day), is = (r) => r.cells[d] === date;
  if (d < 0) return text;
  const old = t.rows.slice(2).find(is);
  if (!to && !old) return text;
  t.rows = t.rows.filter((r, i) => i < 2 || !is(r));
  if (to) {
    const cells = old?.cells ?? t.rows[0].cells.map(() => '');
    cells[d] = date;
    for (const [k, v] of Object.entries(to)) if (at(t, k) >= 0) cells[at(t, k)] = v === null || v === undefined ? '' : String(v);
    const next = t.rows.findIndex((r, i) => i > 1 && r.cells[d] > date);
    t.rows.splice(next < 0 ? t.rows.length : next, 0, { cells });
  }
  all.splice(first, count, ...rebuild(t));
  return all.join(eolOf(text));
}
