// The meal plan beside the shared dinners. Dinners that Ryan and Micaela have together stay in Dinner Plan and Dinner Weeks,
// where the vault's scripts, the phone widget and the calendar read them, and so do Abby's in notes of their own. The note
// "Meal Plan" has the rest, one row for each meal:
//
//   | Date       | Meal      | Who           | What          |
//   | 2026-12-28 | Breakfast | Ryan          | Oats          |
//   | 2026-12-28 | Lunch     | Ryan, Micaela | [[Fish Tacos]] |
//   | 2026-12-28 | Dinner    | Micaela       | [[Lasagna]]   |  a separate dinner, in place of the shared one
//   | 2026-12-28 | Dinner    | Abby          | Same as Ryan and Micaela |  whatever the shared dinner is, also when it changes
//   | 2026-12-28 | Side      | Ryan, Micaela | [[Garlic Bread]] |  goes with the dinner of that date, and so does a Dessert
import { byHome } from './have.js';
import { cellName, cleanName, eolOf, lines, norm, readPlan, rebuild, tableWith } from './vault.js';
import { history } from './vault-scripts.js';
import { MATCHERS, MEMBERS, PLANNERS } from './people.js';
import { BACK, daysOf, gone, iso, readWeeks, shortDay, spoken } from './dates.js';
import { BIN, CHECK, PENCIL, orderButton } from './lean.js';
import { SURPRISE } from './surprise.js';
import { countOf, scaleFor, sizeOf } from './servings.js';
import { seek } from './seek.js';

export const SLOTS = ['breakfast', 'lunch', 'dinner', 'snack'];
const WITH = ['side', 'dessert'], KINDS = ['breakfast', 'lunch', 'dinner', ...WITH, 'snack'], goesWith = (s) => WITH.includes(s.meal); // what goes with a dinner, and everything in the order of the day
export const SAME = 'Same as Ryan and Micaela';
const HEAD = ['Date', 'Meal', 'Who', 'What'];
export const MEAL_PLAN = `# Meal Plan

Breakfasts, lunches, snacks, separate dinners, and the sides and desserts that go with a dinner, by date and with who has them. The dinners that Ryan and Micaela share are in Dinner Plan and Dinner Weeks. The Dinners site keeps this note, and rows can be changed by hand.

| ${HEAD.join(' | ')} |
|${' --- |'.repeat(HEAD.length)}
`;

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const plain = (s) => String(s ?? '').replace(/[|\r\n]/g, ' ').replace(/\s+/g, ' ').trim();
const people = (s) => { const all = (Array.isArray(s) ? s : String(s ?? '').split(',')).map(norm); return MEMBERS.filter((p) => all.includes(norm(p))); };

function table(all) {
  const t = tableWith(all, 'meal');
  if (!t) return null;
  const at = Object.fromEntries(HEAD.map((h) => [norm(h), t.rows[0].cells.findIndex((c) => norm(c) === norm(h))]));
  return Object.values(at).some((i) => i < 0) ? null : { ...t, at };
}
function rowIn({ cells }, at) { // null for a row that is not a meal
  const cell = cells[at.what] ?? '', m = { date: cells[at.date] ?? '', meal: norm(cells[at.meal]).replace(/^(snack|side|dessert)s$/, '$1'), who: people(cells[at.who]), name: cellName(cell), link: cell.startsWith('[[') };
  return /^\d{4}-\d\d-\d\d$/.test(m.date) && KINDS.includes(m.meal) && m.who.length && m.name ? m : null;
}
export function readSlots(text) { // [{ date, meal, who: [], name, link }], in the order of the note
  const t = table(lines(text));
  return (t?.rows.slice(2) ?? []).map((r) => rowIn(r, t.at)).filter(Boolean);
}

const alike = (a, b) => a.date === b.date && a.meal === b.meal && norm(a.name) === norm(plain(b.name)) && a.who.join() === people(b.who).join();
const is = (a, b) => !!a && !!b && alike(a, b);
const order = (m) => m.date + KINDS.indexOf(m.meal);

// Puts in `to`, changes `was` into `to`, or takes `was` out: { text } or { refused: true } when `was` is no longer there.
// The same change twice does nothing, as an answer from Drive can get lost
export function setSlot(text, { was = null, to = null }) {
  if (!table(lines(text))) { if (!to) return { text }; text = text.trimEnd() + '\n\n' + MEAL_PLAN.split('\n').slice(-3).join('\n'); }
  const all = lines(text), t = table(all), { line } = t.rows[0], count = t.rows.length;
  const find = (m) => (m ? t.rows.findIndex((r, i) => { const x = i > 1 && rowIn(r, t.at); return x && alike(x, m); }) : -1);
  const old = find(was), there = find(to);
  if (was && to && old < 0 && there < 0) return { refused: true };
  if (old < 0 && (!to || there >= 0)) return { text };
  const cells = old < 0 ? t.rows[0].cells.map(() => '') : [...t.rows[old].cells];
  if (old >= 0) t.rows.splice(old, 1);
  if (to && (there < 0 || there === old)) {
    const name = plain(to.name), put = { date: to.date, meal: cap(to.meal), who: people(to.who).join(', '), what: to.link ? `[[${name}]]` : name };
    for (const [k, i] of Object.entries(t.at)) cells[i] = put[k];
    const next = t.rows.findIndex((r, i) => { const x = i > 1 && rowIn(r, t.at); return x && order(x) > order(to); });
    t.rows.splice(next < 0 ? t.rows.length : next, 0, { cells });
  }
  all.splice(line, count, ...rebuild(t));
  return { text: all.join(eolOf(text)) };
}

// The meals of one date that `me` sees, in the order of the day. `dinners`: those on the plan of `me`, and `theirs`: the dinner of
// Ryan and Micaela, for someone with a plan of their own, such as Abby. A dinner has its sides and desserts in `sides`. `with` says who else has it, or who has it instead of `me`; '' where that goes without saying
export function mealsOn(date, { slots, me, dinners = [], theirs = '' }) {
  const here = slots.filter((s) => s.date === date), pair = !PLANNERS[me], couple = (s) => s.who.filter((p) => MATCHERS.includes(p));
  const and = (list) => list.join(' and '), out = [];
  const apart = here.filter((s) => s.meal === 'dinner' && norm(s.name) !== norm(SAME) && couple(s).length === 1);
  for (const s of here) {
    if (goesWith(s)) continue;
    const same = norm(s.name) === norm(SAME), others = s.who.filter((p) => p !== me);
    if (same) { if (s.who.includes(me)) out.push({ ...s, slot: s, same, name: theirs, with: 'With ' + and(MATCHERS) }); continue; }
    if (s.who.includes(me)) out.push({ ...s, slot: s, with: others.length ? 'With ' + and(others) : s.meal === 'dinner' && pair ? 'Just me' : '' });
    else if (pair && (me ? apart.includes(s) : couple(s).length === MATCHERS.length || apart.includes(s))) out.push({ ...s, slot: s, other: true, with: and(couple(s)) + (me || apart.includes(s) ? ' only' : '') });
  }
  const joined = MEMBERS.filter((p) => here.some((s) => norm(s.name) === norm(SAME) && s.who.includes(p) && p !== me)), left = MATCHERS.filter((p) => !apart.some((s) => s.who.includes(p)));
  for (const d of dinners) out.push({ ...d, date, meal: 'dinner', with: !pair ? '' : left.length === 1 && d.name ? (left[0] === me ? 'Just me' : left[0] + ' only') : joined.length && d.name ? 'With ' + and(joined) : '' });
  const eaters = (m) => (!m.slot ? (pair ? left : [me]) : m.same ? [...MATCHERS, ...m.slot.who] : m.slot.who), joins = out.some((m) => m.same), dinner = out.filter((m) => m.meal === 'dinner' && (m.name || m.same));
  for (const s of here.filter(goesWith)) {
    const is = s.who.includes(me), hits = (m) => eaters(m).filter((p) => s.who.includes(p)).length;
    if (!is && !(couple(s).length && (pair || joins))) continue;
    const to = dinner.filter(hits).sort((a, b) => hits(b) - hits(a) || !!a.slot - !!b.slot)[0], some = is && s.who.length === 1 ? 'Just me' : and(s.who) + ' only', others = s.who.filter((p) => p !== me);
    if (to) (to.sides ??= []).push({ ...s, slot: s, other: !is, with: eaters(to).some((p) => MATCHERS.includes(p) && !s.who.includes(p)) ? some : '' });
    else out.push({ ...s, slot: s, other: !is, with: !is ? and(couple(s)) : others.length ? 'With ' + and(others) : '' }); // without a dinner it still shows
  }
  return out.map((m, i) => [m, i]).sort(([a, i], [b, j]) => KINDS.indexOf(a.meal) - KINDS.indexOf(b.meal) || !!a.other - !!b.other || i - j).map(([m]) => m);
}

const list = (names) => (names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names.at(-1) : names[0] ?? '');
const whole = (m) => m.name + (m.sides?.length ? ' with ' + list(m.sides.map((s) => s.name + (s.with ? ` (${s.with.replace(/^Just/, 'just')})` : ''))) : ''); // "Lasagna with Garlic Bread"

// The plan as a message: a line for each day, or a line for each meal once there is more than shared dinners
export function planText(days) { // [{ day, meals: [{ meal, name, with }] }]
  const all = days.map((d) => ({ ...d, meals: d.meals.filter((m) => m.name) })).filter((d) => d.meals.length), low = (s) => s.charAt(0).toLowerCase() + s.slice(1);
  if (all.every((d) => d.meals.every((m) => m.meal === 'dinner' && !m.with))) return all.map((d) => `${d.day}: ${d.meals.map(whole).join(', ')}`).join('\n');
  return all.map((d) => [d.day, ...d.meals.map((m) => `${cap(m.meal)}: ${whole(m)}${m.with ? ` (${m.with.startsWith('With') || m.with === 'Just me' ? low(m.with) : m.with})` : ''}`)].join('\n')).join('\n\n');
}

const svg = (paths) => `<svg viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
export const ICONS = {
  breakfast: svg('<path d="M4 9.500h12.500v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16.500 11h1.250a2.500 2.500 0 0 1 0 5H16.300M8 6.500V4M12.500 6.500V4"/>'),
  lunch: svg('<path d="M3.500 11.500c0-4 3.800-6.500 8.500-6.500s8.500 2.500 8.500 6.500zM3.500 15c1.400 0 1.400 1.300 2.800 1.300S7.700 15 9.100 15s1.500 1.300 2.900 1.300 1.500-1.300 2.900-1.300 1.400 1.300 2.800 1.300 1.400-1.300 2.800-1.300M5 19.500h14"/>'),
  dinner: svg('<path d="M7 3.500v17M4 3.500v4.250a3 3 0 0 0 6 0V3.500M17 20.500v-7M17 13.500c-2 0-3-1.900-3-4.750S15.300 3.500 17 3.500z"/>'),
  side: svg('<path d="M4 11.500h16a8 8 0 0 1-16 0zM8.500 20h7M7 8.500c1.500-3 4-3 5-.5 1.200-2 4-1.500 5 .5"/>'),
  dessert: svg('<path d="M7 11l5 10 5-10M5.500 11h13M7 11a5 5 0 0 1 10 0M12 6V3.500"/>'),
  snack: svg('<path d="M12 7.500c-1.300-1-2.500-1.250-3.700-1.250C5.700 6.250 4 8.500 4 11.750c0 4.250 2.700 8.750 5.300 8.750 1.100 0 1.700-.5 2.700-.5s1.600.5 2.700.5c2.600 0 5.300-4.500 5.300-8.750 0-3.250-1.700-5.500-4.300-5.500-1.200 0-2.400.25-3.700 1.250zM12 7.500c0-2 .8-3.500 2.700-4.250"/>'),
};
const PLUS = svg('<path d="M12 5v14M5 12h14"/>');

// ---------- on the page ----------

export function mealplan({ recipeDoc, veil, atHand, prefs, $, esc, keep, store, person, wide, when, missed, meal, recipe, recipes, node, plan0, acts, ask, sheet, toast, refresh, redrawPlan, planDay, PARTS, DEFAULTS, isSel, link }) {
  const me = () => person.me(), pair = () => !PLANNERS[me()], partner = () => MATCHERS.find((p) => p !== me());
  let read = {}, their = {};
  const slots = () => { const text = store.view().mealplan; if (read.text !== text) read = { text, list: readSlots(text) }; return read.list; };

  // What Ryan and Micaela have on a date, for Abby
  function shared() {
    const { ours } = store.view();
    if (their.of !== ours) { const weeks = readWeeks(ours.weeks); their = { of: ours, weeks, days: daysOf(0, { plan: readPlan(ours.plan) ?? [], weeks }).map((d, row) => ({ ...d, row })), cooked: history.read(ours.history) }; }
    return their;
  }
  const theirDay = (date) => { const s = shared(); return veil.show(s.days.find((d) => d.date === date) ?? { day: date, date, row: -1, name: s.weeks.days.get(date)?.name ?? '' }); };
  const secretOf = (m) => m.d?.surprise ?? (m.same ? theirDay(m.date).surprise : undefined); // of a meal that is a surprise
  const theirs = (date) => { if (pair()) return ''; const d = theirDay(date), s = shared(); return d.name || (gone({ date }) || date === iso(new Date()) ? s.cooked.find((c) => c.day === date)?.name ?? '' : '') || (s.weeks.days.get(date)?.said === 'yes' ? veil.name(date, s.weeks.days.get(date).name) : ''); };
  const joinOf = (date) => slots().find((s) => s.date === date && norm(s.name) === norm(SAME) && s.who.includes(me()));
  const ownDinner = (date) => slots().find((s) => s.date === date && s.meal === 'dinner' && s.who.includes(me()) && norm(s.name) !== norm(SAME));
  const joined = (date) => (date && joinOf(date) ? theirs(date) || SAME : ''); // for Abby: a day that needs no dinner of their own

  // Whose recipe a meal can be, when it is not in the book of `me`: a dinner that Abby joins, or any meal that is shared. { name: [people] }
  let lent = {};
  function lenders() {
    const v = store.view();
    if (lent.v === v) return lent.by;
    const by = new Map(), put = (name, who) => { if (name) by.set(norm(name), [...new Set([...(by.get(norm(name)) ?? []), ...who.filter((p) => p !== me())])]); };
    for (const s of slots()) {
      if (norm(s.name) !== norm(SAME)) { if (s.who.length > 1 && s.who.includes(me())) put(s.name, s.who); }
      else if (!pair()) { if (s.who.includes(me())) { put(theirs(s.date), MATCHERS); for (const x of slots()) if (x.date === s.date && goesWith(x)) put(x.name, x.who.filter((p) => MATCHERS.includes(p))); } }
      else put(planOn(s.date)?.name, s.who);
    }
    lent = { v, by };
    return by;
  }

  // The filter: only the dinners, in the week and beside it, until it is taken off on this device. Everything stays on the plan
  let only = keep.get('dinners', false) === true;
  const seen = (m) => !only || m.meal === 'dinner' || goesWith(m), none = () => (only ? 'No dinner planned' : 'Nothing planned');
  const show = (v) => { only = v; keep.set('dinners', v); refresh(); };

  const nameOf = (d) => missed.of(d)?.name || d.name;
  const dinnersOf = (days) => days.map((d, row) => ({ d, row, name: nameOf(d) }));
  function days(k = when.at) { // [{ date, day, row, meals }], one for each day of a week
    const out = [];
    for (const { d, row, name } of dinnersOf(when.days(k))) {
      const last = out.at(-1);
      if (last && d.date && last.date === d.date) { if (name) last.dinners.push({ name, row, d }); continue; }
      out.push({ date: d.date, day: d.day, row, d, dinners: name ? [{ name, row, d }] : [] });
    }
    return out.map((x) => ({ ...x, meals: x.date ? mealsOn(x.date, { slots: slots(), me: me(), dinners: x.dinners, theirs: theirs(x.date) }) : x.dinners.map((m) => ({ ...m, meal: 'dinner', with: '' })) }));
  }

  // Every meal of a week that the shopping list can take: [{ date, meal, who, name }]. `who` is '' for a shared one. The list belongs to
  // Ryan and Micaela together, so it has what each of them has alone; Abby's has only what is theirs and not what the others shop for
  function week(k = 0) {
    const dinners = when.days(k).filter((d) => d.name).map((d) => ({ date: d.date ?? d.day, meal: 'dinner', who: '', name: d.name })), dates = when.days(k).map((d) => d.date);
    const own = slots().filter((s) => dates.includes(s.date) && norm(s.name) !== norm(SAME)).flatMap((s) => {
      const who = pair() ? s.who.filter((p) => MATCHERS.includes(p)) : s.who.length === 1 && s.who[0] === me() ? s.who : [];
      return who.length ? [{ date: s.date, meal: s.meal, who: pair() && who.length > 1 || !pair() ? '' : who[0], name: s.name }] : [];
    });
    return [...dinners, ...own].map((m, i) => [m, i]).sort(([a, i], [b, j]) => (a.date === b.date ? KINDS.indexOf(a.meal) - KINDS.indexOf(b.meal) || i - j : dates.indexOf(a.date) - dates.indexOf(b.date))).map(([m]) => m);
  }

  // ---------- the week ----------

  // A meal opens its recipe, and the date shows the whole day beside the week. While a day is edited, a meal opens what can be changed and has a bin
  let editing = null; // the day, by its date
  const keyOf = (x) => x.date ?? String(x.row);
  const own = (m) => !m.other && !!(m.slot || m.name); // what `me` can change
  function html() {
    const today = iso(new Date()), guest = person.guest(), far = when.at < -BACK, still = guest || far;
    return days().map((x) => {
      const over = gone(x.d), pick = `data-act="day" data-row="${x.row}"`, can = !still && x.meals.some((m) => own(m) && seen(m)), edit = can && editing === keyOf(x);
      const rows = x.meals.map((m, i) => {
        if (!seen(m)) return '';
        const r = m.name && recipe(m.name), end = m.d ? missed.of(m.d) : null, said = end?.is === 'cooked' ? 'Cooked' : end?.is === 'skipped' ? 'Skipped' : '';
        const opens = r && !(edit && own(m)), act = opens || still || m.other ? `data-act="went" data-name="${esc(r ? r.name : '')}"${r ? '' : ' disabled'}` : m.slot ? `data-act="slot" data-i="${slots().indexOf(m.slot)}"` : `data-act="day" data-row="${m.row}"`;
        const secret = secretOf(m), tag = [m.with, secret && veil.tag(secret), said === 'Cooked' ? '' : said].filter(Boolean).join(', ');
        const flags = r ? prefs.badge(r, 1) : veil.warning(secret);
        const bin = edit && own(m) ? `<button type="button" class="icon bin" data-act="slot-del" data-day="${esc(keyOf(x))}" data-i="${i}" title="Remove" aria-label="Remove ${esc(m.name || cap(m.meal))}">${BIN}</button>` : '';
        const sides = m.sides ?? [], more = edit ? '' : list(sides.map((s) => s.name + (s.with ? ` (${s.with.replace(/^Just/, 'just')})` : '')));
        const apart = edit ? sides.map((s, j) => `<li class="with"><button ${s.other ? 'disabled' : `data-act="slot" data-i="${slots().indexOf(s.slot)}"`}><span class="what">${esc(s.name)}${s.with ? `<span class="under"><small>${esc(s.with)}</small></span>` : ''}</span><small class="kind">${cap(s.meal)}</small></button>${s.other ? '' : `<button type="button" class="icon bin" data-act="slot-del" data-day="${esc(keyOf(x))}" data-i="${i}" data-s="${j}" title="Remove" aria-label="Remove ${esc(s.name)}">${BIN}</button>`}</li>`).join('') : ''; // while a day is edited each has a line and a bin of its own
        return `<li><button ${act}><span class="what${m.name ? '' : ' empty'}">${esc(m.name || 'Nothing planned yet')}${more ? `<small class="also">with ${esc(more)}</small>` : ''}${said === 'Cooked' || tag || flags ? `<span class="under">${said === 'Cooked' ? `<small class="cooked">${CHECK}Cooked</small>` : ''}${tag ? `<small>${esc(tag)}</small>` : ''}${flags}</span>` : ''}</span><small class="kind">${cap(m.meal)}</small></button>${bin}</li>${apart}`;
      }).join('');
      const nil = still ? `<p>${none()}</p>` : wide.matches ? `<button ${pick}><span class="what empty">${none()}</span></button>` : `<button data-act="slot-add" data-date="${x.date ?? ''}"${x.date ? '' : ` data-row="${x.row}"`}><span class="what empty">${none()}</span></button>`;
      const d = shortDay(x.d).split(' '), name = x.date ? spoken(x.date) : x.day, label = d[1] ? `<i>${esc(d[0])}</i><b>${esc(d[1])}</b>` : esc(d[0]);
      return `<li class="mday${x.date === today ? ' today' : over ? ' over' : ''}"${x.date === today ? ' aria-current="date"' : ''}>${still ? `<span class="when">${label}</span>` : `<button type="button" class="when" ${pick} aria-pressed="${isSel(x.row)}" title="Show this day" aria-label="Meals on ${esc(name)}">${label}</button>`}${rows ? `<ul>${rows}</ul>` : `<div class="nil">${nil}</div>`}${can ? `<button type="button" class="icon edit" data-act="day-edit" data-day="${esc(keyOf(x))}" aria-pressed="${edit}" title="${edit ? 'Done' : 'Edit day'}" aria-label="${edit ? 'Done editing' : 'Edit'} ${esc(name)}">${edit ? CHECK : PENCIL}</button>` : ''}${x.date ? `<button type="button" class="icon plus" data-act="slot-add" data-date="${x.date}" title="Add a meal" aria-label="Add a meal on ${esc(spoken(x.date))}"${far ? ' disabled' : ''}>${PLUS}</button>` : ''}</li>`;
    }).join('');
  }

  // ---------- the changes, each with what takes it back ----------

  const slotOp = (was, to) => [{ doc: 'mealplan', do: 'slot', was, to }, { doc: 'mealplan', do: 'slot', was: to, to: was }];
  const linked = (name) => !!recipe(name);
  const dayOp = (d, to, more = {}) => { const op = (a, z) => ({ doc: 'plan', do: 'plan', row: d.row, day: d.day, from: a, to: z, link: more.ours ? store.view().books.recipe.has(norm(z)) : linked(z), ...more }); return [op(d.name, to), op(to, d.name)]; };
  const planOn = (date) => { for (const k of [0, 1, when.at]) { const row = when.days(k).findIndex((d) => d.date === date); if (row >= 0) return { ...when.days(k)[row], row, k }; } return null; };

  // What goes with the dinner in one row of the note, and what goes with the dinner that is on the plan of a date
  const mealsAt = (date) => { for (const k of new Set([when.at, 0, 1])) { const x = days(k).find((x) => x.date === date); if (x) return x.meals; } return []; };
  const rowsOf = (m) => (m?.sides ?? []).filter((s) => pair() || !s.other).map((s) => s.slot);
  const along = (slot) => rowsOf(mealsAt(slot.date).find((m) => m.slot && is(m.slot, slot))), alongPlan = (date) => rowsOf(mealsAt(date).find((m) => m.d && m.name));
  // A side that has no size yet is made for as many as the dinner. A dessert stays whole
  function sized(date, name) {
    const r = recipe(name), d = mealsAt(date).find((m) => m.meal === 'dinner' && !m.other && m.name), of = d && recipe(d.name);
    if (!r || r.lent || r.sized || r.types.includes('dessert') || sizeOf(r).word) return [];
    const scale = scaleFor(r, of && !sizeOf(of).word ? countOf(of) : MATCHERS.length), op = (value) => ({ doc: recipeDoc(r.name), do: 'prop', key: 'scale', value });
    return scale === r.scale ? [] : [[op(scale), op(null)]];
  }

  // [change, undo] pairs that put a meal on a day. `was`: the row that it comes from, when one is being changed
  function steps({ date, meal: kind, together, name, who: only }, was = null) {
    const all = MEMBERS.filter((p) => MATCHERS.includes(p) || p === me()), out = [], to = (who, what = name) => ({ date, meal: kind, who, name: what, link: linked(what) });
    if (was && was.who.length > 1 && !together) { out.push(slotOp(was, { ...was, who: was.who.filter((p) => p !== me()) })); was = null; } // the others keep it
    if (kind === 'side') return [...out, slotOp(was, { ...to(only ?? (together ? MEMBERS.filter((p) => all.includes(p) || was?.who.includes(p)) : [me()])), meal: recipe(name)?.types.includes('dessert') ? 'dessert' : 'side' }), ...sized(date, name)];
    if (was?.meal === 'dinner' && was.date !== date) out.push(...along(was).map((s) => slotOp(s, { ...s, date })));
    if (kind !== 'dinner') return [...out, slotOp(was, to(together ? MEMBERS.filter((p) => all.includes(p) || was?.who.includes(p)) : [me()]))];
    if (was?.date === date && was.meal === 'dinner' && !together) return [...out, slotOp(was, to([me()]))];
    const d = planOn(date), own = ownDinner(date), join = joinOf(date), drop = (s) => { if (s && !is(s, was)) out.push(slotOp(s, null)); };
    if (pair()) {
      if (!together) return [...out, ...(was && own && !is(own, was) ? [slotOp(was, null)] : []), slotOp(own ?? was, to([me()]))];
      drop(own); if (was) out.push(slotOp(was, null));
      if (norm(d.name) !== norm(name)) out.push(dayOp(d, name));
      return out;
    }
    if (was) out.push(slotOp(was, null));
    if (!together) { drop(join); if (norm(d.name) !== norm(name)) out.push(dayOp(d, name)); return out; }
    if (d?.name) out.push(dayOp(d, ''));
    const t = theirDay(date);
    if (name && !theirs(date)) out.push(dayOp(t, name, { ours: true }));
    if (!join || is(join, was)) out.push(slotOp(null, to([me()], SAME)));
    return out;
  }
  function run(list, text) {
    if (list.length) store.add(...list.map(([op]) => op));
    if ($('#sheet').open) $('#sheet').close();
    redrawPlan();
    if (text) toast(text, list.length ? ['Undo', () => { store.add(...list.toReversed().map(([, op]) => op)); redrawPlan(); }] : null, 8000);
  }
  // Clearing a week: the rows of `me`. A meal shared with Abby stays for the others when Abby clears, and goes for both when Ryan or Micaela does
  const without = (s) => { const who = pair() ? s.who.filter((p) => !MATCHERS.includes(p)) : s.who.filter((p) => p !== me()); return who.length ? { ...s, who } : null; };
  const mine = (k = when.at) => days(k).flatMap((x) => x.meals).flatMap((m) => [m, ...(m.sides ?? [])]).filter((m) => m.slot && !m.other).map((m) => m.slot);
  const clearing = (k) => mine(k).map((s) => slotOp(s, without(s)));

  const left = () => when.at >= -BACK && (when.days().some((d) => nameOf(d)) || clearing().length > 0); // whether there is anything to clear
  // One meal off its day. A dinner that was cooked, or that is in a week that is over, is in the history as well, which asks first
  async function takeOff({ dataset }) {
    const x = days().find((x) => keyOf(x) === dataset.day), m = x?.meals[Number(dataset.i)];
    if (!m) return;
    const s = dataset.s && m.sides?.[Number(dataset.s)];
    if (s) return run([slotOp(s.slot, without(s.slot))], `${s.name} removed.`);
    const name = m.name || 'Dinner', extras = rowsOf(m).map((s) => slotOp(s, without(s)));
    if (!m.slot && m.d.date && (when.at < 0 || missed.of(m.d)?.is === 'cooked')) return acts['was-not']({ dataset: { date: m.d.date, name }, also: extras.map(([op]) => op) });
    const shared = m.slot ? m.slot.who.length > 1 && !m.same : pair();
    if (dataset.ask && !await ask(`Remove ${name}?`, `It is taken off ${x.date ? spoken(x.date) : x.day}${shared ? ', for everyone who shares it' : ''}.`, 'Remove', 'Keep it', true)) return wide.matches ? undefined : acts.day({ dataset: { row: x.row } });
    run([m.slot ? slotOp(m.slot, without(m.slot)) : dayOp({ ...m.d, row: m.row }, ''), ...extras], `${name} removed.`);
  }

  // ---------- Add to meal plan: the day, the meal, who it is for, and what it is ----------

  let byFridge = false; // the order of the recipes to choose from
  let form = null; // { dates, date, meal, together, name, given: it was opened for that name, was, q }
  const PART = { breakfast: ['Breakfast', 'Oats, eggs...'], lunch: ['Lunch', 'Sandwich, leftovers...'], dinner: ['Dinner', 'Search recipes or type a dinner'], side: ['With dinner', 'Garlic bread, salad, ice cream...'], snack: ['Snack', 'Fruit, biltong...'] };
  const both = () => (pair() ? `${partner()} and me` : 'With Ryan and Micaela');
  const joining = () => !pair() && form.meal === 'dinner' && form.together; // Abby has what they have

  function found() { // recipes first, for a meal other than dinner after what was planned for it before
    const q = norm(form.q), words = q.split(/\s+/).filter(Boolean), dinner = form.meal === 'dinner';
    const before = dinner ? [] : [...new Map(slots().filter((s) => (form.meal === 'side' ? goesWith(s) : s.meal === form.meal) && s.who.includes(me())).map((s) => [norm(s.name), s.name])).values()].reverse();
    const fits = (r) => (form.meal === 'side' ? r.types.some((t) => WITH.includes(t)) : dinner && r.season.length && !r.season.includes(DEFAULTS.season) ? false : dinner || form.meal === 'lunch' ? !r.types.some((t) => PARTS.includes(t)) : form.meal === 'snack' ? r.types.some((t) => ['dessert', 'side', 'drink'].includes(t)) : r.tags.some((t) => norm(t) === 'breakfast'));
    const list = recipes().filter((r) => (words.length ? words.every((w) => norm([r.name, r.cuisine, r.tags.join(' '), r.ingredients].join(' ')).includes(w)) : fits(r)));
    if (words.length) list.sort((a, b) => norm(b.name).includes(q) - norm(a.name).includes(q));
    else if (dinner) list.sort((a, b) => (a.madeAt ?? 0) - (b.madeAt ?? 0));
    const hand = byFridge && !words.length && atHand();
    if (hand) list.sort(byHome(hand.of));
    const at = (r) => { const x = hand && hand.any && hand.of(r); return x && x.total ? `${x.got} of ${x.total} in my fridge` : ''; };
    const old = before.filter((n) => words.every((w) => norm(n).includes(w))).slice(0, 6), seen = new Set(old.map(norm));
    return [...old.map((n) => ({ name: n, r: recipe(n), sub: 'Planned before' })), ...list.filter((r) => !seen.has(norm(r.name))).map((r) => ({ name: r.name, r, sub: [at(r), r.time].filter(Boolean).join(', ') }))];
  }
  function listHtml() {
    const typed = cleanName(form.q), list = found(), extra = form.meal === 'dinner' && !typed ? ['Leftovers', 'Takeaways', 'Eating out'] : [];
    const own = typed && !recipe(typed) && !list.some((x) => norm(x.name) === norm(typed));
    return `${byFridge && !typed && !atHand().any ? '<p class="muted">Nothing is ticked in your fridge yet.</p>' : ''}${own ? `<button type="button" class="btn main own" data-act="slot-pick" data-name="${esc(typed)}">Add “${esc(typed)}”</button>` : ''}${extra.length ? `<div class="row">${extra.map((n) => `<button type="button" class="chip" data-act="slot-pick" data-name="${n}">${n}</button>`).join('')}</div>` : ''}
      <ul class="list">${list.map((x) => `<li><button type="button" class="pick" data-act="slot-pick" data-name="${esc(x.name)}">${node(x.r, x.r ? '' : 'empty')}<b>${esc(x.name)}</b><span class="sub">${esc(x.sub)}${x.r ? prefs.badge(x.r) : ''}</span></button></li>`).join('')}</ul>${!list.length && !typed ? '<p class="muted">Type what it is, or part of a recipe’s name.</p>' : ''}`;
  }
  function there() { // the dinner that this one takes the place of
    const d = form.meal === 'dinner' ? planOn(form.date) : null, own = pair() ? ownDinner(form.date) : null;
    return form.meal !== 'dinner' ? '' : pair() ? (form.together ? d && (d.surprise?.hidden ? `${d.surprise.who}’s surprise` : nameOf(d)) : own && !is(own, form.was) ? own.name : '') : form.together ? '' : d && nameOf(d);
  }
  function whatHtml() {
    if (!form.meal) return '';
    const now = theirs(form.date), old = there(), note = old && norm(old) !== norm(form.name) ? `<p class="muted">Replaces ${esc(old)}.</p>` : '';
    const who = form.to ? '' : `<div class="field-of"><h3 id="slot-who">Who is it for?</h3><div class="seg" role="group" aria-labelledby="slot-who">${[[true, both()], [false, form.meal === 'dinner' && pair() ? 'Separate dinner' : 'Just me']].sort(([a]) => (a === usual() ? -1 : 1)).map(([v, t]) => `<button type="button" data-act="slot-who" data-v="${v}" aria-pressed="${form.together === v}">${esc(t)}</button>`).join('')}</div></div>`;
    const quiet = pair() && form.meal === 'dinner' && form.together && !form.was && veil.can({ ...planOn(form.date), name: 'x' }) ? `<label class="check"><input type="checkbox" data-slot-surprise${wanted() ? ' checked' : ''}><span>Keep it a surprise for ${esc(partner())}</span></label>` : '';
    if (joining() && form.was && !form.name) return `${who}<p>${now ? `They are having <b>${esc(now)}</b>.` : 'They have no dinner planned yet.'} Your plan follows it if they change it.</p><div class="row"><button type="button" class="btn main" data-act="slot-save">Save</button><button type="button" class="btn" data-act="slot-off">Remove</button></div>`;
    if (joining() && (now || form.name)) return `${who}<p>${now ? `They are having <b>${esc(now)}</b>. Your plan follows it if they change it.` : `<b>${esc(form.name)}</b> becomes the dinner for all three of you.`}</p><button type="button" class="btn main" data-act="slot-save">${now ? 'Join them' : 'Add for everyone'}</button>`;
    if (form.name) return `${who}${quiet}${form.given ? '' : `<div class="field-of"><h3>What</h3><div class="chosen">${node(recipe(form.name), recipe(form.name) ? '' : 'empty')}<b>${esc(form.name)}</b><button type="button" class="link" data-act="slot-other">Change</button></div></div>`}${note}<div class="row"><button type="button" class="btn main" data-act="slot-save">${form.was ? 'Save' : 'Add'}</button>${form.was ? `${recipe(form.name) ? `<a class="btn" href="${link(form.name)}">Open recipe</a>` : ''}<button type="button" class="btn" data-act="slot-off">${form.was.who.length > 1 && pair() ? 'Remove for everyone' : 'Remove'}</button>` : ''}</div>`;
    return `${who}${quiet}${joining() ? '<p class="muted">They have no dinner planned yet. Choose one for all three, or join whatever it will be.</p><button type="button" class="btn" data-act="slot-save">Join them anyway</button>' : ''}${note}<div class="field-of"><h3>What</h3><div class="pick-from">${seek(`<input type="search" class="field" data-slot-q value="${esc(form.q)}" placeholder="${esc(PART[form.meal][1])}" aria-label="What to eat" autocomplete="off" enterkeyhint="search">`)}${orderButton([['usual', form.meal === 'dinner' ? 'Not had lately' : 'A to Z'], ['kitchen', 'Most in my fridge']], byFridge ? 'kitchen' : 'usual', byFridge, 'data-slot-order', 'Order recipes by')}</div><div data-slot-list>${listHtml()}</div></div>`;
  }
  const wanted = () => form.surprise ?? !!planOn(form.date)?.surprise?.mine;
  const usual = () => pair() && (form.meal === 'dinner' || form.meal === 'side'); // dinner is together unless said otherwise, and the rest is not
  function draw() {
    const key = document.activeElement?.dataset?.act && JSON.stringify(document.activeElement.dataset);
    const meals = $('#sheet [data-slot-meals]');
    if (meals) meals.innerHTML = ['breakfast', 'lunch', 'dinner', 'side', 'snack'].map((m) => `<button type="button" data-act="slot-meal" data-v="${m}" aria-pressed="${form.meal === m}">${ICONS[m]}<span>${PART[m][0]}</span></button>`).join('');
    $('#sheet [data-slot-what]').innerHTML = whatHtml();
    if (key) [...$('#sheet').querySelectorAll('[data-act]')].find((x) => JSON.stringify(x.dataset) === key)?.focus({ preventScroll: true });
  }
  function open(o) {
    const week = (k) => when.days(k).map((d) => d.date).filter(Boolean), near = o.was || (o.name && !o.date) ? [...week(0), ...week(1)] : week(when.at);
    const dates = [...new Set(near.filter((d) => d === o.date || o.any || !gone({ date: d })))];
    if (o.date && !dates.includes(o.date)) dates.unshift(o.date);
    if (!dates.length) return toast('The days of this plan have no dates, so a meal cannot be added.');
    form = { date: dates[0], meal: '', together: false, name: '', q: '', was: null, ...o, dates, given: !!o.name && !o.was };
    if (form.given && !form.meal && recipe(form.name)?.types.some((t) => WITH.includes(t))) { form.meal = 'side'; form.together = usual(); }
    const title = form.to ? `With ${form.to}` : form.was ? 'Change meal' : 'Add to meal plan'; // to: the dinner it is for, which says the day and who it is for
    sheet(`<div class="shut"><h2>${esc(title)}</h2><button class="btn" data-act="close">Close</button></div><div class="in slot-form">
      ${form.given ? `<div class="chosen">${node(recipe(form.name), recipe(form.name) ? '' : 'empty')}<b>${esc(form.name)}</b></div>${o.go && recipe(form.name) ? `<a class="btn" href="${link(recipe(form.name).name)}">Open the recipe instead</a>` : ''}` : ''}
      ${form.to ? '' : `<label class="field-of"><h3>Day</h3><select class="field" data-slot-day>${dates.map((d) => `<option value="${d}"${d === form.date ? ' selected' : ''}>${esc(spoken(d))}${d === iso(new Date()) ? ', today' : ''}</option>`).join('')}</select></label>
      <div class="field-of"><h3 id="slot-meal">Which meal?</h3><div class="which-meal" role="group" aria-labelledby="slot-meal" data-slot-meals></div></div>`}<div class="stack" data-slot-what></div></div>`, form.was ? '' : 'tall');
    draw();
  }
  // A dinner on a day that is over is recorded, as from the day's own panel, and counts in the history
  function save() {
    const { date, meal: kind, name, together, was } = form, old = there(), late = kind === 'dinner' && gone({ date }) && !was && together === pair();
    if (late) {
      const row = when.days().findIndex((d) => d.date === date);
      $('#sheet').close();
      return row >= 0 ? missed.record(row, name) : undefined;
    }
    const list = steps({ date, meal: kind, together, name, who: form.who }, was), what = joining() ? theirs(date) || name || 'Dinner with Ryan and Micaela' : name;
    if (pair() && kind === 'dinner' && together) { // after the dinner itself, so an Undo gives it away first
      const d = planOn(date), is = !!d?.surprise?.mine;
      if (d && wanted() !== is && veil.can({ date, name })) list.push(...veil.steps({ ...d, name }, wanted()));
    }
    if (!['dinner', 'side'].includes(kind) && only) show(false); // or it would look as if nothing was added
    run(list, old && norm(old) !== norm(name) ? `${old} replaced by ${what}.` : '');
  }

  acts['dinners-only'] = () => show(!only);
  acts['day-edit'] = (b) => { editing = editing === b.dataset.day ? null : b.dataset.day; refresh(); $(`.mday .edit[data-day="${b.dataset.day}"]`)?.focus({ preventScroll: true }); };
  acts['slot-del'] = (b) => takeOff(b);
  acts['slot-add'] = (b) => (b.dataset.date ? open({ date: b.dataset.date, any: when.at < 0 }) : acts.day(b));
  acts.planmeal = () => open({});
  acts.planit = (b) => open({ name: b.dataset.name });
  const offer = (date, name) => open({ date, name, go: true, any: when.at < 0 }); // a recipe from the list beside the week
  acts.slot = (b) => { const was = slots()[Number(b.dataset.i)]; if (was) open({ date: was.date, meal: goesWith(was) ? 'side' : was.meal, was, name: norm(was.name) === norm(SAME) ? '' : was.name, together: was.who.length > 1 || norm(was.name) === norm(SAME) }); };
  acts['side-add'] = (b) => {
    const m = days().find((x) => keyOf(x) === b.dataset.day)?.meals[Number(b.dataset.i)], date = m?.date;
    if (date) open({ date, meal: 'side', to: m.name || 'dinner', who: m.slot && !m.same ? m.slot.who : m.slot || !pair() ? [me()] : MATCHERS.filter((p) => !slots().some((s) => s.date === date && s.meal === 'dinner' && norm(s.name) !== norm(SAME) && s.who.includes(p))), any: true });
  };
  acts['slot-meal'] = (b) => { form.meal = b.dataset.v; if (!form.was) form.together = usual(); draw(); };
  acts['slot-who'] = (b) => { form.together = b.dataset.v === 'true'; draw(); };
  acts['slot-pick'] = (b) => { form.name = recipe(b.dataset.name)?.name ?? b.dataset.name; if (form.was) draw(); else save(); };
  acts['slot-other'] = () => { form.name = ''; form.q = ''; draw(); $('#sheet [data-slot-q]')?.focus(); };
  acts['slot-save'] = () => save();
  acts['slot-off'] = () => { const { was } = form; run([slotOp(was, without(was)), ...(was.meal === 'dinner' ? along(was).map((s) => slotOp(s, without(s))) : [])], `${norm(was.name) === norm(SAME) ? 'Dinner with Ryan and Micaela' : was.name} removed.`); };
  document.addEventListener('input', (e) => { if (form && e.target.dataset.slotQ !== undefined) { form.q = e.target.value; $('#sheet [data-slot-list]').innerHTML = listHtml(); } });
  document.addEventListener('change', (e) => { if (form && e.target.dataset.slotOrder !== undefined) { byFridge = e.target.value === 'kitchen'; draw(); } });
  document.addEventListener('change', (e) => { if (form && e.target.dataset.slotDay !== undefined) { form.date = e.target.value; draw(); } });
  document.addEventListener('change', (e) => { if (form && e.target.dataset.slotSurprise !== undefined) form.surprise = e.target.checked; });
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset?.slotQ !== undefined && !e.isComposing) { e.preventDefault(); $('#sheet [data-slot-list] [data-act=slot-pick]')?.click(); } });

  const text = () => planText(days().map((x) => ({ day: shortDay(x.d), meals: x.meals.filter(seen).map((m) => (secretOf(m) ? { ...m, name: SURPRISE } : m)) }))); // it is sent to the others
  const ownDates = () => slots().filter((s) => s.meal === 'dinner' && s.who.includes(me()) && norm(s.name) !== norm(SAME)).map((s) => s.date);

  const dayOf = (row) => { const x = days().find((x) => x.row === row || x.meals.some((m) => m.d && m.row === row)); return x && { ...x, key: keyOf(x) }; };

  // For the macros: the names of what is planned for a breakfast, lunch or snack of `me`, and the dinner that Abby joins
  const mealOf = (meal) => meal.replace(/^snacks$/, 'snack'), eats = (s) => s.meal !== 'dinner' && s.who.includes(me());
  // The sides and desserts of a date: those that `me` eats, for the macros, or all that are made here, for the cost
  const sidesOn = (date, all) => slots().filter((s) => s.date === date && goesWith(s) && (s.who.includes(me()) || ((all ? pair() : !!joinOf(date)) && s.who.some((p) => MATCHERS.includes(p))))).map((s) => s.name);
  const isSide = (date, name) => slots().some((s) => s.date === date && goesWith(s) && norm(s.name) === norm(name)); // one that was cooked is not the dinner of its day
  // On the card of a dinner: what goes with it, each with a cross, and a plus for more
  function sidesHtml(m, key, i) {
    const can = own(m) && !person.guest() && !!m.date && when.at >= -BACK && !!(m.name || m.same), sides = m.sides ?? [];
    if (!can && !sides.length) return '';
    return `<div class="sides">${can ? `<button type="button" class="add" data-act="side-add" data-day="${esc(key)}" data-i="${i}" title="Add a side or dessert" aria-label="Add a side or dessert to ${esc(m.name || 'dinner')}">${PLUS}${sides.length ? '' : '<span>Side or dessert</span>'}</button>` : ''}${sides.map((s, j) => { const r = recipe(s.name); return `<span class="one" title="${esc(s.name + (s.with ? ', ' + s.with : ''))}">${r ? `<a href="${link(r.name)}">${esc(s.name)}</a>` : `<span>${esc(s.name)}</span>`}${can && !s.other ? `<button type="button" data-act="slot-del" data-day="${esc(key)}" data-i="${i}" data-s="${j}" aria-label="Remove ${esc(s.name)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button>` : ''}</span>`; }).join('')}</div>`;
  }
  const mealsFor = (date, meal) => slots().filter((s) => s.date === date && s.meal === mealOf(meal) && eats(s)).map((s) => s.name);
  const mealDates = () => slots().filter((s) => eats(s) || (norm(s.name) === norm(SAME) && s.who.includes(me()))).map((s) => s.date);
  const joinedDinner = (date) => { const name = joinOf(date) ? theirs(date) : ''; return name ? { name, made: shared().cooked.some((c) => c.day === date && norm(c.name) === norm(name)) } : null; };

  veil.days((date) => planOn(date));
  const apart = (date) => slots().filter((s) => s.date === date && s.meal === 'dinner' && norm(s.name) !== norm(SAME) && s.who.some((p) => MATCHERS.includes(p))).map((s) => s.name); // the separate dinners of Ryan and Micaela
  return { apart, sidesOn, isSide, sidesHtml, alongPlan, lenders, secretOf, offer, seen, none, only: () => only, dayOf, own, indexOf: (m) => slots().indexOf(m.slot), ownDates, mealsFor, mealDates, joinedDinner, html, week, days, clearing, left, text, joined, joinOf, ownDinner, count: (k) => days(k).flatMap((x) => x.meals).filter((m) => !m.other && seen(m) && (m.name || m.same)).length };
}
