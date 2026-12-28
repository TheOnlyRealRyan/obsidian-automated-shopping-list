// Suggests dinners for the empty days, and moves a dinner to another day.
import { norm, readKitchen } from './vault.js';
import { DISH } from './match.js';
import { readCooks } from './cooks.js';
import { readPeople, recent } from './people.js';
import { iso } from './dates.js';
import { icon, reasons, signed } from './reasons.js';
import { OPTIONS, fillDays, isWeekday, rank, scorer, shortlist, thrift } from './weights.js';

export { fillDays, isWeekday, rank, thrift };
const GOALS = [25, 30, 35, 40, 45, 50, 55, 60], GOAL = 40; // grams of protein a serving, on average over the week

export function suggest({ $, esc, keep, person, store, plan, planDay, recipes, recipe, node, time, made, link, fullDay, acts, sheet, toast, DEFAULTS, redrawPlan, nearby, edges, missed, left, food, price, picture, meal }) {
  let picks = [], off = new Set(), more = false, dice = new Map(), O = null, S = null; // every time it opens, all options are on and folded away. O and S: what it goes by, and the scorer, as of the last pick
  const today = () => iso(new Date()), goal = () => { const n = keep.get('protein goal', GOAL); return GOALS.includes(n) ? n : GOAL; };
  const days = () => plan().map((d) => (d.name ? d : { ...d, name: missed.of(d)?.name ?? '' })); // the plan forgets what was cooked, and that counts for variety
  const names = () => days().map((d, i) => d.name || picks.find((p) => p.row === i)?.name || '');

  // What the options have to go by. One without anything to go by is not shown
  function options() {
    const all = recipes(), view = store.view(), kitchen = readKitchen(view.kitchen), scores = new Map(), now = today(), open = person.me() ? left(now) : null;
    for (const c of readCooks(view.history)) if (c.score !== null) { const s = scores.get(norm(c.name)) ?? { sum: 0, of: 0 }; scores.set(norm(c.name), { sum: s.sum + c.score, of: s.of + 1 }); }
    const people = person.swipes() ? readPeople(view.people) : null, votes = people ? recent(people.votes, now) : [], matches = new Set(people ? recent(people.matches, now).map((m) => norm(m.name)) : []);
    const swiped = new Map();
    for (const v of votes) { const s = swiped.get(norm(v.name)) ?? { yes: [], no: [] }; s[v.yes ? 'yes' : 'no'].push(v.who); swiped.set(norm(v.name), s); }
    return { recipes: all, days: days(), also: nearby(), edges: edges(), season: DEFAULTS.season, luck: (r) => { if (!dice.has(r.name)) dice.set(r.name, Math.random()); return dice.get(r.name); }, kitchen, off: [...off], goal: goal(),
      macros: food.serving, cost: (r) => price.each(r)?.n ?? null, tonight: open && days().some((d) => d.date === now) ? { date: now, left: open } : null,
      score: (r) => { const s = scores.get(norm(r.name)); return s ? { n: s.sum / s.of, of: s.of } : null; },
      swiped: (r) => { const s = swiped.get(norm(r.name)), match = matches.has(norm(r.name)); return s || match ? { yes: [], no: [], ...s, match } : null; },
      known: { tonight: !!open && days().some((d) => d.date === now && !d.name), scores: scores.size, swipes: swiped.size + matches.size, kitchen: kitchen.length, favourites: all.some((r) => r.liked) } };
  }
  const shown = (o) => OPTIONS.filter(([k]) => o.known[k] === undefined || o.known[k]);
  const head = (title) => `<div class="shut"><h2>${esc(title)}</h2><button class="btn" data-act="close">Close</button></div>`;
  const dinners = (n) => (n === 1 ? '1 dinner' : n + ' dinners');

  // ---------- why: an icon for each weight that counted, and the points behind a tap ----------

  const why = (r, p) => reasons(r, { row: p.row, day: p.day, names: names(), O, S, made, rand: price.rand, me: person.me(), dayOf: (i) => fullDay(plan()[i].day).split(' ')[0] });
  const kind = (x) => (x.n < 0 ? 'against' : x.key === 'luck' ? 'luck' : 'for'), points = (n) => `${signed(n)} ${Math.abs(n) === 1 ? 'point' : 'points'}`;
  const lead = (list) => list.filter((x) => kind(x) === 'for').slice(0, 2).map((x, i) => (i ? x.text.replace(/^(?!You)[A-Z](?=[a-z])/, (c) => c.toLowerCase()) : x.text)).join(', ');
  function whyHtml(r, p, i) {
    const list = why(r, p), sum = list.reduce((n, x) => n + x.n, 0), good = list.filter((x) => kind(x) === 'for').length, bad = list.filter((x) => x.n < 0).length;
    return `<button type="button" class="strip-why" data-act="offer-why" data-i="${i}" aria-expanded="${!!p.open}" aria-label="Why ${esc(r.name)}: ${good} for, ${bad} against, ${points(sum)}"><span class="marks-why">${list.map((x) => `<i class="${kind(x)}" title="${esc(`${x.text}, ${points(x.n)}`)}">${icon(x.key)}</i>`).join('')}</span><b>${signed(sum)}</b><svg class="turn" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.500l6 6 6-6"/></svg></button>
      ${p.open ? `<ul class="all-why">${list.map((x) => `<li class="${kind(x)}"><i>${icon(x.key)}</i><span>${esc(x.text)}</span><b>${signed(x.n)}</b></li>`).join('')}<li class="sum"><span>Points in all</span><b>${signed(sum)}</b></li></ul>` : ''}`;
  }
  function drawWhy(i) {
    const p = picks[i], r = p.name && recipe(p.name), el = rowOf(i);
    if (!r || !el || !$('.whys', el)) return;
    $('.why', el).textContent = lead(why(r, p)); $('.whys', el).innerHTML = whyHtml(r, p, i);
  }
  acts['offer-why'] = (b) => { const i = Number(b.dataset.i); picks[i].open = !picks[i].open; drawWhy(i); $('[data-act=offer-why]', rowOf(i)).focus({ preventScroll: true }); };

  const SWAP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14.3-4M4 4v4h4M4 13a8 8 0 0 0 14.3 4M20 20v-4h-4"/></svg>', DROP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  function rowHtml(p, i) {
    const r = p.name && recipe(p.name), day = esc(fullDay(p.day));
    if (!r) return `<div class="pic"></div><div class="what"><small>${day}</small><span class="muted">Left empty</span></div><div class="acts"><button class="btn" data-act="offer-swap" data-i="${i}" aria-label="Suggest a dinner for ${day}">Suggest</button></div>`;
    return `<div class="pic" data-peek="${esc(r.name)}"${r.types[0] ? ` style="--c:var(--${r.types[0]})"` : ''}>${DISH}</div><div class="what"><small>${day}${time(r) ? `<span class="long">, ${esc(time(r))}</span>` : ''}</small><b>${esc(r.name)}</b><small class="why">${esc(lead(why(r, p)))}</small></div>
      <div class="acts"><button class="icon" data-act="offer-swap" data-i="${i}" title="Swap" aria-label="Swap ${esc(r.name)}, ${day}">${SWAP}</button><button class="icon" data-act="offer-drop" data-i="${i}" title="Leave empty" aria-label="Leave ${day} empty">${DROP}</button></div><div class="whys">${whyHtml(r, p, i)}</div>`;
  }
  const rowOf = (i) => $(`#sheet .auto [data-pick="${i}"]`);
  function drawRow(i) { // one row, and what it changes for the others
    const p = picks[i], el = rowOf(i), r = p.name && recipe(p.name);
    if (!el) return;
    el.innerHTML = rowHtml(p, i);
    if (r?.image) picture(r.image).then((src) => { if (src && p.name === r.name && el.isConnected) { const img = new Image(); img.alt = ''; img.src = src; $('.pic', el).append(img); } });
    picks.forEach((_, k) => { if (k !== i) drawWhy(k); });
    drawFoot();
  }
  function drawFoot() {
    const b = $('#sheet [data-act=offer-take]'), n = picks.filter((p) => p.name).length;
    if (!b) return;
    const mean = off.has('protein') ? null : S.average(names()), say = mean === null || spins.size ? '' : `About ${Math.round(mean)} g protein a dinner, goal ${goal()} g`, p = $('#sheet [data-mean]');
    if (p.textContent !== say) p.textContent = say;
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

  // ---------- the options: all of them count, and any can be left out ----------

  function drawOptions() {
    const list = shown(O), n = list.filter(([k]) => off.has(k)).length, b = $('#sheet [data-act=offer-more]');
    b.classList.toggle('on', more); b.setAttribute('aria-expanded', more);
    $('span', b).textContent = n ? `Options, ${n} off` : 'Options';
    $('#sheet [data-options]').innerHTML = !more ? '' : `<p class="muted">Everything that is on makes a dinner more likely. Tap one to leave it out.</p><div class="row" role="group" aria-label="What counts">${list.map(([k, label]) => `<button type="button" class="chip" data-act="offer-option" data-k="${k}" aria-pressed="${!off.has(k)}">${icon(k)}${label}</button>`).join('')}</div>
      ${off.has('protein') ? '' : `<label class="aim"><span>Protein a dinner, on average</span><select class="field" data-aim>${GOALS.map((g) => `<option value="${g}"${g === goal() ? ' selected' : ''}>${g} g</option>`).join('')}</select></label>`}`;
  }
  // Picks again for the days nobody touched. Without `fresh` luck stays the same, so what changes is due to the option
  function pick(fresh) {
    finish(); if (fresh) dice = new Map();
    const hold = picks.filter((p) => p.held), before = new Map(picks.map((p) => [p.row, p.name]));
    O = options(); S = scorer(O); picks = [...hold, ...fillDays({ ...O, keep: hold }, S)].sort((a, b) => a.row - b.row);
    return picks.flatMap((p, i) => (p.held || (!fresh && before.get(p.row) === p.name) ? [] : [i]));
  }
  function again(fresh) {
    const list = pick(fresh);
    picks.forEach((_, i) => drawRow(i)); list.forEach((i, k) => run(i, 500 + k * 120)); drawFoot();
  }
  acts['offer-more'] = () => { more = !more; drawOptions(); };
  acts['offer-option'] = (b) => { const { k } = b.dataset; if (!off.delete(k)) off.add(k); drawOptions(); $(`#sheet [data-k=${k}]`).focus({ preventScroll: true }); again(false); };
  acts['offer-again'] = () => again(true);
  document.addEventListener('change', (e) => { if (e.target.dataset.aim === undefined) return; keep.set('protein goal', Number(e.target.value)); again(false); });

  acts.offer = () => {
    finish(); picks = []; off = new Set(); more = false; pick(true);
    const none = plan().length ? 'Every day has a dinner already.' : 'There is no plan to fill.';
    if (!picks.length) return sheet(`${head('Auto suggest')}<div class="in"><p>${none}</p></div>`);
    sheet(`${head('Auto suggest')}<div class="in auto"><div class="row tune"><button type="button" class="btn" data-act="offer-more" aria-expanded="false"><span>Options</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.500l6 6 6-6"/></svg></button><button type="button" class="btn" data-act="offer-again">Suggest again</button></div><div class="drawer" data-options></div>
      <ul class="list">${picks.map((_, i) => `<li data-pick="${i}"></li>`).join('')}</ul><div class="foot"><p class="muted" data-mean role="status"></p><button class="btn main" data-act="offer-take"></button></div></div>`, '', finish);
    drawOptions();
    picks.forEach((_, i) => drawRow(i));
    picks.forEach((_, i) => run(i, 750 + i * 260)); // one day after the other
    drawFoot();
    $('#sheet .auto').addEventListener('click', (e) => { if (!e.target.closest('button, label, .drawer')) finish(); }); // a tap skips it
  };
  acts['offer-swap'] = (b) => {
    const i = Number(b.dataset.i), p = picks[i], list = rank({ ...O, names: names(), row: p.row }, S);
    let next = list.find((r) => !p.seen.includes(r.name));
    if (!next) { p.seen = [p.name]; next = list.find((r) => r.name !== p.name); } // been through them all, so start again
    if (next) { p.held = true; p.name = next.name; p.seen.push(next.name); p.among = shortlist(list); }
    spins.get(i)?.(); drawRow(i); run(i, 600); drawFoot();
    $('[data-act=offer-swap]', rowOf(i))?.focus({ preventScroll: true });
  };
  acts['offer-drop'] = (b) => { const i = Number(b.dataset.i); picks[i].name = ''; picks[i].held = true; drawRow(i); $('[data-act=offer-swap]', rowOf(i))?.focus({ preventScroll: true }); };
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
