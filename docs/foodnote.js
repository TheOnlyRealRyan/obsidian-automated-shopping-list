// The note "My Foods": foods that Ryan saved once from a label, to log by weight from then on. Pure text in, text out.
//
//   | Food          | Per    | kcal | Protein | Carbs | Fat | Portion | Barcode | Source |
//   | Whole Nut     | 100 g  | 555  | 9       | 50    | 35  | 75      |         | Label  |
// "Per" is 100 g, 100 ml, or 1 for a food that is only ever counted, such as a bought sandwich. "Portion" is the usual amount in
// g or ml. Names are unique, whatever the capitals.
import { eolOf, lines, norm, rebuild, tableWith } from './vault.js';
import { numberOf } from './mealnote.js';

const HEAD = ['Food', 'Per', 'kcal', 'Protein', 'Carbs', 'Fat', 'Portion', 'Barcode', 'Source'];
const NUMBERS = ['kcal', 'protein', 'carbs', 'fat', 'portion'];
export const FOOD_NOTE = `# My foods

Foods for Ryan's macros, saved from a label. They are used on the Macros page of the Dinners site only, and never offered as a dinner. Energy is in kcal; divide kJ by 4.184.

| ${HEAD.join(' | ')} |
|${' --- |'.repeat(HEAD.length)}
`;

const cell = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().replace(/\\?\|/g, '\\|');
const plain = (c) => (c ?? '').replace(/\\\|/g, '|').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').trim();

function table(all) {
  const t = tableWith(all, 'food');
  if (!t) return null;
  const at = Object.fromEntries(HEAD.map((h) => [norm(h), t.rows[0].cells.findIndex((c) => norm(c) === norm(h))]));
  return at.kcal < 0 ? null : { ...t, at };
}

export function readFoods(text) { // [{ name, kcal, protein, carbs, fat, portion, liquid, each, barcode, source }]
  const t = table(lines(text)), by = new Map();
  for (const { cells } of t?.rows.slice(2) ?? []) {
    const get = (k) => plain(cells[t.at[k]]), name = get('food'), per = norm(get('per'));
    if (!name) continue;
    by.set(norm(name), { name, ...Object.fromEntries(NUMBERS.map((k) => [k, numberOf(get(k))])), liquid: /ml/.test(per), each: /^1(\s|$)|each|piece/.test(per), barcode: get('barcode').replace(/\D/g, ''), source: get('source') });
  }
  return [...by.values()].filter((f) => f.kcal !== null);
}

export function setFood(text, { was = null, to = null }) { // `was` is the name it had. Columns of your own stay
  if (!table(lines(text))) { if (!to) return text; text = text.trimEnd() + '\n\n' + FOOD_NOTE.split('\n').slice(-3).join('\n'); }
  const all = lines(text), t = table(all), first = t.rows[0].line, count = t.rows.length, name = (r) => norm(plain(r.cells[t.at.food]));
  const mine = [was, to?.name].filter(Boolean).map(norm), old = t.rows.slice(2).find((r) => name(r) === mine[0]) ?? t.rows.slice(2).find((r) => mine.includes(name(r)));
  if (!to && !old) return text;
  t.rows = t.rows.filter((r, i) => i < 2 || !mine.includes(name(r)));
  if (to) {
    const cells = old?.cells ?? t.rows[0].cells.map(() => ''), put = { ...to, food: to.name, per: to.each ? '1' : to.liquid ? '100 ml' : '100 g' };
    for (const [k, i] of Object.entries(t.at)) if (i >= 0) cells[i] = cell(put[k]);
    const next = t.rows.findIndex((r, i) => i > 1 && name(r) > norm(to.name));
    t.rows.splice(next < 0 ? t.rows.length : next, 0, { cells });
  }
  all.splice(first, count, ...rebuild(t));
  return all.join(eolOf(text));
}
