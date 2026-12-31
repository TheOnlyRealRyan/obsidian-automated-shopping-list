// What became of a planned dinner once its day is over: cooked, skipped, or not recorded yet.
// Once its day is over, a dinner counts as cooked by itself. One that was not cooked is taken off the day, and out of the history with it.
import { norm } from './vault.js';
import { gone, iso, plus, spoken } from './dates.js';
import { CHECK } from './lean.js';

// Evenings without cooking. Any other dinner without a recipe is a dish like the rest: it can be marked as cooked, and counts in Analytics
export const NOT_COOKED = ['Leftovers', 'Takeaways', 'Eating out'];
export const isDish = (name) => !!name && !NOT_COOKED.some((n) => norm(n) === norm(name));

const KEPT = 56; // days that an old dinner is still looked at

// { name, is: 'cooked', 'skipped', 'ask' or '', on: the day it was cooked instead }, or null for a day that is not over.
// The plan forgets a dinner once it is answered, so an empty day takes its name from the history or the Dinner Weeks note
export function outcome(d, { weeks, cooked, isRecipe, today = iso(new Date()) }) {
  if (!gone(d, today)) return null;
  const note = weeks.days.get(d.date), same = cooked.filter((c) => c.day === d.date), name = d.name || (note?.said && (note.cooked || !same.length) ? note.name : '');
  const made = cooked.filter((c) => (name ? norm(c.name) === norm(name) && c.day >= d.date && c.day <= plus(d.date, 6) : c.day === d.date)).sort((a, b) => (a.day < b.day ? -1 : 1))[0];
  if (d.cooked || (name && note?.cooked && norm(note.name) === norm(name)) || made?.day === d.date) return { name: name || made.name, is: 'cooked' };
  if (name && note?.said === 'no' && norm(note.name) === norm(name)) return { name, is: 'skipped' };
  if (made) return { name, is: 'cooked', on: made.day };
  return { name, is: name && isRecipe(name) ? 'ask' : '' };
}

// The dinners of days that are over and not in the history yet, oldest first: [{ date, name }]
export function unsettled({ plan, weeks, cooked, isRecipe, today = iso(new Date()) }) {
  const first = plan[0]?.date;
  if (!first) return [];
  const old = [...weeks.days].filter(([date]) => date < first && date >= plus(today, -KEPT)).map(([date, w]) => ({ date, name: w.name, cooked: w.cooked }));
  return [...old, ...plan].map((d) => ({ date: d.date, ...outcome(d, { weeks, cooked, isRecipe, today }) })).filter((d) => d.is === 'ask').map(({ date, name }) => ({ date, name })).sort((a, b) => (a.date < b.date ? -1 : 1));
}

export function missed({ isSide, $, esc, store, when, plan0, recipe, dish, recipeDoc, ask, chosen, plan, acts, toast, redrawPlan, markCooked, meal }) {
  const dinners = () => when.cooked().filter((c) => !isSide(c.day, c.name)); // a side that was cooked is not the dinner of its day
  const known = () => ({ weeks: when.weeks(), cooked: dinners(), isRecipe: (name) => !!dish(name) });
  // A dinner that was cooked today is off the plan, and its day still says so
  const tonight = (d) => { const c = !d.name && d.date === iso(new Date()) && dinners().filter((c) => c.day === d.date).at(-1); return c ? { name: c.name, is: 'cooked' } : null; };
  const of = (d) => outcome(d, known()) ?? tonight(d);

  // Where the dinner still stands: a row of this week's plan, or a date in Dinner Weeks
  const find = (date, name) => { const row = when.days(0).findIndex((d) => d.date === date && norm(d.name) === norm(name)); return row < 0 ? { row, day: { day: date, date, name } } : { row, day: when.days(0)[row] }; };

  function skip({ date, name }) {
    const { row, day } = find(date, name), was = when.weeks().days.get(date), link = !!recipe(name);
    const note = (to, said) => ({ doc: 'weeks', do: 'plan', day: date, to, link, said });
    const clear = (from, to) => (row < 0 ? [] : [{ doc: 'plan', do: 'plan', row, day: day.day, from, to, link }]);
    store.add(note(name, 'no'), ...clear(day.name, ''));
    redrawPlan();
    return () => { store.add(note(was?.name ?? '', was?.said ?? ''), ...(plan0()[row]?.name ? [] : clear('', day.name))); redrawPlan(); };
  }

  // After a sync: what was planned for a day that is over was cooked on that day. Another device that does the same writes the same row
  function settle() {
    if (!store.connected || !store.s.synced || !store.knows('weeks') || $('#sheet').open) return;
    const all = unsettled({ plan: when.days(0), ...known() });
    for (const { date, name } of all) { const { row, day } = find(date, name); markCooked(dish(name), row, day, null, true); }
    if (all.length) redrawPlan();
  }

  // ---------- a day that is over, filled in afterwards ----------

  async function record(row, name) { // what was had on a day of the week in view
    const d = plan()[row], r = dish(name), date = d.date, end = of(d), was = when.weeks().days.get(date);
    if (r && end.is !== 'cooked' && norm(end.name) === norm(name)) { const at = find(date, end.name); return markCooked(r, at.row, at.day); }
    if (end.is === 'cooked' && !end.on && r && norm(end.name) === norm(name)) return;
    if (end.is === 'cooked' && !end.on && !await remove(date, end.name, `Replace ${end.name}?`, 'Replace')) return;
    const undo = end.name && end.is !== 'cooked' && d.name ? skip({ date, name: end.name }) : null; // something else was planned, and did not happen
    if (r) return markCooked(r, row, { day: date, date, name: r.name }, undo ?? undefined);
    const note = (to, said) => store.add({ doc: 'weeks', do: 'plan', day: date, to, link: false, said });
    note(name, 'yes'); redrawPlan();
    const said = () => { if (undo) toast(`${end.name} replaced by ${name}.`, ['Undo', () => { note(was?.name ?? '', was?.said ?? ''); undo(); redrawPlan(); }], 8000); };
    if (meal.entry(date, name)) said(); else meal.open({ date, meal: 'dinner', name }, said); // straight on to where it came from and its macros
  }

  const cooks = (date, name) => when.cooked().filter((c) => c.day === date && norm(c.name) === norm(name));
  function past(d, off, sides = '') { // what the day panel offers for such a day, or '' when it is empty
    const end = of(d), r = end.name && recipe(end.name), made = end.name ? cooks(d.date, end.name)[0] : null;
    if (!end.name) return '';
    const done = end.is === 'cooked' && dish(end.name) ? (end.on ? 'Cooked ' + spoken(end.on) : 'Cooked') : '';
    return chosen({ name: end.name, r, done, sides, meta: (!r && meal.about(meal.entry(d.date, end.name))) || (end.is === 'skipped' ? 'Skipped' : r || done ? '' : 'No recipe'), off,
      buttons: `${r ? '' : meal.button(d.date, end.name)}${made ? `<button class="btn" data-act="score" data-name="${esc(made.name)}" data-at="${esc((made.day + ' ' + made.time).trim())}">Score</button>` : ''}` });
  }
  async function remove(date, name, title, yes, also = []) { // takes a dinner off a day that is over, and out of the history if it is there
    const made = cooks(date, name), r = recipe(name), { row, day } = find(date, name), note = when.weeks().days.get(date);
    if (!await ask(title, `It is taken off ${spoken(date)}${made.length ? ', and that cook goes out of the cooking history with its score, notes and photo' : ''}.`, yes, 'Keep it', true)) return false;
    const stamp = (c) => (c.time ? `${c.day}T${c.time}` : c.day), ops = made.map((c) => ({ doc: 'history', do: 'cook', on: false, name: c.name, at: stamp(c) }));
    if (r && made.length && String(r.made).startsWith(date)) { // the time before is the last one now
      const before = when.cooked().filter((c) => norm(c.name) === norm(name) && c.day !== date).at(-1);
      ops.push({ doc: recipeDoc(r.name), do: 'prop', key: 'last made', value: before ? stamp(before) : null });
    }
    if (row >= 0) ops.push({ doc: 'plan', do: 'plan', row, day: day.day, from: day.name, to: '', link: false });
    if (note && norm(note.name) === norm(name)) ops.push({ doc: 'weeks', do: 'plan', day: date, to: '', link: false });
    store.add(...ops, ...meal.drop(date, name), ...also); redrawPlan();
    return true;
  }
  acts['was-not'] = async (b) => { const { date, name } = b.dataset; if (await remove(date, name, `Remove ${name}?`, 'Remove', b.also)) toast(`${name} removed.`); };

  return { of, past, record, settle };
}
