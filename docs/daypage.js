// The two screens of the Macros tab. The day: a week to tick off, the rings (goals.js) and a card for each meal. And one meal to add to:
// a search, what was had before, saved meals, recipes and My foods, each with a button that adds it. What a meal holds and how it changes is in eating.js.
import { isSkipped, monday } from './goalsums.js';
import { macrosOf, say, settle } from './meals.js';
import { MY_DINNER } from './mealnote.js';
import { DRINKS, cupIn, isDrink } from './drinks.js';
import { iso, plus, spoken } from './dates.js';
import { intake, tidy, weighOne } from './intake.js';
import { readSaved } from './savednote.js';
import { norm } from './vault.js';
import { total } from './tally.js';
import { LABEL_ICON } from './labelscan.js';

const QUICK = 'Quick add'; // the name of figures that were typed without a food

// ---------- sums ----------

export const loggedOn = (log) => new Set(log.filter((m) => m.meal !== 'dinner').map((m) => m.date)); // a dinner of the plan is not something that was logged
export function logStreak(dates, today) { // days in a row with something logged. Today counts once it has something, and does not break it before that
  let n = 0, d = dates.has(today) ? today : plus(today, -1);
  while (dates.has(d)) { n++; d = plus(d, -1); }
  return n;
}
// Every food that was logged before, once, as it was the last time: [{ line, n, last, here }]. Cups of coffee and tea have buttons of their own.
// With a meal, the foods that were had at it come first (here), as they were at that meal
export function hadBefore(log, drinks = false, meal = '') {
  const by = new Map();
  log.forEach((m, i) => {
    if (m.meal === 'dinner' || isSkipped(m) || (m.meal === DRINKS) !== drinks || cupIn(m) || m.name === QUICK) return;
    const k = norm(m.name), here = m.meal === meal, old = by.get(k), was = here && !old?.here ? null : old, newer = !was || (was.here === here && m.date >= was.last);
    by.set(k, { line: newer ? { ...m, from: '' } : was.line, n: (old?.n ?? 0) + 1, last: newer ? m.date : was.last, i: newer ? i : was.i, here: here || !!old?.here });
  });
  return [...by.values()].sort((a, b) => b.here - a.here || (a.last === b.last ? b.i - a.i : a.last < b.last ? 1 : -1));
}
export const matches = (q, text) => { const has = norm(text); return norm(q).split(/\s+/).filter(Boolean).every((w) => has.includes(w)); };

// ---------- drawings ----------

const svg = (d, cls = '') => `<svg viewBox="0 0 24 24" aria-hidden="true"${cls ? ` class="${cls}"` : ''}>${d}</svg>`;
const MEAL_ICONS = {
  breakfast: '<path d="M4 9h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10.500h1.500a2.500 2.500 0 0 1 0 5H17M8 3c-1 1 1 2 0 3.500M12.500 3c-1 1 1 2 0 3.500"/>',
  lunch: '<path d="M4 10c0-3.500 3.500-5.500 8-5.500s8 2 8 5.500zM3.500 13.500c1.500 0 1.500 1 3 1s1.500-1 3-1 1.500 1 3 1 1.500-1 3-1 1.500 1 3 1 1.500-1 2-1M4.500 17.500h15a3 3 0 0 1-3 2.500h-9a3 3 0 0 1-3-2.500z"/>',
  dinner: '<path d="M3 11h18a9 9 0 0 1-5.500 8.300V21h-7v-1.700A9 9 0 0 1 3 11zM8 7.500c-1-1.200 1-2.200 0-3.500M12 7.500c-1-1.200 1-2.200 0-3.500M16 7.500c-1-1.200 1-2.200 0-3.500"/>',
  snacks: '<path d="M12 7.500c-1.500-1.300-3-1.500-4.500-1.100C5 7 4 9.300 4 12c0 4 2.500 8.500 5 8.500 1.200 0 1.800-.6 3-.6s1.800.6 3 .6c2.500 0 5-4.500 5-8.500 0-2.700-1-5-3.500-5.600-1.500-.4-3-.2-4.500 1.100zM12 7.500c0-2 .8-3.700 2.800-4.500"/>',
  drinks: '<path d="M5 8h12l-1.400 13H6.400zM5.500 13h11M11 8l1.500-6H16"/>',
};
const I = {
  down: svg('<path d="M6 9l6 6 6-6"/>'), left: svg('<path d="M15 5l-7 7 7 7"/>'), right: svg('<path d="M9 5l7 7-7 7"/>'), tick: svg('<path d="M6 12.500l4 4 8-9"/>'), plus: svg('<path d="M12 5v14M5 12h14"/>'),
  back: svg('<path d="M20 12H5M11 5l-7 7 7 7"/>'), more: svg('<path d="M5 12h.01M12 12h.01M19 12h.01"/>', 'dots'), find: svg('<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500 21 21"/>'),
  from: svg('<path d="M9 3H5a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h3M12 8h7a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM18 14.500h-4M15.500 12.500l-2 2 2 2"/>'),
  to: svg('<path d="M15 3h4a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-3M12 8H5a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1zM6.500 14.500h4M9 12.500l2 2-2 2"/>'),
  save: svg('<path d="M6 3.500h12v17l-6-4.500-6 4.500z"/>'), skip: svg('<circle cx="12" cy="12" r="8.500"/><path d="M6 18 18 6"/>'), undo: svg('<path d="M9 5 4 10l5 5M4 10h10a5.500 5.500 0 0 1 0 11h-3"/>'), edit: svg('<path d="M4 20l1-4L16.500 4.500a2.100 2.100 0 0 1 3 3L8 19zM14.500 6.500l3 3"/>'),
  label: svg(LABEL_ICON),
  scan: svg('<path d="M3 8V5a1 1 0 0 1 1-1h3M17 4h3a1 1 0 0 1 1 1v3M21 16v3a1 1 0 0 1-1 1h-3M7 20H4a1 1 0 0 1-1-1v-3M7.500 8.500v7M11 8.500v7M13.500 8.500v7M16.500 8.500v7"/>'),
  quick: svg('<path d="M13 2.500 5 13.500h6l-1 8 8-11h-6z"/>'), meal: svg('<path d="M7 3v7a2.500 2.500 0 0 1-5 0V3M4.500 3v18M20 21V3c-3 1-4.500 4-4.500 8.500H20" transform="translate(1)"/>'), book: svg('<path d="M5 4.500A1.500 1.500 0 0 1 6.500 3H19v18H6.500A1.500 1.500 0 0 1 5 19.500zM5 17.500h14M12 7v6M9 10h6"/>'),
  link: svg('<path d="M12 3v11M7.500 10l4.500 4.500 4.500-4.500M4 17v3h16v-3"/>'), food: svg('<path d="M12 8c-1.500-1.300-3-1.500-4.500-1.100C5 7.500 4 9.500 4 12.200c0 4 2.500 8.300 5 8.300 1.200 0 1.800-.6 3-.6M12 8c0-2 .8-3.700 2.800-4.500M12 8c1.500-1.300 3-1.500 4.500-1.100 1.600.4 2.600 1.400 3.100 2.900M18 13v7M14.500 16.500h7"/>'),
  chart: svg('<path d="M4 20h16M7 16v-5M12 16V5M17 16v-8"/>'), scale: svg('<rect x="3.500" y="3.500" width="17" height="17" rx="4"/><path d="M8 10a5.500 5.500 0 0 1 8 0l-2.500 2.500h-3zM12 12l1-3"/>'),
};
const FLAME = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.500 1.500c.6 4.200 6.500 6.500 6.500 13a7 7 0 0 1-14 0c0-3 1.500-5 3-6.500.2 1.700.9 2.700 2 3.200C9.500 7.500 10.500 4 12.500 1.500z"/><path class="in" d="M12.200 12c.4 2 2.800 2.800 2.800 5.500a3 3 0 0 1-6 0c0-2.400 2.200-3.200 3.200-5.500z"/></svg>';

const TABS = { all: 'All', meals: 'My meals', recipes: 'My recipes', foods: 'My foods' };
const SORTS = { all: [['recent', 'Most recent'], ['often', 'Most often']], recipes: [['name', 'Name'], ['protein', 'Most protein'], ['kcal', 'Fewest kcal']], foods: [['name', 'Name'], ['protein', 'Most protein'], ['kcal', 'Fewest kcal']] };

export function dayPage({ $, esc, cap, store, recipes, food, energy, acts, forms, sheet, refresh, prefs }, eat) {
  const { today, shown, at, kind, linesOf, rows, add, ctx, lineOf, clean, names, mealOf, labelOf, head, shut } = eat;
  const draw = () => { refresh(); refresh(); };
  const wordy = (date) => (date === today() ? 'Today' : date === plus(today(), -1) ? 'Yesterday' : date === plus(today(), 1) ? 'Tomorrow' : cap(spoken(date)));
  const real = (date, meal) => linesOf(date, meal).filter((l) => !isSkipped(l));
  const sumOf = (list) => { const v = list.map(macrosOf).filter(Boolean); return v.length ? total(v) : null; };
  const saved = () => readSaved(store.view().goals);
  const portion = (l) => (l.details || '').replace(/ at [\d.,]+ kcal per 100 .*/, '');

  // ---------- menus ----------

  let menu = ''; // the one that is open: a meal, or 'plus'
  const shutMenu = () => { if (menu) { menu = ''; refresh(); } };
  document.addEventListener('click', (e) => { if (menu && !e.target.closest?.('[data-act=pop], .calendar > :not(.month)')) shutMenu(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu) { const b = $('[data-act=pop][aria-expanded=true]'); shutMenu(); b?.focus(); } });
  acts.pop = (b) => { if (b.dataset.menu === 'calendar') month = shown().slice(0, 8) + '01'; menu = menu === b.dataset.menu ? '' : b.dataset.menu; refresh(); $('.mcard .pop')?.scrollIntoView({ block: 'nearest' }); };
  const popHtml = (items) => `<div class="pop">${items.filter(Boolean).map(([icon, label, attrs]) => (attrs.startsWith('href') ? `<a ${attrs}>${icon}${label}</a>` : `<button type="button" ${attrs}>${icon}${label}</button>`)).join('')}</div>`;

  // ---------- the day ----------

  // The calendar under the title. It is drawn here and not the browser's own, which could open twice for one tap
  let month = ''; // the first day of the month in view
  const short = (date, options) => new Date(date).toLocaleDateString('en-ZA', { ...options, timeZone: 'UTC' });
  const brief = (date) => (Math.abs(Date.parse(date) - Date.parse(today())) <= 864e5 ? wordy(date) : `${short(date, { weekday: 'short' })} ${Number(date.slice(8))} ${short(date, { month: 'short' })}`); // short enough for one line on a phone
  const monthBy = (first, n) => { const d = new Date(first); d.setUTCMonth(d.getUTCMonth() + n); return iso(d); };
  function calendarHtml(date, dates) {
    const now = today(), end = plus(now, 28), next = monthBy(month, 1), days = Array.from({ length: Math.round((Date.parse(next) - Date.parse(month)) / 864e5) }, (_, i) => plus(month, i)), blank = Math.round((Date.parse(month) - Date.parse(monday(month))) / 864e5);
    const step = (n, icon, label, off) => `<button type="button" class="icon" data-act="day-month" data-n="${n}" aria-label="${label}"${off ? ' disabled' : ''}>${icon}</button>`;
    return `<div class="pop calendar" role="group" aria-label="Choose a day"><header>${step(-1, I.left, 'Month before')}<b role="status">${short(month, { month: 'long', year: 'numeric' })}</b>${step(1, I.right, 'Month after', next > end)}</header><div class="month">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => `<span aria-hidden="true">${d}</span>`).join('')}${days.map((d, i) => `<button type="button" data-act="day-go" data-date="${d}"${i ? '' : ` style="grid-column:${blank + 1}"`} aria-pressed="${d === date}"${d === now ? ' aria-current="date"' : ''}${dates.has(d) ? ' class="logged"' : ''}${d > end ? ' disabled' : ''} aria-label="${esc(cap(spoken(d)))}${dates.has(d) ? ', logged' : ''}">${Number(d.slice(8))}</button>`).join('')}</div></div>`;
  }
  acts['day-month'] = (b) => { month = monthBy(month, Number(b.dataset.n)); refresh(); };
  function topHtml() { // the date, and the week around it with a tick for every day that has something logged
    const date = shown(), now = today(), start = monday(date), dates = loggedOn(eat.log()), n = logStreak(dates, now), step = (k, icon, label) => { const to = plus(date, k), off = to > plus(now, 28); return `<button type="button" class="icon" data-act="day-go" data-date="${to}" aria-label="${label}" title="${label}"${off ? ' disabled' : ''}>${icon}</button>`; };
    const day = (d) => { const done = dates.has(d); return `<button type="button" data-act="day-go" data-date="${d}" aria-pressed="${d === date}"${d === now ? ' aria-current="date"' : ''} class="${done ? 'logged' : ''}${d > now ? ' ahead' : ''}" aria-label="${esc(cap(spoken(d)))}${done ? ', logged' : ''}"><span>${new Date(d).toLocaleDateString('en-ZA', { weekday: 'narrow', timeZone: 'UTC' })}</span><i>${done ? I.tick : Number(d.slice(8))}</i></button>`; };
    return `<div class="day-top"><div class="day-title"><button type="button" class="switcher" data-act="pop" data-menu="calendar" aria-expanded="${menu === 'calendar'}" aria-label="${esc(cap(spoken(date)))}. Choose a day" title="Choose a day"><h1>${esc(brief(date))}</h1>${I.down}</button>${menu === 'calendar' ? calendarHtml(date, dates) : ''}</div><div class="row">${date === now ? '' : `<button type="button" class="pill-btn" data-act="day-go" data-date="${now}">Today</button>`}<a class="icon" href="#/analytics/macros" title="Progress" aria-label="Progress">${I.chart}</a></div></div>
      <div class="week-strip">${step(-7, I.left, 'Week before')}<div class="seven" role="group" aria-label="Days of the week">${[0, 1, 2, 3, 4, 5, 6].map((k) => day(plus(start, k))).join('')}</div>${step(7, I.right, 'Week after')}<a class="flame${n ? ' lit' : ''}" href="#/analytics/macros" aria-label="${n} ${n === 1 ? 'day' : 'days'} in a row with something logged" title="Days in a row with something logged">${FLAME}<b>${n}</b></a></div>`;
  }
  acts['day-go'] = (b) => eat.go(b.dataset.date);

  const unfolded = new Set(); // the meals that show their foods
  const count = (n) => `${n} ${n === 1 ? 'item' : 'items'}`;
  function mealCard(s) {
    const date = shown(), meal = mealOf(s), list = linesOf(date, meal), had = list.filter((l) => !isSkipped(l)), v = sumOf(had), own = rows(date, meal), open = had.filter((l) => l.kcal === null).length;
    const changed = meal === MY_DINNER ? own.length && eat.planned(date).length : own.some((l) => l.from?.startsWith('Meal plan: ')), plan = had.length && had.every((l) => l.slot || (meal === MY_DINNER && !own.length));
    const facts = had.length ? [count(had.length), v && say(v).replace('kcal', 'cal'), v && v.protein !== null && `${Math.round(v.protein)} g protein`].filter(Boolean).join(', ') : ''; // one line, also on a phone
    const gap = open ? (open === had.length ? 'Macros not known' : `${open} without macros`) : '', from = plan ? (had.some((l) => l.planned) ? 'planned' : 'meal plan') : '';
    const items = [[I.from, 'Copy from', `data-act="copy-from" data-meal="${meal}"`], had.length && [I.to, 'Copy to', `data-act="copy-to" data-meal="${meal}"`], had.length && [I.save, 'Save meal', `data-act="keep" data-meal="${meal}"`],
      !list.length && date <= today() && meal !== DRINKS && [I.skip, 'I skipped it', `data-act="skipped" data-date="${date}" data-meal="${meal}"`], changed && [I.undo, 'Back to the meal plan', `data-act="eat-plan" data-meal="${meal}"`]];
    const isOpen = list.length > 0 && unfolded.has(meal), chips = isOpen ? '' : had.map((l) => prefs.food(l.name, l.details).chips).join('');
    return `<article class="mcard"><button type="button" class="mcard-in" data-act="day-meal" data-meal="${meal}" aria-label="${cap(s)}${had.length ? `, ${count(had.length)}` : ''}"${list.length ? ` aria-expanded="${isOpen}"` : ''}>${svg(MEAL_ICONS[s], 'meal-icon')}<span class="what"><b>${cap(s)}${list.length ? I.down : ''}${from ? `<small>${from}</small>` : ''}</b>${had.length ? `<small class="facts">${facts}</small>${gap ? `<small>${gap}</small>` : ''}${chips}` : list.length ? '<span>Skipped</span>' : ''}</span></button>
      <div class="mcard-side"><button type="button" class="icon" data-act="pop" data-menu="${s}" aria-expanded="${menu === s}" aria-label="More for ${s}" title="More">${I.more}</button><a class="pill-btn" href="#/meals/${s}" aria-label="Log ${s}">Log</a></div>${menu === s ? popHtml(items) : ''}
      ${isOpen ? `<div class="mcard-foods">${eat.foodsHtml(meal)}</div>` : ''}
      ${s === DRINKS ? `<div class="mcard-more">${['coffee', 'tea'].map((k) => `<button type="button" class="pill-btn small" data-act="day-cup" data-kind="${k}">${I.plus}${cap(k)}</button>`).join('')}</div>` : ''}</article>`;
  }
  const mealsHtml = () => names.map(mealCard).join('');
  const plusHtml = () => `<button type="button" class="fab" data-act="pop" data-menu="plus" aria-expanded="${menu === 'plus'}" aria-label="Add" title="Add">${I.plus}</button>${menu === 'plus' ? popHtml([[I.meal, `Log ${labelOf(kind())}`, `href="#/meals/${labelOf(kind())}"`], [I.scan, 'Scan barcode', 'data-act="scan"'], [I.label, 'Scan label', 'data-act="label"'], [I.quick, 'Quick add', 'data-act="quick"'], [I.scale, 'Log weight', 'data-act="weight"'], [I.food, 'My foods', 'href="#/meals/foods"']]) : ''}`;
  acts['day-meal'] = (b) => {
    const { meal } = b.dataset;
    if (!linesOf(shown(), meal).length) { location.hash = `#/meals/${labelOf(meal)}`; return; }
    if (!unfolded.delete(meal)) unfolded.add(meal);
    refresh();
  };
  acts['day-cup'] = eat.cup;
  acts['by-meal'] = () => sheet(`${head('Macros by meal')}<div class="in by-meal"><p class="muted">${esc(cap(spoken(shown())))}</p>${eat.byMealHtml()}</div>`);

  const dayHtml = () => { menu = ''; unfolded.clear(); return `<div class="hero day-view"><div data-part="day-top"></div><div class="day-cols"><div class="day-macros"><div data-part="rings"></div><button type="button" class="pill-btn" data-act="by-meal">Macros by meal</button></div><section class="day-meals"><h2>Meals</h2><div class="stack-cards" data-part="day-meals"></div></section></div><div class="fab-at" data-part="day-plus"></div></div>`; };

  // ---------- one meal to add to ----------

  let tab = 'all', q = '', now = []; // now: what the list shows, [{ line, name, sub }]
  const sort = { all: 'recent', recipes: 'name', foods: 'name' };
  const tile = (icon, label, attrs) => (attrs.startsWith('href') ? `<a class="tool" ${attrs}>${icon}<b>${label}</b></a>` : `<button type="button" class="tool" ${attrs}>${icon}<b>${label}</b></button>`);
  const TILES = {
    all: () => (at().meal === DRINKS ? eat.cups : [tile(I.scan, 'Barcode', 'data-act="scan"'), tile(I.label, 'Label', 'data-act="label"'), tile(I.quick, 'Quick add', 'data-act="quick"'), skipTile()].filter(Boolean)),
    meals: () => [tile(I.meal, 'Create meal', 'data-act="keep-new"'), tile(I.from, 'Copy previous meal', `data-act="copy-from" data-meal="${at().meal}"`)],
    recipes: () => [tile(I.book, 'Create recipe', 'href="#/new"'), tile(I.link, 'Import', 'data-act="recipe-import"')],
    foods: () => [tile(I.food, 'Create', 'data-act="food-create" aria-label="Create a food"'), tile(I.scan, 'Barcode', 'data-act="scan"'), tile(I.label, 'Label', 'data-act="label"'), tile(I.edit, 'Edit', 'href="#/meals/foods" aria-label="Edit my foods"')],
  };
  function skipTile() { // only for a meal without foods. Once more takes it back
    const { date, meal } = at(), own = rows(date, meal), off = own.length === 1 && isSkipped(own[0]);
    if (meal === DRINKS || date > today() || (off ? false : own.length || (meal === MY_DINNER && linesOf(date, meal).length))) return '';
    return tile(I.skip, off ? 'Skipped' : 'I skipped it', `data-act="${off ? 'skip-off' : 'skipped'}" data-date="${date}" data-meal="${meal}" aria-pressed="${off}"`);
  }
  acts['skip-off'] = (b) => eat.restore(b.dataset.date, b.dataset.meal, []);
  acts['food-create'] = () => { const { date, meal } = at(); eat.editFood({}, { date, meal }); };
  acts['recipe-import'] = () => { location.hash = '#/new'; setTimeout(() => $('#from')?.focus(), 80); };

  function addHtml() {
    const meal = kind(), label = labelOf(meal);
    menu = ''; tab = 'all'; q = ''; barOpen = false;
    return `<div class="hero add-view"><div class="add-top"><a class="icon" href="#/meals" aria-label="Back to the day" title="Back to the day">${I.back}</a><label class="switcher"><h1>${cap(label)}</h1>${I.down}<select name="meal-pick" aria-label="Meal">${names.map((s) => `<option value="${s}"${s === label ? ' selected' : ''}>${cap(s)}</option>`).join('')}</select></label><span class="muted" data-part="add-day"></span></div>
      <div class="add-cols"><section class="finder" data-part="finder"></section><aside class="in-meal" aria-label="In this meal"><h2>In ${meal === DRINKS ? 'your drinks' : `this ${label === 'snacks' ? 'snack' : label}`}</h2><div data-part="eat-lines"></div></aside></div><div data-part="add-bar"></div></div>`;
  }
  document.addEventListener('change', (e) => {
    if (e.target.name === 'meal-pick') location.hash = `#/meals/${e.target.value}`;
    if (e.target.name === 'find-sort') { sort[tab] = e.target.value; draw(); }
  });
  document.addEventListener('input', (e) => { if (e.target.name === 'find') { q = e.target.value; refresh(); } });
  acts['find-tab'] = (b) => { tab = b.dataset.tab; q = ''; draw(); $(`[data-act=find-tab][data-tab=${tab}]`)?.focus({ preventScroll: true }); };

  function finderHtml() { // the part around the list, which stays while someone types
    const find = tab === 'all' ? eat.boxHtml('eat', at().meal === DRINKS ? 'Search drinks, or 500 ml coke' : 'Search food, or type 2 eggs') : `<div class="search"><div class="with">${I.find}<input class="field" type="search" name="find" autocomplete="off" aria-label="Search ${TABS[tab].toLowerCase()}" placeholder="Search ${TABS[tab].toLowerCase()}"></div></div>`;
    const order = SORTS[tab] ? `<select class="pill-btn" name="find-sort" aria-label="Order">${SORTS[tab].map(([k, l]) => `<option value="${k}"${k === sort[tab] ? ' selected' : ''}>${l}</option>`).join('')}</select>` : '';
    return `<div class="finder-find">${find}</div><div class="line-tabs" role="group" aria-label="Where to look">${Object.entries(TABS).map(([k, l]) => `<button type="button" data-act="find-tab" data-tab="${k}" aria-pressed="${k === tab}">${l}</button>`).join('')}</div>
      <div data-part="add-tools"></div><header class="list-head"><h2>${tab === 'all' ? 'History' : TABS[tab]}</h2>${order}</header><div data-part="find-list"></div>${tab === 'all' && kind() === MY_DINNER ? '<div data-part="fits"></div>' : ''}`;
  }

  const toolsHtml = () => { const tiles = TILES[tab](); return Array.isArray(tiles) ? `<div class="tools-row">${tiles.join('')}</div>` : tiles; };
  const ORDER = { name: (a, b) => a.name.localeCompare(b.name), protein: (a, b) => (b.line.protein ?? -1) - (a.line.protein ?? -1), kcal: (a, b) => (a.line.kcal ?? 1e9) - (b.line.kcal ?? 1e9), often: (a, b) => b.here - a.here || b.n - a.n };
  function found() {
    const drinks = at().meal === DRINKS, c = ctx();
    if (tab === 'all') { const list = hadBefore(eat.log(), drinks, at().meal).map((x) => ({ ...x, name: x.line.name })); return (sort.all === 'often' ? list.sort(ORDER.often) : list).slice(0, 40); }
    if (tab === 'recipes') return recipes().filter((r) => r.types.includes('drink') === drinks && matches(q, r.name)).map((r) => { const p = food.portion(r); return { name: r.name, line: clean({ name: r.name, ...tidy(p ?? {}), est: !!p && !p.own }), sub: '1 serving' }; }).sort(ORDER[sort.recipes]);
    return eat.saved().filter((f) => (!drinks || isDrink(f)) && matches(q, f.name)).map((f) => { // without a usual portion it is 100 g or ml
      const x = weighOne(f.each ? `1 ${f.name}` : f.portion ? `${f.portion} ${f.liquid ? 'ml' : 'g'} ${f.name}` : `100 ${f.liquid ? 'ml' : 'g'} ${f.name}`, { ...c, mine: [f] });
      return { name: f.name, line: lineOf(x), sub: f.each ? '1 piece' : `${f.portion || 100} ${f.liquid ? 'ml' : 'g'}` };
    }).sort(ORDER[sort.foods]);
  }
  function listHtml() {
    if (tab === 'meals') {
      now = saved().filter((m) => matches(q, `${m.name} ${m.lines.map((l) => l.name).join(' ')}`));
      if (!now.length) return q ? '<p class="nothing">No saved meal with that name.</p>' : `<div class="empty">${svg(MEAL_ICONS.dinner)}<h3>Log your go-to meals faster</h3><p class="muted">Create a meal here, or choose Save meal in the menu of a meal you logged. It then takes one tap.</p></div>`;
      return `<ul class="rows">${now.map((m, i) => { const v = sumOf(m.lines); return row(i, m.name, [v && say(v), m.lines.map((l) => l.name).join(', ')].filter(Boolean).join(', '), 'keep-see', 'keep-add'); }).join('')}</ul>`;
    }
    now = found();
    if (!now.length) return `<p class="nothing">${q ? 'Nothing found.' : tab === 'all' ? 'What you log shows here, to add again with one tap.' : tab === 'recipes' ? 'No recipes yet.' : 'Nothing saved yet. Create a food from its label, or scan its barcode.'}</p>`;
    const split = tab === 'all' && now[0].here ? now.findIndex((x) => !x.here) : -1; // where the foods of other meals start
    return `<ul class="rows">${now.map((x, i) => (i === split && at().meal !== DRINKS ? '<li class="rows-head">Other meals</li>' : '') + row(i, x.name, [macrosOf(x.line) ? say(macrosOf(x.line)) : 'macros not known', x.sub ?? (norm(x.name).startsWith(norm(portion(x.line))) ? '' : portion(x.line))].filter(Boolean).join(', '), 'food-open', 'food-add', prefs.food(x.line.name, x.line.details).chips)).join('')}</ul>`;
  }
  const row = (i, name, sub, open, put, chips = '') => `<li><button type="button" class="row-in" data-act="${open}" data-i="${i}"><b>${esc(name)}</b><small>${esc(sub)}</small>${chips}</button><button type="button" class="add-one" data-act="${put}" data-i="${i}" aria-label="Add ${esc(name)}" title="Add">${I.plus}</button></li>`;

  // The plus turns into a tick for a moment, as nothing else on the page may show that it worked
  function ticked(put, i) {
    const b = $(`[data-act=${put}][data-i="${i}"]`);
    if (!b) return;
    b.innerHTML = I.tick; b.classList.add('put');
    setTimeout(() => { b.innerHTML = I.plus; b.classList.remove('put'); }, 1200);
  }
  acts['food-add'] = (b) => {
    const { date, meal } = at(), i = b.dataset.i, x = now[i];
    if (!x) return;
    const name = x.name, line = clean({ ...x.line, from: '' });
    add(date, meal, [line]);
    if (line.kcal === null) eat.ask(date, meal, [{ line, plate: null }]);
    ticked('food-add', now.findIndex((y) => y.name === name)); // the list may have another order now
  };
  acts['food-open'] = (b) => { const x = now[b.dataset.i]; if (x) eat.lineSheet(clean({ ...x.line, from: '' }), { ...at(), fresh: true }); };

  let barOpen = false;
  acts['bar-foods'] = () => { barOpen = !barOpen; refresh(); };
  function barHtml() { // on a phone: what is in the meal so far, as its foods are not beside the list there
    const { date, meal } = at(), list = real(date, meal), v = sumOf(list);
    return `<div class="find-bar">${barOpen && list.length ? `<div class="bar-foods">${eat.foodsHtml(meal)}</div>` : ''}${list.length ? `<button type="button" data-act="bar-foods" aria-expanded="${barOpen}"><b>${count(list.length)}${v ? `, ${say(v)}` : ''}</b><small>${barOpen ? 'Hide' : 'See and change'}</small></button>` : `<span class="muted">${linesOf(date, meal).length ? 'Skipped' : 'Nothing added yet'}</span>`}<a class="btn main" href="#/meals">Done</a></div>`;
  }

  // ---------- quick add ----------

  acts.quick = () => {
    const { date, meal } = at();
    sheet(`${head(QUICK)}<div class="in"><p class="muted" style="margin-bottom:14px">${cap(labelOf(meal))}, ${esc(spoken(date))}</p><form data-form="quick" data-date="${date}" data-meal="${meal}" novalidate>${energy.field(null)}${eat.three(null)}<label><span>Name, if you like</span><input class="field" name="name" maxlength="80" autocomplete="off" placeholder="${QUICK}"></label><p class="problem" role="alert"></p><div class="row"><button class="btn main">Add</button></div></form></div>`);
  };
  forms.quick = (f, d, wrong) => {
    const v = settle(eat.typedIn(f), null);
    if (v.wrong) return wrong(v.wrong);
    if (v.kcal === null) return wrong('Fill in the energy, or the protein, carbs and fat.');
    add(f.dataset.date, f.dataset.meal, [clean({ name: d.get('name').trim() || QUICK, ...v })]);
    $('#sheet').close();
  };

  // ---------- copying a meal ----------

  let copy = null; // { date, meal: what it goes to, from: the meal that is looked at, list }
  function copySheet() {
    const { date, meal, from } = copy, days = eat.dates(date, from, 14);
    if (!days.length && from === meal) { const other = names.map(mealOf).find((m) => m !== meal && eat.dates(date, m, 1).length); if (other && !copy.chosen) { copy.from = other; return copySheet(); } }
    copy.days = days;
    sheet(`${head(`Copy to ${labelOf(meal)}`)}<div class="in stack"><div class="row" role="group" aria-label="Meal to copy">${names.map((s) => `<button type="button" class="chip" data-act="copy-from" data-from="${mealOf(s)}" aria-pressed="${mealOf(s) === from}">${cap(s)}</button>`).join('')}</div>${days.length ? `<ul class="rows">${days.map((d, i) => { const l = real(d, from), v = sumOf(l); return `<li><button type="button" class="row-in" data-act="copy-this" data-i="${i}"><b>${esc(wordy(d))}</b><small>${esc([v && say(v), l.map((x) => x.name).join(', ')].filter(Boolean).join(', '))}</small></button></li>`; }).join('')}</ul>` : `<p class="nothing">No ${labelOf(from)} logged before this day.</p>`}</div>`);
  }
  acts['copy-from'] = (b) => { const { from, meal } = b.dataset; copy = from ? { ...copy, from, chosen: true } : { date: at().date, meal, from: meal }; copySheet(); };
  const loose = (list) => list.map((l) => clean({ ...l, from: '', details: l.details || l.about || '' })); // no longer tied to the meal plan of the day it is from
  acts['copy-this'] = (b) => { const d = copy.days[b.dataset.i]; if (d) add(copy.date, copy.meal, loose(real(d, copy.from))); $('#sheet').close(); };
  acts['copy-to'] = (b) => {
    const { date } = at(), { meal } = b.dataset, next = plus(date, 1);
    sheet(`${head(`Copy ${labelOf(meal)} to another day`)}<div class="in"><p class="muted" style="margin-bottom:14px">${esc(real(date, meal).map((l) => l.name).join(', '))}</p><form data-form="copy-to" data-date="${date}" data-meal="${meal}" novalidate><div class="four"><label><span>To</span><input class="field" type="date" name="day" value="${next}" max="${plus(today(), 28)}"></label><label><span>Meal</span><select class="field" name="to">${names.map((s) => `<option value="${mealOf(s)}"${mealOf(s) === meal ? ' selected' : ''}>${cap(s)}</option>`).join('')}</select></label></div><p class="problem" role="alert"></p><div class="row"><button class="btn main">Copy</button></div></form></div>`);
  };
  forms['copy-to'] = (f, d, wrong) => {
    const { date, meal } = f.dataset, day = String(d.get('day')), to = d.get('to');
    if (!/^\d{4}-\d\d-\d\d$/.test(day)) return wrong('Choose a date.');
    if (day === date && to === meal) return wrong('That is the same meal. Choose another day or meal.');
    add(day, to, loose(real(date, meal)));
    $('#sheet').close(); eat.go(day); // the day it went to comes into view
  };

  // ---------- saved meals ----------

  const keepLine = ({ name, details, kcal, protein, carbs, fat, est }) => ({ name, details, kcal, protein, carbs, fat, est });
  const put = (was, to) => store.add({ doc: store.goals, do: 'saved', was, to });
  let kept = null; // { was: its name, lines } of the window
  function keepSheet(m, title, main) {
    const v = sumOf(m.lines);
    kept = m;
    sheet(`${head(title)}<div class="in"><form data-form="keep" novalidate><label><span>Name</span><input class="field" name="name" maxlength="80" autocomplete="off" value="${esc(m.name)}" placeholder="Usual breakfast"></label>
      <ul class="kept">${m.lines.map((l) => `<li><span><b>${esc(l.name)}</b>${eat.facts(l.details)}</span><span>${macrosOf(l) ? say(macrosOf(l)) : 'macros not known'}</span></li>`).join('')}</ul>${v && m.lines.length > 1 ? `<p class="sum"><span>Together<small>${eat.macroText(v)}</small></span><b>${say(v)}</b></p>` : ''}
      <p class="problem" role="alert"></p><div class="row">${main ? `<button type="button" class="btn main" data-act="keep-add">Add to ${labelOf(at().meal)}</button><button class="btn">Save name</button><button type="button" class="btn" data-act="keep-off">Remove</button>` : '<button class="btn main">Save meal</button>'}</div></form></div>`);
  }
  acts.keep = (b) => { const { date } = at(), { meal } = b.dataset; keepSheet({ was: null, name: '', lines: loose(real(date, meal)).map(keepLine) }, 'Save meal', false); };
  acts['keep-see'] = (b) => { const m = now[b.dataset.i]; if (m) keepSheet({ was: m.name, name: m.name, lines: m.lines }, m.name, true); };
  forms.keep = (f, d, wrong) => {
    const name = String(d.get('name')).replace(/\s+/g, ' ').trim(), { was, lines } = kept;
    if (!name) return wrong('Give the meal a name.');
    if (norm(name) !== norm(was ?? '') && saved().some((m) => norm(m.name) === norm(name))) return wrong(`You already have ${name}. Choose another name.`);
    if (name !== was) put(was, { name, lines });
    $('#sheet').close();
  };
  acts['keep-add'] = (b) => {
    const m = b.dataset.i === undefined ? kept : now[b.dataset.i], { date, meal } = at();
    if (!m) return;
    add(date, meal, m.lines.map(clean));
    if (b.dataset.i === undefined) $('#sheet').close(); else ticked('keep-add', b.dataset.i);
  };
  acts['keep-off'] = () => { const { was, lines } = kept; put(was, null); $('#sheet').close(); eat.toast(`${was} removed from My meals. What you logged stays.`, ['Undo', () => put(null, { name: was, lines })], 8000); };
  acts['keep-new'] = () => sheet(`${head('Create meal')}<div class="in"><form data-form="keep-new" novalidate><label><span>Name</span><input class="field" name="name" maxlength="80" autocomplete="off" placeholder="Usual breakfast"></label><label><span>What is in it</span><textarea class="field" name="text" rows="3" maxlength="400" placeholder="2 eggs, 1 slice toast, 10 g butter"></textarea></label><p class="problem" role="alert"></p><div class="row"><button class="btn main">Save meal</button></div></form></div>`, '', shut());
  forms['keep-new'] = (f, d, wrong) => {
    const name = String(d.get('name')).replace(/\s+/g, ' ').trim(), items = intake(d.get('text'), ctx()), open = items.filter((x) => !x.v);
    if (!name) return wrong('Give the meal a name.');
    if (saved().some((m) => norm(m.name) === norm(name))) return wrong(`You already have ${name}. Choose another name.`);
    if (!items.length) return wrong('Type what is in it, such as 2 eggs.');
    if (open.length) return wrong(open[0].ask === 'amount' ? `Say how much, such as 75 g ${open[0].food}.` : `No macros known for ${open[0].food}. Save it under My foods first.`);
    put(null, { name, lines: items.map(lineOf).map(keepLine) });
    $('#sheet').close();
  };

  return { dayHtml, addHtml, parts: { 'day-top': topHtml, 'day-meals': mealsHtml, 'day-plus': plusHtml, 'add-day': () => esc(wordy(shown())), finder: finderHtml, 'add-tools': toolsHtml, 'find-list': listHtml, 'add-bar': barHtml } };
}
