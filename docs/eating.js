// The Macros page: what someone had for breakfast, lunch, dinner, snacks and to drink (drinks.js), one line for each food. A text such as "2 eggs, 75 g chocolate"
// becomes separate foods (intake.js), each with its working. Dinner starts from the dinner plan; a change there is kept as "My dinner"
// and never touches the plan. Breakfast, lunch and snacks of the meal plan show here too, until their own row says otherwise. My Foods holds what was saved from a label (foodnote.js). meals.js has the notes behind it.
import { complete, habits, intake, keyOf, lists, pieces, potIn, read, servingsIn, servingsText, tidy, times, weighOne } from './intake.js';
import { MACROS, MY_DINNER, countLike, numberOf } from './mealnote.js';
import { SKIPPED, isSkipped } from './goalsums.js';
import { macros as M } from './vault-scripts.js';
import { readFoods } from './foodnote.js';
import { iso, plus, shortDay, spoken } from './dates.js';
import { norm } from './vault.js';
import { total } from './tally.js';
import { macrosOf, say, settle } from './meals.js';
import { SCAN, SCAN_ICON, barcodes, codeOf } from './barcode.js';
import { alike } from './alike.js';
import { DRINKS, LABEL, drinks, groupCups } from './drinks.js';

const SUB = ['breakfast', 'lunch', 'dinner', 'snacks', DRINKS], REPEAT = ['breakfast', 'lunch', 'snacks', DRINKS];
const NONE = { from: '', details: '', cost: null, kcal: null, protein: null, carbs: null, fat: null, est: false };
const SKIP = { ...NONE, name: SKIPPED, kcal: 0, protein: 0, carbs: 0, fat: 0 };
// A line that came from the meal plan and was changed here says so in "From", so that the plan's own does not show beside it. One that was
// taken away stays in the note as skipped, for the same reason
export const PLANNED = 'Meal plan: ';
export const ofPlan = (l) => (l.from?.startsWith(PLANNED) ? l.from.slice(PLANNED.length) : '');
const isGone = (l) => isSkipped(l) && !!ofPlan(l), isOff = (l) => isSkipped(l) && !ofPlan(l); // one planned food left out, or the whole meal
const goneFrom = (name) => ({ ...SKIP, from: PLANNED + name });

// The planned meals that no line stands for yet. A line says which it is, or is the same food logged by hand: "80 g oats" is the planned "Oats"
export function stillPlanned(names, own) {
  if (own.some(isOff)) return [];
  const loose = own.filter((l) => !ofPlan(l)), words = (s) => keyOf(read(s).food).split(' ').filter(Boolean);
  return names.filter((name) => {
    if (own.some((l) => norm(ofPlan(l)) === norm(name))) return false;
    const found = pieces(name).map((p) => loose.find((l) => { const want = words(p), has = pieces(l.name).flatMap(words); return want.length > 0 && want.every((w) => has.includes(w)); }));
    if (!found.length || !found.every(Boolean)) return true;
    for (const l of new Set(found)) loose.splice(loose.indexOf(l), 1); // it stands for one planned meal only
    return false;
  });
}
const labelOf = (meal) => (meal === MY_DINNER ? 'dinner' : meal);
const and = (list) => list.join(', ').replace(/, ([^,]*)$/, ' and $1');
export const mealAt = (now) => { const h = now.getHours() + now.getMinutes() / 60; return h < 10.5 ? 'breakfast' : h < 15 ? 'lunch' : h < 17 ? 'snacks' : 'dinner'; };

export function eating({ prefs, $, esc, cap, store, wide, when, recipes, recipe, food, energy, pages, acts, forms, shared, sheet, toast, refresh, route, all, rows, planned, separate }) {
  const today = () => iso(new Date());
  let day = null, now = null, over = null; // the date in the panel, the meal by the clock, and the { date, meal } that is open in a sheet. whole: opened as a day, and then without a meal it shows all of them
  const kind = () => { const m = route()[1]; return m === 'dinner' || (!SUB.includes(m) && (now ??= mealAt(new Date())) === 'dinner') ? MY_DINNER : SUB.includes(m) ? m : now; };
  const inView = () => { const days = [...new Set(when.days().map((d) => d.date).filter(Boolean))]; if (!days.includes(day)) day = days.includes(today()) ? today() : days[0] ?? null; return days; };
  const at = () => over ?? { date: day, meal: kind() };
  const linesOf = (date, meal) => { const own = rows(date, meal); return meal !== MY_DINNER ? [...fromPlan(date, meal), ...own.filter((l) => !isGone(l))] : own.length ? own : planned(date); };
  function fromPlan(date, meal) { // what the meal plan has for a breakfast, lunch or snack, as lines. `slot`: the planned meal it is from
    return stillPlanned(separate.meals(date, meal), rows(date, meal)).flatMap((name) => {
      const r = recipe(name), p = r && food.portion(r), list = r ? [clean({ name: r.name, ...tidy(p ?? {}), est: !!p && !p.own })] : intake(name, ctx()).map(lineOf);
      return list.map((l) => ({ ...l, from: PLANNED + name, slot: name, planned: date > today() }));
    });
  }
  function had(date, meal) { const list = linesOf(date, meal); return list.length || !rows(date, meal).length ? list : [SKIP]; } // for the sums: a planned meal that was taken away was skipped

  let known = {};
  function ctx() { // what intake.js needs, made once for each change
    const v = store.view();
    if (known.v !== v) {
      const mine = readFoods(v.foods), names = new Set([...recipes().map((r) => norm(r.name)), ...mine.map((f) => norm(f.name))]);
      known = { v, mine, lists: lists(v.macros), habits: habits(all().list.filter((m) => !isSkipped(m)), (s) => names.has(norm(s))), names: recipes().filter((r) => food.portion(r)).map((r) => r.name) };
    }
    return { ...known, recipe: (name) => { const r = recipe(name), p = r && food.portion(r); return r ? { name: r.name, v: p, own: !!p?.own, pot: potOf(r.name) } : null; } };
  }
  function potOf(name) { // the whole dish as it was weighed in the last week, so that a second helping needs only the plate
    const { date } = at(), m = all().list.filter((x) => norm(x.name) === norm(name) && potIn(x.details) && x.date <= date && x.date >= plus(date, -7)).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    if (!m) return null;
    const p = potIn(m.details);
    return { grams: p.grams, servings: (servingsIn(m.details) * p.grams) / p.plate };
  }

  // ---------- changing a meal ----------

  const clean = (l) => ({ ...NONE, ...Object.fromEntries(Object.keys({ name: 1, ...NONE }).filter((k) => l[k] !== undefined).map((k) => [k, l[k]])) });
  const lineOf = (x) => clean({ name: x.text, details: x.details, ...(x.v ?? {}), est: !!x.v && x.est });
  const adding = (date, meal, list, base = [], from = null) => list.map(clean).map((to, i) => { const op = { doc: store.log, do: 'line', date, meal, to, have: countLike(base, to), ...(from === null ? {} : { at: from + i }) }; base.push(to); return op; });
  function add(date, meal, list) {
    const own = rows(date, meal), skip = own.find(isOff), base = own.filter((x) => x !== skip), dinner = meal === MY_DINNER;
    const first = dinner ? (own.length ? [] : linesOf(date, meal)) : skip ? separate.meals(date, meal).map(goneFrom) : []; // what was planned for a skipped meal stays out
    store.add(...(skip ? [{ doc: store.log, do: 'line', date, meal, was: clean(skip), to: null, have: 1 }] : []), ...adding(date, meal, [...first, ...list], base));
  }
  function change(date, meal, was, list) { // puts `list` in the place of one line
    const own = rows(date, meal), i = own.findIndex((x) => countLike([x], was));
    if (was.slot) { // straight from the meal plan: all foods of that planned meal become lines here
      const mates = fromPlan(date, meal).filter((x) => x.slot === was.slot), at = mates.findIndex((x) => x.name === was.name);
      const next = mates.flatMap((x, n) => (n === at ? list : [x])).map((l) => ({ ...l, from: PLANNED + was.slot }));
      return store.add(...adding(date, meal, next.length ? next : [goneFrom(was.slot)], [...own]));
    }
    if (ofPlan(was)) list = list.length ? list.map((l) => ({ ...l, from: was.from })) : own.filter((x) => x.from === was.from).length === 1 ? [goneFrom(ofPlan(was))] : [];
    if (!own.length) { const next = linesOf(date, meal).flatMap((x) => (x.name === was.name ? list : [x])); return store.add(...adding(date, meal, next.length ? next : [SKIP])); }
    if (i < 0) return;
    const [to = own.length === 1 && meal === MY_DINNER && planned(date).length ? SKIP : null, ...more] = list, base = own.filter((x, n) => n !== i);
    if (to) base.push(clean(to));
    store.add({ doc: store.log, do: 'line', date, meal, was: clean(was), to: to && clean(to), have: countLike(own, was) }, ...adding(date, meal, more, base, i + 1));
  }
  const restore = (date, meal, own) => store.add({ doc: store.log, do: 'meal', date, meal, to: null }, ...adding(date, meal, own));

  // ---------- one meal ----------

  const macroText = (v) => ['protein', 'carbs', 'fat'].filter((k) => v[k] !== null && v[k] !== undefined).map((k) => `${Math.round(v[k])} g ${k}`).join(', ');
  const facts = (sub) => {
    const portion = (sub || '').replace(/ at [\d.,]+ kcal per 100 .*/, '');
    return portion ? ` <small class="detail">${esc(portion)}</small>` : '';
  };
  function linesHtml(meal = at().meal, brief = false) { // brief: one of the meals of a whole day, which says once for all of them what a change does
    const { date } = at(), list = date ? linesOf(date, meal) : [], own = rows(date, meal), v = list.map(macrosOf).filter(Boolean), sum = total(v);
    const back = `<button class="link" data-act="eat-plan" data-meal="${meal}">Back to the meal plan</button>`, changed = meal !== MY_DINNER && own.some((l) => ofPlan(l));
    if (!list.length) return `<p class="nothing">${meal === DRINKS ? 'No drinks yet.' : `Nothing yet for ${labelOf(meal)}.`}</p>${changed ? back : ''}`;
    const row = ({ line: l, i, count }) => {
      const m = macrosOf(l), name = esc(l.name), label = count > 1 ? `one of ${count} ${name}` : name;
      const sub = l.details || (recipe(l.name) ? '1 serving' : '');
      const diet = prefs.food(l.name, l.details);
      return `<li${diet.cls ? ` class="${diet.cls.trim()}"` : ''}><button class="line" data-act="eat-line" data-meal="${meal}" data-i="${i}" aria-label="Change ${label}"><span><b>${count > 1 ? `${count}\u00d7 ` : ''}${name}</b>${facts(sub)}${diet.chips}</span><span class="n${m ? '' : ' ask'}">${m ? say({ ...m, kcal: m.kcal * count }) : 'Add macros'}</span></button><button class="icon" data-act="eat-off" data-meal="${meal}" data-i="${i}" aria-label="Remove ${label}" title="Remove ${label}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>${diet.button.replace('data-act="swap"', 'data-act="eat-swap"')}</li>`;
    };
    return `<ul class="eaten">${groupCups(list).map(row).join('')}</ul>
      ${list.length > 1 && v.length ? `<p class="sum"><span>Total${v.length < list.length ? ` of ${v.length} of ${list.length}` : ''}<small>${macroText(sum)}</small></span><b>${say(sum)}</b></p>` : ''}
      ${brief ? (changed || (meal === MY_DINNER && own.length && planned(date).length) ? back : '') : meal !== MY_DINNER ? `${changed ? back : ''}${list.some((l) => l.slot) ? `<p class="muted small">${date > today() ? 'The meal plan counts from the day itself. ' : ''}What you change here does not change the meal plan.</p>` : ''}` : own.length ? (planned(date).length ? back : '') : `<p class="muted small">From the meal plan. ${list.some((l) => l.planned) ? 'It counts from the day itself. ' : ''}What you change here counts only in your macros.</p>`}`;
  }

  const box = () => $('#sheet [data-form=eat]') ?? $('[data-form=eat]');
  const why = (x) => {
    if (x.ask === 'macros') return 'No macros known yet. Add it, then fill them in.';
    if (x.ask === 'amount') return `Say how much, such as 75 g ${x.food}.`;
    if (x.ask === 'pot') return 'Add it, then weigh the whole dish.';
    return [x.kind === 'recipe' ? x.details || '1 serving' : x.kind === 'typed' ? 'as you typed it' : x.kind === 'before' ? `as on ${spoken(x.date)}` : x.details, x.kind === 'mine' && 'from My foods', x.usual && 'your usual amount'].filter(Boolean).join(', ');
  };
  function seeHtml() { // every food in the box, with its working
    const text = box()?.elements.text.value ?? '', items = intake(text, ctx());
    if (drop.open && items.at(-1)?.ask === 'macros' && suggestions().length) items.pop(); // still being typed
    const v = items.filter((x) => x.v).map((x) => ({ ...x.v, own: !x.est }));
    return `${items.length ? `<ul class="eaten see">${items.map((x) => `<li${x.v ? '' : ' class="ask"'}><span><b>${esc(x.text)}</b>${facts(why(x))}${prefs.food(x.kind === 'recipe' ? x.food : x.text).chips}</span><span class="n">${x.v ? `<b>${say({ ...x.v, own: !x.est })}</b>` : ''}</span></li>`).join('')}</ul>` : ''}${v.length > 1 ? `<p class="sum"><span>Together<small>${macroText(total(v))}</small></span><b>${say(total(v))}</b></p>` : ''}`;
  }
  // The suggestions, in a list that drops down while the box is in use. at: the one the arrow keys are on
  const drop = { open: false, at: -1 };
  const suggestions = () => complete(box()?.elements.text.value ?? '', ctx(), at().meal, ctx().names, 8);
  function dropHtml() {
    if (!drop.open) return '';
    return suggestions().map((c, i) => `<li id="eat-${i}" role="option" aria-selected="${i === drop.at}" data-act="eat-pick" data-text="${esc(c.text)}"><span>${esc(c.label)}</span>${c.note ? `<small>${esc(c.note)}</small>` : ''}</li>`).join('');
  }
  const options = () => [...(box()?.querySelectorAll('[role=option]') ?? [])];
  function paint() {
    for (const [part, draw] of [['eat-see', seeHtml], ['eat-drop', dropHtml]]) for (const el of document.querySelectorAll(`[data-part=${part}]`)) { const html = draw(); if (el.was !== html) { el.innerHTML = html; el.was = html; } }
    const input = box()?.elements.text, list = options(), on = list[drop.at];
    if (!input) return;
    input.setAttribute('aria-expanded', String(list.length > 0));
    if (on) { input.setAttribute('aria-activedescendant', on.id); on.scrollIntoView({ block: 'nearest' }); } else input.removeAttribute('aria-activedescendant');
  }
  const show = (open) => {
    const news = open && !drop.open; drop.open = open; drop.at = -1; paint();
    if (news) requestAnimationFrame(() => box()?.querySelector('.drop').scrollIntoView({ block: 'nearest' }));
  };
  function fill(text) { const f = box(); if (!f) return; f.elements.text.value = text; f.elements.text.focus(); show(false); }
  const isBox = (el) => el?.name === 'text' && el.form?.dataset.form === 'eat';
  document.addEventListener('focusin', (e) => { if (isBox(e.target)) show(true); });
  document.addEventListener('focusout', (e) => { if (isBox(e.target)) show(false); });
  document.addEventListener('click', (e) => { if (isBox(e.target) && !drop.open) show(true); });
  document.addEventListener('mousedown', (e) => { if (e.target.closest?.('.drop')) e.preventDefault(); }); // the box keeps its focus, so the list stays until the choice is made
  document.addEventListener('keydown', (e) => {
    if (!isBox(e.target) || e.isComposing) return;
    const list = options(), step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) {
      e.preventDefault();
      if (!list.length) return show(true);
      drop.at = drop.at < 0 && step < 0 ? list.length - 1 : (drop.at + step + list.length + 1) % (list.length + 1); // one place past the end is the box itself
      if (drop.at === list.length) drop.at = -1;
      paint();
    } else if (e.key === 'Enter' && list[drop.at]) { e.preventDefault(); fill(list[drop.at].dataset.text); }
    else if (e.key === 'Escape' && list.length) { e.preventDefault(); show(false); }
  });

  const last = (date, meals) => [...new Set([...all().list.map((m) => m.date), ...separate.mealDates()])].filter((d) => d < date).sort().reverse().find((d) => meals.some((m) => linesOf(d, m).some((l) => !isSkipped(l)))) ?? null;
  const dayName = (d, date) => (d === plus(date, -1) ? (date === today() ? 'yesterday' : 'the day before') : spoken(d));
  function againHtml() {
    const { date, meal } = at();
    if (!date || meal === MY_DINNER || rows(date, meal).length) return '';
    const d = linesOf(date, meal).length ? null : last(date, [meal]);
    return `<div class="row">${d ? `<button class="btn same" data-act="eat-copy" data-date="${d}" data-meals="${meal}"><span>Same as ${esc(dayName(d, date))}<small>${esc(linesOf(d, meal).map((l) => l.name).join(', '))}</small></span></button>` : ''}${date <= today() && meal !== DRINKS ? `<button class="btn" data-act="skipped" data-date="${date}" data-meal="${meal}">I skipped it</button>` : ''}</div>`;
  }
  function wholeHtml() { // the four meals and the total, and the day before to repeat
    const { date } = at(), d = date && last(date, REPEAT), open = d ? REPEAT.filter((m) => !linesOf(date, m).length && linesOf(d, m).some((l) => !isSkipped(l))) : [];
    const list = SUB.map((s) => { const l = date ? linesOf(date, s === 'dinner' ? MY_DINNER : s) : [], v = l.map(macrosOf).filter(Boolean); return { label: cap(s), l, v: v.length ? total(v) : null, gap: l.length > v.length }; }), some = list.filter((x) => x.v);
    const cells = (v) => MACROS.map((k) => `<td>${v && v[k] !== null ? Math.round(v[k]) : ''}</td>`).join('');
    return `<h3>The whole day</h3><div class="scroll"><table class="costs macros"><thead><tr><th scope="col">Meal</th><th scope="col">kcal</th><th scope="col">Protein</th><th scope="col">Carbs</th><th scope="col">Fat</th></tr></thead><tbody>${list.map((x) => `<tr><td>${x.label}<small>${esc(x.l.map((l) => l.name + (l.planned ? ', planned' : '')).join(', ') || 'Nothing yet')}</small></td>${cells(x.v)}</tr>`).join('')}</tbody>${some.length ? `<tfoot><tr><th scope="row">Total</th>${cells(total(some.map((x) => x.v)))}</tr></tfoot>` : ''}</table></div>${list.some((x) => x.gap) ? '<p class="muted small">Foods without macros are not in the total yet.</p>' : ''}${open.length > 1 ? `<button class="btn" data-act="eat-copy" data-date="${d}" data-meals="${open.join()}">Repeat ${open.length === REPEAT.length ? 'all of ' : and(open) + ' of '}${esc(dayName(d, date))}</button>` : ''}`;
  }
  Object.assign(shared, { 'eat-lines': () => linesHtml(), 'eat-day': dayHtml, 'eat-see': seeHtml, 'eat-drop': dropHtml, 'eat-again': againHtml, 'eat-whole': wholeHtml });
  const bodyHtml = (id = 'eat') => (at().meal === DRINKS ? `${sips.body}<div data-part="eat-lines"></div>` : `<div data-part="eat-lines"></div><form data-form="eat" novalidate><div class="search"><label for="${id}-text">Add what you had</label><div class="with"><input class="field" id="${id}-text" name="text" maxlength="300" autocomplete="off" enterkeyhint="done" placeholder="2 eggs, 75 g chocolate" role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="${id}-drop">${SCAN_ICON}<button class="btn main">Add</button></div><div data-part="eat-see" role="status"></div><ul class="drop" id="${id}-drop" role="listbox" aria-label="Suggestions" data-part="eat-drop"></ul></div><p class="problem" role="alert"></p></form>`) + `<div class="again-day" data-part="eat-again"></div><div class="whole" data-part="eat-whole"></div>`;

  document.addEventListener('input', (e) => {
    const f = e.target.closest?.('form');
    if (f?.dataset.form === 'eat') { $('.problem', f).textContent = ''; show(true); }
    if (f?.dataset.form === 'line') {
      open.dirty = true;
      if (MACROS.includes(e.target.name)) open.fixed = true;
      hint(f, e.target.name);
    }
    if (f?.dataset.form === 'food' && e.target.name === 'per') units(f);
    if (f?.dataset.form === 'food' && e.target.name === 'name') { foodAt.fresh = false; $('.problem', f).textContent = ''; showAlike(f); }
    if (e.target.name === 'food-search') { look = e.target.value; refresh(); }
  });
  acts['eat-pick'] = (b) => fill(b.dataset.text);
  forms.eat = (f, d, wrong) => {
    const items = intake(d.get('text'), ctx()), { date, meal } = at();
    if (!items.length) return wrong('Type what you had, such as 2 eggs.');
    add(date, meal, items.map(lineOf));
    f.reset(); show(false);
    ask(date, meal, items.filter((x) => x.ask).map((x) => ({ line: lineOf(x), plate: x.ask === 'pot' ? x.grams : null })));
  };
  function ask(date, meal, list) { // one sheet after the other for the foods that are not known, and only for those
    const [first, ...rest] = list, l = first && rows(date, meal).find((x) => countLike([x], first.line));
    if (l) lineSheet(l, { date, meal, plate: first.plate, then: () => ask(date, meal, rest) });
    else if (rest.length) ask(date, meal, rest);
    else if (over) daySheet();
  }

  const of = (b) => ({ date: at().date, meal: b.dataset.meal });
  acts['eat-line'] = (b) => { const { date, meal } = of(b), l = linesOf(date, meal)[b.dataset.i]; if (l && !sips.open(l, { date, meal })) lineSheet(l, { date, meal }); };
  acts['eat-swap'] = (b) => prefs.openSwap(b.dataset, shut());
  acts['eat-off'] = (b) => {
    const { date, meal } = of(b), own = [...rows(date, meal)], l = linesOf(date, meal)[b.dataset.i];
    if (!l) return;
    if (own.length === 1 && isSkipped(l)) restore(date, meal, []); else change(date, meal, l, []);
    toast(`${l.name} removed.`, ['Undo', () => restore(date, meal, own)], 8000);
  };
  acts['eat-plan'] = (b) => { const { date, meal } = of(b), own = [...rows(date, meal)]; restore(date, meal, meal === MY_DINNER ? [] : own.filter((l) => !ofPlan(l))); toast(`Back to the meal plan for ${labelOf(meal)}.`, ['Undo', () => restore(date, meal, own)], 8000); };
  acts['eat-copy'] = (b) => {
    const { date } = at(), meals = b.dataset.meals.split(',').filter((m) => !linesOf(date, m).length);
    for (const m of meals) add(date, m, linesOf(b.dataset.date, m).filter((l) => !isSkipped(l)).map((l) => (ofPlan(l) ? { ...l, from: '' } : l)));
  };

  // ---------- one line ----------

  let open = null; // { date, meal, was, r, then } of the sheet
  const head = (title) => `<div class="shut"><h2>${esc(title)}</h2><button class="btn" data-act="close">Close</button></div>`;
  function shut(then) { const from = location.hash; return () => { if (location.hash !== from) { over = null; return; } if (then) then(); else if (over) daySheet(); }; }
  const three = (v, s) => `<div class="four">${MACROS.slice(1).map((k) => `<label><span>${cap(k)}, g</span><input class="field" name="${k}" inputmode="decimal" autocomplete="off" value="${v?.[k] ?? ''}" placeholder="${s?.[k] ?? ''}"></label>`).join('')}</div>`;

  function lineSheet(l, { date, meal, plate = null, then = null }) {
    const r = recipe(l.name), p = r && food.portion(r), typed = l.kcal !== null && !l.est;
    open = { date, meal, was: l, r: p ? r : null, then };
    const pot = p && (potIn(l.details) ?? { plate, grams: potOf(r.name)?.grams }), makes = p && (Math.round((potOf(r.name)?.servings ?? (M.yieldOf(r.servings)?.n ?? 1) * r.scale) * 100) / 100), several = !r && pieces(l.name, (s) => !!recipe(s)).length > 1;
    sheet(`${head(l.name)}<div class="in"><p class="muted" style="margin-bottom:14px">${cap(labelOf(meal))}, ${esc(spoken(date))}</p><form data-form="line" novalidate>
      ${p ? `<label><span>Servings</span><input class="field short" name="servings" inputmode="decimal" autocomplete="off" value="${servingsIn(l.details)}"></label>
        <details class="pot"${pot.plate || plate ? ' open' : ''}><summary>Weigh it instead</summary><p class="muted small">Weigh the whole cooked dish without the pot, then your plate of it.</p><div class="four"><label><span>Whole dish, g</span><input class="field" name="pot" inputmode="decimal" autocomplete="off" value="${pot.grams ?? ''}"></label><label><span>Your plate, g</span><input class="field" name="plate" inputmode="decimal" autocomplete="off" value="${pot.plate ?? ''}"></label><label><span>Dish serves</span><input class="field" name="makes" inputmode="decimal" autocomplete="off" value="${makes}"></label></div></details>`
        : `<label><span>What you had</span><input class="field" name="text" maxlength="300" autocomplete="off" value="${esc(l.name)}"></label>`}
      <fieldset><legend>Macros for this amount</legend>${energy.field(typed ? l.kcal : null)}${three(typed ? l : null)}<small class="muted" data-why role="status"></small></fieldset>
      <p class="problem" role="alert"></p><div class="row"><button class="btn main">Save</button>${r || several ? '' : `<button type="button" class="btn" data-act="line-food">${l.kcal === null ? 'Fill in from a label' : 'Keep in My foods'}</button>`}${several && l.name !== SKIPPED ? '<button type="button" class="btn" data-act="line-split">Split into foods</button>' : ''}<button type="button" class="btn" data-act="line-off">Remove</button></div></form></div>`, '', shut(then));
    if (plate) open.dirty = true;
    hint($('[data-form=line]'), plate ? 'plate' : '');
  }
  const amountOf = (i) => { const s = i?.value.trim(); return s && /^\d+([.,]\d+)?$/.test(s) ? numberOf(s) : null; };
  function guessed(f) { // what the line becomes when no macros are typed: { lines, v, why }
    const { was, r } = open;
    if (r) {
      const e = f.elements, p = food.portion(r), n = amountOf(e.servings), pot = amountOf(e.pot), plate = amountOf(e.plate), weighed = pot && plate && Math.abs(n - share(f)) < .006 ? { pot, plate } : null;
      const v = n ? times(p, n) : null;
      return { v, lines: [clean({ ...was, ...v, name: r.name, details: n ? servingsText(n, weighed) : '', est: !p.own })], why: n ? `${n === 1 ? 'One serving' : `${n} servings`} of the recipe${weighed ? `, ${plate} of ${pot} g` : ''}.` : '' };
    }
    const text = f.elements.text.value.trim();
    if (norm(text) === norm(was.name) && was.kcal !== null && was.est) return { v: tidy(was), lines: [clean(was)], why: was.details ? `${cap(was.details)}.` : 'Estimated before. Type over it to change it.' };
    const items = intake(text, ctx()), v = items.length && items.every((x) => x.v) ? tidy(total(items.map((x) => x.v))) : null;
    return { v, lines: items.map(lineOf), why: items.map((x) => (items.length > 1 ? `${x.text}: ` : '') + (x.ask === 'macros' ? 'No macros known. Type them for this amount, or fill in the label per 100 g.' : cap(why(x)))).join(' ') };
  }
  const share = (f) => { const e = f.elements, pot = amountOf(e.pot), plate = amountOf(e.plate), makes = amountOf(e.makes); return pot && plate && makes ? Math.round((plate / pot) * makes * 100) / 100 : null; };
  function hint(f, name) {
    if (['pot', 'plate', 'makes'].includes(name)) { const n = share(f); if (n) f.elements.servings.value = n; }
    const s = guessed(f);
    if (open.dirty && !open.fixed && s.v) for (const k of MACROS) f.elements[k].value = ''; // figures of the old amount make place for those of the new one
    energy.guess(f, s.v?.kcal);
    for (const k of MACROS.slice(1)) f.elements[k].placeholder = s.v?.[k] ?? '';
    $('[data-why]', f).textContent = s.why;
  }
  const typedIn = (f) => ({ kcal: energy.read(f), ...Object.fromEntries(MACROS.slice(1).map((k) => [k, f.elements[k].value])) });
  forms.line = (f, d, wrong) => {
    if (!open.dirty) return $('#sheet').close();
    const { date, meal, was, r } = open, s = guessed(f), typed = typedIn(f), any = Object.values(typed).some((x) => x.trim()), text = r ? r.name : f.elements.text.value.trim();
    if (!text) return wrong('Say what you had, or remove it.');
    if (r) {
      const n = amountOf(f.elements.servings), pot = amountOf(f.elements.pot), plate = amountOf(f.elements.plate);
      if (!n || n > 20) return wrong('Type the servings as a number, such as 1.5.');
      if (pot && plate && plate > pot) return wrong('Your plate cannot weigh more than the whole dish.');
    }
    let list = s.lines;
    if (any) {
      const v = settle(typed, s.v && { ...s.v, est: s.lines.some((l) => l.est) });
      if (v.wrong) return wrong(v.wrong);
      list = [clean({ ...was, name: list.length === 1 ? list[0].name : text, details: list.length === 1 && r ? list[0].details : '', ...v })];
    }
    if (JSON.stringify(list) !== JSON.stringify([clean(was)])) change(date, meal, was, list);
    $('#sheet').close();
  };
  acts['line-off'] = () => remove(open);
  const remove = ({ date, meal, was }) => { const own = [...rows(date, meal)]; change(date, meal, was, []); $('#sheet').close(); toast(`${was.name} removed.`, ['Undo', () => restore(date, meal, own)], 8000); };
  acts['line-split'] = () => {
    const { date, meal, was } = open, own = [...rows(date, meal)], c = ctx(), items = pieces(was.name).map((p) => weighOne(p, { ...c, habits: { ...c.habits, whole: new Map() } })), v = items.filter((x) => x.v).map((x) => x.v);
    change(date, meal, was, items.map(lineOf)); $('#sheet').close();
    toast(`Split into ${items.length} foods${was.kcal !== null && v.length ? `, now ~${total(v).kcal} kcal in place of ${was.kcal}` : ''}.`, ['Undo', () => restore(date, meal, own)], 10000);
  };
  acts['line-food'] = () => {
    const { date, meal, was, then } = open, x = weighOne(was.name, ctx()), n = x.grams, v = was.kcal === null ? null : was;
    editFood({ name: cap(x.food), ...(v ? (n ? times(v, 100 / n) : { ...tidy(v), each: true }) : {}), portion: n, liquid: x.unit === 'ml' || x.unit === 'l' }, { date, meal, grams: n, was, then });
  };

  // ---------- My foods ----------

  const saved = () => ctx().mine;
  const per = (f) => `${Math.round(f.kcal)} kcal ${f.each ? 'each' : `per 100 ${f.liquid ? 'ml' : 'g'}`}`;
  const amounts = (f) => `${per(f)}${f.portion && !f.each ? `, usually ${f.portion} ${f.liquid ? 'ml' : 'g'}` : ''}`;
  const figures = (f) => MACROS.slice(1).filter((k) => f[k] !== null).map((k) => `${f[k]} g ${k}`).join(', ');
  const inList = () => !over && route()[0] === 'meals' && route()[1] === 'foods'; // the page with the list, where nothing is logged
  const unitOf = (f) => (f.each ? 'pieces' : f.liquid ? 'ml' : 'g');
  function logFood(f, had, { date, meal, was }) {
    const x = weighOne(`${had} ${f.each ? '' : unitOf(f) + ' '}${f.name}`, { ...ctx(), mine: [f] }), line = clean({ name: x.text, details: x.details, ...(x.v ?? {}), est: false });
    if (was) change(date, meal, was, [line]); else add(date, meal, [line]);
  }

  // Opens the form of one food. prefill: any of its fields, also only a barcode. With a date and meal it can be logged there as well,
  // in the place of the line `was` if there is one. edit: the saved food that this changes
  let foodAt = null;
  function editFood(prefill = {}, { date = null, meal = null, grams = null, was = null, then = null, edit = null } = {}) {
    const p = { name: '', kcal: null, protein: null, carbs: null, fat: null, portion: null, liquid: false, each: false, barcode: '', source: '', ...prefill }, drink = p.source === LABEL || (meal === DRINKS && !!p.barcode);
    if (drink && !p.source) { p.source = LABEL; p.liquid = true; }
    foodAt = { p, was, date, meal, then, old: edit?.name ?? null, fresh: false, only: false };
    const opts = [['g', '100 g'], ['ml', '100 ml'], ['1', 'One piece']], on = p.each ? '1' : p.liquid ? 'ml' : 'g';
    sheet(`${head(edit ? 'Change a food' : drink ? 'New drink' : 'New food')}<div class="in"><form data-form="food" novalidate>${drink && !edit && !p.barcode ? SCAN : ''}
      <label><span>Name</span><input class="field" name="name" maxlength="80" autocomplete="off" value="${esc(p.name)}" placeholder="${drink ? 'Castle Double Malt' : 'Cadbury Whole Nut'}"></label><div class="alike" data-alike role="status"></div>
      <label><span>Figures on the label are for</span><select class="field" name="per">${opts.map(([v, t]) => `<option value="${v}"${v === on ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
      ${energy.field(p.kcal)}${three(p)}
      <div class="four">${date ? '<label><span>You had, <i data-u></i></span><input class="field" name="had" inputmode="decimal" autocomplete="off" value="' + (p.each ? 1 : grams ?? p.portion ?? '') + '"></label>' : ''}<label><span>Usual portion, <i data-u></i></span><input class="field" name="portion" inputmode="decimal" autocomplete="off" value="${p.portion ?? ''}"></label></div>
      ${p.barcode || p.source ? `<p class="muted small">${esc([p.source, p.barcode && `Barcode ${p.barcode}`].filter(Boolean).join('. '))}</p>` : ''}
      <p class="problem" role="alert"></p><div class="row">${date ? `<button class="btn main">${was ? 'Save and update meal' : 'Add to meal'}</button><button type="button" class="btn grey" data-act="food-only">Just save to My foods</button>` : '<button class="btn main">Save</button>'}${edit && !date ? '<button type="button" class="btn" data-act="food-off">Remove</button>' : ''}</div></form></div>`, '', shut(then));
    const f = $('[data-form=food]'); units(f); showAlike(f);
  }
  function units(f) { const u = f.elements.per.value; for (const [i, el] of [...f.querySelectorAll('i[data-u]')].entries()) el.textContent = u === '1' ? (f.elements.had && !i ? 'pieces' : 'g') : u; }

  // A new food that may be one that is saved already: asked while the name is typed, and again before it is saved
  const alikeTo = (name) => (foodAt.old || foodAt.fresh ? [] : alike(name, saved()));
  function showAlike(f) {
    const list = alikeTo(f.elements.name.value), html = list.length ? `<p><b>Is it ${list.length > 1 ? 'one of these foods' : 'this food'} you already saved?</b></p>${list.map((x) => `<button type="button" class="line" data-act="food-same" data-name="${esc(x.name)}"><span><b>${esc(x.name)}</b><small>${amounts(x)}</small></span><span class="go">Use this</span></button>`).join('')}<button type="button" class="btn" data-act="food-fresh">No, it is a new food</button>` : '';
    const el = $('[data-alike]', f); if (el.innerHTML !== html) el.innerHTML = html;
  }
  acts['food-fresh'] = (b) => { const f = b.form; foodAt.fresh = true; $('.problem', f).textContent = ''; showAlike(f); f.elements.name.focus(); };
  acts['food-same'] = (b) => {
    const f = b.form, food = saved().find((x) => x.name === b.dataset.name), { p, was, date, meal, then } = foodAt, typed = typedIn(f), v = settle(typed, null), unit = f.elements.per.value;
    const news = v.wrong || v.kcal === null ? null : { ...Object.fromEntries(MACROS.map((k) => [k, v[k] ?? food[k]])), liquid: unit === 'ml', each: unit === '1' };
    knownFood(food, { date, meal, was, then, news, barcode: p.barcode, grams: amountOf(f.elements.had) });
  };

  // A food that is saved already, scanned again or picked in place of a new one: log it as it is, or change its details first.
  // news: other figures that were found or typed for it. barcode: one to remember it by
  let knownAt = null;
  function knownFood(food, { date = null, meal = null, was = null, then = null, news = null, barcode = '', grams = null } = {}) {
    const differs = news && (MACROS.some((k) => news[k] !== food[k]) || news.liquid !== food.liquid || news.each !== food.each), code = food.barcode || barcode;
    if (code !== food.barcode) { food = { ...food, barcode: code }; store.add({ doc: 'foods', do: 'food', was: food.name, to: food }); }
    knownAt = { food, date, meal, was, then, news: differs ? news : null };
    sheet(`${head('Already in My foods')}<div class="in"><form data-form="known" novalidate><p><b>${esc(food.name)}</b><br><span class="muted">${esc([amounts(food), figures(food)].filter(Boolean).join('. '))}</span></p>
      ${date ? `<label><span>You had, ${unitOf(food)}</span><input class="field short" name="had" inputmode="decimal" autocomplete="off" value="${food.each ? 1 : grams ?? food.portion ?? ''}"></label>` : ''}
      <p>Do you want to update its details?${differs ? ` The new figures say ${per(news)}.` : ''}</p>
      <p class="problem" role="alert"></p><div class="row">${date ? `<button class="btn main">No, ${was ? 'update the meal' : 'add to meal'}</button>` : '<button type="button" class="btn main" data-act="close">No, keep it</button>'}<button type="button" class="btn grey" data-act="food-update">Yes, update details</button></div></form></div>`, '', shut(then));
  }
  forms.known = (f, d, wrong) => {
    const { food, date } = knownAt, had = amountOf(f.elements.had);
    if (!date) return $('#sheet').close();
    if (!had) return wrong(food.each ? 'Say how many you had.' : 'Say how much you had, such as 75.');
    logFood(food, had, knownAt); $('#sheet').close();
  };
  acts['food-update'] = (b) => { const { food, news, ...to } = knownAt; editFood({ ...food, ...news }, { ...to, grams: amountOf(b.form.elements.had), edit: food }); };

  acts['food-only'] = (b) => { foodAt.only = true; b.form.requestSubmit(); };
  forms.food = (f, d, wrong) => {
    const { p, was, date, meal, old, only } = foodAt, name = String(d.get('name')).trim(), unit = d.get('per'), each = unit === '1', log = date && !only;
    foodAt.only = false;
    if (!name) return wrong('Give the food a name.');
    const v = settle(typedIn(f), null), portion = amountOf(f.elements.portion), had = amountOf(f.elements.had);
    if (v.wrong) return wrong(v.wrong);
    if (v.kcal === null) return wrong('Fill in the energy, or the protein, carbs and fat.');
    if (!each && v.kcal > 902) return wrong(`Nothing has ${v.kcal} kcal per 100 ${unit}. If the label says kJ, choose kJ beside the energy.`);
    if (!each && (v.protein ?? 0) + (v.carbs ?? 0) + (v.fat ?? 0) > 101) return wrong(`Protein, carbs and fat add up to more than 100 g per 100 ${unit}. Check the figures.`);
    if (d.get('portion').trim() && !portion) return wrong('Type the usual portion as a number, such as 75.');
    if (log && !had) return wrong(each ? 'Say how many you had.' : 'Say how much you had, such as 75.');
    if (alikeTo(name).length) { showAlike(f); $('[data-alike]', f).scrollIntoView({ block: 'center' }); return wrong('Say first whether it is the food you already saved, under the name.'); }
    if (saved().some((x) => norm(x.name) === norm(name) && norm(x.name) !== norm(old ?? ''))) return wrong(`My foods already has ${name}. Give this one another name.`);
    const to = { name, kcal: v.kcal, protein: v.protein, carbs: v.carbs, fat: v.fat, portion, liquid: unit === 'ml', each, barcode: p.barcode, source: p.source || 'Label' };
    store.add({ doc: 'foods', do: 'food', was: old, to });
    if (log) logFood(to, had, { date, meal, was });
    $('#sheet').close();
  };
  acts['food-off'] = () => {
    const was = saved().find((f) => f.name === foodAt.old);
    if (!was) return $('#sheet').close();
    store.add({ doc: 'foods', do: 'food', was: was.name, to: null }); $('#sheet').close();
    toast(`${was.name} removed from My foods. What you logged stays.`, ['Undo', () => { store.add({ doc: 'foods', do: 'food', was: null, to: was }); }], 8000);
  };

  // The page with every saved food
  let look = '';
  function foodListHtml() {
    const all = [...saved()].sort((a, b) => a.name.localeCompare(b.name)), q = norm(look), list = all.filter((f) => !q || q.split(/\s+/).every((w) => norm(f.name).includes(w)) || (codeOf(look) && f.barcode === codeOf(look)));
    if (!all.length) return '<p class="muted">Nothing saved yet. Add a food from its label, or scan its barcode.</p>';
    return `<p class="muted small">${q ? `${list.length} of ` : ''}${all.length} food${all.length === 1 ? '' : 's'}. Choose one to change or remove it.</p><ul class="list foods">${list.map((f) => `<li><button class="line" data-act="food-edit" data-name="${esc(f.name)}"><span><b>${esc(f.name)}</b><small>${esc(amounts(f))}</small><small>${esc(figures(f))}</small>${prefs.food(f.name).chips}</span><span class="go">Edit</span></button></li>`).join('')}</ul>`;
  }
  const foodsPage = () => `<div class="pad my-foods"><div class="top"><h1>My foods</h1><a class="btn" href="#/meals">Back to meals</a></div><div class="row"><button class="btn main" data-act="food-new">Add a food</button>${SCAN}</div><input class="field" type="search" name="food-search" aria-label="Search my foods" placeholder="Search" autocomplete="off" value="${esc(look)}"><div data-part="food-list">${foodListHtml()}</div></div>`;
  barcodes({ $, acts, forms, sheet, toast, page: (url) => store.ask('page', { url, nutrition: true }) }, { foods: saved, ingredients: () => [...ctx().lists.raw.values()], editFood, knownFood, at: () => (inList() ? { date: null, meal: null } : at()), shut });
  acts['food-new'] = () => editFood();
  acts['food-edit'] = (b) => { const f = saved().find((x) => x.name === b.dataset.name); if (f) editFood(f, { edit: f }); };

  const sips = drinks({ $, esc, cap, acts, forms, shared, sheet, toast, refresh, scan: SCAN_ICON }, {
    at, ctx, rows, add, change, remove, restore, ask, editFood, head, shut, say, macrosOf, amountOf,
    log: () => all().list, recipes: () => recipes().filter((r) => r.types.includes('drink')).map((r) => r.name),
  });

  // ---------- the page, and one meal in a sheet from elsewhere ----------

  const nav = () => `<nav class="meal-nav" aria-label="Meals">${SUB.map((m) => `<a href="#/meals/${m}"${m === labelOf(kind()) ? ' aria-current="page"' : ''}>${cap(m)}</a>`).join('')}</nav>`;
  function weekHtml() {
    const days = inView(), meal = kind(), label = labelOf(meal);
    return days.map((date) => {
      const l = linesOf(date, meal), known = l.map(macrosOf).filter(Boolean), v = known.length ? total(known) : null;
      return `<li class="day${date === today() ? ' today' : ''}"><button data-act="meal-day" data-date="${date}" aria-pressed="${date === day}"${date === today() ? ' aria-current="date"' : ''}><span class="node${l.length ? '' : ' empty'}"${l.length ? ' style="--c:var(--accent)"' : ''}></span><span class="when">${esc(shortDay({ day: date }))}</span><span class="what${l.length ? '' : ' empty'}">${esc(l.map((x) => x.name).join(', ') || `Add ${label}`)}</span><span class="info">${v ? say(v) + (v.protein === null ? '' : `<small>${Math.round(v.protein)} g protein</small>`) : ''}</span></button></li>`;
    }).join('');
  }
  const panelHtml = () => { inView(); return day ? `<h2>${esc(cap(labelOf(kind())))}, ${esc(spoken(day))}</h2>${bodyHtml()}` : ''; };
  const draw = () => { refresh(); refresh(); }; // the panel first, then what is in it
  const toPanel = (el = $('.eat .panel')) => { if (!wide.matches) el?.scrollIntoView({ block: 'start' }); };
  acts['meal-day'] = (b) => { day = b.dataset.date; draw(); const goals = $('.eat .goals'); if (goals && wide.matches) goals.scrollIntoView({ block: 'nearest' }); else toPanel(goals ?? undefined); }; // the day's goals are in view, on a phone with the meal under them
  function daySheet() {
    const { date, meal, whole } = over, from = location.hash;
    if (meal) sheet(`${head(cap(labelOf(meal)))}<div class="in"><p class="muted">${esc(spoken(date))}</p>${bodyHtml('had')}</div>`, '', () => { if (whole && location.hash === from) openDay(date); else over = null; });
    else sheet(`${head(cap(spoken(date)))}<div class="in"><div class="row other-days"><button class="btn" data-act="eat-step" data-n="-1">Day before</button><button class="btn" data-act="eat-step" data-n="1"${date < today() ? '' : ' disabled'}>Day after</button></div><div data-part="eat-day"></div></div>`, '', () => { over = null; });
    refresh();
  }
  // A whole day in a sheet, for Analytics: every meal with its foods to change, and a button that opens one meal to add to it
  const openDay = (date) => { over = { date, meal: null, whole: true }; daySheet(); };
  const mealOf = (s) => (s === 'dinner' ? MY_DINNER : s);
  const sumOn = (date) => { const v = SUB.flatMap((s) => linesOf(date, mealOf(s))).map(macrosOf).filter(Boolean); return v.length ? total(v) : null; };
  function dayHtml() {
    const { date } = at(), sum = sumOn(date);
    return `<p class="day-sum">${sum ? `<b>${say(sum)}</b> <span class="muted">${macroText(sum)}</span>` : '<span class="muted">Nothing with macros yet.</span>'}</p>${SUB.map((s) => `<section class="of-day"><header><h3>${cap(s)}</h3><button class="btn" data-act="eat-more" data-meal="${mealOf(s)}" aria-label="Add to ${s}">Add</button></header>${linesHtml(mealOf(s), true)}</section>`).join('')}<p class="muted small">What you change here counts only in your macros. The meal plan stays as it is.</p>`;
  }
  acts['eat-more'] = (b) => { over = { ...over, meal: b.dataset.meal }; daySheet(); };
  acts['eat-step'] = (b) => { openDay(plus(over.date, Number(b.dataset.n))); };
  function openMeal({ date, meal }) { // on the page when that week is in view there, else in a sheet
    if (route()[0] !== 'meals' || !inView().includes(date)) { over = { date, meal }; return daySheet(); }
    day = date;
    const to = `#/meals/${labelOf(meal)}`;
    if (location.hash === to) { draw(); toPanel(); } else { location.hash = to; setTimeout(toPanel, 60); }
  }
  let left = 0;
  document.addEventListener('visibilitychange', () => { // back after more than an hour: today, and the meal of this time
    if (document.visibilityState === 'hidden') { left = Date.now(); return; }
    if (!left || Date.now() - left < 3600000 || route()[0] !== 'meals' || $('#sheet').open || box()?.elements.text.value) return;
    if (/^#\/meals\/?$/.test(location.hash)) dispatchEvent(new Event('hashchange')); else location.hash = '#/meals';
  });

  pages.meals = {
    title: 'Macros',
    html: () => {
      if (route()[1] === 'foods') return foodsPage();
      if (!SUB.includes(route()[1])) { now = mealAt(new Date()); day = today(); }
      return `<div class="plan eat"><section class="week head"><div class="top"><h1>Macros</h1><div class="row"><a class="btn" href="#/meals/foods">My foods</a><button class="btn" data-act="weight">Log weight</button><a class="icon" href="#/analytics/macros" title="Charts" aria-label="Charts"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h16M7 16v-5M12 16V5M17 16v-8"/></svg></a></div></div><div data-part="rings"></div>${nav()}</section><section class="panel" aria-label="${cap(labelOf(kind()))}"><div class="inner meal" data-part="meal-day">${panelHtml()}</div></section><section class="week rest"><div class="weeks" data-part="weeks">${when.nav()}</div><ol data-part="meal-week">${weekHtml()}</ol>${kind() === MY_DINNER ? '<div data-part="fits"></div>' : ''}<p class="muted only">Only on your profile.</p></section></div>`;
    },
    after: draw,
    parts: { 'food-list': foodListHtml, weeks: () => when.nav(), 'meal-week': weekHtml, 'meal-day': panelHtml },
  };

  const shown = () => { inView(); return day ?? today(); }; // the day that the Macros page is on
  return { openMeal, openDay, shown, sumOn, had, editFood, foods: saved, intake: (text) => intake(text, ctx()) };
}
