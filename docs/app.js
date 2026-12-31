import * as V from './vault.js';
import { openDatabase, persistence, backups, delayFor } from './persistence.js';
import { Store, bookOf, docOf, post, recipeDoc, originalFields } from './store.js';
import { lib, filters, cooked, history as past } from './vault-scripts.js'; // the vault's own, so scaling, times and shopping amounts match the notebook
import { DRIVE_URL } from './config.js';
import { offline } from './offline.js';
import { sidebar, groupOf, isFavourite } from './sidebar.js';
import { tags } from './tags.js';
import { ideas } from './ideas.js';
import { suggest } from './suggest.js';
import { roulette } from './roulette.js';
import { peek } from './peek.js';
import { switcher } from './switcher.js';
import { week, sendWord } from './week.js';
import { freshness } from './freshness.js';
import { byHome, counter, have, mainOf, sharing } from './have.js';
import { DISH, match } from './match.js';
import { GUEST, users, profile } from './profile.js';
import { join } from './join.js';
import { MATCHERS, OWNER, hasOwnPassword, readPeople, setPeople } from './people.js';
import { preferences } from './preferences.js';
import { names, welcome } from './welcome.js';
import { photoStore } from './pictures.js';
import { photoSizes, thumbs } from './thumbs.js';
import { TEST, testPost, hasTest, fillTest, clearTest, editAsObsidian } from './testdb.js';
import { setupCook, openCook, begun, redrawStep } from './cook.js';
import { importing } from './import.js';
import { photos } from './photo.js';
import { remove } from './remove.js';
import { ownerOf, sharing as shareable } from './share.js';
import { takeButton, taking } from './take.js';
import { exporting } from './export.js';
import { often } from './often.js';
import { later, part } from './later.js';
import { costs } from './costs.js';
import { cheaper } from './cheaper.js';
import { betterPrices } from './better.js';
import { budgeting } from './budget.js';
import { macros } from './macros.js';
import { makeit } from './makeit.js';
import { servings, sizeOf, usual, words as servingWords } from './servings.js';
import { putMarks, showMarks, stepAmounts, writtenAmount } from './amounts.js';
import { convertLine, convertStep, neat } from './units.js';
import { journal } from './journal.js';
import { collecting } from './collection.js';
import { meals } from './meals.js';
import { energy } from './energy.js';
import { shopping } from './shopping.js';
import { BIN, CHECK, PENCIL, svg, toolButton, filtersButton, orderButton, offChip } from './lean.js';
import { ICONS, mealplan } from './mealplan.js';
import { reorder } from './reorder.js';
import { GIFT, surprises } from './surprise.js';
import { facts } from './facts.js';
import { missed as missing, isDish, NOT_COOKED } from './missed.js';
import { BACK, dated, isDate, iso, gone, shortDay, spoken } from './dates.js';


const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const changes = (n) => (n === 1 ? '1 change' : n + ' changes');
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const wide = matchMedia('(min-width: 861px)');
// On a phone the page scrolls inside #main and not as a whole, so that the browser's own bars stay put and the menu under it never moves
const scroller = () => (wide.matches ? document.scrollingElement : $('#main'));
const keep = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem('site:' + k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem('site:' + k, JSON.stringify(v)); } catch { /* private window */ } },
};

setPeople(keep.get('people', [])); // who signed up, as this device last heard
const send = (url, body) => (url === TEST ? testPost(body) : post(url, body));
let storageWarning = '';
const database = await openDatabase().catch(() => null);
const storage = await persistence(localStorage, database, message => { storageWarning = message; });
const store = new Store({ storage, post: send, notice: (t) => toast(t, null, 9000), changed: (part) => queueMicrotask(part === 'status' ? refreshStatus : refresh) });
store.met = (list) => { if (JSON.stringify(list) !== JSON.stringify(keep.get('people', []))) keep.set('people', list); };
// Moving between the test data and Drive starts clean, so test changes never end up in the vault
const connect = (url) => store.connect(url, TEST);
if (DRIVE_URL && store.s.url !== DRIVE_URL) connect(DRIVE_URL);
else if (!store.s.url && await fetch('copy.json', { method: 'HEAD' }).then((r) => r.ok, () => false)) connect(TEST);
const testing = () => store.s.url === TEST;

// ---------- what is in the vault ----------

const parsed = new Map(); // note text -> recipe, so that a redraw does not read 60 notes again
let listed = {};
function recipes() {
  const from = store.view().recipes;
  if (listed.from === from) return listed.all;
  const last = new Map(store.own ? past.read(store.view().history).map((c) => [V.norm(c.name), c.day + (c.time ? 'T' + c.time : '')]) : []); // when someone with a plan of their own last had each
  const me = person.me(), likes = new Set(me === OWNER ? [] : readPeople(store.view().people).liked.filter((l) => l.who.some((p) => V.norm(p) === V.norm(me))).map((l) => V.norm(l.name)));
  const all = [...from.values()].map(({ name, text, whose, file = name }) => {
    let r = parsed.get(text);
    if (!r || r.name !== name) { r = V.readRecipe(name, text); r.minutes = filters.minutes(r.time); r.madeAt = cooked.parse(r.made); if (!r.sized) r.scale = usual(r); parsed.set(text, r); }
    if (store.own) { r.made = last.get(V.norm(name)) ?? ''; r.madeAt = cooked.parse(r.made); r.scale = store.portions(name) || usual(r); }
    r.liked = me === OWNER ? r.tags.some((t) => V.norm(t) === V.FAVOURITE) : likes.has(V.norm(name));
    Object.assign(r, { whose, file });
    return r;
  });
  if (parsed.size > 600) parsed.clear();
  all.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  listed = { from, all, by: new Map(all.map((r) => [V.norm(r.name), r])) };
  return all;
}
const own = (name) => { recipes(); return listed.by.get(V.norm(name)); }; // from the book of whoever uses the device
let lent = {};
function borrowed(name) { // someone else's recipe, for a meal that is shared with them. It is in no list, and cannot be changed
  if (!name || !person.me()) return undefined;
  const v = store.view(), key = V.norm(name);
  if (lent.v !== v) lent = { v, by: new Map() };
  if (!lent.by.has(key)) {
    const [book, found] = (slots.lenders().get(key) ?? []).map((who) => [bookOf(who), v.books[bookOf(who)].get(key)]).find(([, x]) => x) ?? [];
    const r = found && V.readRecipe(found.name, found.text);
    if (r) {
      Object.assign(r, { lent: book, whose: book, file: r.name, note: found.text, minutes: filters.minutes(r.time), made: '', madeAt: null, liked: false, sized: true });
      r.scale = (store.own && store.portions(r.name)) || usual(r);
    }
    lent.by.set(key, r);
  }
  return lent.by.get(key);
}
const recipe = (name) => own(name) ?? borrowed(name);
const dish = (name) => recipe(name) ?? (isDish(name) ? { name, bare: true, made: '', madeAt: null } : null); // a dinner without a recipe can be cooked too
const plan0 = () => when.days(0); // the Dinner Plan note, as this person may see it
// The days of the week in view: the plan page can show any week, and the rest is about this one
const plan = (k = { plan: when.at, meals: when.at }[route()[0]] ?? 0) => when.days(k);
// The dot of a recipe: its type's colour, or two halves for a recipe tagged with two
const paint = (r) => { const [a, b] = r?.types ?? []; return a ? ` style="--c:${b ? `linear-gradient(90deg, var(--${a}) 50%, var(--${b}) 50%)` : `var(--${a})`}"` : ''; };
const node = (r, cls = '') => `<span class="node ${cls}"${paint(r)}></span>`;
// A recipe in a list: a small photo, the name and the time. `more` is a second line, only for what the list was asked about
const slim = (r, more = [], left = []) => { const sub = more.filter(Boolean).join(', '); return `${thumb.html(r)}<span class="what"><b>${esc(r.name)}</b>${sub ? `<small>${esc(cap(sub))}</small>` : ''}${prefs.badge(r)}${prefs.doubt(r, left)}</span><span class="end">${esc(time(r))}</span>`; };
const time = (r) => r.time.replace(/ plus .*/, '');
const made = (r) => (r.madeAt ? 'Made ' + cooked.ago(r.madeAt) : 'Not made yet');
const DAYS = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };
const fullDay = (d) => (isDate(d) ? spoken(d) : DAYS[V.norm(d)] ?? d);
const link = (name) => '#/recipe/' + encodeURIComponent(name);

// ---------- changes ----------

function planDay(row, to, isRecipe = true, d = plan()[row]) { // an Undo passes the day it is about, as another week may be in view by then
  const from = d && (isDate(d.day) ? when.weeks().days.get(d.day)?.name ?? '' : plan0()[row]?.name);
  const join = d?.date && to && slots.joinOf(d.date); // a dinner of Abby's own takes the place of joining the others
  if (d && from !== to) store.add({ doc: 'plan', do: 'plan', row, day: d.day, from, to, link: isRecipe }, ...(join ? [{ doc: 'mealplan', do: 'slot', was: join, to: null }] : []));
  return d;
}

function markCooked(r, row, day = row === undefined ? null : plan()[row], also, quiet = false) { // `also`: what its Undo takes back as well. quiet: nobody asked for it, so nothing is asked or said
  const late = day && gone(day), doc = recipeDoc(r.name), old = r.made, date = late ? new Date(day.date + 'T18:00') : new Date(), at = cooked.stamp(date); // a day that is over was cooked on that day
  const logged = { doc: 'history', do: 'cook', on: true, name: r.name, at, was: old, ...(r.bare ? { link: r.name } : {}) }; // first the history, then the date in the recipe
  const prop = (value) => (r.bare || late && r.madeAt > date ? [] : [{ doc, do: 'prop', key: 'last made', value }]);
  const dated = late && isDate(day.day), kept = dated ? when.weeks().days.get(day.day) : null, note = kept && V.norm(kept.name) === V.norm(r.name) ? kept : null; // a past week keeps its dinner, as cooked
  const planned = (on) => { const step = (from, to) => ({ doc: 'plan', do: 'plan', row, day: day.day, from, to, link: !r.bare }); return !day || (dated && !note) ? [] : note ? [{ doc: 'weeks', do: 'plan', day: day.day, to: note.name, link: !r.bare, said: on ? 'yes' : note.said }] : [on ? step(day.name, '') : step('', day.name)]; };
  const { day: madeOn, time } = past.split(at), scored = diary.before(r.name), panel = () => day && row === sel && wide.matches && route()[0] === 'plan';
  const along = r.bare && day?.date ? meal.follow({ date: day.date, name: r.name }, { date: past.split(at).day }) : []; // cooked on another day than planned: its details go along
  store.add(logged, ...prop(at), ...planned(true), ...along);
  const undo = () => { // what it did, taken back
    store.add({ ...logged, on: false }, ...prop(old), ...planned(false), ...along); also?.();
    if (panel()) openDay(row);
  };
  if (quiet) return { at: madeOn + ' ' + time, undo };
  if (panel()) openDay(row); else if (day && !wide.matches) sel = null;
  scored(madeOn + ' ' + time, undo); // asks how it was, and offers the undo
}

function cookedNow(name) { // cooked today, for the window of journal.js. The dinner of today counts as that dinner
  const days = when.days(0), i = days.findIndex((d) => d.date === iso(new Date()) && V.norm(d.name) === V.norm(name));
  return i < 0 ? markCooked(dish(name), undefined, null, null, true) : markCooked(dish(name), i, days[i], null, true);
}

// ---------- finding a recipe ----------

const month = new Date().getMonth(); // South African seasons, October to March is summer
const DEFAULTS = { season: month >= 9 || month <= 2 ? 'summer' : 'winter', type: '', time: '', fav: '', sort: 'oldest' };
const find = {
  plan: { ...DEFAULTS, ...keep.get('find', {}), q: '' },
  book: { season: '', type: '', time: '', fav: '', sort: 'name', q: '', group: '', all: '' },
};
if (find.plan.type === 'meatless') find.plan.type = 'vegetarian'; // the tag's name until 27 December 2026, may still be saved as a filter
const PARTS = V.PARTS; // the lists show these only when asked

let common = {};
function shares() { // what a recipe has in common with the other planned days; kept until the plan or a recipe changes
  const v = store.view();
  if (common.v !== v || common.sel !== sel || common.at !== when.at) common = { v, sel, at: when.at, of: sharing(plan().filter((d, i) => d.name && i !== sel).map((d) => recipe(d.name)).filter(Boolean)) };
  return common.of;
}

let home = {};
function atHand() { // how many of a recipe's main ingredients are in the fridge; kept until the note changes
  const note = store.view().kitchen;
  if (home.note !== note || !home.of) { const mine = V.readKitchen(note); home = { note, any: mine.length > 0, of: counter(mine) }; }
  return home;
}
const inFridge = (r, where) => { const x = find[where].sort === 'kitchen' && !find[where].q && atHand().any && atHand().of(r); return x && x.total ? `${x.got} of ${x.total} in my fridge` : ''; };
const emptyFridge = (where) => (find[where].sort === 'kitchen' && !find[where].q && !atHand().any ? '<p class="muted">Nothing is ticked in your fridge yet. <a href="#/have">Tick what you have</a></p>' : '');

const dinners = (where) => !find[where].type && (where === 'plan' || (!find[where].group && !find[where].all)); // desserts, sides, spices and drinks only when asked

const free = (where) => find[where].free ?? []; // the allergens that are left out
function search(where) {
  const f = find[where], words = V.norm(f.q).split(/\s+/).filter(Boolean);
  const out = (groupOf(recipes(), f.group)?.list ?? recipes()).filter((r) => {
    if (!prefs.without(r, free(where))) return false; // also in a search: who leaves out gluten never wants it back by typing
    const text = V.norm([r.name, r.cuisine, r.tags.join(' '), r.ingredients].join(' '));
    if (words.length) return words.every((w) => text.includes(w)); // a search looks through everything
    if (f.fav && !isFavourite(r)) return false;
    if (f.season && !r.season.includes(f.season)) return false;
    if (f.type ? !r.types.includes(f.type) : dinners(where) && r.types.some((t) => PARTS.includes(t))) return false;
    return !f.time || (r.minutes !== null && r.minutes <= Number(f.time));
  });
  if (words.length) { const q = V.norm(f.q); return out.sort((a, b) => V.norm(b.name).includes(q) - V.norm(a.name).includes(q)); }
  if (f.sort === 'shared') { const n = new Map(out.map((r) => [r, shares()(r).length])); return out.sort((a, b) => n.get(b) - n.get(a)); }
  if (f.sort === 'kitchen') return out.sort(byHome(atHand().of));
  if (food.sorts[f.sort]) return out.sort(food.sorts[f.sort]);
  return f.sort === 'oldest' ? out.sort((a, b) => (a.madeAt ?? 0) - (b.madeAt ?? 0)) : out;
}

function filterBar(where) {
  const f = find[where], on = (k, v) => `data-act="filter" data-where="${where}" data-k="${k}" data-v="${v}" aria-pressed="${f[k] === v}"`;
  const pick = (k, label, list) => `<select class="field" data-filter="${where}" data-k="${k}" aria-label="${label}">${list.map(([v, t]) => `<option value="${v}"${f[k] === v ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
  const used = V.TYPES.filter((t) => recipes().some((r) => r.types.includes(t)));
  return `<div class="line"><div class="seg" role="group" aria-label="Season">${[['', 'All'], ['summer', 'Summer'], ['winter', 'Winter']].map(([v, t]) => `<button type="button" ${on('season', v)}>${t}</button>`).join('')}</div>
    ${pick('time', 'Total time', [['', 'Any time'], ['30', '30 min or less'], ['60', '1 hour or less']])}</div>
    <div class="line scroll">${where === 'book' && !f.group ? `<button type="button" class="chip" data-act="filter" data-where="book" data-k="all" data-v="yes" aria-pressed="${dinners(where)}">Dinners only</button>` : ''}${f.group === 'favourites' ? '' : `<button type="button" class="chip" ${on('fav', 'yes')}>Favourites</button>`}${used.map((t) => `<button type="button" class="chip" ${on('type', t)}><span class="node" style="--c:var(--${t})"></span>${cap(t)}</button>`).join('')}</div>
    <div class="line without" role="group" aria-label="Without these allergens"><span class="muted">Without</span>${prefs.allergens().map(([k, label]) => `<button type="button" class="chip" ${freeing(where, k)} aria-pressed="${free(where).includes(k)}">${label}</button>`).join('')}</div>`;
}
const freeing = (where, k) => `data-act="free" data-where="${where}" data-v="${k}"`;

// A list of recipes shows only its search. The filters, and beside the plan the dinners without a recipe, open from a button
const tool = { plan: '', book: '', shop: '', fridge: '' }; // 'filters', 'none' or ''
const BOWL = '<path d="M5 11.500h14a7 7 0 0 1-14 0zM8 20h8M9 8c0-1.500 1.500-1.500 1.500-3M13.500 8c0-1.500 1.500-1.500 1.500-3"/>';
const orderHtml = (where) => orderButton(Object.entries(SORTS).filter(([k]) => (k !== 'shared' || where === 'plan') && (!food.sorts[k] || person.macros())), find[where].sort, find[where].sort !== PLAIN[where], `data-filter="${where}" data-k="sort"`, 'Order recipes by');
const toolsHtml = (where) => orderHtml(where) + filtersButton(where, tool[where] === 'filters', active(where).filter(([k]) => k !== 'all').length + free(where).length) + (where === 'plan' ? toolButton(where, 'none', 'No recipe', BOWL, tool.plan === 'none') : '');
const SORTS = { oldest: 'Not had lately', kitchen: 'Most in my fridge', shared: 'Shares items', protein: 'Most protein', light: 'Fewest kcal', name: 'A to Z' }, PLAIN = { plan: 'oldest', book: 'name' };
function active(where) { // the filters that are on: [key, the value that takes it off, label]
  const f = find[where];
  return [where === 'book' && dinners(where) && ['all', 'yes', 'Dinners only'], f.season && ['season', '', cap(f.season)], f.time && ['time', f.time, f.time === '30' ? '30 min or less' : '1 hour or less'], f.fav && f.group !== 'favourites' && ['fav', f.fav, 'Favourites'], f.type && ['type', f.type, cap(f.type)]].filter(Boolean);
}
let other = false; // the box for the name of a dinner without a recipe
const noneHtml = () => `<div class="row" role="group" aria-label="Without a recipe">${[...new Set([...NOT_COOKED, ...idea.all().map((i) => i.name)])].map((n) => `<button type="button" class="btn" data-act="text" data-name="${esc(n)}">${esc(n)}</button>`).join('')}<button type="button" class="btn${other ? ' on' : ''}" data-act="other" aria-expanded="${other}">Other</button></div>${other ? `<form data-form="other" class="add"><input class="field" name="name" maxlength="100" aria-label="Name of the dinner" placeholder="Name of the dinner" autocomplete="off" enterkeyhint="done"><button class="btn main">${over() ? 'Save' : 'Plan it'}</button><p class="problem" role="alert"></p></form><p class="muted">Saved by name only, without a recipe. Once cooked, it counts in Analytics.</p>` : ''}`;
const barHtml = (where) => (tool[where] === 'filters' ? filterBar(where) : tool[where] ? noneHtml() : '');
const finder = (where) => `<div class="filters lean"><div class="find"><input type="search" data-search="${where}" value="${esc(find[where].q)}" placeholder="Search recipes or ingredients" aria-label="Search recipes or ingredients" autocomplete="off" enterkeyhint="search"><div class="row" data-part="tools">${toolsHtml(where)}</div></div><div class="drawer" data-bar="${where}">${barHtml(where)}</div></div>`;
const sizes = photoSizes(keep); // of the photos in the list of recipes and in the one beside the plan
function tallyHtml(where, text) { // how many there are, and the filters that are on
  const book = where === 'book', left = tool[where] === 'filters' ? '' : free(where).map((k) => offChip(`No ${prefs.allergen(k).toLowerCase()}`, freeing(where, k))).join('');
  const chips = left + (find[where].q || tool[where] === 'filters' ? '' : active(where).filter(([k]) => k !== 'all').map(([k, v, label]) => offChip(esc(label), `data-act="filter" data-where="${where}" data-k="${k}" data-v="${v}"`)).join('')); // the search looks through everything, and the open filters show themselves
  if (book) return text || chips ? `<div class="tally">${text ? `<p class="count">${text}</p>` : ''}${chips}</div>` : ''; // its count is under the title and the photo size in its menu
  return `<div class="tally sized"><div class="tally"><p class="count">${text}</p>${chips}</div>${sizes.html(where)}</div>`;
}

// ---------- dinner plan ----------

let sel = null; // the row being planned

const COPY = svg(sendWord === 'Copy' ? '<rect x="8.500" y="8.500" width="12" height="12" rx="2.500"/><path d="M15.500 8.500V6A2.500 2.500 0 0 0 13 3.500H6A2.500 2.500 0 0 0 3.500 6v7A2.500 2.500 0 0 0 6 15.500h2.500"/>' : '<path d="M12 14.500V3.500M7.500 7.500L12 3l4.500 4.500M6.500 11H5v9.500h14V11h-1.500"/>');
const CARDS = svg('<rect x="3" y="5.500" width="10.500" height="14" rx="2" transform="rotate(-10 8 12.500)"/><path d="M12.800 4.300l5.700 1a2 2 0 0 1 1.600 2.300l-1.900 10.300a2 2 0 0 1-2.300 1.600l-1.600-.3"/><path d="M8.300 15.200l-2.100-1.700a1.350 1.350 0 0 1 1.800-2 1.350 1.350 0 0 1 2.200 1.400z"/>');
const WHEEL = svg('<circle cx="12" cy="13" r="8.500"/><circle cx="12" cy="13" r="1.500"/><path d="M12 11.500v-7M13.300 13.800l6 3.400M10.700 13.800l-6 3.400M10 1.500h4l-2 3z"/>');

const STARS = svg('<path d="M10 4.500l1.700 4.800 4.800 1.700-4.800 1.700L10 17.500l-1.700-4.800L3.500 11l4.800-1.700z"/><path d="M18 14.500l.8 2.200 2.200.8-2.200.8-.8 2.200-.8-2.200-2.200-.8 2.200-.8zM18 3.500v3M16.500 5h3"/>');

// Three ways to choose dinners, above the week. Whatever cannot be used in the week in view is greyed and not taken away, so that nothing moves
const off = (no) => (no ? ' disabled' : '');
const funHtml = () => `<button type="button" class="fun auto-fill" data-act="offer"${off(when.at < 0 || !plan().some((d) => !d.name && !gone(d)))}>${STARS}<b>Auto suggest</b></button><a class="fun match" href="#/match">${CARDS}<b>Swipe to&nbsp;match</b></a><button type="button" class="fun spin" data-act="roulette"${off(when.at < 0)}>${WHEEL}<b>Dinner roulette</b></button>`;
const SORT = svg('<path d="M7.500 4v16M7.500 20l-3.500-3.500M7.500 20l3.500-3.500M16.500 20V4M16.500 4L13 7.500M16.500 4L20 7.500"/>');
const FUNNEL = svg('<path d="M4 5h16l-6.250 7.500v5.500l-3.500 2v-7.500z"/>');
const copyHtml = () => `<button type="button" class="icon" data-act="dinners-only" aria-pressed="${slots.only()}" title="${slots.only() ? 'Show all meals' : 'Show only dinners'}" aria-label="Show only dinners">${FUNNEL}</button><button type="button" class="icon" data-act="reorder" title="Reorder dinners" aria-label="Reorder dinners"${off(when.at < 0 || !sorter.can())}>${SORT}</button><button type="button" class="icon" data-act="send-plan" title="${sendWord} plan" aria-label="${sendWord} plan"${off(!slots.count())}>${COPY}</button>`;
const clearHtml = () => `<button class="btn danger" data-act="clear-plan"${off(when.at < 0 || !slots.left())}>Clear the week</button>`;

// The chosen day: a card for each of its meals, next to each other and always as tall, so that nothing under them moves. A phone
// has them under each other. The picture and the title open the recipe. `off`: the bin, `side`: the servings, `done`: it was cooked
const MORE = svg('<path d="M12 5v14M5 12h14"/>');
const OPEN = svg('<path d="M12 6.500c-2-1.500-4.500-2-8-2v13.500c3.500 0 6 .5 8 2 2-1.500 4.500-2 8-2V4.500c-3.500 0-6 .5-8 2zM12 6.500V20"/>');
const chosen = ({ name, r, kind = 'dinner', icon = ICONS[kind], meta, done, sides = '', side = '', buttons = '', off = '' }) => `<li class="item">${r ? `<a class="pic" href="${link(r.name)}" title="Open recipe" tabindex="-1" aria-hidden="true"${paint({ types: r.types.slice(0, 1) })}>${DISH}${r.image ? `<img data-image="${esc(r.image)}" alt="" hidden>` : ''}<span class="open">${OPEN}</span></a>` : `<div class="pic plain">${icon}</div>`}
  <small class="kind">${cap(kind)}</small><b class="name" title="${esc(name)}">${prefs.mark(r)}${r ? `<a href="${link(r.name)}">${esc(name)}</a>` : esc(name)}</b><p class="muted" title="${esc(meta)}">${done ? `<span class="cooked">${CHECK}${esc(done)}</span>` : ''}${esc(meta)}</p>${sides}${off ? `<div class="does">${off}</div>` : ''}${side || buttons ? `<div class="row">${side}${buttons}</div>` : ''}</li>`;
const withWho = (what, who) => [what, what && who ? who.replace(/^(With|Just)/, (w) => w.toLowerCase()) : who].filter(Boolean).join(', ');
function nowHtml() {
  const day = slots.dayOf(sel), add = day?.date && !person.guest() ? `<button type="button" class="more" data-act="slot-add" data-date="${day.date}" title="Add a meal">${MORE}<span>Add a meal</span></button>` : '';
  const items = day ? day.meals.map((m, i) => {
    if (!slots.seen(m)) return '';
    const off = slots.own(m) ? `<button type="button" class="icon" data-act="slot-del" data-ask="yes" data-day="${esc(day.key)}" data-i="${i}" title="Remove" aria-label="Remove ${esc(m.name || m.meal)}">${BIN}</button>` : '';
    const sides = m.meal === 'dinner' ? slots.sidesHtml(m, day.key, i) : '';
    if (m.d) return gone(m.d) || !m.d.name ? missed.past(m.d, off, sides) : planned(m, off, sides);
    if (m.same && slots.secretOf(m)?.hidden) return secret(slots.secretOf(m), m, off, sides);
    const r = m.name && recipe(m.name), change = m.slot && slots.own(m) ? `<button type="button" class="icon" data-act="slot" data-i="${slots.indexOf(m)}" title="Change" aria-label="Change ${esc(m.name || m.meal)}">${PENCIL}</button>` : '';
    return chosen({ name: m.name || 'Nothing planned yet', r, kind: m.meal, sides, meta: withWho(r && time(r), m.with), side: r && slots.own(m) ? serve.stepper(r) : '', off: change + off });
  }).filter(Boolean) : [];
  return items.length ? `<div class="now"><ul>${items.join('')}</ul>${add}</div>`
    : `<div class="now blank"><p><b>${over() ? 'Nothing recorded' : slots.none()}</b></p><p class="muted">${person.guest() ? '' : over() ? 'Choose what you had from the recipes below.' : 'Choose a recipe below.'}</p>${add}</div>`;
}
const secret = (s, m, off, sides) => chosen({ name: m.name, r: null, sides, icon: GIFT, meta: withWho(veil.tag(s), m.with), side: veil.warning(s), off }); // someone else's surprise
function planned(m, off, sides) {
  const { d, with: who } = m;
  if (d.surprise?.hidden) return secret(d.surprise, m, off, sides);
  off = person.guest() ? off : veil.button({ ...d, row: m.row }) + off;
  const r = recipe(d.name);
  return chosen({ name: d.name, r, sides, meta: withWho(d.surprise ? veil.tag(d.surprise) : r ? time(r) : meal.about(meal.entry(d.date, d.name)) || 'No recipe', who), side: r ? serve.stepper(r) : '', off,
    buttons: r ? '' : meal.button(d.date, d.name) });
}

function choicesHtml() {
  const list = search('plan'), f = find.plan, days = plan(), name = V.cleanName(f.q);
  const when = (r) => days.filter((d) => V.norm(d.name) === V.norm(r.name)).map(shortDay).join(', ');
  const same = (r) => { const s = f.sort === 'shared' && !f.q ? shares()(r) : []; return s.length ? 'shares ' + s.join(', ') : ''; };
  const rows = list.map((r) => `<li><button class="pick" data-act="choose" data-name="${esc(r.name)}" data-peek="${esc(r.name)}">${slim(r, [when(r) && 'planned for ' + when(r), same(r), ['protein', 'light'].includes(f.sort) && food.brief(r), inFridge(r, 'plan')], free('plan'))}</button></li>`).join('');
  if (!recipes().length && !f.q) return NO_BOOK();
  const own = name && !recipe(name) ? `<div class="row" style="margin-top:14px"><button class="btn" data-act="choose" data-name="${esc(name)}">Plan “${esc(name)}” without a recipe</button><a class="btn" href="#/new/${encodeURIComponent(name)}">Write this recipe</a></div>` : '';
  return `${tallyHtml('plan', list.length ? `${list.length} ${list.length === 1 ? 'recipe' : 'recipes'}${f.q ? ' match your search' : ''}` : f.q ? 'No recipe matches your search.' : 'No recipe matches. Take a filter off.')}${emptyFridge('plan')}<ul class="list slim ${sizes.of('plan')}">${rows}</ul>${own}`;
}

const over = () => { const d = plan()[sel]; return d && gone(d) ? { d, end: missed.of(d) } : null; }; // the chosen day, if it has passed
const dayTitle = () => esc(fullDay(over() ? over().d.date : plan()[sel]?.day ?? ''));
const swapTitle = () => (person.guest() ? 'Recipes' : over() ? 'Add what you had' : 'Add a recipe');
const panelHtml = () => `<h2 data-part="title">${dayTitle()}</h2>`;
const panelBody = () => `<div class="slot" data-part="now">${nowHtml()}</div><section class="pickers"><h3 data-part="swap">${swapTitle()}</h3>${finder('plan')}<div data-part="choices">${choicesHtml()}</div></section>`;

function openDay(row) {
  sel = row; find.plan.q = '';
  if (!wide.matches) tool.plan = '';
  if (!wide.matches) sheet(`<div class="shut">${panelHtml()}<button class="btn" data-act="close">Close</button></div><div class="in" data-day>${panelBody()}</div>`, 'tall', () => { if (!wide.matches) { sel = null; refresh(); } });
  else if ($('.panel .pickers')) $('.panel [data-search]').value = ''; // the list is there already, and stays where it is
  else drawPanel();
  refresh();
}
function drawPanel() { const p = $('.panel .inner'); if (p) p.innerHTML = when.at < -BACK ? '<p class="muted">A week that is over. Choose a dinner to open its recipe.</p>' : plan().length ? panelHtml() + panelBody() : ''; }

function choose(name, isRecipe) {
  if (tool.plan === 'none') { tool.plan = ''; other = false; filtered('plan'); }
  const row = sel, before = plan()[row]?.name;
  if (over()) { find.plan.q = ''; if (!wide.matches) $('#sheet').close(); missed.record(row, name); if (wide.matches && route()[0] === 'plan') openDay(row); return; }
  const d = planDay(row, name, isRecipe);
  find.plan.q = '';
  if (!wide.matches) { $('#sheet').close(); if (before && before !== name) toast(`${before} replaced by ${name}.`, ['Undo', () => { planDay(row, before, !!recipe(before), d); redrawPlan(); }], 8000); return; }
  const next = before ? -1 : plan().findIndex((x, i) => i > row && !x.name);
  openDay(next >= 0 ? next : row);
}


const pages = {};
pages.plan = {
  title: 'Meal plan',
  html: () => (plan().length
    ? `<div class="plan"><section class="week"><div class="top"><h1>${person.swipes() ? 'Our meal plan' : 'Meal plan'}</h1><div class="tools" data-part="copy">${copyHtml()}</div></div><div class="games" data-part="games">${funHtml()}</div><div class="weeks" data-part="weeks">${when.nav()}</div><div data-part="budget">${budget.line()}</div><div data-part="finished">${fresh.card()}</div><ol class="mdays" data-part="week">${slots.html()}</ol><details class="facts"><summary>Dinners in numbers</summary><div data-part="facts"></div></details><div data-part="today">${shared.today()}</div><div class="clear" data-part="clear">${clearHtml()}</div></section><section class="panel" aria-label="The chosen day"><div class="inner"></div></section></div>`
    : `<div class="pad"><h1>Meal plan</h1><p class="muted" style="margin-top:10px">The plan table was not found in the Dinner Plan note. It needs a column called Dinner.</p></div>`),
  after() {
    // Calculate weekly totals on demand. Refresh keeps them current while open.
    const totals = $('.plan details.facts');
    totals?.addEventListener('toggle', () => {
      if (!totals.open || !totals.isConnected) return;
      const body = $('[data-part=facts]', totals);
      body.innerHTML = body.was = factsHtml();
    });
    if (!wide.matches || when.at < -BACK) { sel = null; if (wide.matches) drawPanel(); return; }
    if (sel === null || !plan()[sel]) sel = Math.max(0, plan().findIndex((d) => !d.name && (when.at < 0 || !gone(d))));
    drawPanel(); refresh();
  },
  parts: { budget: () => budget.line(), finished: () => fresh.card(), copy: copyHtml, games: funHtml, clear: clearHtml, weeks: () => when.nav(), title: dayTitle, swap: swapTitle, week: () => slots.html(), facts: () => $('.plan details.facts[open]') ? factsHtml() : undefined, now: nowHtml, tools: () => toolsHtml('plan'), choices: choicesHtml },
};

// ---------- recipes ----------

const NO_BOOK = () => `<div class="stack" style="margin-top:14px"><p>You have no recipes yet.</p><p class="muted">Add your first one, or import some from the other profiles.</p><div class="row import-actions">${route()[0] === 'plan' ? '<a class="btn" href="#/new">Add recipe</a>' : ''}${takeButton}</div></div>`;
const bookHtml = () => {
  if (!recipes().length) return NO_BOOK();
  const list = search('book'), group = groupOf(recipes(), find.book.group);
  if (find.book.group && !group) return '<p class="muted">Nothing is in this group any more. <a href="#/recipes">Show all recipes</a></p>';
  if (group && !group.list.length) return '<p class="muted">No favourites yet. Star a recipe in the list or on its page. <a href="#/recipes">Show all recipes</a></p>';
  const about = (r) => [['protein', 'light'].includes(find.book.sort) && food.brief(r), inFridge(r, 'book')];
  return `${tallyHtml('book', list.length ? '' : find.book.q ? 'No recipe matches your search.' : 'No recipe matches. Take a filter off.')}${emptyFridge('book')}
  <ul class="book slim ${sizes.of('book')}">${list.map((r) => `<li><a class="pick" href="${link(r.name)}">${slim(r, about(r), free('book'))}</a>${tag.star(r)}</li>`).join('')}</ul>`;
};
const bookCount = () => {
  const n = recipes().length, list = n ? search('book').length : 0, plain = !find.book.q && !active('book').some(([k]) => k !== 'all') && !free('book').length;
  return !n ? '' : list === n ? n + (n === 1 ? ' recipe' : ' recipes') : plain && dinners('book') ? `${list} ${list === 1 ? 'dinner' : 'dinners'}, ${n} recipes in all` : `${list} of ${n} recipes`;
};
let bookMenu = false; // what is needed less often: the size of the photos and the check of all recipes
const bookMenuHtml = () => `<button type="button" class="icon" data-act="book-menu" aria-expanded="${bookMenu}" title="More" aria-label="More">${svg('<path class="dots" d="M6 12h.01M12 12h.01M18 12h.01"/>')}</button>${bookMenu ? `<div class="pop"><div class="photo-size"><span>Photos</span>${sizes.html('book')}</div><a href="#/analytics/check">${CHECK}Check recipes</a></div>` : ''}`;
const shutBookMenu = () => { if (bookMenu) { bookMenu = false; refresh(); } };
document.addEventListener('click', (e) => { if (!e.target.closest?.('[data-act=book-menu], [data-act=size]')) shutBookMenu(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && bookMenu) { shutBookMenu(); $('[data-act=book-menu]')?.focus(); } });
pages.recipes = {
  title: 'Recipes',
  html: (group = '') => (find.book.group = group, `<div class="pad recipes"><div class="top"><div><h1>${esc(groupOf(recipes(), group)?.label ?? 'Recipes')}</h1><p class="count" data-part="book-count">${bookCount()}</p></div><div class="row">${group ? '<a class="btn" href="#/recipes">Show all</a>' : ''}<a class="btn main add-recipe" href="#/new">Add recipe</a><div class="book-more" data-part="book-menu">${bookMenuHtml()}</div></div></div>${finder('book')}<div data-part="book">${bookHtml()}</div></div>`),
  after: showImages, parts: { tools: () => toolsHtml('book'), book: bookHtml, 'book-count': bookCount, 'book-menu': bookMenuHtml },
};

// ---------- one recipe ----------

function inline(s) { // the Markdown that turns up inside a line
  return esc(s)
    .replace(/!\[\[[^\]]*\]\]/g, '')
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, to, label) => { const el = document.createElement('i'); el.innerHTML = to; const r = recipe(el.textContent.split('#')[0].split('/').pop()); return r ? `<a href="${esc(link(r.name))}">${label ?? to}</a>` : label ?? to; })
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, (_, a, url) => `${a}<a href="${url}" target="_blank" rel="noopener">${url.replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$|\/$/g, '')}</a>`)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '$1');
}
const stepHtml = (line, r) => { const l = convertStep(line, serve.units(r)); return inline(l.includes('://') ? l : l.replace(/(\d)-(?=\d)/g, '$1-\u2060')); }; // keeps "25-35" on one line
// The steps for the cooking view, each with the amounts of what goes in and, for "the sauce ingredients", what those are
function stepsHtml(r, steps) {
  const own = r.ingredients.split('\n'), found = stepAmounts(steps, own.map((l, i) => { if (!l.trim() || /^#/.test(l)) return { text: l }; const has = prefs.line(r, i).text; return { text: plainLine(has, r), ...(has !== l && { own: l }) }; })), size = sizeOf(r);
  return steps.map((s, i) => {
    const { marks, list } = found[i], fixed = r.scale !== 1 && writtenAmount(s);
    return { html: showMarks(stepHtml(putMarks(s, marks), r), marks, (a) => ` <span class="amt">(${esc(a).replace(/ /g, '\u00a0').replace(/\u00a0\/\u00a0/g, ' / ')})</span>`),
      under: `${list.length ? `<ul class="amts">${list.map((l) => `<li>${inline(l)}</li>`).join('')}</ul>` : ''}${fixed ? `<small class="muted">Amounts written in the step itself are for ${size.n} ${esc(servingWords(r, size.n))}.</small>` : ''}` };
  });
}
const paras = (t) => t.split('\n').filter((l) => l.trim()).map((l) => `<p>${inline(l)}</p>`).join('');

const plainLine = (l, r) => convertLine(r.scale === 1 ? l : neat(lib.scaleLine(l, r.scale)), serve.units(r));
const shownLine = (l, r) => inline(plainLine(l, r)); // for the servings and in the units of the page
function ingredientsHtml(r) {
  let out = '', open = false;
  for (const [i, l] of r.ingredients.split('\n').entries()) {
    if (!l.trim()) continue;
    if (/^#/.test(l)) { out += (open ? '</ul>' : '') + `<h3>${inline(l.replace(/^#+\s*/, ''))}</h3>`; open = false; continue; }
    if (!open) { out += '<ul class="list">'; open = true; }
    const { cls, buttons, under, text: has } = prefs.line(r, i), text = shownLine(has, r);
    out += `<li${cls}>${buttons || under ? `<span>${text}${under}</span>${buttons && `<span class="does">${buttons}</span>`}` : text}</li>`;
  }
  return (out + (open ? '</ul>' : '')) || '<p class="muted">No ingredients yet.</p>';
}

const PLAY = svg('<path d="M8 5.500v13l10.500-6.500z"/>');
const obsidian = (r) => 'obsidian://open?vault=' + encodeURIComponent('Obsidian Vault') + '&file=' + encodeURIComponent('Personal/Food/' + (r.whose === 'recipe' ? `Recipes/${r.file}` : `Recipes ${ownerOf(r.whose)}/${r.file} (${ownerOf(r.whose)})`));

const plannedOn = (r, weeks = [0]) => weeks.flatMap((k) => slots.days(k)).flatMap((d) => d.meals.flatMap((m) => [m, ...(m.sides ?? [])]).filter((m) => V.norm(m.name) === V.norm(r.name) && !m.other).map((m) => shortDay(d.d) + (m.meal === 'dinner' ? '' : ' ' + m.meal))).join(', ');
let side = {}; // on a narrow screen: the half that is in view, { name, v }

function recipeHtml(name) {
  const r = recipe(name);
  if (!r) return `<h1>${esc(name)}</h1><p class="muted" style="margin:10px 0 18px">There is no recipe with this name. It may have been renamed or removed, or it is not one of yours.</p><a class="btn" href="#/recipes">All recipes</a>`;
  let host = ''; try { host = new URL(r.source).hostname.replace(/^www\./, ''); } catch { /* not a link */ }
  const planned = plannedOn(r);
  const props = [
    ['Type', r.types.length ? `<span class="row" style="gap:4px 14px">${r.types.map((t) => `<span class="row"><span class="node" style="--c:var(--${t})"></span>${cap(t)}</span>`).join('')}</span>` : ''],
    ['Season', r.season.map(cap).join(', ')], ['Time', esc(r.time)],
    ['Servings', esc(r.scale === 1 ? r.servings : r.servings && `${r.servings}, shown ${serve.say(r)}`)],
    [r.lent ? 'Recipe of' : person.guest() ? 'Belongs to' : '', esc(ownerOf(r.whose))], ['Shared by', r.lent ? '' : esc(r.from)],
    ['Cost', r.lent ? '' : price.line(r)], ['Macros', !person.macros() ? '' : r.lent ? esc(food.brief(r)) : food.line(r)], ['Cuisine', esc(r.cuisine)], ['Last made', r.madeAt ? cap(cooked.ago(r.madeAt)) : ''], ['Cooked', stats.line(r)], ...diary.props(r), ['Planned', esc(planned)],
    ['Source', host ? `<a href="${esc(r.source)}" target="_blank" rel="noopener">${esc(host)}</a>` : inline(r.source)],
    ['Tags', r.lent ? '' : person.guest() ? esc(V.ownTags(r.tags).join(', ')) : tag.line(r)], ['Obsidian', `<a href="${esc(obsidian(r))}">Open note</a>`],
  ].filter(([k, v]) => k && v);
  const steps = r.directions.split('\n').filter((l) => l.trim()), go = begun(r.name) ? 'Carry on cooking' : 'Start cooking', half = V.norm(side.name) === V.norm(r.name) ? side.v : 'ingredients';
  return `${prefs.banner(r)}<div class="lead">${r.image ? `<div class="photo"><img data-image="${esc(r.image)}" alt="" hidden>${r.lent ? '' : photo.button(r)}</div>` : ''}<div class="about"><div class="titled"><h1>${esc(r.name)}</h1>${r.lent ? '' : photo.button(r)}${r.lent ? '' : share.button(r)}${exporter.button(r)}${r.lent ? '' : `<a class="icon" href="#/edit/${encodeURIComponent(r.name)}" aria-label="Edit recipe" title="Edit recipe">${PENCIL}</a>${tag.star(r)}`}</div>
    <div class="begin">${steps.length ? `<button class="go-cook" data-act="cook" data-name="${esc(r.name)}" title="${go}" aria-label="${go}">${PLAY}</button>` : ''}<div class="does">${serve.control(r)}${make.buttons(r)}${r.lent ? share.keepButton(r) : ''}</div></div>
    <dl class="props">${props.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></div></div>
    ${r.notes ? `<div class="callout"><h2>Notes</h2>${paras(r.notes)}</div>` : ''}${diary.notes(r)}
    <div class="halves seg" role="group" aria-label="Show">${[['ingredients', 'Ingredients'], ['directions', 'Directions']].map(([v, t]) => `<button type="button" data-act="half" data-v="${v}" data-name="${esc(r.name)}" aria-pressed="${half === v}">${t}</button>`).join('')}</div>
    <div class="cook" data-half="${half}"><section><div class="head"><h2>Ingredients</h2><span class="muted">${esc(serve.say(r))}</span></div>${ingredientsHtml(r)}</section>
    <section><div class="head only-wide"><h2>Directions</h2></div>${steps.length ? `<ol class="steps">${steps.map((l) => `<li>${stepHtml(l, r)}</li>`).join('')}</ol>` : '<p class="muted">No directions yet.</p>'}
    ${r.extra.map((x) => `<div class="callout"><h2>${x.title}</h2>${paras(x.text)}</div>`).join('')}</section></div>${r.lent ? '' : diary.scrap.html(r)}`;
}

const pictures = photoStore({ store }), picture = pictures.card, thumb = thumbs({ esc, pictures }); // a promise of the address of a photo for a card
async function showImages() {
  thumb.paint();
  for (const img of document.querySelectorAll('img[data-image]')) {
    const src = await pictures.draw(img.dataset.image, (to) => { if (img.isConnected) { img.src = to; img.hidden = false; } });
    if (!img.isConnected) continue;
    const box = img.closest('.photo'); if (box) box.hidden = !src; // its space is kept while the photo loads
  }
}
pages.recipe = {
  title: (name) => recipe(name)?.name ?? name,
  html: (name) => `<article class="pad recipe" data-part="recipe">${recipeHtml(name)}</article>`,
  after: showImages, parts: { recipe: recipeHtml },
};

// ---------- adding and editing ----------

function formHtml(r, isNew) {
  const tick = (group, list, one) => list.map((t) => `<label class="check"><input type="${one ? 'radio' : 'checkbox'}" name="${group}" value="${t}"${r[group].includes(t) ? ' checked' : ''}><span>${cap(t)}</span></label>`).join('');
  const text = (name, label, hint = '', more = '') => `<label><span>${label}</span><input class="field" name="${name}" value="${esc(r[name])}" ${more}>${hint ? `<small>${hint}</small>` : ''}</label>`;
  const area = (name, label, hint) => `<label><span>${label}</span><small>${hint}</small><textarea class="field" name="${name}" rows="${name === 'notes' ? 3 : 8}">${esc(r[name])}</textarea></label>`;
  const problem = '<p class="problem" id="problem" role="alert"></p>'; // next to what it is about
  return `<div class="pad"><h1 style="margin-bottom:22px">${isNew ? 'Add recipe' : 'Edit ' + esc(r.name)}</h1>${isNew ? fromLink.html(r.source) : ''}<form data-form="recipe" data-name="${isNew ? '' : esc(r.name)}" novalidate>
    ${isNew ? text('name', 'Name', '', 'maxlength="100" required autocomplete="off" aria-describedby="problem"') + problem : ''}
    <fieldset><legend>Season</legend><div class="row" style="gap:4px 20px">${tick('season', V.SEASONS, isNew)}</div></fieldset>
    <fieldset><legend>Type</legend><div class="row" style="gap:4px 20px">${tick('types', V.TYPES)}</div></fieldset>
    <div class="three">${text('time', 'Total time', '', 'placeholder="1 h 30 min"')}${text('servings', 'Servings', '', 'placeholder="4"')}${text('cuisine', 'Cuisine', '', 'type="search" list="cuisines" autocomplete="off" placeholder="Search cuisines"')}</div>
    ${fromLink.cuisines(recipes())}
    ${isNew ? '' : text('source', 'Source', '', 'inputmode="url" placeholder="https://"')}
    ${area('ingredients', 'Ingredients', 'One per line, amount first, such as “500 g beef mince”. Start a line with # to name a group, such as “# Sauce”.')}
    ${area('directions', 'Directions', 'One step per line. The numbers are added for you.')}
    ${area('notes', 'Notes', 'Anything worth remembering next time.')}
    <div class="save">${isNew ? '' : problem}<div class="row"><button class="btn main">${isNew ? 'Add recipe' : 'Save changes'}</button><a class="btn" href="${isNew ? '#/recipes' : link(r.name)}">Cancel</a>${isNew ? '' : removing.button(r)}</div></div></form></div>`;
}
const BLANK = { name: '', season: [], types: [], time: '', servings: '', cuisine: '', source: '', ingredients: '', directions: '', notes: '' };
pages.new = { title: 'Add recipe', html: (name) => formHtml({ ...BLANK, ...idea.fill(name), name: name ?? '', season: [DEFAULTS.season] }, true), after: () => $('[name=name]').focus() };
pages.edit = { title: (name) => 'Edit ' + name, html: (name) => (own(name) ? formHtml(own(name)) : pages.recipe.html(name)) };

let dirty = false;
function saveRecipe(form) {
  const d = new FormData(form);
  if (!form.dataset.name) d.set('source', $('#from').value.trim());
  const fields = Object.fromEntries(['time', 'servings', 'cuisine', 'source', 'ingredients', 'directions', 'notes'].map((k) => [k, String(d.get(k)).replace(/\r\n/g, '\n')]));
  fields.season = d.getAll('season'); fields.types = d.getAll('types');
  let name = form.dataset.name;
  if (name) { // only what changed goes along, so an edit made in Obsidian to another part is kept
    const now = own(name);
    for (const k in fields) if (String(fields[k]).trim() === String(form.was[k]).trim()) delete fields[k];
    if (!now) { $('.problem', form).textContent = 'This recipe was removed in Obsidian. Copy what you need and add it as a new recipe.'; return; }
    if (Object.keys(fields).length) store.add({ doc: recipeDoc(name), do: 'edit', fields, before: originalFields(form.was, fields) });
  } else {
    name = V.cleanName(d.get('name'));
    const bad = !name ? 'Give the recipe a name.' : own(name) ? `There is already a recipe called ${own(name).name}. Use another name, or edit that one.` : '';
    if (bad) { $('.problem', form).textContent = bad; const el = $('[name=name]', form); el.setAttribute('aria-invalid', 'true'); el.focus(); return; }
    store.add({ doc: recipeDoc(name), do: 'new', name, text: V.newRecipe(name, fields) });
    const image = fromLink.selectedPhoto();
    if (image) photo.save(name, image);
    idea.used(route()[1]);
  }
  price.keepNote(name); food.keepNote(name);
  dirty = false;
  location.replace(link(name));
}

// ---------- shopping ----------

// The meals planned in week `k`, 0 being this one: [{ date, meal, who, name }]. `who` is '' for a meal that is shared
const plannedMeals = (k) => slots.week(k).filter((m) => isDate(m.date));

// ---------- frame: tabs, status, messages ----------

const TABS = [
  ['plan', 'Meal plan', 'Plan', '<circle cx="6" cy="5" r="2.5"/><circle cx="6" cy="19" r="2.5"/><path d="M6 7.5v9M12 5h8M12 19h8M12 12h8"/>'],
  ['recipes', 'Recipes', 'Recipes', '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v18H6.5A1.5 1.5 0 0 1 5 19.5zM5 17.5h14M9 7.5h6"/>'],
  ['shopping', 'Shopping list', 'Shopping', '<path d="M4 6l1.5 1.5L8 5M4 12.5 5.5 14 8 11.5M4 19l1.5 1.5L8 18M12 6.5h8M12 13h8M12 19.5h8"/>'],
  ['have', 'In my fridge', 'Fridge', '<path d="M6.5 3h11A1.5 1.5 0 0 1 19 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-15A1.5 1.5 0 0 1 6.5 3zM5 10h14M8.5 6v1.5M8.5 13v3"/>'],
  ['meals', 'Macros', 'Macros', '<path d="M12 3a9 9 0 1 0 9 9h-9z"/><path d="M16 3.500A8 8 0 0 1 20.500 8H16z"/>'],
  ['analytics', 'Analytics', 'Analytics', '<path d="M4 20h16M7 16v-5M12 16V5M17 16v-8"/>'],
  ['new', '', 'Add', '<path d="M12 5v14M5 12h14"/>'],
];
const onTab = (id, page) => page === id || (id === 'plan' && page === 'match') || (id === 'recipes' && ['recipe', 'edit'].includes(page));
const tabs = () => TABS.filter(([id]) => id !== 'meals' || person.macros()); // for who has the macros on
let open = keep.get('open', []);

function status() {
  if (testing()) return ['test', 'Test data'];
  if (store.unsaved || storageWarning) return ['bad', 'Check storage'];
  if (store.s.ops.some(o => o.conflict)) return ['bad', 'Review edits'];
  if (store.busy) return ['wait-on', store.waiting ? 'Saving' : 'Syncing'];
  if (store.error) return ['bad', store.waiting ? `Sync issue, ${store.waiting} waiting` : 'Sync issue'];
  return store.waiting ? ['wait-on', store.waiting + ' waiting'] : ['', 'Synced'];
}
const statusHtml = () => { const [c, t] = status(); return `<button class="status ${c}" data-act="settings" data-part="status" title="Sync and settings"><i></i>${t}</button>`; };


function frame(page, arg) {
  const tab = (href, label, on, close) => `<div class="tab ${close ? 'page' : ''} ${on ? 'on' : ''}"><a href="${href}"${on ? ' aria-current="page"' : ''}>${esc(label)}</a>${close ? `<button data-act="shut" data-name="${esc(close)}" aria-label="Close ${esc(close)}">×</button>` : ''}</div>`;
  const at = (n) => page === 'recipe' && V.norm(arg) === V.norm(n), title = typeof pages[page].title === 'string' ? pages[page].title : pages[page].title(arg);
  const icon = (act, label, path, cls = '') => `<button class="icon ${cls}" data-act="${act}" title="${label}" aria-label="${label}"><svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg></button>`;
  $('#tabs').innerHTML = icon('side', 'Show menu', '<path d="M4 5h16v14H4zM9.5 5v14"/>') + tabs().slice(0, -1).map(([id, label]) => tab('#/' + id, label, page === id)).join('') +
    `<div class="open">${open.filter((n) => recipe(n)).map((n) => tab(link(n), n, at(n), n)).join('')}${['new', 'edit', 'match'].includes(page) ? tab(location.hash, title, true) : ''}</div>` +
    `<div class="crumb">${['recipe', 'edit', 'new', 'match'].includes(page) ? `<a href="${esc(page === 'match' ? '#/plan' : page === 'edit' ? link(arg) : page === 'recipe' && fromHave ? '#/have' : bookAt)}" aria-label="Back"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></a>` : ''}<span>${esc(title)}</span></div>${icon('switcher', 'Search (Ctrl+K)', '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>', 'go')}${statusHtml()}${person.button()}`;
  $('#nav').innerHTML = tabs().map(([id, , label, path]) => `<a href="#/${id}"${onTab(id, page) ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24">${path}</svg>${label}</a>`).join('');
  bar.show();
  document.title = page === 'plan' ? 'Dinners' : title + ' - Dinners';
}

// Only for what matters: something removed, cleared or replaced (with an Undo), something that went wrong, or what cannot be seen on
// the page. Adding and saving show by themselves, so they stay quiet
function toast(text, action, ms = 4000) {
  const el = document.createElement('div');
  el.className = 'toast'; el.innerHTML = `<span>${esc(text)}</span>`;
  if (action) { const b = document.createElement('button'); b.textContent = action[0]; b.onclick = () => { el.remove(); action[1](); }; el.append(b); }
  const box = $('#toasts');
  for (const old of [...box.children]) if (!$('button', old)) old.remove(); // only messages with an Undo stack up
  if (box.matches(':popover-open')) box.hidePopover();
  while (box.children.length > 2) box.firstChild.remove();
  box.append(el); box.showPopover(); // a popover, so that it also shows above an open sheet
  swipeAway(el, ms);
}

// A message goes by itself after ms, or at once when it is swiped left, right or down. While a finger holds it, it stays
function swipeAway(el, ms) {
  let from = null, by = [0, 0], late = false;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const place = ([x, y], ease) => {
    el.style.transition = ease && !still ? 'transform .18s ease-out, opacity .18s ease-out' : 'none';
    el.style.transform = x || y ? `translate(${x}px, ${y}px)` : '';
    el.style.opacity = Math.max(0, 1 - Math.abs(x) / el.offsetWidth - y / 120);
  };
  setTimeout(() => { if (from) late = true; else el.remove(); }, ms);
  el.addEventListener('pointerdown', (e) => { if (e.isPrimary && !e.button) from = { x: e.clientX, y: e.clientY, at: e.timeStamp, id: e.pointerId, axis: '' }; });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId !== from?.id) return;
    const x = e.clientX - from.x, y = e.clientY - from.y;
    if (!from.axis) { // a tap that shakes a little is still a tap on Undo
      if (Math.hypot(x, y) < 8) return;
      from.axis = Math.abs(x) > Math.abs(y) ? 'x' : 'y'; el.setPointerCapture(e.pointerId);
    }
    by = from.axis === 'x' ? [x, 0] : [0, Math.max(0, y)]; place(by);
  });
  const end = (e) => {
    if (e.pointerId !== from?.id || (e.type === 'lostpointercapture' && e.target !== el)) return; // the text or button under the finger loses it to the message
    const far = Math.abs(by[0]) + by[1], fast = far / Math.max(1, e.timeStamp - from.at) > .4, side = from.axis === 'x';
    from = null;
    if (e.type === 'pointerup' && (far > (side ? 90 : 40) || (fast && far > 24))) {
      place(side ? [Math.sign(by[0]) * innerWidth, 0] : [0, 120], true);
      el.style.pointerEvents = 'none'; setTimeout(() => el.remove(), still ? 0 : 180);
    } else if (late) el.remove();
    else { by = [0, 0]; place(by, true); }
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(type, end);
  el.addEventListener('pointerleave', (e) => { if (from && !from.axis) end(e); });
}

let onShut = null;
function sheet(html, cls = '', then = null) {
  const d = $('#sheet');
  const at = d.open && document.activeElement?.dataset?.act && JSON.stringify(document.activeElement.dataset);
  d.className = cls; d.innerHTML = html; onShut = then;
  d.setAttribute('aria-label', $('h2', d)?.textContent ?? '');
  const root = document.documentElement, bar = innerWidth > root.clientWidth; // the page behind keeps still, scrollbar and all
  if (!d.open) { d.showModal(); root.style.overflow = 'hidden'; root.style.scrollbarGutter = bar ? 'stable' : ''; }
  else ([...d.querySelectorAll('[data-act]')].find((x) => JSON.stringify(x.dataset) === at) ?? $('button', d))?.focus();
  d.scrollTop = 0;
}
$('#sheet').addEventListener('close', () => { if ($('#sheet').open) return; $('#sheet').innerHTML = ''; Object.assign(document.documentElement.style, { overflow: '', scrollbarGutter: '' }); const f = onShut; onShut = null; f?.(); });

// A question in the page itself: resolves to true for yes, false for no or closing it
function ask(title, text, yes, no, danger) {
  return new Promise((done) => {
    let answer = false;
    sheet(`<div class="in"><h2>${esc(title)}</h2><p class="muted" style="margin:6px 0 18px">${esc(text)}</p><div class="row"><button class="btn ${danger ? 'danger full' : 'main'}" data-yes>${esc(yes)}</button><button class="btn" data-act="close" autofocus>${esc(no)}</button></div></div>`, '', () => { if (!wide.matches && sel !== null) { sel = null; refresh(); } done(answer); }); // the question took the place of the day's window. Enter takes the answer that loses nothing
    $('[data-yes]', $('#sheet')).onclick = () => { answer = true; $('#sheet').close(); };
  });
}

const connectHtml = `<h3>Connect Google Drive</h3><p class="muted">Paste the web app address of the script in your Google account. It ends in /exec.</p><form data-form="connect"><input class="field" name="url" inputmode="url" placeholder="https://script.google.com/macros/s/…/exec" aria-label="Web app address" autocomplete="off"><p class="problem" role="alert"></p><div><button class="btn main">Connect</button></div></form>`;
function syncDetails() {
  const waiting = store.s.ops.map(op => {
    const name = store.file(op.doc)?.name ?? op.doc;
    const details = Object.entries(op.conflict ?? {}).map(([key, value]) =>
      `<p><b>${esc(key)}</b><br>Drive: ${esc(value)}<br>Yours: ${esc(op.fields[key])}</p>`).join('');
    return `<li>${esc(name)} &middot; ${esc(op.do)}${details}
      ${details ? `<button class="btn" data-act="resolve" data-id="${esc(op.id)}" data-mine="yes">Use my values</button>
        <button class="btn" data-act="resolve" data-id="${esc(op.id)}">Keep Drive values</button>` : ''}</li>`;
  }).join('');
  const history = store.events.map(e => `<li>${esc(new Date(e.at).toLocaleString())} &middot; ${esc(e.message)}</li>`).join('');
  return `${waiting ? `<section><h3>Pending changes</h3><ol>${waiting}</ol>${store.held ? 'Update Apps Script to send the remaining notes.' : ''}</section>` : ''}
    <section><details><summary>Recent sync activity</summary><ol>${history || 'No sync attempts yet.'}</ol></details></section>
    <section><h3>Offline storage</h3><p>Using ${storage.enabled ? 'IndexedDB with a local recovery copy' : 'localStorage'} on this device.</p>
    <p role="alert">${esc(store.unsaved ? 'Storage full. Keep this tab open and sync now.' : storageWarning)}</p>
    ${database ? `<button class="btn" data-act="storage-mode">${storage.enabled ? 'Roll back to localStorage' : 'Try IndexedDB'}</button>
      <button class="btn" data-act="backups">View backups</button>` : 'IndexedDB and local backups are unavailable in this browser.'}</section>`;
}
function settings() {
  const s = store.s;
  sheet(`<div class="shut"><h2>Sync and settings</h2><button class="btn" data-act="close">Close</button></div><div class="in">
    <section>${testing() ? `<h3>Test data</h3><p class="muted">The site is using a copy of your vault from 25 December, kept in this browser. Change anything you like: nothing reaches Google Drive.</p><div class="row"><button class="btn" data-act="as-obsidian">Make a change as Obsidian</button><button class="btn" data-act="test-reset">Start over</button></div></section><section>${connectHtml}` : s.url ? `<p>${store.error ? esc(store.error) + ' ' : ''}${s.synced ? 'Last read from Google Drive ' + new Date(s.synced).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) + '.' : ''} ${store.waiting ? 'Waiting to be saved: ' + changes(store.waiting) + '.' : ''}</p><button class="btn" data-act="sync">Sync now</button>`
    : connectHtml}</section>
    ${person.guest() ? '' : syncDetails()}
    ${person.guest() || store.own ? '' : when.settings()}</div>`);
}

// ---------- signing in ----------

function door(message = '', who = person.user()) { // on a device that is signed in and has no name yet, it asks for the name alone
  const known = signedIn() && !person.user() && !who, pickName = names({ users: users(), esc, other: known || testing() ? '' : 'Another name' });
  bar.close(); $('#side').hidden = true; document.body.classList.remove('docked');
  document.body.classList.add('out');
  $('#tabs').innerHTML = $('#nav').innerHTML = '';
  if ($('#sheet').open) $('#sheet').close();
  document.title = 'Dinners';
  $('#main').innerHTML = `<div class="door"><svg viewBox="0 0 340 132" aria-hidden="true"><path d="M20 92 88 40l70 50 74-62 88 58" fill="none" stroke="var(--line)" stroke-width="2.5"/><g stroke="var(--page)" stroke-width="5"><circle cx="20" cy="92" r="11" fill="var(--vegetarian)"/><circle cx="88" cy="40" r="15" fill="var(--chicken)"/><circle cx="158" cy="90" r="19" fill="var(--accent)"/><circle cx="232" cy="28" r="13" fill="var(--seafood)"/><circle cx="320" cy="86" r="11" fill="var(--beef)"/></g></svg>
    <h1>What’s for dinner?</h1>${store.s.url ? '' : `<section style="margin-top:18px">${connectHtml}</section>`}</div>`;
  if (!store.s.url) return;
  $('.door').insertAdjacentHTML('beforeend', `<p class="muted hail" style="margin-top:8px">${known ? 'Who is using this device?' : hail(who)}</p>
    <form data-form="login"><input type="text" name="user" value="${esc(account(who))}" autocomplete="username" hidden>${pickName.html(who)}${known ? '' : '<input class="field" type="password" name="password" autocomplete="current-password" placeholder="Password" aria-label="Password" required aria-describedby="problem"><label class="check"><input type="checkbox" data-act="peek"><span>Show password</span></label>'}<p class="problem" id="problem" role="alert">${esc(message)}</p><button class="btn main">${known ? 'Continue' : 'Sign in'}</button>${known || testing() ? '' : joining.button}</form>`);
  nameList = pickName.setup($('.names'), (name) => {
    $('.door .problem').textContent = '';
    if (name === null) { // someone who signed up on another device types the name
      $('.door [name=user]').remove(); $('.names').outerHTML = '<input class="field" name="who" autocomplete="username" maxlength="20" placeholder="Name" aria-label="Name" required>';
      $('.hail').textContent = hail(''); return $('.door [name=who]').focus();
    }
    $('.door [name=user]').value = account(name);
    if (!known) { $('.hail').textContent = hail(name); $('.door [name=password]').focus(); }
  });
}
const account = (who) => (hasOwnPassword(who) ? who : 'dinners'); // what a password manager keeps the password under
let nameList = null;
const hail = (who) => (!who ? 'Sign in to plan the week.' : who === GUEST ? 'Guests can look around, and have their own password.' : who === person.user() ? `Welcome back, ${who}.` : `Hi ${who}, good to see you.`);

// The first time on a device, and after each sign-in: a welcome while the recipes and a small copy of every photo arrive.
// `arriving` is remembered for the reload that sets the page up for another person
const arriving = { get: () => { try { return !!sessionStorage.getItem('arriving'); } catch { return false; } }, set: (on) => { try { if (on) sessionStorage.setItem('arriving', '1'); else sessionStorage.removeItem('arriving'); } catch { /* private window */ } } };
let greeting = false;
const ahead = () => plan(0).filter((d) => d.name && d.date && !gone(d)); // the dinners of this week that are still to come
function about() { // what the welcome says about the person's own things
  const [d] = ahead(), tonight = d?.date === iso(new Date());
  return { recipes: recipes().length, tonight: tonight ? d.name : '', next: d && !tonight ? { name: d.name, day: spoken(d.date).split(' ')[0] } : null, favourites: person.me() ? recipes().filter((r) => r.liked).length : 0, gear: collection.gear() };
}
async function arrive() {
  if (greeting) return;
  greeting = true;
  document.body.classList.add('out'); $('#side').hidden = true; $('#tabs').innerHTML = $('#nav').innerHTML = '';
  try {
    await welcome({ box: $('#main'), esc, who: person.me(), about, photos: (tell) => warm(ahead().map((d) => recipe(d.name)?.image).filter(Boolean), tell),
      read: async () => { if (!store.s.synced) await store.sync().catch((e) => { if (!store.s.synced) throw e; }); await collection.dress(); } });
    greeting = false; arriving.set(false);
    if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(start).ready.catch(() => {}); else start(); // turning the phone at that moment ends the fade, and nothing else
    pull();
  } catch (e) {
    greeting = false;
    if (!signedIn()) return door(e.message);
    $('.hello').classList.add('stuck'); $('.telling').textContent = e.message;
    $('.hello').insertAdjacentHTML('beforeend', '<button class="btn main" data-act="arrive">Try again</button>');
  }
}

const WHY = { password: 'That password is not right.', wait: 'Too many wrong tries. Wait ten minutes and try again.' };
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

async function readCopy(password) { // what the test data starts from: a copy of the vault, encrypted with the password
  const c = await (await fetch('copy.json')).json();
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(c.salt), iterations: c.rounds }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  let plain;
  try { plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(c.iv) }, key, bytes(c.data)); } catch { throw new Error(WHY.password); }
  return new Response(new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
}

// Another key cannot save what the one before left waiting
const blocked = (who) => {
  if (store.s.resume && store.s.resume !== who) return 'Sign in as ' + store.s.resume + ' to recover waiting changes first.';
  if (store.waiting && who !== person.user() && who !== store.s.resume && (!users().includes(who) || hasOwnPassword(who) || hasOwnPassword(person.user()))) return `${changes(store.waiting)} made on this device ${store.waiting === 1 ? 'is' : 'are'} not saved yet. Sign in as ${person.user() || 'the same person'} first.`;
  return '';
};
function enter(who, r) { // signed in, with the key that the script gave
  const was = person.user();
  if (r.people) { setPeople(r.people); store.met(r.people); }
  keep.set('person', who); if (was !== who) keep.set('open', []);
  store.change((s) => { s.key = r.key; delete s.resume; });
  arriving.set(true);
  if (was !== who) return location.reload(); // the page is set up for one person
  arrive();
}
async function signIn({ who, password }) {
  who = users().find((u) => V.norm(u) === V.norm(who)) ?? who.trim();
  if (!who) return nameList.open();
  if (password === undefined) return person.choose(who);
  const say = (t) => { const p = $('.door .problem'); if (p) p.textContent = t; }, button = $('.door .btn');
  if (who !== GUEST && blocked(who)) return say(blocked(who));
  if (store.s.resume && store.s.resume !== who) return say(blocked(who));
  if (who === GUEST && store.waiting) return say(`${changes(store.waiting)} made on this device ${store.waiting === 1 ? 'is' : 'are'} not saved yet, and a guest cannot save. Sign in with your own name first.`);
  button.disabled = true; button.innerHTML = '<span class="spinner"></span>Signing in'; say('');
  try {
    let r;
    if (testing()) { const copy = await readCopy(password); if (!hasTest()) fillTest(copy); r = { key: TEST }; }
    else r = await post(store.s.url, { action: 'login', password, user: who });
    if (r.error) throw new Error(r.error === 'password' && !users().includes(who) ? 'That name or password is not right.' : WHY[r.error] ?? r.error);
    enter(r.name ?? who, r);
  } catch (e) { say(e.message); button.disabled = false; button.textContent = 'Sign in'; $('.door [name=password]')?.select(); }
}

// ---------- drawing ----------

const signedIn = () => store.connected;
function route() {
  const [, page = '', arg] = location.hash.match(/^#\/(\w+)(?:\/(.*))?$/) ?? [];
  let name; try { name = arg && decodeURIComponent(arg); } catch { name = arg; }
  if (page === 'check') return ['analytics', 'check']; // its address before it moved into Analytics
  if (page === 'analytics' && ['macros', 'value'].includes(name) && !person.macros()) return ['analytics'];
  if (page === 'meals' ? !person.macros() : page === 'match' ? !person.swipes() : person.guest() && ['new', 'edit'].includes(page)) return ['plan'];
  return pages[page] && (name || !['recipe', 'edit'].includes(page)) ? [page, name] : ['plan'];
}

let last = null, withMacros = null, bookAt = '#/recipes', fromHave = false; // where the list of recipes was left
function start() {
  if (greeting) return;
  if (!signedIn() || !person.user()) return door();
  if (arriving.get() || !store.s.synced) return arrive();
  document.body.classList.remove('out'); withMacros = person.macros();
  if (!withMacros) for (const [k, f] of Object.entries(find)) if (food.sorts[f.sort]) f.sort = PLAIN[k];
  const [page, arg] = route();
  if (dirty && last !== location.hash) {
    const to = location.hash;
    history.replaceState(null, '', last);
    ask('Leave without saving?', 'What you typed in this recipe will be lost.', 'Leave', 'Keep editing').then((yes) => { if (yes) { dirty = false; location.hash = to; } });
    return;
  }
  dirty = false;
  if (page === 'recipes') bookAt = location.hash;
  if (page === 'recipes' || page === 'have') fromHave = page === 'have';
  if ($('#sheet').open) $('#sheet').close();
  if (page === 'recipe' && recipe(arg) && !open.some((n) => V.norm(n) === V.norm(arg))) { open = [...open, recipe(arg).name].slice(-6); keep.set('open', open); }
  frame(page, arg);
  $('#main').innerHTML = pages[page].html(arg);
  for (const el of document.querySelectorAll('#side [data-part]')) { el.was = shared.side(); el.innerHTML = el.was; }
  const form = $('[data-form=recipe]');
  if (form?.dataset.name) form.was = own(form.dataset.name);
  if (last !== location.hash) { arrivedAt(); if (last !== null) scroller().scrollTop = wide.matches ? 0 : places.get(place) ?? 0; } if (last !== null && last !== location.hash) { if (page !== 'new') $('#main').focus({ preventScroll: true }); }
  last = location.hash;
  pages[page].after?.();
  thumb.paint(); diary.paint();
  rest.settle();
}

// Where each page was scrolled to, for the way back. The browser does this itself only for a page that scrolls as a whole
const places = new Map();
let place = '';
function arrivedAt() { place = history.state?.place ?? ''; if (!place) { place = String(Date.now() + Math.random()); history.replaceState({ place }, ''); } }
$('#main').addEventListener('scroll', () => places.set(place, $('#main').scrollTop), { passive: true });

// After any change: redraw the parts that show data, and leave forms and the search box alone
function refreshStatus() {
  const [c, t] = status();
  for (const el of document.querySelectorAll('[data-part=status]')) {
    if (el.textContent !== t) { el.className = 'status ' + c; el.innerHTML = '<i></i>' + t; }
  }
}

function refresh() {
  if (document.body.classList.contains('out')) return;
  if (!signedIn()) return door(store.s.url ? 'Sign in again to carry on. Nothing was lost.' : '');
  if (withMacros !== null && withMacros !== person.macros() && !dirty) return start(); // switched on or off, here or on another device
  swipes.check();
  refreshStatus();
  const [page, arg] = route();
  for (const el of document.querySelectorAll('[data-part]:not([data-part=status])')) {
    const part = el.dataset.part;
    const draw = pages[page].parts?.[part] ?? shared[part], html = draw?.(arg);
    if (html === undefined || el.was === html) continue;
    const f = document.activeElement, key = el.contains(f) && f.dataset.act && JSON.stringify(f.dataset);
    el.innerHTML = html; el.was = html;
    if (key) [...el.querySelectorAll('[data-act]')].find((x) => JSON.stringify(x.dataset) === key)?.focus({ preventScroll: true });
  }
  swipes.paint(); showImages(); diary.paint();
}

// ---------- events ----------

const acts = {
  'book-menu': () => { bookMenu = !bookMenu; refresh(); },
  size: (b) => { sizes.set(b.dataset.where, b.dataset.v); refresh(); },
  day: (b) => openDay(Number(b.dataset.row)),
  choose(b) { // asks which meal it is for. A plan without dates only has dinners
    const { name } = b.dataset, date = plan()[sel]?.date;
    if (person.guest()) acts.went(b); else if (date) slots.offer(date, name); else choose(name, !!recipe(name));
  },
  text: (b) => choose(b.dataset.name, false),
  other: () => { other = !other; filtered('plan'); $('[data-form=other] input')?.focus(); },
  filter: (b) => { const { where, k, v } = b.dataset, f = find[where]; f[k] = f[k] === v && k !== 'season' ? '' : v; f.q = ''; filtered(where); },
  free: (b) => { const { where, v } = b.dataset, f = find[where]; f.free = free(where).includes(v) ? free(where).filter((k) => k !== v) : [...free(where), v]; filtered(where); },
  tool: (b) => { const { where, v } = b.dataset; other = false; tool[where] = tool[where] === v ? '' : v; if (find[where]) return filtered(where); refresh(); if (where === 'fridge' && tool.fridge && $('.stock .drawer').getBoundingClientRect().top < 100) scroller().scrollTop = 0; },
  went: (b) => { location.hash = link(b.dataset.name); },
  half: (b) => { // slides, as only an attribute changes. Further down the page, the start of the other half comes into view
    side = { name: b.dataset.name, v: b.dataset.v };
    const box = $('.cook[data-half]'), bar = $('.halves'); box.dataset.half = side.v;
    for (const x of bar.children) x.setAttribute('aria-pressed', x.dataset.v === side.v);
    const over = bar.getBoundingClientRect().bottom - box.getBoundingClientRect().top;
    if (over > 0) scroller().scrollBy(0, -over);
  },
  shut: (b) => { const [page, arg] = route(); open = open.filter((n) => n !== b.dataset.name); keep.set('open', open); if (page === 'recipe' && V.norm(arg) === V.norm(b.dataset.name)) location.hash = open.length ? link(open.at(-1)) : '#/recipes'; else frame(page, arg); },
  cook: (b) => openCook(recipe(b.dataset.name)),
  peek: (b) => { for (const i of b.form.querySelectorAll('[name=password], [name=access]')) i.type = b.checked ? 'text' : 'password'; },
  'as-obsidian': async () => { const d = editAsObsidian(); $('#sheet').close(); await store.sync().catch(() => {}); toast(`${d.name} was planned for ${fullDay(d.day)} in Obsidian, and the site picked it up.`, null, 7000); },
  'test-reset': async () => { if (!await ask('Start over?', 'The test data goes back to how it started.', 'Start over', 'Cancel')) return; clearTest(); pictures.clear(); thumb.clear(); store.change((s) => { Object.assign(s, { key: '', files: {}, ops: [], synced: 0 }); }); $('#sheet').close(); door('Sign in to load a fresh copy.'); },
  arrive: () => arrive(), settings: () => settings(), close: () => $('#sheet').close(),
  theme: (b) => { keep.set('theme', b.dataset.v); setTheme(); for (const x of b.parentElement.children) x.setAttribute('aria-pressed', x === b); },
  sync: async () => { await store.sync().catch(() => {}); if ($('#sheet').open) settings(); },
  signout: async () => {
    if (store.waiting && !await ask('Keep waiting edits?', 'They will stay on this browser until you sign back in with this profile.', 'Keep and sign out', 'Cancel')) return;
    try {
      store.signOut(person.user());
      pictures.clear(); thumb.clear(); open = []; keep.set('open', open);
      $('#sheet').close(); door();
      await storage.clearCache();
    } catch (e) { toast(e.message, null, 8000); }
  },
  resolve: async b => {
    if (person.guest() || store.busy) return;
    await store.resolve(b.dataset.id, !!b.dataset.mine).catch(() => {});
    settings();
  },
  'storage-mode': async () => {
    if (person.guest()) return;
    if (store.busy || (store.unsaved && storage.enabled)) return toast('Finish saving before switching storage.');
    try {
      const rescue = store.unsaved ? JSON.stringify(store.s) : undefined;
      await storage.switchMode(!storage.enabled, rescue);
      store.unsaved = false; storageWarning = ''; settings();
    }
    catch (e) { toast('Storage switch failed. Check available space. ' + e.message, null, 9000); }
  },
  backups: async () => {
    if (!store.archive) return;
    try {
      const rows = await store.archive.list();
      if (!store.connected || person.guest()) return;
      sheet(`<div class="shut"><h2>Local backups</h2><button class="btn" data-act="settings">Back</button></div>
        <div class="in"><p>Last 60 versions before changes on this device. Clearing site data removes these copies.</p>
        ${rows.map(r => `<section><details><summary>${esc(r.name)} &middot; ${esc(new Date(r.at).toLocaleString())}</summary>
        <pre style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(r.text)}</pre>
        ${r.pair ? `<p>Also restores ${esc(r.pair.name)}</p><pre style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(r.pair.text)}</pre>` : ''}
        <button class="btn" data-act="restore" data-token="${r.token}">Restore version</button></details></section>`).join('') || 'No backups yet.'}</div>`);
    } catch (e) { toast(e.message); }
  },
  restore: async b => {
    if (!store.connected || !store.archive || store.busy || store.waiting) return toast('Finish syncing first.');
    let r;
    try { r = (await store.archive.list()).find(x => x.token === b.dataset.token); }
    catch (e) { return toast(e.message); }
    if (!r || !await ask('Restore ' + r.name + '?', r.pair ? 'This replaces both the plan and week archive. Both will be backed up first.' : 'This replaces the current note. The current version will be backed up first.', 'Restore', 'Cancel')) return;
    try {
      await store.sync();
      if (store.waiting) throw Error('Resolve pending changes first.');
      if (!store.s.files[r.id] && /^recipe/.test(r.kind)) await store.untrash(r);
      const file = store.s.files[r.id];
      if (!file || file.kind !== r.kind || file.name !== r.name) throw Error('The original note is unavailable.');
      if (r.pair) {
        const pair = r.kind.startsWith('plan') ? { plan: r, weeks: r.pair } : { plan: r.pair, weeks: r };
        return await store.rollWeek([], null, pair);
      }
      if (/^(plan|weeks)(-|$)/.test(r.kind)) throw Error('Copy the needed rows from the preview. Restoring one week file alone could change dates.');
      store.add({ doc: docOf(file), do: 'restore', was: file.text, text: r.text, ours: true });
    } catch (e) { toast(e.message, null, 8000); }
  },
};
function filtered(where) {
  for (const el of document.querySelectorAll(`[data-bar=${where}]`)) {
    const left = $('.scroll', el)?.scrollLeft, key = JSON.stringify(document.activeElement?.dataset);
    el.innerHTML = barHtml(where); if (left && $('.scroll', el)) $('.scroll', el).scrollLeft = left;
    [...el.querySelectorAll('button, select')].find((x) => JSON.stringify(x.dataset) === key)?.focus({ preventScroll: true });
  }
  for (const el of document.querySelectorAll(`[data-search=${where}]`)) if (el.value !== find[where].q) el.value = find[where].q;
  if (where === 'plan') { const { q, ...rest } = find.plan; keep.set('find', rest); }
  refresh();
}
const setTheme = () => {
  const t = keep.get('theme', '');
  if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  for (const m of document.querySelectorAll('meta[name=theme-color]')) m.content = (t || (m.media.includes('dark') ? 'dark' : 'light')) === 'dark' ? '#56359f' : '#b299f6'; // the bar of the browser around the page
};

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (b && acts[b.dataset.act]) acts[b.dataset.act](b);
  else if (e.target === $('#sheet')) $('#sheet').close();
  else if (b) rest.act(b);
});
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'from') dirty = true;
  if (t.dataset.search) { find[t.dataset.search].q = t.value; refresh(); }
  else if (t.dataset.filter) { find[t.dataset.filter][t.dataset.k] = t.value; filtered(t.dataset.filter); }
  else if (t.closest('[data-form=recipe]')) { dirty = true; if (t.ariaInvalid) { t.removeAttribute('aria-invalid'); $('#problem').textContent = ''; } }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.matches('[data-import-file]') && t.files.length) t.form.requestSubmit();
  if (t.closest('[data-form=recipe][data-name=""]') && ['name', 'ingredients', 'types'].includes(t.name)) fromLink.suggestTypes(t.form, t.name);
});
document.addEventListener('keydown', (e) => { // Go on a phone keyboard moves on in a long form instead of saving it half filled in
  const t = e.target;
  if (e.key !== 'Enter' || e.isComposing || t.tagName !== 'INPUT' || !t.closest('[data-form=recipe]')) return;
  e.preventDefault();
  const all = [...t.form.querySelectorAll('.field')]; all[all.indexOf(t) + 1]?.focus();
});
document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, d = new FormData(f), say = (t) => { $('.problem', f).textContent = t; };
  if (f.dataset.form === 'login') signIn({ who: String(d.get('who')), password: d.get('password') ?? undefined });
  if (f.dataset.form === 'recipe' && !person.guest()) saveRecipe(f);
  forms[f.dataset.form]?.(f, d, say);
  if (f.dataset.form === 'connect') {
    const url = String(d.get('url')).trim();
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) return say('The address starts with https://script.google.com/macros/s/ and ends with /exec.');
    connect(url); door();
  }
  if (f.dataset.form === 'password') {
    try {
      const r = await post(store.s.url, { action: 'password', key: store.s.key, old: String(d.get('old')), password: String(d.get('password')) });
      if (r.error) return say(WHY[r.error] ?? r.error);
      store.change((s) => { s.key = r.key; }); $('#sheet').close(); toast('Password changed.');
    } catch (x) { say(x.message); }
  }
});
addEventListener('hashchange', start);
addEventListener('beforeunload', (e) => { if (dirty || store.unsaved) e.preventDefault(); });
addEventListener('storage', (e) => { if (e.key === 'site:person' || e.key === 'recipes:database') return location.reload(); if (e.key === 'recipes' && !store.busy) { store.read(); refresh(); } });
wide.addEventListener('change', () => { if (signedIn() && route()[0] === 'plan') start(); });

// Foreground activity brings checks back to the short interval.
let lastActivity = Date.now(), timer;
function schedule() {
  clearTimeout(timer);
  if (!document.hidden) timer = setTimeout(pull, delayFor(Date.now() - lastActivity, store.failures, store.waiting));
}
async function pull() {
  clearTimeout(timer);
  try {
    if (greeting || !store.connected || document.hidden) return;
    await store.sync(); warm(); veil.reveal();
    if (!dirty && !['edit', 'new'].includes(route()[0])) prefs.begin();
    if (!person.guest() && await when.begin() !== false) missed.settle();
  } catch { /* the status button reports sync failures */ }
  finally { schedule(); }
}
const warm = (first = [], tell) => pictures.warm(recipes().map((r) => r.image).filter(Boolean), [...first, ...swipes.soon().map((r) => r.image).filter(Boolean)], tell, diary.scrap.names());
for (const event of ['pointerdown', 'keydown', 'scroll']) document.addEventListener(event, () => {
  const idle = Date.now() - lastActivity;
  lastActivity = Date.now();
  if (idle >= 120000 && !store.busy) pull();
}, { passive: true, capture: event === 'scroll' });
document.addEventListener('visibilitychange', pull);
addEventListener('online', pull);
schedule();

// ---------- the parts in their own files ----------

const forms = {
  other: (f, d, say) => { const name = V.cleanName(d.get('name')); if (!name) return say('Give the dinner a name.'); choose(recipe(name)?.name ?? name, !!recipe(name)); }, // a name that has a recipe plans that recipe
}, shared = {}; // what they add: forms by name, and pieces of the frame that refresh() keeps current
const person = profile({ $, esc, keep, store, acts, forms, sheet, toast, ask, door, testing });
const ownerKey = (testing() ? 'test:' : 'drive:') + person.user();
if (!person.guest() && person.user()) {
  if (database) store.archive = backups(database, ownerKey);
  store.events = keep.get('sync:' + ownerKey, []);
  store.onHistory = events => keep.set('sync:' + ownerKey, events);
}
const app = { $, esc, cap, keep, store, person, wide, recipes, recipe, recipeDoc, plan, planDay, node, time, made, link, find, pages, acts, forms, shared, sheet, toast, refresh, route, fullDay, PARTS, DEFAULTS, openDay, cookedNow };
const redrawCook = (r) => { const list = $('#cook[open] #cook-list'); if (list) list.innerHTML = `${$('h2', list).outerHTML}${ingredientsHtml(r)}`; redrawStep(); };
const prefs = app.prefs = preferences({ ...app, redraw: redrawCook });
const veil = app.veil = surprises({ ...app, prefs, partner: () => (MATCHERS.includes(person.me()) ? MATCHERS.find((p) => p !== person.me()) : ''), raw: () => when.raw() });
const isSide = (date, name) => slots.isSide(date, name);
const when = dated({ ...app, isSide, plan0: () => V.readPlan(store.view().plan) ?? [], redrawPlan: (row) => redrawPlan(row) });
app.energy = energy(app);
const serve = app.serve = servings(app), price = costs(app), food = macros({ ...app, ready: () => macrosPart.load() }), meal = meals({ ...app, when, price, food, separate: Object.assign((date) => slots.ownDinner(date), { dates: () => slots.ownDates(), meals: (date, kind) => slots.mealsFor(date, kind), mealDates: () => slots.mealDates(), joined: (date) => slots.joinedDinner(date), sides: (date) => slots.sidesOn(date) }), ready: () => macrosPart.load() });
// The Macros page and Analytics are fetched after the first screen, or when they are opened. See later.js before adding an import
const macrosPart = part(() => Promise.all([import('./eating.js'), import('./goals.js'), import('./micros.js'), import('./fits.js')]), ({ eating }, { goals }, { recipeMicros }, { fits }) => {
  food.vitamins(recipeMicros); meal.begin(eating);
  const goal = goals({ ...app, meal, food });
  fits({ ...app, food, goal, when }); person.guard();
  return goal;
});
const analyticsPart = part(() => Promise.all([macrosPart.load().then(() => import('./analytics.js')), import('./pastlog.js'), import('./tracker.js'), import('./check.js'), import('./value.js')]), ({ analytics }, { pastlog }, { tracker }, { check }, { value }) => {
  analytics({ ...app, journal: diary, collection, past: pastlog({ ...app, price, meal }), tracker: tracker({ ...app, price, food, meal, goal: macrosPart.it }), check: check(app), value: value({ ...app, food, price }) });
  person.guard();
});
const rest = later({ ...app, parts: { meals: { title: 'Macros', part: macrosPart }, analytics: { title: 'Analytics', part: analyticsPart } }, arrived: () => { const [page, arg] = route(); $('#main').innerHTML = pages[page].html(arg); pages[page].after?.(); thumb.paint(); diary.paint(); } }); // a window that is open stays
const missed = missing({ ...app, isSide, meal, dish, ask, chosen, when, plan0, markCooked, redrawPlan: () => { if (route()[0] === 'plan' && wide.matches && plan()[sel]) openDay(sel); else refresh(); } });
const slots = mealplan({ ...app, atHand, keep, ask, when, missed, plan0, meal, redrawPlan: () => redrawPlan(), isSel: (row) => sel === row });
const idea = ideas(app), tag = tags(app), diary = journal({ ...app, pictures }), collection = collecting({ ...app, meal, ready: () => macrosPart.load() }), stats = often(app), bar = sidebar({ ...app, pages: () => tabs().map(([id, label, , icon]) => ({ href: '#/' + id, label: label || 'Add recipe', icon, on: onTab(id, route()[0]) })) }), swipes = match({ ...app, ask, draw: pictures.draw, mainOf });
const factsHtml = facts({ ...app, sides: slots.sidesOn, when, missed, price, food, meal });
const budget = budgeting({ ...app, when, missed, slots, price, meal });
const fresh = freshness({ ...app, plannedMeals });
const better = betterPrices({ ...app, price, toBuyLines: () => list.toBuy() }), list = shopping({ ...app, price, tool, plannedMeals, thumb, better });
const make = makeit({ ...app, food, list, show: shownLine, redraw: redrawCook });
cheaper({ ...app, price, tips: better, show: shownLine, size: serve.say, redraw: redrawCook });
const fromLink = importing(app), photo = photos({ ...app, pictures }), exporter = exporting({ ...app, pictures, copy: (...a) => copy(...a) });
const share = shareable(app); taking({ ...app, slim, thumb });
const removing = remove({ ...app, ask, plannedOn: (r) => plannedOn(r, [0, 1]), cooks: (name) => past.read(store.view().history).filter((x) => V.norm(x.name) === V.norm(name)).length,
  left: (name) => { dirty = false; open = open.filter((n) => V.norm(n) !== V.norm(name)); keep.set('open', open); location.replace(bookAt); } });

const redrawPlan = (row) => { // after several days changed at once. null: another week is in view
  if (row === null) { sel = null; if (route()[0] === 'plan') pages.plan.after(); return refresh(); }
  if (route()[0] !== 'plan') return refresh();
  if (wide.matches) openDay(row ?? sel ?? 0); else { sel = null; refresh(); }
};
const nearby = () => [when.at - 1, when.at + 1].flatMap((k) => plan(k).map((d) => d.name).filter(Boolean));
const edges = () => [plan(when.at - 1).at(-1)?.name, plan(when.at + 1)[0]?.name]; // the dinners right before and after the week in view
const sorter = reorder({ ...app, sides: slots.alongPlan, meal, redrawPlan: () => redrawPlan() });
suggest({ ...app, redrawPlan, nearby, edges, missed, joined: slots.joined, food, price, budget, picture, left: (date) => macrosPart.it?.left(date) ?? null, gaps: () => macrosPart.it?.gaps() ?? [], sum: (parts) => macrosPart.it.sum(parts) }); { const run = acts.offer; acts.offer = (b) => (person.macros() && !macrosPart.here ? macrosPart.load().catch(() => {}).then(() => run(b)) : run(b)); } // it goes by today's targets and what one was low on
 const { copy } = week({ ...app, ask, redrawPlan, when, plan0, listText: () => list.text(), slots }); switcher({ ...app, ideas: idea.all, opened: () => open }); have({ ...app, tool, fresh });
roulette({ ...app, food, redrawPlan, nearby, picture, card: peek({ ...app, mainOf, picture, loaded: pictures.has, cost: price.short, macros: (r) => (person.macros() ? food.brief(r) : '') }) });
setupCook({ esc, steps: stepsHtml, size: serve.say, keep, toast, recipe, closed: refresh, clock: diary.clock, ingredients: ingredientsHtml, finish: (r) => (diary.clock.finish(r.name), person.guest() || diary.done(r.name)) });
const joining = join({ $, acts, forms, ask: (body) => post(store.s.url, body), enter, blocked: () => blocked(''), back: () => door() });
person.guard();

setTheme();
start();
pull();
offline(app);
