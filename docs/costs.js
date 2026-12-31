// Estimates what a recipe costs from the prices in prices.js, and shows it per dinner. facts.js adds up the week.
// A cost typed into the recipe's `cost` property wins over the estimate. One written as "~R185" is an
// estimate kept in the note for Obsidian: the site works it out again, so it follows the prices.
import { PRICES, CHECKED } from './prices.js';
import { averages, rates, typed } from './pricebook.js';
import { freshRest, readPacks, saysOf, sizesOf, till } from './packs.js';
import { readPrices } from './pricenote.js';
import { iso } from './dates.js';
import { lib } from './vault-scripts.js';
import { getProp, norm } from './vault.js';

const BASE = { g: 1, kg: 1000, mg: .001, oz: 28.35, lb: 453.6, ml: 1, l: 1000, tsp: 5, tbsp: 15, cup: 250, pt: 473, qt: 946 };
// One of these when the price list does not say, in grams
const ONE = { can: 400, slice: 25, handful: 30, bunch: 40, sprig: 1, stick: 40, clove: 5, pinch: .5, dash: 1, packet: 200, pack: 200, bottle: 500, head: 400, piece: 100, rib: 40, '': 100 };
const FREE = /^(?:ice|ice cubes?|(?:cold |hot |warm |boiling )*water)$/;

const singular = (w) => w.replace(/ies$/, 'y').replace(/(?<=o|ch|sh|x)es$/, '').replace(/(?<![su])s$/, '');
const words = (s) => norm(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(singular);

const LIST = PRICES.split('\n').filter((l) => l.includes('|')).map((l) => {
  const [name, rate, ones = ''] = l.replace(/\*\s*$/, '').split('|').map((s) => s.trim());
  return { name, rate: averages.get(name) ?? Number(rate), one: Object.fromEntries(ones.split(/\s+/).filter(Boolean).map((p) => { const [k, v] = p.split('='); return [k === 'each' ? '' : k, Number(v)]; })), words: words(name) };
});
const EXACT = new Map(LIST.map((p) => [p.words.join(' '), p]));

export function priceOf(name) { // the exact name, or else the longest one that is part of it: "smoked streaky bacon" is bacon
  const w = words(name), exact = EXACT.get(w.join(' '));
  if (exact) return exact;
  const fits = LIST.filter((p) => p.words.every((x) => w.includes(x)));
  const last = (p) => p.words.at(-1) === w.at(-1); // the last word says what a thing is: "tomato soup" is not tomatoes
  return fits.filter(last).sort((a, b) => b.words.length - a.words.length)[0] ?? null;
}

const gramsOf = (it, p) => (it.qty === null ? p.one.some ?? 10 : it.qty * (BASE[it.unit] ?? p.one[it.unit] ?? ONE[it.unit] ?? 100)); // one ingredient in grams or ml
const lineOf = (name, paid) => priceOf(name) ?? (paid.has(norm(name)) ? { name: norm(name), one: {} } : null); // its line in the price list, or only a typed price

export function estimate(ingredients, paid = new Map()) { // paid: item -> rand per kg from a shop, in place of the list. { total, items: [{ name, rand, usual: without `paid` }], unknown: [names] } for the recipe as written
  const by = new Map(), listed = new Map(), unknown = new Set();
  for (const line of ingredients.split('\n').filter((l) => l.trim() && !/^#/.test(l))) {
    for (const it of lib.parseItems(line, {})) {
      if (FREE.test(it.name)) continue;
      const p = lineOf(it.name, paid);
      if (!p) { unknown.add(it.name); continue; }
      const grams = gramsOf(it, p);
      listed.set(it.name, (listed.get(it.name) ?? 0) + (grams * (p.rate ?? paid.get(p.name))) / 1000);
      by.set(it.name, (by.get(it.name) ?? 0) + (grams * (paid.get(p.name) ?? p.rate)) / 1000);
    }
  }
  const items = [...by].map(([name, rand]) => ({ name, rand, usual: listed.get(name) })).sort((a, b) => b.rand - a.rand);
  return { total: items.reduce((n, i) => n + i.rand, 0), items, unknown: [...unknown] };
}

// For packs.js: ingredients as parseItems gives them, added up by name. `more` ones are wanted besides the meals. { needs, unknown: [names] }
export function needsOf(items, { paid = new Map(), list = [], own = new Map() } = {}) { // list: the typed prices, own: the corrected pack sizes
  const by = new Map(), unknown = new Set();
  for (const it of items) {
    if (FREE.test(it.name)) continue;
    const known = lineOf(it.name, paid);
    if (!known) { unknown.add(it.name); continue; }
    const packs = (s) => it.more && !it.unit && it.qty !== null && !known.one[''] && s.length; // "2 milk" by hand is two packs of it
    if (!by.has(it.name)) { const rate = paid.get(known.name) ?? known.rate; by.set(it.name, { name: it.name, known, rate, grams: 0, more: 0, sizes: sizesOf(known, { own, typed: list.filter((p) => p.item === known.name && !p.old && p.rate === rate) }) }); }
    const x = by.get(it.name);
    x[it.more ? 'more' : 'grams'] += packs(x.sizes) ? it.qty * x.sizes[0].grams : gramsOf(it, known);
  }
  return { needs: [...by.values()], unknown: [...unknown] };
}

export const people = (servings) => Number(String(servings).match(/^\s*(?:serves\s+)?(\d+)\s*$/i)?.[1]) || null; // "Makes 20 balls" says nothing about people

export function ownCost(text) { // what was typed in the note, in rand, or null
  const v = String([getProp(text, 'cost')].flat()[0] ?? '').trim();
  const m = v.match(/^R?\s*(\d[\d\s]*(?:[.,]\d{1,2})?)$/i);
  return m ? Number(m[1].replace(/\s/g, '').replace(',', '.')) : null;
}

export const round = (n) => (n < 20 ? Math.round(n) : Math.round(n / 5) * 5); // an estimate is not exact to the rand
export const noteCost = (ingredients, paid) => { const { total } = estimate(ingredients, paid); return total ? '~R' + round(total) : ''; };
const rand = (n) => 'R' + String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '\u00a0');

export function costs({ $, esc, cap, store, recipes, recipe, recipeDoc, acts, forms, sheet, serve, prefs }) {
  // The prices typed on the site, kept until the note changes
  let shops = { list: [], paid: new Map() };
  function own() {
    const text = store.view().prices, day = iso(new Date());
    if (shops.text !== text || shops.day !== day) { const list = typed(readPrices(text), priceOf, day); shops = { text, day, list, paid: rates(list), own: readPacks(text) }; known.clear(); }
    return shops;
  }
  const atTill = (items) => { const { needs, unknown } = needsOf(items, own()); return { ...till(needs), unknown }; }; // what the shop asks for a list, in whole packs
  const restOf = (list) => freshRest(needsOf(list.filter((r) => ownCost(textOf(r)) === null).flatMap((r) => asMine(r).split('\n').filter((l) => l.trim() && !/^#/.test(l)).flatMap((l) => lib.parseItems(l, {})).map((i) => ({ ...i, qty: i.qty === null ? null : i.qty * r.scale }))), own()).needs); // for the recipes of one week. A typed cost says it all
  const work = (text) => estimate(text, own().paid);
  const known = new Map(); // ingredients -> estimate, so that a redraw does not work out the week again
  // As this person makes it, with their own swaps. The estimate kept in the note is always of the recipe as written
  const asMine = (r) => { const all = prefs.changes(r); return all.length ? r.ingredients.split('\n').map((l) => all.find((c) => c.line === l)?.now ?? l).join('\n') : r.ingredients; };
  const guess = (r) => { own(); if (known.size > 300) known.clear(); const text = asMine(r); if (!known.has(text)) known.set(text, work(text)); return known.get(text); };
  const textOf = (r) => store.view().recipes.get(norm(r.name))?.text ?? r.note ?? '';

  function of(r) { // the cost at the portions it is set to: { n, own } or null when there is nothing to go by
    const own = ownCost(textOf(r)), n = own ?? guess(r).total;
    return n ? { n: (own ?? round(n)) * r.scale, own: own !== null } : null;
  }
  const each = (r) => { const c = of(r), n = people(r.servings); return c && n ? { n: c.n / (n * r.scale), own: c.own } : null; }; // for one serving
  const say = (c) => (c.own ? '' : '~') + rand(c.n);
  const short = (r) => { const c = r && of(r); return c ? say(c) : ''; };

  function line(r) { // on the recipe page
    const c = of(r), n = people(r.servings);
    if (!c) return '';
    return `<button class="link" data-act="cost" data-name="${esc(r.name)}">${say(c)}${n ? `, ${c.own ? '' : '~'}${rand(c.n / (n * r.scale))} a serving` : ''}</button>`;
  }

  acts.cost = (b) => {
    const r = recipe(b.dataset.name), g = guess(r), own = ownCost(textOf(r)), top = g.items.filter((i) => i.rand * r.scale >= 1), rest = g.items.filter((i) => i.rand * r.scale < 1);
    sheet(`<div class="shut"><h2>Cost of ${esc(r.name)}</h2><button class="btn" data-act="close">Close</button></div><div class="in">
      <p class="muted">${own !== null ? `You set ${rand(own)} for the recipe as written. The estimate is ${rand(round(g.total))}.` : 'Estimated from shop prices.'} It counts the amount used, not whole packs, so the till slip is higher when you have to buy a full bottle or bag. Prices: ${CHECKED}.</p>
      <table class="costs"><tbody>${top.map((i) => `<tr><td>${esc(cap(i.name))}</td><td>${rand(i.rand * r.scale)}</td></tr>`).join('')}${rest.length ? `<tr><td class="muted">${rest.length} small ${rest.length === 1 ? 'item' : 'items'}</td><td>${rand(rest.reduce((n, i) => n + i.rand, 0) * r.scale)}</td></tr>` : ''}</tbody><tfoot><tr><th scope="row">Total ${esc(serve.say(r))}</th><td>${rand(round(g.total) * r.scale)}</td></tr></tfoot></table>
      ${g.unknown.length ? `<p class="muted">No price for: ${esc(g.unknown.join(', '))}.</p>` : ''}
      <form data-form="cost" data-name="${esc(r.name)}"><label><span>Your own cost${r.scale === 1 ? '' : ' for the recipe as written'}, in rand</span><input class="field" name="cost" inputmode="decimal" autocomplete="off" value="${own ?? ''}" placeholder="${round(g.total)}"><small>Used in place of the estimate. Leave it empty to go back to the estimate.</small></label><p class="problem" role="alert"></p><div><button class="btn">Save</button></div></form>${stale().length ? `<section class="fill"><p class="muted">${stale().length === 1 ? '1 recipe note does' : stale().length + ' recipe notes do'} not have the latest estimate in the cost field, which is what Obsidian shows.</p><button class="btn" data-act="cost-notes">Add estimates to the notes</button></section>` : ''}</div>`);
  };
  forms.cost = (f, d, wrong) => {
    const r = recipe(f.dataset.name), typed = String(d.get('cost')).trim(), n = ownCost(`---\ncost: ${typed}\n---`);
    if (typed && !n) return wrong('Type an amount in rand, such as 180.');
    store.add({ doc: recipeDoc(r.name), do: 'prop', key: 'cost', value: typed ? 'R' + n : noteCost(r.ingredients, own().paid) });
    $('#sheet').close();
  };

  // Every note whose cost is empty or an older estimate, with the estimate it should hold now. A typed cost is never touched
  const stale = () => recipes().map((r) => [r, noteCost(r.ingredients, own().paid)]).filter(([r, now]) => { const has = getProp(textOf(r), 'cost'); return now && has !== now && (has === '' || String(has).startsWith('~')); });
  acts['cost-notes'] = () => {
    const put = stale();
    store.add(...put.map(([r, now]) => ({ doc: recipeDoc(r.name), do: 'prop', key: 'cost', value: now })));
    $('#sheet').close();
  };

  // A recipe added or changed here takes its estimate along to the note, unless a cost was typed there
  const keepNote = (name) => { const r = recipe(name), now = r && noteCost(r.ingredients, own().paid); if (now && ownCost(textOf(r)) === null && getProp(textOf(r), 'cost') !== now) store.add({ doc: recipeDoc(r.name), do: 'prop', key: 'cost', value: now }); };
  return { of, each, rand, line, short, keepNote, work, typed: () => own().list, till: atTill, rest: restOf, packSays: (known) => saysOf(known, own().own), ownPack: (known) => own().own.has(known.name) };
}
