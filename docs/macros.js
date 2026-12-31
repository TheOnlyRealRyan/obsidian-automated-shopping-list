// Shows a recipe's macros per serving, worked out from its ingredients and the vault's note "Ingredient Macros".
// The sums are the vault's own (Dev/Scripts/recipe-lib/macros.js), so Obsidian and the site agree.
// Figures typed in a recipe note, with "macros" set to anything but "estimated ...", win over the estimate.
import { MACRO_LIST } from './macro-list.js';
import { lib, macros as M } from './vault-scripts.js';
import { getProp, norm } from './vault.js';
import { difference } from './lighter.js';

const one = (text) => (key) => [getProp(text, key)].flat()[0];
const linesOf = (ingredients) => ingredients.split('\n').filter((l) => l.trim() && !/^#/.test(l));

export const listFrom = (note) => { const own = M.parseList(note); return own.size ? own : M.parseList(MACRO_LIST); };
export const sumOf = (r, list) => M.calculate(linesOf(r.ingredients), list, lib);

export function macrosOf(r, text, list) { // { sum, now: the estimate, own: typed figures, v: what counts, per } for one recipe
  const sum = sumOf(r, list), now = M.estimate(sum, r.servings), note = M.stored(one(text));
  const own = note?.own ? note : null, v = own ?? now;
  return { sum, now, own, v, per: own ? own.per : now ? M.yieldOf(r.servings).per : null, stale: !!now && !own && !M.same(note, now) };
}

const FIELDS = [...M.KEYS, 'macros'];
export const noteOps = (doc, values) => FIELDS.map((key) => ({ doc, do: 'prop', key, value: values ? String(values[key] ?? '') : null }));

export function macros({ $, esc, cap, store, energy, plan, recipes, recipe, recipeDoc, acts, forms, sheet, shared, ready, prefs }) {
  let list = null, from = null, known = new Map();
  const of = (r) => {
    const note = store.view().macros ?? '';
    if (!list || note !== from) { list = listFrom(note); from = note; known = new Map(); }
    const text = store.view().recipes.get(norm(r.name))?.text ?? r.note ?? '';
    if (known.size > 300) known.clear();
    if (!known.has(text)) known.set(text, macrosOf(r, text, list));
    return known.get(text);
  };
  const mark = (m) => (m.own ? '' : '~');

  // One serving with some lines changed: [{ line, now }]. Lines that cannot be weighed on both sides count as in the recipe
  function withChanges(r, changes) {
    const m = of(r), n = M.yieldOf(r.servings)?.n, by = m.v && n ? changes.map((c) => difference(c.line, c.now, list)).filter(Boolean) : [];
    if (!by.length) return m;
    const v = { ...m.v, ...M.round(Object.fromEntries(M.KEYS.map((k) => [k, Math.max(0, (m.v[k] ?? 0) + by.reduce((s, d) => s + d[k], 0) / n)]))) };
    for (const k of M.KEYS) if (m.v[k] === null || m.v[k] === undefined) v[k] = m.v[k]; // never typed, so still not known
    return { ...m, v, own: null, changed: true };
  }
  const swapped = new WeakMap();
  function mine(r) { // as this person makes it: with what they swapped for themselves. The note and Obsidian keep the recipe's own figures
    const m = of(r), changes = prefs.changes(r), key = changes.map((c) => c.line + c.now).join('\n');
    if (!changes.length) return m;
    if (swapped.get(m)?.key !== key) swapped.set(m, { key, m: withChanges(r, changes) });
    return swapped.get(m).m;
  }

  function line(r) { // on the recipe page
    const m = mine(r);
    if (!m.v) return m.sum.items.length ? `<button class="link" data-act="macros" data-name="${esc(r.name)}">Add servings to see them</button>` : '';
    return `<button class="link" data-act="macros" data-name="${esc(r.name)}">${mark(m)}${esc(M.text(m.v))}${m.per === 'piece' ? ' each' : ' a serving'}</button>`;
  }
  const short = (r) => { const m = r && mine(r); return m?.v ? `${mark(m)}${Math.round(m.v.kcal)} kcal${m.per === 'piece' ? ' each' : ''}` : ''; };

  const brief = (r) => { const m = mine(r); return m.v ? `${mark(m)}${Math.round(m.v.kcal)} kcal, ${Math.round(m.v.protein ?? 0)} g protein${m.per === 'piece' ? ' each' : ''}` : ''; };

  const serving = (r) => { const m = mine(r); return m.v && m.per === 'serving' ? { ...m.v, own: !!m.own } : null; };

  const portion = (r) => { const m = mine(r); return m.v ? { ...m.v, own: !!m.own } : null; }; // one serving or one piece

  // For the order of a list: a figure per piece says nothing about a plate of food, so those come last
  const value = (r, key) => { const m = mine(r); return m.v && m.per === 'serving' ? m.v[key] ?? null : null; };
  const order = (key, down) => (a, b) => { const x = value(a, key), y = value(b, key); return x === null || y === null ? (x === null) - (y === null) : down ? y - x : x - y; };
  const sorts = { protein: order('protein', true), light: order('kcal', false) };

  let recipeMicros = null; // from micros.js, which comes with the Macros page (later.js)
  const kept = new WeakMap(); // by the sums of a recipe, which change with its text and the list
  function micros(r) { // { parts, unknown } of one serving or piece, or null when its number is not known
    if (!recipeMicros) return null;
    const m = of(r), y = M.yieldOf(r.servings);
    if (!y || !m.sum.items.length) return null;
    if (!kept.has(m)) kept.set(m, recipeMicros(linesOf(r.ingredients), list, y.n, r));
    return kept.get(m);
  }

  acts.macros = (b) => {
    const r = recipe(b.dataset.name), m = of(r), y = M.yieldOf(r.servings), n = y?.n ?? 1;
    const per = M.divide(m.sum.total, n), big = m.sum.items.filter((i) => i.kcal / n >= 5), small = m.sum.items.filter((i) => i.kcal / n < 5);
    const row = (name, v, muted) => `<tr><td${muted ? ' class="muted"' : ''}>${esc(name)}</td>${M.KEYS.map((k) => `<td>${Math.round(v[k])}</td>`).join('')}</tr>`;
    const add = (items) => Object.fromEntries(M.KEYS.map((k) => [k, items.reduce((s, i) => s + i[k], 0) / n]));
    const what = y ? (y.per === 'piece' ? 'one piece' : 'one serving') : 'the whole recipe';
    const old = stale(), vitamins = () => shared.recipeMicros?.(micros(r), r) ?? '';
    if (!recipeMicros) ready().then(() => { const el = [...document.querySelectorAll('#sheet [data-vitamins]')].find((x) => x.dataset.vitamins === r.name); if (el) el.innerHTML = vitamins(); }, () => {});
    sheet(`<div class="shut"><h2>Macros of ${esc(r.name)}</h2><button class="btn" data-act="close">Close</button></div><div class="in">
      <p class="muted">${m.own ? `You set ${esc(M.text(m.own))}. The estimate for ${what} is below.` : `Estimated for ${what}${y ? ` of ${y.n}` : '. Fill in the servings to see them per serving'}.`} It counts every ingredient in full, also a marinade or fat that stays in the pan.</p>${mine(r).changed ? `<p>With your own changes to the ingredients it is about ${esc(M.text(mine(r).v))}. The table below is the recipe as written.</p>` : ''}
      <div class="scroll"><table class="costs macros"><thead><tr><th scope="col">Ingredient</th><th scope="col">kcal</th><th scope="col">Protein</th><th scope="col">Carbs</th><th scope="col">Fat</th></tr></thead><tbody>${big.map((i) => row(cap(i.name), M.divide(i, n))).join('')}${small.length ? row(`${small.length} small ${small.length === 1 ? 'item' : 'items'}`, add(small), true) : ''}</tbody><tfoot><tr><th scope="row">Total</th>${M.KEYS.map((k) => `<td>${M.round(per)[k]}</td>`).join('')}</tr></tfoot></table></div>
      <div data-vitamins="${esc(r.name)}">${vitamins()}</div>
      ${m.sum.unknown.length ? `<p class="muted">Not counted: ${esc(m.sum.unknown.join(', '))}. Add a row for ${m.sum.unknown.length === 1 ? 'it' : 'each'} to the note Ingredient Macros in Obsidian.</p>` : ''}
      <form data-form="macros" data-name="${esc(r.name)}" novalidate><p>Your own figures, for one serving</p>${energy.field(m.own?.kcal, m.now?.kcal)}<div class="four">${M.KEYS.slice(1).map((k) => `<label><span>${cap(k)}, g</span><input class="field" name="${k}" inputmode="decimal" autocomplete="off" value="${m.own?.[k] ?? ''}" placeholder="${m.now?.[k] ?? ''}"></label>`).join('')}</div><small class="muted">Used in place of the estimate. Empty them all to go back to the estimate.</small><p class="problem" role="alert"></p><div><button class="btn">Save</button></div></form>
      ${old.length ? `<section class="fill"><p class="muted">${old.length === 1 ? '1 recipe note does' : old.length + ' recipe notes do'} not have the latest estimate, which is what the planner in Obsidian shows.</p><button class="btn" data-act="macro-notes">Add estimates to the notes</button></section>` : ''}</div>`);
  };
  forms.macros = (f, d, wrong) => {
    const r = recipe(f.dataset.name), typed = Object.fromEntries(M.KEYS.map((k) => [k, (k === 'kcal' ? energy.read(f) : String(d.get(k)).trim()).replace(',', '.')]));
    const any = Object.values(typed).some(Boolean);
    if (any && (!typed.kcal || Object.values(typed).some((v) => v && !/^\d+(\.\d+)?$/.test(v)))) return wrong('Type numbers only, and at least the kcal.');
    store.add(...noteOps(recipeDoc(r.name), any ? { ...typed, macros: 'own' } : of(r).now));
    $('#sheet').close();
  };

  // Every note without the estimate it should hold now. Typed figures are never touched
  const stale = () => recipes().map((r) => [r, of(r)]).filter(([, m]) => m.stale);
  acts['macro-notes'] = () => {
    const put = stale();
    store.add(...put.flatMap(([r, m]) => noteOps(recipeDoc(r.name), m.now)));
    $('#sheet').close();
  };
  const keepNote = (name) => { const r = recipe(name), m = r && of(r); if (m?.stale) store.add(...noteOps(recipeDoc(r.name), m.now)); }; // a recipe added or changed here
  return { of, withChanges, list: () => (of({ name: '', ingredients: '', servings: '' }), list), line, short, brief, serving, portion, micros, sorts, keepNote, vitamins: (sums) => { recipeMicros = sums; } };
}
