// The note "Macro Goals": Ryan's daily targets, and in notes such as "Macro Goals Micaela" those of the others and weight. Pure text in, text out.
//
//   | From       | kcal | Protein | Carbs | Fat |      a target counts from its date until the next one, and a row
//   | 2026-12-27 | 2200 | 150     |       |     |      without figures means no targets from then on
//   | Date       | Weight |
//   | 2026-12-27 | 80.5   |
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

const TABLES = { goal: ['from', '## Targets\n\n| From | kcal | Protein | Carbs | Fat |\n| --- | --- | --- | --- | --- |\n'], weigh: ['weight', '## Weight\n\n| Date | Weight |\n| --- | --- |\n'] };
const DAY = /^\d{4}-\d\d-\d\d$/;
const at = (t, name) => t.rows[0].cells.findIndex((c) => norm(c) === name);

function read(text, column, day) { // [{ date, get }], by date
  const t = tableWith(lines(text), column), d = t ? at(t, day) : -1;
  return d < 0 ? [] : t.rows.slice(2).filter((r) => DAY.test(r.cells[d])).map((r) => ({ date: r.cells[d], get: (k) => numberOf(r.cells[at(t, k)]) })).sort((a, b) => (a.date < b.date ? -1 : 1));
}
export const readGoals = (text) => ({ // { targets: [{ date, kcal, protein, carbs, fat }], weights: [{ date, kg }] }
  targets: read(text, 'from', 'from').map((r) => ({ date: r.date, ...Object.fromEntries(MACROS.map((k) => [k, r.get(k)])) })),
  weights: read(text, 'weight', 'date').map((r) => ({ date: r.date, kg: r.get('weight') })).filter((w) => w.kg),
});

// One row for each date. op.do is 'goal' (to: the figures) or 'weigh' (to: { weight }), and `to` null takes the row out
export function setGoal(text, { do: what, date, to }) {
  const [column, fresh] = TABLES[what], day = what === 'goal' ? 'from' : 'date';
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
