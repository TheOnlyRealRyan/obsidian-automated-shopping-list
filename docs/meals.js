// What was eaten beside the recipes. A dinner without one (takeaways, leftovers, eating out) can say where it came from, what it
// was, what it cost and its macros; the plan goes on showing only its name. Ryan's own meals, one line for each food, are on the
// Macros page (eating.js) and count only there, with what the meal plan has for them. The note is read and written in mealnote.js, and tracker.js adds everything up.
import { norm } from './vault.js';
import { tidy } from './intake.js';
import { MACROS, MY_DINNER, numberOf, readMeals } from './mealnote.js';
import { iso, spoken } from './dates.js';
import { isDish } from './missed.js';
import { total } from './tally.js';

const SOLD = ['takeaways', 'eating out'];
export const isSold = (name) => SOLD.includes(norm(name));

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
// the dinner of today counts already. A recipe on a day that is over counts once it is in the history, and what is not cooked at all counts as eaten
export function dinnersOn(date, { cooked, plan, weeks, isRecipe, today }) {
  const names = new Map(cooked.filter((c) => c.day === date).map((c) => [norm(c.name), { name: c.name, planned: false }])), note = weeks.days.get(date);
  for (const [name, said] of [[plan.find((d) => d.date === date)?.name, ''], [note?.name, note?.said]]) {
    if (!name || said === 'no' || names.has(norm(name))) continue;
    if (date < today && isRecipe(name) && said !== 'yes') continue;
    names.set(norm(name), { name, planned: date > today });
  }
  return [...names.values()];
}

// Of the dinners recorded for a day, those that Ryan's own dinner names. With another name altogether it still stands for what was
// bought, so a takeaway called "Pizza" keeps its place and cost, but a recipe that was not eaten does not count
export const partsOf = (name, dinners) => { const same = dinners.filter((d) => norm(name).includes(norm(d.name))); return same.length ? same : dinners.filter((d) => isSold(d.name)); };

export const say = (v) => `${v.own ? '' : '~'}${Math.round(v.kcal ?? 0)} kcal`;

export function meals({ prefs, $, esc, cap, store, person, wide, when, recipes, recipe, food, price, separate, energy, pages, acts, forms, shared, sheet, toast, refresh, route, ready }) { // ready(): brings the Macros page, which is not there from the start (later.js)
  let eat = null; // the Macros page, from begin()
  const mine = () => person.macros(); // whoever switched the macros on has a page for their own meals
  const today = () => iso(new Date());
  let kept = {};
  function all() { // the notes, read once for each change: the details of dinners, and what this person ate, which can be a note of their own
    const { meals: text, log } = store.view();
    if (kept.text !== text || kept.log !== log) {
      const list = store.log === 'meals' ? readMeals(text) : [...readMeals(text).filter((m) => m.meal === 'dinner'), ...readMeals(log)], by = new Map();
      for (const m of list) by.set(m.date + m.meal, [...(by.get(m.date + m.meal) ?? []), m]);
      kept = { text, log, list, by };
    }
    return kept;
  }
  const rows = (date, meal) => all().by.get(date + meal) ?? [], get = (date, meal) => rows(date, meal)[0] ?? null;
  const entry = (date, name) => { const e = date && get(date, 'dinner'); return e && !recipe(name) && norm(e.name) === norm(name) ? e : null; }; // details of a dinner that is no longer on that day do not count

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

  // Someone's own dinner of a day: a separate one from the meal plan, or the one that Abby joins, if there is one, in place of the usual dinner
  function mineOn(date) {
    const s = mine() ? separate(date) ?? separate.joined(date) : null;
    return withSides(date, s ? [separateOn(date, s)] : dinners(date));
  }
  function separateOn(date, s) {
    const r = recipe(s.name) ?? null, now = today(), made = s.made || when.cooked().some((c) => c.day === date && norm(c.name) === norm(s.name));
    return { name: s.name, date, meal: 'dinner', planned: date > now && !made, r, e: null, v: r ? food.serving(r) : null, cost: r ? price.of(r) : null };
  }
  // The sides and desserts of the plan count with the dinner, one portion of each. One that is in the history as well counts once
  function withSides(date, list) {
    const more = mine() ? separate.sides(date).filter((n) => !list.some((d) => norm(d.name) === norm(n))) : [];
    return [...list, ...more.map((name) => {
      const r = recipe(name) ?? null, items = r ? [] : eat.intake(name), known = items.length && items.every((x) => x.v);
      return { name, date, meal: 'dinner', planned: date > today(), r, e: null, v: r ? food.portion(r) : known ? { ...total(items.map((x) => x.v)), own: false } : null, cost: r ? price.of(r) : null };
    })];
  }

  // The dinners of the plan as lines of a meal, before anything is changed there
  const planned = (date) => mineOn(date).map((d) => ({ name: d.name, from: '', details: '', cost: null, ...tidy(d.v ?? {}), est: !!d.v && !d.v.own, planned: d.planned, about: d.e?.details ?? '' })); // about: what a takeaway was, for its vitamins

  // ---------- the form ----------

  // What the macros of a dinner without a recipe are likely to be: { v, why }, from the same entry, a recipe, the last time, or the foods that were typed
  function suggest({ date, name, text, from }) {
    const now = entry(date, name), t = norm(text), sold = isSold(name);
    if (now?.est && norm(now.details) === t && norm(now.from) === norm(from)) return { v: macrosOf(now), why: 'Estimated before. Type over it to change it.' };
    if (!t && !sold && norm(name) !== 'leftovers') return { v: null, why: '' };
    const r = recipe(text), serving = r && food.serving(r);
    if (serving && !sold) return { v: serving, why: `One serving of ${r.name}.` };
    const before = all().list.filter((m) => m.date !== date && m.kcal !== null && m.meal === 'dinner' && norm(m.details) === t && norm(m.name) === norm(name) && norm(m.from) === norm(from)).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    if (before) return { v: macrosOf(before), why: `The same as on ${spoken(before.date)}.` };
    if (sold || !t) return { v: null, why: '' };
    if (!eat) return { v: null, why: '' };
    const items = eat.intake(text), open = items.filter((x) => !x.v).map((x) => x.food);
    if (!open.length) return { v: { ...tidy(total(items.map((x) => x.v))), own: false }, why: 'Estimated from the foods.' };
    return { v: null, why: `No macros known for ${open.join(', ')}, so type them here.` };
  }

  const LABEL = { takeaways: ['What you ordered', 'Quarter chicken and chips'], 'eating out': ['What you had', 'Ribs and chips'], leftovers: ['What was left over', 'Lasagna'] };
  function formHtml({ date, name }) {
    const sold = isSold(name), e = entry(date, name), had = e?.details ?? '', s = suggest({ date, name, text: had, from: e?.from ?? '' }), [label, hint] = LABEL[norm(name)] ?? ['What was in it', ''];
    const known = [...new Map(all().list.filter((m) => m.meal === 'dinner' && norm(m.name) === norm(name) && m.details).reverse().map((m) => [norm(m.details), m.details])).values()];
    const options = [...known, ...(sold ? [] : recipes().filter((r) => food.serving(r)).map((r) => r.name))], places = [...new Set(all().list.filter((m) => m.meal === 'dinner').map((m) => m.from).filter(Boolean))];
    const values = (list, id) => `<datalist id="${id}">${list.map((o) => `<option value="${esc(o)}"></option>`).join('')}</datalist>`;
    return `<form data-form="meal" data-date="${date}" data-name="${esc(name)}" novalidate>
      ${sold ? `<label><span>${norm(name) === 'takeaways' ? 'Where it came from' : 'Where you ate'}</span><input class="field" name="from" maxlength="80" list="meal-places" autocomplete="off" value="${esc(e?.from)}" placeholder="Name of the place"></label>${values(places, 'meal-places')}` : ''}
      <label><span>${label}</span><input class="field" name="text" maxlength="300" list="meal-had" autocomplete="off" value="${esc(had)}" placeholder="${esc(hint)}"></label>${values(options, 'meal-had')}
      <label><span>Cost for everyone, in rand</span><input class="field short" name="cost" inputmode="decimal" autocomplete="off" value="${e?.cost ?? ''}"></label>
      ${!mine() ? '' : `<fieldset><legend>Macros for one person</legend>${energy.field(e && !e.est ? e.kcal : null, s.v?.kcal)}<div class="four">${MACROS.slice(1).map((k) => `<label><span>${cap(k)}, g</span><input class="field" name="${k}" inputmode="decimal" autocomplete="off" value="${e && !e.est ? e[k] ?? '' : ''}" placeholder="${s.v?.[k] ?? ''}"></label>`).join('')}</div><small class="muted" data-why role="status">${esc(s.why)}</small></fieldset>`}
      <p class="problem" role="alert"></p><div class="row"><button class="btn main">Save</button>${e ? `<button type="button" class="btn" data-act="meal-off" data-date="${date}">Remove</button>` : ''}</div></form>`;
  }
  const read = (f) => ({ date: f.dataset.date, name: f.dataset.name, text: f.elements.text.value.trim(), from: f.elements.from?.value.trim() ?? '' });
  document.addEventListener('input', (e) => { // the greyed figures follow what is typed
    const f = e.target.closest?.('[data-form=meal]');
    if (!f || !mine() || !['text', 'from'].includes(e.target.name)) return;
    const s = suggest(read(f));
    energy.guess(f, s.v?.kcal);
    for (const k of MACROS.slice(1)) f.elements[k].placeholder = s.v?.[k] ?? '';
    $('[data-why]', f).textContent = s.why;
  });

  function open(what, then = null) { // the details of a dinner, or one of Ryan's own meals
    if (!eat && mine()) return void ready().then(() => show(what, then), () => show(what, then)); // it estimates the macros of what is typed
    show(what, then);
  }
  function show({ date, meal, name }, then) {
    if (meal !== 'dinner') return eat?.openMeal({ date, meal });
    sheet(`<div class="shut"><h2>${esc(name)}</h2><button class="btn" data-act="close">Close</button></div><div class="in"><p class="muted" style="margin-bottom:14px">${esc(spoken(date))}</p>${formHtml({ date, name })}</div>`, '', then);
  }
  acts.meal = (b) => open(b.dataset);

  forms.meal = (f, d, wrong) => {
    const m = read(f), typed = String(d.get('cost') ?? '').trim(), s = suggest(m).v;
    if (typed && !/^R?\s*\d[\d\s]*([.,]\d{1,2})?$/i.test(typed)) return wrong('Type the cost as an amount in rand, such as 240.');
    const now = entry(m.date, m.name), same = now && !now.est && norm(now.details) === norm(m.text) && norm(now.from) === norm(m.from); // typed figures stay when they are not shown
    const v = !mine() && same ? Object.fromEntries([...MACROS, 'est'].map((k) => [k, now[k]])) : settle(mine() ? { ...Object.fromEntries(MACROS.map((k) => [k, d.get(k)])), kcal: energy.read(f) } : {}, s && { ...s, est: !s.own });
    if (v.wrong) return wrong(v.wrong);
    if (!m.text && !m.from && !typed && v.kcal === null) return wrong('Fill in at least one of these.');
    store.add({ doc: 'meals', do: 'meal', date: m.date, meal: 'dinner', to: { name: m.name, from: m.from, details: m.text, cost: typed ? numberOf(typed) : null, ...v } });
    if ($('#sheet').open) $('#sheet').close();
  };
  acts['meal-off'] = (b) => {
    const { date } = b.dataset, was = get(date, 'dinner'), op = (to) => store.add({ doc: 'meals', do: 'meal', date, meal: 'dinner', to });
    if (!was) return;
    op(null); if ($('#sheet').open) $('#sheet').close();
    toast(`Details of ${was.name} removed.`, ['Undo', () => op(was)], 8000);
  };

  // ---------- everything up to today, for the tracker ----------

  // Several lines as one meal. `missing`: the foods without macros yet, `items`: the lines
  function asMeal(date, meal, list) {
    const known = list.map(macrosOf).filter(Boolean), [one] = list;
    return { date, meal, name: list.map((l) => l.name).join(', '), r: list.length === 1 ? recipe(one.name) ?? null : null, e: list.length === 1 ? one : null, v: known.length ? total(known) : null, items: list, missing: list.filter((l) => l.kcal === null).map((l) => l.name), cost: null };
  }
  function had(date) { // dinner as Ryan changed it, in place of what is on the plan, or null
    const list = rows(date, MY_DINNER);
    if (!list.length) return null;
    const m = asMeal(date, 'dinner', list), was = partsOf(m.name, mineOn(date)), costs = was.map((d) => d.cost).filter(Boolean);
    return [{ ...m, was, cost: costs.length ? { n: costs.reduce((n, c) => n + c.n, 0), own: costs.every((c) => c.own) } : null }];
  }
  let history = {}, plain = {};
  const datesSoFar = () => [...new Set([...when.cooked().map((c) => c.day), ...when.weeks().days.keys(), ...when.days(0).map((d) => d.date), ...all().list.map((m) => m.date), ...separate.dates(), ...separate.mealDates()].filter((d) => d && d <= today()))].sort();
  function dinnersSoFar() { // as they are recorded for everyone, without Ryan's own changes
    const v = store.view(), now = today();
    if (plain.v !== v || plain.now !== now) plain = { v, now, list: datesSoFar().flatMap((date) => dinners(date).filter((d) => !d.planned)) };
    return plain.list;
  }
  function eaten() { // [{ date, meal, name, r, e, v, cost }], oldest first
    const v = store.view(), now = today();
    if (history.v === v && history.now === now) return history.list;
    const out = datesSoFar().flatMap((date) => { const own = (meal) => { const list = mine() && eat ? eat.had(date, meal) : []; return list.length ? [asMeal(date, meal, list)] : []; }; return [...own('breakfast'), ...own('lunch'), ...((mine() && had(date)) || mineOn(date).filter((d) => !d.planned)), ...own('snacks'), ...own('drinks')]; });
    history = { v, now, list: out };
    return out;
  }

  const begin = (eating) => { eat = eating({ prefs, $, esc, cap, store, wide, when, recipes, recipe, food, energy, pages, acts, forms, shared, sheet, toast, refresh, route, all, rows, planned, separate }); history = {}; };
  const of = (k) => (...a) => eat[k](...a); // for the files that come with the Macros page or after it

  return { begin, openDay: of('openDay'), shown: of('shown'), sumOn: of('sumOn'), foodsOn: of('foodsOn'), editFood: of('editFood'), foods: of('foods'), about, cost, macros, short, button, follow, drop, open, entry, eaten, dinnersSoFar, mine };
}
