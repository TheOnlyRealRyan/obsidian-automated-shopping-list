// From what is typed at a meal, such as "2 eggs, 75 g chocolate and a flat white", to separate foods with their macros.
// Pure sums: no page and no notes. What a food is worth comes from, in this order: My Foods, a recipe, an earlier line with typed
// figures, and the lists (what is weighed cooked in as-eaten form, the vault's Ingredient Macros, the everyday foods).
import { lib, macros as M } from './vault-scripts.js';
import { AS_EATEN, EVERYDAY } from './everyday.js';
import { listFrom } from './macros.js';
import { norm } from './vault.js';
import { MACROS } from './mealnote.js';

export const KJ = 4.184;
// "850 kJ", "850" with the unit "kJ", "203 kcal" and "203" as kcal, or null. Everything is kept and shown in kcal
export function kcalOf(value, unit = 'kcal') {
  const m = String(value ?? '').trim().match(/^(\d+(?:[.,]\d+)?)\s*(kj|kcals?|cals?)?$/i);
  if (!m) return null;
  const n = Number(m[1].replace(',', '.'));
  return /^kj$/i.test(m[2] ?? unit) ? Math.round(n / KJ) : n;
}

const round = (n) => Math.round(n * 10) / 10;
export const tidy = (v) => Object.fromEntries(MACROS.map((k) => [k, v[k] === null || v[k] === undefined ? null : k === 'kcal' ? Math.round(v[k]) : round(v[k])]));
export const times = (v, n) => tidy(Object.fromEntries(MACROS.map((k) => [k, v[k] === null || v[k] === undefined ? null : v[k] * n])));

// ---------- the lists ----------

export function lists(note) { // { eaten: for a meal, raw: for "dry" and "raw" }, both name -> row
  const raw = new Map([...EVERYDAY, ...listFrom(note)]);
  return { raw, eaten: new Map([...raw, ...AS_EATEN]) };
}

// ---------- reading one food ----------

const NUM = '(?:\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+\\s*[¼½¾⅓⅔⅛]|[¼½¾⅓⅔⅛]|\\d+(?:[.,]\\d+)?)';
const UNITS = { // unit -> its name, grams or ml of one, and whether that is a volume
  g: ['g', 1], gr: ['g', 1], gram: ['g', 1], kg: ['kg', 1000], ml: ['ml', 1, true], l: ['l', 1000, true], litre: ['l', 1000, true], liter: ['l', 1000, true],
  tsp: ['tsp', 5, true], teaspoon: ['tsp', 5, true], tbsp: ['tbsp', 15, true], tablespoon: ['tbsp', 15, true], cup: ['cup', 250, true], glass: ['glass', 250, true], glasse: ['glass', 250, true], mug: ['mug', 300, true], tot: ['tot', 25, true], shot: ['shot', 25, true],
  ...Object.fromEntries(['slice', 'can', 'tin', 'bottle', 'packet', 'pack', 'handful', 'piece', 'scoop', 'bowl', 'block', 'square', 'slab', 'pint', 'clove', 'pinch', 'serving', 'portion', 'plate'].map((u) => [u, [u === 'tin' ? 'can' : u === 'pack' ? 'packet' : u === 'portion' ? 'serving' : u]])),
};
const ONE = { slice: 25, can: 330, bottle: 330, packet: 100, handful: 30, clove: 5, pinch: 0.5, pint: 500 }; // grams of one, when the row does not say
const NO_GUESS = ['plate', 'bowl', 'scoop', 'block', 'square', 'slab', 'piece', 'serving', '']; // counted: only a row's own weight for one will do
const one = (w) => w.replace(/^(cook|p|smooth|brown|gummy|vegg)ies$/, '$1ie').replace(/ies$/, 'y').replace(/(?<=o|ch|sh|x)es$/, '').replace(/(?<![su])s$/, '');
const words = (s) => String(s ?? '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(one);
export const keyOf = (s) => words(s).join(' ');
const LEAD = new RegExp(`^(${NUM})(?:\\s*[-–]\\s*(${NUM}))?\\s*(?:x\\s+)?`, 'i');
const TAIL = new RegExp(`^(.*[^\\d\\s,.x])\\s*[,:]?\\s+(${NUM})\\s*(kg|grams?|g|ml|l)$`, 'i');

export function read(chunk) { // { qty: null without an amount, unit: '' when counted, food, text, kcal: when typed along }
  let s = String(chunk).replace(/\s+/g, ' ').trim(), kcal = null;
  const e = s.match(/[(,]?\s*\b(\d+(?:[.,]\d+)?)\s*(kj|kcals?|cals?|calories)\b\s*\)?\s*/i);
  if (e && s.replace(e[0], '').trim()) { kcal = kcalOf(e[1], /kj/i.test(e[2]) ? 'kJ' : 'kcal'); s = s.replace(e[0], ' ').replace(/\s+/g, ' ').trim(); }
  s = s.replace(/^(?:an?|one)\s+(?=\S)/i, '1 ').replace(/^(?:1 )?half\s+(?:an?\s+|of\s+an?\s+)?/i, '0.5 ').replace(/^(?:1 )?(?:couple of|couple)\s+/i, '2 ').replace(/^two\s/i, '2 ').replace(/^three\s/i, '3 ').replace(/^(?:some|the|my)\s+/i, '');
  if (!LEAD.test(s) && /^[a-z]+ of \S/i.test(s) && UNITS[s.split(' ')[0].toLowerCase()]) s = '1 ' + s; // "bowl of cereal"
  if (/^2[- ]minute noodles?$/i.test(s)) s = '1 ' + s;
  s = s.replace(/\b2[- ]minute noodles?/i, 'instant noodles');
  const t = s.match(TAIL); if (t && !LEAD.test(s)) s = `${t[2]} ${t[3]} ${t[1]}`; // "chocolate 75 g"
  const m = s.match(LEAD);
  if (!m) return { qty: null, unit: '', food: s, text: s, kcal };
  const qty = lib.parseNum(m[2] ?? m[1]);
  let rest = s.slice(m[0].length), unit = '';
  const u = rest.match(/^([a-z]+)\.?(?=\s|$)\s*(?:of\s+)?/i), known = u && (UNITS[u[1].toLowerCase()] ?? UNITS[u[1].toLowerCase().replace(/s$/, '')]);
  if (known && rest.length > u[0].length) { unit = known[0]; rest = rest.slice(u[0].length); }
  rest = rest.trim();
  if (!rest || !/\p{L}/u.test(rest)) return { qty: null, unit: '', food: s, text: s, kcal };
  if (keyOf(rest) === 'chip' && unit === 'packet') rest = 'crisps';
  return { qty, unit, food: rest, text: s, kcal };
}

const amount = (n) => String(Math.round(n * 100) / 100);
const MANY = { slice: 'slices', can: 'cans', bottle: 'bottles', packet: 'packets', handful: 'handfuls', piece: 'pieces', scoop: 'scoops', bowl: 'bowls', block: 'blocks', square: 'squares', slab: 'slabs', serving: 'servings', cup: 'cups', glass: 'glasses', mug: 'mugs', tot: 'tots', shot: 'shots', pint: 'pints', clove: 'cloves', plate: 'plates' };
export const written = ({ qty, unit, food }) => (qty === null ? food : [amount(qty), qty > 1 ? MANY[unit] ?? unit : unit, food].filter(Boolean).join(' '));

function gramsOf({ qty, unit }, row) { // null when one of it has no known weight
  const w = row.weights ?? {}, own = w[unit || 'each'], volume = Object.values(UNITS).find((u) => u[0] === unit && u[1]);
  const each = own ?? (unit && NO_GUESS.includes(unit) ? w.each : undefined) ?? (volume ? volume[1] * (volume[2] ? w.ml ?? 1 : 1) : ONE[unit]);
  return each === undefined ? null : qty * each * (w.eaten ?? 1);
}

function rowOf(food, { eaten, raw }) {
  const dry = /\b(raw|dry|dried|uncooked)\b/i.test(food), list = dry && !eaten.get(keyOf(food)) ? raw : eaten;
  const exact = (s) => list.get(keyOf(s)), bare = food.replace(/\b(?:cooked|boiled|steamed|baked|plain|fresh|raw|dry|uncooked|large|small|medium|big)\b/gi, ' ').replace(/\s+/g, ' ').trim();
  if (/^(?:cooked|grilled|baked|roast(?:ed)?|braaied)\b.*\bchicken(?: (?:breasts?|fillets?|thighs?))*$/i.test(food)) return exact('grilled chicken');
  return exact(food) ?? (bare && exact(bare)) ?? (bare && M.find(list, lib.normaliseName(bare, {}))) ?? null;
}

// ---------- what was logged before ----------

// { by: food -> { food, n, meals, amounts: [{ qty, unit, n, last }], own: the last line with typed figures }, whole: line -> entry }
export function habits(log) { // log: lines of the note, any order
  const by = new Map(), whole = new Map();
  for (const m of [...log].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))) {
    if (m.meal === 'dinner') continue; // what was ordered for the whole table
    const parts = pieces(m.name);
    if (m.kcal !== null) whole.set(norm(m.name), m);
    for (const p of parts) {
      const r = read(p), key = keyOf(r.food);
      if (!key || r.kcal !== null) continue;
      const h = by.get(key) ?? { food: r.food, n: 0, meals: {}, amounts: [], own: null, last: '' };
      h.n++; h.last = m.date; h.food = r.food; h.meals[m.meal] = (h.meals[m.meal] ?? 0) + 1;
      if (r.qty !== null) {
        let a = h.amounts.find((x) => x.qty === r.qty && x.unit === r.unit);
        if (!a) h.amounts.push(a = { qty: r.qty, unit: r.unit, n: 0, last: '' });
        a.n++; a.last = m.date;
        if (parts.length === 1 && m.kcal !== null && !m.est) h.own = { qty: r.qty, unit: r.unit, v: m, date: m.date };
      }
      by.set(key, h);
    }
  }
  return { by, whole };
}
export const usual = (h) => [...(h?.amounts ?? [])].sort((a, b) => b.n - a.n || (a.last < b.last ? 1 : -1))[0] ?? null;

// ---------- macros ----------

const same = (a, b) => a.unit === b.unit || (['g', 'ml', 'kg', 'l'].includes(a.unit) && ['g', 'ml', 'kg', 'l'].includes(b.unit));
const inG = (a) => a.qty * (a.unit === 'kg' || a.unit === 'l' ? 1000 : 1);

// My Foods by its name, or by two or more words that only one of them has: "whole nut" is "Cadbury Whole Nut"
export function savedFood(food, mine) {
  const w = words(food), key = w.join(' '), exact = mine.find((f) => keyOf(f.name) === key);
  if (exact || w.length < 2) return exact ?? null;
  const some = mine.filter((f) => { const has = words(f.name); return w.every((x) => has.includes(x)); });
  return some.length === 1 ? some[0] : null;
}

// ctx: { mine: My Foods, lists, habits, recipe: name -> { name, v: one serving, own, pot: { grams, servings } } or null }
// Gives { text: the line, food, grams, v, est, details: the working, kind } with v null and `ask`: 'macros' or 'amount' or 'pot' when it is not known
export function weighOne(chunk, ctx) {
  const r = read(chunk), key = keyOf(r.food), h = ctx.habits.by.get(key), out = (o) => ({ text: r.plain ? r.food : written(r), food: r.food, grams: null, v: null, est: true, details: '', kind: '', ...o });
  if (r.kcal !== null) return out({ v: { kcal: r.kcal, protein: null, carbs: null, fat: null }, est: false, kind: 'typed' });
  const f = savedFood(r.food, ctx.mine), rec = f ? null : ctx.recipe(r.food);

  if (rec) {
    const weight = ['g', 'kg', 'ml', 'l'].includes(r.unit), n = r.qty === null ? 1 : weight ? (rec.pot ? (inG(r) / rec.pot.grams) * rec.pot.servings : null) : r.qty;
    if (n === null) return out({ text: rec.name, food: rec.name, kind: 'recipe', ask: 'pot', grams: inG(r) });
    const share = Math.round(n * 100) / 100;
    return out({ text: rec.name, food: rec.name, kind: 'recipe', servings: share, v: rec.v && times(rec.v, share), est: !rec.own, details: servingsText(share, weight ? { plate: inG(r), pot: rec.pot.grams } : null), ...(rec.v ? {} : { ask: 'macros' }) });
  }

  const row = f || rowOf(r.food, ctx.lists);
  if (r.qty === null) { // the amount he normally has, else one of it
    const u = usual(h);
    if (u) Object.assign(r, { qty: u.qty, unit: u.unit, usual: true });
    else if (f) Object.assign(r, f.each || !f.portion ? { qty: f.each ? 1 : null, unit: '' } : { qty: f.portion, unit: f.liquid ? 'ml' : 'g' });
    else if (row?.weights.each) Object.assign(r, { qty: 1, unit: '', plain: true }); // "flat white" stays so, without a 1
  }
  const known = { usual: !!r.usual, qty: r.qty, unit: r.unit };
  if (f) {
    if (r.qty === null) return out({ ...known, food: f.name, kind: 'mine', ask: 'amount' });
    const heavy = ['g', 'kg', 'ml', 'l'].includes(r.unit), grams = heavy ? inG(r) : !r.unit || NO_GUESS.includes(r.unit) || ONE[r.unit] ? (f.portion ? r.qty * f.portion : null) : gramsOf(r, { weights: {} });
    if (f.each) { const n = heavy ? (f.portion ? grams / f.portion : null) : r.qty; return n === null ? out({ ...known, food: f.name, kind: 'mine', ask: 'amount' }) : out({ ...known, food: f.name, kind: 'mine', grams, est: false, v: times(f, n) }); }
    return grams === null ? out({ ...known, food: f.name, kind: 'mine', ask: 'amount' }) : out({ ...known, food: f.name, kind: 'mine', grams, est: false, v: times(f, grams / 100), details: working(grams, f.kcal, f.liquid ? 'ml' : 'g') });
  }
  const own = h?.own; // typed the last time, so in proportion now
  if (own && r.qty !== null && same(own, r)) {
    const n = ['g', 'ml', 'kg', 'l'].includes(r.unit) ? inG(r) / inG(own) : r.qty / own.qty;
    return out({ ...known, kind: 'before', est: false, date: own.date, grams: ['g', 'ml', 'kg', 'l'].includes(r.unit) ? inG(r) : null, v: times(own.v, n) });
  }
  if (!row) return out({ ...known, ask: 'macros' });
  const grams = r.qty === null ? null : gramsOf(r, row);
  if (grams === null) return out({ ...known, kind: 'list', ask: 'amount' });
  const as = keyOf(row.name) === key ? '' : row.name;
  return out({ ...known, kind: 'list', grams, as, v: times(row, grams / 100), details: working(grams, row.kcal, 'g', as) });
}

const working = (grams, kcal, unit, as = '') => `${amount(Math.round(grams * 10) / 10)} ${unit} at ${amount(kcal)} kcal per 100 ${unit}${as ? `, counted as ${as}` : ''}`;
export const servingsText = (n, w) => (n === 1 && !w ? '' : `${amount(n)} ${n === 1 ? 'serving' : 'servings'}${w ? `, ${Math.round(w.plate)} of ${Math.round(w.pot)} g` : ''}`);
export const servingsIn = (details) => Number(String(details ?? '').match(/^(\d+(?:\.\d+)?) servings?\b/)?.[1] ?? 1);
export const potIn = (details) => { const m = String(details ?? '').match(/^(\d+(?:\.\d+)?) servings?, (\d+) of (\d+) g$/); return m ? { plate: Number(m[2]), grams: Number(m[3]) } : null; };

// ---------- several foods ----------

const DISH = /\b(?:sandwich(?:es)?|wraps?|toasties?|rolls?|pizzas?|burgers?|pies?|omelettes?)$/i; // "cheese and tomato sandwich" is one food, "2 eggs and a wrap" are two
const joined = (s) => DISH.test(s) && !/\s(?:and|with|plus|&|on)\s+(?:an?\s|[\d½¼¾])/i.test(s);
export function pieces(text, whole = () => false) { // the text cut into foods. `whole`: names that stay together, such as "Mac and cheese"
  return String(text).split(/[\n;]|\s\+\s|,(?!\d)|(?<=\p{L}),(?=\d)/u).map((s) => s.trim()).filter(Boolean)
    .flatMap((s) => (whole(s) || joined(s) ? [s] : s.split(/\s(?:and|with|plus|&)\s|\son\s(?=\S)/i).map((x) => x.trim()).filter(Boolean)));
}

export function intake(text, ctx) { // [{ text, v, ... }], one for each food
  const said = String(text).trim(), before = ctx.habits.whole.get(norm(said)), parts = (s) => pieces(s, (x) => { const f = read(x).food; return !!(savedFood(f, ctx.mine) || ctx.recipe(f) || ctx.lists.eaten.has(keyOf(f))); });
  if (!said) return [];
  if (before && !before.est && parts(said).length > 1) return [{ text: before.name, food: before.name, grams: null, v: tidy(before), est: false, details: before.details, kind: 'before', date: before.date }]; // a whole meal with typed figures, again
  return parts(said).map((p) => weighOne(p, ctx));
}

// ---------- while typing ----------

// What the last food in the box may become: [{ text: for the whole box, label, note }], the likeliest first
export function complete(text, ctx, meal, names = [], limit = 6) {
  const cut = Math.max(...[...String(text).matchAll(/[\n;+]|,(?!\d)|\s(?:and|with|on)\s/gi)].map((m) => m.index + m[0].length), 0), head = text.slice(0, cut).replace(/\s*$/, (x) => (cut ? ' ' : x)), last = read(text.slice(cut)), q = words(last.food), fresh = !text.slice(cut).trim();
  if (fresh && cut) return [];
  const found = new Map(), put = (food, score, line, note) => { const k = keyOf(food); if (!found.has(k) || found.get(k).score < score) found.set(k, { score, label: line, note, text: head + line }); };
  const fits = (name) => { const w = words(name); return fresh ? 1 : q.length && q.every((x, i) => w.some((y) => (i < q.length - 1 ? y === x || y.startsWith(x) : y.startsWith(x)))) ? (w[0].startsWith(q[0]) ? 2 : 1) : 0; };
  const typed = (food) => written({ ...last, food });
  for (const h of ctx.habits.by.values()) {
    const s = fits(h.food), u = usual(h);
    if (s) put(h.food, 40 + s * 5 + Math.min(h.n, 20) + (h.meals[meal] ? 8 : 0), last.qty !== null ? typed(h.food) : u ? written({ ...u, food: h.food }) : h.food, u?.n > 1 && last.qty === null ? 'usual' : 'had before');
  }
  for (const f of ctx.mine) { const s = fits(f.name); if (s) put(f.name, (found.has(keyOf(f.name)) ? 0 : 30) + s * 5, last.qty !== null ? typed(f.name) : f.each || !f.portion ? (f.each ? '1 ' : '') + f.name : written({ qty: f.portion, unit: f.liquid ? 'ml' : 'g', food: f.name }), 'My foods'); }
  if (!fresh) {
    for (const n of names) { const s = fits(n); if (s) put(n, 15 + s * 5, last.qty !== null ? typed(n) : n, 'recipe'); }
    for (const r of ctx.lists.eaten.values()) { const s = fits(r.name); if (s) put(r.name, s * 5 + (r.words.length === q.length ? 3 : 0) - r.words.length, typed(r.name), ''); }
  }
  return [...found.values()].filter((x) => fresh || norm(x.text) !== norm(text)).sort((a, b) => b.score - a.score || a.label.length - b.label.length).slice(0, limit);
}
