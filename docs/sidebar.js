// The sidebar: the menu between the pages, docked on a wide screen and a drawer on a narrow one. Also the groups of recipes
// that links, the search and Analytics open: favourites, a type, a cuisine, a tag.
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

export function sidebar({ $, esc, keep, acts, shared, refresh, pages }) { // pages: () => [{ href, label, icon, on }]
  const dock = matchMedia('(min-width: 1150px)');
  const side = $('#side'), drawer = $('#drawer');
  shared.side = () => `<nav class="menu" aria-label="Pages">${pages().map((p) => `<a href="${p.href}"${p.on ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${p.icon}</svg>${esc(p.label)}</a>`).join('')}</nav>`;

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
  drawer.addEventListener('click', (e) => { if (e.target === drawer || e.target.closest('a')) drawer.close(); });
  drawer.addEventListener('close', () => { drawer.innerHTML = ''; });

  return { show, close: () => { if (drawer.open) drawer.close(); } };
}
