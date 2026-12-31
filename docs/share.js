// Sharing a recipe. Ryan and Micaela have one book of recipes, Abby and Leandre each have their own. Who a recipe is shared with gets
// a copy in their own book, so a change that one of them makes later never reaches the other. Nothing that somebody has is replaced.
import { FAVOURITE, getProp, norm, setProp, setTag } from './vault.js';
import { MATCHERS, MEMBERS } from './people.js';
import { bookOf } from './store.js';
import { CHECK, svg } from './lean.js';

const ICON = svg('<circle cx="17.500" cy="5.500" r="2.500"/><circle cx="6.500" cy="12" r="2.500"/><circle cx="17.500" cy="18.500" r="2.500"/><path d="M8.700 10.700l6.600-3.900M8.700 13.300l6.600 3.900"/>');
const FROM = 'shared by';

// The note as somebody else gets it: without what was about the one who shares it
export function copyFor(text, from) {
  text = setTag(text, FAVOURITE, false);
  if (getProp(text, 'last made')) text = setProp(text, 'last made', '');
  return setProp(setProp(text, 'scale', undefined), FROM, from);
}
export const sameRecipe = (a, b) => copyFor(a, '').trim() === copyFor(b, '').trim();

// The books a recipe can go to: [{ kind, label }], without the one of `me`
export const booksFor = (me) => [...new Set(MEMBERS.map(bookOf))].filter((kind) => kind !== bookOf(me)).map((kind) => ({ kind, label: MEMBERS.filter((p) => bookOf(p) === kind).join(' and ') }));
export const ownerOf = (kind) => MEMBERS.filter((p) => bookOf(p) === kind).join(' and ');

// What sharing would do in a book: { has: they have this very version } or { name: what the copy is called there, taken }
export function plan(book, name, text, from) {
  const same = (n) => { const r = book.get(norm(n)); return !!r && sameRecipe(r.text, text); }, other = `${name} from ${from}`;
  if (same(name) || same(other)) return { has: true };
  if (!book.has(norm(name))) return { name, taken: false };
  let free = other;
  for (let n = 2; book.has(norm(free)); n++) { if (same(free)) return { has: true }; free = `${other} ${n}`; }
  return { name: free, taken: true };
}

export function sharing({ $, esc, store, person, recipe, acts, sheet }) {
  const textOf = (name) => store.view().recipes.get(norm(name))?.text;
  const button = (r) => `<button type="button" class="icon" data-act="share" data-name="${esc(r.name)}" aria-label="Share recipe" title="Share with someone">${ICON}</button>`;
  let done = new Set(); // the books it went to since the window opened

  const body = (name) => `<ul class="list share">${booksFor(person.me()).map(({ kind, label }) => {
    const p = plan(store.view().books[kind], name, textOf(name) ?? '', person.me()), both = label === MATCHERS.join(' and ');
    const about = done.has(kind) ? '' : p.has ? `${both ? 'They have' : 'Has'} this recipe already` : p.taken ? `${both ? 'They have' : 'Has'} their own ${name}, so yours arrives as ${p.name}` : '';
    return `<li><span class="grow"><b>${esc(label)}</b>${about ? `<small>${esc(about)}</small>` : ''}</span>${p.has ? (done.has(kind) ? `<span class="sent" role="status">${CHECK}Shared</span>` : '') : `<button type="button" class="btn main" data-act="share-to" data-name="${esc(name)}" data-book="${kind}" aria-label="Share with ${esc(label)}">Share</button>`}</li>`;
  }).join('')}</ul>`;

  acts.share = (b) => {
    const { name } = b.dataset;
    if (!textOf(name)) return;
    done = new Set();
    sheet(`<div class="shut"><h2>Share ${esc(name)}</h2><button class="btn" data-act="close">Close</button></div><div class="in stack"><p class="muted">They get a copy of their own. What either of you changes later stays in your own version.</p><div data-share>${body(name)}</div></div>`);
  };
  acts['share-to'] = (b) => {
    const { name, book } = b.dataset, text = textOf(name), p = text && plan(store.view().books[book], name, text, person.me());
    if (!p || p.has) return;
    store.add({ doc: `${book}/${norm(p.name)}`, do: 'new', name: p.name, text: copyFor(text, person.me()), ours: true });
    done.add(book);
    $('#sheet [data-share]').innerHTML = body(name);
    $('#sheet [data-act=close]').focus();
  };

  // A recipe of someone else that is here only for a meal they share: it can be kept
  const keepButton = (r) => (person.guest() ? '' : `<button type="button" class="btn" data-act="share-keep" data-name="${esc(r.name)}">Save to my recipes</button>`);
  acts['share-keep'] = (b) => {
    const r = recipe(b.dataset.name);
    if (!r?.lent) return;
    store.add({ doc: 'recipe/' + norm(r.name), do: 'new', name: r.name, text: copyFor(r.note, ownerOf(r.lent)) });
  };
  return { button, keepButton };
}
