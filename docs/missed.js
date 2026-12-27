// What became of a planned dinner once its day is over: cooked, skipped, or not answered yet.
// The plan shows a quiet question on such a day, and Recipe check lists the dinners that were planned but not cooked.
import { norm } from './vault.js';
import { gone, iso, plus, spoken } from './dates.js';

const KEPT = 56; // days that an old dinner is still worth a question or another try

// { name, is: 'cooked', 'skipped', 'ask' or '', on: the day it was cooked instead }, or null for a day that is not over.
// The plan forgets a dinner once it is answered, so an empty day takes its name from the history or the Dinner Weeks note
export function outcome(d, { weeks, cooked, isRecipe, today = iso(new Date()) }) {
  if (!gone(d, today)) return null;
  const note = weeks.days.get(d.date), name = d.name || (note?.said ? note.name : '');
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

export function missed({ $, esc, store, when, plan0, recipe, node, link, acts, sheet, toast, redrawPlan, markCooked }) {
  const known = () => ({ weeks: when.weeks(), cooked: when.cooked(), isRecipe: (name) => !!recipe(name) });
  const of = (d) => outcome(d, known());
  const list = () => missedOf({ plan: when.days(0), ...known() });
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
  acts['was-cooked'] = (b) => { const { row, day } = find(b.dataset.date, b.dataset.name); if ($('#sheet').open) $('#sheet').close(); markCooked(recipe(day.name), row, day); };
  acts['was-skipped'] = (b) => { const undo = skip(b.dataset); if ($('#sheet').open) $('#sheet').close(); toast(`${b.dataset.name} marked as skipped.`, ['Undo', undo], 8000); };
  acts['was-moved'] = (b) => { skip(b.dataset); acts.planit(b); };

  function html() { // for Recipe check
    const all = list();
    if (!all.length) return '';
    const button = (act, label, d) => `<button class="btn" data-act="${act}" ${data(d.date, d.name)} aria-label="${label}: ${esc(d.name)}">${label}</button>`;
    return `<h2>Planned but not cooked</h2><ul class="list" style="margin:6px 0 28px">${all.map((d) => `<li class="gap">${node(recipe(d.name))}<div><a href="${esc(link(recipe(d.name).name))}">${esc(d.name)}</a><small>${d.is === 'ask' ? 'Planned for' : 'Skipped on'} ${esc(spoken(d.date))}</small></div>
      <div class="row">${button('was-cooked', d.is === 'ask' ? 'Cooked' : 'Cooked after all', d)}${d.is === 'ask' ? button('was-skipped', 'Skipped', d) : button('planit', 'Plan again', d)}</div></li>`).join('')}</ul>`;
  }

  return { of, list, mark, html };
}
