// Made by tools/vault_scripts.py from the vault's own scripts. Edit those, not this file.

export const lib = (() => {
// Shared recipe helpers
// Location: Dev/Scripts/recipe-lib/lib.js
//
// Not a Dataview view. The recipe views load this file and call it like a module:
//   const lib = new Function(await app.vault.adapter.read("Dev/Scripts/recipe-lib/lib.js"))();
//
// Contains: quantity scaling for the recipe-scaler, ingredient parsing and aggregation for the
// shopping list, and the per-recipe multiplier (frontmatter key "scale") shared by the scaler,
// the dinner planner and the shopping list.

// ---------- quantity parsing and formatting ----------

const UNICODE = { "¼": 1 / 4, "½": 1 / 2, "¾": 3 / 4, "⅓": 1 / 3, "⅔": 2 / 3, "⅛": 1 / 8 };
const NUM =
  "(?:\\d+\\s+and\\s+\\d+/\\d+|\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+\\s*[¼½¾⅓⅔⅛]|[¼½¾⅓⅔⅛]|\\d+(?:[.,]\\d+)?)";
const LEAD_RE = new RegExp("^(" + NUM + ")(?:\\s*[-–]\\s*(" + NUM + "))?");
const TOKEN_RE = new RegExp("(" + NUM + ")(\\s*[-–]\\s*" + NUM + ")?(\\s*[A-Za-z]+)?", "g");
const PREFIX_RE = /^(?:[▢☐□•]\s*|\*\*|__|-\s+)*/;

const METRIC = /^(g|gr|gram|grams|kg|kilogram|kilograms|mg|ml|millilitre|millilitres|milliliter|milliliters|l|litre|litres|liter|liters|oz|ounce|ounces|lb|lbs|pound|pounds)$/i;
const UNIT = new RegExp(
  "^(g|kg|mg|ml|l|oz|lb|lbs|pt|tsp|tbsp|teaspoons?|tablespoons?|cups?|pounds?|ounces?|pints?|quarts?|litres?|liters?|" +
    "pieces?|pcs|bottles?|cans?|tins?|cloves?|slices?|sprigs?|sticks?|bunch(?:es)?|pinch(?:es)?|dash(?:es)?|handfuls?|heads?|packets?|packs?)$",
  "i"
);

const PLURAL = {
  teaspoon: "teaspoons", tablespoon: "tablespoons", cup: "cups", clove: "cloves",
  pinch: "pinches", dash: "dashes", slice: "slices", can: "cans", tin: "tins",
  bunch: "bunches", sprig: "sprigs", handful: "handfuls", bottle: "bottles",
  stick: "sticks", head: "heads", packet: "packets", pack: "packs", piece: "pieces",
  pound: "pounds", ounce: "ounces", pint: "pints", quart: "quarts", rib: "ribs",
};
const SINGULAR = Object.fromEntries(Object.entries(PLURAL).map(([s, p]) => [p, s]));

const FRACTIONS = [
  [1 / 8, "1/8"], [1 / 4, "1/4"], [1 / 3, "1/3"], [3 / 8, "3/8"], [1 / 2, "1/2"],
  [5 / 8, "5/8"], [2 / 3, "2/3"], [3 / 4, "3/4"], [7 / 8, "7/8"],
];

function parseNum(s) {
  s = s.trim();
  let m;
  if ((m = s.match(/^(\d+)\s+and\s+(\d+)\/(\d+)$/))) return Number(m[1]) + Number(m[2]) / Number(m[3]);
  if ((m = s.match(/^(\d+)\s+(\d+)\/(\d+)$/))) return Number(m[1]) + Number(m[2]) / Number(m[3]);
  if ((m = s.match(/^(\d+)\/(\d+)$/))) return Number(m[1]) / Number(m[2]);
  if ((m = s.match(/^(\d+)?\s*([¼½¾⅓⅔⅛])$/))) return (m[1] ? Number(m[1]) : 0) + UNICODE[m[2]];
  return parseFloat(s.replace(",", "."));
}

function fmt(v, asFraction) {
  const rounded = Math.round(v * 100) / 100;
  if (Number.isInteger(rounded)) return String(rounded);
  if (asFraction) {
    const whole = Math.floor(v + 1e-9);
    const frac = v - whole;
    const hit = FRACTIONS.find(([f]) => Math.abs(f - frac) < 0.02);
    if (hit) return whole ? whole + " " + hit[1] : hit[1];
  }
  return String(rounded);
}

function scaleAmount(first, second, unitWord, mult) {
  const asFraction = !METRIC.test(unitWord);
  const a = parseNum(first) * mult;
  const b = second ? parseNum(second) * mult : null;
  const text = b !== null ? fmt(a, asFraction) + "-" + fmt(b, asFraction) : fmt(a, asFraction);
  return { text, value: b ?? a };
}

function adjustUnit(word, value) {
  const base = PLURAL[word.toLowerCase()] ? word.toLowerCase() : SINGULAR[word.toLowerCase()];
  if (!base) return word;
  return value > 1 ? PLURAL[base] : base;
}

function scaleTokens(rest, mult, boldOnly) {
  return rest.replace(TOKEN_RE, (match, first, range, unitPart, offset) => {
    const before = rest.slice(0, offset);
    const after = rest.slice(offset + match.length);
    const unit = unitPart ? unitPart.trim().toLowerCase() : "";
    const known = UNIT.test(unit);

    const bold = /\*\*$/.test(before) && /^\*\*/.test(after) && !unit;
    const afterOr = /\bor\s+$/i.test(before);
    const afterSlash = /\/\s*$/.test(before) && known;
    const soleBracket =
      /\(\s*$/.test(before) &&
      /^\s*\)/.test(after) &&
      (!unit || known) &&
      before.replace(/\(\s*$/, "").trim() !== "";

    if (!(bold || (!boldOnly && (afterOr || afterSlash || soleBracket)))) return match;

    const second = range ? range.replace(/^\s*[-–]\s*/, "") : null;
    const scaled = scaleAmount(first, second, unit, mult);
    let unitOut = "";
    if (unitPart) {
      const lead = unitPart.match(/^\s*/)[0];
      unitOut = lead + adjustUnit(unitPart.trim(), scaled.value);
    }
    return scaled.text + unitOut;
  });
}

function scaleLine(text, mult) {
  if (mult === 1) return text;

  const stash = [];
  const masked = text.replace(/\]\([^)]*\)|\[\[[^\]]*\]\]/g, (m) => {
    stash.push(m);
    return "\u0001" + "L".repeat(stash.length) + "\u0001";
  });
  const restore = (s) => s.replace(/\u0001(L+)\u0001/g, (_, l) => stash[l.length - 1]);

  const prefix = masked.match(PREFIX_RE)[0];
  const body = masked.slice(prefix.length);
  const m = body.match(LEAD_RE);
  if (!m) return restore(prefix + scaleTokens(body, mult, true));

  let rest = body.slice(m[0].length);
  const unitMatch = rest.match(/^(\s*)([A-Za-z]+)/);
  const unit = unitMatch ? unitMatch[2].toLowerCase() : "";
  const lead = scaleAmount(m[1], m[2] ?? null, unit, mult);
  if (unitMatch) rest = unitMatch[1] + adjustUnit(unitMatch[2], lead.value) + rest.slice(unitMatch[0].length);

  return restore(prefix + lead.text + scaleTokens(rest, mult, false));
}

function scaleServings(value, mult) {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) return "Serves " + fmt(value * mult, false);
  if (typeof value !== "string") return null;
  const m = value.match(new RegExp(NUM));
  if (!m) return null;
  const scaled = value.replace(m[0], fmt(parseNum(m[0]) * mult, false));
  return /^\s*(serves|makes)\b/i.test(value) ? scaled : "Servings: " + scaled;
}

// ---------- reading the ingredient section ----------

// Entries of the list under `heading`: { item: true, text } for list items, { item: false, text } for
// labels (sub-headings and plain lines). Stops at the next heading of the same or higher level, or "---".
function parseIngredients(text, heading) {
  const lines = text.split(/\r?\n/);
  const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const headRe = new RegExp("^(#{1,6})\\s*" + escaped + "\\s*$", "i");
  let start = -1;
  let level = 0;
  for (let i = 0; i < lines.length; i++) {
    const h = lines[i].trim().match(headRe);
    if (h) { start = i; level = h[1].length; break; }
  }
  if (start === -1) return null;

  const entries = [];
  let inFence = false;
  for (let i = start + 1; i < lines.length; i++) {
    const raw = lines[i];
    if (/^```|^~~~/.test(raw.trim())) { inFence = !inFence; continue; }
    if (inFence) continue;
    if (/^---\s*$/.test(raw)) break;
    const h = raw.match(/^(#{1,6})\s/);
    if (h && h[1].length <= level && !headRe.test(raw.trim())) break;
    if (h && headRe.test(raw.trim())) continue;

    const line = raw.replace(/^\s*(>\s?)+/, "").trimEnd();
    if (!line.trim()) continue;
    if (/^\s*\[!/.test(line)) continue;

    const li = line.match(/^\s*[-*+]\s+(.*)$/);
    if (li) entries.push({ item: true, text: li[1].trim() });
    else entries.push({ item: false, text: line.trim() });
  }
  return entries;
}

// ---------- per-recipe multiplier (frontmatter key "scale") ----------

const OVERRIDE = "__recipeScaleOverride";

// The metadata cache can lag a moment behind a write, so a fresh write is remembered for a few seconds.
function getScale(app, path) {
  const store = (globalThis[OVERRIDE] = globalThis[OVERRIDE] || {});
  const o = store[path];
  if (o && Date.now() - o.t < 15000) return o.v;
  if (o) delete store[path];
  const file = app.vault.getAbstractFileByPath(path);
  const fm = file ? app.metadataCache.getFileCache(file)?.frontmatter : null;
  const v = Number(fm?.scale);
  return Number.isFinite(v) && v > 0 ? v : 1;
}

async function setScale(app, file, m) {
  const store = (globalThis[OVERRIDE] = globalThis[OVERRIDE] || {});
  store[file.path] = { v: m, t: Date.now() };
  await app.fileManager.processFrontMatter(file, (fm) => {
    if (m === 1) delete fm.scale;
    else fm.scale = m;
  });
}

// ---------- ingredient parsing for the shopping list ----------

// canonical unit -> [dimension, factor to the base unit (g or ml)]. A cup is the metric 250 ml.
const UNIT_INFO = {
  g: ["mass", 1], kg: ["mass", 1000], mg: ["mass", 0.001], oz: ["mass", 28.35], lb: ["mass", 453.6],
  ml: ["vol", 1], l: ["vol", 1000], tsp: ["vol", 5], tbsp: ["vol", 15], cup: ["vol", 250], pt: ["vol", 473], qt: ["vol", 946],
};
const UNIT_CANON = {
  g: "g", gr: "g", gram: "g", grams: "g", kg: "kg", kilogram: "kg", kilograms: "kg", mg: "mg",
  oz: "oz", ounce: "oz", ounces: "oz", lb: "lb", lbs: "lb", pound: "lb", pounds: "lb",
  ml: "ml", millilitre: "ml", millilitres: "ml", milliliter: "ml", milliliters: "ml",
  l: "l", litre: "l", litres: "l", liter: "l", liters: "l",
  tsp: "tsp", teaspoon: "tsp", teaspoons: "tsp", tbsp: "tbsp", tbs: "tbsp", tablespoon: "tbsp", tablespoons: "tbsp",
  cup: "cup", cups: "cup", pt: "pt", pint: "pt", pints: "pt", quart: "qt", quarts: "qt",
  clove: "clove", cloves: "clove", can: "can", cans: "can", tin: "can", tins: "can",
  bunch: "bunch", bunches: "bunch", sprig: "sprig", sprigs: "sprig", stick: "stick", sticks: "stick",
  slice: "slice", slices: "slice", pinch: "pinch", pinches: "pinch", dash: "dash", dashes: "dash",
  handful: "handful", handfuls: "handful", piece: "piece", pieces: "piece", pcs: "piece",
  head: "head", heads: "head", packet: "packet", packets: "packet", pack: "pack", packs: "pack",
  bottle: "bottle", bottles: "bottle", rib: "rib", ribs: "rib",
};
const TRAILING_UNITS = ["clove", "stick", "sprig", "rib", "slice"];

// Bought by weight: spoon and cup amounts of these become grams, so they add up with amounts given in grams.
// Item name (after the aliases below) -> grams per ml.
const GRAMS_PER_ML = {
  butter: 1, flour: 0.6, cornflour: 0.53, sugar: 0.88, "caster sugar": 0.88, "icing sugar": 0.5, honey: 1.4,
  "tomato paste": 1.05, "baking powder": 0.9, salt: 1.2, ginger: 1, "plain yogurt": 1, "greek yogurt": 1,
  parmesan: 0.4, cheddar: 0.45, mozzarella: 0.45, rice: 0.8,
  "fresh parsley": 0.25, "fresh coriander": 0.15, "fresh basil": 0.12, "fresh dill": 0.12, "fresh mint": 0.12,
  "fresh oregano": 0.2, "fresh rosemary": 0.15, "fresh thyme": 0.15,
};

// "1 lb / 500 g" or "2 tbsp (30 g)" is one amount written twice (an "or"), so it counts once, in metric.
const EITHER_RE = new RegExp(
  "^" + NUM + "\\s*(?:lbs?|pounds?|oz|ounces?|cups?|tbsp|tablespoons?|pt|pints?|quarts?)\\b\\.?\\s*[/(]\\s*" +
    "(" + NUM + ")\\s*(kg|g|ml|l)\\b",
  "i"
);

// Never bought.
const WATER_RE = /^(?:(?:cold|hot|boiling|iced?|lukewarm|tap|pasta) )?water$/;

// Tinned tomatoes are kept apart from fresh ones. Tins without a stated size count as 400 g.
const TINNED_TOMATOES = "tinned crushed tomatoes";
const TOMATO_RE = /^(?:(?:canned|tinned|cans?|tins?|crushed|chopped|diced|peeled|whole|plum) )*tomato(?:es)?(?: with \w+)?$/;
const TIN_GRAMS = 400;

const STRIP_START = new Set([
  "finely", "roughly", "thinly", "freshly", "coarsely", "chopped", "minced", "diced", "sliced", "grated",
  "shredded", "peeled", "crumbled", "cubed", "melted", "halved", "large", "medium", "small", "big", "ripe",
  "boneless", "skinless", "block", "extra-virgin", "unsalted", "salted", "whole",
  "free-range", "fresh", "crusty", "lean", "extra-lean", "full-fat", "warm", "toasted", "of",
]);
const STRIP_END = new Set([
  "finely", "roughly", "thinly", "freshly", "chopped", "minced", "diced", "sliced", "grated", "shredded",
  "melted", "crumbled", "cubed", "halved", "quartered", "smashed", "divided", "optional", "torn", "peeled",
]);
const KEEP_COLOURS = new Set(["red", "green", "yellow", "white", "black", "brown", "orange", "fresh", "dried", "small", "large", "sweet"]);

// [pattern, name on the list]. $1 is the bracketed part of the pattern.
const ALIASES = [
  [/^(?:(?:kosher|sea|cooking|table|fine|coarse)[\s/]*)*salt$/, "salt"],
  [/^(?:black )?pepper$|^(?:ground|cracked) (?:black )?pepper$/, "black pepper"],
  [/^(red|green|yellow|orange) (?:bell |sweet )?pepper$/, "$1 pepper"],
  [/^(?:bell|sweet|mixed) pepper$/, "peppers"],
  [/^(?:mince|ground chuck)$/, "beef mince"],
  [/^chicken breast(?: fillet)?$/, "chicken breast fillets"],
  [/^egg(?: yolk| white)?$/, "eggs"],
  [/^(?:(?:pure|heavy|whipping|double|thick|thickened) )?cream$/, "fresh cream"],
  [/^full[- ]cream milk$/, "milk"],
  [/^(feta|parmesan|mozzarella|cheddar|gouda|gruyere|provolone|fontina) cheese$/, "$1"],
  [/^(?:plain|all[- ]purpose)(?:\/all[- ]purpose)? flour$/, "flour"],
  [/^corn ?(?:starch|flour)$/, "cornflour"],
  [/^(?:white|granulated) sugar$/, "sugar"],
  [/^(?:castor|superfine) sugar$/, "caster sugar"],
  [/^(?:(?:roma|plum) )?tomato$/, "tomatoes"],
  [/^(?:cherry|grape) tomato$/, "cherry tomatoes"],
  [/^tomato (?:pur[eé]e|paste)$/, "tomato paste"],
  [/^worcester(?:shire)? sauce$/, "worcestershire sauce"],
  [/^extra[- ]virgin olive oil$|^olive oil(?: spray)?$/, "olive oil"],
  [/^dry (red|white) wine$/, "$1 wine"],
  [/^(?:hot )?(beef|chicken|vegetable) (?:stock|broth)$/, "$1 stock"],
  [/^(beef|chicken|vegetable) (?:stock|bouillon) cube$/, "$1 stock cubes"],
  [/^(?:(?:red|green) )?chilli$/, "chillies"],
  [/^(?:chilli|(?:crushed )?red pepper) flake$/, "chilli flakes"],
  [/^granulated garlic$/, "garlic powder"],
  [/^(?:ground )?(cumin|cinnamon|nutmeg|turmeric|allspice)(?: powder)?$/, "ground $1"],
  [/^coriander powder$/, "ground coriander"],
  [/^cilantro(?: leaf)?$/, "fresh coriander"],
  [/^(parsley|basil|thyme|coriander|dill|oregano|rosemary|sage|mint)(?: leaf)?$/, "fresh $1"],
  [/^(?:dried )?bay leaf$/, "bay leaves"],
  [/^(?:(?:dried|dry|uncooked|short|tubular) )+(pasta|spaghetti|orzo|penne|macaroni|noodle)$/, "$1"],
  [/^(?:(?:basmati|jasmine|steamed|cooked|uncooked) )+rice$/, "rice"],
  [/^(?:(?:white|baking|baked) )?potato$/, "potatoes"],
  [/^(?:french )?shallot$/, "shallots"],
  [/^(?:spring onion|green onion|scallion)$/, "spring onions"],
  [/^(?:(?:extra[- ])?firm )?tofu$/, "tofu"],
  [/^lime(?: wedge)?$/, "limes"],
];
const NO_SINGULAR = /(?:ss|us|is|as)$/;

function singular(word) {
  if (word === "leaves") return "leaf";
  if (word === "halves") return "half";
  if (/ies$/.test(word) && word.length > 4) return word.slice(0, -3) + "y";
  if (/(?:ch|sh|x|o)es$/.test(word)) return word.slice(0, -2);
  if (/s$/.test(word) && !NO_SINGULAR.test(word) && word.length > 3) return word.slice(0, -1);
  return word;
}

function cleanText(raw) {
  return raw
    .replace(/!?\[\[([^\]|]*\|)?([^\]]*)\]\]/g, "$2")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*`▢☐□•]/g, " ")
    .replace(/&/g, " and ")
    .replace(/\s+/g, " ")
    .trim();
}

function normaliseParts(input, aliases) {
  let s = input.toLowerCase().replace(/\s+/g, " ").trim();
  s = s.replace(/\b(?:minced|ground) (lamb|beef|pork|chicken|turkey)\b/g, "$1 mince");
  s = s.replace(/^canned /, "tinned ").replace(/\byoghurt\b/g, "yogurt").replace(/\bchill?i(?:es)?\b/g, "chilli");
  s = s.replace(/\b(?:yellow|brown|white) (onions?)\b/g, "$1");
  // Boneless thighs are a different product from thighs on the bone, so they get their own name.
  if (/\bchicken thighs?\b/.test(s) && /\b(?:boneless|deboned)\b/.test(s)) s = "chicken thigh fillets";
  s = s.replace(/\bboneless,?\s*skinless\b/g, "").replace(/\bfreshly ground\b/g, "ground");
  s = s.replace(/\s*,.*$/, "");
  s = s.replace(/\s+(?:or)\s+(.+)$/, (m, after, off) => {
    const before = s.slice(0, off).trim();
    const aw = after.trim().split(" ");
    if (before.split(" ").length === 1 && aw.length > 1) return " " + aw[aw.length - 1];
    return "";
  });
  s = s.replace(/\s+\/\s+.*$/, "").replace(/\s+-\s+.*$/, "");
  s = s.replace(/\s+(?:for|to|as)\s+(?:garnish|serving|serve|topping|taste|desired|needed|dusting|glazing)\b.*$/, "");
  s = s.replace(/\s+cut in half$/, "").replace(/\s+and save the .*$/, "");
  s = s.replace(/[.]+$/, "").trim();
  let words = s.split(" ").filter(Boolean);
  while (words.length > 1 && STRIP_START.has(words[0]) && words.join(" ") !== "whole chicken") words.shift();
  while (words.length > 1 && STRIP_END.has(words[words.length - 1])) words.pop();
  const plain = words.join(" ");
  if (plain === "peppers") return { key: plain, plain };
  if (words.length) words[words.length - 1] = singular(words[words.length - 1]);
  s = words.join(" ");
  if (aliases && aliases[s]) return { key: aliases[s], plain: aliases[s] };
  for (const [re, to] of ALIASES) {
    if (!re.test(s)) continue;
    const name = s.replace(re, to);
    return { key: name, plain: name };
  }
  return { key: s, plain };
}

function normaliseName(input, aliases) {
  return normaliseParts(input, aliases).key;
}

// One ingredient line -> [{ name, qty|null, unit, dim, raw }]. Quantity is the upper end of a range.
function parseItems(raw, userAliases) {
  const full = cleanText(raw);
  const either = full.match(EITHER_RE);
  let t = full.replace(/\([^()]*\)/g, " ").replace(/\([^)]*$/, " ").replace(/\s+/g, " ").replace(/\s+,/g, ",").trim();
  if (!t) return [];

  let qty = null;
  let unit = "";
  let rest = t;

  const zest = t.match(/^(?:zest|juice)\s+(?:from|of)\s+(?:(\d+|one|a|an|half)\s+)?(?:medium\s+|large\s+|small\s+|whole\s+)?([a-z ]+?)(?:\s+and\s+.*)?$/i);
  if (zest) {
    const q = zest[1] && /^\d+$/.test(zest[1]) ? Number(zest[1]) : 1;
    const zp = normaliseParts(zest[2], userAliases);
    return [{ name: zp.key, label: zp.plain, qty: q, unit: "", dim: "count:", raw }];
  }

  const m = t.match(LEAD_RE);
  if (m) {
    qty = parseNum(m[2] ?? m[1]);
    rest = t.slice(m[0].length);
    rest = rest.replace(/^\s*x\b\s*/i, " ");
    rest = rest.replace(new RegExp("^\\s*" + NUM + "[-\\s]*(?:oz|ounces?|g|ml|lbs?|kg)\\b\\.?", "i"), " ");
    const um = rest.match(/^\s*([A-Za-z]+)\.?(?=\s|$|,|\/)/);
    if (um && UNIT_CANON[um[1].toLowerCase()]) {
      unit = UNIT_CANON[um[1].toLowerCase()];
      rest = rest.slice(um[0].length);
    }
    rest = rest.replace(new RegExp("^\\s*/\\s*" + NUM + "\\s*[A-Za-z]*\\.?", "i"), " ");
    rest = rest.replace(/^\s*x\b\s*/i, " ").trim();
    if (!unit) {
      const um2 = rest.match(/^([A-Za-z]+)\.?(?=\s|$|,)/);
      if (um2 && UNIT_CANON[um2[1].toLowerCase()]) {
        unit = UNIT_CANON[um2[1].toLowerCase()];
        rest = rest.slice(um2[0].length).trim();
      }
    }
    if (either) { qty = parseNum(either[1]); unit = UNIT_CANON[either[2].toLowerCase()]; }
    // "200 g packet biscuits": the pack is not part of the name.
    if (UNIT_INFO[unit]) rest = rest.replace(/^(?:cans?|tins?|jars?|packets?|packs?|bottles?|tubs?|bags?|blocks?)\s+(?:of\s+)?/i, "");
  } else {
    rest = rest
      .replace(/^(?:a few|a couple of|some|few)\s+(?:sprigs?|leaves|pieces)?\s*(?:of\s+)?/i, "")
      .replace(/^(?:a |an )?(?:pinch|dash|splash|handful|bunch|drizzle)\s+of\s+/i, "");
  }

  let names = [rest];
  let lc = rest.toLowerCase().replace(/\s*,.*$/, "");
  const each = /^each\s+/.test(lc);
  if (each) lc = lc.replace(/^each\s+/, "");
  if (each && / and /.test(lc)) {
    names = lc.split(/ and /).map((p) => p.trim()).filter(Boolean);
  } else if (qty !== null && /^salt and (?:black )?pepper$/.test(lc)) {
    names = lc.split(/ and /);
  } else if (qty === null && / and /.test(lc)) {
    const parts = lc.split(/ and /).map((p) => p.trim()).filter(Boolean);
    if (parts.length > 1 && !(parts[0].split(" ").length === 1 && KEEP_COLOURS.has(parts[0]))) names = parts;
  }

  const out = [];
  for (const n of names) {
    let u = unit;
    const parts = normaliseParts(n, userAliases);
    let name = parts.key;
    let label = parts.plain;
    let amount = qty;
    if (!name || WATER_RE.test(name)) continue;
    const bare = n.toLowerCase().replace(/\s*,.*$/, "").replace(/\s+or\s+.*$/, "").trim();
    if (TOMATO_RE.test(bare) && (u === "can" || /\b(?:canned|tinned|cans?|tins?|crushed)\b/.test(bare))) {
      name = label = TINNED_TOMATOES;
      if (u === "can") {
        const size = full.match(/(\d+(?:[.,]\d+)?)[\s-]*(g|oz|ounces?)\b/i);
        const grams = size ? parseNum(size[1]) * UNIT_INFO[UNIT_CANON[size[2].toLowerCase()]][1] : TIN_GRAMS;
        if (amount !== null) amount *= grams;
        u = "g";
      }
    }
    const gc = name.match(/^garlic cloves?$/);
    if (gc) { name = "garlic"; label = "garlic"; if (!u) u = "clove"; }
    const tw = name.split(" ");
    if (!u && tw.length > 1) {
      const last = singular(tw[tw.length - 1]);
      if (TRAILING_UNITS.includes(last)) {
        u = last;
        name = label = tw.slice(0, -1).join(" ");
        if (u === "sprig") name = label = normaliseParts(name, userAliases).key; // "thyme sprigs" -> "fresh thyme"
      }
    }
    if (name === "celery" && u === "rib") u = "stick";
    if (amount !== null && UNIT_INFO[u]?.[0] === "vol" && GRAMS_PER_ML[name]) {
      amount *= UNIT_INFO[u][1] * GRAMS_PER_ML[name];
      u = "g";
    }
    const info = UNIT_INFO[u];
    out.push({ name, label, qty: amount, unit: u, dim: info ? info[0] : "count:" + u, raw });
  }
  return out;
}

// ---------- aggregation and display ----------

function titleCase(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function unitLabel(u, value) {
  if (!u) return "";
  if (u === "cup") return value > 1 ? "cups" : "cup";
  if (u === "l") return "L";
  if (PLURAL[u]) return value > 1 ? PLURAL[u] : u;
  return u;
}

// Total in g or ml -> "350 g", "1.2 kg", "2.5 ml", "1.5 L".
function metric(dim, base) {
  const [small, big] = dim === "mass" ? ["g", "kg"] : ["ml", "L"];
  if (Math.round(base) >= 1000) return fmt(base / 1000, false) + " " + big;
  return (base < 10 ? Math.round(base * 10) / 10 : Math.round(base)) + " " + small;
}

// Weights and volumes are always shown in metric.
// entries: [{ name, qty, unit, dim, recipe, scaled }] with qty already multiplied.
// Returns [{ key, name, amounts: [string], recipes: [string] }] sorted by name.
function aggregate(entries) {
  const byName = new Map();
  for (const e of entries) {
    if (!byName.has(e.name)) byName.set(e.name, { key: e.name, name: e.label || e.name, groups: new Map(), recipes: new Map() });
    const item = byName.get(e.name);
    if ((e.label || e.name).length > item.name.length) item.name = e.label || e.name; // "carrots" over "carrot"
    const r = item.recipes.get(e.recipe) ?? new Set();
    if (e.day) r.add(e.day);
    item.recipes.set(e.recipe, r);
    if (e.qty === null) continue;
    if (!item.groups.has(e.dim)) item.groups.set(e.dim, { dim: e.dim, byUnit: new Map() });
    const g = item.groups.get(e.dim);
    g.byUnit.set(e.unit, (g.byUnit.get(e.unit) ?? 0) + e.qty);
  }

  const result = [];
  for (const item of byName.values()) {
    const amounts = [];
    for (const g of item.groups.values()) {
      if (g.dim.startsWith("count:")) {
        const [u, v] = [...g.byUnit.entries()][0];
        amounts.push(fmt(v, true) + (u ? " " + unitLabel(u, v) : ""));
      } else {
        let base = 0;
        for (const [u, v] of g.byUnit) base += v * UNIT_INFO[u][1];
        amounts.push(metric(g.dim, base));
      }
    }
    result.push({
      key: item.key,
      name: titleCase(item.name),
      amounts,
      recipes: [...item.recipes.entries()].map(([r, days]) => ({ recipe: r, days: [...days] })),
    });
  }
  return result.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}

return {
  parseNum, fmt, scaleLine, scaleServings, parseIngredients, getScale, setScale,
  parseItems, aggregate, normaliseName,
};

})();

export const filters = (() => {
// Recipe filters for the dinner planner
// Location: Dev/Scripts/recipe-lib/filters.js
//
// Not a Dataview view. The planner loads this file and calls it like a module:
//   const filters = new Function(await app.vault.adapter.read("Dev/Scripts/recipe-lib/filters.js"))();
//
// Contains: reading a recipe's tags and total time, filtering and sorting the recipe list, the filter
// bar itself, and remembering the choices on this device. Nothing here writes to a note.
//
// To add another type (or season), add one line to the lists below and give the recipes that tag.

const SEASONS = [
  { tag: "summer", label: "Summer" },
  { tag: "winter", label: "Winter" },
];

const TYPES = [
  { tag: "chicken", label: "Chicken" },
  { tag: "beef", label: "Beef" },
  { tag: "lamb", label: "Lamb" },
  { tag: "pork", label: "Pork" },
  { tag: "seafood", label: "Seafood" },
  { tag: "vegetarian", label: "Vegetarian" },
  { tag: "dessert", label: "Dessert" },
];

// Recipes with one of these tags are parts of a meal, so a filter leaves them out.
const NOT_MEALS = ["spice"];

const TIMES = [
  { max: 30, label: "30 min or less" },
  { max: 60, label: "1 hour or less" },
];

// ---------- the four dropdowns ----------

const ALL = "all";
const A_TO_Z = "name";
const OLDEST = "oldest";
const PROTEIN = "protein";
const LIGHT = "light";

const byTag = (list) => list.map((x) => ({ value: cleanTag(x.tag), label: x.label }));

// The first choice of each dropdown is the default, and what an unknown stored value falls back to.
const FIELDS = [
  { key: "season", name: "Season", choices: [{ value: ALL, label: "All seasons" }, ...byTag(SEASONS)] },
  { key: "type", name: "Type", choices: [{ value: ALL, label: "All types" }, ...byTag(TYPES)] },
  {
    key: "time",
    name: "Total time",
    choices: [{ value: ALL, label: "Any time" }, ...TIMES.map((t) => ({ value: String(t.max), label: t.label }))],
  },
  {
    key: "sort",
    name: "Sort",
    choices: [{ value: A_TO_Z, label: "A to Z" }, { value: OLDEST, label: "Not had lately" }, { value: PROTEIN, label: "Most protein" }, { value: LIGHT, label: "Fewest kcal" }],
  },
];

// ---------- reading a recipe ----------

function cleanTag(tag) {
  return String(tag ?? "").trim().replace(/^#+/, "").toLowerCase();
}

// Wordings that hold a time without a number in front of a unit.
const TIME_WORDS = [
  [/\bovernight\b/g, "8 h"],
  [/\bhalf an hour\b/g, "30 min"],
  [/\bhours? and a half\b/g, "hour 30 min"],
  [/\ban hour\b/g, "1 hour"],
  [/\b(\d+):(\d\d)\b/g, "$1 h $2 min"],
  [/(\d\s*h(?:(?:ou)?rs?)?)\s*(\d{1,2})\s*$/, "$1 $2 min"], // "1h15", "1 h 15"
];
const AMOUNT = "(?:\\d+\\s+(?:and\\s+)?\\d+/\\d+|\\d+/\\d+|\\d*\\s*[¼½¾]|\\d+(?:[.,]\\d+)?)";
const RANGE_START = "(?:" + AMOUNT + "\\s*(?:-|–|to)\\s*)?";
const TIME_RE = new RegExp(RANGE_START + "(" + AMOUNT + ")\\s*(d(?:ays?)?|h(?:(?:ou)?rs?)?|m(?:in(?:ute)?s?)?)(?![a-z])", "g");
const BARE_RE = new RegExp("^" + RANGE_START + "(" + AMOUNT + ")$");
const UNIT_MINUTES = { d: 1440, h: 60, m: 1 };
const FRACTIONS = { "¼": 0.25, "½": 0.5, "¾": 0.75 };

function toNumber(text) {
  return text
    .replace(/[¼½¾]/, (f) => " " + FRACTIONS[f])
    .replace(",", ".")
    .split(/\s+(?:and\s+)?/)
    .filter(Boolean)
    .reduce((sum, part) => {
      const [top, bottom] = part.split("/").map(Number);
      return sum + (bottom === undefined ? top : top / bottom);
    }, 0);
}

function sumTimes(text) {
  let total = 0;
  for (const [, amount, unit] of text.matchAll(TIME_RE)) total += toNumber(amount) * UNIT_MINUTES[unit[0]];
  return total;
}

// Free-text cook time -> minutes until it can be eaten, or null when there is no readable time.
// Everything is added up, so "35 min plus 3 h marinating" is 215. A range counts as its longer end, and a
// number on its own is minutes. A note in brackets, as in "1 h (20 min prep)", only counts when it says plus.
function minutes(text) {
  if (typeof text !== "number" && typeof text !== "string") return null;
  let s = String(text).trim().toLowerCase();
  for (const [re, to] of TIME_WORDS) s = s.replace(re, to);

  const bare = s.match(BARE_RE);
  const outside = s.replace(/\([^)]*\)/g, (note) => (/\bplus\b|\+/.test(note) ? note : " "));
  const total = bare ? toNumber(bare[1]) : sumTimes(outside) || sumTimes(s);
  return Number.isFinite(total) && total > 0 ? Math.round(total) : null;
}

// What the filters need to know about one recipe. Tags may be missing, one string or a list.
function facets(app, file) {
  const fm = app.metadataCache.getFileCache(file)?.frontmatter;
  const words = [].concat(fm?.tags ?? []).flatMap((t) => String(t ?? "").split(/[\s,]+/));
  return { tags: new Set(words.map(cleanTag).filter(Boolean)), minutes: minutes(fm?.["cook time"]) };
}

// The macros in a recipe's frontmatter (written by the recipe page and the Dinners site): { kcal, protein, each }
// or null. each is true when they are for one piece, as for "Makes 20 balls", and not for a plate.
function macrosOf(app, file) {
  const fm = app.metadataCache.getFileCache(file)?.frontmatter;
  const value = (k) => (fm?.[k] === null || fm?.[k] === undefined || fm[k] === "" || !Number.isFinite(Number(fm[k])) ? null : Number(fm[k]));
  const kcal = value("kcal");
  return kcal === null ? null : { kcal, protein: value("protein"), each: /\bpiece\b/i.test(String(fm.macros ?? "")) };
}

function macrosText(app, file) {
  const m = macrosOf(app, file);
  if (!m) return "";
  return Math.round(m.kcal) + " kcal" + (m.protein === null ? "" : ", " + Math.round(m.protein) + " g protein") + (m.each ? " each" : "");
}

// ---------- remembering the choices ----------

const STORE = "dp-filters";
const SESSION = "__dinnerPlannerFilters";

// A complete state with only known values, whatever was stored.
function clean(raw) {
  const state = {};
  for (const f of FIELDS) {
    const known = f.choices.some((c) => c.value === raw?.[f.key]);
    state[f.key] = known ? raw[f.key] : f.choices[0].value;
  }
  return state;
}

// The session copy is only there when this device refused to store the choices.
function load() {
  if (globalThis[SESSION]) return clean(globalThis[SESSION]);
  try {
    return clean(JSON.parse(localStorage.getItem(STORE)));
  } catch {
    return clean(null);
  }
}

function save(state) {
  const next = clean(state);
  try {
    localStorage.setItem(STORE, JSON.stringify(next));
    delete globalThis[SESSION];
  } catch {
    globalThis[SESSION] = next;
  }
}

// ---------- filtering and sorting ----------

const isActive = (s) => s.season !== ALL || s.type !== ALL || s.time !== ALL;

const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" });

// recipes: [{ name, file, ... }]. Returns the ones that match every filter, in the chosen order.
// "Not had lately" puts recipes that were never recorded first, then the longest ago.
function apply(recipes, state, { app, getLastMade }) {
  const s = clean(state);
  const active = isActive(s);
  const matches = recipes.filter((r) => {
    const f = facets(app, r.file);
    if (active && NOT_MEALS.some((t) => f.tags.has(t))) return false;
    if (s.season !== ALL && !f.tags.has(s.season)) return false;
    if (s.type !== ALL && !f.tags.has(s.type)) return false;
    if (s.time !== ALL && (f.minutes === null || f.minutes > Number(s.time))) return false;
    return true;
  });
  if (s.sort === PROTEIN || s.sort === LIGHT) {
    // Recipes without figures, or with figures for one piece, go last.
    const key = new Map(matches.map((r) => {
      const m = macrosOf(app, r.file);
      const v = !m || m.each ? null : s.sort === PROTEIN ? m.protein : m.kcal;
      return [r, v === null ? Infinity : s.sort === PROTEIN ? -v : v];
    }));
    return matches.sort((a, b) => (key.get(a) === key.get(b) ? byName(a, b) : key.get(a) - key.get(b)));
  }
  if (s.sort !== OLDEST) return matches.sort(byName);

  const made = new Map(matches.map((r) => [r, getLastMade(app, r.file)?.getTime() ?? -Infinity]));
  return matches.sort((a, b) => (made.get(a) === made.get(b) ? byName(a, b) : made.get(a) - made.get(b)));
}

// Text of a recipe in the dropdowns: the plain name, or with when it was last made if sorted by that.
function label(recipe, state, { app, getLastMade, ago }) {
  const sort = clean(state).sort;
  if (sort === PROTEIN || sort === LIGHT) return recipe.name + " (" + (macrosText(app, recipe.file) || "no macros") + ")";
  if (sort !== OLDEST) return recipe.name;
  return recipe.name + " (" + ago(getLastMade(app, recipe.file)) + ")";
}

// ---------- the filter bar ----------

// Two by two on a phone, one row when the pane (not the screen) is wide enough.
const CSS = `
.dp-filters{container-type:inline-size;margin-bottom:4px}
.dp-filter-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 6px}
@container (min-width:520px){.dp-filter-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
.dp-filters select{width:100%;min-width:0;box-sizing:border-box;margin:0;height:30px;padding-top:0;padding-bottom:0;font-size:0.85em;text-overflow:ellipsis}
.dp-filter-info{display:flex;align-items:center;gap:10px;height:24px;margin-top:4px;font-size:0.8em;color:var(--text-muted)}
.dp-filter-info button{height:24px;min-height:0;margin:0;padding:0 12px;font-size:1em}
`;

// Draws the bar into parent. onChange gets the new state; saving it and redrawing are up to the caller.
function renderBar(parent, state, { shown, total, onChange }) {
  const s = clean(state);
  const bar = parent.createEl("div");
  bar.addClass("dp-filters");
  bar.createEl("style", { text: CSS });

  const grid = bar.createEl("div");
  grid.addClass("dp-filter-grid");
  for (const f of FIELDS) {
    const select = grid.createEl("select", { attr: { "aria-label": f.name, "data-filter": f.key } });
    for (const c of f.choices) select.createEl("option", { text: c.label, value: c.value });
    select.value = s[f.key];
    select.onchange = () => {
      onChange({ ...s, [f.key]: select.value });
      // The caller redraws the bar, so give the new dropdown the focus back for keyboard use.
      parent.querySelector('select[data-filter="' + f.key + '"]')?.focus({ preventScroll: true });
    };
  }

  const active = isActive(s);
  const info = bar.createEl("div");
  info.addClass("dp-filter-info");
  let text = total + " recipes";
  if (active) text = shown ? shown + " of " + total + " recipes" : "No recipes match these filters.";
  info.createEl("span", { text });
  if (active) {
    // Sorting hides nothing, so Clear leaves it alone.
    const clear = info.createEl("button", { text: "Clear", attr: { "aria-label": "Clear filters" } });
    clear.onclick = () => onChange({ ...clean(null), sort: s.sort });
  }
}

return { minutes, facets, macrosText, load, save, apply, label, renderBar };

})();

export const cooked = (() => {
// "Last made" helpers
// Location: Dev/Scripts/recipe-lib/cooked.js
//
// Not a Dataview view. The dinner planner loads this file and calls it like a module:
//   const cooked = new Function(await app.vault.adapter.read("Dev/Scripts/recipe-lib/cooked.js"))();
//
// Reads and writes the recipe's frontmatter key "last made", a local date and time without a
// zone (2026-11-22T13:28:00). No other key is changed.
//
//   stamp(date)                      -> "2026-12-25T18:30:00"
//   parse(value)                     -> Date, or null when the value holds no date
//   getLastMade(app, file)           -> Date or null, including a write made a moment ago
//   ago(date, now)                   -> "today", "5 days ago", "not recorded", ...
//   markCooked(app, file, when)      -> the raw old value, to hand to restore()
//   restore(app, file, previous)     puts the raw old value back

const KEY = "last made";

// ---------- dates ----------

// Built from the local parts: toISOString() is UTC and gives the wrong day just after midnight.
function stamp(date) {
  const two = (n) => String(n).padStart(2, "0");
  return (
    String(date.getFullYear()).padStart(4, "0") + "-" + two(date.getMonth() + 1) + "-" + two(date.getDate()) +
    "T" + two(date.getHours()) + ":" + two(date.getMinutes()) + ":" + two(date.getSeconds())
  );
}

const DATE_RE = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?)?$/i;

// Accepts whatever the frontmatter holds. A list gives its latest date; anything unreadable gives null.
function parse(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (Array.isArray(value)) {
    const dates = value.map(parse).filter(Boolean);
    return dates.length ? new Date(Math.max(...dates)) : null;
  }
  if (typeof value !== "string") return null;
  const m = value.trim().match(DATE_RE);
  if (!m) return null;

  const [year, month, day, hour, minute, second] = m.slice(1, 7).map((s) => Number(s ?? 0));
  const d = new Date(year, month - 1, day, hour, minute, second);
  // new Date() rolls impossible dates over (30 February becomes 2 March), so check nothing moved.
  if (d.getMonth() !== month - 1 || d.getDate() !== day || hour > 23 || minute > 59 || second > 59) return null;
  if (!m[7]) return d;

  // With a zone the value is an exact moment, not local time.
  const offset = /^z$/i.test(m[7]) ? 0 : Number(m[7][0] + "1") * (Number(m[7].slice(1, 3)) * 60 + Number(m[7].slice(-2)));
  return new Date(Date.UTC(year, month - 1, day, hour, minute, second) - offset * 60000);
}

// Counts calendar days, not 24-hour periods: 21:00 yesterday is "yesterday" at 07:00 today.
function ago(date, now = new Date()) {
  const d = parse(date);
  if (!d) return "not recorded";
  const dayNumber = (x) => Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) / 86400000;
  const days = dayNumber(now) - dayNumber(d);
  if (days < 0) return "in the future"; // a typo in the note
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 14) return days + " days ago";
  let months = (now.getFullYear() - d.getFullYear()) * 12 + now.getMonth() - d.getMonth();
  if (now.getDate() < d.getDate()) months--;
  if (months < 2) return Math.floor(days / 7) + " weeks ago";
  if (months < 12) return months + " months ago";
  return "over a year ago";
}

// ---------- frontmatter ----------

const OVERRIDE = "__recipeLastMadeOverride";

// The metadata cache can lag a moment behind a write, so a fresh write is remembered for a few
// seconds (the same approach as getScale in lib.js).
function remember(file, value) {
  const store = (globalThis[OVERRIDE] = globalThis[OVERRIDE] || {});
  store[file.path] = { v: value, t: Date.now() };
}

function getLastMade(app, file) {
  const store = (globalThis[OVERRIDE] = globalThis[OVERRIDE] || {});
  const o = store[file.path];
  if (o && Date.now() - o.t < 15000) return parse(o.v);
  if (o) delete store[file.path];
  return parse(app.metadataCache.getFileCache(file)?.frontmatter?.[KEY]);
}

// The old value is undefined when the recipe had no "last made" key, and null when it was blank.
async function markCooked(app, file, when = new Date()) {
  const value = stamp(when);
  let previous;
  await app.fileManager.processFrontMatter(file, (fm) => {
    previous = fm[KEY];
    fm[KEY] = value;
  });
  remember(file, value);
  return previous;
}

async function restore(app, file, previous) {
  await app.fileManager.processFrontMatter(file, (fm) => {
    if (previous === undefined) delete fm[KEY];
    else fm[KEY] = previous;
  });
  remember(file, previous);
}

return { stamp, parse, getLastMade, ago, markCooked, restore };

})();

export const history = (() => {
// Cooking history: every date a recipe was cooked
// Location: Dev/Scripts/recipe-lib/history.js
//
// Not a Dataview view. The dinner planner loads this file and calls it like a module:
//   const history = new Function(await app.vault.adapter.read("Dev/Scripts/recipe-lib/history.js"))();
//
// The history is the table in Personal/Food/Lists/Cooking History.md, one row per time a recipe was cooked:
//   | Cooked           | Recipe      |
//   | ---------------- | ----------- |
//   | 2026-12-26 18:30 | [[Lasagna]] |
// The recipe itself keeps only the latest date, in "last made" (see cooked.js). The table can be edited by
// hand: rows may be in any order, and the time may be left out. The recipe website uses this same file.
//
// Text in, text out:
//   read(text)                          -> [{ name, day: "2026-12-26", time: "18:30" or "" }], oldest first
//   add(text, { name, at, was, link })  adds a row. `was` is the old "last made": it gets a row too if its day has none
//   remove(text, { name, at })          takes out the one row with that date and time
//   split(value)                        -> { day, time } of a "last made" value, or null for none and for the stand-in
// In the vault:
//   log(app, file, when, was)           adds a row, and makes the note if it is missing
//   unlog(app, file, when)              takes the row out again

const PATH = "Personal/Food/Lists/Cooking History.md";
const HEAD = "| Cooked | Recipe |";
const EMPTY = "# Cooking History\n\nEvery time a recipe was cooked. The dinner planner and the recipe website add a row here before they change \"last made\" in the recipe. Rows can be added or changed by hand.\n\n" + HEAD + "\n| --- | --- |\n";

// Recipes were first filled in with this date. It says nothing about when they were cooked.
const STAND_IN = "2026-01-01T00:00:00";

const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

function split(value) {
  if (Array.isArray(value)) value = value[value.length - 1];
  const s = String(value ?? "").trim();
  if (s.replace(" ", "T") === STAND_IN) return null;
  const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2}))?/);
  if (!m) return null;
  const [year, month, day] = m.slice(1, 4).map(Number), d = new Date(year, month - 1, day);
  if (d.getMonth() !== month - 1 || d.getDate() !== day) return null; // 30 February
  const two = (n) => String(n).padStart(2, "0");
  return { day: m[1] + "-" + two(month) + "-" + two(day), time: m[4] ? two(m[4]) + ":" + m[5] : "" };
}

// The table with a "Cooked" and a "Recipe" column: { cooked, recipe, end, rows: [{ line, name, day, time }] } or null
function find(lines) {
  const cells = (l) => (/^\s*\|/.test(l ?? "") ? l.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "").split(/(?<!\\)\|/).map((c) => c.trim()) : null);
  for (let i = 0; i < lines.length; i++) {
    const head = cells(lines[i]), rule = cells(lines[i + 1]);
    if (!head || !rule || !rule.every((c) => /^:?-+:?$/.test(c))) continue;
    const cooked = head.findIndex((c) => same(c, "Cooked")), recipe = head.findIndex((c) => same(c, "Recipe"));
    if (cooked < 0 || recipe < 0) continue;
    const rows = [];
    let end = i + 2;
    for (let c; (c = cells(lines[end])); end++) {
      const at = split(c[cooked]), cell = c[recipe] ?? "";
      const name = cell.match(/\[\[([^\]|\\#]+)/)?.[1].trim().split("/").pop() ?? cell;
      if (at && name) rows.push({ line: end, name, ...at });
    }
    return { cooked, recipe, width: head.length, end, rows };
  }
  return null;
}

function read(text) {
  const key = (r) => r.day + " " + r.time;
  return (find(text.split(/\r?\n/))?.rows ?? []).map(({ name, day, time }) => ({ name, day, time })).sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
}

function add(text, { name, at, was, link }) {
  const now = split(at);
  if (!now) return text;
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  if (!text.trim()) text = EMPTY;
  let lines = text.split(/\r?\n/);
  if (!find(lines)) { // the note has no table yet, or lost it
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    lines.push("", HEAD, "| --- | --- |", "");
  }
  const table = find(lines), mine = table.rows.filter((r) => same(r.name, name)), before = split(was), put = [];
  const row = (d) => {
    const c = Array(table.width).fill("");
    c[table.cooked] = (d.day + " " + d.time).trim();
    c[table.recipe] = link ?? "[[" + name + "]]";
    return "| " + c.join(" | ") + " |";
  };
  if (before && before.day !== now.day && !mine.some((r) => r.day === before.day)) put.push(row(before));
  if (!mine.some((r) => r.day === now.day && r.time === now.time)) put.push(row(now));
  if (!put.length) return text;
  lines.splice(table.end, 0, ...put);
  return lines.join(eol);
}

function remove(text, { name, at }) {
  const eol = text.includes("\r\n") ? "\r\n" : "\n", lines = text.split(/\r?\n/), now = split(at);
  const row = now && find(lines)?.rows.find((r) => same(r.name, name) && r.day === now.day && r.time === now.time);
  if (!row) return text;
  lines.splice(row.line, 1);
  return lines.join(eol);
}

// ---------- in the vault ----------

const stamp = (d) => {
  const two = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()) + "T" + two(d.getHours()) + ":" + two(d.getMinutes());
};

async function log(app, file, when, was) {
  let note = app.vault.getAbstractFileByPath(PATH);
  if (!note) note = await app.vault.create(PATH, EMPTY);
  const twins = app.vault.getMarkdownFiles().filter((f) => f.basename === file.basename).length > 1;
  const link = twins ? "[[" + file.path.replace(/\.md$/, "") + "\\|" + file.basename + "]]" : undefined;
  await app.vault.process(note, (text) => add(text, { name: file.basename, at: stamp(when), was, link }));
}

async function unlog(app, file, when) {
  const note = app.vault.getAbstractFileByPath(PATH);
  if (note) await app.vault.process(note, (text) => remove(text, { name: file.basename, at: stamp(when) }));
}

return { PATH, EMPTY, split, read, add, remove, log, unlog };

})();

export const macros = (() => {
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

})();
