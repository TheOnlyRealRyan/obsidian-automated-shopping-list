// Deleting a recipe, from its edit page. The note goes to the trash of Google Drive, where it can be put back for 30 days,
// and the message afterwards puts it back at once. The plan and the cooking history keep its name.
import { readMeals } from './shop.js';
import { norm } from './vault.js';

export function remove({ $, esc, store, recipe, acts, ask, toast, plannedOn, cooks, left }) {
  const why = (e) => (e.message === 'unknown request' ? 'Deleting needs the newest script in Google Apps Script.' : e.offline ? 'Google Drive cannot be reached. Try again with a connection.' : e.message);

  acts['recipe-del'] = async (b) => {
    const r = recipe(b.dataset.name);
    if (!r) return;
    const days = plannedOn(r), n = cooks(r.name);
    const text = [`The note moves to the trash of Google Drive, where it can be put back for 30 days.`,
      days && `It is planned on ${days}, and stays there as a name without a recipe.`, readMeals(store.view().shop).some((m) => norm(m.name) === norm(r.name)) && 'Its ingredients leave the shopping list.', n && `Its ${n === 1 ? 'date' : n + ' dates'} in the cooking history ${n === 1 ? 'is' : 'are'} kept.`].filter(Boolean).join(' ');
    if (!await ask(`Delete ${r.name}?`, text, 'Delete recipe', 'Keep it', true)) return;
    b.disabled = true;
    try {
      const file = await store.trash(r.name);
      left(r.name);
      toast(`${r.name} deleted.`, ['Undo', () => store.untrash(file).catch((e) => toast(`${r.name} was not put back. ${why(e)}`, null, 9000))], 15000);
    } catch (e) { b.disabled = false; toast(`${r.name} was not deleted. ${why(e)}`, null, 9000); }
  };
  return { button: (r) => `<button type="button" class="btn danger bin" data-act="recipe-del" data-name="${esc(r.name)}">Delete</button>` };
}
