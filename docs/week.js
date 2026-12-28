// The plan as a whole: clearing a week, and sending the plan or the shopping list as text to another app.
import { isDate, spoken } from './dates.js';
import { SAME } from './mealplan.js';

// A phone sends through its own share sheet. Elsewhere the text is copied
const shares = typeof navigator !== 'undefined' && !!navigator.share && globalThis.matchMedia?.('(pointer: coarse)').matches;
export const sendWord = shares ? 'Send' : 'Copy';

export const whichWeek = (k) => (k === 0 ? 'this week' : k === 1 ? 'next week' : 'the week');

export function week({ ask, person, when, plan0, $, esc, store, plan, recipe, acts, sheet, toast, redrawPlan, listText, slots }) {
  const op = (row, day, from, to, link) => ({ doc: 'plan', do: 'plan', row, day, from, to, link });

  // Takes dinners (days of the plan, each with its row) and other meals off the plan. Nothing is marked as cooked
  async function clear(full, others, title, text, yes) {
    const n = full.length + others.length;
    if (!n || !await ask(title, text(n), yes, n === 1 ? 'Keep it' : 'Keep them', true)) return;
    const now = (d) => (isDate(d.day) ? when.weeks().days.get(d.day)?.name : plan0()[d.row]?.name) ?? '';
    store.add(...full.map((d) => op(d.row, d.day, d.name, '', !!recipe(d.name))), ...others.map(([op]) => op));
    redrawPlan();
    toast(`${n === 1 ? '1 meal' : n + ' meals'} cleared.`, ['Undo', () => { // a day planned again since then stays
      const free = full.filter((d) => !now(d));
      store.add(...free.map((d) => op(d.row, d.day, '', d.name, !!recipe(d.name))), ...others.toReversed().map(([, back]) => back));
      redrawPlan();
    }], 12000);
  }
  const dinners = () => plan().map((d, row) => ({ ...d, row })).filter((d) => d.name);
  acts['clear-plan'] = () => clear(dinners(), slots.clearing(), `Clear ${whichWeek(when.at)}?`, (n) => `${n === 1 ? 'The meal' : `All ${n} meals`} on your plan for ${when.name()} will be removed, shared ones too. Nothing is marked as cooked.`, 'Clear week'); // the week in view
  acts['clear-day'] = (b) => {
    const { date } = b.dataset, full = dinners().filter((d) => d.date === date), others = slots.clearing(when.at, date), names = [...others.map(([op]) => (op.was.name === SAME ? 'Dinner with Ryan and Micaela' : op.was.name)), ...full.map((d) => d.name)];
    const shared = (full.length > 0 && person.swipes()) || others.some(([op]) => op.was.who.length > 1);
    return clear(full, others, `Clear ${spoken(date)}?`, (n) => `${n === 1 ? 'This meal is' : `These ${n} meals are`} taken off your plan: ${names.join(', ')}.${shared ? ' What you share goes for the others too.' : ''} Nothing is marked as cooked.`, 'Clear day');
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
}
