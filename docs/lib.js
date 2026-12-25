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
