// How many people a recipe is shown for: the stepper on the recipe page and in the plan, and the Convert window.
// The note keeps a multiplier (`scale`, 1 = as written), which the shopping list, the cost and Obsidian use as well.
import { PARTS, norm } from './vault.js';
import { lib, macros as M } from './vault-scripts.js';
import { svg } from './lean.js';
import { SYSTEMS } from './units.js';

export const PEOPLE = 2; // whom a dinner is for until someone chooses otherwise

// What the recipe makes as written: { n, word }. The word is '' for people. One that does not say counts in batches
export function sizeOf(r) {
  const y = M.yieldOf(r.servings);
  if (!y) return { n: 1, word: 'batch' };
  return { n: y.n, word: y.per === 'piece' ? String(r.servings).replace(/^\s*makes\s+(?:about\s+)?\d+\s+/i, '').replace(/\s*\(.*$/, '').trim() : '' };
}
const tidy = (v) => (Math.abs(v - Math.round(v)) < .03 ? Math.round(v) : Math.round(v * 10) / 10);
export const countOf = (r) => tidy(sizeOf(r).n * r.scale);
export const scaleFor = (r, count) => Math.round((count / sizeOf(r).n) * 10000) / 10000;
// The multiplier of a recipe without one. A cake or a drink stays whole, and so does a dinner that counts in pieces
export const usual = (r) => (M.yieldOf(r.servings)?.per !== 'serving' || r.types.some((t) => PARTS.includes(t)) ? 1 : scaleFor(r, PEOPLE));
export const words = (r, n = countOf(r)) => { const { word } = sizeOf(r); return word === 'batch' ? (n === 1 ? 'batch' : 'batches') : word || (n === 1 ? 'person' : 'people'); };

const PERSON = svg('<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c.8-4 3.7-6 7.5-6s6.7 2 7.5 6"/>'), LESS = svg('<path d="M6 12h12"/>'), MORE = svg('<path d="M6 12h12M12 6v12"/>');
const SWAP = svg('<path d="M4 8.5h15M15.5 5l3.5 3.5-3.5 3.5M20 15.5H5M8.5 12L5 15.5 8.5 19"/>');

export function servings({ $, esc, keep, store, person, recipe, recipeDoc, acts, forms, sheet, refresh }) {
  const units = (r) => keep.get('units', {})[norm(r?.name ?? '')] ?? 'original'; // of this device
  const save = (r, scale) => { if (scale !== r.scale || !r.sized) store.add({ doc: recipeDoc(r.name), do: 'prop', key: 'scale', value: scale }); };
  const say = (r) => { const n = countOf(r); return `for ${n} ${words(r, n)}`; };

  const brief = (r) => (Math.abs(r.scale - usual(r)) < .001 ? '' : sizeOf(r).word ? `${tidy(r.scale)}x` : `for ${countOf(r)}`); // in the week, only when it is not the usual size

  // A dinner that is planned takes its multiplier along to the note, so that the shopping list in Obsidian has the same amounts
  store.along = (name) => { const r = recipe(name); return r && !r.sized && r.scale !== 1 ? [{ doc: recipeDoc(r.name), do: 'prop', key: 'scale', value: r.scale }] : []; };

  const face = (r, n) => (sizeOf(r).word ? `<b>${n}</b><small>${esc(words(r, n))}</small>` : `${PERSON}<b>${n}</b>`);
  function stepper(r) {
    if (r.lent && !store.own) return ''; // the recipe is someone else's, and so is its size
    const n = countOf(r), step = (by, icon, label) => `<button type="button" data-act="scale" data-name="${esc(r.name)}" data-by="${by}" aria-label="${label}"${n + by < 1 ? ' disabled' : ''}>${icon}</button>`;
    return `<div class="serves" role="group" aria-label="Servings">${step(-1, LESS, 'Fewer')}<span role="status" aria-label="${n} ${esc(words(r, n))}">${face(r, n)}</span>${step(1, MORE, 'More')}</div>`;
  }
  const control = (r) => `<div class="sizes">${stepper(r)}<button type="button" class="btn${units(r) === 'original' ? '' : ' on'}" data-act="convert" data-name="${esc(r.name)}">${SWAP}Convert</button></div>`;

  acts.scale = (b) => { const r = recipe(b.dataset.name), n = countOf(r), to = Number(b.dataset.by) > 0 ? Math.floor(n) + 1 : Math.ceil(n) - 1; if (to >= 1) save(r, scaleFor(r, to)); };

  // ---------- the Convert window: nothing changes until Confirm ----------

  let draft = null; // { r, n, units }
  function paint() {
    const f = $('#sheet [data-form=convert]'), { r, n } = draft, base = sizeOf(r).n;
    if ($('input', f)) {
      $('input', f).value = n; $('input', f).setAttribute('aria-valuetext', `${n} ${words(r, n)}`);
      $('.amount', f).innerHTML = sizeOf(r).word ? face(r, n) : `${face(r, n)}<small>${words(r, n)}</small>`;
    }
    for (const x of f.querySelectorAll('[data-act=convert-by]')) x.setAttribute('aria-pressed', Math.abs(n - base * x.dataset.n) < .03);
    for (const x of f.querySelectorAll('[data-act=convert-to]')) x.setAttribute('aria-pressed', x.dataset.v === draft.units);
  }
  acts.convert = (b) => {
    const r = recipe(b.dataset.name), { n, word } = sizeOf(r), most = Math.ceil(Math.max(word ? 0 : 12, n * 4, countOf(r)));
    draft = { r, n: countOf(r), units: units(r) };
    sheet(`<div class="shut"><h2>Convert ${esc(r.name)}</h2><button class="btn" data-act="close">Close</button></div><form class="in convert" data-form="convert">
      ${person.guest() ? '' : `<section><div class="says-size"><h3 id="convert-size">Servings</h3><span class="amount"></span></div><input type="range" name="n" min="1" max="${most}" step="1" aria-labelledby="convert-size">
      <div class="seg" role="group" aria-label="Times the recipe">${[1, 2, 3, 4].map((x) => `<button type="button" data-act="convert-by" data-n="${x}">${x}x</button>`).join('')}</div>${word === 'batch' ? '' : `<p class="muted">1x is the recipe as written, for ${lib.fmt(n, false)} ${esc(words(r, n))}.</p>`}</section>`}
      <section><h3>Units</h3><div class="seg" role="group" aria-label="Units">${SYSTEMS.map(([v, t]) => `<button type="button" data-act="convert-to" data-v="${v}">${t}</button>`).join('')}</div></section>
      <div class="ends"><button type="button" class="btn" data-act="convert-reset">Reset</button><button class="btn main">Confirm</button></div></form>`);
    const slider = $('#sheet [name=n]');
    if (slider) slider.oninput = () => { draft.n = Number(slider.value); paint(); };
    paint();
  };
  acts['convert-by'] = (b) => { draft.n = tidy(sizeOf(draft.r).n * Number(b.dataset.n)); paint(); };
  acts['convert-to'] = (b) => { draft.units = b.dataset.v; paint(); };
  acts['convert-reset'] = () => { draft.n = tidy(sizeOf(draft.r).n * usual(draft.r)); draft.units = 'original'; paint(); };
  forms.convert = () => {
    const { r, n } = draft, { [norm(r.name)]: was, ...rest } = keep.get('units', {});
    keep.set('units', draft.units === 'original' ? rest : { ...rest, [norm(r.name)]: draft.units });
    if (!person.guest() && n !== countOf(r)) save(r, scaleFor(r, n));
    $('#sheet').close(); refresh();
  };
  return { stepper, control, units, say, brief };
}
