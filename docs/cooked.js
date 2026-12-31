// What cooking leaves of the vitamins and minerals. The steps of a recipe say which ingredients are cooked and how, and USDA's Table of
// Nutrient Retention Factors, release 6 (2007), says what is left of each nutrient after that. Fixed rules on words, no AI, so a new recipe
// works as soon as it is saved. Pure text and sums: no page. A note can overrule the reading with "cooked: yes" or "cooked: no".
import { norm } from './vault.js';

// ---------- what is left, in percent ----------

// Of the first nine in turn: B1, B2, B3, B6, B12, choline, folate, A, C. Then calcium, copper, iron, magnesium, phosphorus, potassium,
// sodium, zinc, where a dish that is not listed keeps them all. USDA has no factors for B5, D, E, K, manganese and selenium, so those stay whole.
// stew: the liquid is eaten too. drain: it is thrown away
const KEYS = ['b1', 'b2', 'b3', 'b6', 'b12', 'choline', 'folate', 'a', 'c', 'calcium', 'copper', 'iron', 'magnesium', 'phosphorus', 'potassium', 'sodium', 'zinc'];
const LEFT = {
  beef: { oven: '55 95 75 50 70 90 95 75 80 90 100 100 85 85 80 85 100', stew: '60 100 90 50 75 90 70 80 85' }, // 0601, 0754
  lamb: { oven: '60 90 80 65 80 90 70 75 80 100 90 95 85 85 85 85 100', stew: '45 85 95 70 75 90 65 80 85' }, // 1001, 1056
  pork: { oven: '70 100 80 65 90 100 85 75 80 75 95 80 95 90 85 90 100', stew: '60 100 90 50 75 90 70 80 85' }, // 1251, and simmered as beef
  poultry: { oven: '70 90 80 80 65 70 60 75 80 95 95 90 75 80 80 80 100', stew: '75 100 95 65 65 70 70 80 85' }, // 0805, 0856
  fish: { oven: '90 95 95 90 90 100 90 90 80' }, // 2301
  egg: { oven: '80 95 90 95 80 80 75 100 80', fry: '85 95 95 95 85 85 75 100 80' }, // 0101, 0103
  dairy: { oven: '75 100 100 75 55 75 80 100 65', stew: '90 100 100 90 80 90 85 100 85', fry: '90 100 100 90 80 90 85 100 85' }, // 0001, 2151
  greens: { oven: '90 95 95 95 100 100 85 90 85', stew: '90 95 95 95 100 100 75 95 70', drain: '80 90 85 85 100 100 60 95 55 95 95 95 95 85 85 95 95' }, // 3015, 3006, 3005
  vegetable: { oven: '90 95 95 95 100 100 85 95 85', fry: '90 95 95 95 100 90 80 90 85', stew: '90 95 95 90 100 100 85 95 85', drain: '80 90 85 85 100 100 65 90 75 95 95 95 95 90 90 95 95' }, // 3771, 3785, 3776, 3775
  tomato: { oven: '95 95 95 95 100 90 70 95 95' }, // 3751
  potato: { oven: '85 95 95 95 100 100 90 100 80', fry: '80 95 95 95 100 95 75 100 80', stew: '80 95 95 95 100 100 90 100 80', drain: '80 95 95 95 100 100 75 100 75 95 95 95 95 95 90 95 95' }, // 3301, 3315, 3309, 3308
  legume: { oven: '70 80 75 75 100 100 65 90 70 90 75 90 85 95 80 95 90', drain: '65 75 70 70 100 100 60 85 65 85 70 85 80 90 75 90 85' }, // 0502, 0501
  pasta: { oven: '65 75 65 80 100 95 70 95 70', drain: '65 75 65 80 100 95 70 95 70 95 90 75 85 85 30 50 100' }, // 0381, with the minerals kept when the water is
  rice: { oven: '75 90 95 90 100 100 60 95 75', drain: '75 90 95 90 100 100 60 95 75 95 90 90 95 90 85 95 95' }, // 0431, the same
  flour: { oven: '80 90 90 90 100 95 70 90 80' }, // 0301
  fruit: { oven: '80 95 90 95 100 100 60 85 80 95 90 100 100 100 90 100 100' }, // 0151
  nut: { oven: '85 95 95 95 100 100 80 95 80' }, // 2201
  ready: { oven: '95 100 100 100 100 100 95 100 90' }, // 3788: cooked before it was bought, so only heated again
};
for (const ways of Object.values(LEFT)) for (const [way, text] of Object.entries(ways)) { const n = text.split(' ').map(Number); ways[way] = Object.fromEntries(KEYS.map((k, i) => [k, (n[i] ?? 100) / 100])); }
export const left = (kind, way) => LEFT[kind]?.[way] ?? LEFT[kind]?.oven ?? null; // null: nothing is lost

// ---------- what a food is ----------

const KINDS = [ // the first that fits. A name that fits none counts as a vegetable, whose losses are in the middle
  [null, /\b(?:oil|spray|salt|sugar|vinegar|syrup|honey|stock|broth|dashi|cubes?|sauce|ketchup|mustard|mayonnaise|soda|baking powder|cornflour|extract|jam|wine|sake|mirin|rum|vodka|gin|beer|water|coffee|tea|sriracha|gochujang|amino|miso|marmite|bovril|ice cream|liqueur|bitters|cola|coke|juice drink|chocolate|cocoa)s?\b/],
  ['ready', /\b(?:cooked|grilled|fried|roast(?:ed)?|rotisserie|boiled|mashed|scrambled|smoked salmon|baked (?:bean|potato)|ham|salami|polony|vienna|biltong|droewors|tuna|toast|pizza|burger|pie|soup|cereal|corn flakes|muesli|granola|pap|porridge|popcorn|chips?|crisps?|biscuit|cookie|cake|bread(?:crumb)?s?|panko|bun|rolls?|pita|tortillas?|naan|wraps?|bagel|croissant|rosti|hummus|tinned (?:lentil|chickpea|black bean)|sandwich|omelette|nuggets?|fries|samosa|sushi)s?\b/],
  ['tomato', /\btomato(?:es)?\b|passata|salsa/],
  ['poultry', /\b(?:chicken|turkey|duck)\b/], ['lamb', /\b(?:lamb|mutton)\b/], ['pork', /\b(?:pork|bacon|sausages?|chorizo|boerewors|gammon|lardons?)\b/],
  ['beef', /\b(?:beef|steak|mince|brisket|veal|ostrich|venison|oxtail)\b/],
  ['fish', /\b(?:fish|hake|salmon|cod|trout|kingklip|snoek|haddock|prawns?|shrimps?|mussels?|calamari|squid|seafood|anchov\w+|sardines?|crab|crayfish)\b/],
  ['nut', /\b(?:peanut|almond|cashew|walnut|macadamia|pecan|pistachio|pine nut|nut|sesame|tahini|seeds?|desiccated coconut)s?\b/], ['egg', /\beggs?\b/],
  ['greens', /\b(?:spinach|kale|chard|cabbage|lettuce|rocket|bok choy|pak choi|basil|coriander|parsley|dill|mint|chives?|sage|spring onions?|morogo)\b/],
  ['dairy', /\b(?:milk|cream|creme fraiche|buttermilk|yogh?urt|cheese|cheddar|gouda|mozzarella|parmesan|gruyere|fontina|provolone|feta|halloumi|ricotta|mascarpone|paneer|butter|ghee)\b/],
  ['vegetable', /sweet potato|butternut|green beans?|bean sprouts?|garlic|ginger/], ['potato', /\bpotato(?:es)?\b/],
  ['legume', /\b(?:lentils?|chickpeas?|beans?|split peas?|soya)\b/], ['ready', /\btofu\b/],
  ['pasta', /\b(?:pasta|spaghetti|macaroni|penne|fettuccine|tagliatelle|linguine|fusilli|orzo|gnocchi|lasagn[ae]|noodles?|cannelloni|udon|ramen|couscous)\b/],
  ['rice', /\b(?:rice|quinoa|barley|samp|bulgur|oats?)\b/], ['flour', /\b(?:flour|maize meal|semolina|yeast)\b/],
  ['fruit', /\b(?:lemon|lime|orange|naartjie|apple|banana|strawberr\w+|blueberr\w+|berr\w+|dates?|raisins?|pineapple|mango|peach|pear|apricot|grapes?|cherr\w+|avocado|avo|juice|olives?)s?\b/],
];
const known = new Map();
// kcal per 100 g, when it is known: tinned beans have under 180, dry ones over 300, and the tin has done the cooking
export function kindOf(name, kcal = null) {
  const key = norm(name) + '|' + kcal;
  if (!known.has(key)) { const hit = KINDS.find(([, re]) => re.test(norm(name))), kind = hit ? hit[0] : 'vegetable'; known.set(key, kind === 'legume' && (kcal !== null && kcal < 180 || /tinned|canned/.test(norm(name))) ? 'ready' : kind); }
  return known.get(key);
}
const MUST = new Set(['beef', 'lamb', 'pork', 'poultry', 'fish', 'egg', 'pasta', 'rice', 'potato', 'legume', 'flour']); // nobody eats these raw, so where a recipe cooks they are cooked, whatever the steps leave out
const COLD = /\b(?:lettuce|cucumber|avocado|avo|rocket|gherkins?|dill pickles?|radish|coleslaw)\b/; // these stay raw unless a step cooks them by name

// ---------- the words of the steps ----------

const plain = (s) => norm(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[*_`]/g, '').replace(/[’‘]/g, "'");
const OVEN = /\b(?:bake|roast|grill|broil|braai|barbecue|in the oven|to the oven|air ?fry|under the grill)\b/, FRY = /\b(?:fry|sear|brown|saute|soften|toast|griddle|wilts?|melts?|melted|char|caramelise|caramelize|crisp up|sizzle)\b/;
const STEW = /\b(?:simmer|boil|bubble|stew|poach|braise|steam|blanch|parboil|reduce|slow cook|pressure cook|microwave)\b|\bboiling (?:\w+ )?(?:water|stock|broth)\b|\bhot (?:\w+ )?stock\b/, ANY = /\b(?:cook|heat through|reheat|warm through|scramble)\b/;
const TIMED = /\bfor (?:the )?(?:last |final )?(?:about |another |around |up to )?[\d½¼].*?(?:min|hour|sec)/, REST = /\b(?:rest|stand|cool|leave|marinate|soak|chill|knead|whisk|beat|fridge|refrigerate|infuse|set aside|freeze|rise|prove|sit|blend|mix|soften in)\b/;
const NOT_HEAT = [ // words that look like cooking and are not
  /\b(?:do not|don't|no need to|does not need to|never|without|not to|before you|instead of) (?:\w+ ){0,2}?\w+/g, /\bno[- ](?:bake|cook)\b/g, /\bpre-?heat[^,;]*/g, /\bheat (?:the |an |your |a )?(?:oven|grill|air fryer|braai)\b[^,;]*/g,
  /\bboil (?:a|the) kettle\b/g, /\bbrown(?:ed)? (?:bits?|sugar|rice|paper|bread|lentils?|onions?)\b/g, /\b(?:on|with|the|of|to) (?:toast|roast|stew|boil)\b(?! until)/g, /\b(?:(?:off|from) the heat|(?:high|medium|low|gentle|more|over|the) heat)\b/g, /\breduce (?:the heat|to|heat)\b/g, /\bcook'?s\b/g, /\bcook book\b/g,
];
export function wayOf(clause) { // 'oven', 'fry', 'stew', 'cook' when it does not say how, or '' for a piece of a step that cooks nothing
  let s = plain(clause).replace(/\b(?:bring|brought|return|come|comes) (?:\w+ ){0,4}?to (?:the|a) (?:\w+ )?boil\b/g, 'simmer');
  for (const re of NOT_HEAT) s = s.replace(re, ' ');
  if (STEW.test(s)) return 'stew';
  if (OVEN.test(s)) return 'oven';
  if (FRY.test(s)) return 'fry';
  if (ANY.test(s)) return /\b(?:pan|skillet|wok|oil|butter)\b/.test(s) ? 'fry' : 'cook';
  return TIMED.test(s) && !REST.test(s) && /\b(?:add|stir|toss|turn|flip|cover|put|return)\b/.test(s) ? 'fry' : '';
}
const clausesOf = (step) => step.split(/(?<!\d)[.;](?!\d)|,? (?:and )?then |, (?=(?:top|garnish|scatter|sprinkle|serve|finish)\b)/i).map((s) => s.trim()).filter(Boolean);

const LOOSE = new Set('fresh ground dried dry tinned canned frozen chopped crushed grated sliced diced large small medium big baby ripe red green yellow white black brown dark light hot sweet spring plain full lean boneless skinless smoked whole clove leaf leave sheet stick piece fillet cube stock sauce paste juice powder flake seasoning spice mix mixed oil water salt sugar free range thai italian greek dijon cherry roma and or with of the in for a pepper'.split(' '));
const one = (w) => w.replace(/ies$/, 'y').replace(/(?<=o|ch|sh|x)es$/, '').replace(/leaves$/, 'leaf').replace(/(?<![su])s$/, '');
const SAME = { yoghurt: 'yogurt', aubergine: 'brinjal', eggplant: 'brinjal', courgette: 'marrow', zucchini: 'marrow', cilantro: 'coriander', shrimp: 'prawn', scallion: 'spring onion', capsicum: 'pepper', chili: 'chilli', chilly: 'chilli', chily: 'chilli', chile: 'chilli', mealy: 'corn', mealie: 'corn', garbanzo: 'chickpea' };
const wordsOf = (s) => plain(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((w) => SAME[one(w)] ?? one(w)).join(' ').split(' ').filter(Boolean);
const ALSO = { beef: ['mince', 'meat', 'patty', 'steak', 'meatball'], lamb: ['mince', 'meat', 'meatball'], pork: ['mince', 'meat', 'meatball'], poultry: ['chicken', 'meat', 'thigh', 'breast', 'fillet'], fish: ['fish', 'seafood', 'fillet'], pasta: ['pasta', 'noodle'], tomato: ['tomato'], vegetable: ['vegetable', 'veg'] };
const HERB = /^(?:fresh )?(?:basil|coriander|parsley|dill|mint|chives?|sage|thyme|oregano|rosemary)$/, SPICE = /\b(?:ground|dried|powder|spice|seasoning|masala|paprika|pepper|flakes)\b/;
const MIX = /\b(?:mixture|filling|batter|dough|balls|patties|everything|burritos?|parcels|koftas?|meatballs)\b/;
const MADE = /\b(?:it|them|mixture|filling|batter|dough|balls|patties|everything|dish|tray|pot|pan|stew|curry|soup|pie|cake|custards?|ramekins|tins?|casserole|burritos?|rolls|wraps|parcels|pieces|sandwich(?:es)?|together|contents)\b/;
const INTO = /\b(?:stir (?:in|through|the)|add|pour (?:in|over)|whisk in|mix in|return|crumble in|tip in|nestle|melt)\b/, SERVING = /\b(?:serve|plate|garnish|to serve|bowls)\b/;
const PORTION = /\b(?:rest|remaining|reserved?|half|extra)\b/;
const RAW_LINE = /\b(?:to serve|for serving|to garnish|for garnish|garnish|for topping|raw|to top)\b/, RAW_GROUP = /\b(?:to serve|garnish|toppings?|salads?|slaw|salsa|guacamole|tzatziki|dressing|to finish|frosting|icing|pickled?)\b/;

// Which steps name each ingredient. Longer names go first and are taken out, so that "red onion" is not read as the onion
function mentions(items, clauses) {
  const at = items.map(() => new Set()), loose = new Set(), inUse = items.map((x) => { const w = wordsOf(x.name), core = w.filter((y) => !LOOSE.has(y)); return { full: w.join(' '), core, also: [...ALSO[x.kind] ?? [], ...HERB.test(norm(x.name)) ? ['herb'] : []] }; });
  const order = [...new Set(inUse.map((x) => x.full))].sort((a, b) => b.length - a.length);
  clauses.forEach((c, k) => {
    let text = ` ${wordsOf(c.text).join(' ')} `;
    for (const full of order) if (full && text.includes(` ${full} `)) { inUse.forEach((x, i) => { if (x.full === full) at[i].add(k); }); text = text.replaceAll(` ${full} `, ' | '); }
    const words = new Set(text.split(' ').filter(Boolean));
    inUse.forEach((x, i) => { if (x.core.some((w) => words.has(w)) || !items.some((y, j) => j !== i && y.kind === items[i].kind && at[j].has(k)) && x.also.some((w) => words.has(w)) || !x.core.length && x.full && wordsOf(items[i].name).every((w) => words.has(w))) at[i].add(k); });
  });
  clauses.forEach((c, k) => { // "the sauce ingredients" and "everything", for what no step names
    const words = new Set(wordsOf(c.text)), group = items.map((x) => x.group && wordsOf(x.group).filter((w) => !LOOSE.has(w) || w === 'sauce').some((w) => words.has(w)) && /\b(?:ingredients?|sauce|marinade|dressing|salad|salsa|toppings?|filling|rub|paste|soak|guacamole|slaw|tzatziki|vegetables)\b/.test(plain(c.text)));
    inUse.forEach((x, i) => { if ((!at[i].size || loose.has(i)) && (group[i] || /\b(?:everything|all (?:the |of the )?(?:\w+ )?ingredients|(?:remaining|rest of the|other) (?:\w+ ){0,3}ingredients)\b/.test(plain(c.text)) && !/\b(?:chop everything|until everything)\b/.test(plain(c.text)))) { loose.add(i); at[i].add(k); } });
  });
  return at.map((s) => [...s].sort((a, b) => a - b));
}

// ---------- a recipe ----------

// items: [{ name, line, group, kind }] in the order of the recipe. steps: the directions, one a line. said: 'yes' or 'no' from the note
// Returns { cooks, read, items: [{ way, raw }] }: how each is cooked, '' for not at all, and the part of it that stays raw, from 0 to 1.
// read: false when the recipe has no steps to go by
export function readCooking(items, steps, said = '') {
  const lines = String(steps ?? '').split('\n').map((l) => l.trim()).filter((l) => l && !/^insert\b/i.test(l)), none = { way: '', raw: 1 }, must = items.some((x) => MUST.has(x.kind) && x.kind !== 'flour');
  const clauses = lines.flatMap((l, step) => clausesOf(l).map((text) => ({ text, step, way: wayOf(text) })));
  clauses.forEach((c, k) => { const was = clauses[k - 1]; if (!c.way && was?.way && was.step === c.step && TIMED.test(plain(c.text)) && !REST.test(plain(c.text))) c.way = was.way; }); // "fry the garlic, then the onion for 2 minutes"
  const hot = clauses.flatMap((c, k) => (c.way ? [k] : []));
  const told = /^(?:no|false|raw)$/i.test(said) ? false : /^(?:yes|true)$/i.test(said) ? true : null, cooks = told ?? (lines.length ? hot.length > 0 : must);
  if (!cooks) return { cooks: false, read: lines.length > 0, items: items.map(() => none) };
  const cold = (x) => COLD.test(norm(x.name)) || RAW_LINE.test(norm(x.line)) || RAW_GROUP.test(norm(x.group));
  const tally = {}; for (const k of hot) tally[clauses[k].way] = (tally[clauses[k].way] ?? 0) + 1;
  const main = Object.entries(tally).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'stew';
  if (!hot.length) return { cooks: true, read: false, items: items.map((x) => (!cold(x) || MUST.has(x.kind) ? { way: x.kind === 'pasta' ? 'drain' : main === 'cook' ? 'stew' : main, raw: 0 } : none)) };

  const at = mentions(items, clauses), last = hot.at(-1), byStep = new Map(); // which ingredients each step names, without those that are in every pot
  items.forEach((x, i) => at[i].forEach((k) => { const s = clauses[k].step; if (!byStep.has(s)) byStep.set(s, new Set()); if (x.kind && !/garlic|black pepper|butter|\b(?:spice|dried|ground|powder|paprika|cumin|cayenne)\b/.test(norm(x.name))) byStep.get(s).add(i); }));
  // What shares a pot with it: a step that says "stir in" or "add" puts its ingredients in with those of the cooking before it
  const pots = lines.map(() => new Set()); let pot = new Set();
  lines.forEach((l, s) => {
    const named = byStep.get(s) ?? new Set(), text = plain(l), heats = clauses.some((c) => c.step === s && c.way), joins = pot.size && INTO.test(text) && !/\b(?:bowl|blender|jug|separate|another|meanwhile)\b/.test(text);
    pots[s] = new Set([...named, ...joins ? pot : []]);
    if (heats) pot = pots[s]; else if (joins) pot = new Set([...pot, ...named]);
  });
  const draining = clauses.map((c) => /\bdrain(?:ed|ing)?\b|\bpasta water\b|\bcooking water\b|\bboiling salted water\b|\bsalted (?:boiling )?water\b/.test(plain(c.text)) && !/\b(?:fat|oil|tin|can|paper|kitchen towel)\b/.test(plain(c.text)));

  // Every way the ingredient is cooked from the clause where it goes in. `k`: that clause
  function waysFrom(i, k) {
    const out = [], step = clauses[k].step, mates = new Set([i, ...pots[step]]); let seen = step;
    for (const h of hot) {
      const c = clauses[h];
      if (h < k) continue;
      for (; seen < c.step; seen++) { const n = byStep.get(seen) ?? new Set(); if (!SERVING.test(plain(lines[seen])) && [...n].some((x) => mates.has(x))) for (const x of n) mates.add(x); } // put together before it is cooked
      if (c.step === step) { out.push(c.way); continue; }
      const named = new Set([...byStep.get(c.step) ?? []].filter((n) => at[n].some((x) => clauses[x].step === c.step && x <= h))), mine = at[i].includes(h) || at[i].some((x) => clauses[x].step === c.step && x <= h);
      if (mine || !named.size || [...named].some((n) => mates.has(n)) || out.length && MADE.test(plain(c.text)) || c.step === step + 1 && MIX.test(plain(c.text))) { out.push(c.way); for (const n of named) mates.add(n); }
    }
    return out;
  }
  const dup = new Map(); // two lines with the same name are two uses, in the order of the recipe
  const result = items.map((x, i) => {
    const uses = at[i], safe = MUST.has(x.kind), stay = cold(x), same = items.filter((y) => y.name === x.name).length;
    const direct = uses.filter((k) => clauses[k].way);
    let ways = [], raw = 0;
    if (!uses.length) ways = stay && !safe ? [] : [main];
    else if (stay && !safe) { ways = direct.length ? direct.map((k) => clauses[k].way) : []; }
    else {
      const each = uses.map((k) => ({ k, ways: waysFrom(i, k) })), first = each[0], end = each.at(-1);
      if (same > 1) { // the group says where a line goes, else its turn does
        const n = dup.get(x.name) ?? 0; dup.set(x.name, n + 1);
        const steps = [...new Map(each.map((e) => [clauses[e.k].step, e])).values()], named = x.group && steps.find((e) => wordsOf(x.group).some((w) => !LOOSE.has(w) && wordsOf(lines[clauses[e.k].step]).includes(w)));
        ways = (named || steps[Math.min(n, steps.length - 1)]).ways;
      } else if (!first.ways.length) ways = each.find((e) => e.ways.length)?.ways ?? [];
      else if (!direct.length && end.k > last && !hot.some((h) => clauses[h].step === clauses[first.k].step + 1 && !byStep.get(clauses[h].step)?.size) && !uses.some((k) => clauses[k].step !== clauses[end.k].step && hot.some((h) => h > k && clauses[h].step === clauses[k].step)) && !PORTION.test(plain(clauses[end.k].text))) ways = []; // sliced at the start, on the plate at the end
      else {
        ways = first.ways;
        const later = each.slice(1).some((e) => !e.ways.length && PORTION.test(plain(clauses[e.k].text)) && clauses[e.k].step !== clauses[first.k].step);
        if (later && (HERB.test(norm(x.name)) || ['greens', 'fruit', 'dairy', 'nut'].includes(x.kind)) && !/spinach|cabbage|halloumi|paneer/.test(norm(x.name))) raw = .5; // "the rest of the coriander"
      }
    }
    if (!ways.length && SPICE.test(norm(x.name)) && !stay) ways = [main];
    if (!ways.length && safe) ways = [TYPED.find(([, re]) => re.test(plain(x.line)))?.[0] ?? main];
    if (!ways.length) return none;
    let way = ways.includes('stew') ? 'stew' : ways.includes('oven') ? 'oven' : ways.includes('cook') && !ways.includes('fry') ? (x.kind === 'pasta' || x.kind === 'rice' || main === 'cook' ? 'stew' : main) : 'fry';
    const wet = x.kind === 'pasta' || x.kind === 'potato' || x.kind === 'vegetable' || x.kind === 'greens' || x.kind === 'legume' || x.kind === 'rice';
    if (wet) {
      const steps = new Set(uses.map((k) => clauses[k].step)), boils = [...steps].some((s) => clauses.some((c) => c.step === s && /stew|cook/.test(c.way))), drains = clauses.some((c, k) => draining[k] && uses.some((u) => u <= k && clauses[u].step === c.step) && hot.some((h) => clauses[h].step <= c.step && steps.has(clauses[h].step)));
      if (boils && drains) way = 'drain';
      else if (x.kind === 'pasta' && [...steps].some((s) => /packet|package|instructions/.test(plain(lines[s])))) way = 'drain';
    }
    return { way, raw };
  });
  return { cooks: true, read: true, items: result };
}

// ---------- a food that was typed at a meal ----------

const TYPED = [['drain', /\b(?:boiled|blanched)\b/], ['stew', /\b(?:steamed|stewed|cooked|poached|braised|microwaved)\b/], ['fry', /\b(?:fried|sauteed|stir[- ]fried)\b/], ['oven', /\b(?:baked|roast(?:ed)?|grilled|braaied|toasted)\b/]];
export function typedWay(text, kind) { // "boiled broccoli" is cooked and "broccoli" is not. Meat, eggs, rice and the like always are
  const s = plain(text), said = TYPED.find(([, re]) => re.test(s))?.[0];
  if (/\braw\b/.test(s) || kind === 'ready' || kind === 'flour') return '';
  return said ?? (!MUST.has(kind) ? '' : kind === 'egg' ? 'fry' : ['pasta', 'potato', 'legume'].includes(kind) ? 'drain' : kind === 'rice' ? 'stew' : 'oven');
}
