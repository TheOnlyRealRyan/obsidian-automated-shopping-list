// What became of a planned dinner once its day is over: cooked, skipped, or not answered yet.
// The plan shows a quiet question on such a day, and Recipe check lists the dinners that were planned but not cooked.
import { norm } from './vault.js';
import { gone, iso, plus, spoken } from './dates.js';
import { BIN, CHECK } from './lean.js';

// Evenings without cooking. Any other dinner without a recipe is a dish like the rest: it can be marked as cooked, and counts in Analytics
export const NOT_COOKED = ['Leftovers', 'Takeaways', 'Eating out'];
export const isDish = (name) => !!name && !NOT_COOKED.some((n) => norm(n) === norm(name));

const KEPT = 56; // days that an old dinner is still worth a question or another try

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

// The dinners of the last weeks that were not cooked, newest first: [{ date, name, is: 'ask' or 'skipped' }].
// One that was skipped leaves the list when it is planned again or cooked after all
export function missedOf({ plan, weeks, cooked, isRecipe, today = iso(new Date()) }) {
  const first = plan[0]?.date;
  if (!first) return [];
  const old = [...weeks.days].filter(([date]) => date < first && date >= plus(today, -KEPT)).map(([date, w]) => ({ date, name: w.name, cooked: w.cooked }));
  const all = [...old, ...plan].map((d) => ({ date: d.date, ...outcome(d, { weeks, cooked, isRecipe, today }) })).filter((d) => ['ask', 'skipped'].includes(d.is) && isRecipe(d.name)).sort((a, b) => (a.date < b.date ? 1 : -1));
  const ahead = [...plan.filter((d) => !gone(d, today)), ...[...weeks.days].filter(([date]) => date > plan.at(-1).date).map(([, w]) => w)].map((d) => norm(d.name));
  return all.filter((d, i) => d.is === 'ask' || (!ahead.includes(norm(d.name)) && !cooked.some((c) => norm(c.name) === norm(d.name) && c.day >= d.date) && all.findIndex((x) => norm(x.name) === norm(d.name)) === i));
}

const HELP = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.300 9.300a2.750 2.750 0 1 1 4.200 2.300c-.9.6-1.500 1.100-1.500 2.100M12 16.900v.1"/></svg>';

export function missed({ $, esc, store, when, plan0, recipe, dish, recipeDoc, ask, chosen, plan, node, link, acts, sheet, toast, redrawPlan, markCooked, meal }) {
  const known = () => ({ weeks: when.weeks(), cooked: when.cooked(), isRecipe: (name) => !!dish(name) });
  // A dinner that was cooked today is off the plan, and its day still says so
  const tonight = (d) => { const c = !d.name && d.date === iso(new Date()) && when.cooked().filter((c) => c.day === d.date).at(-1); return c ? { name: c.name, is: 'cooked' } : null; };
  const of = (d) => outcome(d, known()) ?? tonight(d);
  const list = () => missedOf({ plan: when.days(0), ...known(), isRecipe: (name) => !!recipe(name) });
  const data = (date, name) => `data-date="${date}" data-name="${esc(name)}"`;
  const mark = (d, o) => (o?.is === 'ask' ? `<button class="icon ask" data-act="was-it" ${data(d.date, o.name)} title="Was this cooked?" aria-label="Was ${esc(o.name)} cooked on ${esc(spoken(d.date))}?">${HELP}</button>` : '');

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

  acts['was-it'] = (b) => {
    const { date, name } = b.dataset;
    sheet(`<div class="shut"><h2>Did you cook this?</h2><button class="btn" data-act="close">Close</button></div><div class="in"><p><b>${esc(name)}</b><br><span class="muted">Planned for ${esc(spoken(date))}</span></p>
      <div class="row" style="margin-top:18px"><button class="btn main" data-act="was-cooked" ${data(date, name)}>Yes, cooked</button><button class="btn" data-act="was-skipped" ${data(date, name)}>No, skipped</button><button class="btn" data-act="was-moved" ${data(date, name)}>Plan another day</button></div></div>`);
  };
  acts['was-cooked'] = (b) => { const { row, day } = find(b.dataset.date, b.dataset.name); if ($('#sheet').open) $('#sheet').close(); markCooked(dish(day.name), row, day); };
  acts['was-skipped'] = (b) => { const undo = skip(b.dataset); if ($('#sheet').open) $('#sheet').close(); toast(`${b.dataset.name} marked as skipped.`, ['Undo', undo], 8000); };
  acts['was-moved'] = (b) => { skip(b.dataset); acts.planit(b); };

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
  function past(d) { // what the day panel offers for such a day, or '' when it is empty
    const end = of(d), r = end.name && recipe(end.name), on = data(d.date, end.name), made = end.name ? cooks(d.date, end.name)[0] : null;
    if (!end.name) return '';
    const state = !dish(end.name) ? '' : end.is === 'cooked' ? '' : end.is === 'skipped' ? 'Skipped' : 'Not marked as cooked yet', done = end.is === 'cooked' && dish(end.name) ? (end.on ? 'Cooked on ' + spoken(end.on) : 'Cooked') : '', said = [state, !r && (state || done ? 'no recipe' : 'No recipe')].filter(Boolean).join(', ');
    return chosen({ name: end.name, r, done, meta: (!r && meal.about(meal.entry(d.date, end.name))) || said, buttons: `${['ask', 'skipped'].includes(end.is) ? `<button class="btn main tick" data-act="was-cooked" ${on}>${CHECK}${end.is === 'ask' ? 'Mark as cooked' : 'Cooked after all'}</button>` : ''}${end.is === 'ask' ? `<button class="btn" data-act="was-skipped" ${on}>Skipped</button>` : ''}${r ? '' : meal.button(d.date, end.name, end.is !== 'ask')}${made ? `<button class="btn" data-act="score" data-name="${esc(made.name)}" data-at="${esc((made.day + ' ' + made.time).trim())}">Score</button>` : ''}`, clear: `<button type="button" class="icon" data-act="was-not" ${on} title="Remove dinner" aria-label="Remove dinner">${BIN}</button>` });
  }
  async function remove(date, name, title, yes) { // takes a dinner off a day that is over, and out of the history if it is there
    const made = cooks(date, name), r = recipe(name), { row, day } = find(date, name), note = when.weeks().days.get(date);
    if (!await ask(title, `It is taken off ${spoken(date)}${made.length ? ', and that cook goes out of the cooking history with its score and notes' : ''}.`, yes, 'Keep it', true)) return false;
    const stamp = (c) => (c.time ? `${c.day}T${c.time}` : c.day), ops = made.map((c) => ({ doc: 'history', do: 'cook', on: false, name: c.name, at: stamp(c) }));
    if (r && made.length && String(r.made).startsWith(date)) { // the time before is the last one now
      const before = when.cooked().filter((c) => norm(c.name) === norm(name) && c.day !== date).at(-1);
      ops.push({ doc: recipeDoc(r.name), do: 'prop', key: 'last made', value: before ? stamp(before) : null });
    }
    if (row >= 0) ops.push({ doc: 'plan', do: 'plan', row, day: day.day, from: day.name, to: '', link: false });
    if (note && norm(note.name) === norm(name)) ops.push({ doc: 'weeks', do: 'plan', day: date, to: '', link: false });
    store.add(...ops, ...meal.drop(date, name)); redrawPlan();
    return true;
  }
  acts['was-not'] = async (b) => { const { date, name } = b.dataset; if (await remove(date, name, `Remove ${name}?`, 'Remove')) toast(`${name} removed.`); };

  function html() { // for Recipe check
    const all = list();
    if (!all.length) return '';
    const button = (act, label, d) => `<button class="btn" data-act="${act}" ${data(d.date, d.name)} aria-label="${label}: ${esc(d.name)}">${label}</button>`;
    return `<h2>Planned but not cooked</h2><ul class="list" style="margin:6px 0 28px">${all.map((d) => `<li class="gap">${node(recipe(d.name))}<div><a href="${esc(link(recipe(d.name).name))}">${esc(d.name)}</a><small>${d.is === 'ask' ? 'Planned for' : 'Skipped on'} ${esc(spoken(d.date))}</small></div>
      <div class="row">${button('was-cooked', d.is === 'ask' ? 'Cooked' : 'Cooked after all', d)}${d.is === 'ask' ? button('was-skipped', 'Skipped', d) : button('planit', 'Plan again', d)}</div></li>`).join('')}</ul>`;
  }

  return { of, list, mark, past, record, html };
}
