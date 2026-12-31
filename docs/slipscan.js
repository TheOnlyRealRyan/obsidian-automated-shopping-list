// "Scan till slips": photos of slips fill in the shop prices of what the recipes use. The text is read on the device by label/reader.js, slip.js makes
// items of it, and nothing is saved before it was checked here. Several slips, also of different shops, are checked in one window and saved together.
// Only prices: the fridge and the shopping list stay as they are. Loaded by better.js when it is first opened.
import { norm } from './vault.js';
import { dayMonth, iso } from './dates.js';
import { reader } from './labelscan.js';
import { SHOPS, packOf, randOf, readPrices } from './pricenote.js';
import { priceOf } from './costs.js';
import { allItems } from './have.js';
import { join, matcher, readSlip, slipKey } from './slip.js';
import { readNames } from './slipnames.js';
import { DAYS } from './pricebook.js';

const CLOSER = 1920, PENCIL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4L16 5l3 3L8 19z"/></svg>';
const worth = (r) => (r ? r.items.length + (r.adds ? 100 : 0) : 0);

// ask: as in labelscan.js. One look, and more only when nothing was found or the prices do not come to the total: turned, at another size, and closer
export async function slipOf(ask, long, today) { // long: the photo is a narrow strip. { slip, view: { turn, part }, width, height } or null
  let best = null;
  async function look(how) {
    const seen = await ask(how), slip = readSlip(seen.lines, today);
    if (worth(slip) > worth(best?.slip)) best = { slip, view: { turn: how.turn, part: how.part ?? null }, width: seen.width, height: seen.height };
    return seen;
  }
  const first = long ? { look: CLOSER } : {}, seen = await look({ turn: 0, ...first });
  if (seen.tall > seen.lines.length || !best) for (const turn of seen.tall > seen.lines.length ? [90, 270] : [180]) { await look({ turn, ...first }); if (best?.slip.items.length > 2) break; }
  if (!best || best.slip.adds) return best;
  const { turn } = best.view, l = seen.lines, share = (a, b, side) => [Math.max(0, a / side - .02), Math.min(1, b / side + .02)];
  if (!turn && l.length > 5) { // a slip that fills little of the photo
    const [x, r] = share(Math.min(...l.map((b) => b.x - b.w / 2)), Math.max(...l.map((b) => b.x + b.w / 2)), seen.width), [y, b] = share(Math.min(...l.map((c) => c.y - c.h / 2)), Math.max(...l.map((c) => c.y + c.h / 2)), seen.height);
    if ((r - x) * (b - y) < .6) { await look({ turn, part: { x, y, w: r - x, h: b - y } }); if (best.slip.adds) return best; }
  }
  if (best.slip.adds === false) await look({ turn, look: long ? 1216 : CLOSER });
  return best;
}

// Of the same item in the same shop one price is kept: the newest, and of one day the cheapest
export function onePrice(rows) { // rows: [{ item, shop, rand, pack, date, ... }]
  const by = new Map(), rate = (p) => { const s = packOf(p.pack); return p.rand / (s.grams ?? s.count * 100); };
  for (const p of rows) { const key = norm(p.item) + '|' + norm(p.shop), was = by.get(key); if (!was || p.date > was.date || (p.date === was.date && rate(p) < rate(was))) by.set(key, p); }
  return [...by.values()];
}

function pictureOf(photo, { turn, part }) { // the photo as it was read, small enough to keep, to show an item's line from
  const side = turn % 180 ? [photo.height, photo.width] : [photo.width, photo.height], p = part ?? { x: 0, y: 0, w: 1, h: 1 }, by = Math.min(1, 2000 / Math.max(side[0] * p.w, side[1] * p.h)), c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = Math.max(1, Math.round(side[0] * p.w * by)); c.height = Math.max(1, Math.round(side[1] * p.h * by));
  g.translate(-side[0] * p.x * by, -side[1] * p.y * by); g.scale(by, by); g.translate(side[0] / 2, side[1] / 2); g.rotate(turn * Math.PI / 180); g.drawImage(photo, -photo.width / 2, -photo.height / 2);
  return c;
}
function strip({ picture, height }, { top, bottom }) { // the line of one item
  const by = picture.height / height, h = (bottom - top) * by, y = Math.max(0, top * by - h * .4), c = document.createElement('canvas');
  c.width = picture.width; c.height = Math.max(1, Math.round(Math.min(picture.height - y, h * 1.8)));
  c.getContext('2d').drawImage(picture, 0, -y);
  return c.toDataURL('image/jpeg', .8);
}

export function slips({ $, esc, cap, keep, store, recipes, price, acts, sheet, refresh, saved }) {
  let list = [], run = null, queue = [], busy = false, count = 0, problems = []; // list: [{ parts: [what one photo gave], shop, date, rows }], kept while the page is open
  const today = () => iso(new Date()), money = (n) => 'R' + n.toFixed(2), oldest = () => iso(new Date(Date.now() - DAYS * 864e5));
  const box = () => $('#sheet [data-slips]'), say = (t) => { const el = $('#sheet [data-slip-say]'); if (el) { el.textContent = t; el.hidden = !t; } };
  const nameOf = (item) => priceOf(item)?.name ?? norm(item);
  const stop = () => { run?.close(); run = null; queue = []; busy = false; };

  // ---------- what a photo gave ----------

  let known = null;
  function find(text) { // the ingredient a name stands for
    const note = store.view().prices, mine = recipes();
    if (known?.note !== note || known.mine !== mine) known = { note, mine, match: matcher([...new Set(allItems(mine).map((i) => nameOf(i.name)))], readNames(note)) };
    return known.match(text);
  }
  function fill(slip, i) { // the pack and the tick of a row, until it is changed by hand
    if (i.touched) return i;
    const prices = readPrices(store.view().prices), was = prices.filter((p) => i.item && nameOf(p.item) === i.item), here = was.find((p) => norm(p.shop) === norm(slip.shop)), usual = i.item ? price.packSays(priceOf(i.item) ?? { name: i.item }) : '';
    i.size = i.pack || here?.pack || (packOf(usual) ? (usual === 'each' ? '1 each' : usual) : '');
    i.guess = !i.pack && !here && !!i.size;
    i.late = here && here.date > slip.date ? here.date : '';
    i.on = !!i.item && i.sure && !!i.size && !i.guess && !i.late && slip.date >= oldest();
    return i;
  }
  const rowOf = (i, part) => { const hit = find(i.text); return { ...i, part, item: hit?.name ?? '', sure: !!hit?.sure, cost: i.rand.toFixed(2) }; };
  function build(slip) { slip.sum = slip.parts.reduce(join); slip.rows = slip.sum.items; for (const i of slip.rows) fill(slip, i); }
  function add(got) {
    const part = { ...got.slip, items: got.slip.items.map((i) => rowOf(i, got)) }, last = list.at(-1);
    if (last && !part.shop && last.sum.total === null) { last.parts.push(part); if (!last.dated) last.date = part.date || last.date; return build(last); } // the rest of a long slip
    const slip = { parts: [part], shop: part.shop, date: part.date || today() };
    list.push(slip); build(slip);
  }

  async function next() {
    if (busy) return;
    busy = true;
    const mine = (run ??= reader(({ step, done }) => { if (run === mine) say(`${queue.length ? `${queue.length + 1} photos to go. ` : ''}${step === 'find' ? 'Looking for the lines.' : `Reading the slip, ${Math.round(done * 100)}%.`}`); }));
    while (queue.length && run === mine) {
      const file = queue.shift(); count++;
      say(count > 1 ? 'Opening the next photo.' : 'Loading the reader.');
      try {
        const photo = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw new Error('photo'); });
        if (run !== mine) return;
        mine.show(photo);
        const got = await slipOf(mine.ask, photo.height > photo.width * 2.2, today());
        if (run !== mine) return;
        if (!got) throw new Error('nothing');
        got.picture = pictureOf(photo, got.view); photo.close();
        add(got);
      } catch (e) {
        if (run !== mine) return; // closed
        const why = { load: 'The reader could not be loaded. Check the signal and try again.', photo: 'could not be opened as a photo.', nothing: 'has no prices that could be read. Lay the slip flat, fill the picture with it and avoid shadows.', slow: 'took too long to read on this device.' }[e.message] ?? 'could not be read.';
        problems.push(e.message === 'load' ? why : `Photo ${count} ${why}`);
        if (['load', 'slow'].includes(e.message)) { stop(); break; }
      }
      draw();
    }
    busy = false; say(''); draw();
  }

  // ---------- the window ----------

  const at = (b) => { const [s, i] = (b.dataset.i ?? b.closest('[data-i]').dataset.i).split('.').map(Number); return { slip: list[s], row: list[s]?.rows[i], s, i }; };
  const chosen = () => list.flatMap((slip) => slip.rows.filter((i) => i.on).map((row) => ({ slip, row })));
  function sumsOf({ sum, date, rows }) {
    const n = `${rows.length} ${rows.length === 1 ? 'item' : 'items'}`;
    return [sum.adds === null ? `${n}. No total on the photo, so compare the prices with the slip.` : sum.adds ? `${n}, which add up to the total of ${money(sum.total)}.` : `The ${n} come to ${money(sum.sum)}, but the slip says ${money(sum.total)}. Compare the prices with the slip.`,
      date < oldest() && `This slip is from ${dayMonth(date, 'short')} ${date.slice(0, 4)}. Prices older than ${DAYS} days do not count, so nothing is ticked.`].filter(Boolean).join(' ');
  }
  function rowHtml(slip, row, key) {
    const about = [row.off && `${money(row.off)} off on special, not counted`, row.n > 1 && `${row.n} bought`, row.late && `a newer price of ${dayMonth(row.late, 'short')} is saved`, row.item && !row.sure && row.guess ? 'check the item and the usual pack size' : row.item && !row.sure ? 'check the item' : row.guess && 'check the usual pack size', row.item && !row.size && 'needs a pack size'].filter(Boolean).join(', ');
    return `<li data-i="${key}"><div class="line"><label><input type="checkbox" data-act="slip-on"${row.on ? ' checked' : ''} aria-label="Save the price of ${esc(row.item || row.text)}"><span><b>${esc(row.item ? cap(row.item) : row.text)}</b><small>${esc([row.item && row.text, about].filter(Boolean).join('. '))}</small></span></label><span class="much"><b>${esc(randOf(row.cost) ? money(randOf(row.cost)) : row.cost)}</b><small>${esc(row.size)}</small></span><button type="button" class="icon" data-act="slip-edit" title="Change" aria-label="Change ${esc(row.item || row.text)}" aria-expanded="${!!row.open}">${PENCIL}</button></div>
      ${row.open ? `<div class="price-form"><img src="${row.strip ??= strip(row.part, row)}" alt="This line on the slip"><label><span>Item</span><input class="field" data-f="item" list="price-items" maxlength="60" autocomplete="off" autocapitalize="none" value="${esc(row.item)}" placeholder="Chicken thighs"></label><div class="two"><label><span>Price in rand</span><input class="field" data-f="cost" inputmode="decimal" autocomplete="off" value="${esc(row.cost)}"></label><label><span>Pack</span><input class="field" data-f="size" maxlength="20" autocomplete="off" autocapitalize="none" value="${esc(row.size)}" placeholder="1 kg, 500 ml, 4 each"></label></div><p class="problem" role="alert">${esc(row.wrong ?? '')}</p></div>` : ''}</li>`;
  }
  function slipHtml(slip, s) {
    const rows = slip.rows.map((row, i) => [row, `${s}.${i}`]), mine = rows.filter(([r]) => r.item || r.shown), rest = rows.filter(([r]) => !r.item && !r.shown), ul = (l) => `<ul class="plain-list slip-rows">${l.map(([r, key]) => rowHtml(slip, r, key)).join('')}</ul>`;
    return `<section data-s="${s}"><div class="list-head"><h3>${esc(slip.shop || 'Which shop?')}</h3><button type="button" class="btn" data-act="slip-drop" data-s="${s}">Remove</button></div>
      <div class="price-form"><div class="two"><label><span>Shop</span><input class="field" data-g="shop" list="price-shops" maxlength="40" autocomplete="off" value="${esc(slip.shop)}"></label><label><span>Date</span><input class="field" type="date" data-g="date" max="${today()}" value="${slip.date}"></label></div></div><p class="problem" role="alert">${esc(slip.wrong ?? '')}</p>
      <p class="muted small">${esc(sumsOf(slip))}${slip.parts.every((p) => !p.date) && !slip.dated ? ' No date was found, so today is filled in.' : ''}</p>${slip.parts.length > 1 ? `<div class="row"><span class="muted small">${slip.parts.length} photos read as one slip.</span><button type="button" class="btn" data-act="slip-split" data-s="${s}">Separate them</button></div>` : ''}
      ${mine.length ? ul(mine) : '<p>Nothing on this slip is an ingredient of your recipes.</p>'}
      ${rest.length ? `<details${slip.more ? ' open' : ''}><summary>${rest.length} not in your recipes</summary>${ul(rest)}</details>` : ''}</section>`;
  }
  function draw() {
    const el = box(); if (!el) return;
    const n = chosen().length, has = list.length > 0;
    el.innerHTML = problems.map((p) => `<p class="problem" role="alert">${esc(p)}</p>`).join('') + list.map(slipHtml).join('');
    $('#sheet [data-slip-intro]').hidden = $('#sheet [data-slip-about]').hidden = has;
    const save = $('#sheet [data-slip-foot]'); save.hidden = !has; $('button', save).textContent = n ? `Save ${n} ${n === 1 ? 'price' : 'prices'}` : 'Tick what to save'; $('button', save).disabled = !n || busy;
    for (const b of document.querySelectorAll('#sheet [data-slip-take] .btn')) b.textContent = b.dataset.from === 'camera' ? (has ? 'Take another photo' : 'Take a photo') : (has ? 'Add photos' : 'Choose photos');
    for (const d of el.querySelectorAll('details')) d.addEventListener('toggle', () => { const s = list[d.closest('[data-s]').dataset.s]; if (s) s.more = d.open; });
  }

  function open() {
    stop(); problems = []; count = 0;
    const phone = matchMedia('(pointer: coarse)').matches, shops = [...new Set([...SHOPS, ...price.typed().map((p) => p.shop)])];
    sheet(`<div class="shut"><h2>Scan till slips</h2><button class="btn" data-act="close">Close</button></div><div class="in stack version slip-scan">
      <section><p data-slip-intro>Take a photo of each slip, from any shop. Lay it flat and fill the picture with it. A long slip can take more than one photo, from top to bottom.</p>
      <div class="row" data-slip-take>${phone ? '<button type="button" class="btn main" data-act="slip-take" data-from="camera">Take a photo</button>' : ''}<button type="button" class="btn${phone ? '' : ' main'}" data-act="slip-take" data-from="files">Choose photos</button></div>
      <input type="file" hidden accept="image/*" capture="environment" data-from="camera"><input type="file" hidden multiple accept="image/*" data-from="files"><p data-slip-say role="status" hidden></p>
      <p class="muted small" data-slip-about>Photos are read on this device and are not sent or kept. The first scan downloads the reader, about 16 MB. Only prices are saved. Your fridge and shopping list stay as they are.</p></section>
      <div class="stack" data-slips></div><datalist id="price-items"></datalist><datalist id="price-shops">${shops.map((s) => `<option value="${esc(s)}">`).join('')}</datalist>
      <div class="foot" data-slip-foot hidden><button type="button" class="btn main" data-act="slip-save"></button></div></div>`, 'tall', stop);
    for (const i of document.querySelectorAll('#sheet .slip-scan input[type=file]')) i.addEventListener('change', () => { queue.push(...i.files); i.value = ''; problems = []; next(); });
    box().addEventListener('input', typed); box().addEventListener('change', changed);
    draw();
  }

  function typed(e) {
    const { f, g } = e.target.dataset;
    if (f) { const { row } = at(e.target); row[f] = e.target.value; row.touched = true; row.wrong = ''; row.guess = false; if (f === 'item') row.sure = true; }
    if (g) { const slip = list[e.target.closest('[data-s]').dataset.s]; if (g === 'date' && !e.target.value) return; slip[g] = e.target.value; slip.wrong = ''; if (g === 'date') slip.dated = true; }
  }
  function changed(e) { // once a field is left: a row that is now whole gets its tick, and a new shop or date is weighed again
    const { f, g } = e.target.dataset;
    if (f) { const { row } = at(e.target); row.item = norm(row.item); row.shown = true; row.on = whole(row); }
    if (g) { const slip = list[e.target.closest('[data-s]').dataset.s]; for (const r of slip.rows) fill(slip, r); }
    if (f || g) later();
  }
  const later = () => setTimeout(() => { // the field that was tapped next keeps the cursor
    const a = document.activeElement, key = a?.dataset?.f ? `[data-i="${a.closest('[data-i]').dataset.i}"] [data-f="${a.dataset.f}"]` : a?.dataset?.g ? `[data-s="${a.closest('[data-s]').dataset.s}"] [data-g="${a.dataset.g}"]` : '';
    draw(); if (key) { const el = $('#sheet ' + key); el?.focus({ preventScroll: true }); if (el?.type !== 'date') el?.select?.(); }
  });
  const whole = (row) => !!norm(row.item) && !!randOf(row.cost) && !!packOf(row.size);

  acts['slip-take'] = (b) => $(`#sheet .slip-scan input[type=file][data-from=${b.dataset.from}]`).click();
  acts['slip-on'] = (b) => {
    const { row } = at(b); row.on = b.checked; row.touched = true;
    if (row.on && !whole(row)) { row.on = false; row.open = row.shown = true; row.wrong = row.item ? 'Type the size of the pack, such as 1 kg, 500 ml or 4 each.' : 'Type which ingredient this is, and its pack.'; }
    draw();
  };
  acts['slip-edit'] = (b) => { const { row } = at(b); row.open = !row.open; draw(); };
  acts['slip-drop'] = (b) => { list.splice(Number(b.dataset.s), 1); draw(); };
  acts['slip-split'] = (b) => { const slip = list[b.dataset.s], part = slip.parts.pop(), other = { parts: [part], shop: part.shop, date: part.date || today() }; list.splice(Number(b.dataset.s) + 1, 0, other); build(slip); build(other); draw(); };
  acts['slip-save'] = () => {
    const all = chosen();
    if (!all.length || busy) return;
    for (const { slip } of all) slip.wrong = slip.shop.trim() ? '' : 'Type which shop this slip is from.';
    for (const { row } of all) if (!whole(row)) { row.open = true; row.wrong = 'Check the item, the price and the pack, such as 1 kg, 500 ml or 4 each.'; }
    if (all.some(({ slip, row }) => slip.wrong || row.wrong)) { draw(); [...document.querySelectorAll('#sheet [data-slips] .problem')].find((p) => p.textContent)?.scrollIntoView({ block: 'center' }); return; }
    const put = onePrice(all.map(({ slip, row }) => ({ item: norm(row.item), shop: slip.shop.trim(), date: slip.date, rand: randOf(row.cost), pack: row.size.trim(), note: row.off ? `till slip, ${money(row.off)} off that day` : 'till slip' })));
    const names = Object.fromEntries(all.filter(({ row }) => { const hit = find(row.text); return slipKey(row.text) && !(hit?.sure && hit.name === nameOf(row.item)); }).map(({ row }) => [slipKey(row.text), nameOf(row.item)]));
    store.add(...put.map(({ item, shop, ...to }) => ({ doc: 'prices', do: 'price', item, shop, to })), ...(Object.keys(names).length ? [{ doc: 'prices', do: 'slip-names', names }] : []));
    keep.set('price shop', put.at(-1).shop);
    stop(); list = []; refresh(); saved();
  };
  return { open };
}
