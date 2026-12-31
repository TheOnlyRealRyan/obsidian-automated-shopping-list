// Everyone's diet, allergies, dislikes and nutrition goal: the questions, asked at the first sign-in and kept under Preferences in the person menu,
// and what the rest of the site shows with the answers. diet.js decides what is in a dish; people.js has the note.
import { norm } from './vault.js';
import { ALLERGENS, DIETS, EMPTY, checkEach, checkLine, checkRecipe, dislikesIn, labels, linesOf, swapped, swapsFor } from './diet.js';
import { MATCHERS, dayOf, eatersOf, readPrefs, readSwaps, sameLine } from './people.js';
import { bodyQuestions } from './body.js';
import { budgetQuestion } from './budget.js';
import { allItems, matching } from './have.js';
import { svg } from './lean.js';
import { lib } from './vault-scripts.js';

const ALERT = svg('<path d="M12 3.500L22 20.500H2zM12 10v4.500M12 17.500v.01"/>'), SWAP = svg('<path d="M4 8.500h14M14.500 5L18 8.500 14.500 12M20 15.500H6M9.500 12L6 15.500 9.500 19"/>');
const TICK = svg('<path d="M5 12.500l4.500 4.500L19 7.500"/>').replace('<svg', '<svg class="tick"'); // a box in each answer, as several can be chosen
const DONE = svg('<path d="M5 12.500l4.500 4.500L19 7.500"/>'), BACK = svg('<path d="M8.500 5L4.500 9l4 4M5 9h9.500a5 5 0 0 1 0 10H10"/>');
const nameOf = (l) => l.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/^[\d¼½¾⅓⅔⅛\s./-]+(?:(?:kg|g|ml|l|tsp|tbsp|cups?)\b)?\s*(?:\([^)]*\)\s*)?/i, '').split(',')[0] || l; // without its amount, which the page shows for other servings
const and = (list) => (list.length > 1 ? list.slice(0, -1).join(', ') + ' and ' + list.at(-1) : list.join(''));

export function preferences({ $, esc, cap, store, person, recipes, recipe, link, acts, forms, sheet, refresh, redraw }) {
  let eat = {}, seen = new WeakMap(), alone = new WeakMap();
  function eaters() { // kept until the note changes, and what was worked out with it
    const text = store.view().people, me = person.me();
    if (eat.text !== text || eat.me !== me) { const all = eatersOf(text, me).filter((p) => p.diet.length || p.allergies.length || p.other.length || p.dislikes.length); eat = { text, me, all, swaps: readSwaps(text), mine: all.filter((p) => p.who === me) }; seen = new WeakMap(); alone = new WeakMap(); }
    return eat;
  }
  const check = (r, mine = false) => { const e = eaters(), kept = mine ? alone : seen; if (!kept.has(r)) kept.set(r, checkEach(r, mine ? e.mine : e.all, (who) => linesFor(r, who), recipe)); return kept.get(r); };

  // ---------- what someone swapped, only for themselves ----------

  const table = () => (MATCHERS.includes(person.me()) ? MATCHERS : [person.me()]); // who eat what this person plans
  const swapOf = (r, l, who) => eaters().swaps.find((s) => s.who === who && norm(s.name) === norm(r.name) && sameLine(s.line, l));
  const linesFor = (r, who) => linesOf(r).map((l) => { const s = l.trim() && swapOf(r, l, who); return s ? swapped(l, s.to) : l; });
  const mineOf = (r) => (person.me() ? linesOf(r).filter((l) => l.trim() && swapOf(r, l, person.me())) : []);
  const changes = (r) => mineOf(r).map((line) => { const { to } = swapOf(r, line, person.me()); return { line, to, now: swapped(line, to) }; });
  // For the shopping list, which is the same for everyone who shares it: replaced once all of them swapped it for the same thing, otherwise a note beside it
  const toBuy = (r) => linesOf(r).map((l) => { const all = l.trim() && person.me() ? table().map((p) => swapOf(r, l, p)) : [null]; return all.every((s) => s && norm(s.to) === norm(all[0].to)) ? swapped(l, all[0].to) : l; });
  const partly = (r) => linesOf(r).flatMap((l, i) => (l.trim() && person.me() && toBuy(r)[i] === l ? table().map((p) => swapOf(r, l, p)).filter(Boolean).map((s) => ({ line: l, who: s.who, to: s.to })) : []));

  // ---------- what a dish has against it, in words ----------

  const whose = (hits, level) => { const names = [...new Set(hits.filter((h) => level === 'dislike' || h.level !== 'dislike').flatMap((h) => h.reasons.filter((x) => (level === 'dislike') === (x.kind === 'dislike'))).map((x) => x.who))]; return names.includes(person.me()) ? '' : and(names); }; // '' when it is about who is signed in
  const has = (word, { has: list, not }) => [list.length && `${word} ${and(list)}`, not.length && (word === 'contains' ? `not ${and(not)}` : `check if ${and(not)}`)].filter(Boolean).join(', ');
  function flagsOf({ hits, level, unknown }, named = true) { // [[level, text]], the worst first
    const sure = has('contains', labels(hits, true)), maybe = has('may contain', labels(hits, false)), not = dislikesIn(hits), who = whose(hits, level), lead = who && named ? `For ${who}: ` : '';
    return [sure && ['no', lead + (lead ? sure : cap(sure))], maybe && ['maybe', sure || !lead ? cap(maybe) : lead + maybe], not.length && ['dislike', `Has ${and(not)}`], unknown && ['maybe', 'Ingredients not known']].filter(Boolean);
  }
  const chips = (flags) => flags.map(([level, text]) => `<span class="flag ${level}">${level === 'dislike' ? '' : ALERT}${esc(text)}</span>`).join('');
  const badge = (r, most = 2) => (r && !r.bare && eaters().all.length ? chips(flagsOf(check(r)).filter(([l], _, all) => l !== 'maybe' || all[0][0] === 'maybe').slice(0, most)) : '');
  const mark = (r) => { const c = r && !r.bare && eaters().all.length ? check(r) : null, text = c && flagsOf(c).map(([, t]) => t).join('. '); return c && ['no', 'maybe'].includes(c.level) ? `<span class="flag only ${c.level}" role="img" title="${esc(text)}" aria-label="${esc(text)}">${ALERT}</span>` : ''; };

  // Of a dinner that is a surprise: only what matters for a diet or an allergy. null: a dish without a recipe
  const warning = (r) => (!eaters().all.some((p) => p.diet.length || p.allergies.length || p.other.length) ? '' : r ? chips(flagsOf(check(r)).filter(([l]) => l !== 'dislike')) : chips([['maybe', 'Ingredients not known']]));

  function banner(r) { // on the recipe's page, above everything
    const mine = mineOf(r).length, done = mine ? `<p class="small">You changed ${mine} ${mine > 1 ? 'ingredients' : 'ingredient'} here. The recipe itself stays the same.</p>` : '', alone = done && `<section class="diet done" role="note">${DONE}<div>${done}</div></section>`;
    if (!eaters().all.length) return alone;
    const c = check(r), { hits, level, unknown } = c, flags = flagsOf(c, false);
    if (!flags.length) return alone;
    const own = !whose(hits, level), warned = level !== 'dislike', title = unknown ? 'This recipe has no ingredients, so it cannot be checked' : level === 'no' ? (own ? 'Not suitable for you' : `Not suitable for ${whose(hits, level)}`) : level === 'maybe' ? 'Check the labels first' : own ? 'Has something you do not like' : `Has something ${whose(hits, level)} does not like`;
    const aside = hits.find((h) => h.i < 0);
    return `<section class="diet ${unknown ? 'maybe' : level}" role="${warned ? 'alert' : 'note'}">${ALERT}<div><h2>${esc(title)}</h2>${unknown ? '' : `<p class="flags">${chips(flags)}</p><p>${esc(cap(and([...new Set(hits.filter((h) => h.i >= 0).flatMap((h) => h.reasons.map((x) => norm(x.food))))])))}${hits.some((h) => h.i >= 0) ? '. Press Swap beside an ingredient for a replacement.' : ''}</p>${aside ? `<p>Only the directions mention ${esc(aside.line)}. ${swapButton(r.name, -1, aside.line)}</p>` : ''}`}${warned ? '<p class="small">This goes by the names of the ingredients. Always read the labels.</p>' : ''}${done}</div></section>`;
  }
  const swapButton = (name, i, what) => `<button type="button" class="swap" data-act="swap" data-name="${esc(name)}" data-i="${i}" aria-label="Swap ${esc(what)}, and why">${SWAP}Swap</button>`;
  const sized = (l, by) => (/^\d/.test(l) && by !== 1 ? lib.scaleLine(l, by) : l); // an amount follows the servings on the page
  const was = (l, now, by) => { const less = norm(nameOf(l)) === norm(nameOf(now)); return less ? `Changed, was ${esc(sized(l, by).split(',')[0])}` : `Swapped, was ${esc(nameOf(l))}`; };
  // One ingredient of a recipe: the class for its line, and the button after it
  function line(r, i) { // { text: as this person has it, cls, extra: what goes behind it }
    const l = linesOf(r)[i], me = person.me(), own = me && swapOf(r, l, me), others = me ? table().filter((p) => p !== me).map((p) => swapOf(r, l, p)).filter(Boolean) : [];
    const h = eaters().all.length ? check(r).hits.find((x) => x.i === i) : null;
    const under = [own && `<small class="was">${was(l, swapped(l, own.to), r.scale)}</small>`, ...others.filter((s) => norm(s.to) !== norm(own?.to ?? '')).map((s) => `<small class="was">${esc(s.who)} has ${esc(sized(s.to, r.scale))}</small>`)].filter(Boolean).join('');
    const buttons = (h ? swapButton(r.name, i, h.reasons[0].food) : '') + (own ? `<button type="button" class="swap back" data-act="swap-back" data-name="${esc(r.name)}" data-i="${i}" aria-label="Undo the swap, back to ${esc(l)}">${BACK}Undo</button>` : '');
    return { text: own ? swapped(l, own.to) : l, cls: h ? ` class="hit ${h.level}"` : own ? ' class="hit swapped"' : others.length ? ' class="noted"' : '', under, buttons };
  }

  // ---------- the food of the Macros page, which is only for who eats it ----------

  const checkFood = (text) => { const h = eaters().mine.length ? checkLine(text, eaters().mine) : null; return { hits: h ? [{ i: 0, ...h }] : [], level: h?.level ?? '', unknown: false }; };
  function food(name, details = '') { // { cls, chips, button } of a line there
    if (!eaters().mine.length) return { cls: '', chips: '', button: '' };
    const r = recipe(name), text = r ? '' : [name, details].filter(Boolean).join(', '), c = r ? check(r, true) : checkFood(text);
    return { cls: c.level ? ` hit ${c.level}` : '', chips: chips(flagsOf(c)), button: c.hits.length ? `<button type="button" class="swap" data-act="swap" data-mine="yes" ${r ? `data-name="${esc(r.name)}"` : `data-food="${esc(text)}"`} aria-label="Swap ${esc(name)}, and why">${SWAP}Swap</button>` : '' };
  }

  // ---------- Swap: why it is marked, and what to use in its place ----------

  function why(x) {
    const me = x.who === person.me(), who = me ? 'You' : x.who, [diet, thing] = x.label.split('|');
    const said = x.kind === 'allergy' ? `${who} ${me ? 'are' : 'is'} allergic to ${x.label}.` : x.kind === 'diet' ? `${who} ${me ? 'eat' : 'eats'} ${{ 'no red meat': 'no red meat', 'no pork': 'no pork', 'no alcohol': 'nothing with alcohol' }[diet] ?? diet}, and this ${x.sure ? 'has' : 'may have'} ${thing}.` : `${who} ${me ? 'do' : 'does'} not like ${x.label}.`;
    return `${said} ${x.why || (x.kind === 'allergy' && norm(x.food) !== norm(x.label) ? `${cap(norm(x.food))} ${x.sure ? 'contains' : 'may contain'} ${x.label}.` : '')}`.trim();
  }
  const hitHtml = (h, title, all, r) => { const use = swapsFor(h, all), can = r && h.i >= 0 && person.me(); return `<section class="stack">${title ? `<h3>${esc(title)}</h3>` : ''}<ul class="because">${[...new Set(h.reasons.map(why))].map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
    <div class="use"><h3>Use instead</h3>${!use.length ? '<p>No good replacement is known. Leave it out, or choose another dish.</p>' : can ? `<div class="picks">${use.map((s) => `<button type="button" class="btn" data-act="swap-pick" data-name="${esc(r.name)}" data-i="${h.i}" data-to="${esc(s)}">${esc(cap(s))}</button>`).join('')}</div>` : `<ul>${use.map((s) => `<li>${esc(cap(s))}</li>`).join('')}</ul>`}
    ${can ? `<form data-form="swap" class="with" data-name="${esc(r.name)}" data-i="${h.i}"><input class="field" name="to" maxlength="60" autocomplete="off" autocapitalize="none" enterkeyhint="done" aria-label="Something else" placeholder="Something else"><button class="btn">Use this</button></form>` : ''}</div></section>`; };
  function openSwap({ name, i, food: text, mine }, then = null) {
    const r = name && recipe(name), e = eaters(), all = mine ? e.mine : e.all, c = r ? check(r, !!mine) : checkFood(text ?? ''), list = i === undefined ? c.hits : c.hits.filter((h) => h.i === Number(i));
    if (!list.length) return;
    const plain = (h) => cap(norm(h.reasons[0].food)), one = list.length === 1, warned = list.some((h) => h.level !== 'dislike');
    sheet(`<div class="shut"><h2>Swap ${esc(one ? norm(list[0].reasons[0].food) : r?.name ?? text)}</h2><button class="btn" data-act="close">Close</button></div><div class="in stack swaps">${list.map((h) => hitHtml(h, one ? '' : plain(h), all, r)).join('')}${r ? '<p class="muted small">Only for you. The recipe stays the same for everyone else.</p>' : ''}${warned ? '<p class="muted small">Same amount unless it says otherwise. Read the label of the replacement too.</p>' : ''}${r && mine ? `<a class="btn" href="${esc(link(r.name))}">Open the recipe</a>` : ''}</div>`, '', then);
  }
  acts.swap = (b) => openSwap(b.dataset);
  const setSwap = ({ name, i }, to) => { // the recipe page follows by itself, the list in Cooking is drawn here
    const r = recipe(name), l = r && linesOf(r)[i];
    if (!l || !person.me()) return;
    store.add({ doc: 'people', do: 'instead', who: person.me(), name: r.name, line: l, to }); redraw(r); refresh();
  };
  acts['swap-pick'] = (b) => { const { name, i, to } = b.dataset; $('#sheet').close(); setSwap({ name, i }, to); };
  acts['swap-back'] = (b) => setSwap(b.dataset, '');
  forms.swap = (f) => { const to = f.elements.to.value.trim(); if (!to) return f.elements.to.focus(); const { name, i } = f.dataset; $('#sheet').close(); setSwap({ name, i }, to); };

  // ---------- the questions ----------

  const ASK = [
    ['diet', 'Do you follow a diet?', 'Choose as many as you like, such as Halal and No alcohol.', 'No diet', DIETS],
    ['allergies', 'Are you allergic or intolerant to anything?', 'Choose as many as you need. Recipes with these are marked clearly and never suggested.', 'No allergies', ALLERGENS],
    ['dislikes', 'Which ingredients do you not like?', 'Auto suggest picks dinners with these less often, but does not leave them out.', 'I like everything', []],
  ];
  const body = bodyQuestions({ $, esc, store, person, press: (...a) => choice(...a) }); // the questions about nutrition, behind these three
  const money = budgetQuestion({ $, store, person }); // only under Preferences, never asked at the sign-in
  const choice = (k, v, on, label, note = '') => `<button type="button" class="chip one" data-act="body" data-k="${k}" data-v="${esc(v)}" aria-pressed="${on}">${TICK}<span>${esc(label)}${note ? `<small>${esc(note)}</small>` : ''}</span></button>`;
  let form = null; // { step: null for all questions at once, else its key, steps: the keys to ask, diet, allergies, other, dislikes, none: Set of the questions answered with nothing }
  const answered = (k) => form.none.has(k) || form[k].length > 0 || (k === 'allergies' && form.other.length > 0);
  const boxOf = (k) => (k === 'allergies' ? 'other' : k); // where typed answers of a question go
  function question([k, title, hint, none, options]) {
    const typed = boxOf(k), press = (act, v, on, label, note = '') => `<button type="button" class="chip" data-act="${act}" data-k="${k}" data-v="${esc(v)}" aria-pressed="${on}">${TICK}${esc(label)}${note ? `<small>${esc(note)}</small>` : ''}</button>`;
    const box = k === 'diet' ? '' : `<div class="with"><input class="field" data-pref="${typed}" list="pref-${typed}" maxlength="60" autocomplete="off" autocapitalize="none" enterkeyhint="done" aria-label="${k === 'dislikes' ? 'Ingredient you do not like' : 'Another allergy'}" placeholder="${k === 'dislikes' ? 'Mushrooms, olives...' : 'Another allergy, such as kiwi'}"><button type="button" class="btn" data-act="pref-add" data-k="${k}">Add</button></div><datalist id="pref-${typed}"></datalist>`;
    const own = k === 'diet' ? '' : form[typed].map((v) => `<button type="button" class="chip" data-act="pref-off" data-k="${typed}" data-v="${esc(v)}" aria-pressed="true" aria-label="Take off ${esc(v)}">${esc(cap(v))}<span aria-hidden="true">×</span></button>`).join('');
    return `<section class="query" data-ask="${k}"><h3 id="ask-${k}">${title}</h3><p class="muted">${hint}</p><div class="row" role="group" aria-labelledby="ask-${k}">${options.map(([v, label, note]) => press('pref', v, form[k].includes(v), label, k === 'allergies' ? note : '')).join('')}${own}${press('pref-none', '', form.none.has(k), none)}</div>${box}<p class="problem" role="alert"></p></section>`;
  }
  const steps = () => [...form.steps, ...body.steps()]; // the next ones follow from the answer about nutrition
  const asks = (k) => (ASK.some(([x]) => x === k) ? question(ASK.find(([x]) => x === k)) : body.html(k));
  function draw() {
    const { step } = form, at = $('#sheet [data-prefs]'), key = document.activeElement?.dataset?.act && JSON.stringify(document.activeElement.dataset);
    if (!at) return;
    money.take();
    const all = steps(), i = all.indexOf(step), last = i === all.length - 1;
    at.innerHTML = step === null ? `${all.map(asks).join('')}${money.html()}<div class="row turn"><button type="button" class="btn main" data-act="pref-save">Save</button></div>`
      : `${all.length > 1 ? `<p class="muted">Question ${i + 1} of ${all.length}</p><progress max="${all.length}" value="${i + 1}" aria-hidden="true"></progress>` : ''}${asks(step)}<div class="row turn">${i ? '<button type="button" class="btn" data-act="pref-back">Back</button>' : ''}<button type="button" class="btn main" data-act="${last ? 'pref-save' : 'pref-next'}">${last ? 'Save' : 'Next'}</button></div>`;
    if (step !== null) $('#sheet h2').textContent = ASK.some(([k]) => k === step) ? `What do you eat, ${person.me()}?` : `Your nutrition, ${person.me()}`;
    if (key) [...at.querySelectorAll('[data-act]')].find((x) => JSON.stringify(x.dataset) === key)?.focus({ preventScroll: true });
  }
  function open(first, to = '') { // first: one at a time, and only what this person was not asked yet
    const was = readPrefs(store.view().people, person.me()), p = was ?? EMPTY, keys = ASK.map(([k]) => k);
    form = { step: null, steps: first && was ? [] : keys, diet: [...p.diet], allergies: [...p.allergies], other: [...p.other], dislikes: [...p.dislikes], none: new Set(was ? keys.filter((k) => !p[k].length && !(k === 'allergies' && p.other.length)) : []) };
    body.start(first); money.start();
    if (first) form.step = steps()[0];
    sheet(`<div class="shut"><h2>${!first ? 'Preferences' : was ? `Your nutrition, ${esc(person.me())}` : `What do you eat, ${esc(person.me())}?`}</h2><button class="btn" data-act="close">${first ? 'Later' : 'Close'}</button></div><div class="in stack prefs" data-prefs></div>`, first ? '' : 'tall', () => { form = null; });
    draw();
    if (to) $(`#sheet [data-ask="${to}"]`)?.scrollIntoView({ block: 'start' });
  }
  const set = (k, v, on) => { form[k] = on ? [...form[k].filter((x) => norm(x) !== norm(v)), v] : form[k].filter((x) => norm(x) !== norm(v)); };
  function take(k) { // what is in the box of a question joins the answers. A diet or an allergy from the list is ticked there
    const typed = boxOf(k), input = $(`#sheet [data-pref="${typed}"]`), all = (input?.value ?? '').split(/[,;]/).map((s) => norm(s.replace(/[[\]]/g, ''))).filter(Boolean);
    for (const v of all) { const listed = k === 'allergies' && ALLERGENS.find(([key, label]) => [key, norm(label)].includes(v)); if (listed) set('allergies', listed[0], true); else set(typed, v, true); }
    if (all.length) form.none.delete(k);
    return all.length > 0;
  }
  function complete(k) { // true when a question has an answer, else it says so there
    take(k);
    if (answered(k)) return true;
    draw();
    const at = $(`#sheet [data-ask="${k}"]`); $('.problem', at).textContent = `Choose at least one, or “${ASK.find(([x]) => x === k)[3]}”.`; at.scrollIntoView({ block: 'nearest' });
    return false;
  }
  // An answer to any of the questions, wherever it is kept: true when it is complete, else it says so there
  const done = (k) => (ASK.some(([x]) => x === k) ? complete(k) : body.complete(k));
  const go = (by) => { const all = steps(); form.step = all[all.indexOf(form.step) + by]; draw(); $('#sheet').scrollTop = 0; };
  acts.prefs = (b) => open(false, b?.dataset?.at);
  acts.body = (b) => { body.choose(b.dataset.k, b.dataset.v); if (form.step === null) form.steps.forEach(take); draw(); };
  acts.pref = (b) => { const { k, v } = b.dataset; take(k); set(k, v, !form[k].includes(v)); form.none.delete(k); draw(); };
  acts['pref-none'] = (b) => { const { k } = b.dataset, on = !form.none.has(k); if (on) { form.none.add(k); form[k] = []; form[boxOf(k)] = []; } else form.none.delete(k); draw(); };
  acts['pref-add'] = (b) => { const { k } = b.dataset; take(k); draw(); $(`#sheet [data-pref="${boxOf(k)}"]`)?.focus(); };
  acts['pref-off'] = (b) => { set(b.dataset.k, b.dataset.v, false); draw(); };
  const keepFood = () => {
    const { diet, allergies, other, dislikes } = form;
    store.add({ doc: 'people', do: 'prefs', who: person.me(), prefs: { diet, allergies: ALLERGENS.map(([k]) => k).filter((k) => allergies.includes(k)), other, dislikes }, at: dayOf(new Date()) });
  };
  acts['pref-back'] = () => { if (ASK.some(([k]) => k === form.step)) take(form.step); go(-1); };
  acts['pref-next'] = () => { const { step } = form; if (!done(step)) return; if (step === ASK.at(-1)[0]) keepFood(); go(1); }; // kept from here on, also for who stops at the questions about nutrition
  acts['pref-save'] = () => {
    const { step } = form, all = step === null ? steps() : [step];
    if (step === null) form.steps.forEach(take);
    if (!all.every(done) || (step === null && !money.complete())) return;
    if (step === null) { keepFood(); money.save(); }
    body.save(); $('#sheet').close(); refresh();
  };
  document.addEventListener('input', (e) => { // ingredients the recipes use, as they are typed
    const k = e.target.dataset?.pref, q = e.target.value;
    if (!k) return;
    $(`#pref-${k}`).innerHTML = q.trim().length < 2 ? '' : matching(allItems(recipes()), q).slice(0, 8).map((i) => `<option value="${esc(i.name)}">`).join('');
  });
  document.addEventListener('keydown', (e) => { const k = e.target.dataset?.pref; if (k && e.key === 'Enter' && !e.isComposing) { e.preventDefault(); acts['pref-add']({ dataset: { k: k === 'other' ? 'allergies' : k } }); } });

  let later = false; // closed without an answer: asked again the next time the site opens
  function begin() { // once the notes are as Drive has them, so that nobody is asked twice
    if (later || !person.me() || !store.s.synced || $('dialog[open]')) return;
    later = true;
    if (!readPrefs(store.view().people, person.me()) || body.open()) open(true);
  }

  // The filter "Without" of the recipe lists: a dish that has one of the allergens goes, one that may have it stays and says so
  let without = { key: '', kept: new WeakMap() };
  function freeOf(r, list) {
    const key = list.join(' '); if (without.key !== key) without = { key, kept: new WeakMap() };
    if (!without.kept.has(r)) without.kept.set(r, checkRecipe(r, [{ who: '', ...EMPTY, allergies: list }], recipe));
    return without.kept.get(r);
  }
  const without_ = (r, list) => !list.length || freeOf(r, list).level !== 'no';
  function doubt(r, list) { // the badge for what is not certain, unless the person's own says it already
    if (!list.length) return '';
    const own = badge(r), c = freeOf(r, list), maybe = labels(c.hits, false).has.filter((l) => !own.includes(l));
    return c.unknown ? (own ? '' : chips([['maybe', 'Ingredients not known']])) : maybe.length ? chips([['maybe', `May contain ${and(maybe)}`]]) : '';
  }
  let found = { of: null, list: [] };
  const allergens = () => { const all = recipes(), of = all.map((r) => r.name + r.ingredients.length).join(); if (found.of !== of) found = { of, list: ALLERGENS.filter(([k]) => all.some((r) => freeOf(r, [k]).level)) }; return found.list; }; // those that some recipe has

  // For Auto suggest, the roulette and the swipe cards: never a dinner that someone cannot have
  const fits = (r) => !eaters().all.length || check(r).level !== 'no';
  const about = (r) => { const c = eaters().all.length ? check(r) : { hits: [] }; const l = labels(c.hits, false); return { dislikes: dislikesIn(c.hits), maybe: [...l.has, ...l.not] }; };
  return { toBuy, partly, changes, table, swapsBy: (who) => eaters().swaps.filter((s) => s.who === who), suits: (text) => !eaters().all.length || !checkLine(text, eaters().all), without: without_, doubt, allergens, allergen: (k) => ALLERGENS.find(([x]) => x === k)?.[1] ?? k, badge, mark, warning, banner, line, food, openSwap, begin, fits, about, any: () => eaters().all.length > 0, dislikes: () => eaters().all.some((p) => p.dislikes.length) };
}
