// Dishes to try that have no recipe yet: the list under "To try" in the note "Dinner ideas".
import { cleanName, norm, readIdeas, writeIdea } from './vault.js';

export function ideas({ $, esc, store, plan, planDay, recipe, node, fullDay, acts, forms, sheet, toast }) {
  let was = null, list = [];
  const all = () => { const t = store.view().ideas; if (t !== was) { was = t; list = readIdeas(t); } return list; };
  const op = (idea, on, at) => store.add({ doc: 'ideas', do: 'idea', idea, on, at });
  const head = (title) => `<div class="shut"><h2>${esc(title)}</h2><button class="btn" data-act="close">Close</button></div>`;
  let now = null; // the idea the sheet is about

  function remove(idea) {
    const at = all().findIndex((i) => i.text === idea.text);
    op(idea.text, false);
    toast(`${idea.name} removed from the ideas.`, ['Undo', () => op(idea.text, true, at)], 8000);
  }

  acts.idea = (b) => {
    const i = now = all()[b.dataset.n];
    if (!i) return;
    $('#drawer').close();
    sheet(`${head(i.name)}<div class="in stack">${i.note ? `<p style="white-space:pre-line">${esc(i.note)}</p>` : ''}${i.link ? `<p><a href="${esc(i.link)}" target="_blank" rel="noopener">${esc(i.link.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60))}</a></p>` : ''}
      <div class="row"><button class="btn main" data-act="idea-plan">Plan it</button><a class="btn" href="#/new/${encodeURIComponent(i.name)}">Write the recipe</a><button class="btn" data-act="idea-gone">Remove idea</button></div></div>`);
  };
  acts['idea-new'] = () => {
    $('#drawer').close();
    sheet(`${head('Add idea')}<div class="in"><form data-form="idea"><label><span>Dish</span><input class="field" name="name" maxlength="100" autocomplete="off" required></label><label><span>Link or note</span><input class="field" name="note" maxlength="500" autocomplete="off"></label><p class="problem" role="alert"></p><div><button class="btn main">Add idea</button></div></form></div>`);
    $('#sheet [name=name]').focus();
  };
  acts['idea-gone'] = () => { $('#sheet').close(); remove(now); };
  acts['idea-plan'] = () => sheet(`${head('Plan ' + now.name)}<div class="in"><ul class="list">${plan().map((d, i) => `<li><button class="pick" data-act="idea-on" data-row="${i}">${node(recipe(d.name), d.name ? '' : 'empty')}<b>${esc(fullDay(d.day))}</b><span class="sub">${esc(d.name ? 'Replaces ' + d.name : 'Nothing planned')}</span></button></li>`).join('')}</ul></div>`);
  acts['idea-on'] = (b) => {
    const row = Number(b.dataset.row), name = now.name, d = planDay(row, name, !!recipe(name));
    $('#sheet').close();
    toast(`${name} planned for ${fullDay(d.day)}.`, ['Undo', () => planDay(row, d.name, !!recipe(d.name))], 8000);
  };
  forms.idea = (f, d, say) => {
    const name = cleanName(d.get('name'));
    if (!name) return say('Give the dish a name.');
    if (all().some((i) => norm(i.name) === norm(name))) return say(`${name} is already on the list.`);
    op(writeIdea(name, d.get('note')), true);
    $('#sheet').close(); toast(`${name} added to the ideas.`);
  };

  const find = (name) => name && all().find((i) => norm(i.name) === norm(name));
  return {
    all,
    fill: (name) => { const i = find(name); return i ? { source: i.link, notes: i.note } : {}; }, // for the form of a new recipe
    used: (name) => { const i = find(name); if (i) op(i.text, false); }, // it has a recipe now
  };
}
