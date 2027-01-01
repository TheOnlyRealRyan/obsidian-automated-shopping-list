// The Shopping list page. The list is empty until planned meals are put on it, a week or a recipe at a time, or items are typed in.
// What is ticked goes grey and moves to a section of its own at the bottom. docs/shop.js reads and writes the note.
import { norm, readKitchen } from './vault.js';
import { lib } from './vault-scripts.js';
import { byAisle, listText } from './aisles.js';
import { ANY, cleanExtra, mealLine, matchMeals, readExtra, readMeals, shopItems } from './shop.js';
import { BIN, PENCIL, svg, offChip, filtersButton } from './lean.js';
import { priceOf } from './costs.js';
import { iso, spoken } from './dates.js';
import { GIFT } from './surprise.js';
import { itemKey } from './have.js';
import { readDates } from './useby.js';
import { packsText, readSizes } from './packs.js';
import { seek } from './seek.js';
import { swipeOff } from './swipeoff.js';
import { SHOPS, packOf, randOf } from './pricenote.js';

const LEAVE = 750; // how long a ticked item takes to go, as in style.css
const ORDERS = [['aisle', 'By section'], ['recipe', 'By recipe'], ['name', 'A to Z']];
const PLUS = '<path d="M12 5v14M5 12h14"/>', FRIDGE = '<path d="M6.500 3h11A1.500 1.500 0 0 1 19 4.500v15a1.500 1.500 0 0 1-1.500 1.500h-11A1.500 1.500 0 0 1 5 19.500v-15A1.500 1.500 0 0 1 6.500 3zM5 10h14M8.500 6v1.500M8.500 13v3"/>';
const SHARE = '<circle cx="6" cy="12" r="2.500"/><circle cx="17.500" cy="5.500" r="2.500"/><circle cx="17.500" cy="18.500" r="2.500"/><path d="M8.200 10.800l7.100-4M8.200 13.200l7.100 4"/>', DOWN = '<path d="M7 10l5 5 5-5"/>', CART = '<path d="M3 4h2.500l2.200 10.500h9.800L20 7.500H6.300"/><circle cx="9" cy="19" r="1.500"/><circle cx="16.500" cy="19" r="1.500"/>';
const TAG = '<path d="M4 4.500h7.500l8 8-7 7-8-8zM8.200 8.700v.01"/>';

// Nobody buys 1.2 carrots: what is counted is rounded up to whole ones, once all recipes are added up. Weights and volumes stay as they are
export function whole(entries) {
  const sums = new Map(), key = (e) => e.name + '|' + e.dim;
  for (const e of entries) if (e.qty !== null && e.dim?.startsWith('count:')) sums.set(key(e), (sums.get(key(e)) ?? 0) + e.qty);
  return entries.map((e) => {
    if (e.qty === null || !sums.has(key(e))) return e;
    const n = sums.get(key(e)); sums.delete(key(e)); // the first one takes what is missing
    return { ...e, qty: e.qty + Math.ceil(n - 1e-6) - n };
  });
}

export function shopping({ price, cap, veil, prefs, $, esc, keep, store, person, recipes, recipe, thumb, pages, acts, forms, sheet, toast, refresh, tool, plannedMeals, better }) {
  const change = (o) => store.add({ doc: 'shop', ...o });
  const order = () => keep.get('shop order', 'aisle');
  const leaving = new Map(); // ticked a moment ago: item -> when. They stay in place while they fade
  const shown = { ticked: true, home: false }; // the sections at the bottom that are open

  // ---------- what is on the list ----------

  const linesOf = (name) => (recipe(name) ? prefs.toBuy(recipe(name)) : []).filter((l) => l.trim() && !/^#/.test(l));
  const parts = (m) => linesOf(m.name).flatMap((l) => lib.parseItems(l, {})); // the same steps as Dev/Scripts/shopping-planner
  const needs = (m) => { const r = recipe(m.name); return parts(m).filter((i) => !m.got.has(norm(i.name))).map((i) => ({ ...i, qty: i.qty === null ? null : i.qty * r.scale, recipe: r.name, day: '' })); };
  let read = {};
  const notesOf = (meals) => { // item -> what one of the people who share the list has in its place
    const out = new Map();
    for (const name of new Set(meals.map((m) => recipe(m.name)?.name).filter(Boolean))) for (const s of prefs.partly(recipe(name))) for (const i of lib.parseItems(s.line, {})) out.set(norm(i.name), [...new Set([...out.get(norm(i.name)) ?? [], `${s.who} has ${/^\d/.test(s.to) ? lib.scaleLine(s.to, recipe(name).scale) : s.to}`])]);
    return out;
  };
  function all() { // { meals, items }, kept until something changes
    const v = store.view();
    const secret = veil.hidden().map((s) => s.date + s.name).join();
    if (read.v !== v || read.secret !== secret) { const meals = readMeals(v.shop).filter((m) => !veil.hides(m.name)); read = { v, secret, meals, notes: notesOf(meals), items: shopItems(lib.aggregate(whole(meals.flatMap(needs))), v.shop, v.kitchen) }; }
    return read;
  }
  const items = () => all().items, itemOf = (key) => items().find((i) => i.key === key);

  function byRecipe(list) { // an item that two recipes need is under both, each with its own amount
    const { meals } = all(), now = new Map(list.map((i) => [i.key, i])), names = [...new Map(meals.map((m) => [norm(m.name), recipe(m.name)?.name])).values()].filter(Boolean);
    const groups = names.map((name) => [name, lib.aggregate(whole(meals.filter((m) => norm(m.name) === norm(name)).flatMap(needs))).filter((i) => now.has(i.key)).map((i) => ({ ...now.get(i.key), amounts: i.amounts }))]);
    const own = list.filter((i) => i.extra).map((i) => ({ ...i, amounts: [readExtra(i.extra).amount].filter(Boolean) }));
    return [...groups, ['Added by hand', own]].filter(([, l]) => l.length);
  }
  const grouped = (list) => (order() === 'aisle' ? byAisle(list) : order() === 'recipe' ? byRecipe(list) : [['', list]]);

  // ---------- what the shop will ask: whole packs, and how much of that these meals use ----------

  function atTill(which) { // which(item): the items to count
    const list = items().filter(which), keys = new Set(list.map((i) => i.key)), extra = list.filter((i) => i.extra).map((i) => [i, readExtra(i.extra)]);
    const used = all().meals.flatMap(needs).filter((i) => keys.has(norm(i.name)));
    const own = extra.filter(([i, x]) => x.amount || !i.recipes.length).flatMap(([, x]) => lib.parseItems(x.text, {}).map((p) => ({ ...p, more: true })));
    return price.till([...used, ...own]);
  }
  let paid = {};
  const toPay = () => { const now = all().items, prices = store.view().prices; if (paid.of !== now || paid.prices !== prices) paid = { of: now, prices, sum: atTill((i) => !i.have) }; return paid.sum; };
  // What each item costs on that list: item -> { pay, known, packs, name }, or { name } without a price. Nothing for what is free, such as water
  let costed = {};
  function costOf(i) {
    const now = all().items, prices = store.view().prices;
    if (costed.of !== now || costed.prices !== prices) { const t = atTill(() => true); costed = { of: now, prices, by: new Map([...t.items.map((x) => [x.name, x]), ...t.unknown.map((name) => [name, { name }])]) }; }
    return costed.by.get(i.key) ?? (i.extra && lib.parseItems(readExtra(i.extra).text, {}).map((p) => costed.by.get(p.name)).find(Boolean)) ?? null;
  }
  const five = (n) => (n < 20 ? Math.round(n) : Math.round(n / 5) * 5), about = (n) => price.rand(five(n));
  const tillHtml = () => { const t = toPay(); return t.pay < 1 ? '' : `<button type="button" class="till" data-act="till"><b>About ${about(t.pay)} at the till</b>${t.used >= 1 ? `<small>${about(t.used)} of it used in these meals</small>` : ''}</button>`; };
  acts.till = () => {
    const t = toPay(), done = atTill((i) => i.have && !i.kitchen);
    const row = (x) => `<li><span>${esc(cap(x.name))}<small>${esc([x.packs.length ? packsText(x.packs).replace(/^(\d+)$/, '$1 to buy') : 'By weight', x.pay - x.used >= 1 && x.used >= .5 && `${price.rand(x.used)} of it used`].filter(Boolean).join(', '))}</small></span><b>${price.rand(x.pay)}</b><button type="button" class="icon" data-act="pack" data-item="${esc(x.name)}" title="Pack size" aria-label="Pack size of ${esc(x.name)}">${PENCIL}</button></li>`;
    sheet(`<div class="shut"><h2>At the till</h2><button class="btn" data-act="close">Close</button></div><div class="in stack version">
      <section><table class="costs"><tbody><tr><td>Used in these meals</td><td>${about(t.used)}</td></tr><tr><td>Left over, or added by hand</td><td>${price.rand(Math.max(0, five(t.pay) - five(t.used)))}</td></tr></tbody><tfoot><tr><th scope="row">Still to pay, estimated</th><td>${about(t.pay)}</td></tr></tfoot></table>
      ${done.pay >= 1 ? `<p class="muted small">Ticked items are not in it. They come to about ${about(done.pay)}.</p>` : ''}<p class="muted small">Tick what you still have at home, such as oil and spices, and it no longer counts.</p></section>
      ${t.items.length ? `<section><h3>In whole packs</h3><ul class="plain-list packs">${t.items.map(row).join('')}</ul></section>` : ''}
      ${t.unknown.length ? `<p class="muted small">No price for: ${esc(t.unknown.join(', '))}.</p>` : ''}</div>`, 'tall');
  };
  acts.pack = (b) => {
    const { item } = b.dataset, known = priceOf(item) ?? { name: norm(item) }, own = price.ownPack(known);
    sheet(`<div class="shut"><h2>Pack size</h2><button class="btn" data-act="close">Close</button></div><div class="in"><form data-form="pack" class="price-form" data-item="${esc(known.name)}">
      <label><span>${esc(cap(known.name))}, sold in</span><input class="field" name="sizes" maxlength="60" autocomplete="off" autocapitalize="none" value="${esc(price.packSays(known))}" placeholder="250 ml, 500 ml"></label>
      <p class="muted small">Type one size or several, such as 250 ml, 1 l. Type "each" for what is sold one by one, and "loose" for any weight.</p><p class="problem" role="alert"></p>
      <div class="row"><button class="btn main">Save</button>${own ? '<button type="button" class="btn" data-act="pack-usual">Use the estimate again</button>' : ''}</div></form></div>`);
  };
  const setSizes = (item, sizes) => { store.add({ doc: 'prices', do: 'pack', item, sizes }); refresh(); acts.till(); };
  acts['pack-usual'] = (b) => setSizes(b.closest('form').dataset.item, '');
  forms.pack = (f, d, wrong) => { const sizes = String(d.get('sizes')).trim(); if (!sizes || !readSizes(sizes)) return wrong('Type a size such as 250 ml, 1 kg or 6 each, or the word loose.'); setSizes(f.dataset.item, sizes); };

  const text = () => { const left = items().filter((i) => !i.have); return left.length ? listText(grouped(left).map(([title, l]) => [order() === 'recipe' && veil.mine(title) ? 'Surprise' : title, l])) : ''; };

  // ---------- the page ----------

  const icon = (act, label, path, more = '') => `<button type="button" class="icon" data-act="${act}" title="${label}" aria-label="${label}"${more}>${svg(path)}</button>`;
  const toolsHtml = () => `${icon('shop-own', 'Add your own item', PLUS)}<a class="icon" href="#/have" title="In my fridge" aria-label="In my fridge">${svg(FRIDGE)}</a>${icon('share-list', 'Share', SHARE)}`;
  const filterHtml = () => filtersButton('shop', !!tool.shop, order() === 'aisle' ? 0 : 1);
  const sought = () => norm($('[data-shop-search]')?.value ?? '').split(/\s+/).filter(Boolean); // what is typed in the search box of the page
  const barHtml = () => (tool.shop ? `<div class="seg" role="group" aria-label="Show the list">${ORDERS.map(([v, t]) => `<button type="button" data-act="shop-order" data-v="${v}" aria-pressed="${order() === v}">${t}</button>`).join('')}</div>` : '');

  function costHtml(i) {
    const c = costOf(i), text = c?.known ? price.rand(Math.max(1, c.pay)) : 'Add price';
    if (!c || (!c.known && person.guest())) return '<span></span>';
    return person.guest() ? `<span class="cost">${text}</span>` : `<button type="button" class="cost${c.known ? '' : ' no'}" data-act="shop-cost" data-item="${esc(i.key)}" aria-label="${c.known ? `${esc(i.name)}, ${text}. Change the price` : `Add a price for ${esc(i.name)}`}">${text}</button>`;
  }
  function row(i) {
    const since = leaving.has(i.key) ? performance.now() - leaving.get(i.key) : null; // drawn again halfway, it goes on where it was
    return `<li data-row="${esc(i.key)}"${since === null ? '' : ` class="going" style="--since:-${Math.round(since)}ms"`}><label class="${i.have ? 'have' : ''}"><input type="checkbox" data-act="tick" data-item="${esc(i.key)}"${i.have ? ' checked' : ''}><b>${esc(i.name)}${all().notes.get(i.key) ? `<small class="was">${esc(all().notes.get(i.key).join(', '))}</small>` : ''}</b><span class="amount">${esc(i.amounts.join(' + '))}</span></label>${costHtml(i)}<button type="button" class="cross" data-act="shop-off" data-item="${esc(i.key)}" title="Remove" aria-label="Remove ${esc(i.name)}">×</button><i class="bins" aria-hidden="true">${BIN}${BIN}</i></li>`;
  }
  const folded = (key, title, list, button = '', more = '') => (list.length ? `<section class="done"><div class="head"><button type="button" class="fold-up" data-act="shop-fold" data-v="${key}" aria-expanded="${shown[key]}">${svg(DOWN)}<h2>${title}</h2><span>${list.length}</span></button>${button}</div>${more}${shown[key] ? `<ul class="buy">${list.map(row).join('')}</ul>` : ''}</section>` : '');

  const food = (i) => i.aisle !== 'Household'; // soap is bought, but does not go in the fridge
  const upcoming = (k) => { const today = iso(new Date()); return plannedMeals(k).filter((m) => m.date >= today); };
  // Beside the title. A week goes once all of it is on the list, and is grey while it has no recipes. Add recipe always stays
  function addsHtml() {
    const { weeks, found } = coming();
    return weeks.filter((w) => w.k < 2 && !(w.usable.length && w.usable.every((m) => found.has(m)))).map(({ k, usable }) => `<button type="button" class="btn" data-act="shop-week-on" data-v="${k}"${usable.length ? '' : ` disabled title="No recipes planned"`}>Add ${k ? 'next' : 'this'} week</button>`).join('') + '<button type="button" class="btn" data-act="shop-add">Add recipe</button>';
  }
  const secretHtml = () => (store.own || person.guest() ? [] : veil.hidden()).map((s) => `<p class="muted secret">${GIFT}<span>${esc(s.who)} shops for the surprise on ${esc(spoken(s.date))}.</span></p>`).join('');
  function listHtml() {
    const list = items(), going = (i) => leaving.has(i.key), open = list.filter((i) => !i.have || going(i)), left = list.filter((i) => !i.have).length;
    const ticked = list.filter((i) => i.have && !i.kitchen && !going(i)), home = list.filter((i) => i.kitchen && !going(i));
    const now = ORDERS.find(([v]) => v === order()), words = sought();
    if (words.length && list.length) { // every item that matches, wherever it is on the page. A recipe's name finds what it needs
      const hits = list.filter((i) => { const t = norm([i.name, ...i.recipes].join(' ')); return words.every((w) => t.includes(w)); });
      const part = (title, l) => (l.length ? `<section class="aisle"><h2>${title}</h2><ul class="buy">${l.map(row).join('')}</ul></section>` : '');
      return `<div class="tally"><p class="count" role="status">${hits.length} of ${list.length} items</p></div>${hits.length ? `<div class="buys">${byAisle(hits.filter((i) => !i.have || going(i))).map(([title, l]) => part(esc(title), l)).join('')}${part('Ticked', hits.filter((i) => i.have && !i.kitchen && !going(i)))}${part('Already in my fridge', hits.filter((i) => i.kitchen && !going(i)))}</div>` : '<p class="muted none">Nothing on the list matches your search.</p>'}`;
    }
    return `${secretHtml()}${list.length ? `<div class="tally"><p class="count" role="status">${left ? left + ' to buy' : 'Nothing left to buy'}</p>${now[0] === 'aisle' || tool.shop ? '' : offChip(now[1], 'data-act="shop-order" data-v="aisle"')}<button type="button" class="empty-list" data-act="shop-empty">Clear list</button></div>${tillHtml()}` : '<p class="muted none">The list is empty.</p>'}
      ${open.length ? `<div class="buys">${grouped(open).map(([title, l]) => `<section class="${title ? 'aisle' : ''}">${title ? `<h2>${esc(title)}</h2>` : ''}<ul class="buy">${l.map(row).join('')}</ul></section>`).join('')}</div>` : ''}
      ${folded('ticked', 'Ticked', ticked, `<div class="row">${ticked.some(food) ? '<button type="button" class="btn main" data-act="shop-home">Move to fridge</button>' : ''}<button type="button" class="btn" data-act="shop-clear" aria-label="Remove ticked">Remove</button></div>`, better.scanButton('after'))}${folded('home', 'Already in my fridge', home)}
      ${list.length && better.saving() >= 1 ? `<button type="button" class="btn order better" data-act="better">${svg(TAG)}<span>Better prices<small>Save about ${esc(better.say())} on this list</small></span></button>` : `<button type="button" class="btn order better" data-act="better">${svg(TAG)}<span>Better prices<small>Compare shops and add prices</small></span></button>`}
      <button type="button" class="btn order" disabled>${svg(CART)}<span>Order groceries<small>Woolworths or Checkers Sixty60</small></span><em>In development</em></button>`;
  }

  pages.shopping = {
    title: 'Shopping list',
    html: () => `<div class="pad shopping"><div class="top"><h1>Shopping list</h1><div class="adds" data-part="shop-adds">${addsHtml()}</div><div class="tools" data-part="shop-tools">${toolsHtml()}</div><div class="find">${seek(`<input type="search" data-shop-search aria-label="Search the shopping list" placeholder="Search the shopping list" autocomplete="off" autocapitalize="none" enterkeyhint="search">`)}<div class="row" data-part="shop-filter">${filterHtml()}</div></div><div class="drawer" data-part="shop-bar">${barHtml()}</div></div><div data-part="shop">${listHtml()}</div></div>`,
    after: () => { leaving.clear(); refresh(); },
    parts: { shop: listHtml, 'shop-tools': toolsHtml, 'shop-filter': filterHtml, 'shop-bar': barHtml, 'shop-adds': addsHtml, 'shop-own': () => ownHtml(), 'shop-recipes': () => pickHtml() },
  };
  acts['shop-order'] = (b) => { keep.set('shop order', b.dataset.v); refresh(); };
  acts['shop-fold'] = (b) => { shown[b.dataset.v] = !shown[b.dataset.v]; refresh(); };

  // ---------- putting meals on the list ----------

  // An item that was ticked for one meal is wanted again for the next: the tick becomes "bought" for the first
  function put(meals, old = []) { // `old`: meals that make way
    if (!meals.length) return;
    const now = all(), wanted = new Set(meals.flatMap(parts).map((i) => norm(i.name)));
    const again = now.items.filter((i) => i.have && !i.kitchen && wanted.has(i.key) && i.recipes.length);
    const got = again.flatMap((i) => now.meals.filter((m) => !m.got.has(i.key) && parts(m).some((p) => norm(p.name) === i.key)).map((m) => [m.id, i.key]));
    change({ do: 'list', drop: old.map((m) => m.id), add: meals.map((m) => mealLine({ ...m, got: null })), got, untick: again.map((i) => i.key) });
  }
  function drop(meals) { // and the ticks of what no other meal needs
    const ids = new Set(meals.map((m) => m.id)), rest = new Set(all().meals.filter((m) => !ids.has(m.id)).flatMap(needs).map((i) => norm(i.name)));
    const untick = items().filter((i) => i.have && !i.kitchen && !i.extra && !rest.has(i.key)).map((i) => i.key);
    change({ do: 'list', drop: [...ids], untick });
    return () => change({ do: 'list', add: meals.map(mealLine), tick: untick });
  }

  function coming() { // the weeks ahead, and which of their meals are on the list. They are matched together, as one meal can be planned in two weeks
    const weeks = [0, 1, 2, 3, 4].map((k) => { const meals = upcoming(k); return { k, meals, usable: meals.filter((m) => linesOf(m.name).length) }; }).filter((w) => w.k < 2 || w.usable.length);
    return { weeks, ...matchMeals(weeks.flatMap((w) => w.usable), all().meals) };
  }
  // The window with every recipe. One that is planned goes on the list as that meal, so its week does not add it again
  const onList = (name) => all().meals.filter((m) => norm(m.name) === norm(name)), wantedFor = (name) => onList(name).some((m) => needs(m).length);
  let typed = '', first = new Set(); // the recipes on the list when the window opened are at the top. A tick moves nothing
  function pickHtml() {
    const words = norm(typed).split(/\s+/).filter(Boolean), has = (t) => words.every((w) => norm(t).includes(w));
    const found = recipes().filter((r) => has(r.name + ' ' + r.ingredients)), rank = (r) => (words.length ? !has(r.name) : !first.has(norm(r.name)));
    const row = (r) => { const none = !linesOf(r.name).length; return `<li><label${none ? ' class="off"' : ''}><input type="checkbox" data-act="shop-recipe" data-name="${esc(r.name)}"${wantedFor(r.name) ? ' checked' : ''}${none ? ' disabled' : ''}>${thumb.html(r)}<b>${esc(r.name)}</b>${none ? '<span class="amount">No ingredients</span>' : ''}</label></li>`; };
    return found.length ? `<ul class="buy">${found.sort((a, b) => rank(a) - rank(b)).map(row).join('')}</ul>` : '<p class="muted">No recipe matches your search.</p>';
  }
  acts['shop-add'] = () => {
    typed = ''; first = new Set(recipes().filter((r) => wantedFor(r.name)).map((r) => norm(r.name)));
    sheet(`<div class="shut"><h2>Add recipe</h2><button class="btn" data-act="close">Done</button></div><div class="in shop-add">${seek(`<input type="search" class="field" data-shop-find aria-label="Search recipes or ingredients" placeholder="Search recipes or ingredients" autocomplete="off" enterkeyhint="search">`)}<div data-part="shop-recipes">${pickHtml()}</div></div>`, 'tall');
    refresh();
  };
  document.addEventListener('input', (e) => { if (e.target.matches?.('[data-shop-search]')) refresh(); if (e.target.matches?.('[data-shop-find]')) { typed = e.target.value; refresh(); } });
  acts['shop-recipe'] = (b) => {
    const { name } = b.dataset, on = onList(name);
    if (wantedFor(name)) return drop(on);
    const { weeks, found } = coming(), planned = weeks.flatMap((w) => w.usable).find((m) => norm(m.name) === norm(name) && (!found.has(m) || on.includes(found.get(m))));
    put([planned ?? { date: iso(new Date()), meal: ANY, who: '', name }], on); // what is left of an earlier time has all been bought
  };
  const ownHtml = () => { const own = items().filter((i) => i.extra && !i.have); return own.length ? `<h3>Your own items</h3><ul class="buy">${own.map((i) => `<li><label><b>${esc(i.name)}</b><span class="amount">${esc(readExtra(i.extra).amount)}</span></label></li>`).join('')}</ul>` : ''; };
  acts['shop-own'] = () => { sheet(`<div class="shut"><h2>Add your own item</h2><button class="btn" data-act="close">Done</button></div><div class="in shop-add"><form data-form="extra" class="find"><input type="text" class="field" name="extra" aria-label="Item to buy" placeholder="Add milk, 2 sponges..." maxlength="300" autocomplete="off" enterkeyhint="done"><button class="btn">Add</button></form><section data-part="shop-own">${ownHtml()}</section></div>`); $('#sheet [name=extra]').focus(); };
  acts['shop-week-on'] = (b) => {
    const { weeks, found } = coming(), usable = weeks.find((w) => w.k === Number(b.dataset.v))?.usable ?? [], add = usable.filter((m) => !found.has(m));
    put(add);
  };

  // ---------- ticking and taking off ----------

  acts.tick = (b) => {
    const { item } = b.dataset, i = itemOf(item);
    if (!b.checked) { leaving.delete(item); change(i?.kitchen ? { do: 'need', item, on: true } : { do: 'tick', item, on: false }); return; }
    leaving.set(item, performance.now());
    change({ do: 'tick', item, on: true });
    setTimeout(() => { if (leaving.delete(item)) refresh(); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : LEAVE);
  };

  // Takes items off. Each meal remembers what was bought for it, so adding another meal later starts from nothing
  function takeOff(list) {
    const { meals } = all(), keys = new Set(list.map((i) => i.key)), today = iso(new Date());
    const got = meals.flatMap((m) => [...new Set(needs(m).map((i) => norm(i.name)))].filter((k) => keys.has(k)).map((k) => [m.id, k]));
    const extras = list.map((i) => i.extra).filter(Boolean), ticks = list.filter((i) => i.have && !i.kitchen).map((i) => i.key);
    const over = meals.filter((m) => (m.date < today || m.meal === ANY) && needs(m).every((i) => keys.has(norm(i.name)))); // eaten or not planned, and nothing left to buy for it
    change({ do: 'list', got, noextras: extras, untick: [...keys], drop: over.map((m) => m.id) });
    return () => change({ do: 'list', add: over.map(mealLine), notgot: got, extras, tick: ticks });
  }
  acts['shop-clear'] = () => {
    const list = items().filter((i) => i.have && !i.kitchen);
    if (!list.length) return;
    leaving.clear();
    const undo = takeOff(list);
    toast(`${list.length === 1 ? list[0].name : list.length + ' ticked items'} removed.`, ['Undo', undo], 10000);
  };
  // What was bought goes to In my fridge and off the list in one go. Household items only go off the list
  acts['shop-home'] = () => {
    const list = items().filter((i) => i.have && !i.kitchen), bought = list.filter(food), note = store.view().kitchen, { items: dates } = readDates(note);
    if (!bought.length) return;
    leaving.clear();
    const mine = new Map(readKitchen(note).map((n) => [itemKey(n), n])), at = iso(new Date()), put = (item, on, more) => ({ doc: 'kitchen', do: 'kitchen', item, on, ...more });
    const moved = [...new Map(bought.map((i) => [itemKey(i.name), { name: mine.get(itemKey(i.name)) ?? (i.extra ? i.name : i.name.toLowerCase()), was: mine.has(itemKey(i.name)) }])).values()]; // one that was there already starts again from today
    const undo = takeOff(list);
    store.add(...moved.map((m) => put(m.name, true, { at })));
    toast(`${bought.length === 1 ? bought[0].name : bought.length + ' items'} moved to your fridge.`, ['Undo', () => { undo(); store.add(...moved.map((m) => { const d = dates.get(norm(m.name)); return m.was ? { doc: 'kitchen', do: 'use-by', item: m.name, at: d?.in ?? '', by: d?.by ?? '' } : put(m.name, false); })); }], 10000);
  };
  acts['shop-empty'] = () => { // the whole list, also what was typed in
    const { meals } = all(), list = items(), extras = list.map((i) => i.extra).filter(Boolean), ticks = list.filter((i) => i.have && !i.kitchen).map((i) => i.key);
    leaving.clear();
    change({ do: 'list', drop: meals.map((m) => m.id), noextras: extras, untick: list.map((i) => i.key) });
    toast('Shopping list cleared.', ['Undo', () => change({ do: 'list', add: meals.map(mealLine), extras, tick: ticks })], 10000);
  };
  acts['shop-off'] = (b) => {
    const i = itemOf(b.dataset.item);
    if (i) leaving.delete(i.key);
    if (i) toast(`${i.name} removed.`, ['Undo', takeOff([i])], 8000);
  };
  swipeOff('.shopping .buy li:not(.going)', (el) => { if (person.guest()) el.classList.remove('swiped', 'let-go'); acts['shop-off']({ dataset: { item: el.dataset.row } }); });

  // ---------- the price of one item ----------

  // It is kept in the note "Grocery Prices" like every other shop price, so the till and the cost of every recipe follow
  const ownPrices = (item) => price.typed().filter((p) => p.item === item && !p.old).sort((a, b) => a.rate - b.rate); // the first one counts
  acts['shop-cost'] = (b) => {
    const i = itemOf(b.dataset.item), c = i && costOf(i);
    if (!c) return;
    const item = c.known?.name ?? norm(c.name), was = ownPrices(item)[0], size = c.packs?.[0]?.size, pack = was?.pack ?? (size ? (size.count > 1 ? size.count + ' each' : size.text) : c.known ? '1 kg' : 'each');
    const guess = !was && c.known ? ((size?.grams ?? 1000) * c.rate) / 1000 : 0, shops = [...new Set([...SHOPS, ...price.typed().map((p) => p.shop)])], n = c.packs?.length ? packsText(c.packs) : '';
    sheet(`<div class="shut"><h2>${esc(i.name)}</h2><button class="btn" data-act="close">Close</button></div><div class="in"><form data-form="shop-cost" class="price-form" data-item="${esc(item)}" data-was="${esc(was?.shop ?? '')}">
      ${c.known ? `<p class="muted small">${esc(`${was ? '' : 'Estimated: '}${price.rand(Math.max(1, c.pay))} for what is on the list${n ? ` (${/^\d+$/.test(n) ? n + ' to buy' : n})` : ''}.`)}</p>` : ''}
      <div class="two"><label><span>Price in rand</span><input class="field" name="rand" inputmode="decimal" autocomplete="off" value="${was ? was.rand.toFixed(2) : ''}" placeholder="${guess ? guess.toFixed(2) : '89.99'}"></label><label><span>For a pack of</span><input class="field" name="pack" maxlength="20" autocomplete="off" autocapitalize="none" value="${esc(pack)}" placeholder="1 kg, 500 ml, each"></label></div>
      <label><span>Shop</span><input class="field" name="shop" list="cost-shops" maxlength="40" autocomplete="off" value="${esc(was?.shop ?? keep.get('price shop', SHOPS[0]))}"></label><datalist id="cost-shops">${shops.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
      <p class="problem" role="alert"></p><div class="row"><button class="btn main">Save</button>${was ? '<button type="button" class="btn" data-act="shop-cost-off">Remove this price</button>' : ''}</div></form></div>`);
    $('#sheet [name=rand]').focus(); $('#sheet [name=rand]').select();
  };
  const rowOf = (item, shop) => price.typed().find((p) => p.item === item && norm(p.shop) === norm(shop)); // how the note has it, which may be another name for the same thing
  forms['shop-cost'] = (f, d, wrong) => {
    const { item } = f.dataset, rand = randOf(d.get('rand')), pack = String(d.get('pack')).trim(), shop = String(d.get('shop')).trim();
    if (!rand) return wrong('Type the price in rand, such as 89.99.');
    if (!packOf(pack)) return wrong('Type the size of the pack, such as 1 kg, 500 ml, 6 x 400 g or each.');
    if (!shop) return wrong('Type the shop.');
    const old = rowOf(item, shop);
    store.add({ doc: 'prices', do: 'price', item: old?.typed ?? item, shop, to: { rand, pack, date: iso(new Date()), note: old?.note ?? '' } });
    keep.set('price shop', shop); $('#sheet').close(); refresh();
    const best = ownPrices(item)[0]; // the cheapest shop counts, so a dearer price would seem to do nothing
    if (best && norm(best.shop) !== norm(shop)) toast(`Saved. ${best.shop} is cheaper, R${best.rand.toFixed(2)} ${norm(best.pack) === 'each' ? 'each' : 'for ' + best.pack}, so the list keeps that price.`, null, 9000);
  };
  acts['shop-cost-off'] = (b) => { const { item, was } = b.closest('form').dataset, old = rowOf(item, was); if (old) store.add({ doc: 'prices', do: 'price', item: old.typed, shop: old.shop }); $('#sheet').close(); refresh(); };

  forms.extra = (f) => {
    const typed = f.extra.value.split(/[,\n]/).map(cleanExtra).filter(Boolean);
    f.extra.value = '';
    if (!typed.length) return;
    for (const item of typed) change({ do: 'extra', item, on: true });
    const added = typed.map((t) => { const { key } = readExtra(t); return items().find((i) => i.key === key || norm(i.name) === key); }).filter(Boolean);
    for (const i of added) { leaving.delete(i.key); if (i.have) change({ do: 'tick', item: i.key, on: false }); } // ticked last time, wanted again
  };

  const toBuy = () => items().filter((i) => !i.have).flatMap((i) => (i.amounts.length ? i.amounts.map((n) => `${n} ${i.name}`) : [i.name]));
  return { text, toBuy, has: wantedFor, can: (name) => linesOf(name).length > 0 };
}
