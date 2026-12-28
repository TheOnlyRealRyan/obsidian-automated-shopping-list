// The Macros section of Analytics: what was eaten each day, from cooked recipes, the details of dinners without one, and
// someone's own other meals (meals.js). It shows once the macros are switched on. Recipe macros are those of the recipe as it is now.
import { M_KEYS, average, energyShare, spread, total } from './tally.js';
import { completeDays, isSkipped } from './goalsums.js';
import { bars, columns, donut, legend } from './charts.js';
import { MEALS, MY_DINNER } from './mealnote.js';
import { isSold, say } from './meals.js';
import { iso, plus, shortDay, spoken } from './dates.js';
import { norm } from './vault.js';

const SPANS = [['7', 'Last 7 days'], ['30', 'Last 30 days'], ['365', 'Last 12 months'], ['', 'All time']];
const COLOUR = { breakfast: 'var(--step3)', lunch: 'var(--step2)', dinner: 'var(--step1)', snacks: 'var(--chicken)', drinks: 'var(--seafood)' };
const WHAT = { kcal: 'kcal', protein: 'Protein', carbs: 'Carbs', fat: 'Fat' };
const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

export function tracker({ $, esc, cap, keep, recipes, recipe, link, node, food, price, meal, goal, acts, refresh }) {
  const today = () => iso(new Date()), mine = () => meal.mine();
  let span = keep.get('macro span', '30'), key = 'kcal', more = false;

  function example() { // made-up days, while Analytics shows its example
    const pool = recipes().filter((r) => food.serving(r) && !r.types.some((t) => ['dessert', 'side', 'spice', 'drink'].includes(t))), out = [], now = today();
    if (!pool.length) return out;
    const put = (date, m, name, v, o = {}) => out.push({ date, meal: m, name, r: null, e: null, cost: null, v: { ...v, own: true }, ...o });
    for (let i = 399; i >= 0; i--) {
      const date = plus(now, -i), n = (i * 7919) % 97, r = pool[n % pool.length];
      if (mine() && n % 6) put(date, 'breakfast', n % 2 ? '2 eggs, 2 slices toast' : '1 cup oats, 200 ml milk', { kcal: 310 + n * 2, protein: 16 + n % 9, carbs: 34 + n % 20, fat: 11 + n % 6 });
      if (mine() && n % 7) put(date, 'lunch', n % 3 ? 'Chicken wrap' : 'Leftover curry', { kcal: 480 + n * 2, protein: 30 + n % 14, carbs: 45 + n % 21, fat: 17 + n % 9 });
      if (mine() && n % 3) put(date, 'snacks', n % 2 ? '1 cappuccino, 1 rusk' : '40 g biltong', { kcal: 110 + n, protein: 6 + n % 9, carbs: 12 + n % 8, fat: 4 + n % 4 });
      if (mine() && n % 4) put(date, 'drinks', n % 2 ? 'Coffee, Coffee' : 'Coffee, Tea', { kcal: 40 + n % 30, protein: 2, carbs: 5 + n % 4, fat: 2 });
      if (n % 5 === 0) put(date, 'dinner', 'Takeaways', { kcal: 780 + n * 3, protein: 38 + n % 12, carbs: 80 + n % 20, fat: 34 + n % 11 }, { e: { from: ['Pizza place', 'Burger place', 'Curry house'][n % 3], details: '' }, cost: { n: 180 + n * 2, own: true } });
      else put(date, 'dinner', r.name, food.serving(r), { r, cost: price.of(r) });
    }
    return out;
  }

  const card = (title, body, { cls = '', note = '', side = '' } = {}) => `<section class="card ${cls}"><header><div><h2>${title}</h2>${note ? `<p>${note}</p>` : ''}</div>${side}</header>${body}</section>`;
  const tile = (label, value, text = '') => `<div class="tile"><dl><dt>${label}</dt><dd>${value}</dd>${text ? `<dd class="more">${text}</dd>` : ''}</dl></div>`;
  const line = (v) => `<b>${say(v)}</b> <span>${M_KEYS.slice(1).filter((k) => v[k] !== null).map((k) => `${Math.round(v[k])} g ${k}`).join(', ')}</span>`;

  function chart(list, from, open) { // open: a day can be chosen, to see and change what was eaten
    const by = spread(list, { from, to: today(), months: span !== '7' && span !== '30' }), unit = key === 'kcal' ? 'kcal' : 'g', used = MEALS.filter((m) => list.some((x) => x.meal === m && x.v));
    const cols = by.map((s, i) => ({ ...(s.month || !open ? {} : { act: `data-act="macro-day" data-date="${s.key}"`, open: true }), label: s.month ? s.label : by.length > 7 ? ((by.length - 1 - i) % 5 ? '' : String(Number(s.key.slice(8)))) : shortDay({ day: s.key }), title: s.month ? `${s.label} ${s.key.slice(0, 4)}, a day on average` : spoken(s.key), parts: used.map((m) => ({ label: used.length > 1 ? cap(m) : '', n: Math.round(s.meals[m]?.[key] ?? 0), color: used.length > 1 ? COLOUR[m] : 'var(--accent)' })) }));
    return (used.length > 1 ? legend(used.map((m) => ({ label: cap(m), color: COLOUR[m] }))) : '') + columns(cols, { name: `${WHAT[key]} per ${by[0]?.month ? 'month' : 'day'}`, amount: (n) => `${n} ${unit}` });
  }

  function log(list, made) { // every day with what was eaten, the latest first
    const days = [...new Set(list.map((x) => x.date))].reverse(), shown = more ? days.slice(0, 400) : days.slice(0, 7);
    const row = (x) => {
      const sub = [...(x.was ?? []).flatMap((d) => [d.e?.from, d.e?.details]), x.meal === 'dinner' && x.e?.from, x.meal === 'dinner' && x.e?.details, x.cost && (x.cost.own ? '' : '~') + price.rand(x.cost.n)].filter(Boolean).join(', '), edit = !made && (mine() || !x.r);
      return `<li>${mine() ? `<span class="meal">${cap(x.meal)}</span>` : ''}<div><b>${x.r ? `<a href="${esc(link(x.r.name))}">${esc(x.name)}</a>` : esc(x.name)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}<p>${x.v ? line(x.v) + (x.missing?.length ? `. No macros yet for ${esc(x.missing.join(', '))}` : '') : x.r ? `<a href="${esc(link(x.r.name))}">This recipe has no macros per serving</a>` : 'No macros yet'}</p></div>${edit ? `<button class="btn" data-act="meal" data-date="${x.date}" data-meal="${mine() && x.meal === 'dinner' ? MY_DINNER : x.meal}" data-name="${esc(x.name)}" aria-label="${x.v ? 'Change' : 'Add macros to'} ${esc(x.name)}, ${esc(spoken(x.date))}">${x.v ? 'Change' : 'Add macros'}</button>` : ''}</li>`;
    };
    return `<div class="log">${shown.map((date) => { const all = list.filter((x) => x.date === date), v = all.filter((x) => x.v).map((x) => x.v); return `<section><h3><span>${esc(spoken(date))}${date.slice(0, 4) === today().slice(0, 4) ? '' : ' ' + date.slice(0, 4)}</span>${v.length ? `<span>${say(total(v))}${total(v).protein === null ? '' : `, ${Math.round(total(v).protein)} g protein`}</span>` : ''}</h3><ul>${all.map(row).join('')}</ul></section>`; }).join('')}</div>${days.length > 7 ? `<button class="btn" data-act="macro-more">${more ? 'Show fewer' : days.length > 400 ? 'Show the last 400 days' : `Show all ${days.length} days`}</button>` : ''}`;
  }

  function html(rows, made) {
    const every = made ? example() : meal.eaten(), from = span ? plus(today(), 1 - Number(span)) : every[0]?.date ?? today(), list = every.filter((x) => x.date >= from && x.date <= today()), known = list.filter((x) => x.v);
    if (!list.length) return `<div class="cards">${card('Macros', `<p class="nothing">${every.length ? 'Nothing is recorded in this period.' : `Nothing is recorded yet. Cooked dinners show here by themselves${mine() ? ', and <a href="#/meals">your other meals</a> once you add them' : ''}.`}</p>`, { cls: 'full' })}</div>`;
    const done = mine() ? completeDays(list) : null, full = done ? known.filter((x) => done.has(x.date)) : known, half = done ? new Set(list.map((x) => x.date)).size - done.size : 0; // a half-logged day would pull the averages down
    const sum = total((full.length ? full : known).map((x) => x.v)), sign = sum.own ? '' : '~', each = (k) => average(full, k, mine()), unknown = list.length - known.length, per = mine() ? 'a day' : 'a dinner';
    const share = energyShare(sum), sold = list.flatMap((x) => x.was ?? x).filter((x) => x.meal === 'dinner' && isSold(x.name)), spent = sold.reduce((n, x) => n + (x.cost?.n ?? 0), 0), places = new Map();
    for (const x of sold) { const label = x.e?.from || 'Place not filled in', k = norm(label); places.set(k, { label: places.get(k)?.label ?? label, n: (places.get(k)?.n ?? 0) + 1 }); }
    const averages = MEALS.map((m) => { const l = known.filter((x) => x.meal === m && !isSkipped(x)); return { label: cap(m), n: l.length ? Math.round(total(l.map((x) => x.v)).kcal / new Set(l.map((x) => x.date)).size) : 0 }; }).filter((x) => x.n);
    const seg = `<div class="seg" role="group" aria-label="Show">${M_KEYS.map((k) => `<button data-act="macro-key" data-v="${k}" aria-pressed="${key === k}">${WHAT[k]}</button>`).join('')}</div>`;
    return `${done && !done.size ? '<div class="banner"><p><b>No complete day in this period yet.</b> The averages count days with breakfast, lunch and dinner. A meal you did not have can be marked as skipped on the Macros tab.</p></div>' : known.length ? `<div class="tiles macro">${tile(`Calories ${per}`, `${sign}${Math.round(each('kcal'))} kcal`, mine() ? `over ${count(done.size, 'complete day')}${half ? `, ${half} half-logged left out` : ''}` : `over ${count(known.length, 'dinner')} with macros`)}${M_KEYS.slice(1).map((k) => tile(`${WHAT[k]} ${per}`, each(k) === null ? 'Not known' : `${sign}${Math.round(each(k))} g`, each(k) === null ? '' : `${share[k]}% of the energy`)).join('')}</div>` : ''}
      <div class="cards">${known.length ? card(span === '7' || span === '30' ? 'Day by day' : 'Month by month', chart(span === '7' || span === '30' ? known : full, from, mine() && !made), { cls: 'full', note: `${key === 'kcal' ? 'Calories' : WHAT[key] + ' in grams'}${mine() ? ', by meal' : ' of dinners'}${mine() && !made && (span === '7' || span === '30') ? '. Choose a day to see and change its food' : ''}${span === '7' || span === '30' ? '' : `, average of the ${mine() ? 'complete days' : 'days with macros'}`}`, side: seg }) + card('Where the energy comes from', donut(['protein', 'carbs', 'fat'].map((k, i) => ({ label: WHAT[k], n: share[k], color: `var(--step${i + 1})` })), { unit: 'of the energy', total: '100%', shares: false }), { note: 'Share of the calories' }) : ''}
        ${mine() && averages.length ? card('By meal', bars(averages), { note: 'Average kcal on days you had it' }) : ''}
        ${sold.length ? card('Takeaways and eating out', bars([...places.values()].sort((a, b) => b.n - a.n).slice(0, 8)), { note: `${count(sold.length, 'time')}${spent ? `, ${price.rand(spent)} in all` : ''}`, cls: mine() ? 'full' : '' }) : ''}
        ${made ? '' : goal.cards(card)}
        ${card('History', log(list, made), { cls: 'full', note: `Everything recorded, for one person${unknown ? `. ${count(unknown, 'meal has', 'meals have')} no macros and ${unknown === 1 ? 'is' : 'are'} not counted` : ''}` })}</div>`;
  }

  acts['macro-key'] = (b) => { key = b.dataset.v; refresh(); };
  acts['macro-day'] = (b) => meal.openDay(b.dataset.date);
  acts['macro-more'] = () => { more = !more; refresh(); };
  document.addEventListener('change', (e) => { if (e.target.dataset.span === undefined) return; span = e.target.value; more = false; keep.set('macro span', span); refresh(); $('[data-span]')?.focus(); });

  return { id: 'macros', label: 'Macros', quiet: true, html, side: () => `<select class="field" data-span aria-label="Period">${SPANS.map(([v, l]) => `<option value="${v}"${v === span ? ' selected' : ''}>${l}</option>`).join('')}</select>` };
}
