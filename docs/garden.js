// The Garden and the Album in Analytics. The garden fills with the different plants someone ate in a week, towards 30, and the chef of the
// loading screen looks after it: hats come with dinners cooked, tools with the best week in the garden. The album has every ingredient of
// the recipe book, collected once a recipe with it was cooked. All of it is worked out from the cooking history and the meals (plants.js)
// and never stored; only the hat and tool that were chosen are remembered, on the device.
import { norm } from './vault.js';
import { bookOf, dayOf, dinnersOf, readCooks } from './cooks.js';
import { GOAL, SECTIONS, album, gardens, mondayOf, outfit, shift } from './plants.js';
import { icon, plant } from './plantart.js';
import { chef, hatIcon, toolIcon } from './chef.js';
import { colour } from './welcome.js';
import { columns } from './charts.js';
import { confetti } from './confetti.js';

const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const say = (n) => (Math.floor(n) || n % 1 === 0 ? String(Math.floor(n)) : '') + ['', '¼', '½', '¾'][Math.round((n % 1) * 4)];
const WEEKS = 12; // in the chart
const STAR = '<svg class="star-mark" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.200l2.700 5.600 6.100.8-4.500 4.200 1.100 6.100-5.400-3-5.400 3 1.100-6.100L3.200 9.600l6.100-.8z"/></svg>'.replace(/(\d)00\b/g, '$1');

export function garden({ $, esc, keep, store, person, meal, recipes, recipe, link, node, acts, sheet, refresh, PARTS }) {
  const today = () => dayOf(new Date()), me = () => person.me() || '', book = () => recipes();
  const date = (day, more = {}) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', ...more }); };
  const card = (title, body, { cls = '', note = '', side = '' } = {}) => `<section class="card ${cls}"><header><div><h2>${title}</h2>${note ? `<p>${note}</p>` : ''}</div>${side}</header>${body}</section>`;
  let at = null, shown = 'got', last = {}, now = { weeks: new Map(), cards: [] };

  function weeksOf(rows, made) { // made: the example dates of Analytics
    const eaten = made ? rows.map((x) => ({ date: x.day, name: x.name, r: recipe(x.name) ?? null, e: null })) : meal.eaten();
    if (last.eaten !== eaten) last = { eaten, weeks: gardens(eaten) };
    return last.weeks;
  }
  const worn = () => keep.get('chef ' + me(), {});
  const dressed = (rows, weeks) => outfit({ dinners: dinnersOf(rows, bookOf(book()), PARTS).length, best: Math.max(0, ...[...weeks.values()].map((w) => w.points)), worn: worn() });

  // ---------- the garden ----------

  const plot = ({ card: c }) => `<li><button data-act="plant" data-key="${esc(c.key)}">${plant(c)}<span>${esc(c.name)}</span></button></li>`;
  const ARROW = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

  function scene(g, gear) {
    const whole = g.plants.filter((p) => p.points === 1), herbs = g.plants.filter((p) => p.points < 1), left = Math.max(0, Math.ceil(GOAL - g.points)), full = g.points >= GOAL;
    return `<div class="garden${full ? ' full' : ''}"><div class="sky"><i class="sun"></i><i class="cloud"></i><i class="cloud far"></i>
        <div class="keeper">${chef(colour(me()) || 'side', gear, true)}</div><div class="board"><p><b>${say(g.points)}</b> of ${GOAL} plants</p><span class="bar"><i style="width:${Math.min(100, (g.points / GOAL) * 100)}%"></i></span><small>${full ? 'The garden is full' : `${say(GOAL - g.points)} to go`}</small></div><div class="burst" aria-hidden="true"></div></div>
      <ul class="bed" aria-label="Plants">${whole.map(plot).join('')}${'<li class="bare" aria-hidden="true"><i></i></li>'.repeat(left)}</ul>
      ${herbs.length ? `<ul class="bed shelf" aria-label="Herbs and spices">${herbs.map(plot).join('')}</ul>` : ''}</div>`;
  }

  function html(rows, made) {
    const weeks = weeksOf(rows, made), gear = dressed(rows, weeks), thisWeek = mondayOf(today()), first = [...weeks.keys()].sort()[0] ?? thisWeek;
    if (!at || at > thisWeek || at < first) at = thisWeek;
    now.weeks = weeks;
    const g = weeks.get(at) ?? { points: 0, plants: [] }, end = shift(at, 6), herbs = g.plants.filter((p) => p.points < 1).length;
    const title = at === thisWeek ? 'This week’s garden' : at === shift(thisWeek, -7) ? 'Last week’s garden' : 'The garden of that week';
    const go = (to, label, d) => `<button class="icon" data-act="garden-week" data-week="${to}" aria-label="${label}" title="${label}"${to < first || to > thisWeek ? ' disabled' : ''}>${ARROW(d)}</button>`;
    if (g.points >= GOAL && !made) cheer(at);
    const list = Array.from({ length: WEEKS }, (_, i) => shift(thisWeek, 7 * (i + 1 - WEEKS))).filter((w) => w >= first);
    const piece = (kind, x, draw, unit) => `<li class="${x.got ? 'got' : ''}"><button data-act="wear" data-kind="${kind}" data-id="${x.id}" aria-pressed="${gear[kind] === x.id}"${x.got ? '' : ' disabled'}>${draw(x.id)}<b>${esc(x.name)}</b><small>${x.got ? (gear[kind] === x.id ? 'In use' : 'Earned') : `${x.at} ${unit}`}</small></button></li>`;
    return `<div class="cards">${card(title, scene(g, gear) + (g.plants.length ? `<p class="muted counts">${count(g.plants.length - herbs, 'plant')}${herbs ? ` and ${count(herbs, 'herb or spice', 'herbs and spices')}. Four of those make one plant` : ''}.</p>` : `<p class="muted counts">Nothing has been eaten yet ${at === thisWeek ? 'this week' : 'that week'}. ${person.macros() ? 'Dinners and your logged meals' : 'Cooked dinners'} fill the garden by themselves.</p>`), { cls: 'full', note: `${date(at)} to ${date(end)}`, side: `<div class="row turns">${go(shift(at, -7), 'The week before', 'M15 5l-7 7 7 7')}${go(shift(at, 7), 'The week after', 'M9 5l7 7-7 7')}</div>` })}
      ${card('Your chef', `<h3>Hats</h3><p class="muted">For dinners cooked, ${gear.dinners} so far</p><ul class="gear">${gear.hats.map((x) => piece('hat', x, hatIcon, 'dinners')).join('')}</ul>
        <h3>Tools</h3><p class="muted">For your best week in the garden, ${say(gear.best)} so far</p><ul class="gear">${gear.tools.map((x) => piece('tool', x, toolIcon, 'plants')).join('')}</ul>`, { cls: 'full', note: `Level ${gear.level} of ${gear.hats.length + gear.tools.length - 1}. Also seen on the loading screen` })}
      ${list.length > 1 ? card('Week by week', columns(list.map((w) => ({ label: `${Number(w.slice(8))}/${Number(w.slice(5, 7))}`, title: `Week of ${date(w)}`, act: `data-act="garden-week" data-week="${w}"`, open: true, parts: [{ n: Math.floor(weeks.get(w)?.points ?? 0), color: 'var(--vegetarian)' }] })), { name: 'Plants per week', amount: (n) => count(n, 'plant') }), { cls: 'full', note: 'Different plants. Press a week to see its garden' }) : ''}
      ${card('What counts', '<p>Fruit, vegetables, beans, whole grains, nuts and seeds count once a week each, fresh, dried, tinned or frozen. Herbs, spices, garlic, coffee, tea and cocoa count as a quarter. White rice, pasta, white bread, juice, sugar and oil do not count.</p>', { cls: 'full', note: '<a href="https://theguthealthdoctor.com/30-plant-points" target="_blank" rel="noopener">Counted as The Gut Health Doctor does</a>, except that another colour of the same plant is not a new one' })}</div>`;
  }

  function cheer(week) { // once for each full garden
    const key = 'garden full ' + me();
    if (keep.get(key, '') >= week) return;
    keep.set(key, week);
    setTimeout(() => { const box = $('.garden .burst'); if (box && !matchMedia('(prefers-reduced-motion: reduce)').matches) confetti(box, ['vegetarian', 'chicken', 'accent', 'seafood', 'beef'], { bits: 46 }); }, 400);
  }

  acts['garden-week'] = (b) => { at = b.dataset.week; refresh(); };
  acts.wear = (b) => { keep.set('chef ' + me(), { ...worn(), [b.dataset.kind]: b.dataset.id }); refresh(); };
  const dish = (name, end) => { const r = recipe(name); return `<li>${r ? `<a href="${esc(link(r.name))}">${node(r)}<span>${esc(r.name)}</span></a>` : `<span>${esc(name)}</span>`}<small>${end}</small></li>`; };
  acts.plant = (b) => {
    const p = now.weeks.get(at)?.plants.find((x) => x.card.key === b.dataset.key);
    if (p) sheet(`<div class="shut"><h2>${esc(p.card.name)}</h2><button class="btn" data-act="close">Close</button></div><div class="in one-item">${plant(p.card)}<p class="muted">Counts as ${p.points === 1 ? 'one plant' : 'a quarter of a plant'}</p><ul class="waits">${p.from.map((f) => dish(f.name, esc(date(f.date, { weekday: 'short', month: 'short' })))).join('')}</ul></div>`);
  };

  // ---------- the album ----------

  const VIEWS = [['got', 'Collected'], ['open', 'To find'], ['rare', 'Rare']];
  function pages(rows) {
    const all = now.cards = album(rows, book()), have = all.filter((x) => x.n), rare = all.filter((x) => x.rare), list = { got: have, open: all.filter((x) => !x.n), rare }[shown];
    const seg = `<div class="seg" role="group" aria-label="Show">${VIEWS.map(([v, l]) => `<button data-act="album-view" data-v="${v}" aria-pressed="${shown === v}">${l}</button>`).join('')}</div>`;
    const one = (x) => `<li class="${x.n ? 'got' : ''}${x.rare ? ' rare' : ''}"><button data-act="sticker" data-key="${esc(x.card.key)}" aria-label="${esc(x.card.name)}${x.rare ? ', rare' : ''}${x.n ? '' : ', not collected yet'}">${x.rare ? STAR : ''}${icon(x.card)}<span>${esc(x.card.name)}</span></button></li>`;
    const empty = { got: 'The first dinner you cook puts its ingredients in here.', open: all.length ? 'You have collected every ingredient in the book.' : 'The recipe book has no ingredients yet.', rare: 'No recipe has a rare ingredient yet.' }[shown];
    const body = SECTIONS.map((s) => [s, list.filter((x) => x.card.section === s)]).filter(([, l]) => l.length).map(([s, l]) => `<h3>${s} <small>${l.length}</small></h3><ul class="stickers">${l.map(one).join('')}</ul>`).join('');
    return `<div class="cards">${card('Ingredient album', `${seg}${body || `<p class="nothing">${empty}</p>`}<p class="muted counts">Rare is what only one recipe in the book asks for, leaving out what most kitchens have.</p>`, { cls: 'full album', note: `${have.length} of ${all.length} collected, ${rare.filter((x) => x.n).length} of ${rare.length} rare` })}</div>`;
  }
  acts['album-view'] = (b) => { shown = b.dataset.v; refresh(); };
  acts.sticker = (b) => {
    const x = now.cards.find((c) => c.card.key === b.dataset.key);
    if (!x) return;
    const known = new Set(readCooks(store.view().history).map((c) => norm(c.name))), dishes = [...x.dishes].sort((p, q) => known.has(norm(q)) - known.has(norm(p)));
    sheet(`<div class="shut"><h2>${esc(x.card.name)}</h2><button class="btn" data-act="close">Close</button></div><div class="in one-item">${icon(x.card)}<p class="muted">${[x.rare ? 'Rare' : '', x.n ? `collected on ${esc(date(x.day, { year: 'numeric' }))}, cooked ${count(x.n, 'time')}` : 'not collected yet. Cook one of these'].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase())}</p><ul class="waits">${dishes.slice(0, 15).map((n) => dish(n, known.has(norm(n)) ? 'cooked' : '')).join('')}</ul>${dishes.length > 15 ? `<p class="muted">and ${count(dishes.length - 15, 'other recipe')}</p>` : ''}</div>`);
  };

  return { garden: html, album: pages, outfit: () => { const { hat, tool } = dressed(readCooks(store.view().history), weeksOf([], false)); return { hat, tool }; } };
}
