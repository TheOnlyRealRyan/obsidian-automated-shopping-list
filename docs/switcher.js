// Jump to a recipe, a page or an action by typing part of its name, like Obsidian's quick switcher (Ctrl or Cmd+K).
// Typing an ingredient finds the recipes that use it, and several ingredients the recipes that use them all.
import { norm } from './vault.js';
import { svg } from './lean.js';
import { sendWord } from './week.js';
import { groupLink, groupsBy } from './sidebar.js';
import { covers, itemsIn } from './have.js';
import { seek } from './seek.js';

const plain = (s) => norm(s).normalize('NFD').replace(/\p{M}/gu, '');

export function score(name, query) { // higher is better, 0 is no match
  const n = plain(name), q = plain(query);
  if (!q) return 1;
  if (n === q) return 100;
  if (n.startsWith(q)) return 90 - n.length / 100;
  const words = n.split(/[^\p{L}\p{N}]+/u), parts = q.split(/\s+/);
  if (parts.every((p) => words.some((w) => w.startsWith(p)))) return 70 - n.length / 100;
  if (n.includes(q)) return 50 - n.length / 100;
  let i = 0, gaps = 0, at = -1; // the letters in order, close together, so "bbn" finds "Beef Bourguignon"
  for (const c of q) { i = n.indexOf(c, at + 1); if (i < 0) return 0; if (at >= 0) gaps += i - at - 1; at = i; }
  return gaps <= n.length / 1.5 ? 20 - gaps / 10 : 0;
}

const known = new WeakMap(); // recipe -> [{ name, words }], each ingredient once
function used(r) {
  if (!known.has(r)) known.set(r, [...new Set(r.ingredients.split('\n').filter((l) => l.trim() && !/^#/.test(l)).flatMap(itemsIn))].map((name) => ({ name, words: wordsOf(name) })));
  return known.get(r);
}
const wordsOf = (s) => plain(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const starts = (words, typed) => words.some((w) => w.startsWith(typed) || (typed.length > 3 && w.startsWith(typed.replace(/(?<=o)es$|(?<!s)s$/, '')))); // "lemons" finds lemon

// The ingredients of a recipe that answer what was typed, or null. A comma, "and" or "+" parts ingredients; without one,
// "soy sauce" is looked for as one ingredient first and then word by word. A word may also be in the recipe's name.
export function uses(r, query) { // -> { items, main }; main: the ingredient itself, not something made of it such as its stock
  const items = used(r), name = wordsOf(r.name), asked = plain(query).split(/\s*[,+&]\s*|\s+and\s+/).map(wordsOf).filter((p) => p.length);
  if (!asked.length || asked.flat().join('').length < 2) return null;
  const got = new Set();
  let main = true;
  const take = (parts) => {
    const hits = items.filter((i) => parts.every((p) => starts(i.words, p))), real = hits.filter((i) => covers([parts.join(' ')], i.name));
    if (hits.length) { got.add((real[0] ?? hits[0]).name); main &&= real.length > 0; }
    return hits.length > 0;
  };
  for (const parts of asked) if (!take(parts) && !(parts.length > 1 && parts.every((p) => take([p]) || starts(name, p))) && !parts.every((p) => starts(name, p))) return null;
  return got.size ? { items: [...got], main } : null;
}

// What the box shows for a text: names first, then recipes by ingredient. Names that only have the letters in order come up when nothing else does
export function lookup(items, query) {
  const found = items.map((x) => {
    const n = score(x.name, query), u = x.r && n < 50 - 1 ? uses(x.r, query) : null;
    return u ? { n: u.main ? 40 : 30, x: { ...x, sub: u.items.join(', ') } } : { n, x };
  }).filter((f) => f.n).sort((a, b) => b.n - a.n);
  const sure = found.filter((f) => f.n >= 30);
  return (sure.length ? sure : found.slice(0, 30)).map((f) => f.x);
}

export function switcher({ $, person, esc, recipes, node, link, acts, shared, ideas, sheet, opened }) {
  let items = [], shown = [], at = 0;
  const go = (href) => () => { location.hash = href; };

  function all() {
    const page = (name, href) => ({ name, sub: 'Page', run: go(href) }), action = (name, act) => ({ name, sub: 'Action', act, run: () => acts[act]({ dataset: {} }) });
    const all = [
      page('Meal plan', '#/plan'), page('Recipes', '#/recipes'), page('Shopping list', '#/shopping'), page('In my fridge', '#/have'), ...(person.macros() ? [page('Macros', '#/meals')] : []), page('Analytics', '#/analytics'), page('History', '#/analytics/history'), page('What can I make', '#/have'), page('Recipe check', '#/analytics/check'),
      { name: 'Add recipe', sub: 'Action', run: go('#/new') }, action('Add to meal plan', 'planmeal'), action('Auto suggest', 'offer'), action('Dinner roulette', 'roulette'), action('Reorder dinners', 'reorder'), action(sendWord + ' plan', 'send-plan'), action(sendWord + ' shopping list', 'send-list'), action('Add idea', 'idea-new'), action('Switch profile', 'people'), action('Sync and settings', 'settings'),
      ...recipes().map((r) => ({ name: r.name, r, run: go(link(r.name)) })),
      { name: 'Favourites', sub: 'Group', run: go(groupLink('favourites')) },
      ...['type', 'cuisine', 'tag'].flatMap((by) => groupsBy(recipes(), by).filter((g) => g.key).map((g) => ({ name: g.label, sub: 'Group', run: go(groupLink(g.id)) }))),
      ...ideas().map((i, n) => ({ name: i.name, sub: 'Idea', run: () => acts.idea({ dataset: { n } }) })),
    ];
    return person.guest() ? all.filter((x) => !person.edits(x.act) && !['Add recipe', 'Favourites'].includes(x.r ? '' : x.name)) : all;
  }

  function draw() {
    const q = $('#sheet [data-jump]').value;
    if (q.trim()) shown = lookup(items, q);
    else { const recent = opened(); shown = [...items.filter((x) => x.r && recent.includes(x.name)), ...items.slice(0, 12)]; }
    at = 0;
    $('#sheet .jumps').innerHTML = shown.map((x, i) => `<li role="option" id="jump${i}" data-act="jump" data-i="${i}" aria-selected="${!i}">${x.r ? node(x.r) : '<span></span>'}<span>${esc(x.name)}</span><small>${esc(x.sub ?? '')}</small></li>`).join('');
    $('#sheet .none').hidden = shown.length > 0;
    mark(0);
  }
  function mark(i) {
    at = (i + shown.length) % (shown.length || 1);
    document.querySelectorAll('#sheet [role=option]').forEach((el, n) => { el.ariaSelected = String(n === at); if (n === at) el.scrollIntoView({ block: 'nearest' }); });
    $('#sheet [data-jump]').setAttribute('aria-activedescendant', shown.length ? 'jump' + at : '');
  }
  const run = (i) => { const x = shown[i]; if (!x) return; $('#sheet').close(); x.run(); };

  acts.jump = (b) => run(Number(b.dataset.i));
  acts.switcher = () => {
    items = all(); $('#drawer').close();
    sheet(`<div class="ask find">${seek(`<input type="search" data-jump role="combobox" aria-expanded="true" aria-controls="jumps" aria-autocomplete="list" aria-label="Search recipes, ingredients or pages" placeholder="Search recipes, ingredients or pages" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="go">`)}<button type="button" class="btn" data-act="close" aria-label="Close" title="Close">${svg('<path d="M6 6l12 12M18 6L6 18"/>')}</button></div><ul class="jumps" id="jumps" role="listbox" aria-label="Results"></ul><p class="none muted" hidden>Nothing matches. Try part of a name or an ingredient.</p>`, 'tall jump');
    draw(); $('#sheet [data-jump]').focus();
  };
  document.addEventListener('input', (e) => { if (e.target.dataset.jump !== undefined) draw(); });
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
      if (document.body.classList.contains('out')) return;
      e.preventDefault();
      if ($('#sheet [data-jump]')) $('#sheet').close(); else if (!$('#sheet').open) acts.switcher(); // never over a question or a form
      return;
    }
    if (e.target.dataset?.jump === undefined || e.isComposing) return;
    if (e.key === 'ArrowDown') mark(at + 1); else if (e.key === 'ArrowUp') mark(at - 1); else if (e.key === 'Enter') run(at); else return;
    e.preventDefault();
  });
}
