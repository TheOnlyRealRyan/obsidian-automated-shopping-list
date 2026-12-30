// "What fits tonight" on the Dinner page of the Macros tab: the dinners in season, ordered by how well one serving fits what
// is left of today's targets after breakfast, lunch and snacks (goals.js). It only shows them; the plan changes when someone plans one.
import { fit, isDinner } from './weights.js';
import { norm } from './vault.js';
import { iso } from './dates.js';

// [{ r, v, fit }], the best first. With an equal fit a favourite goes ahead
export const fitting = (recipes, { left, season, macros }) => recipes.filter((r) => isDinner(r) && (!r.season.length || r.season.includes(season)))
  .map((r) => { const v = macros(r); return { r, v, fit: fit(v, left) }; }).filter((x) => x.fit !== null).sort((a, b) => b.fit + (b.r.liked ? .03 : 0) - a.fit - (a.r.liked ? .03 : 0));

const UNIT = { kcal: ' kcal', protein: ' g protein', carbs: ' g carbs', fat: ' g fat' }, KEYS = Object.keys(UNIT);
export function verdict(v, left) { // what matters after eating it: over or under the kcal, and whether the protein is reached
  const say = [], known = (k) => left[k] !== null && left[k] !== undefined && v[k] !== null && v[k] !== undefined;
  if (known('kcal')) { const n = Math.round(left.kcal - v.kcal); say.push(Math.abs(n) < 50 ? 'right on your kcal' : `${Math.abs(n)} kcal ${n > 0 ? 'to spare' : 'over'}`); }
  if (known('protein')) { const n = Math.round(left.protein - v.protein); say.push(n <= 0 ? 'reaches your protein' : `${n} g protein short`); }
  return say.join(', ');
}

export function fits({ prefs, esc, cap, recipes, link, node, food, goal, when, shared, acts, refresh, DEFAULTS }) {
  let more = false;
  acts['fits-more'] = () => { more = !more; refresh(); };
  shared.fits = () => {
    const today = iso(new Date()), left = goal.left(today), title = '<h2>What fits tonight</h2>';
    if (!left) return `<section class="fits">${title}<p class="muted">Set your daily targets, and the dinners that fit what is left of today show here.</p><button class="btn" data-act="goals">Set targets</button></section>`;
    const set = KEYS.filter((k) => left[k] !== null), open = set.filter((k) => left[k] > 0), over = set.filter((k) => left[k] <= 0);
    const all = fitting(recipes().filter(prefs.fits), { left, season: DEFAULTS.season, macros: food.serving }), planned = norm(when.days(0).find((d) => d.date === today)?.name);
    const row = ({ r, v }) => `<li><div><a href="${esc(link(r.name))}">${node(r)}<b>${esc(r.name)}</b></a><small>${v.own ? '' : '~'}${Math.round(v.kcal)} kcal, ${Math.round(v.protein ?? 0)} g protein${norm(r.name) === planned ? ', <b>on the plan for tonight</b>' : ''}</small><small class="why">${esc(cap(verdict(v, left)))}</small>${prefs.badge(r)}</div>${norm(r.name) === planned ? '' : `<button class="btn" data-act="planit" data-name="${esc(r.name)}" aria-label="Plan ${esc(r.name)}">Plan it</button>`}</li>`;
    return `<section class="fits">${title}<p class="muted">${open.length ? `Left for dinner: ${open.map((k) => Math.round(left[k]) + UNIT[k]).join(', ')}.` : ''}${over.length ? ` Already used up: ${over.map((k) => (k === 'kcal' ? k : UNIT[k].slice(3))).join(', ')}.` : ''}</p>
      ${all.length ? `<ol>${all.slice(0, more ? 20 : 5).map(row).join('')}</ol>${all.length > 5 ? `<button class="btn" data-act="fits-more">${more ? 'Show fewer' : 'Show more'}</button>` : ''}` : '<p class="muted">No dinner in season has macros for one serving.</p>'}</section>`;
  };
}
