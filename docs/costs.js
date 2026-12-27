// Estimates what a recipe costs from the prices in prices.js, and shows it per dinner and per week.
// A cost typed into the recipe's `cost` property wins over the estimate. One written as "~R185" is an
// estimate kept in the note for Obsidian: the site works it out again, so it follows the prices.
import { PRICES, CHECKED } from './prices.js';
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
  return { name, rate: Number(rate), one: Object.fromEntries(ones.split(/\s+/).filter(Boolean).map((p) => { const [k, v] = p.split('='); return [k === 'each' ? '' : k, Number(v)]; })), words: words(name) };
});
const EXACT = new Map(LIST.map((p) => [p.words.join(' '), p]));

export function priceOf(name) { // the exact name, or else the longest one that is part of it: "smoked streaky bacon" is bacon
  const w = words(name), exact = EXACT.get(w.join(' '));
  if (exact) return exact;
  const fits = LIST.filter((p) => p.words.every((x) => w.includes(x)));
  const last = (p) => p.words.at(-1) === w.at(-1); // the last word says what a thing is: "tomato soup" is not tomatoes
  return fits.filter(last).sort((a, b) => b.words.length - a.words.length)[0] ?? null;
}

export function estimate(ingredients) { // { total, items: [{ name, amount, rand }], unknown: [names] } for the recipe as written
  const by = new Map(), unknown = new Set();
  for (const line of ingredients.split('\n').filter((l) => l.trim() && !/^#/.test(l))) {
    for (const it of lib.parseItems(line, {})) {
      if (FREE.test(it.name)) continue;
      const p = priceOf(it.name);
      if (!p) { unknown.add(it.name); continue; }
      const grams = it.qty === null ? p.one.some ?? 10 : it.qty * (BASE[it.unit] ?? p.one[it.unit] ?? ONE[it.unit] ?? 100);
      by.set(it.name, (by.get(it.name) ?? 0) + (grams * p.rate) / 1000);
    }
  }
  const items = [...by].map(([name, rand]) => ({ name, rand })).sort((a, b) => b.rand - a.rand);
  return { total: items.reduce((n, i) => n + i.rand, 0), items, unknown: [...unknown] };
}

export const people = (servings) => Number(String(servings).match(/^\s*(?:serves\s+)?(\d+)\s*$/i)?.[1]) || null; // "Makes 20 balls" says nothing about people

export function ownCost(text) { // what was typed in the note, in rand, or null
  const v = String([getProp(text, 'cost')].flat()[0] ?? '').trim();
  const m = v.match(/^R?\s*(\d[\d\s]*(?:[.,]\d{1,2})?)$/i);
  return m ? Number(m[1].replace(/\s/g, '').replace(',', '.')) : null;
}

export const round = (n) => (n < 20 ? Math.round(n) : Math.round(n / 5) * 5); // an estimate is not exact to the rand
export const noteCost = (ingredients) => { const { total } = estimate(ingredients); return total ? '~R' + round(total) : ''; };
const rand = (n) => 'R' + String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '\u00a0');

export function costs({ $, esc, cap, store, plan, recipes, recipe, recipeDoc, acts, forms, sheet, toast }) {
  const known = new Map(); // ingredients -> estimate, so that a redraw does not work out the week again
  const guess = (r) => { if (known.size > 300) known.clear(); if (!known.has(r.ingredients)) known.set(r.ingredients, estimate(r.ingredients)); return known.get(r.ingredients); };
  const textOf = (r) => store.view().recipes.get(norm(r.name))?.text ?? '';

  function of(r) { // the cost at the portions it is set to: { n, own } or null when there is nothing to go by
    const own = ownCost(textOf(r)), n = own ?? guess(r).total;
    return n ? { n: (own ?? round(n)) * r.scale, own: own !== null } : null;
  }
  const say = (c) => (c.own ? '' : '~') + rand(c.n);
  const short = (r) => { const c = r && of(r); return c ? say(c) : ''; };

  function line(r) { // on the recipe page
    const c = of(r), n = people(r.servings);
    if (!c) return '';
    return `<button class="link" data-act="cost" data-name="${esc(r.name)}">${say(c)}${n ? `, ${c.own ? '' : '~'}${rand(c.n / (n * r.scale))} a serving` : ''}</button>`;
  }

  function week() { // under the plan
    const all = plan().filter((d) => d.name).map((d) => recipe(d.name)), priced = all.filter(Boolean).map(of).filter(Boolean);
    if (!priced.length) return '';
    const sum = priced.reduce((n, c) => n + c.n, 0), left = all.length - priced.length;
    return `<b>${say({ n: sum, own: priced.every((c) => c.own) })}</b> for ${priced.length === 1 ? '1 dinner' : priced.length + ' dinners'}, about ${rand(sum / priced.length)} each${left ? `. ${left} without a recipe not counted` : ''}`;
  }

  acts.cost = (b) => {
    const r = recipe(b.dataset.name), g = guess(r), own = ownCost(textOf(r)), top = g.items.filter((i) => i.rand * r.scale >= 1), rest = g.items.filter((i) => i.rand * r.scale < 1);
    sheet(`<div class="shut"><h2>Cost of ${esc(r.name)}</h2><button class="btn" data-act="close">Close</button></div><div class="in">
      <p class="muted">${own !== null ? `You set ${rand(own)} for the recipe as written. The estimate is ${rand(round(g.total))}.` : 'Estimated from Checkers and Woolworths prices.'} It counts the amount used, not whole packs, so the till slip is higher when you have to buy a full bottle or bag. Prices: ${CHECKED}.</p>
      <table class="costs"><tbody>${top.map((i) => `<tr><td>${esc(cap(i.name))}</td><td>${rand(i.rand * r.scale)}</td></tr>`).join('')}${rest.length ? `<tr><td class="muted">${rest.length} small ${rest.length === 1 ? 'item' : 'items'}</td><td>${rand(rest.reduce((n, i) => n + i.rand, 0) * r.scale)}</td></tr>` : ''}</tbody><tfoot><tr><th scope="row">Total${r.scale === 1 ? '' : ` at ${r.scale}x`}</th><td>${rand(round(g.total) * r.scale)}</td></tr></tfoot></table>
      ${g.unknown.length ? `<p class="muted">No price for: ${esc(g.unknown.join(', '))}.</p>` : ''}
      <form data-form="cost" data-name="${esc(r.name)}"><label><span>Your own cost${r.scale === 1 ? '' : ' at 1x'}, in rand</span><input class="field" name="cost" inputmode="decimal" autocomplete="off" value="${own ?? ''}" placeholder="${round(g.total)}"><small>Used in place of the estimate. Leave it empty to go back to the estimate.</small></label><p class="problem" role="alert"></p><div><button class="btn">Save</button></div></form>${stale().length ? `<section class="fill"><p class="muted">${stale().length === 1 ? '1 recipe note does' : stale().length + ' recipe notes do'} not have the latest estimate in the cost field, which is what Obsidian shows.</p><button class="btn" data-act="cost-notes">Add estimates to the notes</button></section>` : ''}</div>`);
  };
  forms.cost = (f, d, wrong) => {
    const r = recipe(f.dataset.name), typed = String(d.get('cost')).trim(), n = ownCost(`---\ncost: ${typed}\n---`);
    if (typed && !n) return wrong('Type an amount in rand, such as 180.');
    store.add({ doc: recipeDoc(r.name), do: 'prop', key: 'cost', value: typed ? 'R' + n : noteCost(r.ingredients) });
    $('#sheet').close();
    toast(typed ? 'Cost saved.' : 'Back to the estimate.');
  };

  // Every note whose cost is empty or an older estimate, with the estimate it should hold now. A typed cost is never touched
  const stale = () => recipes().map((r) => [r, noteCost(r.ingredients)]).filter(([r, now]) => { const has = getProp(textOf(r), 'cost'); return now && has !== now && (has === '' || String(has).startsWith('~')); });
  acts['cost-notes'] = () => {
    const put = stale();
    store.add(...put.map(([r, now]) => ({ doc: recipeDoc(r.name), do: 'prop', key: 'cost', value: now })));
    $('#sheet').close();
    toast(`Estimates added to ${put.length === 1 ? '1 note' : put.length + ' notes'}. Saving takes a minute or two.`, null, 8000);
  };

  // A recipe added or changed here takes its estimate along to the note, unless a cost was typed there
  const keepNote = (name) => { const r = recipe(name), now = r && noteCost(r.ingredients); if (now && ownCost(textOf(r)) === null && getProp(textOf(r), 'cost') !== now) store.add({ doc: recipeDoc(r.name), do: 'prop', key: 'cost', value: now }); };
  return { line, short, week, keepNote };
}
