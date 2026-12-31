// "In my fridge": every ingredient the recipes use, to tick what is at home, and the recipes ranked by how many of
// their main ingredients that covers ("What can I make").
// Names go through the shopping list's own reader, so "2 cloves garlic" and "garlic" are the same thing here too.
import { norm, readKitchen } from './vault.js';
import { lib } from './vault-scripts.js';
import { AISLES, aisle, byAisle } from './aisles.js';
import { atHome, readSections } from './shop.js';
import { iso } from './dates.js';
import { readDates } from './useby.js';
import { filtersButton, offChip, orderButton } from './lean.js';
import { seek } from './seek.js';

// Assumed to be in every kitchen, so they neither count nor show as missing
const STAPLE = /^(?:salt|(?:fine |coarse |sea |kosher )?salt|(?:ground |black |white )*pepper|water|ice|sugar|flour|cornflour|(?:olive|sunflower|vegetable|canola|avocado|cooking|coconut) oil|oil|(?:cooking )?spray|bay leaf|bay leaves|baking powder|bicarbonate of soda)$/;
const SEASONING = /^(?:dried|ground) |(?:powder|flakes|seasoning|spice|spice mix|masala)$|^(?:smoked )?paprika$|^cayenne pepper$/;
// A word that makes something else of the ingredient: having chicken is not having chicken stock
const OTHER = new Set('stock stocks cube cubes broth powder sauce paste seasoning spice flakes oil milk cream cheese sugar vinegar juice zest extract jam pesto ketchup soup noodle noodles peanut coconut sour sweet condensed evaporated wine mustard passata salsa'.split(' '));

const singular = (w) => w.replace(/ies$/, 'y').replace(/(?<=o|ch|sh|x)es$/, '').replace(/(?<![su])s$/, '');
const words = (s) => norm(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(singular);

export const itemsIn = (text) => lib.parseItems(text, {}).map((i) => i.name);
export const mainItems = (ingredients) => [...new Set(ingredients.split('\n').filter((l) => l.trim() && !/^#/.test(l)).flatMap(itemsIn))].filter((n) => !STAPLE.test(n) && !SEASONING.test(n));

const known = new WeakMap(); // recipe -> its main ingredients
export function mainOf(r) { if (!known.has(r)) known.set(r, mainItems(r.ingredients)); return known.get(r); }

// The few that say what a dinner is: without what goes in for taste, the meat or fish first, and in short names
const FLAVOUR = /(?:^|\b)(?:onions?|shallots?|chives|garlic|garlic cloves?|ginger|butter|ghee|milk|honey|syrup|stock|stock cubes?|broth|vinegar|sauce|mustard|ketchup|tomato (?:paste|pur[eé]e)|(?:lemon|lime|orange) (?:juice|zest)|lemons?|limes?|extract|sugar|chill?i(?:es)?|yeast|mirin|sake|sriracha|miso|seeds|herbs?|thyme|oregano|rosemary|parsley|basil|coriander|cilantro|dill|mint|sage|tarragon|marjoram|lemongrass|leaf|leaves)$/i;
const PLAINER = /^(?:fresh|tinned|canned|frozen|plain|crushed|chopped|cooked|boneless|skinless|ripe) (?=\S)/i;
export function keyItems(r, max = 5) {
  const all = mainOf(r).filter((n) => /^\p{L}/u.test(n)), told = all.filter((n) => !FLAVOUR.test(n));
  const short = (n) => { let s = n; while (PLAINER.test(s)) s = s.replace(PLAINER, ''); return s.replace(/ fillets?$/i, '').replace(/^mealy$/i, 'mealies'); }; // the list's reader makes "mealy" of mealies
  const meat = (n) => aisle(n) === 'Meat and fish';
  const list = told.length ? [...told.filter(meat), ...told.filter((n) => !meat(n))] : all;
  return [...new Set(list.map(short))].slice(0, max);
}

// What a recipe has in common with the dinners already planned, so that half a bunch of celery gets used
export function sharing(planned) {
  const items = new Map();
  for (const p of planned) for (const i of mainOf(p)) items.set(i, (items.get(i) ?? new Set()).add(p.name));
  return (r) => mainOf(r).filter((i) => [...items.get(i) ?? []].some((n) => n !== r.name));
}

export function covers(have, item) { // having "chicken" covers "chicken breast fillets", but not "chicken stock"
  const h = words(have), all = words(item), rest = all.filter((w) => !h.includes(w));
  return h.length > 0 && h.every((w) => all.includes(w)) && !rest.some((w) => OTHER.has(w));
}

export function rankByHave(list, have) { // list: [{ r, items }] -> [{ r, got, total, missing }], the best covered first
  return list.filter((x) => x.items.length).map(({ r, items }) => {
    const missing = items.filter((i) => !have.some((h) => covers(h, i)));
    return { r, total: items.length, got: items.length - missing.length, missing };
  }).filter((x) => x.got).sort((a, b) => b.got / b.total - a.got / a.total || b.got - a.got || a.r.name.localeCompare(b.r.name));
}

// Every ingredient of the recipes once, under its most used spelling: [{ key, name, uses }], from A to Z
export const itemKey = (name) => words(name).join(' ');
export function allItems(recipes) {
  const found = new Map();
  for (const r of recipes) {
    const seen = new Set();
    for (const name of r.ingredients.split('\n').filter((l) => l.trim() && !/^#/.test(l)).flatMap(itemsIn)) {
      const key = itemKey(name);
      if (!key) continue;
      const x = found.get(key) ?? { key, uses: 0, names: new Map() };
      found.set(key, x);
      x.names.set(name, (x.names.get(name) ?? 0) + 1);
      if (!seen.has(key)) { seen.add(key); x.uses++; }
    }
  }
  return [...found.values()].map(({ key, uses, names }) => ({ key, uses, name: [...names].sort((a, b) => b[1] - a[1])[0][0] })).sort((a, b) => a.name.localeCompare(b.name));
}

// The list to tick: those ingredients plus what is at home without being in any recipe. `stored` is how the note spells it,
// and `by` the plainer item at home that already covers one that is not ticked: "chicken" for chicken thigh
export function fridgeItems(items, mine, also = []) { // also: what was just unticked and should stay in view
  const at = new Map(mine.map((m) => [itemKey(m), m])), own = new Map([...also, ...mine].map((m) => [itemKey(m), { key: itemKey(m), name: m, uses: 0 }]));
  for (const i of items) own.delete(i.key);
  return [...items, ...own.values()].map((i) => ({ ...i, stored: at.get(i.key), by: at.has(i.key) ? undefined : mine.find((m) => atHome([m], i.name)) })).sort((a, b) => a.name.localeCompare(b.name));
}

// By the start of any word, so "oni" finds red onion and not seasoning
export const matching = (items, typed) => { const parts = norm(typed).split(/\s+/).filter(Boolean); return items.filter((i) => parts.every((w) => norm(i.name).split(/[\s-]+/).some((x) => x.startsWith(w)))); };

// The filters beside the text box, which add up: a shop section, needed by a planned dinner, in many recipes, not at home yet
export const OFTEN = 3;
export const sift = (items, { section, planned, often, lacking }, { needed, kept = new Map() }) => items.filter((i) => (!section || i.aisle === section)
  && (!planned || needed.has(i.key)) && (!often || i.uses >= OFTEN) && (!lacking || !(i.stored || i.by) || kept.has(i.key)));

// The other order of the list: what the most recipes use first, equal ones from A to Z
export const mostUsed = (items) => [...items].sort((a, b) => b.uses - a.uses || a.name.localeCompare(b.name));

// What has to go first, then what is at home without a date, then the rest. dates: Map(as stored -> { date })
export const useFirst = (items, dates) => { const at = (i) => (i.stored ? dates.get(i.stored)?.date ?? '8' : '9'); return [...items].sort((a, b) => at(a).localeCompare(at(b)) || a.name.localeCompare(b.name)); };

// The same count for any recipe: { got, total }, the main ingredients at home and all of them
export function counter(mine) {
  const known = new WeakMap();
  return (r) => { if (!known.has(r)) { const items = mainOf(r); known.set(r, { got: items.filter((i) => mine.some((h) => covers(h, i))).length, total: items.length }); } return known.get(r); };
}
export const byHome = (count) => (a, b) => { const x = count(a), y = count(b); return y.got - x.got || (x.got && x.total - y.total); }; // without any at home the order stays as it was

// The other order of those recipes: the most ingredients at home first, however long the recipe is
export const mostHad = (ranked) => [...ranked].sort((a, b) => b.got - a.got || a.total - b.total || a.r.name.localeCompare(b.r.name));

export function have({ $, esc, cap, keep, store, recipes, recipe, plan, node, time, link, acts, forms, pages, refresh, wide, PARTS, tool, fresh }) {
  let was = null, mine = [], from = null, list = [], items = [], view = 'all', sure = false, only = {};
  const by = { items: 'section', makes: 'best' }; // the order of the ingredients (`most`: by how many recipes use it, in one list without shop sections) and of the recipes
  const dated = new Map(); // the date of what was just unticked, for when that was a slip
  const kept = new Map(); // ticked or unticked in a list that then leaves them out: these stay until the view or a filter changes, so a slip is easy to undo
  const load = () => { const t = store.view().kitchen; if (t !== was) { was = t; mine = readKitchen(t); } };
  const put = (names, on, more) => { if (names.length) store.add(...names.map((item) => ({ doc: 'kitchen', do: 'kitchen', item, on, ...(on ? { at: iso(new Date()), ...more } : {}) }))); };
  const before = keep.get('have', []); // this list was kept in each browser until 26 December 2026
  if (before.length) { put(before, true, { at: '' }); keep.set('have', []); }

  function read() { // once for each version of the recipes
    if (from === recipes()) return;
    from = recipes();
    list = from.filter((r) => !r.types.some((t) => PARTS.includes(t))).map((r) => ({ r, items: mainOf(r) }));
    items = allItems(from);
  }
  const all = () => {
    load(); read();
    const moved = readSections(store.view().shop);
    return fridgeItems(items, mine, [...kept.values()]).map((i) => ({ ...i, aisle: moved.get(norm(i.name)) ?? aisle(i.name) }));
  };
  const inView = () => all().filter((i) => shown() !== 'mine' || i.stored || kept.has(i.key));
  const needed = () => new Set(allItems(plan(0).map((d) => d.name && recipe(d.name)).filter(Boolean)).map((i) => i.key));
  const typed = () => $('[data-have]')?.value.trim() ?? '';
  const shown = () => (view === 'makes' && wide.matches ? 'all' : view); // a wide screen has the recipes beside the list

  const MORE = { planned: 'For planned dinners', often: `In ${OFTEN} or more recipes`, lacking: 'Not in my fridge' };
  const on = () => Object.entries(only).filter(([k, v]) => v && (k !== 'lacking' || shown() === 'all')); // the filters that are on
  const ORDERS = { items: { section: 'Shop section', most: 'Most recipes', soon: 'Use first' }, makes: { best: 'Best match', most: 'Most in my fridge' } };
  const order = (of) => orderButton(Object.entries(ORDERS[of]), by[of], !['section', 'best'].includes(by[of]), `data-have-order="${of}"`, `Order ${of === 'makes' ? 'recipes' : 'ingredients'} by`);
  const tools = () => order(shown() === 'makes' ? 'makes' : 'items') + filtersButton('fridge', tool.fridge === 'filters' && shown() !== 'makes', shown() === 'makes' ? 0 : on().length, shown() === 'makes' ? ' disabled' : '');

  function views() { // what to show, and the filters that are on, unless the text box is in use or the open filters show themselves
    load(); read();
    const seg = (v, label) => `<button type="button" data-act="have-view" data-v="${v}" aria-pressed="${shown() === v}">${label}</button>`;
    const chips = typed() || tool.fridge || shown() === 'makes' ? '' : on().map(([k, v]) => offChip(k === 'section' ? v : MORE[k], `data-act="have-only" data-k="${k}" data-v="${v}"`)).join('');
    return `<div class="seg" role="group" aria-label="Show">${seg('all', 'All')}${seg('mine', `In my fridge (${mine.length})`)}${wide.matches ? '' : seg('makes', `Recipes (${rankByHave(list, mine).length})`)}</div>${chips}`;
  }

  function filters() { // typing looks through everything, so no filter shows as on meanwhile
    if (!tool.fridge || shown() === 'makes') return '';
    const q = typed(), there = new Set(inView().map((i) => i.aisle));
    const chip = (k, v, label) => `<button type="button" class="chip" data-act="have-only" data-k="${k}" data-v="${v}" aria-pressed="${!q && only[k] === v}">${label}</button>`;
    return `<h3>Shop section</h3><div class="line" role="group" aria-label="Shop section">${AISLES.filter((a) => there.has(a) || only.section === a).map((a) => chip('section', a, a)).join('')}</div>
      <h3>Show only</h3><div class="line" role="group" aria-label="Show only">${Object.entries(MORE).filter(([k]) => k !== 'lacking' || shown() === 'all').map(([k, label]) => chip(k, 'yes', label)).join('')}</div>`;
  }

  function rows() {
    const at = shown(), q = typed();
    if (at === 'makes') return makes();
    const pool = inView(), out = q ? matching(pool, q) : sift(pool, at === 'mine' ? { ...only, lacking: '' } : only, { needed: needed(), kept });
    const row = (i) => `<li${i.stored ? ' class="dated"' : ''}><label${i.stored ? ' class="in"' : ''}><input type="checkbox" data-act="have" data-key="${esc(i.key)}"${i.stored ? ' checked' : ''}><b>${esc(cap(i.name))}</b><span class="amount">${i.uses ? i.uses + (i.uses === 1 ? ' recipe' : ' recipes') : 'Added by you'}</span>${i.by ? `<span class="sub">covered by ${esc(i.by)}</span>` : ''}</label>${i.stored ? fresh.button(i.stored) : ''}</li>`;
    const add = q && !out.some((i) => i.key === itemKey(q)) ? `<div class="row" style="margin-bottom:18px"><button type="button" class="btn" data-act="have-add">Add “${esc(q)}”</button></div>` : '';
    if (!out.length) return q ? `<p class="muted" style="margin-bottom:12px">${at === 'mine' ? 'Not in your fridge' : 'No recipe uses'}: “${esc(q)}”.</p>${add}` : pool.length ? '<p class="muted" style="margin-bottom:12px">Nothing fits these filters.</p><button type="button" class="btn" data-act="have-clear">Clear filters</button>' : '<p class="muted">Nothing is ticked yet. Choose All and tick what you have.</p>';
    const clear = at === 'mine' && !q && mine.length > 1 ? `<div class="row">${sure ? '<button type="button" class="btn main" data-act="have-none">Untick everything</button><button type="button" class="btn" data-act="have-keep">Keep them</button>' : '<button type="button" class="btn" data-act="have-ask">Empty the fridge</button>'}</div>` : '';
    return `<div class="buys${by.items === 'section' ? '' : ' one'}">${(by.items === 'most' ? [['Most recipes first', mostUsed(out)]] : by.items === 'soon' ? [['Use first', useFirst(out, fresh.dates())]] : byAisle(out)).map(([title, part]) => `<section class="aisle"><h2>${title}</h2><ul class="buy">${part.map(row).join('')}</ul></section>`).join('')}</div>${add}${clear}`;
  }

  function makes() {
    load(); read();
    if (!mine.length) return '<p class="muted">Tick what is in the fridge and the recipes that use it show up here.</p>';
    const ranked = rankByHave(list, mine), out = by.makes === 'most' ? mostHad(ranked) : ranked;
    if (!out.length) return '<p class="muted">No dinner uses what is ticked so far.</p>';
    return `<p class="count">${out.length === 1 ? '1 recipe uses' : out.length + ' recipes use'} what you have. Salt, pepper, oil, flour, sugar and dried spices are taken as given.</p><ul class="list">${out.slice(0, 40).map((x) => `<li><a class="pick" href="${esc(link(x.r.name))}">${node(x.r)}<b>${esc(x.r.name)}</b><span class="end">${x.got} of ${x.total}</span><span class="sub">${esc([time(x.r), x.missing.length ? 'missing ' + x.missing.join(', ') : 'you have everything'].filter(Boolean).join(', '))}</span></a></li>`).join('')}</ul>`;
  }

  const add = (text) => {
    load();
    const has = new Set(mine.map(itemKey)), found = new Map(text.split(/[,\n]/).flatMap(itemsIn).map((n) => [itemKey(n), n]));
    put([...found].filter(([k]) => k && !has.has(k)).map(([, n]) => n), true);
  };
  const show = (v) => { view = v; sure = false; kept.clear(); dated.clear(); };

  pages.have = {
    title: 'In my fridge',
    html: () => `<div class="fridge"><section class="stock"><div data-part="finished">${fresh.card()}</div><div class="top"><h1>In my fridge</h1><p class="muted hint">What you tick also comes off the shopping list.</p></div>
      <form data-form="have" class="find">${seek(`<input type="search" data-have aria-label="Search ingredients" placeholder="Search ingredients" autocomplete="off" autocapitalize="none" enterkeyhint="done">`)}<div class="row" data-part="have-tools">${tools()}</div></form>
      <div class="drawer" data-part="have-filters">${filters()}</div><div class="tally" data-part="have-views">${views()}</div><div class="shelves"><div data-part="have-rows">${rows()}</div>
      <section class="panel" aria-label="What can I make"><div class="inner"><div class="makes-top"><h2>What can I make</h2><div data-part="makes-order">${order('makes')}</div></div><div data-part="makes">${makes()}</div></div></section></div></section></div>`,
    after: () => { show(view); refresh(); },
    parts: { finished: fresh.card, 'have-tools': tools, 'have-views': views, 'have-filters': filters, 'have-rows': rows, 'makes-order': () => order('makes'), makes },
  };

  // Enter ticks the ingredient that was typed, or the only one left; with several left it just keeps the filter
  forms.have = () => {
    const q = typed(), out = q ? matching(all(), q) : [], hit = out.find((i) => i.key === itemKey(q)) ?? (out.length === 1 ? out[0] : null);
    if (!q || (out.length && !hit)) return;
    if (!hit) add(q); else if (!hit.stored) put([hit.name], true);
    $('[data-have]').value = '';
    refresh();
  };
  acts.have = (b) => {
    const i = all().find((x) => x.key === b.dataset.key);
    if (!i) return;
    kept.set(i.key, i.name);
    if (i.stored) { dated.set(i.key, readDates(store.view().kitchen).items.get(norm(i.stored))); put(mine.filter((m) => itemKey(m) === i.key), false); return; }
    const x = dated.get(i.key); // ticked again right away, it keeps the date it had
    put([i.name], true, dated.has(i.key) ? { at: x?.in, by: x?.by } : {}); dated.delete(i.key);
  };
  acts['have-add'] = () => { const q = typed(); $('[data-have]').value = ''; add(q); refresh(); };
  acts['have-view'] = (b) => { show(b.dataset.v); if (view === 'makes') $('[data-have]').value = ''; refresh(); };
  acts['have-only'] = (b) => {
    const { k, v } = b.dataset;
    only = { ...only, [k]: !typed() && only[k] === v ? '' : v };
    $('[data-have]').value = '';
    show(view); refresh();
  };
  acts['have-clear'] = () => { only = {}; show(view); refresh(); };
  acts['have-ask'] = () => { sure = true; refresh(); };
  acts['have-keep'] = () => { sure = false; refresh(); };
  acts['have-none'] = () => { show('all'); put(mine, false); refresh(); };
  document.addEventListener('change', (e) => { if (e.target.dataset.haveOrder === undefined) return; by[e.target.dataset.haveOrder] = e.target.value; e.target.blur(); refresh(); }); // what is typed stays
  document.addEventListener('input', (e) => { if (e.target.dataset.have === undefined) return; if (shown() === 'makes') show('all'); refresh(); });
}
