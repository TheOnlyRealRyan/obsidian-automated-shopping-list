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
