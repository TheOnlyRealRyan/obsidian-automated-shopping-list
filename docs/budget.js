// The food budget of Ryan and Micaela: one amount a month, set in Preferences and kept under Budget in the note "Dinner People".
// It counts the dinners of the month, cooked and planned, with their sides, and takeaways whose cost was entered. Fresh food counts in
// whole packs, week by week (packs.js). Breakfast, lunch and other groceries are not in it. One line on the meal plan says how it stands.
import { norm } from './vault.js';
import { isDate, iso, plus } from './dates.js';
import { readBudget } from './people.js';
import { randOf } from './pricenote.js';
import { svg } from './lean.js';

const WALLET = svg('<path d="M4 7.500V17a2.500 2.500 0 0 0 2.500 2.500H20v-11H6.500A2.500 2.500 0 0 1 4 6a2 2 0 0 1 2-2h11.500v4.500M16 14v.01"/>');
const between = (n, low, high) => Math.min(high, Math.max(low, n));

// The month that a week is about: the one of today for this week, else the one that most of its days are in
export const monthOf = (days, today) => (days.some((d) => d.date === today) || !days[3]?.date ? today : days[3].date).slice(0, 7);
export const endOf = (month) => plus(plus(month + '-28', 4).slice(0, 8) + '01', -1);

// dinners: [{ date, name, cost: rand or null, sold: no recipe, done: over or cooked }], rest: what whole packs of fresh food add
export function sumsOf(dinners, { budget, rest = 0 }) {
  const add = (list) => list.reduce((n, d) => n + d.cost, 0), known = dinners.filter((d) => d.cost !== null), left = [...new Set(dinners.filter((d) => d.cost === null).map((d) => d.name))];
  const sums = { cooked: add(known.filter((d) => !d.sold && d.done)), planned: add(known.filter((d) => !d.sold && !d.done)), sold: add(known.filter((d) => d.sold)), rest };
  const total = sums.cooked + sums.planned + sums.sold + rest;
  return { ...sums, total, budget, over: Math.max(0, total - budget), unknown: left };
}
// How much Auto suggest leans to cheaper dinners, from 0 to 1: nothing while what is left pays for usual dinners on the empty days, all of it when nothing is left
export const tightOf = ({ total, budget }, empty, usual) => (!budget || !usual || !empty ? 0 : between(1 - (budget - total) / (empty * usual), 0, 1));

export function budgeting({ $, esc, store, person, recipes, recipe, when, missed, slots, price, meal, veil, acts, sheet }) {
  const mine = () => person.swipes(), amount = () => (mine() ? readBudget(store.view().people) : null); // only for the two who share it
  const today = () => iso(new Date()), nice = (n) => price.rand(Math.round(n / 10) * 10);
  let read = {};

  function dinnersOf(k, month) { // [{ date, name, r, cost, sold, done }] of one week, as far as it is in the month
    const all = when.days(k).filter((d) => isDate(d.date ?? '') && d.date.startsWith(month)).map((d) => ({ d, end: missed.of(d) })).filter(({ end }) => end?.is !== 'skipped')
      .map(({ d, end }) => ({ date: d.date, name: end?.name || d.name, done: d.date < today() || end?.is === 'cooked' }));
    const dates = [...new Set(all.map((d) => d.date))];
    for (const date of dates) for (const name of slots.apart(date)) if (!all.some((d) => d.date === date && norm(d.name) === norm(name))) all.push({ date, name, done: date < today() });
    const found = all.filter((d) => d.name).map((d) => { const r = recipe(d.name) ?? null; return { ...d, r, sold: !r, cost: (r ? price.of(r) : meal.cost(d.date, d.name))?.n ?? null }; });
    for (const date of dates) for (const name of slots.sidesOn(date, true)) { const r = recipe(name), c = r && price.of(r); if (c && found.some((d) => d.date === date)) found.push({ date, name, r, sold: false, done: date < today(), cost: c.n }); }
    return found;
  }
  function now() { // how the month of the week in view stands, or null without a budget. Kept until something changes
    const budget = amount(), v = store.view(), first = when.days(0)[0]?.date;
    if (!budget || !first) return null;
    const month = monthOf(when.days(), today()), key = [month, today(), veil.hidden().length].join();
    if (read.v === v && read.key === key) return read.sums;
    const week = (date) => Math.floor((Date.parse(date) - Date.parse(first)) / (7 * 864e5)), all = [], end = endOf(month);
    let rest = 0;
    for (let k = week(month + '-01'); k <= week(end); k++) { const list = dinnersOf(k, month); all.push(...list); rest += price.rest(list.filter((d) => d.r).map((d) => d.r)); }
    const from = month === today().slice(0, 7) ? today() : month + '-01', busy = new Set(all.map((d) => d.date)), days = Math.max(0, (Date.parse(end) - Date.parse(from)) / 864e5 + 1);
    const empty = days - [...busy].filter((d) => d >= from).length;
    read = { v, key, sums: { ...sumsOf(all, { budget, rest }), month, empty } };
    return read.sums;
  }
  const inMonth = (m) => (m === today().slice(0, 7) ? 'this month' : 'in ' + new Date(m + '-15T12:00').toLocaleDateString('en-ZA', { month: 'long' }));

  function line() { // on the meal plan
    const s = now();
    return s ? `<button type="button" class="budget${s.over ? ' over' : ''}" data-act="budget">${WALLET}<span><b>~${nice(s.total)}</b> of ${price.rand(s.budget)} ${inMonth(s.month)}</span>${s.over ? `<em>~${nice(s.over)} over</em>` : ''}</button>` : '';
  }
  acts.budget = () => {
    const s = now();
    if (!s) return;
    const row = (label, n) => (n >= 1 ? `<tr><td>${label}</td><td>${price.rand(n)}</td></tr>` : ''), left = s.budget - s.total;
    sheet(`<div class="shut"><h2>Food budget ${esc(inMonth(s.month))}</h2><button class="btn" data-act="close">Close</button></div><div class="in stack">
      <section><table class="costs"><tbody>${row('Dinners cooked', s.cooked)}${row('Dinners planned', s.planned)}${row('Takeaways and eating out', s.sold)}${row('Rest of fresh packs', s.rest)}</tbody><tfoot><tr><th scope="row">Total, estimated</th><td>${price.rand(s.total)}</td></tr><tr><th scope="row">${left < 0 ? 'Over the budget' : 'Left'} of ${price.rand(s.budget)}</th><td>${price.rand(Math.abs(left))}</td></tr></tfoot></table>
      <p class="muted small">Fresh food is sold in packs and the rest does not keep, so the whole pack counts. Breakfast, lunch and other groceries are not in it.</p>
      ${s.unknown.length ? `<p class="muted small">Not counted, because the cost is not known: ${esc(s.unknown.join(', '))}.</p>` : ''}</section>
      <button type="button" class="btn" data-act="prefs" data-at="budget">Change the budget</button></div>`);
  };

  let usual = {};
  function tight() { // for Auto suggest
    const s = now(), all = recipes();
    if (!s) return 0;
    if (usual.of !== all) { const costs = all.filter((r) => !r.types.some((t) => ['dessert', 'side', 'spice', 'drink'].includes(t))).map((r) => price.of(r)?.n).filter(Boolean).sort((a, b) => a - b); usual = { of: all, n: costs[Math.floor(costs.length / 2)] ?? 0 }; }
    return tightOf(s, s.empty, usual.n);
  }
  return { line, tight };
}

// The question in Preferences, for the two who share the budget
export function budgetQuestion({ $, store, person }) {
  let typed = null;
  const field = () => $('#sheet [name=budget]'), take = () => { if (field()) typed = field().value; };
  return {
    start: () => { typed = String(readBudget(store.view().people) ?? ''); },
    take,
    html: () => (person.swipes() ? `<section class="query" data-ask="budget"><h3 id="ask-budget">What is your food budget for a month?</h3><p class="muted">For you and ${person.me() === 'Ryan' ? 'Micaela' : 'Ryan'} together, in rand. It counts dinners and takeaways. Leave it empty for no budget.</p><div class="with"><input class="field" name="budget" inputmode="numeric" maxlength="10" autocomplete="off" aria-labelledby="ask-budget" value="${typed.replace(/[^\dRr.,\s]/g, '')}" placeholder="4000"></div><p class="problem" role="alert"></p></section>` : ''),
    complete() { // true when it can be saved, else it says so there
      take();
      if (!person.swipes() || !typed.trim() || randOf(typed) >= 1) return true;
      const at = $('#sheet [data-ask=budget]'); $('.problem', at).textContent = 'Type an amount in rand, such as 4000, or leave it empty.'; at.scrollIntoView({ block: 'nearest' });
      return false;
    },
    save() {
      const rand = Math.round(randOf(typed) ?? 0) || null;
      if (person.swipes() && rand !== readBudget(store.view().people)) store.add({ doc: 'people', do: 'budget', rand });
    },
  };
}
