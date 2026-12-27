// Suggests dinners for the empty days, and moves a dinner to another day.
import { PARTS, norm, readKitchen } from './vault.js';
import { dayName, gone } from './dates.js';
import { isFavourite } from './sidebar.js';
import { covers, mainOf } from './have.js';
import { DISH } from './match.js';

const DAY = 86400000;
export const isWeekday = (day) => /^(mon|tue|wed|thu|fri)/.test(dayName(day));

// What makes a dinner cheap to add to the week: ingredients in the kitchen that no other planned dinner uses yet, and
// ingredients another planned dinner needs too. The rarer an ingredient is among the recipes, the more it counts, so
// celery says something and onion hardly does. Returns r -> { mine: [items], shared: [{ item, name }], worth }
export function thrift({ recipes, names, row, kitchen = [] }) {
  const uses = new Map(), byName = new Map(recipes.map((r) => [norm(r.name), r]));
  for (const r of recipes) for (const i of mainOf(r)) uses.set(i, (uses.get(i) ?? 0) + 1);
  const weight = (i) => (recipes.length > 1 ? 1 - Math.log(uses.get(i) ?? 1) / Math.log(recipes.length) : 0);
  const others = names.flatMap((n, i) => (n && i !== row && byName.get(norm(n))) || []), needed = new Map();
  for (const o of others) for (const i of mainOf(o)) if (!needed.has(i)) needed.set(i, o.name);
  const spare = kitchen.filter((h) => ![...needed.keys()].some((i) => covers(h, i)));
  const sum = (items) => items.reduce((n, i) => n + weight(i), 0), rare = (a, b) => weight(b) - weight(a);
  return (r) => {
    const items = mainOf(r), mine = items.filter((i) => spare.some((h) => covers(h, i))).sort(rare);
    const both = items.filter((i) => needed.has(i) && needed.get(i) !== r.name).sort(rare);
    return { mine, shared: both.map((item) => ({ item, name: needed.get(item) })), worth: Math.min(sum(mine) * 6, 15) + Math.min(sum(both) * 4, 10) };
  };
}

// The dinners that could go on one day, best first. `names` is what every day holds, suggestions included.
export function rank({ recipes, days, names, row, season, also = [], now = Date.now(), luck = () => 0, kitchen = [] }) {
  const saves = thrift({ recipes, names, row, kitchen });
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
    return n + saves(r).worth + luck() * 4;
  };
  return recipes.filter((r) => !taken.has(norm(r.name)) && !r.types.some((t) => PARTS.includes(t)) && r.ingredients.trim())
    .map((r) => [score(r), r]).sort((a, b) => b[0] - a[0]).map(([, r]) => r);
}

const shortlist = (list) => list.slice(0, 12).map((r) => r.name);

export function fillDays(o) { // [{ row, day, name, seen, among }] for each empty day. among: the best ones for it, the pick first
  const names = o.days.map((d) => d.name), out = [];
  const empty = names.flatMap((n, row) => (n || gone(o.days[row]) ? [] : [row])); // weekdays first, so that the weekend does not use up the quick ones
  for (const row of empty.sort((a, b) => isWeekday(o.days[b].day) - isWeekday(o.days[a].day) || a - b)) {
    const d = o.days[row];
    const list = rank({ ...o, names, row }), r = list[0];
    if (r) names[row] = r.name;
    out.push({ row, day: d.day, name: r?.name ?? '', seen: r ? [r.name] : [], among: shortlist(list) });
  }
  return out.sort((a, b) => a.row - b.row);
}

export function suggest({ $, esc, store, plan, planDay, recipes, recipe, node, time, made, link, fullDay, acts, sheet, toast, DEFAULTS, redrawPlan, nearby, picture, meal }) {
  let picks = [];
  const options = () => ({ recipes: recipes(), days: plan(), also: nearby(), season: DEFAULTS.season, luck: Math.random, kitchen: readKitchen(store.view().kitchen) });
  const names = () => plan().map((d, i) => d.name || picks.find((p) => p.row === i)?.name || '');
  const head = (title) => `<div class="shut"><h2>${esc(title)}</h2><button class="btn" data-act="close">Close</button></div>`;
  const dinners = (n) => (n === 1 ? '1 dinner' : n + ' dinners');

  const and = (list) => (list.length > 1 ? list.slice(0, -1).join(', ') + ' and ' + list.at(-1) : list[0]);
  function why(r, p) { // what counted most for this one
    const { mine, shared } = thrift({ ...options(), names: names(), row: p.row })(r);
    if (mine.length) return 'Uses your ' + and(mine.slice(0, 2));
    if (shared.length) { // the day says it shorter than the name of its dinner
      const other = names().findIndex((n) => norm(n) === norm(shared[0].name));
      return `Shares ${shared[0].item} with ${other < 0 ? shared[0].name : fullDay(plan()[other].day) + '’s dinner'}`;
    }
    if (isFavourite(r)) return 'One of your favourites';
    if (isWeekday(p.day) && r.minutes !== null && r.minutes <= 35) return 'Quick for a weekday';
    return made(r);
  }

  const SWAP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14.3-4M4 4v4h4M4 13a8 8 0 0 0 14.3 4M20 20v-4h-4"/></svg>', DROP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  function rowHtml(p, i) {
    const r = p.name && recipe(p.name), day = esc(fullDay(p.day));
    if (!r) return `<div class="pic"></div><div class="what"><small>${day}</small><span class="muted">Left empty</span></div><div class="acts"><button class="btn" data-act="offer-swap" data-i="${i}" aria-label="Suggest a dinner for ${day}">Suggest</button></div>`;
    return `<div class="pic" data-peek="${esc(r.name)}"${r.types[0] ? ` style="--c:var(--${r.types[0]})"` : ''}>${DISH}</div><div class="what"><small>${day}${time(r) ? `<span class="long">, ${esc(time(r))}</span>` : ''}</small><b>${esc(r.name)}</b><small class="why">${esc(why(r, p))}</small></div>
      <div class="acts"><button class="icon" data-act="offer-swap" data-i="${i}" title="Swap" aria-label="Swap ${esc(r.name)}, ${day}">${SWAP}</button><button class="icon" data-act="offer-drop" data-i="${i}" title="Leave empty" aria-label="Leave ${day} empty">${DROP}</button></div>`;
  }
  const rowOf = (i) => $(`#sheet .auto [data-pick="${i}"]`);
  function drawRow(i) { // one row, and what it changes for the others
    const p = picks[i], el = rowOf(i), r = p.name && recipe(p.name);
    if (!el) return;
    el.innerHTML = rowHtml(p, i);
    if (r?.image) picture(r.image).then((src) => { if (src && p.name === r.name && el.isConnected) { const img = new Image(); img.alt = ''; img.src = src; $('.pic', el).append(img); } });
    picks.forEach((x, k) => { const line = k !== i && x.name && rowOf(k)?.querySelector('.why'); if (line) line.textContent = why(recipe(x.name), x); });
    drawFoot();
  }
  function drawFoot() {
    const b = $('#sheet [data-act=offer-take]'), n = picks.filter((p) => p.name).length;
    if (!b) return;
    b.disabled = !n || spins.size > 0;
    b.textContent = spins.size > 1 || (spins.size && picks.length === 1) ? 'Picking' : n ? 'Plan ' + dinners(n) : 'Nothing to plan';
  }

  // ---------- the picking, shown: the best dinners for a day run past, and the winner locks in ----------

  const spins = new Map(); // row number -> what ends its run at once
  const finish = () => { for (const end of [...spins.values()]) end(); };
  function run(i, ms) {
    const el = rowOf(i), p = picks[i], name = el && $('b', el);
    spins.get(i)?.();
    if (!name || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const others = p.among.filter((n) => n !== p.name), length = others.length ? Math.round(ms / 75) : 0;
    const list = [...Array.from({ length }, (_, k) => others[k % others.length]), p.name], reel = document.createElement('div'), strip = document.createElement('div');
    reel.className = 'reel'; reel.setAttribute('aria-hidden', 'true'); reel.style.top = name.offsetTop + 'px'; reel.append(strip);
    strip.replaceChildren(...list.map((n) => { const s = document.createElement('span'); s.textContent = n; return s; }));
    $('.what', el).append(reel); el.classList.add('picking');
    const turn = strip.animate([{ transform: 'none' }, { transform: `translateY(${-100 * (list.length - 1) / list.length}%)` }], { duration: ms, easing: 'cubic-bezier(.2, .6, .25, 1)', fill: 'forwards' });
    const end = () => {
      if (spins.get(i) !== end) return;
      spins.delete(i); clearTimeout(timer); turn.cancel(); reel.remove();
      el.classList.remove('picking'); el.classList.add('picked'); setTimeout(() => el.classList.remove('picked'), 700);
      drawFoot();
    };
    const timer = setTimeout(end, ms + 400); // in case the browser holds it back, as in a tab in the background
    spins.set(i, end); turn.finished.then(end, () => {});
  }

  acts.offer = () => {
    finish(); picks = fillDays(options());
    const none = plan().length ? 'Every day has a dinner already.' : 'There is no plan to fill.';
    if (!picks.length) return sheet(`${head('Auto suggest')}<div class="in"><p>${none}</p></div>`);
    sheet(`${head('Auto suggest')}<div class="in auto"><ul class="list">${picks.map((_, i) => `<li data-pick="${i}"></li>`).join('')}</ul><div class="foot"><button class="btn main" data-act="offer-take"></button></div></div>`, '', finish);
    picks.forEach((_, i) => drawRow(i));
    picks.forEach((_, i) => run(i, 750 + i * 260)); // one day after the other
    drawFoot();
    $('#sheet .auto').addEventListener('click', (e) => { if (!e.target.closest('button')) finish(); }); // a tap skips it
  };
  acts['offer-swap'] = (b) => {
    const i = Number(b.dataset.i), p = picks[i], list = rank({ ...options(), names: names(), row: p.row });
    let next = list.find((r) => !p.seen.includes(r.name));
    if (!next) { p.seen = [p.name]; next = list.find((r) => r.name !== p.name); } // been through them all, so start again
    if (next) { p.name = next.name; p.seen.push(next.name); p.among = shortlist(list); }
    spins.get(i)?.(); drawRow(i); run(i, 600); drawFoot();
    $('[data-act=offer-swap]', rowOf(i))?.focus({ preventScroll: true });
  };
  acts['offer-drop'] = (b) => { const i = Number(b.dataset.i); picks[i].name = ''; drawRow(i); $('[data-act=offer-swap]', rowOf(i))?.focus({ preventScroll: true }); };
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
    const row = Number(b.dataset.row), row2 = Number(b.dataset.to), days = plan(), a = days[row], z = days[row2], along = meal.follow(a, z);
    const swap = (from, to) => store.add({ doc: 'plan', do: 'swap', row, day: a.day, from, row2, day2: z.day, to, fromLink: !!recipe(from), toLink: !!recipe(to) }, ...along);
    swap(a.name, z.name);
    $('#sheet').close(); redrawPlan(row2);
    toast(z.name ? `${a.name} and ${z.name} swapped.` : `${a.name} moved to ${fullDay(z.day)}.`, ['Undo', () => { swap(z.name, a.name); redrawPlan(row); }], 8000);
  };
}
