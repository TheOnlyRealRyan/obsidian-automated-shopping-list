// The Analytics tab: how often each recipe was cooked, on which dates, and what the recipe book is made up of.
// The dates come from the note "Cooking History"; everything else from the recipes' properties.
import { history } from './vault-scripts.js';
import { norm } from './vault.js';
import { groupLink, groupsBy } from './sidebar.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dateOf = (day) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d); };
const short = (day) => `${Number(day.slice(8))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;
const long = (x) => dateOf(x.day).toLocaleDateString('en-ZA', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + (x.time ? ', ' + x.time : '');
const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const at = (x) => (x.day + ' ' + x.time).trim();

// One year of the history: { total, months: [12 lists], cooked: [{ name, r, dates }] most often first, never: [recipes] }
export function tally(rows, recipes, year) {
  const mine = rows.filter((x) => x.day.startsWith(year + '-')), by = new Map(), known = new Map(recipes.map((r) => [norm(r.name), r]));
  for (const x of mine) {
    const key = norm(x.name);
    if (!by.has(key)) by.set(key, { name: known.get(key)?.name ?? x.name, r: known.get(key), dates: [] });
    by.get(key).dates.push(x);
  }
  return {
    total: mine.length,
    months: MONTHS.map((_, i) => mine.filter((x) => Number(x.day.slice(5, 7)) === i + 1)),
    cooked: [...by.values()].sort((a, b) => b.dates.length - a.dates.length || at(b.dates.at(-1)).localeCompare(at(a.dates.at(-1)))),
    never: recipes.filter((r) => !by.has(norm(r.name))),
  };
}

const DETAILS = [['type', (r) => r.types.length], ['season', (r) => r.season.length || r.types.some((t) => t === 'side' || t === 'spice')], ['cuisine', (r) => r.cuisine], ['total time', (r) => r.time], ['servings', (r) => r.servings], ['source', (r) => r.source]];
export const missing = (recipes) => recipes.map((r) => ({ r, gaps: DETAILS.filter(([, has]) => !has(r)).map(([name]) => name) })).filter((x) => x.gaps.length);

export function analytics({ esc, keep, store, recipes, recipe, recipeDoc, node, link, pages, acts, forms, sheet, toast, refresh, $ }) {
  const thisYear = () => String(new Date().getFullYear());
  let year = null, month = null, saved = {};
  const rows = () => { const text = store.view().history; if (saved.text !== text) saved = { text, rows: history.read(text) }; return saved.rows; };
  const datesOf = (name) => rows().filter((x) => norm(x.name) === norm(name));

  // ---------- the page ----------

  const bars = (title, list, of) => { // one measure, so one colour; every bar has its number beside it
    const top = Math.max(1, ...list.map(of));
    return `<section><h3>${title}</h3><ul class="bars">${list.map((g) => `<li><a href="${esc(groupLink(g.id))}"><span>${esc(g.label)}</span><i><b style="width:${(of(g) / top) * 100}%"></b></i><span class="n">${of(g)}</span></a></li>`).join('')}</ul></section>`;
  };

  function html() {
    const now = thisYear(), all = rows(), book = recipes(), years = [...new Set([now, ...all.map((x) => x.day.slice(0, 4))])].sort().reverse();
    if (!years.includes(year)) year = now;
    const t = tally(all, book, year), top = t.cooked[0], most = Math.max(1, ...t.months.map((m) => m.length)), waits = store.held;
    if (month !== null && !t.months[month].length) month = null;
    const list = month === null ? t.cooked : tally(t.months[month], book, year).cooked;
    const times = new Map(t.cooked.map((x) => [norm(x.name), x.dates.length])), what = keep.get('stats', 'book');
    const of = what === 'book' ? (g) => g.list.length : (g) => g.list.reduce((n, r) => n + (times.get(norm(r.name)) ?? 0), 0);
    const tile = (label, value, more = '') => `<div><dt>${label}</dt><dd>${value}</dd>${more ? `<dd class="muted">${more}</dd>` : ''}</div>`;
    const gaps = missing(book);
    return `${waits ? `<div class="callout"><h2>${count(waits, 'change')} to the history waiting</h2><p>They are kept in this browser. They are saved to the vault once the new version of the Google script is deployed.</p></div>` : ''}
    <div class="row stats-year"><select class="field" data-year aria-label="Year">${years.map((y) => `<option${y === year ? ' selected' : ''}>${y}</option>`).join('')}</select><button class="btn" data-act="dates">Add a past date</button></div>
    <dl class="tiles">${tile('Times cooked', t.total)}${tile('Different recipes', t.cooked.length, `of ${book.length} in the book`)}${tile('Most cooked', top ? esc(top.name) : 'None yet', top ? count(top.dates.length, 'time') : '')}${tile('Last cooked', all.length ? short(all.at(-1).day) : 'None yet', all.length ? esc(all.at(-1).name) : '')}</dl>
    <section class="stat"><h2>Cooked per month</h2>
      ${t.total ? `<div class="months" role="group" aria-label="Show one month">${t.months.map((m, i) => `<button data-act="month" data-m="${i}" aria-pressed="${month === i}"${m.length ? '' : ' disabled'} aria-label="${MONTHS[i]}: ${count(m.length, 'time')}" title="${esc(m.map((x) => short(x.day) + ' ' + x.name).join('\n'))}"><span class="n">${m.length || ''}</span><i style="height:${(m.length / most) * 130}px"></i><span>${MONTHS[i]}</span></button>`).join('')}</div>` : ''}
      ${t.total ? '' : `<p class="muted">Nothing is recorded for ${year}. Press “Mark as cooked” here, or “Cooked” in Obsidian, and the date is kept. Dinners from before can be added with “Add a past date”.</p>`}</section>
    ${t.total ? `<section class="stat"><div class="row"><h2>How often, and when</h2>${month === null ? '' : `<button class="btn" data-act="month" data-m="${month}">Only ${MONTHS[month]}. Show all of ${year}</button>`}</div>
      <table class="cooked"><thead><tr><th>Recipe</th><th class="n">Times</th><th>Dates in ${year}</th><th><span class="hide">Change</span></th></tr></thead><tbody>${list.map((x) => `<tr><td>${x.r ? `<a href="${esc(link(x.name))}">${node(x.r)}${esc(x.name)}</a>` : esc(x.name)}</td><td class="n">${x.dates.length}</td><td class="when">${x.dates.map((d) => `<span>${short(d.day)}</span>`).join(', ')}</td><td><button class="link" data-act="dates" data-name="${esc(x.name)}" aria-label="Change the dates of ${esc(x.name)}">Change</button></td></tr>`).join('')}</tbody></table>
      ${t.never.length ? `<details><summary>${count(t.never.length, 'recipe')} not cooked in ${year}</summary><p>${t.never.map((r) => `<a href="${esc(link(r.name))}">${esc(r.name)}</a>`).join(', ')}</p></details>` : ''}</section>` : ''}
    <section class="stat"><div class="row"><h2>By type, season, cuisine and time</h2><div class="seg" role="group" aria-label="Count">${[['book', 'Recipes in the book'], ['cooked', 'Times cooked in ' + year]].map(([v, label]) => `<button data-act="stats" data-v="${v}" aria-pressed="${what === v}">${label}</button>`).join('')}</div></div>
      <div class="splits">${[['type', 'Type'], ['season', 'Season'], ['time', 'Total time'], ['cuisine', 'Cuisine']].map(([by, title]) => { const g = groupsBy(book, by); return bars(title, by === 'time' ? g : g.sort((a, b) => !a.key - !b.key || of(b) - of(a)), of); }).join('')}</div>
      <p class="muted">A recipe with two types, such as beef and lamb, counts under both.</p></section>
    ${gaps.length ? `<section class="stat"><details><summary>${count(gaps.length, 'recipe is', 'recipes are')} missing details</summary><ul class="gaps">${gaps.map((x) => `<li><a href="#/edit/${encodeURIComponent(x.r.name)}">${esc(x.r.name)}</a> <span class="muted">${x.gaps.join(', ')}</span></li>`).join('')}</ul></details></section>` : ''}`;
  }

  pages.analytics = { title: 'Analytics', html: () => `<div class="pad"><h1>Analytics</h1><div data-part="stats">${html()}</div></div>`, parts: { stats: html } };
  acts.stats = (b) => { keep.set('stats', b.dataset.v); refresh(); };
  acts.month = (b) => { const m = Number(b.dataset.m); month = month === m ? null : m; refresh(); };
  document.addEventListener('change', (e) => { if (e.target.dataset.year === undefined) return; year = e.target.value; month = null; refresh(); $('[data-year]')?.focus(); });

  // ---------- the dates of one recipe ----------

  const log = (name, when, on, was) => ({ doc: 'history', do: 'cook', on, name, at: when, was });
  const prop = (r, value) => ({ doc: recipeDoc(r.name), do: 'prop', key: 'last made', value });
  const stamp = (x) => x.day + 'T' + (x.time || '00:00') + ':00';

  function draw(name, note = '') {
    const list = name ? [...datesOf(name)].reverse() : [], d = new Date(), today = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
    sheet(`<div class="shut"><h2>${name ? 'Dates for ' + esc(name) : 'Add a past date'}</h2><button class="btn" data-act="close">Close</button></div><div class="in">
      <form data-form="date" data-name="${esc(name ?? '')}">${name ? '' : `<label><span>Recipe</span><select class="field" name="name" style="width:100%">${recipes().map((r) => `<option>${esc(r.name)}</option>`).join('')}</select></label>`}<label><span>Cooked on</span><input class="field" type="date" name="day" max="${today}" required></label><p class="problem" role="alert">${esc(note)}</p><div><button class="btn main">Add date</button></div></form>
      ${list.length ? `<ul class="list dates">${list.map((x) => `<li><span>${esc(long(x))}</span><button class="btn" data-act="date-off" data-name="${esc(name)}" data-at="${esc(at(x))}" aria-label="Remove ${esc(long(x))}">Remove</button></li>`).join('')}</ul>` : ''}</div>`);
  }
  acts.dates = (b) => draw(b.dataset.name);

  forms.date = (f, d, say) => {
    const r = recipe(f.dataset.name || d.get('name')), name = r?.name ?? f.dataset.name, day = history.split(d.get('day'))?.day;
    if (!day) return say('Choose a date.');
    if (dateOf(day) > new Date()) return say('That date has not been yet.');
    if (datesOf(name).some((x) => x.day === day)) return say(`${name} already has ${short(day)}.`);
    const last = history.split(r?.made), ops = [log(name, day, true, r?.made)];
    if (r && (!last || last.day < day)) ops.push(prop(r, day + 'T00:00:00')); // the note keeps the latest date
    store.add(...ops); draw(name); toast(`${name} added for ${short(day)} ${day.slice(0, 4)}.`);
  };

  acts['date-off'] = (b) => {
    const { name } = b.dataset, r = recipe(name), gone = datesOf(name).find((x) => at(x) === b.dataset.at);
    if (!gone) return draw(name);
    const old = r?.made, last = history.split(old), left = datesOf(name).filter((x) => x !== gone).at(-1);
    const moves = r && last && last.day === gone.day && (!gone.time || last.time === gone.time); // it was the date in the note, so the one before takes its place
    store.add(log(name, at(gone), false), ...(moves ? [prop(r, left ? stamp(left) : '')] : []));
    draw(name);
    toast(`${short(gone.day)} removed.`, ['Undo', () => { store.add(log(name, at(gone), true), ...(moves ? [prop(r, old)] : [])); if ($('#sheet [data-form=date]')) draw(name); }], 10000);
  };

  return {
    line(r) { // for the recipe's own page
      const all = datesOf(r.name), y = thisYear(), mine = all.filter((x) => x.day.startsWith(y));
      return `${all.length ? `${count(mine.length, 'time')} in ${y}${mine.length ? ` (${mine.slice(-4).map((x) => short(x.day)).join(', ')}${mine.length > 4 ? ' and before' : ''})` : ''} ` : ''}<button class="link" style="padding:0" data-act="dates" data-name="${esc(r.name)}">${all.length ? 'All dates' : 'Add a past date'}</button>`;
    },
  };
}
