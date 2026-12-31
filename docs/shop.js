// What the shopping list knows besides the planned dinners: items added by hand, sections the shopper corrected,
// and what is already in the kitchen. It is kept in callouts in the Master Shopping List, next to the ticks, so
// every device and Obsidian share it. The list in Obsidian leaves these callouts alone.
import { norm, readKitchen, readTicks, writeTicks } from './vault.js';
import { AISLES, aisle } from './aisles.js';
import { covers } from './have.js';

// ---------- the callouts ----------

const EXTRAS = '[!info] Extra shopping items', NEEDED = '[!info]- Needed anyway (in the kitchen, but still to buy)', SECTIONS = '[!info]- Shop sections (moved by hand)', PLANNED = '[!info]- On the list (the planned meals it was filled from)';
const label = (head) => norm(head.replace(/^\[!\w+\][+-]?\s*/, '').replace(/\s*\(.*/, ''));

function calloutAt(all, head) {
  const i = all.findIndex((l) => /^>\s*\[!/.test(l) && norm(l.replace(/^>\s*\[![\w-]+\][+-]?\s*/, '')).startsWith(label(head)));
  if (i < 0) return null;
  let j = i + 1;
  while (j < all.length && /^>/.test(all[j])) j++;
  return [i, j];
}

export function readCallout(text, head) {
  const all = text.split(/\r?\n/), at = calloutAt(all, head);
  return at ? all.slice(at[0] + 1, at[1]).map((l) => l.match(/^>\s*[-*+]\s+(?:\[.\]\s+)?(.*\S)\s*$/)?.[1]).filter(Boolean) : [];
}

export function writeCallout(text, head, items) { // an empty one is removed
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

// ---------- the planned meals on the list ----------

// The list is empty until meals are put on it. Each is a line: 2026-12-28 dinner: Lasagna | bought: onion; garlic
// A meal that is not shared has a name after it (2026-12-28 lunch Ryan: ...). What was bought or taken off stays with the meal it was for
export const ANY = 'recipe'; // the meal of a recipe that was added without being planned
export const mealId = ({ date, meal, who, name }) => `${date} ${meal}${who ? ' ' + who : ''}: ${name}`;
export function readMeal(line) {
  const [id, got = ''] = line.split(/\s*\|\s*bought:\s*/), m = id.match(/^(\d{4}-\d\d-\d\d) (\S+)(?: ([^:]+))?: (.*\S)\s*$/);
  return m && { id: mealId({ date: m[1], meal: m[2], who: m[3] ?? '', name: m[4] }), date: m[1], meal: m[2], who: m[3] ?? '', name: m[4], got: new Set(got.split(';').map(norm).filter(Boolean)) };
}
export const mealLine = (m) => mealId(m) + (m.got?.size ? ' | bought: ' + [...m.got].sort().join('; ') : '');
export const readMeals = (text) => [...new Map(readCallout(text, PLANNED).map(readMeal).filter(Boolean).map((m) => [norm(m.id), m])).values()];

// One step on the list, all of it optional, so that one step can also take back another:
// drop: ids of meals, add: their lines, got and notgot: [id, item] bought for a meal or not, tick and untick: items, extras and noextras: items added by hand
function setList(text, { drop = [], add = [], got = [], notgot = [], tick = [], untick = [], extras = [], noextras = [] }) {
  const meals = new Map(readMeals(text).map((m) => [norm(m.id), m]));
  for (const id of drop) meals.delete(norm(id));
  for (const m of add.map(readMeal)) if (m && !meals.has(norm(m.id))) meals.set(norm(m.id), m);
  for (const [id, item] of got) meals.get(norm(id))?.got.add(norm(item));
  for (const [id, item] of notgot) meals.get(norm(id))?.got.delete(norm(item));
  text = writeCallout(text, PLANNED, [...meals.values()].map(mealLine).sort());
  if (tick.length || untick.length) text = writeTicks(text, (s) => { untick.forEach((k) => s.delete(k)); tick.forEach((k) => s.add(k)); });
  if (untick.length) text = writeCallout(text, NEEDED, readCallout(text, NEEDED).filter((t) => !untick.includes(norm(t))));
  for (const x of noextras) text = setExtra(text, x, false);
  for (const x of extras) text = setExtra(text, x, true);
  return text;
}

// Which planned meal is on the list. One that was moved to another day since is still the same meal,
// and a recipe added without being planned is the first meal planned with it
export function matchMeals(planned, listed) {
  const left = new Map(listed.map((m) => [norm(m.id), m])), found = new Map();
  for (const p of planned) { const id = norm(mealId(p)); if (left.has(id)) { found.set(p, left.get(id)); left.delete(id); } }
  for (const p of planned) {
    const moved = !found.has(p) && [...left.values()].find((m) => norm(m.name) === norm(p.name) && (m.meal === ANY || (m.meal === p.meal && norm(m.who) === norm(p.who))));
    if (moved) { found.set(p, moved); left.delete(norm(moved.id)); }
  }
  return { found, rest: [...left.values()] };
}

// The store's changes to the shopping note
export const shopOps = {
  tick: (text, op) => { const t = writeTicks(text, (s) => (op.on ? s.add(op.item) : s.delete(op.item))); return op.on ? setNeeded(t, op.item, false) : t; },
  need: (text, op) => setNeeded(text, op.item, op.on),
  extra: (text, op) => setExtra(text, op.item, op.on),
  list: (text, op) => setList(text, op),
  section: (text, op) => setSection(text, op.item, op.to),
  untick: (text, op) => writeCallout((op.extras ?? []).reduce((t, x) => setExtra(t, x, false), writeTicks(text, (s) => s.clear())), NEEDED, []),
};

// ---------- the list ----------

// "Butter" at home is not butter beans and "onions" are not spring onions, so the shop must also keep both in one place
export const atHome = (kitchen, item) => kitchen.some((h) => covers(h, item) && aisle(h) === aisle(item) && /\bspring\b/i.test(h) === /\bspring\b/i.test(item));

// planned: the items of the meals on the list. Each comes back with `aisle`, `have` (ticked), `kitchen` (ticked because it is at home) and `extra`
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
