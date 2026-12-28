// The plan as a whole: clearing a week, and sending the plan or the shopping list as text to another app.
import { isDate, shortDay } from './dates.js';

// A phone sends through its own share sheet. Elsewhere the text is copied
const shares = typeof navigator !== 'undefined' && !!navigator.share && globalThis.matchMedia?.('(pointer: coarse)').matches;
export const sendWord = shares ? 'Send' : 'Copy';

export function week({ ask, when, plan0, $, esc, store, plan, recipe, acts, sheet, toast, redrawPlan, listText }) {
  const op = (row, day, from, to, link) => ({ doc: 'plan', do: 'plan', row, day, from, to, link });

  acts['clear-plan'] = async () => { // the week in view. Nothing is marked as cooked
    const n = plan().filter((d) => d.name).length;
    if (!n) return;
    if (!await ask('Clear all dinners?', `${n === 1 ? 'The dinner' : `All ${n} dinners`} planned for ${when.name()} will be removed. Nothing is marked as cooked.`, 'Clear all dinners', 'Keep them', true)) return;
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
    return copy(title, text);
  }
  async function copy(title, text) {
    try { await navigator.clipboard.writeText(text); toast(`${title} copied. Paste it into a message.`); } catch { // offer the text to copy by hand
      sheet(`<div class="shut"><h2>${esc(title)}</h2><button class="btn" data-act="close">Close</button></div><div class="in"><p class="muted" style="margin-bottom:10px">This browser did not let the site copy. The text is selected, so copy it from here.</p><textarea class="field" rows="12" readonly aria-label="${esc(title)}">${esc(text)}</textarea></div>`);
      $('#sheet textarea').select();
    }
  }
  acts['send-plan'] = () => send('Dinner plan', planText(plan()));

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

export const planText = (days) => days.filter((d) => d.name).map((d) => `${shortDay(d)}: ${d.name}`).join('\n');
