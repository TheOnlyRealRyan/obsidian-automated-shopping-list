// Drinks on the Macros page: a coffee and a tea with one tap, made the way Ryan had the last one, and any other drink from a list.
// The list is what Ryan has: drinks logged before, the drinks in My foods and the recipes tagged as a drink, then common ones from
// everyday.js. A cup is one line of the note, named Coffee or Tea, with its milk and sugar in the details. eating.js has the page.
import { intake, keyOf, read, tidy, times, weighOne } from './intake.js';
import { total } from './tally.js';
import { norm } from './vault.js';

export const DRINKS = 'drinks';
export const CUPS = ['coffee', 'tea'];
export const MILKS = ['full cream milk', 'low fat milk', 'skim milk'];
const WATER = 240, SPOON = 4; // ml of coffee or tea in a cup, and grams of sugar on a level teaspoon
const COMMON = ['Cappuccino', 'Flat white', 'Latte', 'Americano', 'Espresso', 'Iced coffee', 'Rooibos', 'Iced tea', 'Hot chocolate', 'Milo', 'Full cream milk', 'Chocolate milk', 'Milkshake', 'Smoothie', 'Protein shake',
  'Orange juice', 'Apple juice', 'Coke', 'Coke zero', 'Sprite', 'Sprite zero', 'Fanta', 'Cream soda', 'Ginger ale', 'Tonic water', 'Red Bull', 'Monster', 'Energade', 'Powerade',
  'Beer', 'Castle Lite', 'Cider', 'Savanna', 'Red wine', 'White wine', 'Gin and tonic', 'Whisky', 'Brandy', 'Rum', 'Vodka'];
const WORDS = /\b(?:drinks?|cool ?drinks?|coffee|cappuccino|latte|mocha|cocoa|tea|rooibos|juice|smoothie|milkshake|shake|soda|cola|coke|beer|lager|ale|cider|wine)\b/i;

export const LABEL = 'Drink label'; // the source of what was saved with New drink
export const isDrink = (f) => f.liquid || f.source === LABEL || WORDS.test(f.name); // a food of My foods: sold by the ml, saved as a drink, or one by its name, such as a powder

// ---------- a cup of coffee or tea ----------

export const cupText = ({ milk, ml, sugar, volume = WATER }) => [volume !== WATER && `${volume} ml brew`, ml ? `${ml} ml ${milk}` : '', sugar ? `${sugar} tsp sugar` : ''].filter(Boolean).join(', ') || 'black';
export function cupIn(line) { // { kind, milk, ml, sugar } of a line that was logged with the buttons, or null
  const kind = norm(line?.name ?? ''), details = norm(line?.details ?? '');
  const volume = details.match(/^(\d+) ml brew(?:, |$)/), said = details.slice(volume?.[0].length ?? 0);
  if (!CUPS.includes(kind)) return null;
  const m = said.match(/^(\d+(?:\.\d+)?) ml (full cream milk|low fat milk|skim milk)/), s = said.match(/(?:^|, )(\d+(?:\.\d+)?) tsp sugar$/);
  return m || s || said === 'black' || volume ? { kind, ...(volume ? { volume: Number(volume[1]) } : {}), milk: m?.[2] ?? MILKS[0], ml: Number(m?.[1] ?? 0), sugar: Number(s?.[1] ?? 0) } : null;
}
export const cupParts = (kind, cup) => [[kind, cup.volume ?? WATER], [cup.milk, cup.ml * 1.03], ['sugar', cup.sugar * SPOON]].filter(([, g]) => g); // [food, grams]
export function cupLine(kind, cup, { eaten }) {
  const parts = cupParts(kind, cup).map(([name, g]) => times(eaten.get(name), g / 100));
  return { name: kind === 'tea' ? 'Tea' : 'Coffee', details: cupText(cup), ...tidy(total(parts)), est: true };
}
export function lastCup(kind, log, date) { // how the latest one up to that date was made, or null
  let last = null;
  for (const m of log) if (m.date <= date && (!last || m.date >= last.date) && cupIn(m)?.kind === kind) last = m;
  return last && cupIn(last);
}

// Keep the original index so a grouped row still changes just one cup.
export function groupCups(lines) {
  const groups = [], cups = new Map();
  lines.forEach((line, i) => {
    const cup = cupIn(line);
    const key = cup && JSON.stringify([cup, line.kcal, line.protein, line.carbs, line.fat, line.est, line.from, line.slot]);
    if (key && cups.has(key)) { cups.get(key).count++; return; }
    const group = { line, i, count: 1 };
    groups.push(group);
    if (key) cups.set(key, group);
  });
  return groups;
}

// ---------- the list ----------

// { mine, common }: [{ line, note }], each with its usual amount. log: every line of the note, recipes: names of drink recipes
export function drinkList({ log, recipes, ctx }) {
  const plain = { ...ctx, habits: { by: new Map(), whole: new Map() } }, seen = new Set(), mine = [], common = [];
  const lineOf = (x) => ({ name: x.text, details: x.details, ...(x.v ?? { kcal: null }), est: !!x.v && x.est });
  const put = (to, food, line, note) => { const k = keyOf(food); if (k && !seen.has(k)) { seen.add(k); to.push({ line, note }); } };
  const before = log.filter((m) => m.meal === DRINKS && !cupIn(m)).map((m, i) => ({ m, i })).sort((a, b) => (a.m.date === b.m.date ? b.i - a.i : a.m.date < b.m.date ? 1 : -1));
  for (const { m } of before) put(mine, read(m.name).food, m, 'had before');
  for (const f of ctx.mine) if (isDrink(f)) put(mine, f.name, lineOf(weighOne(f.name, { ...plain, mine: [f] })), 'My foods');
  for (const name of recipes) put(mine, name, lineOf(weighOne(name, plain)), 'recipe');
  for (const name of COMMON) { const x = weighOne(name, { ...plain, mine: [] }); if (x.v) put(common, name, lineOf(x), ''); }
  return { mine, common, lineOf };
}
// What fits the search. An amount, or a drink that is not in the list, is read like any food: "500 ml coke"
export function findDrinks(q, { mine, common, lineOf }, ctx) {
  const words = norm(read(q).food).split(/\s+/).filter(Boolean), fits = (x) => words.every((w) => norm(x.line.name).includes(w)), typed = read(q).qty !== null;
  const out = { typed: [], mine: q ? mine.filter(fits) : mine, common: q ? common.filter(fits) : common };
  if (q && (typed || !(out.mine.length + out.common.length))) out.typed = intake(q, ctx).map((x) => ({ line: lineOf(x), note: x.ask === 'macros' ? 'not known yet' : '' }));
  return out;
}

// ---------- on the page ----------

const COFFEE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8h12l-1.500 13h-9zM5 8l1-3h12l1 3zM6.700 13h10.600M7.200 17h9.600"/></svg>'; // a cup to go
const TEA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h14v4a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6zM17 10.500h1.500a2.500 2.500 0 0 1 0 5H16.500M4 22h12M8 3c-1 1 1 2 0 3.500M12 3c-1 1 1 2 0 3.500M10 9v3.500M8.500 12.500h3v3h-3z"/></svg>'; // a teacup with steam and the label of its bag
const GLASS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h11l-1.300 13H5.300zM4.500 13h10M10 8l1.500-6H15"/></svg>'; // a glass with a straw
const NEW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h4v4l2 3v11H7V10l2-3zM7 13h8M19.500 3v6M16.500 6h6"/></svg>'; // a bottle and a plus

export function drinks({ $, esc, cap, acts, forms, shared, sheet, refresh, scan }, { at, log, recipes, ctx, add, change, remove, ask, editFood, head, shut, say, macrosOf, amountOf }) {
  let cup = null, q = '', now = []; // the cup in the sheet, the search, and what the list shows

  function doHtml() {
    const { date } = at(), of = (kind) => { const c = date && lastCup(kind, log(), date); return c ? cupText(c) : 'Set milk and sugar'; };
    const tile = (kind, icon) => `<div class="cup-tile">
      <button type="button" class="fun ${kind}" data-act="cup" data-kind="${kind}" aria-label="Add ${kind}, ${esc(of(kind))}">${icon}<b>Add ${kind}</b><small>${esc(of(kind))}</small></button>
      <button type="button" class="icon cup-edit" data-act="cup-edit" data-kind="${kind}" aria-label="Edit ${kind} amounts" title="Edit ${kind} amounts"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16 12-12a2.83 2.83 0 0 1 4 4L8 20l-5 1zM14 6l4 4"/></svg></button>
    </div>`;
    return `<div class="games drinks">${tile('coffee', COFFEE)}${tile('tea', TEA)}<button type="button" class="fun other" data-act="drinks" aria-label="Add another drink from your list">${GLASS}<b>Add drink</b><small>From your list</small></button><button type="button" class="fun new" data-act="drink-new" aria-label="New drink, from its label">${NEW}<b>New drink</b><small>From its label</small></button></div>`;
  }
  acts['cup-edit'] = acts.cup = (b) => {
    const to = at(), kind = b.dataset.kind, last = lastCup(kind, log(), to.date);
    if (!last || b.dataset.act === 'cup-edit') return cupSheet(last ?? { kind, milk: MILKS[0], ml: 30, sugar: 0 }, to);
    const line = cupLine(kind, last, ctx().lists);
    add(to.date, to.meal, [line]);
  };

  function cupSheet(c, { date, meal, was = null }) {
    cup = { kind: c.kind, date, meal, was };
    sheet(`${head(was ? cap(c.kind) : `How do you take your ${c.kind}?`)}<div class="in"><form data-form="cup" novalidate>
      <div class="four">${was ? '' : '<label><span>Cups</span><input class="field" name="cups" inputmode="numeric" value="1"></label>'}<label><span>${cap(c.kind)} per cup, ml</span><input class="field" name="volume" inputmode="numeric" value="${c.volume ?? WATER}"></label></div>
      <div class="four"><label><span>Milk per cup, ml</span><input class="field" name="ml" inputmode="decimal" autocomplete="off" value="${c.ml}"></label><label><span>Sugar per cup, tsp</span><input class="field" name="sugar" inputmode="decimal" autocomplete="off" value="${c.sugar}"></label></div>
      <label><span>Kind of milk</span><select class="field" name="milk">${MILKS.map((m) => `<option value="${m}"${m === c.milk ? ' selected' : ''}>${cap(m)}</option>`).join('')}</select></label>
      <p class="muted small">The next ${c.kind} you add is made the same way. Use 0 for none.</p><p class="problem" role="alert"></p>
      <div class="row"><button class="btn main">${was ? 'Save' : `Add ${c.kind}`}</button>${was ? '<button type="button" class="btn" data-act="cup-off">Remove</button>' : ''}</div></form></div>`, '', shut());
  }
  forms.cup = (f, d, wrong) => {
    const n = (k) => (d.get(k).trim() ? amountOf(f.elements[k]) : 0), ml = n('ml'), sugar = n('sugar'), { kind, date, meal, was } = cup;
    const count = was ? 1 : n('cups'), volume = n('volume');
    if (!Number.isInteger(count) || count < 1 || count > 99) return wrong('Enter 1 to 99 cups.');
    if (!Number.isInteger(volume) || volume < 1 || volume > 5000) return wrong('Enter the amount per cup in ml, before milk.');
    if (ml === null || ml > 500) return wrong('Type the milk in ml, such as 30.');
    if (sugar === null || sugar > 20) return wrong('Type the sugar in teaspoons, such as 1.5.');
    const line = cupLine(kind, { milk: d.get('milk'), ml, sugar, volume }, ctx().lists);
    if (was) change(date, meal, was, [line]); else add(date, meal, Array(count).fill(line));
    $('#sheet').close();
  };
  acts['cup-off'] = () => { remove(cup); };

  function listHtml() {
    const c = ctx(), found = findDrinks(q.trim(), drinkList({ log: log(), recipes: recipes(), ctx: c }), c);
    now = [...found.typed, ...found.mine, ...found.common];
    const row = (x) => {
      const v = macrosOf(x.line), portion = x.line.details.replace(/ at .*/, '');
      return `<li><button type="button" class="line" data-act="drink" data-i="${now.indexOf(x)}"><span><b>${esc(x.line.name)}</b>${portion ? ` <small>${esc(portion)}</small>` : ''}</span><span class="n">${v ? say(v) : 'Add macros'}</span></button></li>`;
    };
    const part = (title, list) => (list.length ? `<h3>${title}</h3><ul class="list foods">${list.map(row).join('')}</ul>` : '');
    return part('As you typed it', found.typed) + (q ? '' : found.mine.length ? '' : '<p class="muted">Drinks you log or save in My foods show here first.</p>') + part('Your drinks', found.mine) + part('Common drinks', found.common);
  }
  acts.drinks = () => {
    q = '';
    sheet(`${head('Add a drink')}<div class="in drink-list"><form data-form="drink" novalidate><div class="with"><input class="field" type="search" name="drink-search" maxlength="120" autocomplete="off" enterkeyhint="done" aria-label="Search your drinks, or type one with its amount" placeholder="Search, or 500 ml coke">${scan}</div></form><button type="button" class="btn" data-act="drink-new">New drink from a label</button><div data-part="drink-list"></div></div>`, '', shut());
    refresh();
  };
  document.addEventListener('input', (e) => { if (e.target.name === 'drink-search') { q = e.target.value; refresh(); } });
  function pick(x) {
    const to = at();
    add(to.date, to.meal, [x.line]);
    if (x.line.kcal === null) return ask(to.date, to.meal, [{ line: x.line, plate: null }]);
    $('#sheet').close();
  }
  acts.drink = (b) => { const x = now[b.dataset.i]; if (x) pick(x); };
  forms.drink = () => { if (q.trim() && now[0]) pick(now[0]); };
  acts['drink-new'] = (b) => { const { date, meal } = at(), name = b.closest('.drink-list') && q.trim() && !now.some((x) => x.line.kcal !== null) ? cap(read(q).food) : ''; editFood({ name, liquid: true, source: LABEL }, { date, meal }); };
  Object.assign(shared, { 'drink-do': doHtml, 'drink-list': listHtml });

  return { body: '<div data-part="drink-do"></div>', open: (line, to) => { const c = cupIn(line); if (c) cupSheet(c, { ...to, was: line }); return !!c; } };
}
