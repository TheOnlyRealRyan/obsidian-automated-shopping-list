// What the shopping list knows besides the planned dinners: items added by hand, sections the shopper corrected,
// and what is already in the kitchen. It is kept in callouts in the Master Shopping List, next to the ticks, so
// every device and Obsidian share it. The list in Obsidian leaves these callouts alone.
import { norm, readKitchen, readTicks, writeTicks } from './vault.js';
import { AISLES, aisle } from './aisles.js';
import { covers } from './have.js';

// ---------- the callouts ----------

const EXTRAS = '[!info] Extra shopping items', NEEDED = '[!info]- Needed anyway (in the kitchen, but still to buy)', SECTIONS = '[!info]- Shop sections (moved by hand)';
const label = (head) => norm(head.replace(/^\[!\w+\][+-]?\s*/, '').replace(/\s*\(.*/, ''));

function calloutAt(all, head) {
  const i = all.findIndex((l) => /^>\s*\[!/.test(l) && norm(l.replace(/^>\s*\[![\w-]+\][+-]?\s*/, '')).startsWith(label(head)));
  if (i < 0) return null;
  let j = i + 1;
  while (j < all.length && /^>/.test(all[j])) j++;
  return [i, j];
}

function readCallout(text, head) {
  const all = text.split(/\r?\n/), at = calloutAt(all, head);
  return at ? all.slice(at[0] + 1, at[1]).map((l) => l.match(/^>\s*[-*+]\s+(?:\[.\]\s+)?(.*\S)\s*$/)?.[1]).filter(Boolean) : [];
}

function writeCallout(text, head, items) { // an empty one is removed
  const eol = text.includes('\r\n') ? '\r\n' : '\n', all = text.split(/\r?\n/), at = calloutAt(all, head);
  if (items.join('\n') === readCallout(text, head).join('\n')) return text;
  const put = items.map((t) => '> - ' + t);
  if (at && put.length) all.splice(at[0] + 1, at[1] - at[0] - 1, ...put);
  else if (at) all.splice(at[0], at[1] - at[0] + (all[at[1]]?.trim() === '' ? 1 : 0));
  else { while (all.length && !all.at(-1).trim()) all.pop(); all.push('', '> ' + head, ...put, ''); }
  return all.join(eol);
}

// "2 l milk" is milk, 2 l
export function readExtra(text) {
  const [, amount = '', name = text] = text.match(/^(\d+(?:[.,]\d+)?(?:\s*(?:x|kg|g|ml|l|litres?|liters?))?)\s+(\S.*)$/i) ?? [];
  return { text, key: norm(name), name: name.charAt(0).toUpperCase() + name.slice(1), amount: amount.replace(/\s*x$/i, '') };
}
export const cleanExtra = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().replace(/^[-*+>#]+\s*/, '').slice(0, 100);
export const readExtras = (text) => [...new Map(readCallout(text, EXTRAS).map((t) => readExtra(t)).map((x) => [x.key, x])).values()];
export const readSections = (text) => new Map(readCallout(text, SECTIONS).map((l) => {
  const at = l.lastIndexOf(':'), to = AISLES.find((a) => norm(a) === norm(l.slice(at + 1)));
  return at > 0 && to ? [norm(l.slice(0, at)), to] : null;
}).filter(Boolean));

const setExtra = (text, item, on) => { // the same item again takes the new amount
  const list = readCallout(text, EXTRAS), key = readExtra(item).key, at = list.findIndex((t) => readExtra(t).key === key);
  if (on) list.splice(at < 0 ? list.length : at, at < 0 ? 0 : 1, item);
  return writeCallout(text, EXTRAS, on ? list : list.filter((t) => readExtra(t).key !== key));
};
const setNeeded = (text, item, on) => writeCallout(text, NEEDED, [...readCallout(text, NEEDED).filter((t) => norm(t) !== norm(item)), ...(on ? [item] : [])]);
function setSection(text, item, to) { // no section: back to the one worked out from the name
  const all = readSections(text);
  if (to) all.set(norm(item), to); else all.delete(norm(item));
  return writeCallout(text, SECTIONS, [...all].sort((a, b) => a[0].localeCompare(b[0])).map(([k, a]) => k + ': ' + a));
}

// The store's changes to the shopping note
export const shopOps = {
  tick: (text, op) => { const t = writeTicks(text, (s) => (op.on ? s.add(op.item) : s.delete(op.item))); return op.on ? setNeeded(t, op.item, false) : t; },
  need: (text, op) => setNeeded(text, op.item, op.on),
  extra: (text, op) => setExtra(text, op.item, op.on),
  section: (text, op) => setSection(text, op.item, op.to),
  untick: (text, op) => writeCallout((op.extras ?? []).reduce((t, x) => setExtra(t, x, false), writeTicks(text, (s) => s.clear())), NEEDED, []),
};

// ---------- the list ----------

// "Butter" at home is not butter beans and "onions" are not spring onions, so the shop must also keep both in one place
export const atHome = (kitchen, item) => kitchen.some((h) => covers(h, item) && aisle(h) === aisle(item) && /\bspring\b/i.test(h) === /\bspring\b/i.test(item));

// planned: the items of the planned dinners. Each comes back with `aisle`, `have` (ticked), `kitchen` (ticked because it is at home) and `extra`
export function shopItems(planned, shop, kitchenNote) {
  const ticks = readTicks(shop), moved = readSections(shop), needed = new Set(readCallout(shop, NEEDED).map(norm)), kitchen = readKitchen(kitchenNote);
  const items = planned.map((i) => ({ ...i }));
  for (const x of readExtras(shop)) {
    const same = items.find((i) => i.key === x.key || norm(i.name) === x.key);
    if (same) Object.assign(same, { extra: x.text, amounts: x.amount ? [...same.amounts, x.amount] : same.amounts });
    else items.push({ key: x.key, name: x.name, amounts: x.amount ? [x.amount] : [], recipes: [], extra: x.text });
  }
  for (const i of items) {
    i.aisle = moved.get(i.key) ?? moved.get(norm(i.name)) ?? aisle(i.name);
    i.kitchen = !i.extra && !ticks.has(i.key) && !needed.has(i.key) && atHome(kitchen, i.name); // added by hand means it is wanted
    i.have = ticks.has(i.key) || i.kitchen;
  }
  return items.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

// ---------- on the page ----------

export const extraForm = '<form data-form="extra" class="add" style="margin-bottom:14px"><input type="text" class="field" name="extra" aria-label="Something else to buy" placeholder="Add milk, 2 sponges..." maxlength="300" autocomplete="off" enterkeyhint="done"><button class="btn">Add</button></form>';
export const moreButton = (i, esc) => `<button type="button" class="more" data-act="shop-item" data-item="${esc(i.key)}" aria-label="Change ${esc(i.name)}"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg></button>`;

export function shop({ $, esc, store, acts, forms, sheet, toast, items, fresh }) {
  const op = (o) => store.add({ doc: 'shop', ...o });
  const find = (key) => items().find((i) => i.key === key);

  acts.tick = (b) => {
    const { item } = b.dataset, i = find(item);
    if (b.checked) { fresh.add(item); op({ do: 'tick', item, on: true }); }
    else op(i?.kitchen ? { do: 'need', item, on: true } : { do: 'tick', item, on: false });
  };
  acts['shop-item'] = (b) => {
    const i = find(b.dataset.item);
    if (!i) return;
    sheet(`<div class="shut"><h2>${esc(i.name)}</h2><button class="btn" data-act="close">Close</button></div><div class="in"><section><h3>Section in the shop</h3><div class="row" role="group" aria-label="Section">${AISLES.map((a) => `<button type="button" class="chip" data-act="shop-move" data-item="${esc(i.key)}" data-to="${esc(a)}" aria-pressed="${a === i.aisle}">${esc(a)}</button>`).join('')}</div></section>
      ${i.extra ? `<section><button type="button" class="btn" data-act="extra-off" data-item="${esc(i.key)}">${i.recipes.length ? 'Remove what you added' : 'Remove from the list'}</button></section>` : ''}</div>`);
  };
  acts['shop-move'] = (b) => {
    const { item, to } = b.dataset, i = find(item);
    $('#sheet').close();
    if (!i || i.aisle === to) return;
    const was = i.aisle, put = (a) => op({ do: 'section', item, to: a === aisle(i.name) ? '' : a });
    put(to);
    toast(`${i.name} moved to ${to}.`, ['Undo', () => put(was)], 8000);
  };
  acts['extra-off'] = (b) => {
    const i = find(b.dataset.item);
    $('#sheet').close();
    if (!i?.extra) return;
    op({ do: 'extra', item: i.extra, on: false });
    toast(`${i.name} removed.`, ['Undo', () => op({ do: 'extra', item: i.extra, on: true })], 8000);
  };
  forms.extra = (f) => {
    const typed = f.extra.value.split(/[,\n]/).map(cleanExtra).filter(Boolean);
    f.extra.value = '';
    if (!typed.length) return;
    for (const item of typed) op({ do: 'extra', item, on: true });
    const added = typed.map((t) => { const { key } = readExtra(t); return items().find((i) => i.key === key || norm(i.name) === key); }).filter(Boolean);
    for (const i of added) { fresh.delete(i.key); if (i.have) op({ do: 'tick', item: i.key, on: false }); } // ticked last time, wanted again
    toast(added.length === 1 ? `${added[0].name} added under ${added[0].aisle}.` : `${added.length} items added.`);
  };
}
