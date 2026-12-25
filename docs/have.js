// "What can I make": ranks the recipes by how many of their main ingredients are in the kitchen.
// Names go through the shopping list's own reader, so "2 cloves garlic" and "garlic" are the same thing here too.
import { norm } from './vault.js';
import { lib } from './vault-scripts.js';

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

export function have({ $, esc, keep, recipes, node, time, link, acts, forms, pages, refresh, PARTS }) {
  let mine = keep.get('have', []), from = null, list = [], names = [];
  const save = (next) => { mine = next; keep.set('have', mine); refresh(); };

  function read() { // once for each version of the recipes
    if (from === recipes()) return;
    from = recipes();
    list = from.filter((r) => !r.types.some((t) => PARTS.includes(t))).map((r) => ({ r, items: mainOf(r) }));
    const count = new Map();
    for (const { items } of list) for (const i of items) count.set(i, (count.get(i) ?? 0) + 1);
    names = [...count].sort((a, b) => b[1] - a[1]).map(([n]) => n);
  }

  const chips = () => mine.map((n) => `<button type="button" class="chip" aria-pressed="true" data-act="have-off" data-item="${esc(n)}" aria-label="Remove ${esc(n)}">${esc(n)} <span aria-hidden="true">×</span></button>`).join('') + (mine.length > 1 ? '<button type="button" class="link" data-act="have-none">Remove all</button>' : '');
  function offers() { // the most used ones, or those that match what is being typed
    read();
    const typed = norm($('[data-have]')?.value.split(',').pop());
    const left = names.filter((n) => !mine.some((h) => covers(h, n)) && (!typed || n.split(' ').some((w) => w.startsWith(typed)) || n.startsWith(typed)));
    return left.slice(0, 8).map((n) => `<button type="button" class="chip" data-act="have-on" data-item="${esc(n)}">${esc(n)}</button>`).join('');
  }
  function results() {
    read();
    if (!mine.length) return '<p class="muted">Add what is in the fridge and the recipes that use it show up here.</p>';
    const out = rankByHave(list, mine);
    if (!out.length) return '<p class="muted">No recipe uses these. Try a plainer name, such as chicken or rice.</p>';
    return `<p class="count">${out.length === 1 ? '1 recipe uses' : out.length + ' recipes use'} what you have</p><ul class="list">${out.slice(0, 40).map((x) => `<li><a class="pick" href="${esc(link(x.r.name))}">${node(x.r)}<b>${esc(x.r.name)}</b><span class="end">${x.got} of ${x.total}</span><span class="sub">${esc([time(x.r), x.missing.length ? 'missing ' + x.missing.join(', ') : 'you have everything'].filter(Boolean).join(', '))}</span></a></li>`).join('')}</ul>`;
  }

  const add = (typed) => {
    const found = typed.split(/[,\n]/).flatMap((t) => itemsIn(t).length ? itemsIn(t) : []);
    save([...new Set([...mine, ...found])]);
  };
  pages.have = {
    title: 'What can I make',
    html: () => `<div class="pad"><h1>What can I make</h1><p class="muted" style="margin:6px 0 16px">Salt, pepper, oil, flour, sugar and dried spices are taken as given.</p>
      <form data-form="have" class="add"><input type="search" data-have aria-label="Ingredients you have" placeholder="Ingredients you have, such as chicken, rice" autocomplete="off" autocapitalize="none" enterkeyhint="done"><button class="btn">Add</button></form>
      <div class="row" data-part="mine" style="margin:12px 0">${chips()}</div><div class="line scroll" data-part="offers" role="group" aria-label="Suggestions">${offers()}</div><div data-part="makes" style="margin-top:18px">${results()}</div></div>`,
    parts: { mine: chips, offers, makes: results },
  };
  forms.have = () => { const i = $('[data-have]'), t = i.value; i.value = ''; add(t); };
  acts['have-on'] = (b) => { const i = $('[data-have]'); i.value = ''; add(b.dataset.item); if (matchMedia('(hover: hover)').matches) i.focus(); };
  acts['have-off'] = (b) => save(mine.filter((n) => n !== b.dataset.item));
  acts['have-none'] = () => save([]);
  document.addEventListener('input', (e) => { if (e.target.dataset.have !== undefined) refresh(); });
}
