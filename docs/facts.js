// The week in numbers, under the plan: how many days have a dinner, what they cost, and what is in them.
import { norm } from './vault.js';

const mean = (list) => list.reduce((n, x) => n + x, 0) / list.length;
const top = (list) => list.reduce((a, b) => (b.n > a.n ? b : a));
export const hours = (min) => [Math.floor(min / 60) && Math.floor(min / 60) + ' h', Math.round(min % 60) && Math.round(min % 60) + ' min'].filter(Boolean).join(' ') || '0 min';

// `dinners`: [{ date, name, r, cost: { n, own } or null, food: { protein, own } or null }], r is null without a recipe, which has a cost and food only if its details say so.
// Returns [{ label, value, text }] and `left`, the names that have neither a recipe nor details to count
export function factsOf(dinners, { days, rand }) {
  const rows = [], add = (label, value, text) => rows.push({ label, value, text });
  const filled = new Set(dinners.map((d) => d.date)).size, count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
  add('Days with a dinner', `${filled} of ${days}`, filled === days ? 'The whole week is covered' : `${count(days - filled, 'day')} without one`);
  const got = (key) => dinners.filter((d) => d[key]).map((d) => ({ ...d[key], name: d.r?.name ?? d.name }));
  const cost = got('cost'), food = got('food'), time = dinners.filter((d) => d.r?.minutes).map((d) => ({ n: d.r.minutes, name: d.r.name }));
  const more = (list, say) => (list.length > 1 && list.some((x) => x.n !== list[0].n) ? say(top(list)) : ''); // the one that stands out, if any does
  if (cost.length) add('Cost', (cost.every((c) => c.own) ? '' : '~') + rand(cost.reduce((n, c) => n + c.n, 0)), [cost.length > 1 && `About ${rand(mean(cost.map((c) => c.n)))} a dinner.`, more(cost, (x) => `${x.name} costs the most, ${rand(x.n)}.`)].filter(Boolean).join(' '));
  if (time.length) add('Time to cook', hours(time.reduce((n, t) => n + t.n, 0)), more(time, (x) => `${x.name} takes the longest, ${hours(x.n)}.`));
  if (food.length) {
    const sign = food.every((f) => f.own) ? '' : '~', of = (key) => food.map((f) => ({ n: f[key] ?? 0, name: f.name }));
    add('Protein a serving', `${sign}${Math.round(mean(food.map((f) => f.protein ?? 0)))} g`, more(of('protein'), (x) => `On average. ${x.name} has the most, ${Math.round(x.n)} g.`));
  }
  return { rows, left: [...new Map(dinners.filter((d) => d.bare ?? (!d.r && !d.cost && !d.food)).map((d) => [norm(d.name), d.name])).values()] };
}

// A dinner with what its sides add: their cost, and the protein of those that this person has. An unknown one is left out
export function withSides(d, cost, food) {
  const sum = (own, more, keys) => { const all = [own, ...more].filter(Boolean); return all.length ? { ...own, ...Object.fromEntries(keys.map((k) => [k, all.reduce((n, x) => n + (x[k] ?? 0), 0)])), own: all.every((x) => x.own) } : null; };
  return { ...d, bare: !d.r && !d.cost && !d.food, cost: sum(d.cost, cost, ['n']), food: d.food && sum(d.food, food, ['kcal', 'protein', 'carbs', 'fat']) };
}

export function facts({ sides, esc, person, plan, recipe, when, missed, price, food, meal }) {
  return () => {
    const days = plan(), ends = days.map((d) => ({ d, end: missed.of(d) })).filter(({ end }) => end?.is !== 'skipped');
    const dinners = ends.map(({ d, end }) => ({ date: d.date ?? d.day, name: end?.name || d.name })).filter((d) => d.name)
      .map((d) => { const r = recipe(d.name) ?? null; return { ...d, r, cost: r ? price.of(r) : meal.cost(d.date, d.name), food: !person.macros() ? null : r ? food.serving(r) : meal.macros(d.date, d.name) }; })
      .map((d, i, list) => { const first = list.findIndex((x) => x.date === d.date) === i, of = (all) => (first ? sides(d.date, all) : []).map((n) => recipe(n)).filter(Boolean); return withSides(d, of(true).map(price.of), person.macros() ? of(false).map(food.portion) : []); });
    if (!dinners.length) return `<p class="muted">${when.at < 0 ? 'No dinners recorded. Choose a day to add one.' : `Cost${person.macros() ? ', cooking time and protein' : ' and cooking time'} show here once a dinner is planned.`}</p>`;
    const { rows, left } = factsOf(dinners, { days: new Set(days.map((d) => d.date ?? d.day)).size, rand: price.rand });
    return `<dl>${rows.map((x) => `<div><dt>${x.label}</dt><dd><b>${esc(x.value)}</b></dd>${x.text ? `<dd class="more">${esc(x.text)}</dd>` : ''}</div>`).join('')}</dl>${left.length ? `<p class="muted">Not counted, because there is no recipe and no details: ${esc(left.join(', '))}.</p>` : ''}`;
  };
}
