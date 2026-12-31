// Two buttons on a recipe's page. "Make it..." offers a lighter, a high-protein and a cheaper version, and shows line by line what would change;
// "Add to" puts the recipe on the meal plan or on the shopping list. lighter.js has the swaps. What is saved are the reader's own swaps, the same
// as those of the Swap button, so the recipe stays as it is, and the page, Cooking, the shopping list and the macros follow.
// The cheaper version is acts.cheaper, from its own file. Its card is locked until that exists.
import { norm } from './vault.js';
import { sameLine } from './people.js';
import { GOALS, suggest } from './lighter.js';
import { linesOf, swapped } from './diet.js';
import { readGoals } from './goalnote.js';
import { CHECK, svg } from './lean.js';

const SPARK = '<svg class="spark" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 3.500c.9 4.600 2.900 6.600 7.500 7.500-4.600.9-6.600 2.900-7.500 7.500-.9-4.600-2.900-6.600-7.500-7.500 4.600-.9 6.600-2.900 7.500-7.500z"/><path d="M18.500 2c.4 2 1.300 2.900 3.300 3.300-2 .4-2.900 1.300-3.300 3.300-.4-2-1.300-2.900-3.300-3.300 2-.4 2.900-1.300 3.300-3.300zM18 15.500c.4 1.900 1.200 2.700 3 3-1.800.4-2.600 1.200-3 3-.4-1.800-1.200-2.600-3-3 1.800-.3 2.600-1.100 3-3z"/></svg>';
const LEAF = svg('<path d="M5 19C4 9.500 10 4.500 20 4.500c.5 10-5 15.500-13 14M5 20.500c1.500-5 4.500-8 9-10"/>'), LIFT = svg('<path d="M8 12h8M5.500 7.500v9M8 6v12M16 6v12M18.500 7.500v9M3 10.500v3M21 10.500v3"/>'), COINS = svg('<ellipse cx="12" cy="7" rx="7" ry="3"/><path d="M5 7v5c0 1.700 3.100 3 7 3s7-1.300 7-3V7M5 12v5c0 1.700 3.100 3 7 3s7-1.300 7-3v-5"/>');
const LOCK = svg('<rect x="5.500" y="10.500" width="13" height="9.500" rx="2.500"/><path d="M8.500 10.500V8a3.500 3.500 0 0 1 7 0v2.500"/>'), NEXT = svg('<path d="M9.500 5.500L16 12l-6.500 6.500"/>'), TURN = svg('<path d="M5 4.500v6a3.500 3.500 0 0 0 3.500 3.500H19M15 10l4 4-4 4"/>');
const PLUS = svg('<path d="M12 5v14M5 12h14"/>'), DAYS = svg('<rect x="4" y="5.500" width="16" height="14.500" rx="3"/><path d="M4 10h16M8.500 3.500v4M15.500 3.500v4M12 12.500v5M9.500 15h5"/>'), CART = svg('<path d="M3 4h2.500l2.200 10.500h9.800L20 7.500H6.300"/><circle cx="9" cy="19" r="1.500"/><circle cx="16.500" cy="19" r="1.500"/>');
const PICTURE = { lighter: LEAF, protein: LIFT };
const AIMED = { lose: 'lighter', recomp: 'protein', muscle: 'protein' }; // which one goes with the goal someone chose under Preferences

// The lines of a recipe that a version changes. own(line): what this person has in its place already, or ''. One that is on already is
// offered as it was, so that it can be switched off; any other change of their own is where the version starts from
export function version(r, goal, list, own, fine) {
  const raw = linesOf(r), now = raw.map((l) => (own(l) ? swapped(l, own(l)) : l));
  const first = suggest({ ...r, lines: raw }, goal, list, fine), rest = suggest({ ...r, lines: now }, goal, list, fine), { key, sign } = GOALS[goal];
  return raw.flatMap((line, i) => {
    const was = own(line), a = first.find((s) => s.i === i), b = rest.find((s) => s.i === i);
    if (was) return a && norm(a.now) === norm(now[i]) ? [{ ...a, from: line, line, on: true, saved: true }] : b ? [{ ...b, from: b.line, line, on: !b.off, saved: false }] : [];
    return a ? [{ ...a, from: line, line, on: !a.off, saved: false }] : [];
  }).sort((a, b) => (b.by[key] - a.by[key]) * sign);
}

export function makeit({ $, esc, store, person, prefs, recipe, food, list, show, acts, sheet, refresh, redraw }) {
  const macros = () => person.macros(); // who switched the macros off sees no figures here either
  const buttons = (r) => `<button type="button" class="btn" data-act="addto" data-name="${esc(r.name)}">${PLUS}Add to</button>${r.ingredients.trim() ? `<button type="button" class="btn make" data-act="makeit" data-name="${esc(r.name)}">${SPARK}Make it...</button>` : ''}`;

  // ---------- Make it...: which version ----------

  const aim = () => (macros() ? AIMED[norm(readGoals(store.view().goals).about?.aim ?? '')] : undefined);
  const card = (icon, title, about, attrs, mine = false) => `<button type="button" class="ver${mine ? ' mine' : ''}" ${attrs}><span class="disc">${icon}</span><span class="grow"><b>${title}</b><small>${mine ? '<em>Your goal</em> · ' : ''}${about}</small></span>${attrs.includes('disabled') ? LOCK : NEXT}</button>`;
  acts.makeit = (b) => {
    const r = recipe(b.dataset.name), name = r && `data-name="${esc(r.name)}"`, goal = aim();
    if (!r) return;
    sheet(`<div class="shut"><h2 class="made">${SPARK}Make it...</h2><button class="btn" data-act="close">Close</button></div><div class="in vers">${Object.entries(GOALS).map(([k, g]) => card(PICTURE[k], g.title, g.about, `data-act="make" data-v="${k}" ${name}`, k === goal)).join('')}${acts.cheaper ? card(COINS, 'Cheaper', 'Costs less, same dish', `data-act="cheaper" ${name}`) : card(COINS, 'Cheaper', 'In development', 'disabled')}</div>`);
  };

  // ---------- one version, line by line ----------

  let draft = null; // { r, goal, items, others: who eat along and may take the same changes, along: whether they do }
  const swapsOf = (who, r) => prefs.swapsBy(who).filter((s) => norm(s.name) === norm(r.name));
  const ownOf = (who, r) => (l) => (l.trim() ? swapsOf(who, r).find((s) => sameLine(s.line, l))?.to ?? '' : '');
  const num = (n) => Math.round(n), sign = (n) => (num(n) > 0 ? '+' : num(n) < 0 ? '−' : '') + Math.abs(num(n));
  const deltas = (v) => [['kcal', ' kcal'], ['protein', ' g protein']].filter(([k]) => num(v[k])).map(([k, t]) => sign(v[k]) + t);

  function sums() { // { was, now } of one serving or piece, or null
    const { r, items } = draft, was = food.of(r), rest = prefs.changes(r).filter((c) => !items.some((s) => sameLine(s.line, c.line)));
    return was.v ? { was: was.v, per: was.per, now: food.withChanges(r, [...rest, ...items.filter((s) => s.on)]).v } : null;
  }
  function totals() {
    const { goal } = draft, { key, unit } = GOALS[goal], s = macros() ? sums() : null;
    if (!s) return '';
    const other = key === 'kcal' ? 'protein' : 'kcal', dial = (cls, v, label) => `<div class="sum-of ${cls}"><span class="round"><b>${num(v[key] ?? 0)}</b></span><small>${label}</small></div>`;
    return `<div class="dials">${dial('old', s.was, 'As written')}${dial('new', s.now, 'With these changes')}</div><p class="muted small">${unit === 'kcal' ? 'kcal' : 'Grams of protein'} ${s.per === 'piece' ? 'each' : 'a serving'}. ${other === 'kcal' ? `Calories go from ${num(s.was.kcal)} to ${num(s.now.kcal)} kcal` : `Protein goes from ${num(s.was.protein ?? 0)} to ${num(s.now.protein ?? 0)} g`}. Estimates.</p>`;
  }
  const chips = (s) => (macros() ? deltas(s.by).map((t) => `<span class="gain">${t}</span>`).join('') : '');
  const row = (s, i) => { const { r } = draft; return `<li class="${s.on ? 'on' : ''}"><span class="old">${show(s.from, r)}</span><span class="new">${TURN}<b>${show(s.now, r)}</b></span>${s.tip ? `<small class="muted">${esc(s.tip)}</small>` : ''}<span class="gains">${chips(s)}</span><button type="button" class="switch" role="switch" aria-checked="${s.on}" data-act="make-on" data-i="${i}" aria-label="Use ${esc(s.now)}"><i></i></button></li>`; };
  const letters = (l) => norm(l).replace(/[\d\W]+/g, '');
  acts.make = (b) => {
    const r = recipe(b.dataset.name), goal = b.dataset.v, me = person.me();
    if (!r || !GOALS[goal] || !me) return;
    const items = version(r, goal, food.list(), ownOf(me, r), (now, line) => prefs.suits(now) || letters(now) === letters(line)); // less of the same is always allowed
    const others = prefs.table().filter((p) => p !== me), on = items.filter((s) => s.saved);
    draft = { r, goal, items, others, along: on.length > 0 && others.every((p) => on.every((s) => ownOf(p, r)(s.line))) };
    const back = `<button type="button" class="btn" data-act="makeit" data-name="${esc(r.name)}">Back</button>`, title = GOALS[goal].title;
    if (!items.length) return sheet(`<div class="shut"><h2>${title}</h2>${back}</div><div class="in stack"><p>${goal === 'lighter' ? 'No swap would make this noticeably lighter and keep it the same dish.' : 'No swap would add noticeably more protein and keep it the same dish.'}</p></div>`);
    sheet(`<div class="shut"><h2>${title}: ${esc(r.name)}</h2>${back}</div><div class="in stack version">${sums() && macros() ? `<section data-make-sum role="status">${totals()}</section>` : ''}
      <section><h3>What changes</h3><ul class="changes">${items.map(row).join('')}</ul></section>
      ${others.length ? `<button type="button" class="switch along" role="switch" aria-checked="${draft.along}" data-act="make-along"><span>Also for ${esc(others.join(' and '))}<small>The shopping list then has the new ingredients</small></span><i></i></button>` : ''}
      <p class="muted small">The recipe itself stays as it is. Read the label of a replacement.</p><div class="foot"><button type="button" class="btn make" data-act="make-save">Save changes</button></div></div>`, '', () => { draft = null; });
  };
  acts['make-on'] = (b) => {
    const s = draft?.items[Number(b.dataset.i)];
    if (!s) return;
    s.on = !s.on; b.setAttribute('aria-checked', s.on); b.closest('li').classList.toggle('on', s.on);
    const at = $('#sheet [data-make-sum]'); if (at) at.innerHTML = totals();
  };
  acts['make-along'] = (b) => { if (!draft) return; draft.along = !draft.along; b.setAttribute('aria-checked', draft.along); };
  acts['make-save'] = () => {
    if (!draft) return;
    const { r, items, others, along } = draft, me = person.me(), ops = [];
    const put = (who, s, to) => { if (norm(ownOf(who, r)(s.line)) !== norm(to)) ops.push({ doc: 'people', do: 'instead', who, name: r.name, line: s.line, to }); };
    for (const s of items) {
      if (s.on || s.saved) put(me, s, s.on ? s.now : '');
      for (const p of others) if (along && s.on) put(p, s, s.now); else if (norm(ownOf(p, r)(s.line)) === norm(s.now) && s.saved) put(p, s, ''); // taken back for who had it from here
    }
    $('#sheet').close();
    if (ops.length) { store.add(...ops); redraw(r); refresh(); }
  };

  // ---------- Add to ----------

  function addHtml(r) {
    const on = list.has(r.name), none = !list.can(r.name), name = `data-name="${esc(r.name)}"`;
    return `<button type="button" class="ver" data-act="planit" ${name}><span class="disc">${DAYS}</span><span class="grow"><b>Meal plan</b><small>Choose a day and a meal</small></span>${NEXT}</button>
      <button type="button" class="ver${on ? ' mine' : ''}" data-act="addto-list" ${name} aria-pressed="${on}"${none ? ' disabled' : ''}><span class="disc">${CART}</span><span class="grow"><b>Groceries</b><small>${none ? 'This recipe has no ingredients' : on ? '<em>On the shopping list</em> · press to take it off' : 'Put the ingredients on the shopping list'}</small></span>${on ? CHECK : PLUS}</button>`;
  }
  acts.addto = (b) => { const r = recipe(b.dataset.name); if (r) sheet(`<div class="shut"><h2>Add to</h2><button class="btn" data-act="close">Close</button></div><div class="in vers" data-addto>${addHtml(r)}</div>`); };
  acts['addto-list'] = (b) => { const r = recipe(b.dataset.name); if (!r) return; acts['shop-recipe'](b); const at = $('#sheet [data-addto]'); if (at) { at.innerHTML = addHtml(r); $('[data-act=addto-list]', at).focus({ preventScroll: true }); } };
  return { buttons };
}
