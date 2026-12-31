// Until when the things in the fridge are good. An item gets its date by itself, from the day it went in and how long such
// a food usually keeps. Setting a date by hand is only ever a choice. Both are in a callout in the note "In the kitchen",
// below the ingredients, so whoever reads only the ingredients is not bothered by it:
//   > [!info]- Use-by dates (kept by the recipe website)
//   > - chicken thigh: in 2026-12-31
//   > - milk: in 2026-12-31, by 2027-01-05    (`by none`: no date wanted)
//   > - checked 2027-01-03                    (the Sunday when what is finished was last taken out)
// No page in here.
import { norm, readKitchen, setKitchen } from './vault.js';
import { readCallout, writeCallout } from './shop.js';
import { dayMonth, isDate, plus, spoken } from './dates.js';
import { aisle } from './aisles.js';

const DATES = '[!info]- Use-by dates (kept by the recipe website)';
export const NONE = 'none', FROZEN = 90; // days in the freezer

// Days in the fridge, or in the cupboard for what belongs there. Meat, fish and eggs follow the US cold storage chart
// (foodsafety.gov), the rest the tables of Clemson and Ohio State. Where they give a range for meat or fish it is the
// number they all allow, for the others about the middle. The first rule that fits wins
const RULES = [
  [null, /\b(?:zest|dried|frozen|tinned|canned)\b/],
  [30, /\b(?:chorizo|salami|prosciutto|pancetta|anchov\w*)\b/],
  [7, /\b(?:bacon|lardons?|smoked sausages?|ham|gammon)\b/],
  [2, /\b(?:chicken|turkey|duck|mince|sausages?|boerewors|fish|hake|salmon|tuna|cod|kingklip|snoek|trout|calamari|squid|mussels?|stewing)\b/],
  [3, /\b(?:prawns?|shrimps?|crab|seafood)\b/],
  [4, /\b(?:beef|steaks?|lamb|pork|ribs|brisket|ostrich)\b/],
  [28, /\beggs?\b/],
  [28, /\b(?:cheddar|gouda|gruyere|parmesan|pecorino|emmental|provolone|fontina|hard cheese)\b/],
  [14, /\b(?:butter|sour cream|halloumi|feta)\b/],
  [7, /\b(?:cream cheese|cottage cheese|ricotta|mascarpone|mozzarella|paneer|brie|camembert|cream|yogh?urt|milk|buttermilk|maas|amasi|tofu|hummus)\b/],
  [21, /\bcheese\b/],
  [5, /\b(?:bread|breads|buns?|rolls?|baguettes?|ciabatta|pitas?|naan|roti|croissants?|bagels?|brioche|sourdough)\b/],
  [10, /\b(?:tortillas?|wraps?|flatbreads?)\b/],
  [null, /\bjuice\b/],
  [14, /\bsweet potato(?:es)?\b/],
  [30, /\b(?:onions?|shallots?|garlic|potato(?:es)?|butternuts?|pumpkins?)\b(?<!\bspring onions?)/],
  [21, /\b(?:ginger|apples?|lemons?|limes?|oranges?|naartjies?|lime leaves|lime leaf)\b/],
  [14, /\b(?:carrots?|cabbage|beetroots?|radish(?:es)?|parsnips?|turnips?)\b/],
  [3, /\b(?:berries|blueberr\w+|strawberr\w+|raspberr\w+|mushrooms?|sprouts?|corn|mealies|mealy|rocket|asparagus)\b/],
  [4, /\b(?:avocados?|avos?|bananas?|spring onions?|peas|mangetout|sugar snaps?|broccoli|tenderstem|baby marrows?|courgettes?|zucchinis?|peach(?:es)?|pears?|plums?|grapes)\b/],
  [10, /\b(?:rosemary|thyme|sage)\b/],
];
const AISLES = { 'Fruit and vegetables': 7, 'Meat and fish': 2, 'Dairy and eggs': 7, Bakery: 5 }; // what no rule names. The other sections keep, so they have no date
export function keeps(name) { // how many days, or null for what keeps for months
  const days = AISLES[aisle(name)], n = norm(name);
  if (!days) return null;
  const rule = RULES.find(([, re]) => re.test(n));
  return rule ? rule[0] : days;
}

// ---------- the note ----------

export function readDates(text) { // { items: Map(name -> { in, by }), checked }
  const items = new Map();
  let checked = '';
  for (const l of readCallout(text, DATES)) {
    const day = l.match(/^checked (\d{4}-\d\d-\d\d)$/)?.[1], [, name, rest] = l.match(/^(.*\S):\s+(.+)$/) ?? [];
    if (day) checked = day;
    else if (name) items.set(norm(name), { in: rest.match(/\bin (\d{4}-\d\d-\d\d)\b/)?.[1] ?? '', by: rest.match(/\bby (\d{4}-\d\d-\d\d|none)\b/)?.[1] ?? '' });
  }
  return { items, checked };
}
function writeDates(text, change) { // only for what is there
  const all = readDates(text), here = new Set(readKitchen(text).map(norm));
  change(all);
  const put = [...all.items].filter(([k, x]) => here.has(k) && (x.in || x.by)).sort((a, b) => a[0].localeCompare(b[0])).map(([k, x]) => `${k}: ${[x.in && 'in ' + x.in, x.by && 'by ' + x.by].filter(Boolean).join(', ')}`);
  return writeCallout(text, DATES, all.checked ? [...put, 'checked ' + all.checked] : put);
}

// The store's changes to the note. kitchen: { item, on, at: the day it went in, by }, use-by: { item, at, by }, checked: { at }
const entry = ({ at = '', by = '' }) => ({ in: isDate(at) ? at : '', by: isDate(by) || by === NONE ? by : '' });
export const kitchenOps = {
  kitchen(text, op) {
    const next = setKitchen(text, op);
    if (op.on && !op.at && !op.by) return next;
    return writeDates(next, ({ items }) => { if (op.on) items.set(norm(op.item), entry(op)); else items.delete(norm(op.item)); });
  },
  'use-by': (text, op) => writeDates(text, ({ items }) => { items.set(norm(op.item), entry(op)); }),
  checked: (text, op) => writeDates(text, (all) => { all.checked = isDate(op.at) ? op.at : op.was ?? ''; }),
};

// ---------- the dates ----------

export function useBy(name, x) { // { date, own: set by hand } or null
  if (!x || x.by === NONE) return null;
  if (x.by) return { date: x.by, own: true };
  const days = x.in ? keeps(name) : null;
  return days === null ? null : { date: plus(x.in, days), own: false };
}
export function datesOf(text) { // Map(name as the note spells it -> { date, own })
  const { items } = readDates(text);
  return new Map(readKitchen(text).map((n) => [n, useBy(n, items.get(norm(n)))]).filter(([, d]) => d));
}
export const daysTo = (date, today) => Math.round((Date.parse(date) - Date.parse(today)) / 86400000);
export const SOON = 2; // days left from which it is marked
export const stateOf = (date, today) => { const n = daysTo(date, today); return n < 0 ? 'past' : n <= SOON ? 'soon' : ''; };
// Worked out ones have the ~ that every estimate on the site has
export function sayDate({ date, own }, today) { const n = daysTo(date, today); return (own ? '' : '~') + (n === 0 ? 'today' : n === 1 ? 'tomorrow' : dayMonth(date)); }
export const longDate = ({ date, own }) => `${own ? 'Use by' : 'Use by about'} ${spoken(date)}`;

// ---------- the question on Sunday ----------

export const isSunday = (date) => new Date(date).getUTCDay() === 0;
export const toCheck = (text, today) => isSunday(today) && readKitchen(text).length > 0 && readDates(text).checked !== today;
