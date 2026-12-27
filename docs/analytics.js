// The Analytics tab: how often each recipe was cooked and when, and what the recipe book is made up of.
// The dates come from the note "Cooking History"; everything else from the recipes' properties.
import { history } from './vault-scripts.js';
import { ANY_SEASON, norm } from './vault.js';
import { groupLink, groupsBy } from './sidebar.js';
import { readCooks } from './cooks.js';
import { bars, columns, dial, donut, legend, line, tooltips } from './charts.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const two = (n) => String(n).padStart(2, '0');
const dayOf = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const dateOf = (day) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d); };
const number = (day) => { const [y, m, d] = day.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000; }; // days, so that two can be subtracted
const short = (day) => `${Number(day.slice(8))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;
const long = (x) => dateOf(x.day).toLocaleDateString('en-ZA', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + (x.time ? ', ' + x.time : '');
const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const at = (x) => (x.day + ' ' + x.time).trim();

// In this order neighbours in a circle or a bar stay apart for colour-blind eyes. A type keeps its colour everywhere
const KINDS = [['chicken', 'Chicken'], ['beef', 'Beef'], ['seafood', 'Seafood'], ['pork', 'Pork'], ['lamb', 'Lamb'], ['vegetarian', 'Vegetarian'], ['dessert', 'Dessert'], ['', 'Other']];
const colour = (kind) => (kind ? `var(--${kind})` : 'var(--none)');
// A part of a whole has to be in one place, so a recipe with two types counts under the one its note names first
export const kindOf = (r) => (r?.tags ?? []).map(norm).find((t) => KINDS.some(([k]) => k && k === t)) ?? '';

// The history of one year, or of all of it: { total, months: [12 lists], cooked: [{ name, r, dates }] most often first, never: [recipes] }
export function tally(rows, recipes, year = '') {
  const mine = rows.filter((x) => !year || x.day.startsWith(year + '-')), by = new Map(), known = new Map(recipes.map((r) => [norm(r.name), r]));
  for (const x of mine) {
    const key = norm(x.name);
    if (!by.has(key)) by.set(key, { name: known.get(key)?.name ?? x.name, r: known.get(key), dates: [] });
    by.get(key).dates.push(x);
  }
  return {
    rows: mine, total: mine.length,
    months: MONTHS.map((_, i) => mine.filter((x) => Number(x.day.slice(5, 7)) === i + 1)),
    cooked: [...by.values()].sort((a, b) => b.dates.length - a.dates.length || at(b.dates.at(-1)).localeCompare(at(a.dates.at(-1)))),
    never: recipes.filter((r) => !by.has(norm(r.name))),
  };
}

// The total on each day from the first to the last
export function running(rows, first, last) {
  const out = Array(Math.max(1, number(last) - number(first) + 1)).fill(0);
  for (const x of rows) { const i = number(x.day) - number(first); if (i >= 0 && i < out.length) out[i]++; }
  for (let i = 1; i < out.length; i++) out[i] += out[i - 1];
  return out;
}

const DETAILS = [['type', (r) => r.types.length], ['season', (r) => r.season.length || r.types.some((t) => ANY_SEASON.includes(t))], ['cuisine', (r) => r.cuisine], ['total time', (r) => r.time], ['servings', (r) => r.servings], ['source', (r) => r.source]];
export const missing = (recipes) => recipes.map((r) => ({ r, gaps: DETAILS.filter(([, has]) => !has(r)).map(([name]) => name) })).filter((x) => x.gaps.length);

// Two years of made-up dinners from the real recipes, to see the charts before there is much history
export function example(recipes, today) {
  const list = recipes.filter((r) => !r.types.some((t) => ANY_SEASON.includes(t))), out = [];
  const extras = (r, n) => ({ score: n % 3 ? 3 + (n % 5) / 2 : null, minutes: r.minutes && n % 4 === 0 ? Math.round(r.minutes * (.85 + (n % 7) / 20)) : null, next: n % 9 ? '' : 'A little less salt' });
  if (!list.length) return out;
  let seed = 11; const luck = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const d = dateOf(`${Number(today.slice(0, 4)) - 1}-01-03`);
  while (dayOf(d) <= today) {
    const r = list[Math.floor(luck() ** 1.7 * list.length)];
    out.push({ name: r.name, day: dayOf(d), time: '18:30', ratings: [], ...extras(r, out.length) });
    d.setDate(d.getDate() + 1 + Math.floor(luck() * (d.getMonth() > 4 && d.getMonth() < 8 ? 3 : 5)));
  }
  return out;
}

const SECTIONS = [['', 'Overview'], ['time', 'Over time'], ['dishes', 'Dishes'], ['book', 'Recipe book']];

export function analytics({ person, journal, past, tracker, value, check, esc, keep, store, recipes, recipe, recipeDoc, node, link, pages, acts, forms, sheet, toast, refresh, $ }) {
  const today = () => dayOf(new Date()), thisYear = () => today().slice(0, 4);
  let range = null, saved = {}, made = null, sort = 'most', more = false; // made: the example dates while they are shown
  const own = () => { const text = store.view().history; if (saved.text !== text) saved = { text, rows: readCooks(text) }; return saved.rows; };
  const datesOf = (name) => own().filter((x) => norm(x.name) === norm(name));

  // ---------- what every section works with ----------

  function facts() {
    const all = made ?? own(), book = recipes(), now = thisYear(), years = [...new Set([now, ...all.map((x) => x.day.slice(0, 4))])].sort().reverse();
    if (range !== '' && !years.includes(range)) range = now;
    const t = tally(all, book, range), first = range ? range + '-01-01' : all[0]?.day ?? now + '-01-01', last = !range || range === now ? today() : range + '-12-31';
    return { all, book, now, years, t, first, last, when: range ? 'in ' + range : 'so far', date: (day) => short(day) + (range ? '' : ' ' + day.slice(0, 4)) };
  }

  const card = (title, body, { cls = '', note = '', side = '' } = {}) => `<section class="card ${cls}"><header><div><h2>${title}</h2>${note ? `<p>${note}</p>` : ''}</div>${side}</header>${body}</section>`;
  const none = (text) => `<p class="nothing">${text}</p>`;
  const loose = (rows) => ({ label: 'No recipe', color: 'color-mix(in srgb, var(--none) 45%, var(--page))', n: rows.filter((x) => !recipe(x.name)).length }); // dinners that were planned by name only
  const kinds = (rows) => { const by = new Map(recipes().map((r) => [norm(r.name), kindOf(r)])); return [...KINDS.map(([k, label]) => ({ label, color: colour(k), n: rows.filter((x) => by.get(norm(x.name)) === k).length })), loose(rows)]; };
  const RAMP = ['var(--step1)', 'var(--step2)', 'var(--step3)'];
  const split = (list, by, of) => groupsBy(list, by).map((g, i) => ({ label: g.label, n: of(g.list), color: g.key ? RAMP[i % 3] : 'var(--none)', href: groupLink(g.id) }));

  // ---------- sections ----------

  const draw = {
    ''(f) {
      const { t, book, all } = f, top = t.cooked[0], times = new Map(t.cooked.map((x) => [norm(x.name), x.dates.length])), sum = (list) => list.reduce((n, r) => n + (times.get(norm(r.name)) ?? 0), 0);
      const from = t.rows[0]?.day ?? f.last, weeks = Math.max(1, (number(f.last) - number(from) + 1) / 7), before = range && String(range - 1), same = before && all.filter((x) => x.day.startsWith(before) && x.day.slice(5) <= f.last.slice(5)).length;
      const diff = same ? t.total - same : null, ago = all.length ? number(today()) - number(all.at(-1).day) : null;
      const tile = (label, value, more = '', extra = '') => `<div class="tile"><dl><dt>${label}</dt><dd>${value}</dd>${more ? `<dd class="more">${more}</dd>` : ''}</dl>${extra}</div>`;
      const enough = t.total >= 5; // before that a circle of what was cooked says nothing, so it shows the book instead
      const cuisines = groupsBy(book, 'cuisine').filter((g) => g.key).map((g) => ({ label: g.label, n: sum(g.list), href: groupLink(g.id) })).filter((g) => g.n).sort((a, b) => b.n - a.n).slice(0, 6);
      return `<div class="tiles">${tile('Times cooked', t.total, diff === null ? !enough ? '' : `about ${(t.total / weeks).toFixed(1).replace('.0', '')} a week` : diff === 0 ? `same as ${before} by this date` : `${Math.abs(diff)} ${diff > 0 ? 'more' : 'fewer'} than ${before}${range === f.now ? ' by this date' : ''}`)}
        ${tile('Different recipes', t.cooked.filter((x) => x.r).length, `of ${book.length} in the book`, dial(t.cooked.filter((x) => x.r).length, book.length))}
        ${tile('Most cooked', top ? esc(top.name) : 'None yet', top ? count(top.dates.length, 'time') : '')}
        ${tile('Last cooked', all.length ? esc(all.at(-1).name) : 'None yet', ago === null ? '' : `${ago < 1 ? 'today' : ago === 1 ? 'yesterday' : ago + ' days ago'}, ${short(all.at(-1).day)}`)}</div>
      <div class="cards">${enough ? card('What you cook', donut(kinds(t.rows), { unit: 'times' }), { note: 'Times cooked, by type' }) : card('What is in the book', donut(bookKinds(book), { unit: 'recipes' }), { note: 'Recipes, by type' })}
        ${enough ? card('Time in the kitchen', donut([...split(book, 'time', sum), loose(t.rows)], { unit: 'times', total: t.total }), { note: 'Times cooked, by total time of the recipe' }) : card('Time in the kitchen', donut(split(book, 'time', (l) => l.length), { unit: 'recipes' }), { note: 'Recipes, by total time' })}
        ${t.total ? card('Top dishes', bars(t.cooked.slice(0, 6).map((x) => ({ label: x.name, n: x.dates.length, href: x.r && link(x.name) }))), { note: 'Times cooked ' + f.when, side: '<a href="#/analytics/dishes">All dishes</a>' }) + card('Top cuisines', cuisines.length ? bars(cuisines) : none('The cooked recipes have no cuisine filled in.'), { note: 'Times cooked ' + f.when }) : ''}
        ${enough ? card('Through the year', growth(f), { cls: 'full', note: 'Running total of times cooked', side: '<a href="#/analytics/time">More over time</a>' }) : ''}</div>`;
    },

    time(f) {
      const { t, all } = f;
      if (!t.total) return `<div class="cards">${card('Over time', none(`Nothing is recorded ${range ? 'for ' + range : 'yet'}. Dates show up here as you mark dinners as cooked.`), { cls: 'full' })}</div>`;
      const used = kinds(t.rows).filter((k) => k.n), y0 = Number(f.first.slice(0, 4)), y1 = Number(f.last.slice(0, 4)), months = (y1 - y0) * 12 + Number(f.last.slice(5, 7)) - Number(f.first.slice(5, 7)) + 1;
      const spans = range ? MONTHS.map((m, i) => ({ label: m, title: `${FULL[i]} ${range}`, key: `${range}-${two(i + 1)}` }))
        : months <= 18 ? Array.from({ length: months }, (_, n) => { const i = Number(f.first.slice(5, 7)) - 1 + n, y = y0 + Math.floor(i / 12); return { label: MONTHS[i % 12], title: `${FULL[i % 12]} ${y}`, key: `${y}-${two((i % 12) + 1)}` }; })
          : Array.from({ length: y1 - y0 + 1 }, (_, n) => ({ label: String(y0 + n), title: String(y0 + n), key: String(y0 + n) }));
      const week = WEEK.map((label, i) => ({ label, parts: [{ n: t.rows.filter((x) => (dateOf(x.day).getDay() + 6) % 7 === i).length, color: 'var(--accent)' }] }));
      const year = range || f.now, days = new Map();
      for (const x of all) if (x.day.startsWith(year)) days.set(x.day, [...days.get(x.day) ?? [], x.name]);
      const cells = MONTHS.map((m, i) => {
        const n = new Date(year, i + 1, 0).getDate(), lead = (new Date(year, i, 1).getDay() + 6) % 7;
        return `<div class="month"><h3>${FULL[i]}</h3><div class="days">${Array.from({ length: n }, (_, d) => {
          const day = `${year}-${two(i + 1)}-${two(d + 1)}`, what = days.get(day), style = d ? '' : ` style="grid-column-start:${lead + 1}"`;
          return what ? `<button data-act="span" data-key="${day}" class="on${what.length > 1 ? ' two' : ''}"${style} data-tip="${esc(short(day) + '\n' + what.join('\n'))}" aria-label="${esc(short(day) + ': ' + what.join(', '))}">${d + 1}</button>` : `<span${style}${day === today() ? ' class="today"' : ''}>${d + 1}</span>`;
        }).join('')}</div></div>`;
      }).join('');
      return `<div class="cards">
        ${card('Running total', growth(f), { cls: 'full', note: range ? 'Times cooked since 1 January' : 'Times cooked since the first date' })}
        ${card(spans[0].key.length === 4 ? 'Year by year' : 'Month by month', legend(used) + columns(spans.map((s) => ({ ...s, act: `data-act="span" data-key="${s.key}"`, parts: kinds(t.rows.filter((x) => x.day.startsWith(s.key))) })), { name: 'Times cooked' }), { cls: 'wide', note: 'Times cooked, by type. Press a bar to see the dinners' })}
        ${card('Days of the week', columns(week, { name: 'Times cooked on each day of the week' }), { note: 'Which days you cook' })}
        ${card('Calendar ' + year, `<div class="year">${cells}</div>`, { cls: 'full', note: 'Days with a cooked recipe are filled in. Press one to see what it was' })}</div>`;
    },

    dishes(f) {
      const { t, all, book } = f;
      const length = number(f.last) - number(f.first) + 1, whole = range ? number(range + '-12-31') - number(f.first) + 1 : length;
      const lastOf = (x) => at(x.dates.at(-1)), sorted = { most: (a) => a, last: (a) => a.sort((p, q) => lastOf(q).localeCompare(lastOf(p))), name: (a) => a.sort((p, q) => p.name.localeCompare(q.name)) }[sort]([...t.cooked]), list = more ? sorted : sorted.slice(0, 12);
      const lines = range ? MONTHS.map((m, i) => [(number(`${range}-${two(i + 1)}-01`) - number(f.first)) / whole, m]) : [[0, f.date(f.first)], [1, f.date(f.last)]];
      const wait = tally(all, book).cooked.filter((x) => x.r && !x.r.types.some((k) => ANY_SEASON.includes(k))).map((x) => ({ x, days: number(today()) - number(x.dates.at(-1).day) })).filter((w) => w.days >= 30).sort((a, b) => b.days - a.days).slice(0, 6);
      const row = (x) => `<li><div class="who">${x.r ? `<a href="${esc(link(x.name))}">${node(x.r)}<span>${esc(x.name)}</span></a>` : `<span class="gone">${esc(x.name)}</span>`}<p>${x.r ? '' : '<span>No recipe</span>: '}${x.dates.map((d) => `<span>${f.date(d.day)}</span>`).join(', ')}</p></div>
        <div class="strip" aria-hidden="true">${lines.map(([p]) => `<i style="left:${p * 100}%"></i>`).join('')}${x.dates.map((d) => `<b style="left:${((number(d.day) - number(f.first)) / Math.max(1, whole - 1)) * 100}%" data-tip="${esc(f.date(d.day) + '\n' + x.name)}"></b>`).join('')}</div>
        <strong aria-label="${count(x.dates.length, 'time')}">${x.dates.length}</strong>${made ? '' : `<button class="link" data-act="dates" data-name="${esc(x.name)}" aria-label="Change the dates of ${esc(x.name)}">Change</button>`}</li>`;
      const seg = `<div class="seg" role="group" aria-label="Order">${[['most', 'Most cooked'], ['last', 'Latest'], ['name', 'A to Z']].map(([v, l]) => `<button data-act="dish-sort" data-v="${v}" aria-pressed="${sort === v}">${l}</button>`).join('')}</div>`;
      return `<div class="cards">
        ${card('How often, and when', t.total ? `<div class="strips${made ? ' fixed' : ''}"><div class="scale" aria-hidden="true"><div>${lines.map(([p, l], i) => `<span style="left:${p * 100}%"${!range && i ? ' class="end"' : ''}>${l}</span>`).join('')}</div></div><ul>${list.map(row).join('')}</ul></div>${sorted.length > 12 ? `<button class="btn" data-act="dish-more">${more ? 'Show fewer' : `Show all ${sorted.length}`}</button>` : ''}` : none(`Nothing is recorded ${range ? 'for ' + range : 'yet'}.`), { cls: 'full', note: `Every date ${f.when}`, side: t.total ? seg : '' })}
        ${wait.length ? card('Not had in a while', `<ul class="waits">${wait.map(({ x, days }) => `<li><a href="${esc(link(x.name))}">${node(x.r)}<span>${esc(x.name)}</span></a><small>${days < 60 ? days + ' days' : Math.floor(days / 30.4) + ' months'} ago</small></li>`).join('')}</ul>`, { note: 'Cooked before, longest ago first' }) : ''}
        ${t.never.length ? card(`Not cooked ${range ? 'in ' + range : 'yet'}`, `<ul class="chips">${t.never.map((r) => `<li><a class="chip" href="${esc(link(r.name))}">${node(r)}${esc(r.name)}</a></li>`).join('')}</ul>`, { cls: wait.length ? 'wide' : 'full', note: count(t.never.length, 'recipe') }) : ''}</div>`;
    },

    book(f) {
      const { t, book } = f, gaps = missing(book), done = new Set(t.cooked.map((x) => norm(x.name))), size = (l) => l.length;
      const cuisine = groupsBy(book, 'cuisine').sort((a, b) => !a.key - !b.key || b.list.length - a.list.length).map((g) => ({ label: g.label, n: g.list.length, href: groupLink(g.id) }));
      const rare = cuisine.filter((c) => c.n === 1 && c.label !== 'No cuisine'), often = rare.length > 3 ? cuisine.filter((c) => !rare.includes(c)) : cuisine;
      const tried = groupsBy(book, 'type').filter((g) => g.key).map((g) => ({ label: g.label, n: g.list.filter((r) => done.has(norm(r.name))).length, of: g.list.length, href: groupLink(g.id) }));
      return `<div class="cards three">${card('Type', donut(bookKinds(book), { unit: 'recipes' }), { note: 'A recipe with two types counts under its first' })}
        ${card('Total time', donut(split(book, 'time', size), { unit: 'recipes' }), { note: 'How long the recipes take' })}
        ${card('Season', donut(seasons(book), { unit: 'recipes' }), { note: 'When they suit' })}</div>
      <div class="cards">${card('Cuisine', bars(often) + (rare.length > 3 ? `<p class="rest"><b>One recipe each:</b> ${rare.map((c) => `<a href="${esc(c.href)}">${esc(c.label)}</a>`).join(', ')}</p>` : ''), { note: count(cuisine.filter((c) => c.label !== 'No cuisine').length, 'cuisine') })}
        ${card('How much of the book you cooked', bars(tried), { note: `Recipes cooked ${f.when}. A recipe with two types is in both` })}
        ${card('How complete the notes are', bars(DETAILS.map(([name, has]) => ({ label: name[0].toUpperCase() + name.slice(1), n: book.filter(has).length, of: book.length }))) + (gaps.length ? `<details><summary>${count(gaps.length, 'recipe is', 'recipes are')} missing something</summary><ul class="gaps">${gaps.map((x) => `<li><a href="#/edit/${encodeURIComponent(x.r.name)}">${esc(x.r.name)}</a> <span class="muted">${x.gaps.join(', ')}</span></li>`).join('')}</ul></details>` : ''), { cls: 'full', note: 'Recipes with each detail filled in' })}</div>`;
    },
  };
  const bookKinds = (book) => KINDS.map(([k, label]) => ({ label, color: colour(k), n: book.filter((r) => kindOf(r) === k).length, href: k ? groupLink('type:' + k) : '' }));
  function seasons(book) { // a recipe can suit both, and then belongs to neither half
    const is = (s, w) => book.filter((r) => r.season.includes('summer') === s && r.season.includes('winter') === w).length;
    return [{ label: 'Summer', n: is(true, false), color: RAMP[0], href: groupLink('season:summer') }, { label: 'Winter', n: is(false, true), color: RAMP[1], href: groupLink('season:winter') }, { label: 'Both', n: is(true, true), color: RAMP[2] }, { label: 'No season', n: is(false, false), color: 'var(--none)' }];
  }

  function growth(f) { // this year against the one before, or everything as one line
    if (!range) {
      const length = number(f.last) - number(f.first) + 1, days = running(f.t.rows, f.first, f.last);
      return line([{ label: 'Times cooked', color: 'var(--accent)', days }], { length, day: f.first, name: 'Running total', marks: length > 1 ? [[0, f.date(f.first)], [length - 1, f.date(f.last)]] : [[0, f.date(f.first)]] });
    }
    const end = range + '-12-31', before = String(range - 1), old = f.all.filter((x) => x.day.startsWith(before)), length = number(end) - number(f.first) + 1;
    const lines = [{ label: range, color: 'var(--accent)', days: running(f.t.rows, f.first, f.last) }];
    if (old.length) lines.push({ label: before, color: 'var(--none)', days: running(old, before + '-01-01', before + '-12-31').slice(0, length) });
    return (old.length ? legend(lines) : '') + line(lines, { length, day: f.first, name: 'Running total', marks: MONTHS.map((m, i) => [number(`${range}-${two(i + 1)}-01`) - number(f.first), m]) });
  }

  // ---------- the page ----------

  function html(section = '') {
    const extras = [past, tracker, value, ...journal.sections], extra = extras.find((s) => s.id === section); // the sections of pastlog.js, tracker.js, value.js and journal.js, which pick their own period
    const health = section === check.id; // about the notes, so without a period or the cooking dates
    if (!draw[section] && !extra && !health) section = '';
    const f = facts(), waits = store.held, few = own().length < 10;
    return `<div class="stats-top"><nav class="views" aria-label="Analytics">${[...SECTIONS, ...[...extras, check].map((s) => [s.id, s.label])].map(([id, label]) => `<a href="#/analytics${id ? '/' + id : ''}"${section === id ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav>
      ${health ? `</div>${check.html()}` : `<div class="row">${extra ? extra.side?.(f.all) ?? '' : `<select class="field" data-range aria-label="Period">${f.years.map((y) => `<option value="${y}"${y === range ? ' selected' : ''}>${y}</option>`).join('')}<option value=""${range === '' ? ' selected' : ''}>All years</option></select>`}${made || extra?.quiet ? '' : '<button class="btn" data-act="dates">Add a past date</button>'}</div></div>
      ${extra?.plain ? '' : made ? '<div class="banner"><p><b>These dates are made up.</b> They show what the charts look like with two years of dinners, and nothing is saved.</p><button class="btn" data-act="example">Back to my dates</button></div>'
    : few ? `<div class="banner"><p><b>${own().length ? `${count(own().length, 'date')} recorded so far.` : 'No dates recorded yet.'}</b> Every dinner you mark as cooked fills in these charts.</p><button class="btn" data-act="example">Show example dates</button></div>` : ''}
      ${waits ? `<div class="banner"><p><b>${count(waits, 'change')} to the history waiting.</b> They are kept in this browser until the new version of the Google script is deployed.</p></div>` : ''}
      ${extra ? extra.html(f.all, !!made) : draw[section](f)}`}`;
  }

  pages.analytics = {
    title: 'Analytics', html: (section) => `<div class="pad stats enter"><h1>Analytics</h1><div data-part="stats">${html(section)}</div></div>`, parts: { stats: html },
    after: () => { more = false; setTimeout(() => $('.stats')?.classList.remove('enter'), 900); }, // the charts grow in once, not on every change
  };
  if (typeof document !== 'undefined') tooltips();
  acts.example = () => { made = made ? null : example(recipes(), today()); range = null; refresh(); };
  acts['dish-sort'] = (b) => { sort = b.dataset.v; refresh(); };
  acts['dish-more'] = () => { more = !more; refresh(); };
  document.addEventListener('change', (e) => { if (e.target.dataset.range === undefined) return; range = e.target.value; refresh(); $('[data-range]')?.focus(); });

  acts.span = (b) => { // the dinners of one day, month or year
    const { key } = b.dataset, list = (made ?? own()).filter((x) => x.day.startsWith(key)), title = key.length === 10 ? long({ day: key }) : key.length === 7 ? `${FULL[Number(key.slice(5)) - 1]} ${key.slice(0, 4)}` : key;
    sheet(`<div class="shut"><h2>${esc(title)}</h2><button class="btn" data-act="close">Close</button></div><div class="in"><p class="muted">Cooked ${count(list.length, 'time')}</p><ul class="waits">${[...list].reverse().map((x) => { const r = recipe(x.name); return `<li>${r ? `<a href="${esc(link(r.name))}">${node(r)}<span>${esc(r.name)}</span></a>` : `<span>${esc(x.name)}</span>`}<small>${key.length === 10 ? esc(x.time) : short(x.day)}</small></li>`; }).join('')}</ul></div>`);
  };

  // ---------- the dates of one recipe ----------

  const log = (name, when, on, was) => ({ doc: 'history', do: 'cook', on, name, at: when, was, ...(recipe(name) ? {} : { link: name }) });
  const prop = (r, value) => ({ doc: recipeDoc(r.name), do: 'prop', key: 'last made', value });
  const stamp = (x) => x.day + 'T' + (x.time || '00:00') + ':00';

  function dates(name) {
    const list = name ? [...datesOf(name)].reverse() : [];
    sheet(`<div class="shut"><h2>${name ? 'Dates for ' + esc(name) : 'Add a past date'}</h2><button class="btn" data-act="close">Close</button></div><div class="in">
      <form data-form="date" data-name="${esc(name ?? '')}">${name ? '' : `<label><span>Recipe</span><select class="field" name="name" style="width:100%">${recipes().map((r) => `<option>${esc(r.name)}</option>`).join('')}</select></label>`}<label><span>Cooked on</span><input class="field" type="date" name="day" max="${today()}" required></label><p class="problem" role="alert"></p><div><button class="btn main">Add date</button></div></form>
      ${list.length ? `<ul class="list dates">${list.map((x) => `<li><span>${esc(long(x))}</span>${journal.scoreButton(x)}<button class="btn" data-act="date-off" data-name="${esc(name)}" data-at="${esc(at(x))}" aria-label="Remove ${esc(long(x))}">Remove</button></li>`).join('')}</ul>` : ''}</div>`);
  }
  acts.dates = (b) => dates(b.dataset.name);

  forms.date = (f, d, say) => {
    const r = recipe(f.dataset.name || d.get('name')), name = r?.name ?? f.dataset.name, day = history.split(d.get('day'))?.day;
    if (!day) return say('Choose a date.');
    if (day > today()) return say('That date has not been yet.');
    if (datesOf(name).some((x) => x.day === day)) return say(`${name} already has ${short(day)}.`);
    const last = history.split(r?.made), ops = [log(name, day, true, r?.made)];
    if (r && (!last || last.day < day)) ops.push(prop(r, day + 'T00:00:00')); // the note keeps the latest date
    store.add(...ops); dates(name); toast(`${name} added for ${short(day)} ${day.slice(0, 4)}.`);
  };

  acts['date-off'] = (b) => {
    const { name } = b.dataset, r = recipe(name), gone = datesOf(name).find((x) => at(x) === b.dataset.at);
    if (!gone) return dates(name);
    const old = r?.made, last = history.split(old), left = datesOf(name).filter((x) => x !== gone).at(-1);
    const moves = r && last && last.day === gone.day && (!gone.time || last.time === gone.time); // it was the date in the note, so the one before takes its place
    store.add(log(name, at(gone), false), ...(moves ? [prop(r, left ? stamp(left) : '')] : []));
    dates(name);
    toast(`${short(gone.day)} removed.`, ['Undo', () => { store.add(log(name, at(gone), true), { doc: 'history', do: 'rate', name, at: at(gone), ratings: gone.ratings, minutes: gone.minutes, next: gone.next }, ...(moves ? [prop(r, old)] : [])); if ($('#sheet [data-form=date]')) dates(name); }], 10000);
  };

  return {
    line(r) { // for the recipe's own page
      if (person.guest() && !datesOf(r.name).length) return '';
      const all = datesOf(r.name), y = thisYear(), mine = all.filter((x) => x.day.startsWith(y));
      return `${all.length ? `${count(mine.length, 'time')} in ${y}${mine.length ? ` (${mine.slice(-4).map((x) => short(x.day)).join(', ')}${mine.length > 4 ? ' and before' : ''})` : ''} ` : ''}<button class="link" style="padding:0" data-act="dates" data-name="${esc(r.name)}">${all.length ? 'All dates' : 'Add a past date'}</button>`;
    },
  };
}
