// The recipe check: the dinners that were planned but not cooked (missed.js), and which recipes have no season, time, servings or ingredients, with a quick way to fill each one in.
import { filters } from './vault-scripts.js';
import { ANY_SEASON, PARTS, SEASONS, norm } from './vault.js';

const CHECKS = {
  season: ['No season', (r) => r.season.length || r.types.some((t) => ANY_SEASON.includes(t))],
  time: ['No time', (r) => r.minutes !== null], // a time that cannot be read counts as none, because the planner cannot use it
  servings: ['No servings', (r) => r.servings],
  ingredients: ['No ingredients', (r) => r.ingredients.trim()],
};
export const gapsOf = (r) => Object.keys(CHECKS).filter((k) => !CHECKS[k][1](r));

// The recipes with a gap, dinners first, and those missing most first
export const unhealthy = (recipes) => recipes.map((r) => ({ r, gaps: gapsOf(r) })).filter((x) => x.gaps.length)
  .sort((a, b) => a.r.types.some((t) => PARTS.includes(t)) - b.r.types.some((t) => PARTS.includes(t)) || b.gaps.length - a.gaps.length || a.r.name.localeCompare(b.r.name));

export function check({ $, esc, cap, store, recipes, recipe, recipeDoc, node, link, acts, forms, sheet, toast, refresh, missed }) {
  let only = '';
  const save = (name, fields) => store.add({ doc: recipeDoc(name), do: 'edit', fields });
  const list = () => unhealthy(recipes()).filter((x) => !only || x.gaps.includes(only));
  const word = (r, k) => (k === 'time' && r.time ? `the time “${r.time}” cannot be read` : CHECKS[k][0].toLowerCase());

  function html() {
    const all = unhealthy(recipes()), total = recipes().length;
    if (only && !all.some((x) => x.gaps.includes(only))) only = ''; // the last one was just filled in
    if (!all.length) return `<p>All ${total} recipes have a season, a time, servings and ingredients.</p>`;
    const chip = (k, label, n) => (n ? `<button type="button" class="chip" data-act="check-only" data-k="${k}" aria-pressed="${only === k}">${label} (${n})</button>` : '');
    return `<p class="count">${total - all.length} of ${total} recipes are complete</p>
      <div class="row" role="group" aria-label="Show" style="margin:10px 0 8px">${chip('', 'All', all.length)}${Object.entries(CHECKS).map(([k, [label]]) => chip(k, label, all.filter((x) => x.gaps.includes(k)).length)).join('')}</div>
      <ul class="list">${list().map(({ r, gaps }) => `<li class="gap">${node(r)}<div><a href="${esc(link(r.name))}">${esc(r.name)}</a><small>${esc(cap(gaps.map((k) => word(r, k)).join(', ')))}</small></div>
        <div class="row">${gaps.includes('season') ? SEASONS.map((s) => `<button class="btn" data-act="check-season" data-name="${esc(r.name)}" data-season="${s}" aria-label="${cap(s)}: ${esc(r.name)}">${cap(s)}</button>`).join('') : ''}${gaps.join() === 'season' ? '' : `<button class="btn" data-act="check-fix" data-name="${esc(r.name)}" aria-label="Fill in ${esc(r.name)}">Fill in</button>`}</div></li>`).join('')}</ul>`;
  }

  acts['check-only'] = (b) => { only = b.dataset.k; refresh(); };
  acts['check-season'] = (b) => {
    const { name, season } = b.dataset;
    save(name, { season: [season] });
    toast(`${name} is a ${season} recipe now.`, ['Undo', () => save(name, { season: [] })], 8000);
  };

  // ---------- filling in one recipe, and on to the next ----------

  function fix(r) {
    const gaps = gapsOf(r), after = next(r.name);
    const field = {
      season: () => `<fieldset><legend>Season</legend><div class="row" style="gap:4px 20px">${SEASONS.map((s) => `<label class="check"><input type="checkbox" name="season" value="${s}"><span>${cap(s)}</span></label>`).join('')}</div></fieldset>`,
      time: () => `<label><span>Total time</span><input class="field" name="time" value="${esc(r.time)}" placeholder="1 h 30 min" autocomplete="off"></label>`,
      servings: () => '<label><span>Servings</span><input class="field" name="servings" placeholder="4" autocomplete="off"></label>',
      ingredients: () => '<label><span>Ingredients</span><small>One per line, amount first, such as “500 g beef mince”.</small><textarea class="field" name="ingredients" rows="8"></textarea></label>',
    };
    let host = ''; try { host = new URL(r.source).hostname.replace(/^www\./, ''); } catch { /* not a link */ }
    sheet(`<div class="shut"><h2>${esc(r.name)}</h2><button class="btn" data-act="close">Close</button></div><div class="in"><form data-form="check" data-name="${esc(r.name)}" novalidate>
      ${host ? `<p><a href="${esc(r.source)}" target="_blank" rel="noopener">Look it up on ${esc(host)}</a></p>` : ''}${gaps.map((k) => field[k]()).join('')}<p class="problem" role="alert"></p>
      <div class="row"><button class="btn main">${after ? 'Save and next' : 'Save'}</button>${after ? `<button type="button" class="btn" data-act="check-fix" data-name="${esc(after.name)}">Skip</button>` : ''}</div></form></div>`);
    $('#sheet .field, #sheet form input')?.focus();
  }
  function next(name) { // the one after this in the list as it is shown
    const all = list(), at = all.findIndex((x) => norm(x.r.name) === norm(name));
    return all[at + 1]?.r;
  }
  acts['check-fix'] = (b) => { const r = recipe(b.dataset.name); if (r) fix(r); };
  forms.check = (f, d, say) => {
    const name = f.dataset.name, after = next(name), fields = {};
    if (d.getAll('season').length) fields.season = d.getAll('season');
    for (const k of ['time', 'servings', 'ingredients']) {
      const v = String(d.get(k) ?? '').replace(/\r\n/g, '\n').trim();
      if (v && v !== recipe(name)?.[k]) fields[k] = v;
    }
    if (!Object.keys(fields).length) return say('Fill in at least one, or skip this recipe.');
    if (fields.time && filters.minutes(fields.time) === null) { $('#sheet [name=time]').focus(); return say('This time cannot be read. Write it like 45 min or 1 h 30 min.'); }
    save(name, fields);
    if (after) fix(recipe(after.name)); else $('#sheet').close();
    toast(`${name} saved.`);
  };

  const intro = '<p class="muted" style="margin-bottom:14px">Suggestions, filters and the shopping list work from these details. What you fill in goes into the recipe’s note.</p>';
  return { id: 'check', label: 'Recipe check', html: () => missed.html() + intro + html() }; // a section of Analytics
}
