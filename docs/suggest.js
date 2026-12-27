// Suggests dinners for the empty days, and moves a dinner to another day.
import { norm } from './vault.js';
import { dayName, gone } from './dates.js';
import { isFavourite } from './sidebar.js';

const DAY = 86400000;
const PARTS = ['dessert', 'side', 'spice'];
export const isWeekday = (day) => /^(mon|tue|wed|thu|fri)/.test(dayName(day));

// The dinners that could go on one day, best first. `names` is what every day holds, suggestions included.
export function rank({ recipes, days, names, row, season, also = [], now = Date.now(), luck = () => 0 }) {
  const taken = new Set([...names.filter((n, i) => n && i !== row), ...also].map(norm)), byName = new Map(recipes.map((r) => [norm(r.name), r]));
  const beside = [row - 1, row + 1].flatMap((i) => byName.get(norm(names[i]))?.types ?? []);
  const near = [row - 2, row + 2].flatMap((i) => byName.get(norm(names[i]))?.types ?? []);
  const score = (r) => {
    const since = r.madeAt ? (now - r.madeAt) / DAY : 120; // not made yet counts as a while ago
    let n = Math.min(since, 180) / 18;
    if (since < 21) n -= 40;
    if (r.season.length && !r.season.includes(season)) n -= 60;
    if (r.types.some((t) => beside.includes(t))) n -= 14;
    if (r.types.some((t) => near.includes(t))) n -= 3;
    if (isWeekday(days[row].day)) n -= r.minutes === null ? 4 : r.minutes <= 35 ? 0 : r.minutes <= 60 ? 5 : 25;
    if (isFavourite(r)) n += 3;
    return n + luck() * 4;
  };
  return recipes.filter((r) => !taken.has(norm(r.name)) && !r.types.some((t) => PARTS.includes(t)) && r.ingredients.trim())
    .map((r) => [score(r), r]).sort((a, b) => b[0] - a[0]).map(([, r]) => r);
}

export function fillDays(o) { // [{ row, day, name, seen }] for each empty day
  const names = o.days.map((d) => d.name), out = [];
  const empty = names.flatMap((n, row) => (n || gone(o.days[row]) ? [] : [row])); // weekdays first, so that the weekend does not use up the quick ones
  for (const row of empty.sort((a, b) => isWeekday(o.days[b].day) - isWeekday(o.days[a].day) || a - b)) {
    const d = o.days[row];
    const r = rank({ ...o, names, row })[0];
    if (r) names[row] = r.name;
    out.push({ row, day: d.day, name: r?.name ?? '', seen: r ? [r.name] : [] });
  }
  return out.sort((a, b) => a.row - b.row);
}

export function suggest({ $, esc, store, plan, planDay, recipes, recipe, node, time, made, link, fullDay, acts, sheet, toast, DEFAULTS, redrawPlan, nearby }) {
  let picks = [];
  const options = () => ({ recipes: recipes(), days: plan(), also: nearby(), season: DEFAULTS.season, luck: Math.random });
  const names = () => plan().map((d, i) => d.name || picks.find((p) => p.row === i)?.name || '');
  const head = (title) => `<div class="shut"><h2>${esc(title)}</h2><button class="btn" data-act="close">Close</button></div>`;
  const dinners = (n) => (n === 1 ? '1 dinner' : n + ' dinners');

  function body() {
    const n = picks.filter((p) => p.name).length;
    return `<p class="muted">Picked from recipes in season that you have not made lately, with quicker ones on weekdays.</p>
      <ul class="list">${picks.map((p, i) => {
    const r = p.name && recipe(p.name);
    return `<li class="offer">${node(r, r ? '' : 'empty')}<div><small>${esc(fullDay(p.day))}</small>${r ? `<b>${esc(r.name)}</b><small>${esc([time(r), made(r).toLowerCase()].filter(Boolean).join(', '))}</small>` : '<span class="muted">Stays empty</span>'}</div>
        <button class="btn" data-act="offer-swap" data-i="${i}" aria-label="${r ? 'Swap' : 'Suggest'}, ${esc(fullDay(p.day))}">${r ? 'Swap' : 'Suggest'}</button>${r ? `<button class="btn" data-act="offer-drop" data-i="${i}" aria-label="Leave ${esc(fullDay(p.day))} empty">Leave empty</button>` : ''}</li>`;
  }).join('')}</ul>
      <div class="foot"><button class="btn main" data-act="offer-take"${n ? '' : ' disabled'}>${n ? 'Plan ' + dinners(n) : 'Nothing to plan'}</button></div>`;
  }
  const draw = (focus) => { const el = $('#sheet [data-offer]'); if (!el) return; el.innerHTML = body(); $(focus, el)?.focus({ preventScroll: true }); };

  acts.offer = () => {
    picks = fillDays(options());
    sheet(picks.length ? `${head('Plan the empty days')}<div class="in stack" data-offer>${body()}</div>` : `${head('Plan the empty days')}<div class="in"><p>Every day has a dinner already.</p></div>`);
  };
  acts['offer-swap'] = (b) => {
    const p = picks[b.dataset.i], list = rank({ ...options(), names: names(), row: p.row });
    let next = list.find((r) => !p.seen.includes(r.name));
    if (!next) { p.seen = [p.name]; next = list.find((r) => r.name !== p.name); } // been through them all, so start again
    if (next) { p.name = next.name; p.seen.push(next.name); }
    draw(`[data-act=offer-swap][data-i="${b.dataset.i}"]`);
  };
  acts['offer-drop'] = (b) => { picks[b.dataset.i].name = ''; draw(`[data-act=offer-swap][data-i="${b.dataset.i}"]`); };
  acts['offer-take'] = () => {
    const days = plan(), take = picks.filter((p) => p.name && days[p.row]?.day === p.day && !days[p.row].name);
    const op = (p, from, to) => ({ doc: 'plan', do: 'plan', row: p.row, day: p.day, from, to, link: true });
    store.add(...take.map((p) => op(p, '', p.name)));
    $('#sheet').close(); redrawPlan();
    toast(dinners(take.length) + ' planned.', ['Undo', () => { // only the days that still hold what was suggested
      const back = take.filter((p) => norm(plan()[p.row]?.name) === norm(p.name));
      if (back.length) store.add(...back.map((p) => op(p, p.name, '')));
      redrawPlan();
    }], 10000);
  };

  // ---------- moving ----------

  acts.move = (b) => {
    const row = Number(b.dataset.row), days = plan();
    sheet(`${head(`Move ${days[row].name}`)}<div class="in"><p class="muted">Now on ${esc(fullDay(days[row].day))}.</p><ul class="list">${days.map((d, i) => (i === row ? '' : `<li><button class="pick" data-act="move-to" data-row="${row}" data-to="${i}">${node(recipe(d.name), d.name ? '' : 'empty')}<b>${esc(fullDay(d.day))}</b><span class="sub">${esc(d.name ? `Swap with ${d.name}` : 'Nothing planned')}</span></button></li>`)).join('')}</ul></div>`, '', () => redrawPlan());
  };
  acts['move-to'] = (b) => {
    const row = Number(b.dataset.row), row2 = Number(b.dataset.to), days = plan(), a = days[row], z = days[row2];
    const swap = (from, to) => store.add({ doc: 'plan', do: 'swap', row, day: a.day, from, row2, day2: z.day, to, fromLink: !!recipe(from), toLink: !!recipe(to) });
    swap(a.name, z.name);
    $('#sheet').close(); redrawPlan(row2);
    toast(z.name ? `${a.name} and ${z.name} swapped.` : `${a.name} moved to ${fullDay(z.day)}.`, ['Undo', () => { swap(z.name, a.name); redrawPlan(row); }], 8000);
  };
}
