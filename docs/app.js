import * as V from './vault.js';
import { Store, post, recipeDoc } from './store.js';
import { lib, filters, cooked, history as past } from './vault-scripts.js'; // the vault's own, so scaling, times and shopping amounts match the notebook
import { DRIVE_URL } from './config.js';
import { offline } from './offline.js';
import { sidebar, groupOf, isFavourite } from './sidebar.js';
import { tags } from './tags.js';
import { ideas } from './ideas.js';
import { suggest } from './suggest.js';
import { roulette } from './roulette.js';
import { fits } from './fits.js';
import { value } from './value.js';
import { peek } from './peek.js';
import { check } from './check.js';
import { switcher } from './switcher.js';
import { week, sendWord } from './week.js';
import { have, mainOf, sharing } from './have.js';
import { match } from './match.js';
import { GUEST, profile } from './profile.js';
import { OWNER, readPeople } from './people.js';
import { photoStore } from './pictures.js';
import { TEST, testPost, hasTest, fillTest, clearTest, editAsObsidian } from './testdb.js';
import { setupCook, openCook, begun } from './cook.js';
import { importing } from './import.js';
import { photos } from './photo.js';
import { analytics } from './analytics.js';
import { costs } from './costs.js';
import { macros } from './macros.js';
import { journal } from './journal.js';
import { meals } from './meals.js';
import { energy } from './energy.js';
import { goals } from './goals.js';
import { tracker } from './tracker.js';
import { pastlog } from './pastlog.js';
import { byAisle, listText } from './aisles.js';
import { shop, shopItems, moreButton } from './shop.js';
import { svg, toolButton, filtersButton, offChip } from './lean.js';
import { reorder } from './reorder.js';
import { facts } from './facts.js';
import { missed as missing, isDish, NOT_COOKED } from './missed.js';
import { BACK, dated, isDate, iso, gone, shortDay, spoken } from './dates.js';


const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const changes = (n) => (n === 1 ? '1 change' : n + ' changes');
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const wide = matchMedia('(min-width: 861px)');
const keep = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem('site:' + k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem('site:' + k, JSON.stringify(v)); } catch { /* private window */ } },
};

const send = (url, body) => (url === TEST ? testPost(body) : post(url, body));
const store = new Store({ storage: localStorage, post: send, notice: (t) => toast(t, null, 9000), changed: () => queueMicrotask(refresh) });
// Moving between the test data and Drive starts clean, so test changes never end up in the vault
const connect = (url) => store.connect(url, TEST);
if (DRIVE_URL) connect(DRIVE_URL);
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
  const all = [...from.values()].map(({ name, text }) => {
    let r = parsed.get(text);
    if (!r || r.name !== name) { r = V.readRecipe(name, text); r.minutes = filters.minutes(r.time); r.madeAt = cooked.parse(r.made); parsed.set(text, r); }
    if (store.own) { r.made = last.get(V.norm(name)) ?? ''; r.madeAt = cooked.parse(r.made); r.scale = store.portions(name); }
    r.liked = me === OWNER ? r.tags.some((t) => V.norm(t) === V.FAVOURITE) : likes.has(V.norm(name));
    return r;
  });
  if (parsed.size > 600) parsed.clear();
  all.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  listed = { from, all, by: new Map(all.map((r) => [V.norm(r.name), r])) };
  return all;
}
const recipe = (name) => { recipes(); return listed.by.get(V.norm(name)); };
const dish = (name) => recipe(name) ?? (isDish(name) ? { name, bare: true, made: '', madeAt: null } : null); // a dinner without a recipe can be cooked too
const plan0 = () => V.readPlan(store.view().plan) ?? []; // the Dinner Plan note
// The days of the week in view: the plan page can show any week, shopping this one or a later one, and the rest is about this one
const plan = (k = { plan: when.at, meals: when.at, shopping: Math.max(0, when.at) }[route()[0]] ?? 0) => when.days(k);
// The dot of a recipe: its type's colour, or two halves for a recipe tagged with two
const paint = (r) => { const [a, b] = r?.types ?? []; return a ? ` style="--c:${b ? `linear-gradient(90deg, var(--${a}) 50%, var(--${b}) 50%)` : `var(--${a})`}"` : ''; };
const node = (r, cls = '') => `<span class="node ${cls}"${paint(r)}></span>`;
const time = (r) => r.time.replace(/ plus .*/, ''), extraTime = (r) => r.time.match(/ (plus .*)/)?.[1] ?? '';
const typeNames = (r) => r.types.map(cap).join(', ');
const made = (r) => (r.madeAt ? 'Made ' + cooked.ago(r.madeAt) : 'Not made yet');
const DAYS = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };
const fullDay = (d) => (isDate(d) ? spoken(d) : DAYS[V.norm(d)] ?? d);
const link = (name) => '#/recipe/' + encodeURIComponent(name);

// ---------- changes ----------

function planDay(row, to, isRecipe = true, d = plan()[row]) { // an Undo passes the day it is about, as another week may be in view by then
  const from = d && (isDate(d.day) ? when.weeks().days.get(d.day)?.name ?? '' : plan0()[row]?.name);
  if (d && from !== to) store.add({ doc: 'plan', do: 'plan', row, day: d.day, from, to, link: isRecipe });
  return d;
}
const setScale = (r, n) => store.add({ doc: recipeDoc(r.name), do: 'prop', key: 'scale', value: n === 1 ? null : n });

function markCooked(r, row, day = row === undefined ? null : plan()[row], also) { // `also`: what its Undo takes back as well
  const late = day && gone(day), doc = recipeDoc(r.name), old = r.made, date = late ? new Date(day.date + 'T18:00') : new Date(), at = cooked.stamp(date); // a day that is over was cooked on that day
  const logged = { doc: 'history', do: 'cook', on: true, name: r.name, at, was: old, ...(r.bare ? { link: r.name } : {}) }; // first the history, then the date in the recipe
  const prop = (value) => (r.bare || late && r.madeAt > date ? [] : [{ doc, do: 'prop', key: 'last made', value }]);
  const dated = late && isDate(day.day), kept = dated ? when.weeks().days.get(day.day) : null, note = kept && V.norm(kept.name) === V.norm(r.name) ? kept : null; // a past week keeps its dinner, as cooked
  const planned = (on) => { const step = (from, to) => ({ doc: 'plan', do: 'plan', row, day: day.day, from, to, link: !r.bare }); return !day || (dated && !note) ? [] : note ? [{ doc: 'weeks', do: 'plan', day: day.day, to: note.name, link: !r.bare, said: on ? 'yes' : note.said }] : [on ? step(day.name, '') : step('', day.name)]; };
  const { day: madeOn, time } = past.split(at), scored = diary.before(r.name), panel = () => day && row === sel && wide.matches && route()[0] === 'plan';
  const along = r.bare && day?.date ? meal.follow({ date: day.date, name: r.name }, { date: past.split(at).day }) : []; // cooked on another day than planned: its details go along
  store.add(logged, ...prop(at), ...planned(true), ...along);
  if (panel()) openDay(row); else if (day && !wide.matches) sel = null;
  scored(madeOn + ' ' + time, () => { // asks how it was, and offers this undo
    store.add({ ...logged, on: false }, ...prop(old), ...planned(false), ...along); also?.();
    if (panel()) openDay(row);
  });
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

const dinners = (where) => !find[where].type && (where === 'plan' || (!find[where].group && !find[where].all)); // desserts, sides, spices and drinks only when asked

function search(where) {
  const f = find[where], words = V.norm(f.q).split(/\s+/).filter(Boolean);
  const out = (groupOf(recipes(), f.group)?.list ?? recipes()).filter((r) => {
    const text = V.norm([r.name, r.cuisine, r.tags.join(' '), r.ingredients].join(' '));
    if (words.length) return words.every((w) => text.includes(w)); // a search looks through everything
    if (f.fav && !isFavourite(r)) return false;
    if (f.season && !r.season.includes(f.season)) return false;
    if (f.type ? !r.types.includes(f.type) : dinners(where) && r.types.some((t) => PARTS.includes(t))) return false;
    return !f.time || (r.minutes !== null && r.minutes <= Number(f.time));
  });
  if (words.length) { const q = V.norm(f.q); return out.sort((a, b) => V.norm(b.name).includes(q) - V.norm(a.name).includes(q)); }
  if (f.sort === 'shared') { const n = new Map(out.map((r) => [r, shares()(r).length])); return out.sort((a, b) => n.get(b) - n.get(a)); }
  if (food.sorts[f.sort]) return out.sort(food.sorts[f.sort]);
  return f.sort === 'oldest' ? out.sort((a, b) => (a.madeAt ?? 0) - (b.madeAt ?? 0)) : out;
}

function filterBar(where) {
  const f = find[where], on = (k, v) => `data-act="filter" data-where="${where}" data-k="${k}" data-v="${v}" aria-pressed="${f[k] === v}"`;
  const pick = (k, label, list) => `<select class="field" data-filter="${where}" data-k="${k}" aria-label="${label}">${list.map(([v, t]) => `<option value="${v}"${f[k] === v ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
  const used = V.TYPES.filter((t) => recipes().some((r) => r.types.includes(t)));
  return `<div class="line"><div class="seg" role="group" aria-label="Season">${[['', 'All'], ['summer', 'Summer'], ['winter', 'Winter']].map(([v, t]) => `<button type="button" ${on('season', v)}>${t}</button>`).join('')}</div>
    ${pick('time', 'Total time', [['', 'Any time'], ['30', '30 min or less'], ['60', '1 hour or less']])}
    ${pick('sort', 'Order', [['oldest', 'Not had lately'], ...(where === 'plan' ? [['shared', 'Shares items']] : []), ['protein', 'Most protein'], ['light', 'Fewest kcal'], ['name', 'A to Z']])}</div>
    <div class="line scroll">${where === 'book' && !f.group ? `<button type="button" class="chip" data-act="filter" data-where="book" data-k="all" data-v="yes" aria-pressed="${dinners(where)}">Dinners only</button>` : ''}${f.group === 'favourites' ? '' : `<button type="button" class="chip" ${on('fav', 'yes')}>Favourites</button>`}${used.map((t) => `<button type="button" class="chip" ${on('type', t)}><span class="node" style="--c:var(--${t})"></span>${cap(t)}</button>`).join('')}</div>`;
}

// A list of recipes shows only its search. The filters, and beside the plan the dinners without a recipe, open from a button
const tool = { plan: '', book: '', shop: '', fridge: '' }; // 'filters', 'none' or ''
const BOWL = '<path d="M5 11.500h14a7 7 0 0 1-14 0zM8 20h8M9 8c0-1.500 1.500-1.500 1.500-3M13.500 8c0-1.500 1.500-1.500 1.500-3"/>';
const toolsHtml = (where) => filtersButton(where, tool[where] === 'filters', active(where).length) + (where === 'plan' ? toolButton(where, 'none', 'No recipe', BOWL, tool.plan === 'none') : '');
const SORTS = { oldest: 'Not had lately', shared: 'Shares items', protein: 'Most protein', light: 'Fewest kcal', name: 'A to Z' }, PLAIN = { plan: 'oldest', book: 'name' };
function active(where) { // the filters that are on: [key, the value that takes it off, label]
  const f = find[where];
  return [where === 'book' && dinners(where) && ['all', 'yes', 'Dinners only'], f.season && ['season', '', cap(f.season)], f.time && ['time', f.time, f.time === '30' ? '30 min or less' : '1 hour or less'], f.fav && f.group !== 'favourites' && ['fav', f.fav, 'Favourites'], f.type && ['type', f.type, cap(f.type)], f.sort !== PLAIN[where] && ['sort', PLAIN[where], SORTS[f.sort] + (f.sort === 'name' ? '' : ' first')]].filter(Boolean);
}
let other = false; // the box for the name of a dinner without a recipe
const noneHtml = () => `<div class="row" role="group" aria-label="Without a recipe">${[...new Set([...NOT_COOKED, ...idea.all().map((i) => i.name)])].map((n) => `<button type="button" class="btn" data-act="text" data-name="${esc(n)}">${esc(n)}</button>`).join('')}<button type="button" class="btn${other ? ' on' : ''}" data-act="other" aria-expanded="${other}">Other</button></div>${other ? `<form data-form="other" class="add"><input class="field" name="name" maxlength="100" aria-label="Name of the dinner" placeholder="Name of the dinner" autocomplete="off" enterkeyhint="done"><button class="btn main">${over() ? 'Save' : 'Plan it'}</button><p class="problem" role="alert"></p></form><p class="muted">Saved by name only, without a recipe. Once cooked, it counts in Analytics.</p>` : ''}`;
const barHtml = (where) => (tool[where] === 'filters' ? filterBar(where) : tool[where] ? noneHtml() : '');
const finder = (where) => `<div class="filters lean"><div class="find"><input type="search" data-search="${where}" value="${esc(find[where].q)}" placeholder="Search recipes or ingredients" aria-label="Search recipes or ingredients" autocomplete="off" enterkeyhint="search"><div class="row" data-part="tools">${toolsHtml(where)}</div></div><div class="drawer" data-bar="${where}">${barHtml(where)}</div></div>`;
function tallyHtml(where, text) { // how many there are, and the filters that are on
  const chips = find[where].q || tool[where] === 'filters' ? '' : active(where).map(([k, v, label]) => offChip(esc(label), `data-act="filter" data-where="${where}" data-k="${k}" data-v="${v}"`)).join(''); // the search looks through everything, and the open filters show themselves
  return `<div class="tally"><p class="count">${text}</p>${chips}</div>`;
}

// ---------- dinner plan ----------

let sel = null; // the row being planned

// The cost: of a recipe while it is still to come, and of a dinner without one also afterwards
const detail = (d, name, r, end) => (r ? !end && price.short(r) : name && meal.short(d.date, name));

function weekHtml() {
  const today = iso(new Date());
  return plan().map((d, i) => {
    const end = missed.of(d), name = end?.name || d.name, r = name && recipe(name);  // what became of a day that is over
    const said = !dish(name) ? '' : end?.is === 'cooked' ? (end.on ? 'Cooked ' + shortDay({ day: end.on }) : 'Cooked') : end?.is === 'skipped' ? 'Skipped' : '';
    const act = when.at < -BACK ? `data-act="went" data-name="${esc(r ? r.name : '')}"${r ? '' : ' disabled'}` : `data-act="day" data-row="${i}" aria-pressed="${sel === i}"`;
    return `<li class="day${d.date === today ? ' today' : end ? ' over' : ''}"><button ${act}${d.date === today ? ' aria-current="date"' : ''}>${node(r, name ? '' : 'empty')}<span class="when">${esc(shortDay(d))}</span><span class="what ${name ? '' : 'empty'}">${esc(name || (end ? (when.at < -BACK ? 'Nothing recorded' : person.guest() ? 'Nothing planned' : 'Add a dinner') : person.guest() ? 'Nothing planned' : 'Choose a dinner'))}${r && !end && extraTime(r) ? `<small>${esc(extraTime(r))}</small>` : ''}</span><span class="info">${esc(end ? said : [r && r.scale !== 1 ? r.scale + 'x' : '', r ? time(r) : ''].filter(Boolean).join(', '))}${detail(d, name, r, end) ? `<small>${detail(d, name, r, end)}</small>` : ''}</span></button>${missed.mark(d, end)}</li>`;
  }).join('');
}

const COPY = svg(sendWord === 'Copy' ? '<rect x="8.500" y="8.500" width="12" height="12" rx="2.500"/><path d="M15.500 8.500V6A2.500 2.500 0 0 0 13 3.500H6A2.500 2.500 0 0 0 3.500 6v7A2.500 2.500 0 0 0 6 15.500h2.500"/>' : '<path d="M12 14.500V3.500M7.500 7.500L12 3l4.500 4.500M6.500 11H5v9.500h14V11h-1.500"/>');
const CARDS = svg('<rect x="3" y="5.500" width="10.500" height="14" rx="2" transform="rotate(-10 8 12.500)"/><path d="M12.800 4.300l5.700 1a2 2 0 0 1 1.600 2.300l-1.900 10.300a2 2 0 0 1-2.300 1.600l-1.600-.3"/><path d="M8.300 15.200l-2.100-1.700a1.350 1.350 0 0 1 1.800-2 1.350 1.350 0 0 1 2.200 1.400z"/>');
const WHEEL = svg('<circle cx="12" cy="13" r="8.500"/><circle cx="12" cy="13" r="1.500"/><path d="M12 11.500v-7M13.300 13.800l6 3.400M10.700 13.800l-6 3.400M10 1.500h4l-2 3z"/>');

const STARS = svg('<path d="M10 4.500l1.700 4.800 4.800 1.700-4.800 1.700L10 17.500l-1.700-4.800L3.500 11l4.800-1.700z"/><path d="M18 14.500l.8 2.200 2.200.8-2.200.8-.8 2.200-.8-2.200-2.200-.8 2.200-.8zM18 3.500v3M16.500 5h3"/>');

// Three ways to choose dinners, above the week. Whatever cannot be used in the week in view is greyed and not taken away, so that nothing moves
const off = (no) => (no ? ' disabled' : '');
const funHtml = () => `<button type="button" class="fun auto-fill" data-act="offer"${off(when.at < 0 || !plan().some((d) => !d.name && !gone(d)))}>${STARS}<b>Auto suggest</b></button><a class="fun match" href="#/match">${CARDS}<b>Swipe to match</b></a><button type="button" class="fun spin" data-act="roulette"${off(when.at < 0)}>${WHEEL}<b>Dinner roulette</b></button>`;
const SORT = svg('<path d="M7.500 4v16M7.500 20l-3.500-3.500M7.500 20l3.500-3.500M16.500 20V4M16.500 4L13 7.500M16.500 4L20 7.500"/>');
const copyHtml = () => `<button type="button" class="icon" data-act="reorder" title="Reorder dinners" aria-label="Reorder dinners"${off(when.at < 0 || !sorter.can())}>${SORT}</button><button type="button" class="icon" data-act="send-plan" title="${sendWord} plan" aria-label="${sendWord} plan"${off(!plan().some((d) => d.name))}>${COPY}</button>`;
const clearHtml = () => `<button class="btn danger" data-act="clear-plan"${off(when.at < 0 || !plan().some((d) => d.name))}>Clear all dinners</button>`;

const scaleSeg = (r) => `<div class="seg" role="group" aria-label="Portions">${[...new Set([1, 2, 3, 4, r.scale])].sort((a, b) => a - b).map((n) => `<button type="button" data-act="scale" data-name="${esc(r.name)}" data-n="${n}" aria-pressed="${r.scale === n}">${n}x</button>`).join('')}</div>`;

// The chosen day has a card of its own, as tall when it is empty as when it is full, so the list of recipes under it never moves
const chosen = ({ name, r, meta, side = '', buttons }) => `<div class="now"><div class="name">${node(r)}<b title="${esc(name)}">${esc(name)}</b></div><p class="muted" title="${esc(meta)}">${esc(meta)}</p>${side}<div class="row">${buttons}</div></div>`;
function nowHtml() {
  const d = plan()[sel], full = d && (over() ? missed.past(d) : d.name && planned(d));
  return full || `<div class="now blank"><p><b>Nothing ${over() ? 'recorded' : 'planned'}</b></p><p class="muted">${person.guest() ? '' : over() ? 'Choose what you had from the recipes below.' : 'Choose a dinner from the recipes below.'}</p></div>`;
}
function planned(d) {
  const r = recipe(d.name), scaled = r?.servings && lib.scaleServings(/^\d+$/.test(r.servings) ? Number(r.servings) : r.servings, r.scale);
  return chosen({ name: d.name, r, meta: r ? cap([typeNames(r), r.time, scaled, made(r).toLowerCase()].filter(Boolean).join(', '))  : meal.about(meal.entry(d.date, d.name)) || 'No recipe, so nothing from it is on the shopping list.', side: r ? scaleSeg(r) : '',
    buttons: `${r ? `<a class="btn" href="${link(r.name)}">Open recipe</a>` : ''}${dish(d.name) ? `<button class="btn" data-act="cooked" data-name="${esc(d.name)}" data-row="${sel}">Mark as cooked</button>` : ''}${r ? '' : meal.button(d.date, d.name)}<button class="btn" data-act="move" data-row="${sel}">Move</button><button class="btn" data-act="clear">Clear day</button>` });
}

function choicesHtml() {
  const list = search('plan'), f = find.plan, days = plan(), name = V.cleanName(f.q);
  const when = (r) => days.filter((d) => V.norm(d.name) === V.norm(r.name)).map(shortDay).join(', ');
  const same = (r) => { const s = f.sort === 'shared' && !f.q ? shares()(r) : []; return s.length ? 'shares ' + s.join(', ') : ''; };
  const rows = list.map((r) => `<li><button class="pick" data-act="choose" data-name="${esc(r.name)}" data-peek="${esc(r.name)}">${node(r)}<b>${esc(r.name)}</b><span class="sub">${esc(cap([r.time, when(r) ? 'planned for ' + when(r) : made(r).toLowerCase(), same(r), ['protein', 'light'].includes(f.sort) ? food.brief(r) : ''].filter(Boolean).join(', ')))}</span></button></li>`).join('');
  const own = name && !recipe(name) ? `<div class="row" style="margin-top:14px"><button class="btn" data-act="text" data-name="${esc(name)}">Plan “${esc(name)}” without a recipe</button><a class="btn" href="#/new/${encodeURIComponent(name)}">Write this recipe</a></div>` : '';
  return `${tallyHtml('plan', list.length ? `${list.length} ${list.length === 1 ? 'recipe' : 'recipes'}${f.q ? ' match your search' : ''}` : f.q ? 'No recipe matches your search.' : 'No recipe matches. Take a filter off.')}<ul class="list">${rows}</ul>${own}`;
}

const over = () => { const d = plan()[sel]; return d && gone(d) ? { d, end: missed.of(d) } : null; }; // the chosen day, if it has passed
const dayTitle = () => esc(fullDay(over() ? over().d.date : plan()[sel]?.day ?? ''));
const swapTitle = () => (person.guest() ? 'Recipes' : over() ? (over().end.name ? 'Had something else?' : 'What did you have?') : plan()[sel]?.name ? 'Swap it for' : 'Choose a dinner');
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
  if (!wide.matches) { $('#sheet').close(); toast(`${name} planned for ${fullDay(d.day)}.`, ...(isRecipe || !d.date ? [] : [['Add details', () => meal.open({ date: d.date, meal: 'dinner', name })], 8000])); return; }
  const next = before ? -1 : plan().findIndex((x, i) => i > row && !x.name);
  openDay(next >= 0 ? next : row);
}


const pages = {};
pages.plan = {
  title: 'Dinner plan',
  html: () => (plan().length
    ? `<div class="plan"><section class="week"><div class="top"><h1>Dinner plan</h1><div class="tools" data-part="copy">${copyHtml()}</div></div><div class="games" data-part="games">${funHtml()}</div><div class="weeks" data-part="weeks">${when.nav()}</div><ol data-part="week">${weekHtml()}</ol><section class="facts" data-part="facts">${factsHtml()}</section><div data-part="today">${shared.today()}</div><div class="clear" data-part="clear">${clearHtml()}</div></section><section class="panel" aria-label="Choose a dinner"><div class="inner"></div></section></div>`
    : `<div class="pad"><h1>Dinner plan</h1><p class="muted" style="margin-top:10px">The plan table was not found in the Dinner Plan note. It needs a column called Dinner.</p></div>`),
  after() {
    if (!wide.matches || when.at < -BACK) { sel = null; if (wide.matches) drawPanel(); return; }
    if (sel === null || !plan()[sel]) sel = Math.max(0, plan().findIndex((d) => !d.name && (when.at < 0 || !gone(d))));
    drawPanel(); refresh();
  },
  parts: { copy: copyHtml, games: funHtml, clear: clearHtml, weeks: () => when.nav(), title: dayTitle, swap: swapTitle, week: weekHtml, facts: () => factsHtml(), now: nowHtml, tools: () => toolsHtml('plan'), choices: choicesHtml },
};

// ---------- recipes ----------

const bookHtml = () => {
  const list = search('book'), group = groupOf(recipes(), find.book.group);
  if (find.book.group && !group) return '<p class="muted">Nothing is in this group any more. <a href="#/recipes">Show all recipes</a></p>';
  if (group && !group.list.length) return '<p class="muted">No favourites yet. Star a recipe in the list or on its page. <a href="#/recipes">Show all recipes</a></p>';
  const about = (r) => cap([typeNames(r).toLowerCase(), r.time, r.servings && (/^\d+$/.test(r.servings) ? 'serves ' + r.servings : r.servings), made(r).toLowerCase(), ['protein', 'light'].includes(find.book.sort) ? food.brief(r) : ''].filter(Boolean).join(', '));
  return `${tallyHtml('book', !list.length ? (find.book.q ? 'No recipe matches your search.' : 'No recipe matches. Take a filter off.') : list.length === recipes().length ? list.length + ' recipes' : list.length + ' of ' + recipes().length + ' recipes')}
  <ul class="book">${list.map((r) => `<li><a class="pick" href="${link(r.name)}">${node(r)}<b>${esc(r.name)}</b><span class="sub">${esc(about(r))}</span></a>${tag.star(r)}</li>`).join('')}</ul>`;
};
pages.recipes = {
  title: 'Recipes',
  html: (group = '') => (find.book.group = group, `<div class="pad"><div class="top"><h1>${esc(groupOf(recipes(), group)?.label ?? 'Recipes')}</h1><div class="row">${group ? '<a class="btn" href="#/recipes">Show all recipes</a>' : '<a class="btn" href="#/analytics/check">Check recipes</a>'}<a class="btn main" href="#/new">Add recipe</a></div></div>${finder('book')}<div data-part="book">${bookHtml()}</div></div>`),
  parts: { tools: () => toolsHtml('book'), book: bookHtml },
};

// ---------- one recipe ----------

function inline(s) { // the Markdown that turns up inside a line
  return esc(s)
    .replace(/!\[\[[^\]]*\]\]/g, '')
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, to, label) => { const el = document.createElement('i'); el.innerHTML = to; const r = recipe(el.textContent.split('#')[0].split('/').pop()); return r ? `<a href="${esc(link(r.name))}">${label ?? to}</a>` : label ?? to; })
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '$1');
}
const stepHtml = (l) => inline(l.includes('://') ? l : l.replace(/(\d)-(?=\d)/g, '$1-\u2060')); // keeps "25-35" on one line
const paras = (t) => t.split('\n').filter((l) => l.trim()).map((l) => `<p>${inline(l)}</p>`).join('');

function ingredientsHtml(r) {
  let out = '', open = false;
  for (const l of r.ingredients.split('\n').filter((x) => x.trim())) {
    if (/^#/.test(l)) { out += (open ? '</ul>' : '') + `<h3>${inline(l.replace(/^#+\s*/, ''))}</h3>`; open = false; continue; }
    if (!open) { out += '<ul class="list">'; open = true; }
    out += `<li>${inline(lib.scaleLine(l, r.scale))}</li>`;
  }
  return (out + (open ? '</ul>' : '')) || '<p class="muted">No ingredients yet.</p>';
}

const obsidian = (r) => 'obsidian://open?vault=' + encodeURIComponent('Obsidian Vault') + '&file=' + encodeURIComponent('Personal/Food/Recipes/' + r.name);

function recipeHtml(name) {
  const r = recipe(name);
  if (!r) return `<h1>${esc(name)}</h1><p class="muted" style="margin:10px 0 18px">There is no recipe with this name. It may have been renamed or removed in Obsidian.</p><a class="btn" href="#/recipes">All recipes</a>`;
  let host = ''; try { host = new URL(r.source).hostname.replace(/^www\./, ''); } catch { /* not a link */ }
  const planned = plan().filter((d) => V.norm(d.name) === V.norm(r.name)).map(shortDay).join(', ');
  const props = [
    ['Type', r.types.length ? `<span class="row" style="gap:4px 14px">${r.types.map((t) => `<span class="row"><span class="node" style="--c:var(--${t})"></span>${cap(t)}</span>`).join('')}</span>` : ''],
    ['Season', r.season.map(cap).join(', ')], ['Time', esc(r.time)],
    ['Servings', esc(r.scale === 1 ? r.servings : r.servings && `${r.servings}, shown at ${r.scale}x`)],
    ['Cost', price.line(r)], ['Macros', food.line(r)], ['Cuisine', esc(r.cuisine)], ['Last made', r.madeAt ? cap(cooked.ago(r.madeAt)) : ''], ['Cooked', stats.line(r)], ...diary.props(r), ['Planned', esc(planned)],
    ['Source', host ? `<a href="${esc(r.source)}" target="_blank" rel="noopener">${esc(host)}</a>` : inline(r.source)],
    ['Tags', person.guest() ? esc(V.ownTags(r.tags).join(', ')) : tag.line(r)], ['Obsidian', `<a href="${esc(obsidian(r))}">Open note</a>`],
  ].filter(([, v]) => v);
  const steps = r.directions.split('\n').filter((l) => l.trim());
  return `<div class="lead">${r.image ? `<div class="photo"><img data-image="${esc(r.image)}" alt="" hidden></div>` : ''}<div class="about"><div class="titled"><h1>${esc(r.name)}</h1>${tag.star(r)}</div>
    <dl class="props">${props.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    <div class="row do">${steps.length ? `<button class="btn main" data-act="cook" data-name="${esc(r.name)}">${begun(r.name) ? 'Carry on cooking' : 'Start cooking'}</button>` : ''}<button class="btn${steps.length ? '' : ' main'}" data-act="planit" data-name="${esc(r.name)}">Plan this</button><button class="btn" data-act="cooked" data-name="${esc(r.name)}">Mark as cooked</button>${photo.button(r)}<a class="btn" href="#/edit/${encodeURIComponent(r.name)}">Edit</a></div></div></div>
    ${r.notes ? `<div class="callout"><h2>Notes</h2>${paras(r.notes)}</div>` : ''}${diary.notes(r)}
    <div class="cook"><section><div class="head"><h2>Ingredients</h2>${scaleSeg(r)}</div>${ingredientsHtml(r)}</section>
    <section><div class="head"><h2>Directions</h2></div>${steps.length ? `<ol class="steps">${steps.map((l) => `<li>${stepHtml(l)}</li>`).join('')}</ol>` : '<p class="muted">No directions yet.</p>'}
    ${r.extra.map((x) => `<div class="callout"><h2>${x.title}</h2>${paras(x.text)}</div>`).join('')}</section></div>`;
}

const pictures = photoStore({ store }), picture = pictures.card; // a promise of the address of a photo for a card
async function showImages() {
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
    <div class="three">${text('time', 'Total time', '', 'placeholder="1 h 30 min"')}${text('servings', 'Servings', '', 'placeholder="4"')}${text('cuisine', 'Cuisine')}</div>
    ${text('source', 'Source', '', 'inputmode="url" placeholder="https://"')}
    ${area('ingredients', 'Ingredients', 'One per line, amount first, such as “500 g beef mince”. Start a line with # to name a group, such as “# Sauce”.')}
    ${area('directions', 'Directions', 'One step per line. The numbers are added for you.')}
    ${area('notes', 'Notes', 'Anything worth remembering next time.')}
    <div class="save">${isNew ? '' : problem}<div class="row"><button class="btn main">${isNew ? 'Add recipe' : 'Save changes'}</button><a class="btn" href="${isNew ? '#/recipes' : link(r.name)}">Cancel</a></div></div></form></div>`;
}
const BLANK = { name: '', season: [], types: [], time: '', servings: '', cuisine: '', source: '', ingredients: '', directions: '', notes: '' };
pages.new = { title: 'Add recipe', html: (name) => formHtml({ ...BLANK, ...idea.fill(name), name: name ?? '', season: [DEFAULTS.season] }, true), after: () => $('[name=name]').focus() };
pages.edit = { title: (name) => 'Edit ' + name, html: (name) => (recipe(name) ? formHtml(recipe(name)) : pages.recipe.html(name)) };

let dirty = false;
function saveRecipe(form) {
  const d = new FormData(form), fields = Object.fromEntries(['time', 'servings', 'cuisine', 'source', 'ingredients', 'directions', 'notes'].map((k) => [k, String(d.get(k)).replace(/\r\n/g, '\n')]));
  fields.season = d.getAll('season'); fields.types = d.getAll('types');
  let name = form.dataset.name;
  if (name) { // only what changed goes along, so an edit made in Obsidian to another part is kept
    const now = recipe(name);
    for (const k in fields) if (String(fields[k]).trim() === String(form.was[k]).trim()) delete fields[k];
    if (!now) { $('.problem', form).textContent = 'This recipe was removed in Obsidian. Copy what you need and add it as a new recipe.'; return; }
    if (Object.keys(fields).length) store.add({ doc: recipeDoc(name), do: 'edit', fields });
    toast('Changes saved.');
  } else {
    name = V.cleanName(d.get('name'));
    const bad = !name ? 'Give the recipe a name.' : recipe(name) ? `There is already a recipe called ${recipe(name).name}. Use another name, or edit that one.` : '';
    if (bad) { $('.problem', form).textContent = bad; const el = $('[name=name]', form); el.setAttribute('aria-invalid', 'true'); el.focus(); return; }
    store.add({ doc: recipeDoc(name), do: 'new', name, text: V.newRecipe(name, fields) });
    idea.used(route()[1]);
    toast(name + ' added.', sel !== null && plan()[sel] && !plan()[sel].name ? ['Plan it for ' + fullDay(plan()[sel].day), ((row, d) => () => planDay(row, name, true, d))(sel, plan()[sel])] : null, 8000);
  }
  price.keepNote(name); food.keepNote(name);
  dirty = false;
  location.replace(link(name));
}

// ---------- shopping ----------

function shopping() { // the same steps as Dev/Scripts/shopping-planner
  const entries = [], missing = [], bare = [];
  for (const d of plan()) {
    if (!d.name) continue;
    const r = recipe(d.name);
    if (!r) { missing.push(`${d.name} (${shortDay(d)})`); continue; }
    const lines = r.ingredients.split('\n').filter((l) => l.trim() && !/^#/.test(l));
    if (!lines.length) { bare.push(`${r.name} (${shortDay(d)})`); continue; }
    for (const l of lines) for (const it of lib.parseItems(l, {})) entries.push({ ...it, qty: it.qty === null ? null : it.qty * r.scale, recipe: r.name, day: shortDay(d) });
  }
  return { items: lib.aggregate(entries), missing, bare };
}
const shopAll = () => { const s = shopping(), v = store.view(); return { ...s, items: shopItems(s.items, v.shop, v.kitchen) }; }; // with what was added by hand, moved or is at home
let sureReset = false;
const fresh = new Set(); // ticked on this visit: these stay in place, crossed out, so the list does not jump under a finger
const shopOrder = () => keep.get('shop order', 'aisle'), showTicked = () => keep.get('ticked', false);
const shopFilters = () => [shopOrder() === 'name' && ['A to Z', 'data-act="shop-order" data-v="aisle"'], showTicked() && ['Ticked items too', 'data-act="ticked"']].filter(Boolean); // those that are on, and what takes them off
const shopTools = () => filtersButton('shop', tool.shop === 'filters', shopFilters().length);
const shopBar = () => (tool.shop ? `<div class="line"><div class="seg" role="group" aria-label="Order">${[['aisle', 'By section'], ['name', 'A to Z']].map(([v, t]) => `<button type="button" data-act="shop-order" data-v="${v}" aria-pressed="${shopOrder() === v}">${t}</button>`).join('')}</div><button type="button" class="chip" data-act="ticked" aria-pressed="${showTicked()}">Ticked items too</button></div>` : '');
const sendHtml = () => `<button type="button" class="icon" data-act="send-list" title="${sendWord} list" aria-label="${sendWord} list"${off(!shopAll().items.some((i) => !i.have))}>${COPY}</button>`;
function shopHtml() {
  const { items, missing, bare } = shopAll(), ticks = V.readTicks(store.view().shop), home = items.filter((i) => i.kitchen).length;
  const left = items.filter((i) => !i.have), done = items.length - left.length - home, list = showTicked() ? items : items.filter((i) => !i.have || fresh.has(i.key));
  const groups = shopOrder() === 'aisle' ? byAisle(list) : [['', list]];
  const row = (i) => `<li><label class="${i.have ? 'have' : ''}"><input type="checkbox" data-act="tick" data-item="${esc(i.key)}"${i.have ? ' checked' : ''}><b>${esc(i.name)}</b><span class="amount">${esc(i.amounts.join(' + '))}</span><span class="sub">${esc([i.kitchen && 'In the kitchen', ...i.recipes.map((r) => r.recipe + (r.days.length ? ' (' + r.days.join(', ') + ')' : '')), i.extra && 'Added by you'].filter(Boolean).join(', '))}</span></label>${moreButton(i, esc)}</li>`;
  return `<div class="tally"><p class="count" role="status">${!items.length ? 'Nothing on the list' : (left.length ? left.length + ' to buy' : 'Nothing left to buy') + (done ? ', ' + done + ' ticked' : '') + (home ? ', ' + home + ' in the kitchen' : '')}</p>${tool.shop ? '' : shopFilters().map(([label, data]) => offChip(label, data)).join('')}</div>
    ${list.length ? `<div class="buys">${groups.map(([title, all]) => `<section class="${title ? 'aisle' : ''}">${title ? `<h2>${title}</h2>` : ''}<ul class="buy">${all.map(row).join('')}</ul></section>`).join('')}</div>`
    : items.length ? '' : '<p class="muted" style="margin-bottom:16px">Plan some dinners and what they need appears here.</p><a class="btn main" href="#/plan">Plan dinners</a>'}
    ${ticks.size ? `<div class="row">${sureReset ? '<button class="btn main" data-act="reset">Clear all ticks</button><button class="btn" data-act="reset-no">Keep them</button>' : '<button class="btn" data-act="reset-ask">Reset after shopping</button>'}</div>` : ''}
    ${missing.length ? `<p class="muted" style="margin-top:18px">No recipe for: ${esc(missing.join(', '))}</p>` : ''}${bare.length ? `<p class="muted" style="margin-top:18px">No ingredients in: ${esc(bare.join(', '))}</p>` : ''}`;
}
pages.shopping = {
  title: 'Shopping',
  html: () => `<div class="pad"><div class="top"><h1>Shopping</h1><div class="tools" data-part="send">${sendHtml()}</div></div><div class="row" data-part="shop-week">${when.pick()}</div>
    <div class="filters lean"><form data-form="extra" class="find"><input type="text" class="field" name="extra" aria-label="Something else to buy" placeholder="Add milk, 2 sponges..." maxlength="300" autocomplete="off" enterkeyhint="done"><div class="row"><button class="btn">Add</button><span data-part="shop-tools">${shopTools()}</span></div></form><div class="drawer" data-part="shop-bar">${shopBar()}</div></div>
    <div data-part="shop">${shopHtml()}</div><p class="muted" style="margin-top:18px">What is <a href="#/have">in my fridge</a> is ticked for you.</p></div>`,
  after: () => { fresh.clear(); sureReset = false; refresh(); },
  parts: { shop: shopHtml, 'shop-week': () => when.pick(), 'shop-tools': shopTools, 'shop-bar': shopBar, send: sendHtml },
};

function shopText() { // what is left to buy, in the order the page has it, for a message
  const left = shopAll().items.filter((i) => !i.have);
  return listText(keep.get('shop order', 'aisle') === 'aisle' ? byAisle(left) : [['', left]]);
}

// ---------- frame: tabs, status, messages ----------

const TABS = [
  ['plan', 'Dinner plan', 'Plan', '<circle cx="6" cy="5" r="2.5"/><circle cx="6" cy="19" r="2.5"/><path d="M6 7.5v9M12 5h8M12 19h8M12 12h8"/>'],
  ['recipes', 'Recipes', 'Recipes', '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v18H6.5A1.5 1.5 0 0 1 5 19.5zM5 17.5h14M9 7.5h6"/>'],
  ['shopping', 'Shopping', 'Shopping', '<path d="M4 6l1.5 1.5L8 5M4 12.5 5.5 14 8 11.5M4 19l1.5 1.5L8 18M12 6.5h8M12 13h8M12 19.5h8"/>'],
  ['have', 'In my fridge', 'Fridge', '<path d="M6.5 3h11A1.5 1.5 0 0 1 19 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-15A1.5 1.5 0 0 1 6.5 3zM5 10h14M8.5 6v1.5M8.5 13v3"/>'],
  ['meals', 'Macros', 'Macros', '<path d="M12 3a9 9 0 1 0 9 9h-9z"/><path d="M16 3.500A8 8 0 0 1 20.500 8H16z"/>'],
  ['analytics', 'Analytics', 'Analytics', '<path d="M4 20h16M7 16v-5M12 16V5M17 16v-8"/>'],
  ['new', '', 'Add', '<path d="M12 5v14M5 12h14"/>'],
];
const tabs = () => TABS.filter(([id]) => id !== 'meals' || meal.mine()); // the macros are only for Ryan
let open = keep.get('open', []);

function status() {
  if (testing()) return ['test', 'Test data'];
  if (store.busy) return ['wait-on', store.waiting ? 'Saving' : 'Syncing'];
  if (store.error) return ['bad', store.waiting ? `Offline, ${store.waiting} waiting` : 'Offline'];
  return store.waiting ? ['wait-on', store.waiting + ' waiting'] : ['', 'Synced'];
}
const statusHtml = () => { const [c, t] = status(); return `<button class="status ${c}" data-act="settings" data-part="status" title="Sync and settings"><i></i>${t}</button>`; };


function frame(page, arg) {
  const tab = (href, label, on, close) => `<div class="tab ${close ? 'page' : ''} ${on ? 'on' : ''}"><a href="${href}"${on ? ' aria-current="page"' : ''}>${esc(label)}</a>${close ? `<button data-act="shut" data-name="${esc(close)}" aria-label="Close ${esc(close)}">×</button>` : ''}</div>`;
  const at = (n) => page === 'recipe' && V.norm(arg) === V.norm(n), title = typeof pages[page].title === 'string' ? pages[page].title : pages[page].title(arg);
  const icon = (act, label, path, cls = '') => `<button class="icon ${cls}" data-act="${act}" title="${label}" aria-label="${label}"><svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg></button>`;
  $('#tabs').innerHTML = icon('side', 'Show sidebar', '<path d="M4 5h16v14H4zM9.5 5v14"/>') + tabs().slice(0, -1).map(([id, label]) => tab('#/' + id, label, page === id)).join('') +
    `<div class="open">${open.map((n) => tab(link(n), n, at(n), n)).join('')}${['new', 'edit', 'match'].includes(page) ? tab(location.hash, title, true) : ''}</div>` +
    `<div class="crumb">${['recipe', 'edit', 'new', 'match'].includes(page) ? `<a href="${esc(page === 'match' ? '#/plan' : page === 'edit' ? link(arg) : page === 'recipe' && fromHave ? '#/have' : bookAt)}" aria-label="Back"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></a>` : ''}<span>${esc(title)}</span></div>${icon('switcher', 'Search (Ctrl+K)', '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>', 'go')}${statusHtml()}${person.button()}`;
  $('#nav').innerHTML = tabs().map(([id, , label, path]) => `<a href="#/${id}"${page === id || (id === 'plan' && page === 'match') || (id === 'recipes' && ['recipe', 'edit'].includes(page)) ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24">${path}</svg>${label}</a>`).join('');
  bar.show();
  document.title = page === 'plan' ? 'Dinners' : title + ' - Dinners';
}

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
    sheet(`<div class="in"><h2>${esc(title)}</h2><p class="muted" style="margin:6px 0 18px">${esc(text)}</p><div class="row"><button class="btn ${danger ? 'danger full' : 'main'}" data-yes>${esc(yes)}</button><button class="btn" data-act="close" autofocus>${esc(no)}</button></div></div>`, '', () => done(answer)); // Enter takes the answer that loses nothing
    $('[data-yes]', $('#sheet')).onclick = () => { answer = true; $('#sheet').close(); };
  });
}

const connectHtml = `<h3>Connect Google Drive</h3><p class="muted">Paste the web app address of the script in your Google account. It ends in /exec.</p><form data-form="connect"><input class="field" name="url" inputmode="url" placeholder="https://script.google.com/macros/s/…/exec" aria-label="Web app address" autocomplete="off"><p class="problem" role="alert"></p><div><button class="btn main">Connect</button></div></form>`;
function settings() {
  const s = store.s;
  sheet(`<div class="shut"><h2>Sync and settings</h2><button class="btn" data-act="close">Close</button></div><div class="in">
    <section>${testing() ? `<h3>Test data</h3><p class="muted">The site is using a copy of your vault from 25 December, kept in this browser. Change anything you like: nothing reaches Google Drive.</p><div class="row"><button class="btn" data-act="as-obsidian">Make a change as Obsidian</button><button class="btn" data-act="test-reset">Start over</button></div></section><section>${connectHtml}` : s.url ? `<p>${store.error ? esc(store.error) + ' ' : ''}${s.synced ? 'Last read from Google Drive ' + new Date(s.synced).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) + '.' : ''} ${store.waiting ? 'Waiting to be saved: ' + changes(store.waiting) + '.' : ''}</p><button class="btn" data-act="sync">Sync now</button>`
    : connectHtml}</section>
    ${person.guest() || store.own ? '' : when.settings()}
    <section><button class="btn" data-act="signout">Sign out of this browser</button>${store.waiting ? `<p class="muted">${changes(store.waiting)} not saved to Google Drive yet.</p>` : ''}</section></div>`);
}

// ---------- signing in ----------

function door(message = '', who = person.user()) { // on a device that is signed in and has no name yet, it asks for the name alone
  const known = signedIn() && !person.user();
  bar.close(); $('#side').hidden = true; document.body.classList.remove('docked');
  document.body.classList.add('out');
  $('#tabs').innerHTML = $('#nav').innerHTML = '';
  if ($('#sheet').open) $('#sheet').close();
  document.title = 'Dinners';
  $('#main').innerHTML = `<div class="door"><svg viewBox="0 0 340 132" aria-hidden="true"><path d="M20 92 88 40l70 50 74-62 88 58" fill="none" stroke="var(--line)" stroke-width="2.5"/><g stroke="var(--page)" stroke-width="5"><circle cx="20" cy="92" r="11" fill="var(--vegetarian)"/><circle cx="88" cy="40" r="15" fill="var(--chicken)"/><circle cx="158" cy="90" r="19" fill="var(--accent)"/><circle cx="232" cy="28" r="13" fill="var(--seafood)"/><circle cx="320" cy="86" r="11" fill="var(--beef)"/></g></svg>
    <h1>What’s for dinner?</h1>${store.s.url ? '' : `<section style="margin-top:18px">${connectHtml}</section>`}</div>`;
  if (!store.s.url) return;
  $('.door').insertAdjacentHTML('beforeend', `<p class="muted" style="margin-top:8px">${known ? 'Who is using this device?' : 'Sign in to plan the week.'}</p>
    <form data-form="login"><input type="text" name="user" value="dinners" autocomplete="username" hidden><label><span>Username</span><select class="field" name="who" required>${person.options(who)}</select></label>${known ? '' : '<label><span>Password</span><input class="field" type="password" name="password" autocomplete="current-password" required aria-describedby="problem"></label><label class="check"><input type="checkbox" data-act="peek"><span>Show password</span></label>'}<p class="problem" id="problem" role="alert">${esc(message)}</p><button class="btn main">${known ? 'Continue' : 'Sign in'}</button></form>`);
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

async function signIn({ who, password }) {
  if (password === undefined) return person.choose(who);
  const say = (t) => { const p = $('.door .problem'); if (p) p.textContent = t; }, button = $('.door .btn');
  if (who === GUEST && store.waiting) return say(`${changes(store.waiting)} made on this device ${store.waiting === 1 ? 'is' : 'are'} not saved yet, and a guest cannot save. Sign in with your own name first.`);
  button.disabled = true; button.textContent = 'Signing in'; say('');
  try {
    let r;
    if (testing()) { const copy = await readCopy(password); if (!hasTest()) fillTest(copy); r = { key: TEST }; }
    else r = await post(store.s.url, { action: 'login', password, user: who });
    if (r.error) throw new Error(WHY[r.error] ?? r.error);
    const was = person.user();
    keep.set('person', who);
    store.change((s) => { s.key = r.key; });
    if (!store.s.synced) { button.textContent = 'Reading your recipes'; await store.sync(); }
    if (was !== who) return location.reload(); // the page is set up for one person
    start(); warm();
  } catch (e) { say(e.message); button.disabled = false; button.textContent = 'Sign in'; $('.door [name=password]')?.select(); }
}

// ---------- drawing ----------

const signedIn = () => store.connected;
function route() {
  const [, page = '', arg] = location.hash.match(/^#\/(\w+)(?:\/(.*))?$/) ?? [];
  let name; try { name = arg && decodeURIComponent(arg); } catch { name = arg; }
  if (page === 'check') return ['analytics', 'check']; // its address before it moved into Analytics
  if (page === 'meals' ? !meal.mine() : page === 'match' ? !person.swipes() : person.guest() && ['new', 'edit'].includes(page)) return ['plan'];
  return pages[page] && (name || !['recipe', 'edit'].includes(page)) ? [page, name] : ['plan'];
}

let last = null, bookAt = '#/recipes', fromHave = false; // where the list of recipes was left
function start() {
  if (!signedIn() || !person.user()) return door();
  document.body.classList.remove('out');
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
  if (form?.dataset.name) form.was = recipe(form.dataset.name);
  if (last !== null && last !== location.hash) { scrollTo(0, 0); if (page !== 'new') $('#main').focus({ preventScroll: true }); }
  last = location.hash;
  pages[page].after?.();
  diary.paint();
}

// After any change: redraw the parts that show data, and leave forms and the search box alone
function refresh() {
  if (document.body.classList.contains('out')) return;
  if (!signedIn()) return door(store.s.url ? 'Sign in again to carry on. Nothing was lost.' : '');
  swipes.check();
  const [page, arg] = route();
  for (const el of document.querySelectorAll('[data-part]')) {
    const part = el.dataset.part;
    if (part === 'status') { const [c, t] = status(); if (el.textContent !== t) { el.className = 'status ' + c; el.innerHTML = '<i></i>' + t; } continue; }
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
  day: (b) => openDay(Number(b.dataset.row)),
  choose: (b) => (person.guest() ? acts.went(b) : choose(b.dataset.name, true)),
  text: (b) => choose(b.dataset.name, false),
  other: () => { other = !other; filtered('plan'); $('[data-form=other] input')?.focus(); },
  clear: () => { const row = sel, d = planDay(row, ''); if (!wide.matches) $('#sheet').close(); else openDay(row); toast(`${fullDay(d.day)} cleared.`, ['Undo', () => { planDay(row, d.name, !!recipe(d.name), d); if (wide.matches) openDay(row); }], 8000); },
  cooked: (b) => { const row = b.dataset.row; markCooked(dish(b.dataset.name), row === undefined ? undefined : Number(row)); },
  scale: (b) => setScale(recipe(b.dataset.name), Number(b.dataset.n)),
  filter: (b) => { const { where, k, v } = b.dataset, f = find[where]; f[k] = f[k] === v && k !== 'season' ? '' : v; f.q = ''; filtered(where); },
  tool: (b) => { const { where, v } = b.dataset; other = false; tool[where] = tool[where] === v ? '' : v; if (find[where]) return filtered(where); refresh(); if (where === 'fridge' && tool.fridge && $('.stock .drawer').getBoundingClientRect().top < 100) scrollTo(0, 0); },
  planit: (b) => sheet(`<div class="shut"><h2>Plan ${esc(b.dataset.name)}</h2><button class="btn" data-act="close">Close</button></div><div class="in">${[0, 1].map((k) => `${k ? '<h3 style="margin-top:18px">Next week</h3>' : ''}<ul class="list">${plan(k).map((d, i) => (gone(d) ? '' : `<li><button class="pick" data-act="planon" data-week="${k}" data-row="${i}" data-name="${esc(b.dataset.name)}">${node(recipe(d.name), d.name ? '' : 'empty')}<b>${esc(fullDay(d.day))}</b><span class="sub">${esc(d.name ? 'Replaces ' + d.name : 'Nothing planned')}</span></button></li>`)).join('')}</ul>`).slice(0, plan(1).length ? 2 : 1).join('')}</div>`),
  went: (b) => { location.hash = link(b.dataset.name); },
  planon: (b) => { const row = Number(b.dataset.row), d = planDay(row, b.dataset.name, !!recipe(b.dataset.name), plan(Number(b.dataset.week))[row]); $('#sheet').close(); toast(`${b.dataset.name} planned for ${fullDay(d.day)}.`, ['Undo', () => planDay(row, d.name, !!recipe(d.name), d)], 8000); },
  shut: (b) => { const [page, arg] = route(); open = open.filter((n) => n !== b.dataset.name); keep.set('open', open); if (page === 'recipe' && V.norm(arg) === V.norm(b.dataset.name)) location.hash = open.length ? link(open.at(-1)) : '#/recipes'; else frame(page, arg); },
  'shop-order': (b) => { keep.set('shop order', b.dataset.v); refresh(); },
  cook: (b) => openCook(recipe(b.dataset.name)),
  peek: (b) => { $('.door [name=password]').type = b.checked ? 'text' : 'password'; },
  ticked: () => { keep.set('ticked', !showTicked()); refresh(); },
  'reset-ask': () => { sureReset = true; refresh(); }, 'reset-no': () => { sureReset = false; refresh(); },
  reset: () => { sureReset = false; fresh.clear(); store.add({ doc: 'shop', do: 'untick', extras: shopAll().items.filter((i) => i.have && i.extra).map((i) => i.extra) }); },
  'as-obsidian': async () => { const d = editAsObsidian(); $('#sheet').close(); await store.sync().catch(() => {}); toast(`${d.name} was planned for ${fullDay(d.day)} in Obsidian, and the site picked it up.`, null, 7000); },
  'test-reset': async () => { if (!await ask('Start over?', 'The test data goes back to how it started.', 'Start over', 'Cancel')) return; clearTest(); pictures.clear(); store.change((s) => { Object.assign(s, { key: '', files: {}, ops: [], synced: 0 }); }); $('#sheet').close(); door('Sign in to load a fresh copy.'); },
  settings: () => settings(), close: () => $('#sheet').close(),
  theme: (b) => { keep.set('theme', b.dataset.v); setTheme(); for (const x of b.parentElement.children) x.setAttribute('aria-pressed', x === b); },
  sync: async () => { await store.sync().catch(() => {}); if ($('#sheet').open) settings(); },
  signout: async () => { if (store.waiting && !await ask('Sign out?', `${changes(store.waiting)} made here will be lost.`, 'Sign out', 'Cancel')) return; const url = store.s.url; localStorage.removeItem('recipes'); pictures.clear(); store.read(); store.change((s) => { s.url = url; }); $('#sheet').close(); open = []; keep.set('open', open); door(); },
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
  for (const m of document.querySelectorAll('meta[name=theme-color]')) m.content = (t || (m.media.includes('dark') ? 'dark' : 'light')) === 'dark' ? '#262626' : '#f4f4f6'; // the bar of the browser around the page
};

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (b && acts[b.dataset.act]) acts[b.dataset.act](b);
  else if (e.target === $('#sheet')) $('#sheet').close();
});
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset.search) { find[t.dataset.search].q = t.value; refresh(); }
  else if (t.dataset.filter) { find[t.dataset.filter][t.dataset.k] = t.value; filtered(t.dataset.filter); }
  else if (t.closest('[data-form=recipe]')) { dirty = true; if (t.ariaInvalid) { t.removeAttribute('aria-invalid'); $('#problem').textContent = ''; } }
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
addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });
addEventListener('storage', (e) => { if (e.key === 'site:person') return location.reload(); if (e.key === 'recipes' && !store.busy) { store.read(); refresh(); } });
wide.addEventListener('change', () => { if (signedIn() && route()[0] === 'plan') start(); });

// Obsidian's changes: on opening, on coming back to the page, and every half minute while it is in view
const pull = () => { if (store.connected && document.visibilityState === 'visible') store.sync().then(() => { warm(); if (!person.guest()) return when.begin(); }).catch(() => {}); };
const warm = () => pictures.warm(recipes().map((r) => r.image).filter(Boolean), swipes.soon().map((r) => r.image).filter(Boolean));
document.addEventListener('visibilitychange', pull);
addEventListener('online', pull);
setInterval(pull, 30000);

// ---------- the parts in their own files ----------

const forms = {
  other: (f, d, say) => { const name = V.cleanName(d.get('name')); if (!name) return say('Give the dinner a name.'); choose(recipe(name)?.name ?? name, !!recipe(name)); }, // a name that has a recipe plans that recipe
}, shared = {}; // what they add: forms by name, and pieces of the frame that refresh() keeps current
const person = profile({ $, esc, keep, store, acts, forms, sheet, toast, ask, door, testing });
const app = { $, esc, cap, keep, store, person, wide, recipes, recipe, recipeDoc, plan, planDay, node, time, made, link, find, pages, acts, forms, shared, sheet, toast, refresh, route, fullDay, PARTS, DEFAULTS, openDay };
const when = dated({ ...app, plan0, redrawPlan: (row) => redrawPlan(row) });
app.energy = energy(app);
const price = costs(app), food = macros(app), meal = meals({ ...app, when, price, food }), goal = goals({ ...app, meal });
const missed = missing({ ...app, meal, dish, ask, chosen, when, plan0, markCooked, redrawPlan: () => { if (route()[0] === 'plan' && wide.matches && plan()[sel]) openDay(sel); else refresh(); } });
const idea = ideas(app), tag = tags(app), diary = journal(app), stats = analytics({ ...app, journal: diary, past: pastlog({ ...app, price, meal }), tracker: tracker({ ...app, price, food, meal, goal }), check: check({ ...app, missed }), value: value({ ...app, food, price }) }), bar = sidebar({ ...app, ideas: idea.all }), swipes = match({ ...app, ask, draw: pictures.draw, mainOf });
fits({ ...app, food, goal, when });
const factsHtml = facts({ ...app, when, missed, price, food, meal });
const fromLink = importing(app), photo = photos({ ...app, pictures });

const redrawPlan = (row) => { // after several days changed at once. null: another week is in view
  if (row === null) { sel = null; if (route()[0] === 'plan') pages.plan.after(); return refresh(); }
  if (route()[0] !== 'plan') return refresh();
  if (wide.matches) openDay(row ?? sel ?? 0); else { sel = null; refresh(); }
};
const nearby = () => [when.at - 1, when.at + 1].flatMap((k) => plan(k).map((d) => d.name).filter(Boolean));
const edges = () => [plan(when.at - 1).at(-1)?.name, plan(when.at + 1)[0]?.name]; // the dinners right before and after the week in view
const sorter = reorder({ ...app, meal, redrawPlan: () => redrawPlan() });
suggest({ ...app, meal, redrawPlan, nearby, edges, missed, food, price, picture, left: (date) => goal.left(date) }); week({ ...app, ask, redrawPlan, when, plan0, listText: shopText }); switcher({ ...app, ideas: idea.all, opened: () => open }); have({ ...app, tool }); shop({ ...app, items: () => shopAll().items, fresh });
roulette({ ...app, food, redrawPlan, nearby, picture, card: peek({ ...app, mainOf, picture, loaded: pictures.has, cost: price.short, macros: food.brief }) });
setupCook({ esc, inline: stepHtml, keep, toast, recipe, closed: refresh, clock: diary.clock, ingredients: ingredientsHtml, finish: (r) => (diary.clock.finish(r.name), person.guest() || ask('Finished cooking?', `${diary.clock.said(r.name)}Mark ${r.name} as cooked, so the planner knows when you last had it.`, 'Mark as cooked', 'Not now').then((yes) => { if (yes) markCooked(recipe(r.name)); })) });
person.guard();

setTheme();
start();
pull();
offline(app);
