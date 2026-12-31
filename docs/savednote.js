// Meals that someone saved to log again in one go, kept in their own "Macro Goals" note (goalnote.js), one row for each food. Pure text in, text out.
//
//   | Saved meal      | Food        | Details                     | kcal | Protein | Carbs | Fat |
//   | Usual breakfast | 2 eggs      | 100 g at 143 kcal per 100 g | ~143 | 12.6    | 0.7   | 9.5 |
import { eolOf, lines, norm, rebuild, tableWith } from './vault.js';
import { MACROS, numberOf } from './mealnote.js';

const HEAD = ['Saved meal', 'Food', 'Details', 'kcal', 'Protein', 'Carbs', 'Fat'];
const FRESH = `## Saved meals\n\n| ${HEAD.join(' | ')} |\n|${' --- |'.repeat(HEAD.length)}\n`;
const cell = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().replace(/\\?\|/g, '\\|');
const plain = (c) => (c ?? '').replace(/\\\|/g, '|').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').trim();
const columns = (t) => Object.fromEntries(HEAD.map((h) => [norm(h), t.rows[0].cells.findIndex((c) => norm(c) === norm(h))]));

export function readSaved(text) { // [{ name, lines: [{ name, details, kcal, protein, carbs, fat, est }] }], in the order of the note
  const t = tableWith(lines(text), 'saved meal'), at = t && columns(t), by = new Map();
  for (const { cells } of t?.rows.slice(2) ?? []) {
    const get = (k) => plain(cells[at[k]]), name = get('saved meal'), food = get('food');
    if (!name || !food) continue;
    if (!by.has(norm(name))) by.set(norm(name), { name, lines: [] });
    by.get(norm(name)).lines.push({ name: food, details: get('details'), ...Object.fromEntries(MACROS.map((k) => [k, numberOf(get(k))])), est: /^\s*~/.test(get('kcal')) });
  }
  return [...by.values()];
}

// Puts one saved meal in the place of the one it was, or of one with the same name. `to` null takes it out: { was: its name, to: { name, lines } }
export function setSaved(text, { was = null, to = null }) {
  if (!tableWith(lines(text), 'saved meal')) { if (!to) return text; text = text.trimEnd() + '\n\n' + FRESH; }
  const all = lines(text), t = tableWith(all, 'saved meal'), first = t.rows[0].line, count = t.rows.length, at = columns(t), gone = [was, to?.name].filter(Boolean).map(norm);
  const is = (r) => gone.includes(norm(plain(r.cells[at['saved meal']]))), place = t.rows.findIndex((r, i) => i > 1 && is(r)), before = t.rows.slice(0, place < 0 ? t.rows.length : place).length;
  if (!to && place < 0) return text;
  t.rows = t.rows.filter((r, i) => i < 2 || !is(r));
  if (to) t.rows.splice(before, 0, ...to.lines.map((l) => {
    const cells = t.rows[0].cells.map(() => ''), put = { 'saved meal': to.name, food: l.name, ...l, kcal: l.kcal === null || l.kcal === undefined ? '' : (l.est ? '~' : '') + l.kcal };
    for (const [k, i] of Object.entries(at)) if (i >= 0) cells[i] = cell(put[k]);
    return { cells };
  }));
  all.splice(first, count, ...rebuild(t));
  return all.join(eolOf(text));
}
