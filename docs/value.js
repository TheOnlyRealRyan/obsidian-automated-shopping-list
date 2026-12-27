// The Best value section of Analytics: which dinners give the most protein for the money. Both figures are for one serving,
// from macros.js and costs.js, so a price or an ingredient that changes there changes the order here.
import { isDinner } from './weights.js';

// [{ r, protein, cost, n: grams of protein for R10, own }], the best first. A recipe without servings has neither figure for one person
export const leaders = (recipes, { macros, each }) => recipes.filter(isDinner).flatMap((r) => {
  const v = macros(r), c = each(r);
  return v?.protein && c?.n ? [{ r, protein: v.protein, cost: c.n, n: (v.protein / c.n) * 10, own: !!v.own, paid: c.own }] : [];
}).sort((a, b) => b.n - a.n || b.protein - a.protein);

const FIRST = 10;
export function value({ $, esc, cap, recipes, link, node, food, price, DEFAULTS, acts, refresh }) {
  let season = '', more = false;
  acts['value-more'] = () => { more = !more; refresh(); };
  acts['value-season'] = (b) => { season = b.dataset.v; more = false; refresh(); };

  function html() {
    const all = recipes().filter(isDinner), pool = season ? all.filter((r) => r.season.includes(season)) : all, list = leaders(pool, { macros: food.serving, each: price.each }), shown = more ? list : list.slice(0, FIRST), left = pool.length - list.length;
    const seg = `<div class="seg" role="group" aria-label="Season">${[['', 'All'], [DEFAULTS.season, cap(DEFAULTS.season)]].map(([v, label]) => `<button data-act="value-season" data-v="${v}" aria-pressed="${season === v}">${label}</button>`).join('')}</div>`;
    const row = (x, i) => `<li><span class="place">${i + 1}</span><div><a href="${esc(link(x.r.name))}">${node(x.r)}<b>${esc(x.r.name)}</b></a><small>${x.own ? '' : '~'}${Math.round(x.protein)} g protein for ${x.paid ? '' : '~'}${price.rand(x.cost)} a serving</small><i aria-hidden="true"><b style="width:${(x.n / list[0].n) * 100}%"></b></i></div><strong>${x.n.toFixed(1)} g</strong></li>`;
    return `<div class="cards"><section class="card full"><header><div><h2>Protein per rand</h2><p>Grams of protein for every R10, for one serving</p></div>${seg}</header>
      ${list.length ? `<ol class="leaders">${shown.map(row).join('')}</ol>${list.length > FIRST ? `<button class="btn" data-act="value-more">${more ? 'Show the top 10' : `Show all ${list.length}`}</button>` : ''}` : '<p class="nothing">No dinner here has both a cost and macros for one serving.</p>'}
      ${left ? `<p class="rest">${left === 1 ? '1 dinner is' : left + ' dinners are'} left out, because the cost or the macros for one serving are not known.</p>` : ''}</section></div>`;
  }
  return { id: 'value', label: 'Best value', quiet: true, plain: true, html };
}
