// Lighter and high-protein versions of a recipe: which lines of ingredients to change, and into what. Pure text in, answers out.
// It goes by a list of kitchen swaps, not by a service, and every suggestion is weighed with the sums of Ingredient Macros first:
// one that makes hardly any difference to a serving is not shown. Nothing here changes a recipe.
import { lib, macros as M } from './vault-scripts.js';

// Per 100 g, for what the swaps bring in and Ingredient Macros has no row for. A row with the same name in the note wins.
const MORE = M.parseList(`| Ingredient | kcal | Protein | Carbs | Fat | Weights | Source |
| --- | --- | --- | --- | --- | --- | --- |
| reduced-fat cheddar | 316 | 27.4 | 2.7 | 20.4 | slice 20, unmeasured 50, 100 ml 45 | USDA: Cheese, cheddar, reduced fat |
| reduced-fat mozzarella | 254 | 24.3 | 2.8 | 15.9 | unmeasured 80 | USDA: Cheese, mozzarella, part skim milk |
| low-fat milk | 42 | 3.4 | 5 | 1 | 100 ml 103 | USDA: Milk, lowfat, fluid, 1% milkfat |
| fat-free greek yogurt | 59 | 10.2 | 3.6 | 0.4 | 100 ml 103 | USDA: Yogurt, Greek, plain, nonfat |
| light mayonnaise | 334 | 0.6 | 8.5 | 32.9 | 100 ml 95 | USDA: Salad dressing, light mayonnaise |
| chicken sausage | 183 | 21.4 | 14.3 | 4.5 | each 80 | USDA: Sausage, chicken or turkey, Italian style |
| cauliflower rice | 25 | 1.9 | 5 | 0.3 |  | USDA: Cauliflower, raw |
| light coconut milk | 75 | 0.8 | 2 | 7 | can 400 | Estimate |
| red lentil pasta | 345 | 25 | 55 | 2 |  | Estimate |
`);
export const withMore = (list) => new Map([...MORE, ...list]);

export const GOALS = {
  lighter: { title: 'Lighter', about: 'Fewer calories, same dish', key: 'kcal', least: 15, sign: -1, unit: 'kcal' },
  protein: { title: 'High protein', about: 'More protein, same taste', key: 'protein', least: 1, sign: 1, unit: 'g protein' },
};

const round = (n) => (n >= 100 ? Math.round(n / 25) * 25 : n >= 20 ? Math.round(n / 5) * 5 : Math.round(n * 10) / 10);
const less = (by) => (l) => lib.scaleLine(l, by).replace(/^\d+\.\d+(?=\s*(?:g|ml)\b)/, (n) => (n >= 50 ? Math.round(n / 5) * 5 : Math.round(n * 2) / 2)).replace(/\s*\(0\.\d+[^)]*\)/, ''); // "40 ml", not "40 ml (0.17 cup)"
const grain = (what, by = 1) => (l, re) => lib.scaleLine(l, by).replace(re, what).replace(/\s*[,(].*$/, ''); // how rice is rinsed says nothing about these
const more = (l) => { // a quarter more of it: whole pieces when it is counted, a round weight when it is weighed
  const m = l.match(/^(\d+(?:\.\d+)?)(\s*(?:g|kg)\b)?(?:\s*\([^)]*\))?/);
  if (!m) return null;
  const n = Number(m[1]) * 1.25;
  return `${m[2] === undefined ? Math.ceil(n) : /kg/.test(m[2]) ? Math.round(n * 100) / 100 : round(n)}${m[2] ?? ''}${l.slice(m[0].length)}`;
};
const to = (what) => (l, re) => l.replace(re, what);

const OIL = /\b(?:extra[- ]virgin )?(?:olive|sunflower|avocado|coconut|canola|vegetable) oil\b/i, BUTTER = /(?<!peanut )\b(?:(?:un)?salted )?butter\b(?! (?:beans?|lettuce|chicken))/i;
const CREAM = /(?<!sour |coconut |ice |herb )\b(?:(?:fresh|double|single|cooking|whipping|heavy) )?cream\b(?! cheese)/i, YOGHURT = /(?<!fat-free )\b(?:greek |plain |natural )*yogh?urt\b(?:, full[- ]fat)?/i;
const HARD = /\b(?:cheddar|gouda|gruy[eè]re|fontina|colby)(?: cheese)?\b|^\d+\s+cheese(?= slices)/i, SOFT = /\b(?:mozzarella|provolone)(?: cheese)?\b/i, MINCE = /\b(?:beef|lamb|pork) mince\b(?:, (?:ideally [^,]*|\d+% fat))?/i;
const PASTA = /\b(?:pasta|spaghetti|tagliatelle|fettuccine|penne|macaroni|linguine|fusilli|rigatoni)\b/i, RICE = /\b(?:white |brown |basmati |jasmine |long[- ]grain )*rice\b(?! (?:noodles|vinegar|flour|paper))/i;
const LEAN = /(?:\b(?:beef|chicken) mince\b|\bchicken (?:breasts?|thighs?|drumsticks?)(?: fillets?)?|\bprawns?\b|\bhake\b|\bseafood mix\b|\bfish fillets?\b|\bsalmon\b|\btofu\b|\bstewing beef\b|\b(?:sirloin|rump) steaks?\b|\blentils\b|\bchickpeas\b|\b(?:cannellini|black|kidney|butter) beans\b)/i;
const FRYING = /\boil\b.*\bfrying\b/i, ONSKIN = /(?<=\bchicken (?:thighs?|drumsticks?)\b.*)\bskin[- ]on\b/i, FATFREE = 'fat-free Greek yoghurt';
const steak = (l, re) => l.replace(re, (w) => (/s$/i.test(w) ? 'rump steaks' : 'rump steak'));

// [what the line has, what becomes of it, more]. The first that fits counts.
//   sweet: also in a dessert or a drink, where the other swaps would spoil the dish
//   off: not switched on by itself, as it changes the plate and not only the sums
//   roux: not when the recipe makes a white sauce, which needs its fat
//   tip: what the cook has to know
const RULES = {
  lighter: [
    [/\bsugar\b(?! syrup| snap)/i, less(.75), { sweet: 'only' }], [/\b(?:full[- ](?:cream|fat) )?milk\b/i, (l, re) => l.replace(re, 'low-fat milk').replace(/, (?:preferably )?full[- ]fat\b/i, ''), { sweet: true, not: /coconut|evaporated|condensed|butter ?milk|low[- ]fat|skim|almond|oat|soya?\b/i }],
    [FRYING, () => 'cooking spray, for frying'], [OIL, less(.5), { not: /spray/i }], [BUTTER, less(.5), { roux: true }],
    [/\bcoconut (?:milk|cream)\b(?:, full[- ]fat)?/i, (l, re) => l.replace(/\bfull[- ]fat /i, '').replace(re, 'light coconut milk'), { not: /\blight\b/i }],
    [/\bsour cream\b|\bcr[eè]me fra[iî]che\b/i, to(FATFREE), { tip: 'Stir it in off the heat, so that it does not split.' }], [CREAM, to('evaporated milk'), { not: /\bcoconut\b/i, tip: 'Simmer it gently. It is thinner than cream, so give the sauce a few minutes more.' }],
    [/\bmayonnaise\b/i, to('light mayonnaise'), { not: /\blight\b/i }], [/(?<!herb )\bcream cheese\b|\bmascarpone\b/i, to('smooth cottage cheese')], [YOGHURT, to(FATFREE), { not: /fat[- ]free/i }],
    [HARD, to('reduced-fat cheddar'), { not: /reduced/i }], [SOFT, to('reduced-fat mozzarella'), { not: /reduced/i }], [/\b(?:feta|halloumi)\b/i, less(.5), { off: true }],
    [MINCE, to('beef mince, 5% fat'), { not: /\b5% fat/ }], [ONSKIN, to('skin removed')], [/\brib-?eye steaks?\b/i, steak], [/\bbeef brisket\b(?:, chuck)?/i, to('stewing beef')],
    [/\b(?:pork |smoked |beef )?sausages?\b/i, (l, re) => l.replace(re, (w) => (/s$/i.test(w) ? 'chicken sausages' : 'chicken sausage')), { not: /chicken|vegetarian|vegan/i }], [/\b(?:streaky )?bacon(?: lardons)?\b/i, to('lean smoked ham')],
    [/\bcorn chips\b/i, less(.5)], [/\b(?:hot )?honey\b/i, less(.5)], [RICE, grain('cauliflower rice', 2), { off: true, not: /arborio|sushi|cauliflower/i, tip: 'Fry it for 5 minutes instead of boiling it.' }], [PASTA, less(.75), { off: true }],
  ],
  protein: [
    [MINCE, to('beef mince, 5% fat'), { not: /\b5% fat/ }], [/\bchicken thigh fillets\b/i, to('chicken breast fillets'), { tip: 'Breast dries out sooner than thigh, so take it off the heat as soon as it is done.' }], [ONSKIN, to('skin removed')],
    [/\b(?:pork |smoked |beef )?sausages?\b/i, (l, re) => l.replace(re, (w) => (/s$/i.test(w) ? 'chicken sausages' : 'chicken sausage')), { not: /chicken|vegetarian|vegan/i }], [/\brib-?eye steaks?\b/i, steak], [/\bbeef brisket\b(?:, chuck)?/i, to('stewing beef')],
    [/\bsour cream\b|\bcr[eè]me fra[iî]che\b/i, to(FATFREE), { tip: 'Stir it in off the heat, so that it does not split.' }], [CREAM, to('evaporated milk'), { not: /\bcoconut\b/i, tip: 'Simmer it gently. It is thinner than cream, so give the sauce a few minutes more.' }],
    [/\bmayonnaise\b/i, to(FATFREE), { off: true }], [/(?<!herb )\bcream cheese\b|\bmascarpone\b/i, to('smooth cottage cheese')], [YOGHURT, to(FATFREE), { not: /fat[- ]free/i }],
    [HARD, to('reduced-fat cheddar'), { not: /reduced/i }], [PASTA, to('red lentil pasta'), { not: /lentil|chickpea|protein/i, tip: 'It cooks faster than wheat pasta, so follow the time on the pack.' }], [/\bcouscous\b/i, to('quinoa'), { off: true }], [RICE, grain('quinoa'), { off: true, not: /arborio|sushi|cauliflower/i }],
    [LEAN, more],
  ],
};

// Alternatives in a line, "(or cheddar)" and ", or half pork", say nothing any more once one of them is chosen
const clean = (l) => l.replace(/\s*\((?:about\b[^)]*|[^)]*\bor\b[^)]*)\)/gi, '').replace(/,?\s+or\b(?:[^,(]|\([^)]*\))*/gi, '').replace(/\s+/g, ' ').trim();
const SWEET = ['dessert', 'drink'];

function* changes(line, goal, { sweet, roux }) { // { now, off, tip }, the first choice first
  const l = clean(line);
  if (!l || /^#/.test(l) || l.includes('[[')) return; // a recipe of its own is changed there
  for (const [re, run, { sweet: s, off = false, not, tip = '', roux: fat } = {}] of RULES[goal]) {
    if ((sweet ? !s : s === 'only') || (fat && roux) || !re.test(l) || not?.test(l)) continue;
    const now = run(l, re);
    if (now && now !== l) yield { now, off, tip };
  }
}

// What changing one line does to the whole recipe: { kcal, protein, carbs, fat }, or null when either side cannot be weighed
export function difference(line, now, list) {
  if (/^\D*$/.test(now) && /\d/.test(line)) return null; // "2 chicken breasts" for "tofu": how much is not known
  const all = withMore(list), [a, b] = [line, now].map((l) => M.calculate([l], all, lib));
  return a.unknown.length || b.unknown.length ? null : Object.fromEntries(M.KEYS.map((k) => [k, b.total[k] - a.total[k]]));
}

// lines: the ingredients as they are now. fine(text): whether everyone who eats it can have it. Returns [{ i, line, now, by: the difference
// for one serving, off, tip }], the biggest first
export function suggest({ lines, types = [], servings }, goal, list, fine = () => true) {
  const n = M.yieldOf(servings)?.n ?? 4, { key, least, sign } = GOALS[goal], has = (re) => lines.some((l) => re.test(l));
  const dish = { sweet: types.some((t) => SWEET.includes(t)), roux: has(/\bflour\b/i) && has(/\bmilk\b/i) };
  return lines.flatMap((line, i) => {
    for (const c of changes(line, goal, dish)) {
      const d = difference(line, c.now, list);
      if (d && d[key] * sign / n >= least && fine(c.now, line)) return [{ i, line, ...c, by: M.divide(d, n) }];
    }
    return [];
  }).sort((a, b) => (b.by[key] - a.by[key]) * sign);
}
