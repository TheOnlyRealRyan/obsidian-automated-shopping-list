// How things are sold, so that the shopping list can say what the till will ask: whole packs, also when a recipe needs a spoon.
// The sizes are Claude's estimates of what South African supermarkets usually have, by the names of prices.js. In front of the first |:
//   sizes, "each" for what is sold one by one, or "loose" for what comes in any weight. The names after it are separated by commas.
// A size corrected on the site is in the note "Grocery Prices" and goes first, then the pack of a price that was typed. No page in here.
import { eolOf, lines, norm } from './vault.js';
import { packOf } from './pricenote.js';
import { keeps } from './useby.js';

export const PACKS = `
500 g, 1 kg | beef mince, lamb mince, pork mince, soya mince
loose | beef brisket, stewing beef, ribeye steak, sirloin steak, rump steak, beef fillet, lamb, pork, chicken breast fillets, chicken thigh fillet, chicken thigh, chicken drumstick, chicken wing, chicken, salmon, fish, hake fillet
each | whole chicken
400 g | pork sausage, sausage, chorizo, smoked sausage
200 g | bacon, bacon lardon, diced bacon, ham
2 kg | frozen chicken portion
800 g | frozen hake fillet, frozen seafood mix, mussel
400 g, 800 g | prawn, calamari
170 g | tuna
50 g | anchovy fillet

500 g | butter, margarine
1 l, 2 l | milk
250 ml, 500 ml, 1 l | fresh cream
250 ml, 500 ml | sour cream
250 g | creme fraiche, ricotta, mascarpone, cottage cheese, cream cheese, mozzarella
500 ml, 1 l | buttermilk
500 g, 1 kg | plain yogurt, greek yogurt
380 g | evaporated milk
385 g | sweetened condensed milk
6 each, 12 each, 18 each | eggs
250 g, 400 g, 900 g | cheddar, gouda, cheese
100 g, 200 g | parmesan
200 g | gruyere, fontina, provolone, feta, halloumi

700 g | bread
6 each | bun, sub roll, pita bread
8 each | flour tortillas
2 each | naan

each | onion, red onion, sweet potato, carrot, cucumber, iceberg lettuce, cos lettuce, lettuce, cabbage, red cabbage, broccoli, cauliflower, green pepper, red pepper, yellow pepper, peppers, butternut, avocado, mealy, brinjal, celery, garlic, tomatoes, baby marrow
loose | potatoes
100 g | spring onions, rocket, bean sprout, lettuce leaf
200 g | shallots, spinach, mangetout, sugar snap peas, baby carrot
50 g | ginger, chillies
1 kg | baby potato, frozen peas
250 g | cherry tomatoes, mushroom, green bean, peas, tofu
410 g | corn
400 g | rosti

each | lemon, limes, lime, orange, apple, banana
250 ml | lemon juice, lime juice
250 g | strawberry, pitted date
500 g | frozen strawberry

20 g | fresh basil, fresh coriander, fresh parsley, fresh dill, fresh mint, fresh oregano, fresh rosemary, fresh thyme, fresh sage, chive
10 g | makrut lime leaf, bay leaves

1 kg, 2 kg | rice, white rice, brown rice
500 g | arborio rice, couscous, quinoa, pasta, spaghetti, macaroni, penne, fettuccine, tagliatelle, orzo, gnocchi, lasagna sheet, cornflour, icing sugar, oats, dried bean, dried brown lentil
250 g | noodle, egg noodle, panko breadcrumb, breadcrumb, corn chip, desiccated coconut, sunflower seed
200 g | udon noodle, baking powder, bicarbonate of soda, chocolate, marie biscuit
1 kg, 2.5 kg | flour, sugar
500 g, 1 kg | brown sugar, caster sugar
10 g | yeast
125 g | cocoa powder
100 g | walnut, almond, cashew, pine nut, sesame seed
450 g | peanut

400 g | tinned crushed tomatoes, tinned chickpeas, tinned black bean, bean, cannellini bean, kidney bean, butter bean, lentil
410 g | baked bean
440 g | tinned crushed pineapple
400 ml | coconut milk, coconut cream
500 g | tomato passata
50 g, 100 g | tomato paste
240 g | sun-dried tomato
190 g | sun-dried tomato paste, sundried tomato pesto, basil pesto
300 g | tomato salsa, tahini, pickled red onion
200 g | hummus, olive
400 g | peanut butter, gherkin, dill pickle, honey, apricot jam
100 g | caper
375 g | hot honey
500 ml | sugar syrup

500 ml, 1 l | olive oil
250 ml | avocado oil, sesame oil, mirin, sake, balsamic vinegar, worcestershire sauce, yellow mustard, soy sauce, dark soy sauce, coconut amino, dashi
750 ml, 2 l | sunflower oil
400 ml | coconut oil
200 ml | chilli oil, dijon mustard, fish sauce, oyster sauce, hoisin sauce, sriracha
300 ml | cooking spray
375 g, 750 g | mayonnaise
500 ml | ketchup, sweet chilli sauce, red wine vinegar, apple cider vinegar, rice vinegar
300 g | gochujang, miso
100 g | thai green curry paste, thai red curry paste, lemongrass paste
750 ml | white vinegar, red wine, white wine, white rum
330 ml | beer
6 l | chicken stock, beef stock, vegetable stock
120 g | chicken stock cubes, beef stock cubes, vegetable stock cubes

500 g | salt
100 ml | black pepper, spice, spice mix, fajita spice, italian seasoning, seasoning, masala, garam masala, curry powder, paprika, smoked paprika, cayenne pepper, chilli powder, chilli flakes, garlic powder, onion powder, ground cumin, ground coriander, ground cinnamon, ground turmeric, ground allspice, dried oregano, dried thyme, dried basil, dried parsley, dried rosemary, dried sage, dried mixed herb
50 ml | ground nutmeg
40 ml | vanilla extract, almond extract
each | vanilla pod
`;

const LOOSE = 'loose', SOME = 1.05; // nobody buys a second pack for the last spoon
export function readSizes(text) { // "250 ml, 1 l" -> [{ grams or count, text }], [] for loose, null for what cannot be read
  if (norm(text) === LOOSE) return [];
  const all = String(text ?? '').split(/,(?!\d)|;/).map((s) => s.trim()).filter(Boolean).map((s) => { const p = packOf(s); return p && { ...p, text: s }; });
  return all.length && all.every(Boolean) ? all : null;
}
const USUAL = new Map(PACKS.split('\n').filter((l) => l.includes('|')).flatMap((l) => { const [sizes, names] = l.split('|'); return names.split(',').map((n) => [n.trim(), sizes.trim()]); }));

// ---------- corrected sizes, in the note "Grocery Prices" ----------
//   ## Pack sizes
//   - fresh cream: 250 ml, 1 l

export const LINE = /^\s*[-*+]\s+([^:]+):\s*(.*\S)\s*$/;
const HEAD = 'Pack sizes';
export function section(all, head = HEAD) { // [first, end) of the lines under the heading, or null
  const at = all.findIndex((l) => /^#{1,6}\s/.test(l) && norm(l.replace(/^#+\s*/, '')) === norm(head));
  if (at < 0) return null;
  const end = all.findIndex((l, i) => i > at && (/^#{1,6}\s/.test(l) || l.trim().startsWith('|')));
  return [at + 1, end < 0 ? all.length : end];
}
export function readPacks(text) { // Map(item -> sizes as text), without what cannot be read
  const all = lines(text), at = section(all);
  return new Map((at ? all.slice(...at) : []).map((l) => l.match(LINE)).filter((m) => m && readSizes(m[2])).map((m) => [norm(m[1]), m[2]]));
}
export function setPack(text, { item, sizes = '' }) { // without sizes the estimate counts again
  const name = norm(String(item).replace(/[:\r\n|]/g, ' ')).replace(/\s+/g, ' '), put = norm(sizes) === LOOSE ? LOOSE : String(sizes).replace(/[|\r\n]/g, ' ').replace(/\s+/g, ' ').trim(), all = lines(text);
  if (put && !readSizes(put)) return text;
  if (!section(all)) { if (!put) return text; while (all.length && !all.at(-1).trim()) all.pop(); all.push('', '## ' + HEAD, '', ''); }
  const [from, end] = section(all), was = all.slice(from, end), is = (l) => norm(l.match(LINE)?.[1] ?? '') === name;
  const kept = was.filter((l) => !is(l));
  if (put) { const last = kept.findLastIndex((l) => LINE.test(l)); kept.splice(last < 0 ? Math.min(1, kept.length) : last + 1, 0, `- ${name}: ${put}`); }
  if (kept.join('\n') === was.join('\n')) return text;
  all.splice(from, end - from, ...kept);
  return all.join(eolOf(text));
}

// ---------- the sums ----------

// The sizes an item is sold in: [{ grams, text }], or [] for loose. `known`: its line in the price list, `own`: from the note,
// `typed`: the packs of the cheapest typed price
export function sizesOf(known, { own = new Map(), typed = [] } = {}) {
  const one = known.one?.[''] ?? 100, said = own.get(norm(known.name)), usual = USUAL.get(known.name);
  if (!said && typed.length) return typed.map((p) => ({ grams: p.grams ?? p.count * one, text: p.pack }));
  return (readSizes(said ?? usual ?? LOOSE) ?? []).map((p) => ({ grams: p.grams ?? p.count * one, text: p.count ? (p.count === 1 ? 'each' : `${p.count}`) : p.text, count: p.count })).sort((a, b) => a.grams - b.grams);
}
export const saysOf = (known, own = new Map()) => own.get(norm(known.name)) ?? USUAL.get(known.name) ?? LOOSE;

// The packs that cover `need` with the least left over, and of those the fewest: { grams, packs: [{ size, n }] }
export function fill(need, sizes) {
  if (!sizes.length || !(need > 0)) return { grams: need, packs: [] };
  const down = sizes.toSorted((a, b) => b.grams - a.grams);
  function best(left, i) {
    if (left <= 0) return { grams: 0, packs: [] };
    const size = down[i], full = Math.ceil(left / size.grams - 1e-9);
    if (i === down.length - 1) return { grams: full * size.grams, packs: [{ size, n: full }] };
    return [full, full - 1].map((n) => { const rest = best(left - n * size.grams, i + 1); return { grams: n * size.grams + rest.grams, packs: [...(n ? [{ size, n }] : []), ...rest.packs] }; }).reduce((a, b) => (b.grams < a.grams - 1e-6 ? b : a));
  }
  return best(need / SOME, 0);
}
export const packsText = (packs) => packs.map(({ size, n }) => (size.count ? `${size.count * n}` : n > 1 ? `${n} x ${size.text}` : size.text)).join(' + ');

// What a list costs. needs: [{ name, known, rate, grams: used in the meals, more: wanted besides, sizes }]
// Returns { pay, used, items: [{ ...need, buy, packs, pay, used }] }, the most expensive first
export function till(needs) {
  const items = needs.map((x) => { const { grams, packs } = fill(x.grams + (x.more ?? 0), x.sizes), buy = Math.max(grams, 0); return { ...x, buy, packs, pay: (buy * x.rate) / 1000, used: (x.grams * x.rate) / 1000 }; }).sort((a, b) => b.pay - a.pay);
  return { items, pay: items.reduce((n, x) => n + x.pay, 0), used: items.reduce((n, x) => n + Math.min(x.used, x.pay), 0) };
}
// What fresh food costs on top of what the dinners of one week use, as the rest of an open pack does not last. What keeps longer, such as butter, is not in it
const SHORT = 10; // days
export const freshRest = (needs) => { const t = till(needs.filter((x) => (keeps(x.name) ?? Infinity) <= SHORT)); return t.pay - t.used; };
