// Macros for recipes
// Location: Dev/Scripts/recipe-lib/macros.js
//
// Not a Dataview view. The recipe views load this file and call it like a module:
//   const macros = new Function(await app.vault.adapter.read("Dev/Scripts/recipe-lib/macros.js"))();
//
// Every ingredient has its macros once, per 100 g, in the note Personal/Food/Lists/Ingredient Macros.
// A recipe's macros are worked out from its ingredient list and divided by its servings.
//
// In a recipe's frontmatter, for Dataview, the dinner planner and the Dinners site:
//   kcal, protein, carbs, fat   per serving (grams, except kcal)
//   macros                      "estimated per serving", or "estimated per piece" when servings says
//                               "Makes 20 balls". Any other text, such as "own", or none at all means the
//                               figures were typed in: they are shown as they are and never replaced.
//
// Contains: reading the ingredient note, matching ingredients to it, the sums, and the frontmatter values.

const LIST_PATH = "Personal/Food/Lists/Ingredient Macros.md";
const KEYS = ["kcal", "protein", "carbs", "fat"];

// Weights in g (or ml) of units the note does not give for an ingredient.
const BASE = { g: 1, kg: 1000, mg: 0.001, oz: 28.35, lb: 453.6 };
const VOLUME = { ml: 1, l: 1000, tsp: 5, tbsp: 15, cup: 250, pt: 473, qt: 946 };
const ONE = {
  can: 400, slice: 25, handful: 30, bunch: 40, sprig: 1, stick: 40, clove: 5, pinch: 0.5, dash: 1,
  packet: 200, pack: 200, bottle: 500, head: 400, piece: 100, rib: 40, each: 100,
};
const UNMEASURED = 10;
// What a line says about an ingredient that its shopping-list name leaves out: [name, words in the line, row to use]
const VARIANTS = [
  ["eggs", /\byolks?\b/i, "egg yolk"],
  ["eggs", /\begg whites?\b|\bwhites only\b/i, "egg white"],
  ["chicken thigh", /\bskin (?:removed|off)\b|\bskinless\b/i, "chicken thigh without skin"],
];
const FREE = /^(?:ice|ice cubes?|(?:cold |hot |warm |boiling )*water)$/;

// ---------- the ingredient note ----------

const singular = (w) => w.replace(/ies$/, "y").replace(/(?<=o|ch|sh|x)es$/, "").replace(/(?<![su])s$/, "");
const words = (s) => String(s ?? "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(singular);
const number = (s) => { const n = parseFloat(String(s).replace(",", ".")); return Number.isFinite(n) ? n : null; };

// "each 55, slice 20, 100 ml 92, unmeasured 15, eaten 80%" -> { each: 55, slice: 20, ml: 0.92, ... eaten: 0.8 }
function parseWeights(text) {
  const out = {};
  for (const part of String(text ?? "").toLowerCase().split(/[,;](?!\d)/)) {
    const ml = part.match(/100\s*ml\s*=?\s*([\d.,]+)/);
    if (ml) { out.ml = number(ml[1]) / 100; continue; }
    const m = part.match(/([a-z]+)\s*=?\s*([\d.,]+)\s*(%?)/);
    if (m) out[m[1]] = m[3] ? number(m[2]) / 100 : number(m[2]);
  }
  return out;
}

// All tables in the note whose first column is "Ingredient". Columns are found by their header, so they can be
// moved. A row without a kcal number is skipped. The last of two rows with the same name counts.
function parseList(text) {
  const byName = new Map();
  let cols = null;
  for (const line of String(text ?? "").split(/\r?\n/)) {
    if (!/^\s*\|/.test(line)) { cols = null; continue; }
    const cells = line.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "").split(/(?<!\\)\|/).map((c) => c.trim());
    if (!cols) {
      const heads = cells.map((c) => c.toLowerCase());
      if (heads[0] !== "ingredient") continue;
      cols = Object.fromEntries([...KEYS, "weights"].map((k) => [k, heads.findIndex((h) => h.startsWith(k))]));
      continue;
    }
    const name = cells[0].replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1");
    const w = words(name);
    const kcal = number(cells[cols.kcal]);
    if (!w.length || kcal === null) continue;
    const row = { name, words: w, weights: parseWeights(cells[cols.weights]) };
    for (const k of KEYS) row[k] = number(cells[cols[k]]) ?? 0;
    byName.set(w.join(" "), row);
  }
  return byName;
}

// The exact name, or else the longest one that is part of it: "smoked streaky bacon" is bacon. The last word has
// to agree, because it says what a thing is: "tomato soup" is not tomatoes.
function find(list, name) {
  const w = words(name);
  const exact = list.get(w.join(" "));
  if (exact) return exact;
  let best = null;
  for (const row of list.values()) {
    if (row.words[row.words.length - 1] !== w[w.length - 1] || !row.words.every((x) => w.includes(x))) continue;
    if (!best || row.words.length > best.words.length) best = row;
  }
  return best;
}

// The row for one ingredient of a line. "beef mince, 5% fat" uses the row "beef mince 5% fat" when there is one.
function rowFor(list, item, line) {
  const fat = line.match(/(\d+)\s*% fat\b/i);
  const variant = VARIANTS.find(([name, re]) => name === item.name && re.test(line));
  const exact = (name) => list.get(words(name).join(" "));
  return (fat && exact(item.name + " " + fat[1] + "% fat")) || (variant && exact(variant[2])) || find(list, item.name);
}

// ---------- the sums ----------

function gramsOf(item, row) {
  const w = row.weights;
  let grams;
  if (item.qty === null) grams = w.unmeasured ?? UNMEASURED;
  else if (BASE[item.unit]) grams = item.qty * BASE[item.unit];
  else if (VOLUME[item.unit]) grams = item.qty * VOLUME[item.unit] * (w.ml ?? 1);
  else grams = item.qty * (w[item.unit || "each"] ?? ONE[item.unit || "each"] ?? 100);
  return grams * (w.eaten ?? 1);
}

// lines: ingredient lines as written, without headings. Returns the whole recipe:
// { total: { kcal, protein, carbs, fat }, items: [{ name, grams, kcal, ... }] by kcal, unknown: [names] }
function calculate(lines, list, lib) {
  const byName = new Map();
  const unknown = new Set();
  for (const line of lines) {
    for (const item of lib.parseItems(line, {})) {
      if (FREE.test(item.name)) continue;
      const row = rowFor(list, item, line);
      if (!row) { unknown.add(item.name); continue; }
      const grams = gramsOf(item, row);
      const sum = byName.get(item.name) ?? { name: item.name, grams: 0, kcal: 0, protein: 0, carbs: 0, fat: 0 };
      sum.grams += grams;
      for (const k of KEYS) sum[k] += (row[k] * grams) / 100;
      byName.set(item.name, sum);
    }
  }
  const items = [...byName.values()].sort((a, b) => b.kcal - a.kcal);
  const total = Object.fromEntries(KEYS.map((k) => [k, items.reduce((n, i) => n + i[k], 0)]));
  return { total, items, unknown: [...unknown] };
}

// What the servings field divides by: { n, per: "serving" | "piece" }, or null when it does not say
function yieldOf(servings) {
  const s = String(servings ?? "").trim();
  const people = s.match(/^(?:serves\s+)?(\d+)(?:\s*[-–]\s*(\d+))?(?:\s*(?:people|servings?|portions?))?$/i);
  if (people) return Number(people[1]) ? { n: people[2] ? (Number(people[1]) + Number(people[2])) / 2 : Number(people[1]), per: "serving" } : null;
  const pieces = s.match(/^makes\s+(?:about\s+)?(\d+)\s+(?!(?:g|kg|ml|l|tsp|tbsp|cups?|litres?|liters?)\b)\S/i);
  return pieces && Number(pieces[1]) ? { n: Number(pieces[1]), per: "piece" } : null;
}

const round = (v) => ({ kcal: v.kcal < 50 ? Math.round(v.kcal) : Math.round(v.kcal / 10) * 10, protein: Math.round(v.protein), carbs: Math.round(v.carbs), fat: Math.round(v.fat) });
const divide = (v, n) => Object.fromEntries(KEYS.map((k) => [k, v[k] / n]));

// The estimate for the frontmatter, rounded: { kcal, protein, carbs, fat, macros }, or null without servings
function estimate(sum, servings) {
  const y = yieldOf(servings);
  if (!y || !sum.items.length) return null;
  return { ...round(divide(sum.total, y.n)), macros: "estimated per " + y.per };
}

// ---------- the frontmatter ----------

// get(key) gives a frontmatter value. Returns { kcal, protein, carbs, fat, per, own } or null when there is no kcal
function stored(get) {
  const kcal = number(get("kcal"));
  if (kcal === null) return null;
  const label = String(get("macros") ?? "").trim();
  const out = { kcal, own: !/^estimated\b/i.test(label), per: /\bpiece\b/i.test(label) ? "piece" : "serving" };
  for (const k of KEYS.slice(1)) out[k] = number(get(k));
  return out;
}

const same = (a, b) => !!a && !!b && KEYS.every((k) => a[k] === b[k]) && a.per === (/\bpiece\b/.test(b.macros ?? "") ? "piece" : b.per ?? "serving");

// "640 kcal, 38 g protein, 52 g carbs, 28 g fat"
const text = (v) => [Math.round(v.kcal) + " kcal", ...KEYS.slice(1).filter((k) => v[k] !== null && v[k] !== undefined).map((k) => Math.round(v[k]) + " g " + k)].join(", ");

return { LIST_PATH, KEYS, parseList, find, calculate, yieldOf, estimate, stored, same, round, divide, text };
