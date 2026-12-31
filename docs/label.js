// The nutrition table of a pack, from the lines of text that label/reader.js read in a photo. Pure sums: no page. labelscan.js has the window.
// A reader makes mistakes, mostly a lost decimal point (8.7 g as 87g). A label says everything twice, as the energy follows from the
// macros and the serving from the 100 g, so the figures that agree with each other are the ones that are taken.
import { remainder } from './barcode.js';
import { KJ } from './intake.js';

const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const WORDS = { // how a row may start, in English, Afrikaans, French and Portuguese
  energy: ['energy', 'energie', 'energia', 'kilojoules', 'calories'],
  protein: ['protein', 'proteins', 'proteine', 'proteines', 'proteina', 'proteinas', 'proteien'],
  carbs: ['carbohydrate', 'carbohydrates', 'carbs', 'glucides', 'hidratos', 'koolhidrate', 'koolhidraat', 'carboidratos'],
  sub: ['saturated', 'saturates', 'saturadas', 'saturada', 'saturee', 'satures', 'trans', 'monounsaturated', 'polyunsaturated', 'sugar', 'sugars', 'sucre', 'sucres', 'acucar', 'acucares', 'suiker', 'omega', 'versadigde', 'which', 'cholesterol', 'polyols', 'starch'],
  fibre: ['fibre', 'fiber', 'fibres', 'fibra', 'vesel', 'dietary'],
  sodium: ['sodium', 'sodio', 'natrium', 'salt'],
  fat: ['fat', 'fats', 'lipids', 'lipidos', 'lipides', 'graisse', 'graisses', 'gordura', 'matieres', 'vet'],
};
export function apart(a, b, max) { // letters to change to get from one word to the other, up to max + 1
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
  return row[b.length];
}
export function nutrientOf(text) { // which row of the table a line starts, or ''
  const words = plain(text).replace(/\bof which:?\s*$/, '').match(/[a-z]{3,}/g) ?? [], hit = {};
  for (const w of words.slice(0, 8)) for (const [k, list] of Object.entries(WORDS)) {
    if (list.some((x) => { const max = x.length > 9 ? 3 : x.length > 6 ? 2 : x.length > 4 ? 1 : 0; return apart(w, x, max) <= max; })) hit[k] = true;
  }
  return ['sub', 'energy', 'protein', 'carbs', 'fibre', 'sodium', 'fat'].find((k) => hit[k]) ?? '';
}

// ---------- figures ----------

const digits = (s) => s.replace(/[OoDQ]/g, '0').replace(/[lI|]/g, '1').replace(/B/g, '8').replace(/S/g, '5');
const VALUE = /([<≤~]?)\s*([\dOoDQlIBS]+(?:\s?[.,]\s?[\dOoDQlIBS]+)?)\s*(k\s?[jJ1I]|kcal|cal|mg|mcg|[µμu]g|gg|g|ml|%)?/g;
export function valuesIn(text) { // the figures of a line that holds nothing else, or null: [{ n, raw, unit, less, at: its place in the line, from 0 to 1 }]
  const out = [], s = text.replace(/[*#()[\]/]/g, ' ');
  const rest = s.replace(VALUE, (all, less, num, unit, at) => {
    if (!/\d/.test(num) && !(unit && /^[OoDQ]+$/.test(num))) return all;
    const raw = digits(num).replace(/\s/g, '').replace(',', '.');
    out.push({ n: Number(raw), raw, unit: /^k\s?[j1i]$/i.test(unit ?? '') ? 'kJ' : /cal/.test(unit ?? '') ? 'kcal' : unit === 'gg' ? 'g' : unit ?? '', less: !!less, at: (at + all.length / 2) / Math.max(1, s.length) });
    return ' ';
  });
  return out.length && !/[\p{L}\d]/u.test(rest) ? out : null;
}
// What a figure may have been: as it was read, or with a decimal point that was lost, or with the g of its unit read as a 9 or 0
const bareZero = (raw) => !/\d0$/.test(raw);
function readings(v, units = false) { // units: the other figures of the column do have their g
  if (!v) return [];
  if (v.less) return [{ n: v.n < 1 ? 0 : v.n / 2, cost: 0 }];
  const nine = !v.unit && /9$/.test(v.raw) && v.raw.length > 1, nought = !v.unit && units && !bareZero(v.raw), out = [{ n: v.n, cost: nine && units ? .8 : 0 }], bare = !v.raw.includes('.');
  if (bare && v.raw.length > 1) out.push({ n: v.n / 10, cost: v.raw[0] === '0' ? -.5 : .6 });
  if (nine || nought) { const cut = Number(v.raw.slice(0, -1)); out.push({ n: cut, cost: nine && units ? 0 : .8 }); if (bare && v.raw.length > 2) out.push({ n: cut / 10, cost: nine && units ? .6 : 1.2 }); }
  return out;
}

// ---------- the table ----------

const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
export function upright(lines) { // turned so that the rows run level
  const wide = lines.filter((l) => l.w > 3 * l.h), a = wide.length ? middle(wide.map((l) => l.a)) : 0, c = Math.cos(a), s = Math.sin(a);
  return lines.map((l) => ({ ...l, x: l.x * c + l.y * s, y: l.y * c - l.x * s, a: l.a - a, left: l.x * c + l.y * s - l.w / 2, right: l.x * c + l.y * s + l.w / 2 }));
}
const SIZE = /(\d[\d\s]*(?:[.,]\s?\d+)?)\s*(g|ml|q)(?=[^a-z]|serv|$)/gi;
const sizes = (text) => [...text.replace(/(?<=\d)[Oo]|[Oo](?=\d)/g, '0').matchAll(SIZE)].map((m) => ({ at: (m.index + m[0].length / 2) / text.length, n: Number(m[1].replace(/\s/g, '').replace(',', '.')), ml: /ml/i.test(m[2]) })).filter((x) => x.n > 0);

function columnsOf(cells) { // figures under each other, also when the pack is bent
  const cols = [];
  for (const v of [...cells].sort((a, b) => a.y - b.y)) {
    const near = cols.map((c) => ({ c, last: c.at(-1) })).map(({ c, last }) => ({ c, off: Math.min(Math.abs(last.x - v.x), Math.abs(last.right - v.right), Math.abs(last.left - v.left)), reach: v.h * 1.3 })).filter((o) => o.off < o.reach).sort((a, b) => a.off - b.off)[0];
    if (near) near.c.push(v); else cols.push([v]);
  }
  return cols;
}

// lines: [{ text, x, y (the middle), w, h, a (the slope) }]. Gives { food: { kcal, protein, carbs, fat, portion, liquid }, found, fits, fixed, extra, basis } or null.
// fits: true when the energy agrees with the macros, false when not, null when that cannot be told. fixed: [{ key, was, now }]
export function readLabel(input) {
  const lines = upright(input.map((l) => ({ ...l, text: l.text.trim() }))), rows = [], cells = [];
  for (const l of lines) {
    const all = valuesIn(l.text);
    if (all) { all.forEach((v) => { const w = l.w / all.length, x = all.length === 1 ? l.x : l.left + l.w * v.at; cells.push({ ...v, x, y: l.y + Math.tan(l.a) * (x - l.x), h: l.h, left: x - w / 2, right: x + w / 2 }); }); continue; }
    if (!/\p{L}{3}/u.test(l.text) && !/fat/i.test(l.text)) continue;
    const key = nutrientOf(l.text), row = { ...l, key };
    rows.push(row);
    // The name and its figures read as one line
    const tail = key && key !== 'sub' && l.text.match(/^(\D{3,}?)\s*((?:[<≤~]?\s*\d[\d.,\s]*(?:kJ|kcal|mg|g)?\s*[/|]?\s*)+)$/i), list = tail && valuesIn(tail[2]);
    if (list) { const from = tail[1].length / l.text.length; list.forEach((v) => { const x = l.left + l.w * (from + (1 - from) * v.at), w = l.w * (1 - from) / list.length; cells.push({ ...v, x, y: l.y, h: l.h, left: x - w / 2, right: x + w / 2, own: row }); }); row.right = l.left + l.w * from; row.w *= from; row.x = row.left + row.w / 2; }
  }
  const named = rows.filter((r) => ['energy', 'protein', 'carbs', 'fat'].includes(r.key));
  if (new Set(named.map((r) => r.key)).size < 2) return null;
  const tall = middle(named.map((r) => r.h)), start = middle(named.map((r) => r.left)), protein = named.filter((r) => r.key === 'protein').at(-1);
  const from = Math.max(Math.min(...named.map((r) => r.y)) - tall, protein ? protein.y - 5 * tall : -Infinity); // not the badges with the energy above many tables

  // Which figure stands in which row. Every line of text can claim one, so that the sugar is not taken for the carbohydrate
  const table = cells.filter((v) => v.y > from && v.unit !== '%' && v.x > start);
  const slopes = rows.filter((o) => o.w > 3 * o.h);
  for (const r of rows) { const near = [...slopes].sort((a, b) => Math.abs(a.y - r.y) - Math.abs(b.y - r.y)).slice(0, 5).map((o) => o.a); r.bend = near.length ? middle(near) : 0; }
  // On a bent pack the rows do not run straight from the name to the figure, so a few slopes are tried and the best sums win
  let best = null;
  for (const base of ['bend', 'a', '']) for (const more of [0, -.04, .04]) {
    const got = solve({ lines, rows, table, tall, start, slope: (r) => (base ? r[base] : 0) + more });
    if (got && (!best || got.cost + Math.abs(more) * 5 < best.cost)) best = { ...got, cost: got.cost + Math.abs(more) * 5 };
  }
  if (!best || best.found < 2) return null;
  delete best.cost;
  return best;
}

const fitsRow = (v, key) => (key === 'energy' ? !/^m?g$/.test(v.unit) : ['protein', 'carbs', 'fat'].includes(key) ? !/^k|^m|c?g$/.test(v.unit) || v.unit === 'g' : true);
function solve({ lines, rows, table, tall, start, slope }) {
  const every = columnsOf(table).map((list) => {
    const pairs = list.flatMap((v) => rows.filter((r) => r === v.own || (!v.own && r.right < v.right && r.left < v.left && v.left - r.right < 25 * tall)).map((r) => ({ v, r, off: v.own ? 0 : Math.abs(r.y + slope(r) * (v.x - r.x) - v.y) }))).filter((p) => p.off < tall * .85).sort((a, b) => a.off - b.off);
    const by = new Map(), used = new Set();
    for (const { v, r } of pairs) if (fitsRow(v, r.key) && !by.has(r) && !used.has(v)) { by.set(r, v); used.add(v); }
    const get = (key) => { for (const [r, v] of [...by].sort((a, b) => a[0].y - b[0].y)) if (r.key === key) return v; return null; };
    const energy = list.find((v) => v.unit === 'kJ') ?? list.find((v) => v.unit === 'kcal') ?? get('energy');
    const at = { energy, protein: get('protein'), carbs: get('carbs'), fat: get('fat'), fibre: get('fibre') };
    const taken = new Set([...by].filter(([r]) => r.key).map(([, v]) => v));
    return { list, at, units: list.filter((v) => v.unit === 'g').length >= 3, free: list.filter((v) => !taken.has(v) && v !== energy && v.unit !== 'mg'), x: middle(list.map((v) => v.x)), left: Math.min(...list.map((v) => v.left)), right: Math.max(...list.map((v) => v.right)), n: Object.values(at).filter(Boolean).length };
  }).filter((c) => c.n >= 2 || c.list.length >= 2).sort((a, b) => a.x - b.x);
  if (!every.some((c) => c.n >= 2)) return null;

  // What each column is for, from the words above it
  const top = Math.min(...every.flatMap((c) => c.list.map((v) => v.y))) - tall * .4, above = lines.filter((l) => l.y < top + tall * .3 && l.y > top - tall * 9 && l.x > start && !/kj|contain/i.test(l.text));
  for (const c of every) c.said = [];
  for (const l of [...above].sort((a, b) => a.y - b.y)) for (const z of sizes(l.text)) { // one line may hold the heads of two columns
    const x = l.left + l.w * z.at, off = (c) => Math.abs(c.list[0].x - x), c = [...every].sort((a, b) => off(a) - off(b))[0];
    if (off(c) < tall * 4) c.said.push(z);
  }
  const text = lines.map((l) => l.text).join(' \n ');
  const cols = every.filter((c) => c.n >= 2);
  for (const c of cols) c.hundred = c.said.some((x) => x.n === 100);
  const speaks = lines.filter((l) => /serv|porti|porc|porç|biscuit|slice|each/i.test(l.text)).flatMap((l) => sizes(l.text));
  const near = lines.filter((l) => /serv/i.test(l.text)).flatMap((s) => lines.filter((l) => l !== s && Math.abs(l.x - s.x) < tall * 6 && Math.abs(l.y - s.y) < tall * 1.8).flatMap((l) => sizes(l.text)));
  let main = cols.find((c) => c.hundred && c.said.length === 1) ?? cols.find((c) => c.hundred), basis = main ? '100' : '';
  const size = [...(main ? [] : cols.slice(0, 1).flatMap((c) => c.said)), ...cols.filter((c) => c !== main).flatMap((c) => c.said), ...speaks, ...near].find((x) => x.n !== 100 && x.n < 1000) ?? null;
  // A serving under 100 g cannot have more energy than 100 g, so then the heads were matched with the wrong column
  const more = main?.at.energy && cols.find((c) => c !== main && c.at.energy && c.n >= 3 && c.at.energy.unit === main.at.energy.unit && c.at.energy.n > main.at.energy.n * 1.05);
  if (more && size && size.n < 100 && !more.said.some((x) => x.n === size.n)) main = more;
  if (!main) {
    const anywhere = sizes(text).some((x) => x.n === 100), full = cols.filter((c) => c.n >= 3), e = full.map((c) => c.at.energy?.n ?? 0);
    main = full[0] ?? cols[0];
    if (full.length > 1 && anywhere && e[1] > e[0] && (!size || size.n < 100)) main = full[1]; // the serving comes first on some packs
    basis = main.said.length && !main.hundred ? 'serving' : anywhere && !every.some((c) => !cols.includes(c) && c.said.some((x) => x.n === 100)) ? '100' : size ? 'serving' : '';
  }
  const other = cols.find((c) => c !== main && c.at.energy && c.n >= 3) ?? null;

  // ---------- the figures that agree ----------

  const KEYS = ['protein', 'carbs', 'fat'], unit = main.at.energy?.unit === 'kcal' ? 1 : KJ;
  const energies = main.at.energy ? [{ n: main.at.energy.n * (unit === 1 ? KJ : 1), cost: 0 }, null] : [null], fibre = readings(main.at.fibre, main.units).sort((a, b) => a.cost - b.cost)[0]?.n ?? 0;
  const shares = other ? [...new Set([size && size.n / 100, size && size.n / 1000, main.at.energy?.n && other.at.energy.n / main.at.energy.n].filter(Boolean))].filter((q) => q > .005 && q < 10 && (!main.at.energy?.n || Math.abs(other.at.energy.n / main.at.energy.n / q - 1) < .15)) : [];
  const share = shares[0] ?? null, limit = basis === '100' ? 101 : 1000;
  const choices = KEYS.map((k) => { const r = readings(main.at[k], main.units).filter((o) => o.n <= limit); return r.length ? r : [null]; });
  // A row whose name could not be read, between the ones that could: it may be the one that is missing
  const lost = KEYS.filter((k) => !main.at[k]);
  if (lost.length === 1 && main.at.energy) {
    const i = KEYS.indexOf(lost[0]), y = (k) => main.at[k]?.y;
    choices[i] = [null, ...main.free.filter((v) => (i === 0 ? v.y < y('carbs') : v.y > y(KEYS[i - 1]) && (i !== 1 || v.y < y('fat')))).flatMap((v) => readings(v).map((o) => ({ ...o, cost: o.cost + 1, v })))].filter((o) => !o || o.n <= limit);
  }
  let best = null;
  for (const e of energies) for (const p of choices[0]) for (const c of choices[1]) for (const f of choices[2]) {
    const got = [p, c, f], known = got.every(Boolean), sum = (p?.n ?? 0) + (c?.n ?? 0) + (f?.n ?? 0);
    let cost = got.reduce((n, o) => n + (o ? o.cost : 3), e ? 0 : 5), off = null;
    if (sum > limit) cost += 20;
    if (e) {
      const made = 17 * ((p?.n ?? 0) + (c?.n ?? 0)) + 37 * (f?.n ?? 0), room = Math.max(12, e.n * .05), miss = Math.min(Math.abs(made + 8 * fibre - e.n), Math.abs(made - e.n));
      if (known) { off = miss / room; cost += Math.min(4.5, off <= 1 ? off * .3 : off); } else if (made > e.n + room) cost += Math.min(12, (made - e.n) / room);
    }
    if (share) KEYS.forEach((k, i) => { // the same figure in the column of a serving
      const same = readings(got[i]?.v ? null : other.at[k], other.units);
      if (got[i] && same.length) cost += Math.min(1.5, ...same.map((o) => { const d = Math.abs(got[i].n * share - o.n); return d <= Math.max(.6 * (Number.isInteger(o.n) ? 1 : .1), o.n * .06) ? Math.max(0, o.cost) * .3 : 1.5; }));
    });
    if (basis !== '100') cost += sizes(text).some((x) => x.n === 100) ? 9 : 3; // the figures per 100 g are there, so better a gap than the small ones of a serving
    if (!best || cost < best.cost) best = { cost, e, got, off };
  }
  const round = (n) => (n === null ? null : Math.round(n * 10) / 10), scale = basis === 'serving' && size ? 100 / size.n : 1;
  const food = { kcal: best.e ? Math.round(best.e.n / KJ * scale) : null, portion: size?.n ?? null, liquid: false };
  KEYS.forEach((k, i) => { food[k] = best.got[i] ? round(best.got[i].n * scale) : null; });
  const per = main.said.find((x) => x.n === 100) ?? (basis === '100' ? sizes(text).find((x) => x.n === 100) : size);
  food.liquid = !!per?.ml;
  if (share && size && Math.abs(share * 1000 / size.n - 1) < .2) food.portion = round(share * 100); // 2,5 g read as 25 g
  if (!share && size && cols.some((c) => c !== main && c.said.includes(size))) food.portion = null; // nothing to check that number with
  const fixed = KEYS.flatMap((k, i) => (best.got[i]?.cost && main.at[k] && best.got[i].n !== main.at[k].n && main.at[k].raw[0] !== '0' && !(main.units && !main.at[k].unit) ? [{ key: k, was: main.at[k].raw, now: best.got[i].n }] : []));
  const extra = remainder(food, { fibre: fibre * scale });
  return { cost: best.cost, food, found: ['kcal', ...KEYS].filter((k) => food[k] !== null).length, fits: best.off === null ? null : best.off <= 1.6, fixed, extra, basis };
}
