// Favourites and your own tags. The tags are in the recipe's note, so Obsidian has them too. So are Ryan's favourites; the others' are in the note "Dinner People".
import { FAVOURITE, cleanTag, norm, ownTags } from './vault.js';
import { OWNER } from './people.js';
import { groupLink, groupsBy, isFavourite } from './sidebar.js';

const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/></svg>';

export function tags({ $, esc, store, person, recipes, recipe, acts, forms, sheet, recipeDoc }) {
  const set = (name, tag, on) => store.add({ doc: recipeDoc(name), do: 'tag', tag, on });
  acts.favourite = (b) => { const r = recipe(b.dataset.name); if (!r) return;
    if (person.me() === OWNER) set(r.name, FAVOURITE, !isFavourite(r));
    else store.add({ doc: 'people', do: 'like', who: person.me(), name: r.name, on: !isFavourite(r) });
  };

  function body(name) {
    const r = recipe(name), mine = ownTags(r?.tags ?? []), all = groupsBy(recipes(), 'tag').map((g) => g.label);
    return `${all.length ? `<div class="row" role="group" aria-label="Tags">${all.map((t) => `<button type="button" class="chip" data-act="tag" data-name="${esc(name)}" data-tag="${esc(t)}" aria-pressed="${mine.some((m) => norm(m) === norm(t))}">${esc(t)}</button>`).join('')}</div><p class="muted">Tap a tag to put it on or take it off.</p>` : ''}
      <form data-form="tag" data-name="${esc(name)}"><label><span>New tag</span><input class="field" name="tag" list="known-tags" autocomplete="off" autocapitalize="none" maxlength="60" placeholder="braai-night"></label><datalist id="known-tags">${all.map((t) => `<option value="${esc(t)}">`).join('')}</datalist><p class="problem" role="alert"></p><div><button class="btn main">Add tag</button></div></form>`;
  }
  const draw = (name) => { const el = $('#sheet [data-tags]'); if (el) el.innerHTML = body(name); };
  acts.tags = (b) => sheet(`<div class="shut"><h2>Tags on ${esc(b.dataset.name)}</h2><button class="btn" data-act="close">Close</button></div><div class="in stack" data-tags>${body(b.dataset.name)}</div>`);
  acts.tag = (b) => {
    const { name, tag } = b.dataset;
    set(name, tag, b.getAttribute('aria-pressed') !== 'true'); draw(name);
    [...document.querySelectorAll('#sheet [data-tag]')].find((x) => x.dataset.tag === tag)?.focus();
  };
  forms.tag = (f, d, say) => {
    const typed = cleanTag(d.get('tag')), known = groupsBy(recipes(), 'tag').find((g) => g.key === norm(typed));
    if (!typed) return say('A tag needs at least one letter. Spaces turn into dashes.');
    set(f.dataset.name, known?.label ?? typed, true); draw(f.dataset.name); $('#sheet [name=tag]').focus();
  };

  return {
    star: (r) => `<button class="star" data-act="favourite" data-name="${esc(r.name)}" aria-pressed="${isFavourite(r)}" aria-label="Favourite: ${esc(r.name)}">${STAR}</button>`,
    line: (r) => { const mine = ownTags(r.tags); return `${mine.map((t) => `<a href="${esc(groupLink('tag:' + norm(t)))}">${esc(t)}</a>`).join(', ')} <button class="link" style="padding:0${mine.length ? ';margin-left:10px' : ''}" data-act="tags" data-name="${esc(r.name)}">${mine.length ? 'Change tags' : 'Add a tag'}</button>`; },
  };
}
