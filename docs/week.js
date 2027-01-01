// The plan as a whole: clearing a week, and sending the plan or the shopping list as text to another app.
import { dayMonth, isDate } from './dates.js';
import { norm } from './vault.js';

// A phone sends through its own share sheet. Elsewhere the text is copied
export const shares = typeof navigator !== 'undefined' && !!navigator.share && globalThis.matchMedia?.('(pointer: coarse)').matches;
export const sendWord = shares ? 'Send' : 'Copy';

export function week({ ask, when, plan0, $, esc, store, plan, recipe, acts, sheet, toast, redrawPlan, listText, slots, meal, wipe }) { // wipe: see journal.js
  const op = (row, day, from, to, link) => ({ doc: 'plan', do: 'plan', row, day, from, to, link });

  // The week in view: its meals on the plan, and what was cooked on its days with the score, note and photo of each cook.
  // What was eaten and written down on the Macros page is not about the plan, and stays
  acts['clear-plan'] = async () => {
    const days = when.days(), dates = days.map((d) => d.date).filter(Boolean), old = when.at < 0;
    const full = old ? [] : days.map((d, row) => ({ ...d, row })).filter((d) => d.name), others = slots.clearing();
    const noted = dates.map((date) => ({ date, ...when.weeks().days.get(date) })).filter((w) => w.name && !full.some((d) => d.day === w.date)); // days that are over, in Dinner Weeks
    const made = wipe(dates), dinners = new Map([...full, ...noted, ...made.cooks].map((d) => [(d.date ?? d.day) + norm(d.name), { date: d.date ?? d.day, name: d.name }])), n = dinners.size + others.length;
    const range = dates.length ? `${dayMonth(dates[0], 'long')} to ${dayMonth(dates.at(-1), 'long')}` : 'this week';
    if (!n || !await ask(`Are you sure you want to clear meals for ${range}?`, '', 'Clear week', 'Cancel', true)) return;
    const details = [...dinners.values()].map(({ date, name }) => ({ date, e: meal.entry(date, name) })).filter((x) => x.e); // where a takeaway came from, its cost and macros
    const detail = (x, to) => ({ doc: 'meals', do: 'meal', date: x.date, meal: 'dinner', to });
    const note = (w, to) => ({ doc: 'weeks', do: 'plan', day: w.date, to, link: !!to && !!recipe(to), ...(to && { said: w.said }) });
    const now = (d) => (isDate(d.day) ? when.weeks().days.get(d.day)?.name : plan0()[d.row]?.name) ?? '';
    store.add(...made.ops, ...full.map((d) => op(d.row, d.day, d.name, '', !!recipe(d.name))), ...noted.map((w) => note(w, '')), ...details.map((x) => detail(x, null)), ...others.map(([op]) => op));
    redrawPlan();
    toast(`${n === 1 ? '1 meal' : n + ' meals'} cleared.`, ['Undo', () => { // a day planned again since then stays
      const free = full.filter((d) => !now(d)), kept = when.weeks().days;
      store.add(...made.back, ...free.map((d) => op(d.row, d.day, '', d.name, !!recipe(d.name))), ...noted.filter((w) => !kept.get(w.date)?.name).map((w) => note(w, w.name)), ...details.map((x) => detail(x, x.e)), ...others.toReversed().map(([, back]) => back));
      redrawPlan();
    }], 12000);
  };

  // ---------- sending ----------

  async function send(title, text) {
    if (shares) {
      try { await navigator.share({ title, text }); } catch (e) { if (e.name !== 'AbortError') toast('This could not be sent. Try again.'); }
      return;
    }
    return copy(title, text);
  }
  async function copy(title, text) {
    try { await navigator.clipboard.writeText(text); toast(`${title} copied. Paste it into a message.`); } catch { // offer the text to copy by hand
      sheet(`<div class="shut"><h2>${esc(title)}</h2><button class="btn" data-act="close">Close</button></div><div class="in"><p class="muted" style="margin-bottom:10px">This browser did not let the site copy. The text is selected, so copy it from here.</p><textarea class="field" rows="12" readonly aria-label="${esc(title)}">${esc(text)}</textarea></div>`);
      $('#sheet textarea').select();
    }
  }
  acts['send-plan'] = () => send('Meal plan', slots.text());

  const NOTHING = 'Nothing left to buy.', shut = () => { if ($('#sheet').open) $('#sheet').close(); };
  acts['send-list'] = () => { const text = listText(); shut(); if (text) send('Shopping list', text); else toast(NOTHING); };
  acts['copy-list'] = () => { const text = listText(); shut(); if (text) copy('Shopping list', text); else toast(NOTHING); };
  acts['send-link'] = () => {
    const url = location.href.split('#')[0] + '#/shopping';
    shut();
    if (shares) navigator.share({ title: 'Shopping list', url }).catch((e) => { if (e.name !== 'AbortError') copy('Link', url); }); else copy('Link', url);
  };
  acts['share-list'] = () => { // the link shows the list as it is at that moment, a copy stays as it was
    const none = listText() ? '' : ' disabled';
    sheet(`<div class="shut"><h2>Share shopping list</h2><button class="btn" data-act="close">Close</button></div><div class="in stack"><button type="button" class="btn main" data-act="send-link">${shares ? 'Share link' : 'Copy link'}</button><p class="muted">Always shows the latest list. Opening it asks for the site’s password.</p><button type="button" class="btn" data-act="copy-list"${none}>Copy list as text</button>${shares ? `<button type="button" class="btn" data-act="send-list"${none}>Send list as text</button>` : ''}</div>`);
  };
  return { copy };
}
