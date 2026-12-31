// Cheaper, in "Make it..." on a recipe: what to buy in place of the dear ingredients, what each saves, and what a serving costs then.
// What is switched on is kept as a swap, as Swap and the other versions in makeit.js do, so the recipe stays as it is. better.js says where to buy for less.
//
// SWAPS: from | to | how much of it for 1 | '' when it is on from the start, 'off' when it changes the dish | what to know.
// Names are as in prices.js. A swap shows only when it saves money at today's prices, and never when someone who eats it cannot have it.
// "tsp" makes teaspoons, "each" whole ones. "savoury" keeps a swap out of desserts, where it would not work.
import { norm } from './vault.js';
import { lib } from './vault-scripts.js';
import { linesOf, swapped } from './diet.js';
import { sameLine } from './people.js';
import { people, priceOf } from './costs.js';
import { svg } from './lean.js';

const SWAPS = `
chicken breast fillets | frozen chicken portions | 1.5 | off | On the bone, so half as much again. It needs about 15 minutes more.
chicken thigh fillet | frozen chicken portions | 1.4 | off | On the bone, so more of it. It needs about 15 minutes more.
chicken thigh | frozen chicken portions | 1 | | Mixed pieces from a bag. Thaw them first.
chicken drumstick | frozen chicken portions | 1 | | Mixed pieces from a bag. Thaw them first.
beef mince | soya mince | 0.35 | off | Dry weight. Soak it in stock for 10 minutes before it goes in.
lamb mince | beef mince | 1 | |
beef brisket | stewing beef | 1 | | Cubes are done sooner than a whole piece.
ribeye steak | rump steak | 1 | | Leaner, so rest it well and slice across the grain.
sirloin steak | rump steak | 1 | | Slice across the grain.
beef fillet | rump steak | 1 | | Slice across the grain.
lamb | stewing beef | 1 | off | Another taste, the same way of cooking.
chorizo | smoked sausage | 1 | | Add half a teaspoon of paprika.
bacon | diced bacon | 1 | |
bacon lardon | diced bacon | 1 | |
hake fillet | frozen hake fillets | 1 | | Thaw and pat dry first.
salmon | frozen hake fillets | 1 | off | Milder, and done sooner.
prawn | frozen seafood mix | 1 | off | Drain it well, as it lets go of water.
fresh cream | evaporated milk | 1 | savoury | Add it at the end and do not let it boil.
creme fraiche | sour cream | 1 | |
sour cream | plain yogurt | 1 | savoury | Stir it in off the heat.
mascarpone | cream cheese | 1 | |
greek yogurt | plain yogurt | 1 | |
butter | margarine | 1 | savoury | Use a brick, not a light spread.
parmesan | cheddar | 1 | savoury | A mature one comes closest.
gruyere | gouda | 1 | |
fontina | gouda | 1 | |
provolone | mozzarella | 1 | |
halloumi | feta | 1 | off | Crumble it over. It does not fry.
cherry tomatoes | tomatoes | 1 | | Cut into wedges.
baby potato | potatoes | 1 | | Cut into pieces.
red pepper | green pepper | each | | Less sweet.
yellow pepper | green pepper | each | | Less sweet.
shallots | onion | 1 | |
mangetout | green beans | 1 | | Cook them 2 minutes longer.
sugar snap peas | green beans | 1 | | Cook them 2 minutes longer.
limes | lemon | each | |
lime juice | lemon juice | 1 | |
arborio rice | white rice | 1 | off | Less creamy. Stir it often.
quinoa | white rice | 1 | |
orzo | macaroni | 1 | | Or any other small pasta.
fettuccine | spaghetti | 1 | |
tagliatelle | spaghetti | 1 | |
udon noodle | spaghetti | 0.5 | off | Dry weight.
panko breadcrumb | breadcrumbs | 1 | |
coconut cream | coconut milk | 1 | | Let it simmer a little longer.
olive oil | sunflower oil | 1 | |
avocado oil | sunflower oil | 1 | |
coconut oil | sunflower oil | 1 | savoury |
pine nut | sunflower seeds | 1 | | Toast them first.
walnut | sunflower seeds | 1 | off |
cashew | peanuts | 1 | off |
dijon mustard | yellow mustard | 1 | |
cannellini bean | dried beans | 0.25 | off | Soak them overnight and boil until soft.
tinned chickpeas | dried beans | 0.25 | off | Soak them overnight and boil until soft.
fresh basil | dried basil | tsp 1.2 | | Add it early, not at the end.
fresh parsley | dried parsley | tsp 1.2 | | Add it early, not at the end.
fresh oregano | dried oregano | tsp 1.2 | | Add it early, not at the end.
fresh rosemary | dried rosemary | tsp 1.2 | |
fresh thyme | dried thyme | tsp 1.2 | |
red wine | beef stock | 1 | | Add a teaspoon of vinegar.
white wine | chicken stock | 1 | | Add a teaspoon of vinegar.
vanilla pod | vanilla extract | tsp 1.7 | |
`.trim().split('\n').map((l) => { const [from, to, size, when, why] = l.split('|').map((s) => s.trim()); return { from, to, size, off: when === 'off', savoury: when === 'savoury', why }; });
const RULE = new Map(SWAPS.map((s) => [s.from, s])), LEAST = 2; // rand. Less than this is not worth another ingredient

// Where a swap that is fine elsewhere would spoil the dish: [to, what is in the line, or in the name of the recipe]
const NOT = [['frozen chicken portions', /dice|slice|cube|strip|bite|minced|shred/i, /schnitzel|crumbed|nacho|salad|wrap|burger|stir.?fry/i], ['soya mince', /patt/i, /burger|meatball|arayes|kofta/i]];
const spoils = (to, line, name) => NOT.some(([t, a, b]) => t === to && (a.test(line) || b.test(name)));

const GRAMS = { g: 1, kg: 1000, ml: 1, l: 1000, tsp: 5, tbsp: 15, cup: 250 }, HALVES = { .25: '¼', .5: '½', .75: '¾' };
const amount = (n) => { const whole = Math.floor(n), rest = HALVES[n - whole] ?? ''; return `${whole || !rest ? whole : ''}${rest}`; };
const PIECE = { clove: 5, slice: 25, sprig: 1, stick: 40, bunch: 40, handful: 30, can: 400, pinch: .5 };
const weigh = (it, p) => (it.qty === null ? p.one.some ?? 10 : it.qty * (GRAMS[it.unit] ?? p.one[it.unit] ?? PIECE[it.unit] ?? 100));

export function lineFor(line, it, rule) { // the whole new line, with its amount: "250 g rump steak"
  const p = priceOf(it.name), grams = weigh(it, p), [how, by] = rule.size.split(' ');
  if (how === 'tsp') { const n = Math.max(.25, Math.round((grams * Number(by)) / 5 * 4) / 4); return `${amount(n)} tsp ${rule.to}`; }
  if (how === 'each') { if (it.unit || it.qty === null) return swapped(line, rule.to); const one = priceOf(rule.to).one[''], n = Math.max(.5, Math.ceil((grams / one) * 2 - .2) / 2); return `${amount(n)} ${rule.to}`; }
  const put = Number(how) === 1 && it.unit in GRAMS ? swapped(line, rule.to) : '';
  if (/\d|[¼½¾⅓⅔⅛]/.test(put)) return put;
  const g = grams * Number(how), step = g >= 100 ? 10 : g >= 20 ? 5 : 1;
  return `${Math.max(1, Math.round(g / step) * step)} g ${rule.to}`;
}

// For a recipe as written: [{ i, line, to, off, why, was, now }] with the biggest saving first, in rand for the recipe as written.
// cost(text): the estimate of costs.js. suits(line): whether everyone who eats it can have it
export function savings(lines, { cost, suits = () => true, dessert = false, name = '' }) {
  return lines.flatMap((line, i) => {
    if (!line.trim() || /^#/.test(line)) return [];
    const items = lib.parseItems(line, {});
    if (items.length !== 1) return [];
    const p = priceOf(items[0].name), rule = p && RULE.get(p.name);
    if (!rule || (dessert && rule.savoury) || spoils(rule.to, line, name) || (rule.from.startsWith('fresh ') && rule.size.startsWith('tsp') && items[0].qty === null) || !priceOf(rule.to)) return [];
    const to = lineFor(line, items[0], rule), was = cost(line).total, now = cost(to).total;
    return was - now >= LEAST && suits(to) ? [{ i, line, to, off: rule.off, why: rule.why, was, now }] : [];
  }).sort((a, b) => (b.was - b.now) - (a.was - a.now));
}

const TURN = svg('<path d="M5 4.500v6a3.500 3.500 0 0 0 3.500 3.500H19M15 10l4 4-4 4"/>');

export function cheaper({ $, esc, store, person, prefs, recipe, price, show, size, acts, sheet, refresh, redraw, tips }) {
  let draft = null; // { r, list: savings with `on` and `saved`: whether it is a swap of theirs already, base: rand before these, rest, others, along }
  const ownOf = (who, r) => { const all = prefs.swapsBy(who).filter((s) => norm(s.name) === norm(r.name)); return (l) => (l.trim() ? all.find((s) => sameLine(s.line, l))?.to ?? '' : ''); };

  function start(r) {
    const me = person.me(), own = me ? ownOf(me, r) : () => '', lines = linesOf(r), others = me ? prefs.table().filter((p) => p !== me) : [];
    const list = savings(lines, { cost: price.work, name: r.name, dessert: r.tags.some((t) => norm(t) === 'dessert'), suits: prefs.suits }).filter((s) => !own(s.line) || norm(own(s.line)) === norm(s.to)); // something chosen for another reason stays
    for (const s of list) s.saved = !!own(s.line);
    const any = list.some((s) => s.saved), is = (l) => list.some((s) => s.line === l);
    for (const s of list) s.on = any ? s.saved : !s.off;
    const now = lines.map((l) => (own(l) && !is(l) ? swapped(l, own(l)) : l));
    draft = { r, list, base: price.work(now.join('\n')).total, rest: now.filter((l) => l.trim() && !/^#/.test(l) && !is(l)), others, along: any && others.every((p) => list.every((s) => !s.saved || ownOf(p, r)(s.line))) };
  }

  const near = (n) => (n >= 10 || n === 0 ? price.rand(n) : 'R' + n.toFixed(2)); // cents only where they matter
  function sums() {
    const { r, list, base } = draft, saved = list.reduce((n, s) => n + (s.on ? s.was - s.now : 0), 0) * r.scale, was = base * r.scale, eat = people(r.servings);
    return { was, saved, now: was - saved, each: eat ? (was - saved) / (eat * r.scale) : null };
  }
  const dial = (cls, n, label) => `<div class="sum-of money ${cls}"><span class="round"><b>~${price.rand(n)}</b></span><small>${label}</small></div>`;
  const totals = (s) => `<div class="dials">${dial('old', s.was, 'Estimated cost')}${dial('new', s.now, 'Reduced cost')}</div><p class="muted small">The amount used ${esc(size(draft.r))}, not whole packs. Estimates.</p>`;
  const foot = (s) => `<div><b>~${price.rand(s.saved)}</b><small>Total saved</small></div>${s.each === null ? '' : `<div><b>~${price.rand(s.each)}</b><small>Per serving</small></div>`}`;
  const row = (s, i) => { const { r } = draft; return `<li class="${s.on ? 'on' : ''}"><div class="costs-now"><span class="old">${show(s.line, r)}</span><b class="was">${near(s.was * r.scale)}</b></div><div class="costs-now"><span class="new">${TURN}<b>${show(s.to, r)}</b></span><b>${near(s.now * r.scale)}</b></div>${s.why ? `<small class="muted">${esc(s.why)}</small>` : ''}<span class="gains"><span class="gain">Save ~${near((s.was - s.now) * r.scale)}</span></span>${person.me() ? `<button type="button" class="switch" role="switch" aria-checked="${s.on}" data-act="cheaper-turn" data-i="${i}" aria-label="Use ${esc(s.to)}"><i></i></button>` : ''}</li>`; };

  acts.cheaper = (b) => {
    const r = recipe(b.dataset.name); if (!r) return;
    start(r);
    const { list, rest, others, along } = draft, s = sums(), me = person.me(), less = tips.forLines(linesOf(r));
    sheet(`<div class="shut"><h2>Cheaper: ${esc(r.name)}</h2>${me ? `<button type="button" class="btn" data-act="makeit" data-name="${esc(r.name)}">Back</button>` : '<button class="btn" data-act="close">Close</button>'}</div><div class="in stack version">
      <section data-make-sum role="status">${totals(s)}</section>
      <section><h3>Savings breakdown</h3>${list.length ? `<ul class="changes">${list.map(row).join('')}</ul>` : '<p>No cheaper ingredient is known that keeps this the same dish.</p>'}</section>
      <section><h3>Same ingredient, better price</h3>${less}</section>
      ${rest.length ? `<section><h3>${list.length ? 'Already budget-friendly' : 'Ingredients'}</h3><ul class="plain-list">${rest.map((l) => `<li>${show(l, r)}</li>`).join('')}</ul></section>` : ''}
      ${list.length && others.length ? `<button type="button" class="switch along" role="switch" aria-checked="${along}" data-act="cheaper-along"><span>Also for ${esc(others.join(' and '))}<small>The shopping list then has the new ingredients</small></span><i></i></button>` : ''}
      <p class="muted small">The recipe itself stays as it is. Read the label of a replacement.</p>
      ${me && list.length ? `<div class="foot saved">${foot(s)}<button type="button" class="btn make" data-act="cheaper-save">Save changes</button></div>` : ''}</div>`, '', () => { draft = null; });
  };
  acts['cheaper-turn'] = (b) => {
    const s = draft?.list[Number(b.dataset.i)]; if (!s) return;
    s.on = !s.on; b.setAttribute('aria-checked', s.on); b.closest('li').classList.toggle('on', s.on);
    const now = sums(); $('#sheet [data-make-sum]').innerHTML = totals(now);
    for (const x of document.querySelectorAll('#sheet .saved > div')) x.remove();
    $('#sheet .saved').insertAdjacentHTML('afterbegin', foot(now));
  };
  acts['cheaper-along'] = (b) => { if (!draft) return; draft.along = !draft.along; b.setAttribute('aria-checked', draft.along); };
  acts['cheaper-save'] = () => {
    if (!draft) return;
    const { r, list, others, along } = draft, me = person.me(), ops = [];
    const put = (who, s, to) => { if (norm(ownOf(who, r)(s.line)) !== norm(to)) ops.push({ doc: 'people', do: 'instead', who, name: r.name, line: s.line, to }); };
    for (const s of list) {
      if (s.on || s.saved) put(me, s, s.on ? s.to : '');
      for (const p of others) if (along && s.on) put(p, s, s.to); else if (s.saved && norm(ownOf(p, r)(s.line)) === norm(s.to)) put(p, s, ''); // taken back for who had it from here
    }
    $('#sheet').close();
    if (ops.length) { store.add(...ops); redraw(r); refresh(); }
  };
}
