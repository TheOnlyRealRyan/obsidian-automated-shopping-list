// What was eaten beside the recipes. A dinner without one (takeaways, leftovers, eating out) can say where it came from, what it
// was, what it cost and its macros; the plan goes on showing only its name. The Macros tab is Ryan's: breakfast, lunch, and dinner,
// which starts from the dinner plan. What is changed there counts only in the macros and never touches the plan.
// The note is read and written in mealnote.js, and tracker.js adds everything up for Analytics.
import { norm } from './vault.js';
import { lib, macros as M } from './vault-scripts.js';
import { listFrom } from './macros.js';
import { MACROS, MY_DINNER, numberOf, readMeals } from './mealnote.js';
import { iso, shortDay, spoken } from './dates.js';
import { OWNER } from './people.js';
import { isDish } from './missed.js';
import { total } from './tally.js';

const SOLD = ['takeaways', 'eating out'];
export const isSold = (name) => SOLD.includes(norm(name));

// Breakfast and lunch foods that no recipe needs. The same columns as the note Ingredient Macros, where a row with the same name wins
const EXTRA = M.parseList(`| Ingredient | kcal | Protein | Carbs | Fat | Weights |
| --- | --- | --- | --- | --- | --- |
| toast | 290 | 9 | 54 | 4 | each 30, slice 30 |
| bread roll | 270 | 9 | 50 | 3.5 | each 60 |
| yogurt | 61 | 3.5 | 4.7 | 3.3 | each 150 |
| coffee | 1 | 0.1 | 0 | 0 | each 240 |
| tea | 1 | 0 | 0.3 | 0 | each 240 |
| cappuccino | 40 | 2.2 | 3.3 | 2 | each 240 |
| latte | 54 | 3 | 4.3 | 2.8 | each 300 |
| weetbix | 342 | 10.6 | 62 | 2 | each 19 |
| weet-bix | 342 | 10.6 | 62 | 2 | each 19 |
| cereal | 370 | 8 | 80 | 2 | each 40, 100 ml 15 |
| muesli | 370 | 10 | 65 | 8 | each 50, 100 ml 40 |
| granola | 470 | 11 | 60 | 20 | each 50, 100 ml 50 |
| boiled rice | 130 | 2.7 | 28 | 0.3 | each 160, 100 ml 65 |
| boiled pasta | 158 | 5.8 | 31 | 0.9 | each 180, 100 ml 56 |
| jam | 278 | 0.4 | 69 | 0.1 | 100 ml 130 |
| ham | 145 | 21 | 1.5 | 6 | each 25, slice 25 |
| tuna | 116 | 26 | 0 | 1 | each 120, can 120 |
| avocado | 160 | 2 | 8.5 | 14.7 | each 140 |
| avo | 160 | 2 | 8.5 | 14.7 | each 140 |
| biltong | 250 | 50 | 2 | 5 | each 30 |
| rusk | 430 | 9 | 65 | 15 | each 35 |
| wrap | 310 | 8 | 50 | 8 | each 60 |
| orange juice | 45 | 0.7 | 10.4 | 0.2 | each 250, 100 ml 104 |
| whey protein | 390 | 78 | 8 | 6 | each 30 |
| protein shake | 50 | 8 | 3 | 1 | each 300 |`);
export const foods = (note) => new Map([...EXTRA, ...listFrom(note)]); // the vault's own rows win

// "2 eggs, 1 slice toast and 10 g butter": { v: the sum, or null as long as one of them is not known, unknown, loose: those without an amount }
export function weigh(text, list) {
  const parts = String(text).split(/[\n;+]|,(?!\d)|\s(?:and|with|on)\s/i).map((s) => s.trim().replace(/^an?\s+/i, '1 ').replace(/^half\s+(?:an?\s+)?/i, '0.5 ').replace(/\bcooked (?=rice|pasta)/i, 'boiled ')).filter(Boolean);
  const loose = parts.filter((p) => !/^[\d½¼¾⅓⅔]/.test(p)), sum = M.calculate(parts.filter((p) => !loose.includes(p)), list, lib);
  return { v: sum.items.length && !loose.length && !sum.unknown.length ? M.round(sum.total) : null, unknown: sum.unknown, loose };
}

export const energy = (v) => Math.round(v.protein * 4 + v.carbs * 4 + v.fat * 9);

// The macros to save from what was typed and what was suggested: { kcal, protein, carbs, fat, est } or { wrong }
export function settle(typed, suggested) {
  const got = Object.fromEntries(MACROS.map((k) => [k, String(typed[k] ?? '').trim()])), any = Object.values(got).some(Boolean);
  if (Object.values(got).some((v) => v && !/^\d+([.,]\d+)?$/.test(v))) return { wrong: 'Type numbers only for the macros.' };
  const v = Object.fromEntries(MACROS.map((k) => [k, got[k] ? numberOf(got[k]) : suggested?.[k] ?? null]));
  if (got.kcal || !any) return { ...v, est: v.kcal !== null && (!any || MACROS.some((k) => !got[k] && v[k] !== null)) && suggested?.est !== false };
  if (['protein', 'carbs', 'fat'].some((k) => v[k] === null)) return { wrong: 'Add the kcal, or all three of protein, carbs and fat.' };
  return { ...v, kcal: energy(v), est: MACROS.slice(1).some((k) => !got[k]) };
}

export const macrosOf = (e) => (e && e.kcal !== null ? { kcal: e.kcal, protein: e.protein, carbs: e.carbs, fat: e.fat, own: !e.est } : null);

// Every dinner of one date: [{ name, planned }]. What was cooked, and what else is on the plan. `planned` is one that is still to come;
// a recipe on a day that is over counts only once it is known to be cooked, and what is not cooked at all counts as eaten
export function dinnersOn(date, { cooked, plan, weeks, isRecipe, today }) {
  const names = new Map(cooked.filter((c) => c.day === date).map((c) => [norm(c.name), { name: c.name, planned: false }])), note = weeks.days.get(date);
  for (const [name, said] of [[plan.find((d) => d.date === date)?.name, ''], [note?.name, note?.said]]) {
    if (!name || said === 'no' || names.has(norm(name))) continue;
    if (date < today && isRecipe(name) && said !== 'yes') continue;
    names.set(norm(name), { name, planned: date > today || (date === today && isDish(name) && said !== 'yes') });
  }
  return [...names.values()];
}

// Of the dinners recorded for a day, those that Ryan's own dinner names. With another name altogether it still stands for what was
// bought, so a takeaway called "Pizza" keeps its place and cost, but a recipe that was not eaten does not count
export const partsOf = (name, dinners) => { const same = dinners.filter((d) => norm(name).includes(norm(d.name))); return same.length ? same : dinners.filter((d) => isSold(d.name)); };

const SUB = ['breakfast', 'lunch', 'dinner'];
const labelOf = (meal) => (meal === MY_DINNER ? 'dinner' : meal);
export const servingsOf = (e) => Number(e?.details.match(/^(\d+(?:\.\d+)?) servings?$/)?.[1] ?? 1);
export const scaled = (v, n) => (n === 1 ? v : { ...v, ...Object.fromEntries(MACROS.map((k) => [k, v[k] === null || v[k] === undefined ? null : Math.round(v[k] * n)])) });
const g = (n) => Math.round(n ?? 0);
export const say = (v) => `${v.own ? '' : '~'}${g(v.kcal)} kcal`;

export function meals({ $, esc, cap, store, person, wide, when, recipes, recipe, food, price, pages, acts, forms, sheet, toast, refresh, route }) {
  const mine = () => person.me() === OWNER; // breakfast and lunch are only for Ryan
  const today = () => iso(new Date());
  let kept = {};
  function all() { // the note, read once for each change
    const text = store.view().meals;
    if (kept.text !== text) { const list = readMeals(text); kept = { text, list, by: new Map(list.map((m) => [m.date + m.meal, m])) }; }
    return kept;
  }
  const get = (date, meal) => all().by.get(date + meal) ?? null;
  const entry = (date, name) => { const e = date && get(date, 'dinner'); return e && !recipe(name) && norm(e.name) === norm(name) ? e : null; }; // details of a dinner that is no longer on that day do not count
  let foodList = {};
  const list = () => { const note = store.view().macros; if (foodList.note !== note) foodList = { note, map: foods(note) }; return foodList.map; };

  // ---------- one dinner ----------

  const about = (e) => (e ? [e.from, e.details, e.cost === null ? '' : price.rand(e.cost)].filter(Boolean).join(', ') : '');
  const cost = (date, name) => { const e = entry(date, name); return e && e.cost !== null ? { n: e.cost, own: true } : null; };
  const macros = (date, name) => macrosOf(entry(date, name));
  const short = (date, name) => { const c = cost(date, name); return c ? price.rand(c.n) : ''; };
  const button = (date, name, main) => (date && name && !recipe(name) ? `<button class="btn${main && !entry(date, name) ? ' main' : ''}" data-act="meal" data-date="${date}" data-meal="dinner" data-name="${esc(name)}">${entry(date, name) ? 'Change details' : 'Add details'}</button>` : '');
  // The change that takes the details along when two days of the plan trade dinners. It is its own undo
  const follow = (a, z) => (a?.date && z?.date && a.date !== z.date && (entry(a.date, a.name) || entry(z.date, z.name)) ? [{ doc: 'meals', do: 'meal-swap', date: a.date, date2: z.date }] : []);
  const drop = (date, name) => (entry(date, name) ? [{ doc: 'meals', do: 'meal', date, meal: 'dinner', to: null }] : []);

  function dinners(date) { // with their macros, for the day as a whole
    const known = { cooked: when.cooked(), plan: when.days(0), weeks: when.weeks(), isRecipe: (n) => !!recipe(n), today: today() };
    return dinnersOn(date, known).map((d) => { const r = recipe(d.name) ?? null; return { ...d, date, meal: 'dinner', r, e: r ? null : entry(date, d.name), v: r ? food.serving(r) : macros(date, d.name), cost: r ? price.of(r) : cost(date, d.name) }; });
  }

  function fromPlan(date, only = '') { // the dinners of the plan as one meal, or null: { name, v, missing: names without macros, was }
    const was = dinners(date).filter((d) => !only || norm(d.name) === norm(only)), some = was.filter((d) => d.v);
    return was.length ? { name: was.map((d) => d.name).join(' and '), v: some.length ? total(some.map((d) => d.v)) : null, missing: was.filter((d) => !d.v).map((d) => d.name), was } : null;
  }

  // ---------- the form ----------

  const textOf = (e) => (e.meal === 'dinner' ? e.details : e.name);
  // What the macros are likely to be: { v, why }, from the same entry, a recipe, the last time, or the amounts that were typed
  function suggest({ date, meal, name, text, from, n = 1 }) {
    const now = meal === 'dinner' ? entry(date, name) : get(date, meal), t = norm(text), sold = meal === 'dinner' && isSold(name);
    if (now?.est && norm(textOf(now)) === t && norm(now.from) === norm(from) && (meal !== MY_DINNER || servingsOf(now) === n)) return { v: macrosOf(now), why: 'Estimated before. Type over it to change it.' };
    if (!t && (meal !== 'dinner' || sold || norm(name) === 'leftovers')) return { v: null, why: '' };
    const whole = meal === MY_DINNER && fromPlan(date), p = whole && norm(whole.name) !== t ? fromPlan(date, text) : whole, amount = n === 1 ? '' : ` for ${n} servings`;
    if (p && norm(p.name) === t && (p.v || p.missing.some((x) => !recipe(x)))) return p.v ? { v: scaled(p.v, n), why: `${p.was.length > 1 ? 'Everything recorded for this day' : 'From the dinner plan'}${amount}.${p.missing.length ? ` ${p.missing.join(' and ')} has no macros yet.` : ''}` } : { v: null, why: `${p.name} has no macros yet, so type them here.` };
    const r = recipe(text), serving = r && food.serving(r);
    if (serving && !sold) return { v: scaled(serving, n), why: `${n === 1 ? 'One serving' : n + ' servings'} of ${r.name}.` };
    const before = all().list.filter((m) => m.date !== date && m.kcal !== null && (meal === 'dinner') === (m.meal === 'dinner') && norm(textOf(m)) === t && (meal !== 'dinner' || (norm(m.name) === norm(name) && norm(m.from) === norm(from)))).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    if (before) return { v: scaled(macrosOf(before), n / servingsOf(before)), why: `The same as on ${spoken(before.date)}${amount}.` };
    if (sold || !t) return { v: null, why: '' };
    const w = weigh(text, list());
    if (w.v) return { v: { ...scaled(w.v, n), own: false }, why: `Estimated from the amounts${amount}.` };
    return { v: null, why: w.unknown.length ? `No macros known for ${w.unknown.join(', ')}, so type them here.` : /\d/.test(text) && w.loose.length ? `Give an amount for ${w.loose.join(', ')} to get an estimate.` : 'Give amounts, such as 2 eggs, 1 slice toast, to get an estimate.' };
  }

  const LABEL = { takeaways: ['What you ordered', 'Quarter chicken and chips'], 'eating out': ['What you had', 'Ribs and chips'], leftovers: ['What was left over', 'Lasagna'] };
  function formHtml({ date, meal, name = '' }) {
    const dinner = meal === 'dinner', sold = dinner && isSold(name), mineToo = meal === MY_DINNER, e = dinner ? entry(date, name) : get(date, meal), had = e ? textOf(e) : (mineToo && fromPlan(date)?.name) || '', s = suggest({ date, meal, name, text: had, from: e?.from ?? '', n: servingsOf(e) });
    const [label, hint] = dinner ? LABEL[norm(name)] ?? ['What was in it', ''] : ['What you had', '2 eggs, 1 slice toast, 10 g butter'];
    const known = [...new Map(all().list.filter((m) => (m.meal === 'dinner') === dinner && (!dinner || norm(m.name) === norm(name)) && textOf(m)).reverse().map((m) => [norm(textOf(m)), textOf(m)])).values()];
    const options = [...known, ...(sold ? [] : recipes().filter((r) => food.serving(r)).map((r) => r.name))], places = [...new Set(all().list.map((m) => m.from).filter(Boolean))];
    const again = dinner ? [] : [...new Map(all().list.filter((m) => m.meal === meal && m.date !== date).sort((a, b) => (a.date < b.date ? 1 : -1)).map((m) => [norm(m.name), m.name])).values()].slice(0, 4);
    const values = (list, id) => `<datalist id="${id}">${list.map((o) => `<option value="${esc(o)}"></option>`).join('')}</datalist>`;
    return `<form data-form="meal" data-date="${date}" data-meal="${meal}" data-name="${esc(name)}" novalidate>
      ${sold ? `<label><span>${norm(name) === 'takeaways' ? 'Where it came from' : 'Where you ate'}</span><input class="field" name="from" maxlength="80" list="meal-places" autocomplete="off" value="${esc(e?.from)}" placeholder="Name of the place"></label>${values(places, 'meal-places')}` : ''}
      <label><span>${label}</span><input class="field" name="text" maxlength="300" list="meal-had" autocomplete="off" value="${esc(had)}" placeholder="${esc(hint)}">${dinner ? '' : '<small>Amounts give an estimate. A recipe or an earlier meal fills in its own macros.</small>'}</label>${values(options, 'meal-had')}
      ${again.length ? `<div class="row again" role="group" aria-label="Had before">${again.map((t) => `<button type="button" class="chip" data-act="meal-again" data-text="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}
      ${dinner ? `<label><span>Cost for everyone, in rand</span><input class="field short" name="cost" inputmode="decimal" autocomplete="off" value="${e?.cost ?? ''}"></label>` : ''}
      ${mineToo ? `<label><span>Servings</span><input class="field short" name="servings" inputmode="decimal" autocomplete="off" value="${servingsOf(e)}"></label>` : ''}
      <fieldset><legend>Macros${dinner ? ' for one person' : ''}</legend><div class="four">${MACROS.map((k) => `<label><span>${k === 'kcal' ? k : cap(k) + ', g'}</span><input class="field" name="${k}" inputmode="decimal" autocomplete="off" value="${e && !e.est ? e[k] ?? '' : ''}" placeholder="${s.v?.[k] ?? ''}"></label>`).join('')}</div><small class="muted" data-why role="status">${esc(s.why)}</small></fieldset>
      <p class="problem" role="alert"></p><div class="row"><button class="btn main">Save</button>${e ? `<button type="button" class="btn" data-act="meal-off" data-date="${date}" data-meal="${meal}">${mineToo && fromPlan(date) ? 'Undo my changes' : 'Remove'}</button>` : ''}</div></form>`;
  }
  const read = (f) => ({ date: f.dataset.date, meal: f.dataset.meal, name: f.dataset.name, text: f.elements.text.value.trim(), from: f.elements.from?.value.trim() ?? '', n: numberOf(f.elements.servings?.value) || 1 });
  function hint(f) { // the greyed figures follow what is typed
    const s = suggest(read(f));
    for (const k of MACROS) f.elements[k].placeholder = s.v?.[k] ?? '';
    $('[data-why]', f).textContent = s.why;
  }
  document.addEventListener('input', (e) => { const f = e.target.closest?.('[data-form=meal]'); if (f && ['text', 'from', 'servings'].includes(e.target.name)) hint(f); });
  acts['meal-again'] = (b) => { b.form.elements.text.value = b.dataset.text; for (const k of MACROS) b.form.elements[k].value = ''; hint(b.form); };

  const title = (date, meal, name) => `<div class="shut"><h2>${esc(meal === 'dinner' ? name : cap(labelOf(meal)))}</h2><button class="btn" data-act="close">Close</button></div>`;
  function open({ date, meal, name }, then = null) {
    sheet(`${title(date, meal, name)}<div class="in"><p class="muted" style="margin-bottom:14px">${esc(spoken(date))}</p>${formHtml({ date, meal, name })}${meal === 'dinner' ? '' : `<div class="whole">${dayHtml(date)}</div>`}</div>`, '', then);
  }
  acts.meal = (b) => open(b.dataset);

  forms.meal = (f, d, wrong) => {
    const m = read(f), dinner = m.meal === 'dinner', typed = String(d.get('cost') ?? '').trim(), s = suggest(m).v, label = cap(labelOf(m.meal)), mineToo = m.meal === MY_DINNER, times = String(d.get('servings') ?? '').trim();
    if (!dinner && !m.text) return wrong(`Say what you had for ${label.toLowerCase()}.`);
    if (times && (!/^\d+([.,]\d+)?$/.test(times) || !numberOf(times) || numberOf(times) > 20)) return wrong('Type the servings as a number, such as 1.5.');
    if (typed && !/^R?\s*\d[\d\s]*([.,]\d{1,2})?$/i.test(typed)) return wrong('Type the cost as an amount in rand, such as 240.');
    const v = settle(Object.fromEntries(MACROS.map((k) => [k, d.get(k)])), s && { ...s, est: !s.own });
    if (v.wrong) return wrong(v.wrong);
    if (dinner && !m.text && !m.from && !typed && v.kcal === null) return wrong('Fill in at least one of these.');
    const same = mineToo && m.n === 1 && norm(m.text) === norm(fromPlan(m.date)?.name) && !MACROS.some((k) => String(d.get(k)).trim()); // nothing differs, so the plan goes on counting
    store.add({ doc: 'meals', do: 'meal', date: m.date, meal: m.meal, to: same ? null : { name: dinner ? m.name : m.text, from: m.from, details: dinner ? m.text : m.n === 1 ? '' : `${m.n} servings`, cost: typed ? numberOf(typed) : null, ...v } });
    if ($('#sheet').open) $('#sheet').close();
    toast(same ? 'Dinner counts as it is on the dinner plan.' : `${dinner ? m.name : label} saved${v.kcal === null ? ', without macros' : ''}.`);
  };
  acts['meal-off'] = (b) => {
    const { date, meal } = b.dataset, was = get(date, meal), op = (to) => store.add({ doc: 'meals', do: 'meal', date, meal, to });
    if (!was) return;
    op(null); if ($('#sheet').open) $('#sheet').close();
    toast(meal === 'dinner' ? `Details of ${was.name} removed.` : meal === MY_DINNER && fromPlan(date) ? 'Dinner counts as it is on the dinner plan again.' : `${cap(labelOf(meal))} removed.`, ['Undo', () => op(was)], 8000);
  };

  // ---------- the Macros tab: breakfast, lunch and dinner ----------

  const nav = () => `<nav class="meal-nav" aria-label="Meals">${SUB.map((m) => `<a href="#/meals/${m}"${m === labelOf(kind()) ? ' aria-current="page"' : ''}>${cap(m)}</a>`).join('')}</nav>`;
  let day = null; // the date in the panel
  const kind = () => ({ lunch: 'lunch', dinner: MY_DINNER })[route()[1]] ?? 'breakfast';
  const inView = () => { const days = [...new Set(when.days().map((d) => d.date).filter(Boolean))]; if (!days.includes(day)) day = days.includes(today()) ? today() : days[0] ?? null; return days; };

  function had(date) { // dinner as Ryan changed it, in place of what is on the plan, or null
    const e = get(date, MY_DINNER);
    if (!e) return null;
    const was = partsOf(e.name, dinners(date)), costs = was.map((d) => d.cost).filter(Boolean);
    return [{ date, meal: 'dinner', name: e.name, r: recipe(e.name) ?? null, e, v: macrosOf(e), was, cost: costs.length ? { n: costs.reduce((n, c) => n + c.n, 0), own: costs.every((c) => c.own) } : null }];
  }

  function dayHtml(date) { // all three meals and the total
    const rows = [...['breakfast', 'lunch'].map((k) => { const e = get(date, k); return { label: cap(k), text: e?.name ?? '', v: macrosOf(e) }; }), ...(had(date) ?? (dinners(date).length ? dinners(date) : [{ name: '' }])).map((d) => ({ label: 'Dinner', text: d.name + (d.planned ? ', planned' : ''), v: d.v ?? null }))];
    const some = rows.filter((r) => r.v), cells = (v) => MACROS.map((k) => `<td>${v && v[k] !== null ? g(v[k]) : ''}</td>`).join('');
    return `<h3>The whole day</h3><div class="scroll"><table class="costs macros"><thead><tr><th scope="col">Meal</th><th scope="col">kcal</th><th scope="col">Protein</th><th scope="col">Carbs</th><th scope="col">Fat</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${r.label}<small>${esc(r.text || 'Nothing yet')}</small></td>${cells(r.v)}</tr>`).join('')}</tbody>${some.length ? `<tfoot><tr><th scope="row">Total</th>${cells(total(some.map((r) => r.v)))}</tr></tfoot>` : ''}</table></div>${rows.some((r) => r.text && !r.v) ? '<p class="muted">A meal without figures has no macros yet and is not in the total.</p>' : ''}`;
  }
  function weekHtml() {
    const days = inView(), meal = kind(), label = labelOf(meal);
    return days.map((date) => {
      const e = get(date, meal) ?? (meal === MY_DINNER ? fromPlan(date) : null), v = e?.was ? e.v : macrosOf(e);
      return `<li class="day${date === today() ? ' today' : ''}"><button data-act="meal-day" data-date="${date}" aria-pressed="${wide.matches && date === day}"${date === today() ? ' aria-current="date"' : ''}><span class="node${e ? '' : ' empty'}"${e ? ' style="--c:var(--accent)"' : ''}></span><span class="when">${esc(shortDay({ day: date }))}</span><span class="what${e ? '' : ' empty'}">${esc(e?.name || `Add ${label}`)}</span><span class="info">${v ? say(v) + (v.protein === null ? '' : `<small>${g(v.protein)} g protein</small>`) : ''}</span></button></li>`;
    }).join('');
  }
  const panelHtml = () => { inView(); return day ? `<h2>${esc(cap(labelOf(kind())))}, ${esc(spoken(day))}</h2><div class="slot">${formHtml({ date: day, meal: kind() })}</div>${dayHtml(day)}` : ''; };
  acts['meal-day'] = (b) => { day = b.dataset.date; if (wide.matches) refresh(); else open({ date: day, meal: kind() }); };
  pages.meals = {
    title: 'Macros',
    html: () => `<div class="plan"><section class="week"><div class="top"><h1>Macros</h1><a class="btn" href="#/analytics/macros">See the charts</a></div>${nav()}<div class="weeks" data-part="weeks">${when.nav()}</div><ol data-part="meal-week">${weekHtml()}</ol><p class="muted only">${kind() === MY_DINNER ? 'Starts from the dinner plan. What you change here counts only in your macros, and the plan stays as it is.' : 'Only on your profile.'}</p>${kind() === MY_DINNER ? '<div data-part="fits"></div>' : ''}</section><section class="panel" aria-label="${cap(labelOf(kind()))}"><div class="inner meal" data-part="meal-day">${panelHtml()}</div></section></div>`,
    after: refresh,
    parts: { weeks: () => when.nav(), 'meal-week': weekHtml, 'meal-day': panelHtml },
  };

  // ---------- everything up to today, for the tracker ----------

  let history = {}, plain = {};
  const datesSoFar = () => [...new Set([...when.cooked().map((c) => c.day), ...when.weeks().days.keys(), ...when.days(0).map((d) => d.date), ...all().list.map((m) => m.date)].filter((d) => d && d <= today()))].sort();
  function dinnersSoFar() { // as they are recorded for everyone, without Ryan's own changes
    const v = store.view(), now = today();
    if (plain.v !== v || plain.now !== now) plain = { v, now, list: datesSoFar().flatMap((date) => dinners(date).filter((d) => !d.planned)) };
    return plain.list;
  }
  function eaten() { // [{ date, meal, name, r, e, v, cost }], oldest first
    const v = store.view(), now = today();
    if (history.v === v && history.now === now) return history.list;
    const out = datesSoFar().flatMap((date) => [...(mine() ? ['breakfast', 'lunch'] : []).map((meal) => get(date, meal)).filter(Boolean).map((e) => ({ date, meal: e.meal, name: e.name, r: recipe(e.name) ?? null, e, v: macrosOf(e), cost: null })), ...(mine() && had(date) ? had(date) : dinners(date).filter((d) => !d.planned))]);
    history = { v, now, list: out };
    return out;
  }

  return { about, cost, macros, short, button, follow, drop, open, entry, eaten, dinnersSoFar, mine };
}
