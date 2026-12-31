// Better prices: which shop has an ingredient for less, for the shopping list and for one recipe, and the window to type a price in.
// Typed prices are in the note "Grocery Prices" (pricenote.js), shared by everyone; published ones in price-book.js. pricebook.js compares them.
import { norm } from './vault.js';
import { lib } from './vault-scripts.js';
import { dayMonth, iso } from './dates.js';
import { priceOf } from './costs.js';
import { SHOPS, packOf, randOf, readPrices } from './pricenote.js';
import { SOURCES, better as compare, said } from './pricebook.js';
import { allItems, matching } from './have.js';

const SLIP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3v18l2-1.5 2 1.5 2-1.5 2 1.5 2-1.5 2 1.5V3l-2 1.5L14 3l-2 1.5L10 3 8 4.5zM9 9h6M9 13h6"/></svg>';

export function bestOf(lines, { work, typed }) { // [{ name, usual, options, need: rand at the usual price, save }], the biggest saving first
  const seen = new Map();
  for (const line of lines) for (const it of /^#/.test(line) ? [] : lib.parseItems(line, {})) {
    const known = priceOf(it.name); if (!known) continue;
    const { usual, options } = compare(known, typed), need = (work(line).items.find((x) => x.name === it.name)?.usual ?? 0);
    if (!options.length) continue;
    const was = seen.get(known.name) ?? { name: known.name, usual, options, need: 0 };
    was.need += (need / known.rate) * usual; seen.set(known.name, was);
  }
  return [...seen.values()].map((x) => ({ ...x, save: x.need * (1 - x.options[0].rate / x.usual) })).filter((x) => x.save >= 1).sort((a, b) => b.save - a.save);
}

export function betterPrices({ $, esc, cap, keep, store, person, recipes, price, acts, forms, sheet, toast, refresh, toBuyLines }) {
  const today = () => iso(new Date()), kg = (n) => (n >= 20 ? price.rand(n) : 'R' + n.toFixed(2)), day = (d) => (d ? dayMonth(d, 'short') : '');
  const find = (lines) => bestOf(lines, { work: price.work, typed: price.typed() });
  const about = (o) => [`${o.source ? 'about ' : ''}R${o.rand.toFixed(2)} for ${o.pack}`, o.date && day(o.date), o.note].filter(Boolean).join(', ');
  const list = (all) => `<ul class="tips">${all.map((x) => `<li><div><b>${esc(cap(x.name))}</b><span class="gain">Save ~${price.rand(x.save)}</span></div>${x.options.slice(0, 3).map((o, i) => `<p${i ? ' class="muted"' : ''}><span>${esc(o.where)}<small>${esc(about(o))}</small></span><b>${kg(o.rate)}<small> a kg or litre</small></b></p>`).join('')}<p class="muted"><span>Usual price</span><b>${kg(x.usual)}</b></p></li>`).join('')}</ul>`;
  const sources = () => `<p class="muted small">Prices for bigger packs only help if you use all of it. Published prices: ${SOURCES.map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(said(s))}</a>`).join(' and ')}.</p>`;
  const addButton = () => (person.guest() ? '' : '<button type="button" class="btn" data-act="price-add">Add a shop price</button>');
  const scanButton = (cls = '') => (person.guest() ? '' : `<button type="button" class="btn scan-slips ${cls}" data-act="slip">${SLIP}Scan till slips</button>`);
  const tips = { scanButton, saving: () => find(toBuyLines()).reduce((n, x) => n + x.save, 0), say: () => price.rand(find(toBuyLines()).reduce((n, x) => n + x.save, 0)), forLines: (lines) => { const all = find(lines); return (all.length ? list(all) + sources() : '<p class="muted">No better price is known yet. Add what you see in the shops, and the cheapest one shows here.</p>') + (person.guest() ? '' : `<div class="row">${addButton()}</div>`); } };

  acts.better = () => {
    const all = find(toBuyLines()), own = price.typed().slice().sort((a, b) => a.typed.localeCompare(b.typed) || a.rate - b.rate), total = all.reduce((n, x) => n + x.save, 0);
    sheet(`<div class="shut"><h2>Better prices</h2><button class="btn" data-act="close">Close</button></div><div class="in stack version">
      <section>${all.length ? `<p>You could save about <b>${price.rand(total)}</b> on what is on the shopping list.</p>${list(all)}` : '<p>No better price is known for what is on the shopping list. Add what you see in the shops, and the cheapest one shows here.</p>'}<div class="row">${scanButton()}${addButton()}</div></section>
      ${own.length ? `<section><h3>Shop prices you added</h3><ul class="plain-list own">${own.map((p) => `<li><span>${esc(cap(p.typed))}<small>${esc([p.shop, `R${p.rand.toFixed(2)} for ${p.pack}`, day(p.date), p.old && 'too old to count'].filter(Boolean).join(', '))}</small></span>${person.guest() ? '' : `<button type="button" class="btn" data-act="price-add" data-item="${esc(p.typed)}" data-shop="${esc(p.shop)}">Change</button>`}</li>`).join('')}</ul></section>` : ''}
      ${sources()}</div>`, 'tall');
  };

  let scanner = null; // the slip window and its reader come when they are first asked for
  acts.slip = async () => {
    try { scanner ??= (await import('./slipscan.js')).slips({ $, esc, cap, keep, store, recipes, price, acts, sheet, refresh, saved: () => acts.better() }); } catch { toast('The scanner could not be opened. Check your connection and try again.'); return; }
    scanner.open();
  };

  acts['price-add'] = (b) => {
    const { item = '', shop = keep.get('price shop', SHOPS[0]) } = b.dataset, was = item && readPrices(store.view().prices).find((p) => norm(p.item) === norm(item) && norm(p.shop) === norm(shop)), shops = [...new Set([...SHOPS, ...price.typed().map((p) => p.shop)])];
    sheet(`<div class="shut"><h2>${was ? 'Change a price' : 'Add a shop price'}</h2><button class="btn" data-act="close">Close</button></div><div class="in">
      <form data-form="price" class="price-form" data-item="${esc(item)}" data-shop="${esc(was ? shop : '')}">
        <label><span>Item</span><input class="field" name="item" list="price-items" maxlength="60" autocomplete="off" autocapitalize="none" value="${esc(item)}" placeholder="Chicken thighs"></label><datalist id="price-items"></datalist>
        <label><span>Shop</span><input class="field" name="shop" list="price-shops" maxlength="40" autocomplete="off" value="${esc(shop)}"></label><datalist id="price-shops">${shops.map((s) => `<option value="${esc(s)}">`).join('')}</datalist>
        <div class="two"><label><span>Price in rand</span><input class="field" name="rand" inputmode="decimal" autocomplete="off" value="${was ? was.rand.toFixed(2) : ''}" placeholder="89.99"></label><label><span>Pack</span><input class="field" name="pack" maxlength="20" autocomplete="off" autocapitalize="none" value="${esc(was ? was.pack : '1 kg')}" placeholder="1 kg, 500 ml, 6 x 400 g"></label></div>
        <label><span>Note</span><input class="field" name="note" maxlength="60" autocomplete="off" value="${esc(was ? was.note : '')}" placeholder="On special, brand"></label>
        <p class="muted small">Used for the cost of every recipe for 120 days. A newer price for the same shop takes its place.</p><p class="problem" role="alert"></p>
        <div class="row"><button class="btn main">Save</button>${was ? '<button type="button" class="btn" data-act="price-off">Remove</button>' : ''}</div></form></div>`);
  };
  document.addEventListener('input', (e) => { // names the recipes use, as they are typed
    if (e.target.getAttribute?.('list') !== 'price-items') return;
    const q = e.target.value; $('#price-items').innerHTML = q.trim().length < 2 ? '' : matching(allItems(recipes()), q).slice(0, 8).map((i) => `<option value="${esc(i.name)}">`).join('');
  });
  forms.price = (f, d, wrong) => {
    const item = norm(d.get('item')), shop = String(d.get('shop')).trim(), rand = randOf(d.get('rand')), pack = String(d.get('pack')).trim();
    if (!item || !shop) return wrong('Type the item and the shop.');
    if (!rand) return wrong('Type the price in rand, such as 89.99.');
    if (!packOf(pack)) return wrong('Type the size of the pack, such as 1 kg, 500 ml, 6 x 400 g or 4 each.');
    const { item: was, shop: at } = f.dataset, moved = was && at && (norm(was) !== item || norm(at) !== norm(shop));
    store.add(...(moved ? [{ doc: 'prices', do: 'price', item: was, shop: at }] : []), { doc: 'prices', do: 'price', item, shop, to: { rand, pack, date: today(), note: String(d.get('note')).trim() } });
    keep.set('price shop', shop); $('#sheet').close(); refresh();
  };
  acts['price-off'] = (b) => { const { item, shop } = b.closest('form').dataset; store.add({ doc: 'prices', do: 'price', item, shop }); $('#sheet').close(); refresh(); };
  return tips;
}
