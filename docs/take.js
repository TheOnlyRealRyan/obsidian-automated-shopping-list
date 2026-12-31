// Import from other profiles, in Add recipe: the recipes of everyone else, to copy into one's own. The other way round from Share, and
// by the same rules: a copy that changes apart, nothing is replaced, and what is there already is not offered again.
import { norm, readRecipe } from './vault.js';
import { bookOf } from './store.js';
import { booksFor, copyFor, plan } from './share.js';
import { svg } from './lean.js';
import { seek } from './seek.js';

const ICON = svg('<circle cx="9" cy="8" r="3.500"/><path d="M2.500 19.500c.7-3.600 3.200-5.500 6.500-5.500 1.500 0 2.800.4 3.900 1.100M18 11v8.500M14.800 16.500L18 19.700l3.200-3.200"/>');
export const takeButton = `<button type="button" class="btn" data-act="take">${ICON}From other profiles</button>`;
const bare = (text) => copyFor(text, '').trim();

// What the others have that `me` does not: { list: [{ id, kind, label, name, text, same }] by name, where two with one `same` are one version, had: how many are left out, labels: whose recipes there are }
export function offers(books, me) {
  const mine = new Set([...books[bookOf(me)].values()].map((r) => bare(r.text))), list = [], labels = [];
  let had = 0;
  for (const { kind, label } of booksFor(me)) {
    if (books[kind]?.size) labels.push({ kind, label });
    for (const [key, r] of books[kind] ?? []) { const same = bare(r.text); if (mine.has(same)) had++; else list.push({ id: `${kind}/${key}`, kind, label, name: r.name, text: r.text, same }); }
  }
  return { list: list.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })), had, labels };
}

// The changes that copy these into the book of `me`. Two with one name get two names
export function copies(picked, books, me) {
  const book = new Map(books[bookOf(me)]), ops = [];
  for (const { name, text, label } of picked) {
    const p = plan(book, name, text, label);
    if (p.has) continue;
    const copy = copyFor(text, label);
    book.set(norm(p.name), { name: p.name, text: copy });
    ops.push({ doc: 'recipe/' + norm(p.name), do: 'new', name: p.name, text: copy });
  }
  return ops;
}

export function taking({ $, esc, store, person, acts, sheet, slim, thumb }) {
  let q = '', from = '', picked = new Set(), said = '', now = {};
  const read = new Map(); // text -> the recipe, as reading them all takes a moment
  const recipe = (o) => { let r = read.get(o.text); if (!r || r.name !== o.name) read.set(o.text, r = readRecipe(o.name, o.text)); return r; };
  const all = () => { const { books } = store.view(); if (now.books !== books) now = { books, ...offers(books, person.me()) }; return now; };
  const shown = () => { const words = norm(q).split(/\s+/).filter(Boolean); const seen = new Set(); return all().list.filter((o) => (from ? o.kind === from : !seen.has(o.same) && seen.add(o.same)) && words.every((w) => norm(o.name + ' ' + recipe(o).ingredients).includes(w))); };
  const count = (n) => `${n} ${n === 1 ? 'recipe' : 'recipes'}`;

  function listHtml() {
    const list = shown(), { labels, had } = all(), book = store.view().books[bookOf(person.me())];
    const rows = list.map((o) => {
      const p = plan(book, o.name, o.text, o.label);
      return `<li><label class="pick"><input type="checkbox" data-take="${esc(o.id)}"${picked.has(o.id) ? ' checked' : ''}>${slim(recipe(o), [p.taken ? `arrives as ${p.name}` : !from && labels.length > 1 && o.label])}</label></li>`;
    }).join('');
    const none = q ? 'No recipe matches your search.' : had ? 'You have all of these already.' : 'The other profiles have no recipes yet.';
    return `${rows ? `<ul class="slim take">${rows}</ul>` : `<p class="muted">${none}</p>`}${rows && had ? `<p class="muted small">${had === 1 ? '1 recipe that you have already is' : `${had} recipes that you have already are`} not shown.</p>` : ''}`;
  }
  const footHtml = () => {
    const list = shown(), on = list.length && list.every((o) => picked.has(o.id)), n = new Set(all().list.filter((o) => picked.has(o.id)).map((o) => o.same)).size;
    return `<p class="muted" role="status">${esc(said)}</p><div class="row"><button type="button" class="btn" data-act="take-all"${list.length ? '' : ' disabled'}>${on ? 'Select none' : 'Select all'}</button><button type="button" class="btn main" data-act="take-add"${n ? '' : ' disabled'}>${n ? `Import ${count(n)}` : 'Import'}</button></div>`;
  };
  const foot = () => { $('#sheet [data-take-foot]').innerHTML = footHtml(); };
  const draw = () => { $('#sheet [data-take-list]').innerHTML = listHtml(); foot(); thumb.paint(); };

  acts.take = () => {
    q = from = said = ''; picked = new Set();
    const { labels } = all();
    const whose = labels.length > 1 ? `<div class="row whose" role="group" aria-label="Whose recipes">${[{ kind: '', label: 'Everyone' }, ...labels].map(({ kind, label }) => `<button type="button" class="chip" data-act="take-from" data-kind="${kind}" aria-pressed="${!kind}">${esc(label)}</button>`).join('')}</div>` : '';
    sheet(`<div class="shut"><h2>Import from other profiles</h2><button class="btn" data-act="close">Close</button></div><div class="in stack">
      <p class="muted">You get a copy of your own${labels.length === 1 ? ` from ${esc(labels[0].label)}` : ''}. What either of you changes later stays in your own version.</p>
      ${seek(`<input type="search" class="field" data-take-search placeholder="Search recipes or ingredients" aria-label="Search recipes or ingredients" autocomplete="off" enterkeyhint="search">`)}${whose}
      <div data-take-list></div><div class="foot" data-take-foot></div></div>`);
    draw();
  };
  acts['take-from'] = (b) => { from = b.dataset.kind; for (const x of b.parentElement.children) x.setAttribute('aria-pressed', x === b); draw(); };
  acts['take-all'] = () => {
    const list = shown(), on = list.every((o) => picked.has(o.id));
    for (const o of list) if (on) picked.delete(o.id); else picked.add(o.id);
    said = ''; draw(); $('#sheet [data-act=take-all]').focus();
  };
  document.addEventListener('input', (e) => { if (e.target.matches('[data-take-search]')) { q = e.target.value; draw(); } });
  document.addEventListener('change', (e) => {
    const id = e.target.dataset?.take;
    if (!id) return;
    if (e.target.checked) picked.add(id); else picked.delete(id);
    said = ''; foot();
  });
  acts['take-add'] = () => {
    const ops = copies(all().list.filter((o) => picked.has(o.id)), store.view().books, person.me());
    if (!ops.length) return;
    store.add(...ops);
    picked = new Set(); said = `${count(ops.length)} added to yours.`;
    draw(); $('#sheet [data-act=close]').focus();
  };
}
