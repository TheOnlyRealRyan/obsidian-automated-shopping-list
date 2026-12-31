// The History section of Analytics: every dinner there was, the latest first, with a way to find one and to take one out.
// Removing is done by missed.js: it also clears the day in the plan and gives the recipe its date before that one back.
import { shortDay, spoken } from './dates.js';
import { readCooks } from './cooks.js';
import { norm } from './vault.js';
import { seek } from './seek.js';

const FIRST = 40; // dinners shown before "Show all"
const MONTH = (key) => new Date(Number(key.slice(0, 4)), Number(key.slice(5)) - 1, 1).toLocaleDateString('en-ZA', { month: 'long', year: 'numeric' });

// [{ date, name, r, cooks: the rows of Cooking History, e: details of a dinner without a recipe, cost }], the latest first
export function dinnerLog(dinners, cooks) {
  const by = new Map();
  for (const c of cooks) { const k = c.day + norm(c.name); by.set(k, [...by.get(k) ?? [], c]); }
  return dinners.map((d) => ({ ...d, cooks: by.get(d.date + norm(d.name)) ?? [] })).reverse();
}
export const matching = (list, q) => { const words = norm(q).split(' ').filter(Boolean); return list.filter((x) => { const text = norm([x.name, x.e?.from, x.e?.details, spoken(x.date), x.date].filter(Boolean).join(' ')); return words.every((w) => text.includes(w)); }); };

export function pastlog({ $, esc, store, recipe, link, node, price, meal, person, acts }) {
  let q = '', all = false, example = null, saved = {};
  function rows() {
    if (example) return dinnerLog(example.map((c) => ({ date: c.day, name: c.name, r: recipe(c.name) ?? null, e: null })), example);
    const v = store.view(), dinners = meal.dinnersSoFar();
    if (saved.dinners !== dinners) saved = { dinners, list: dinnerLog(dinners, readCooks(v.history)) };
    return saved.list;
  }

  function row(x) {
    const times = x.cooks.map((c) => c.time).filter(Boolean), scores = x.cooks.map((c) => c.score).filter((n) => n !== null && n !== undefined);
    const about = [x.cooks.length ? `Cooked${times.length ? ' at ' + times.join(' and ') : ''}` : x.r ? 'Cooked' : '', x.e?.from, x.e?.details, x.e?.cost ? price.rand(x.e.cost) : '', scores.length && `scored ${Math.round(scores[0] * 10) / 10}`].filter(Boolean).join(', ');
    return `<li><span class="meal">${esc(shortDay({ day: x.date }))}</span><div><b>${x.r ? `<a href="${esc(link(x.r.name))}">${node(x.r)}${esc(x.name)}</a>` : `${node(null)}${esc(x.name)}`}</b>${about ? `<p>${esc(about)}</p>` : ''}</div>${example || person.guest() ? '' : `<button class="btn" data-act="was-not" data-date="${x.date}" data-name="${esc(x.name)}" aria-label="Remove ${esc(x.name)}, ${esc(spoken(x.date))}">Remove</button>`}</li>`;
  }
  function list() {
    const found = matching(rows(), q), shown = all ? found : found.slice(0, FIRST), months = [...new Set(shown.map((x) => x.date.slice(0, 7)))];
    if (!found.length) return `<p class="nothing">${q ? 'No dinner matches your search.' : 'Nothing is recorded yet. Dinners show here once their day is over.'}</p>`;
    return `<div class="log past">${months.map((m) => `<section><h3><span>${MONTH(m)}</span><span>${found.filter((x) => x.date.startsWith(m)).length}</span></h3><ul>${shown.filter((x) => x.date.startsWith(m)).map(row).join('')}</ul></section>`).join('')}</div>${found.length > shown.length ? `<button class="btn" data-act="past-all">Show all ${found.length}</button>` : ''}`;
  }

  function html(cooks, made) {
    example = made ? cooks : null;
    return `<div class="cards"><section class="card full"><header><div><h2>Every dinner</h2><p>Cooked dinners, and leftovers, takeaways and eating out. The latest is first</p></div></header>
      ${seek(`<input class="field" type="search" data-past value="${esc(q)}" placeholder="Search by name, place or date" aria-label="Search the history" autocomplete="off">`)}<div data-past-list>${list()}</div></section></div>`;
  }
  const draw = () => { const el = $('[data-past-list]'); if (el) el.innerHTML = list(); };
  acts['past-all'] = () => { all = true; draw(); };
  document.addEventListener('input', (e) => { if (e.target.dataset.past === undefined) return; q = e.target.value; all = false; draw(); });

  return { id: 'history', label: 'History', html };
}
