// Starting a new week: what was cooked gets its date, and the days are free again.
// Also sends the plan or the shopping list as text to another app.
import { cooked } from './vault-scripts.js';
import { norm } from './vault.js';
import { isDate, iso, roll, shortDay } from './dates.js';

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

// The plan names days, not dates. The last one ticked was its most recent such day, and each one before it is earlier still.
export function cookedDates(days, today) { // day names in plan order -> a Date for each
  const out = [], at = new Date(today);
  at.setHours(18, 0, 0, 0);
  for (let i = days.length - 1; i >= 0; i--) {
    const want = DAYS.indexOf(norm(days[i]).slice(0, 3));
    if (i < days.length - 1) at.setDate(at.getDate() - 1);
    for (let n = 0; want >= 0 && at.getDay() !== want && n < 7; n++) at.setDate(at.getDate() - 1);
    out[i] = new Date(Math.min(at, today));
  }
  return out;
}

// A phone sends through its own share sheet. Elsewhere the text is copied
const shares = typeof navigator !== 'undefined' && !!navigator.share && globalThis.matchMedia?.('(pointer: coarse)').matches;
export const sendWord = shares ? 'Send' : 'Copy';

export function week({ ask, when, plan0, $, esc, store, plan, recipe, recipeDoc, fullDay, node, acts, forms, sheet, toast, redrawPlan, listText }) {
  const op = (row, day, from, to, link) => ({ doc: 'plan', do: 'plan', row, day, from, to, link });

  // A day that has a date was cooked on it, or today if it is still to come
  const datesOf = (days) => { const now = new Date(); return days.every((d) => d.date) ? days.map((d) => new Date(Math.min(new Date(d.date + 'T18:00'), now))) : cookedDates(days.map((d) => d.day), now); };

  // The date each ticked dinner will get, so that a wrong guess can be seen before saving
  function showDates(f) {
    const days = plan(0), rows = new FormData(f).getAll('row').map(Number), dates = datesOf(rows.map((i) => days[i]));
    for (const el of f.querySelectorAll('[data-when]')) {
      const i = Number(el.dataset.when), n = rows.indexOf(i);
      if (recipe(days[i].name)) el.textContent = n < 0 ? fullDay(days[i].day) + ', not cooked' : dates[n].toLocaleDateString('en-ZA', { weekday: 'long', day: 'numeric', month: 'long' });
    }
  }
  document.addEventListener('change', (e) => { if (e.target.name === 'row') showDates(e.target.form); });

  acts['new-week'] = () => { sheet(`<div class="shut"><h2>Start a new week</h2><button class="btn" data-act="close">Close</button></div><div class="in"><p class="muted">Tick what you cooked. It is marked as made on that day, the plan is cleared, and what you planned for next week moves in.</p>
    <form data-form="new-week"><ul class="list">${plan(0).map((d, i) => (d.name ? `<li><label class="check done"><input type="checkbox" name="row" value="${i}"${!recipe(d.name) ? ' disabled' : d.date > iso(new Date()) ? '' : ' checked'}>${node(recipe(d.name))}<span><b>${esc(d.name)}</b><small data-when="${i}">${esc(fullDay(d.day) + (recipe(d.name) ? '' : ', no recipe to mark'))}</small></span></label></li>` : '')).join('')}</ul>
    <label class="check"><input type="checkbox" name="keep"><span>Leave the ones I did not tick on the plan</span></label><p class="problem" role="alert"></p><div class="foot"><button class="btn main">Start new week</button></div></form></div>`); showDates($('#sheet form')); };

  forms['new-week'] = (f, d) => {
    const days = plan(0), ticked = d.getAll('row').map(Number).filter((i) => recipe(days[i]?.name)), stay = d.get('keep');
    const dates = datesOf(ticked.map((i) => days[i])), made = new Map();
    ticked.forEach((i, n) => { // the latest date counts for a dinner that was on two days
      const r = recipe(days[i].name), before = made.get(r.name)?.date ?? r.madeAt;
      if (!before || dates[n] > before) made.set(r.name, { date: dates[n], old: r.made });
    });
    const next = days[0]?.date ? roll({ plan: plan0(), weeks: when.weeks(), ticked, stay }) : { names: days.map((x, i) => (stay && !ticked.includes(i) ? x.name : '')), old: [] };
    const turn = days.map((x, i) => ({ ...x, i, to: next.names[i] })).filter((x) => norm(x.name) !== norm(x.to));
    const kept = next.old.filter((x) => x.name || when.weeks().days.has(x.date)).map((x) => ({ doc: 'weeks', do: 'plan', day: x.date, to: x.name, link: !!recipe(x.name), cooked: x.cooked }));
    const starts = (from, date) => (date ? [{ doc: 'weeks', do: 'start', from, date }] : []), was = when.weeks().start;
    const prop = (name, value) => ({ doc: recipeDoc(name), do: 'prop', key: 'last made', value });
    const rows = ticked.map((i, n) => ({ doc: 'history', do: 'cook', on: true, name: recipe(days[i].name).name, at: cooked.stamp(dates[n]), was: recipe(days[i].name).made }));
    store.add(...rows, ...[...made].map(([name, m]) => prop(name, cooked.stamp(m.date))), ...kept, ...starts(was, next.start), ...turn.map((x) => op(x.i, x.day, x.name, x.to, !!recipe(x.to))));
    $('#sheet').close(); redrawPlan();
    toast(`New week started.${made.size ? ` ${made.size === 1 ? '1 recipe' : made.size + ' recipes'} marked as cooked.` : ''}`, ['Undo', () => {
      const same = turn.filter((x) => norm(plan0()[x.i]?.name) === norm(x.to)); // a day planned again since then stays
      store.add(...rows.map((o) => ({ ...o, on: false })), ...[...made].map(([name, m]) => prop(name, m.old)), ...kept.map((o) => ({ ...o, to: '' })), ...starts(next.start, next.was), ...same.map((x) => op(x.i, x.day, x.to, x.name, !!recipe(x.name))));
      redrawPlan();
    }], 12000);
  };

  acts['clear-plan'] = async () => { // the week in view. Nothing is marked as cooked
    const n = plan().filter((d) => d.name).length;
    if (!n) return;
    if (!await ask('Clear all dinners?', `${n === 1 ? 'The dinner' : `All ${n} dinners`} planned for ${when.name()} will be removed. Nothing is marked as cooked.`, 'Clear all dinners', 'Keep them')) return;
    const full = plan().map((d, row) => ({ ...d, row })).filter((d) => d.name);
    const now = (d) => (isDate(d.day) ? when.weeks().days.get(d.day)?.name : plan0()[d.row]?.name) ?? '';
    store.add(...full.map((d) => op(d.row, d.day, d.name, '', !!recipe(d.name))));
    redrawPlan();
    toast(`${full.length === 1 ? '1 dinner' : full.length + ' dinners'} cleared.`, ['Undo', () => { // a day planned again since then stays
      const free = full.filter((d) => !now(d));
      if (free.length) store.add(...free.map((d) => op(d.row, d.day, '', d.name, !!recipe(d.name))));
      redrawPlan();
    }], 12000);
  };

  // ---------- sending ----------

  async function send(title, text) {
    if (shares) {
      try { await navigator.share({ title, text }); } catch (e) { if (e.name !== 'AbortError') toast('This could not be sent. Try again.'); }
      return;
    }
    try { await navigator.clipboard.writeText(text); toast(`${title} copied. Paste it into a message.`); } catch { // offer the text to copy by hand
      sheet(`<div class="shut"><h2>${esc(title)}</h2><button class="btn" data-act="close">Close</button></div><div class="in"><p class="muted" style="margin-bottom:10px">This browser did not let the site copy. The text is selected, so copy it from here.</p><textarea class="field" rows="12" readonly aria-label="${esc(title)}">${esc(text)}</textarea></div>`);
      $('#sheet textarea').select();
    }
  }
  acts['send-plan'] = () => send('Dinner plan', planText(plan()));
  acts['send-list'] = () => { const text = listText(); if (text) send('Shopping list', text); else toast('Nothing left to buy.'); };
}

export const planText = (days) => days.filter((d) => d.name).map((d) => `${shortDay(d)}: ${d.name}`).join('\n');
