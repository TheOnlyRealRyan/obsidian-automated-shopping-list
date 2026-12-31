// The sidebar: the menu between the pages, docked on a wide screen and a drawer on a narrow one. Also the window to browse
// the recipes, with the favourites, the recipes in groups, and the ideas.
import { SEASONS, TYPES, norm, ownTags } from './vault.js';

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const isFavourite = (r) => !!r.liked; // by whoever uses this device, see recipes() in app.js

const DAY = 86400000;
const TIMES = [['30', '30 min or less'], ['60', '30 min to 1 hour'], ['more', 'Over 1 hour'], ['', 'No time given']];
const AGES = [['14', 'In the last 2 weeks'], ['60', '2 weeks to 2 months ago'], ['more', 'Over 2 months ago'], ['', 'Not made yet']];
const step = (n, a, b) => (n === null ? '' : n <= a ? String(a) : n <= b ? String(b) : 'more');
const fixed = (list, none) => [...list.map((t) => [t, cap(t)]), ['', none]];
const WAYS = { // label, the groups a recipe is in, and the order and names of the groups (or what to call the one for none)
  type: ['Type', (r) => r.types, fixed(TYPES, 'No type')],
  season: ['Season', (r) => r.season, fixed(SEASONS, 'No season')],
  cuisine: ['Cuisine', (r) => [r.cuisine], 'No cuisine'],
  time: ['Total time', (r) => [step(r.minutes, 30, 60)], TIMES],
  made: ['Last made', (r, now) => [step(r.madeAt && Math.max(0, (now - r.madeAt) / DAY), 14, 60)], AGES],
  tag: ['Tag', (r) => ownTags(r.tags)],
};

export function groupsBy(recipes, by, now = Date.now()) { // [{ id, label, list }] without the empty ones
  const [, of, names] = WAYS[by], found = new Map(Array.isArray(names) ? names.map(([k, label]) => [k, { label, list: [] }]) : []);
  for (const r of recipes) {
    const keys = of(r, now);
    for (const k of keys.length || by === 'tag' ? keys : ['']) {
      const key = norm(k);
      if (!found.has(key)) found.set(key, { label: k || names, list: [] });
      found.get(key).list.push(r);
    }
  }
  const out = [...found].map(([key, g]) => ({ id: by + ':' + key, key, ...g })).filter((g) => g.list.length);
  return Array.isArray(names) ? out : out.sort((a, b) => !a.key - !b.key || a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }));
}

export function groupOf(recipes, id) { // a group by its id, "type:beef" or "favourites"
  if (id === 'favourites') return { id, label: 'Favourites', list: recipes.filter(isFavourite) };
  const by = String(id).split(':')[0];
  return (WAYS[by] && groupsBy(recipes, by).find((g) => g.id === id)) || null;
}
export const groupLink = (id) => '#/recipes/' + encodeURIComponent(id);

const CHEVRON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';

export function sidebar({ $, esc, keep, person, recipes, recipe, node, link, acts, shared, ideas, refresh, sheet, pages }) { // pages: () => [{ href, label, icon, on }]
  const dock = matchMedia('(min-width: 1150px)');
  const side = $('#side'), drawer = $('#drawer');
  let opened = new Set(keep.get('folds', ['favourites', 'ideas'])), by = keep.get('by', 'type');
  if (!WAYS[by]) by = 'type';

  const here = () => { try { return decodeURIComponent(location.hash); } catch { return location.hash; } };
  const fold = (id, label, count, body, href) => {
    const on = opened.has(id);
    return `<div class="fold"><button data-act="fold" data-id="${esc(id)}" aria-expanded="${on}" aria-label="${on ? 'Fold' : 'Unfold'} ${esc(label)}">${CHEVRON}</button>${href ? `<a href="${esc(href)}"${here() === decodeURIComponent(href) ? ' aria-current="page"' : ''}>${esc(label)}</a>` : `<span class="grow">${esc(label)}</span>`}<span class="count">${count}</span></div>${on ? body() : ''}`;
  };
  const files = (list) => `<ul>${list.map((r) => `<li><a href="${esc(link(r.name))}"${here() === '#/recipe/' + r.name ? ' aria-current="page"' : ''}>${node(r)}<span>${esc(r.name)}</span></a></li>`).join('')}</ul>`;

  let drawn = { was: [] };
  function html() {
    const all = recipes(), list = ideas(), was = [all, list, by, opened, location.hash];
    if (was.every((x, i) => x === drawn.was[i])) return drawn.html;
    const favourites = all.filter(isFavourite), groups = groupsBy(all, by);
    drawn = { was, html: `${person.guest() ? '' : `<section>${fold('favourites', 'Favourites', favourites.length, () => (favourites.length ? files(favourites) : '<p class="muted">Star a recipe and it shows up here.</p>'), groupLink('favourites'))}</section>`}
      <section><div class="by"><h2>Recipes</h2><label><span>by</span><select class="field" data-by aria-label="Group recipes by">${Object.entries(WAYS).map(([k, [label]]) => `<option value="${k}"${k === by ? ' selected' : ''}>${label.toLowerCase()}</option>`).join('')}</select></label></div>
      ${groups.map((g) => fold(g.id, g.label, g.list.length, () => files(g.list), groupLink(g.id))).join('') || '<p class="muted">Tags you add to a recipe show up here.</p>'}</section>
      <section>${fold('ideas', 'Ideas to try', list.length, () => `${list.length ? `<ul>${list.map((i, n) => `<li><button data-act="idea" data-n="${n}">${node(null, 'empty')}<span>${esc(i.name)}</span></button></li>`).join('')}</ul>` : ''}<button class="link" data-act="idea-new">Add idea</button>`)}</section>` };
    return drawn.html;
  }
  shared.browse = html;
  shared.side = () => `<nav class="menu" aria-label="Pages">${pages().map((p) => `<a href="${p.href}"${p.on ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${p.icon}</svg>${esc(p.label)}</a>`).join('')}</nav>`;
  acts.browse = () => sheet(`<div class="shut"><h2>Browse recipes</h2><button class="btn" data-act="close">Close</button></div><div class="in"><div class="files" data-part="browse">${html()}</div></div>`);
  $('#sheet').addEventListener('click', (e) => { if (e.target.closest('.files a')) $('#sheet').close(); });

  function show() { // after a page change or when the window changes size
    const docked = dock.matches && keep.get('side', true);
    document.body.classList.toggle('docked', docked);
    if (dock.matches && drawer.open) drawer.close();
    side.hidden = !docked;
    if (docked && !side.firstChild) side.innerHTML = '<div class="head">Dinners</div><div data-part="side"></div>';
    if (!docked) side.innerHTML = '';
    const b = $('[data-act=side]'), text = docked ? 'Hide menu' : 'Show menu';
    if (b) { b.setAttribute('aria-expanded', docked); b.ariaLabel = b.title = text; }
  }
  dock.addEventListener('change', () => { if (!document.body.classList.contains('out')) { show(); refresh(); } });

  acts.side = () => {
    if (dock.matches) { keep.set('side', !keep.get('side', true)); show(); } else {
      drawer.innerHTML = '<div class="head">Dinners<button class="btn" data-act="side-shut">Close</button></div><div data-part="side"></div>';
      drawer.showModal();
    }
    refresh();
  };
  acts['side-shut'] = () => drawer.close();
  acts.fold = (b) => { opened = new Set(opened); if (!opened.delete(b.dataset.id)) opened.add(b.dataset.id); keep.set('folds', [...opened]); refresh(); };
  drawer.addEventListener('click', (e) => { if (e.target === drawer || e.target.closest('a')) drawer.close(); });
  drawer.addEventListener('close', () => { drawer.innerHTML = ''; });
  document.addEventListener('change', (e) => { if (e.target.dataset.by === undefined) return; by = e.target.value; keep.set('by', by); refresh(); $('dialog[open] [data-by]')?.focus(); });

  return { show, close: () => { if (drawer.open) drawer.close(); } };
}
