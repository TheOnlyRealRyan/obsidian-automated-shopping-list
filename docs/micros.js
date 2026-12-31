// Vitamins and minerals. Every row of the ingredient lists has its figures per 100 g in micro-list.js (made by tools/micros.py), so
// a meal's are worked out from what it is made of, the way its macros are. Pure sums: no page. nutrients.js has the windows.
import { EATEN, FIGURES, RAW } from './micro-list.js';
import { lib, macros as M } from './vault-scripts.js';
import { keyOf, pieces, read, rowOf, savedFood, servingsIn, weighOne } from './intake.js';
import { cupIn, cupParts } from './drinks.js';
import { isSkipped } from './goalsums.js';
import { kindOf, left, readCooking, typedWay } from './cooked.js';
import { norm } from './vault.js';

// In the order of the figures. `goal` is the reference value for people of 4 years and older on South African food labels (Annexure 3
// of R146 of 2010), and for potassium, which has none there, WHO's guideline. Sodium is a limit of WHO, so less is better
export const MICROS = [
  ['b1', 'B1 (Thiamine)', 'mg', 1.2], ['b2', 'B2 (Riboflavin)', 'mg', 1.3], ['b3', 'B3 (Niacin)', 'mg', 16], ['b5', 'B5 (Pantothenic acid)', 'mg', 5], ['b6', 'B6 (Pyridoxine)', 'mg', 1.7],
  ['b12', 'B12 (Cobalamin)', 'mcg', 2.4], ['choline', 'Choline', 'mg', 550], ['folate', 'Folate', 'mcg', 400], ['a', 'Vitamin A', 'mcg', 900], ['c', 'Vitamin C', 'mg', 100],
  ['d', 'Vitamin D', 'mcg', 15], ['e', 'Vitamin E', 'mg', 15], ['k', 'Vitamin K', 'mcg', 120],
  ['calcium', 'Calcium', 'mg', 1300], ['copper', 'Copper', 'mg', .9], ['iron', 'Iron', 'mg', 18], ['magnesium', 'Magnesium', 'mg', 420], ['manganese', 'Manganese', 'mg', 2.3],
  ['phosphorus', 'Phosphorus', 'mg', 1250], ['potassium', 'Potassium', 'mg', 3510], ['selenium', 'Selenium', 'mcg', 55], ['sodium', 'Sodium', 'mg', 2000], ['zinc', 'Zinc', 'mg', 11],
].map(([key, name, unit, goal], i) => ({ key, name, unit, goal, i, group: i < 13 ? 'vitamins' : 'minerals', limit: key === 'sodium' }));
export const GROUPS = { vitamins: 'Vitamins', minerals: 'Minerals' };
const N = MICROS.length, none = () => Array(N).fill(0);

// ---------- the figures of a food ----------

let tables = null;
function table() { // { raw, eaten }: name -> { name, words, f }, as intake.js has its lists
  if (tables) return tables;
  const rows = FIGURES.split('\n').map((l) => l.split(',').map((x) => (x === '' ? null : Number(x))));
  const read = (text) => text.split('\n').flatMap((l) => { const [i, ...names] = l.split('|'); return names.map((name) => [keyOf(name), { name, words: keyOf(name).split(' '), f: rows[i] }]); });
  const raw = new Map(read(RAW));
  return (tables = { raw, eaten: new Map([...raw, ...read(EATEN)]) });
}
export function figures(name, eaten = false) { // per 100 g, or null for a food that is not like any in the list
  const list = table()[eaten ? 'eaten' : 'raw'];
  return (list.get(keyOf(name)) ?? M.find(list, name))?.f ?? null;
}

// ---------- a recipe ----------

// The vault's own sums know four columns. Vitamins and minerals go through them four at a time, so amounts, weights and names are
// read exactly as they are for the macros. The last column marks an ingredient without figures
const columns = new WeakMap();
function columnsOf(list) {
  if (!columns.has(list)) {
    const rows = [...list].map(([k, row]) => { const f = figures(row.name); return [k, row, [...(f ?? none()).map((x) => x ?? 0), f ? 0 : 1]]; });
    columns.set(list, Array.from({ length: (N + 1) / 4 }, (_, g) => new Map(rows.map(([k, row, f]) => [k, { ...row, ...Object.fromEntries(M.KEYS.map((key, j) => [key, f[g * 4 + j]])) }]))));
  }
  return columns.get(list);
}
// What the steps leave of each ingredient: name -> the part of every figure that is left, with { cooks, read, said, cooked, raw } for the window
function cooking(r, list) {
  const items = [], share = new Map(), cooked = new Set(), raw = new Set();
  let group = '';
  for (const line of r.ingredients.split('\n')) {
    if (/^#/.test(line)) { group = line.replace(/^#+\s*/, ''); continue; }
    if (line.trim()) for (const x of M.calculate([line], list, lib).items) { const row = M.find(list, x.name); items.push({ name: x.name, grams: x.grams, line, group, kind: kindOf(row?.name ?? x.name, row?.kcal ?? null) }); }
  }
  const steps = [r.directions, ...(r.extra ?? []).filter((x) => x.title === 'To finish').map((x) => x.text)].join('\n'), { items: ways, ...is } = readCooking(items, steps, r.cooked);
  const total = new Map(), weigh = (x) => x.grams || 1e-6;
  for (const x of items) total.set(x.name, (total.get(x.name) ?? 0) + weigh(x));
  items.forEach((x, i) => { // the same ingredient on two lines counts by weight, such as tomatoes in the sauce and in the salad
    const { way, raw: stays } = ways[i], keep = way ? left(x.kind, way) : null, part = weigh(x) / total.get(x.name), all = share.get(x.name) ?? none();
    share.set(x.name, all.map((n, j) => n + part * (keep ? stays + (1 - stays) * (keep[MICROS[j].key] ?? 1) : 1)));
    if (x.kind) { if (way) cooked.add(x.name); if (!way || stays) raw.add(x.name); }
  });
  return { share, is: { ...is, said: r.cooked || '', cooked: [...cooked], raw: [...raw] } };
}
// `r`: the recipe that the lines are from, to take off what cooking destroys. Without it the figures are those of raw ingredients
export function recipeMicros(lines, list, n = 1, r = null) { // { parts: [{ name, grams, f }] of one of `n` portions, unknown: [names], cooking }
  const by = new Map(), unknown = new Set();
  columnsOf(list).forEach((rows, g) => {
    const sum = M.calculate(lines, rows, lib);
    for (const name of sum.unknown) unknown.add(name);
    for (const item of sum.items) {
      if (!by.has(item.name)) by.set(item.name, { name: item.name, grams: item.grams / n, f: [] });
      M.KEYS.forEach((key, j) => { by.get(item.name).f[g * 4 + j] = item[key] / n; });
    }
  });
  const parts = [...by.values()];
  for (const p of parts) if (p.f.pop() > 0) { unknown.add(p.name); p.none = true; }
  const heat = r && cooking(r, list);
  if (heat) for (const p of parts) { const s = heat.share.get(p.name); if (s) p.f = p.f.map((x, i) => x * s[i]); }
  return { parts: parts.filter((p) => !p.none), unknown: [...unknown], cooking: heat?.is ?? null };
}

// ---------- a line of a meal ----------

const scaled = (parts, by) => parts.map((p) => ({ ...p, grams: p.grams * by, f: p.f.map((x) => (x === null ? null : x * by)) }));
const part = (name, f, grams) => ({ name, grams, f: f.map((x) => (x === null ? null : (x * grams) / 100)) });
const PLAIN = { by: new Map(), whole: new Map() };

function foodOf(text, ctx, line = null) { // one food in words: { parts, unknown }. line: what was logged, when it is this food alone
  const missing = { parts: [], unknown: [text] }, r = read(text), x = weighOne(text, { ...ctx, habits: PLAIN }), mine = savedFood(r.food, ctx.mine);
  if (!mine && ctx.recipe(r.food)) { const m = ctx.micros(ctx.recipe(r.food).name); return m && x.servings ? { parts: scaled(m.parts, x.servings), unknown: m.unknown } : missing; }
  const row = rowOf(mine?.name ?? r.food, ctx.lists), f = row ? figures(row.name, ctx.lists.eaten.get(keyOf(row.name)) === row) : null;
  if (!f) return missing;
  const kind = kindOf(row.name, row.kcal), way = f === figures(row.name) ? typedWay(text, kind) : '', keep = way && left(kind, way); // what is listed as eaten is cooked already
  const said = line?.details.match(/^(\d+(?:\.\d+)?) (?:g|ml) at /), per = mine && !mine.each ? mine.kcal : row.kcal;
  const grams = said ? Number(said[1]) : x.grams ?? (line?.kcal != null && per > 0 ? (line.kcal / per) * 100 : line?.kcal === 0 && row.kcal === 0 ? 0 : null);
  return grams === null ? missing : { parts: [part(mine?.name ?? r.food, keep ? f.map((x, i) => (x === null ? null : x * (keep[MICROS[i].key] ?? 1))) : f, grams)], unknown: [] };
}

// ctx: what intake.js needs, with micros: name of a recipe -> recipeMicros() of one portion. `line.about` says what a takeaway was
export function lineMicros(line, ctx) {
  if (isSkipped(line)) return { parts: [], unknown: [] };
  if (line.kcal === null) return { parts: [], unknown: [line.name] };
  const cup = cupIn(line);
  if (cup) return { parts: cupParts(cup.kind, cup).map(([name, grams]) => part(name, figures(name, true), grams)), unknown: [] };
  if (ctx.recipe(line.name)) { const m = ctx.micros(line.name); return m ? { parts: scaled(m.parts, servingsIn(line.details)), unknown: m.unknown } : { parts: [], unknown: [line.name] }; }
  const whole = (s) => { const food = read(s).food; return !!(savedFood(food, ctx.mine) || ctx.recipe(food) || ctx.lists.eaten.has(keyOf(food))); };
  const list = pieces(line.about || line.name, whole), found = list.map((p) => foodOf(p, ctx, list.length === 1 && !line.about ? line : null));
  return { parts: found.flatMap((x) => x.parts), unknown: line.about && found.every((x) => !x.parts.length) ? [line.name] : found.flatMap((x) => x.unknown) };
}

// ---------- sums ----------

export const sumMicros = (parts) => parts.reduce((all, p) => all.map((n, i) => n + (p.f[i] ?? 0)), none());
// own: { name in small letters: goal } of the goals note. needs: { key: goal } for someone's age, gender and kcal (nutrition.js), in place of the label values
export const goalsWith = (own, needs = null) => Object.fromEntries(MICROS.map((m) => [m.key, own?.[norm(m.name)] ?? needs?.[m.key] ?? m.goal]));
// How full a group is, in whole percent: the average of its nutrients, where more than the goal of one makes up for no other
export function score(sum, group, goals) {
  const list = MICROS.filter((m) => m.group === group && !m.limit);
  return Math.floor((list.reduce((n, m) => n + Math.min(1, sum[m.i] / goals[m.key]), 0) / list.length) * 100 + 1e-9);
}
export const amount = (n) => (n >= 100 ? Math.round(n).toLocaleString('en-ZA').replace(/[\s\u00a0,]/g, ' ') : n >= 10 ? String(Math.round(n * 10) / 10) : String(Math.round(n * 100) / 100));
