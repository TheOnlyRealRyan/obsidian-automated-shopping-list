// The date on what is in the fridge, the window to change it, and the question at the end of the week: what is finished?
// The dates come by themselves (docs/useby.js), so nothing in here has to be used for them to work.
import { norm, readKitchen } from './vault.js';
import { dayMonth, iso, plus } from './dates.js';
import { readCooks } from './cooks.js';
import { atHome } from './shop.js';
import { mainOf } from './have.js';
import { FROZEN, NONE, datesOf, keeps, longDate, readDates, sayDate, stateOf, toCheck, useBy } from './useby.js';

// What to ask about, in the order it is likely to be finished: [[title, [names]]]. used: the recipes cooked or planned this week
export function groupsOf(mine, dates, used, today) {
  const past = mine.filter((n) => dates.has(n) && stateOf(dates.get(n).date, today) === 'past'), items = used.flatMap(mainOf);
  const cooked = mine.filter((n) => !past.includes(n) && items.some((i) => norm(i) === norm(n) || atHome([n], i)));
  return [['Past the date', past], ['In this week’s meals', cooked], ['Everything else', mine.filter((n) => !past.includes(n) && !cooked.includes(n))]].filter(([, l]) => l.length);
}

export function freshness({ $, esc, cap, store, person, recipe, plannedMeals, acts, sheet, toast, refresh }) {
  const today = () => iso(new Date()), note = () => store.view().kitchen;
  let was = null, day = '', dates = new Map();
  const all = () => { if (was !== note() || day !== today()) { was = note(); day = today(); dates = datesOf(was); } return dates; };

  // ---------- the date in the list, and its window ----------

  const entry = (name) => readDates(note()).items.get(norm(name));
  const button = (name) => { // name: as the note spells it
    const d = all().get(name), say = d ? sayDate(d, today()) : entry(name)?.by === NONE ? 'no date' : keeps(name) === null ? 'keeps' : '+ date';
    return `<button type="button" class="until ${d ? stateOf(d.date, today()) : 'none'}" data-act="until" data-item="${esc(name)}" aria-label="${esc(d ? `${cap(name)}, ${longDate(d)}. Change` : `Set a use-by date for ${name}`)}">${esc(say)}</button>`;
  };
  function about(name) {
    const x = entry(name), d = useBy(name, x), days = keeps(name);
    if (d?.own) return 'You set this date.';
    if (d) return `Worked out: it usually keeps about ${days} ${days === 1 ? 'day' : 'days'}, and went in on ${dayMonth(x.in, 'long')}. The date on the pack goes first.`;
    if (x?.by === NONE) return 'You chose no date for this one.';
    return days === null ? 'This keeps for months, so it gets no date by itself.' : 'This was ticked before dates were kept, so it is not known when it went in.';
  }
  let open = '';
  function untilHtml() {
    const name = open, x = entry(name), d = useBy(name, x), days = keeps(name), set = (v, label, on = false) => `<button type="button" class="chip" data-act="until-set" data-v="${v}" aria-pressed="${on}">${label}</button>`;
    return `<p class="muted">${esc(about(name))}</p><label class="until-day"><span>Use by</span><input type="date" class="field" data-until value="${d?.date ?? ''}"></label>
      <div class="row" role="group" aria-label="Use-by date">${days !== null && x?.in ? set('auto', 'Automatic', !x.by) : ''}${days !== null && x?.in !== today() ? set('today', 'Bought today') : ''}${set('frozen', 'In the freezer')}${set(NONE, 'No date', x?.by === NONE)}</div>`;
  }
  const drawUntil = () => { const box = $('#sheet [data-until-in]'); if (box) box.innerHTML = untilHtml(); };
  const save = (o) => { store.add({ doc: 'kitchen', do: 'use-by', item: open, at: entry(open)?.in ?? '', by: '', ...o }); drawUntil(); refresh(); };
  acts.until = (b) => {
    open = b.dataset.item;
    sheet(`<div class="shut"><h2>${esc(cap(open))}</h2><button class="btn" data-act="close" autofocus>Done</button></div><div class="in stack" data-until-in>${untilHtml()}</div>`);
  };
  acts['until-set'] = (b) => {
    const { v } = b.dataset;
    save(v === 'today' ? { at: today() } : v === 'frozen' ? { by: plus(today(), FROZEN) } : v === NONE ? { by: NONE } : {});
    $(`#sheet [data-v="${v}"]`)?.focus();
  };
  document.addEventListener('change', (e) => { if (e.target.dataset.until === undefined) return; if (e.target.value) save({ by: e.target.value }); else save({}); });

  // ---------- on Sunday ----------

  const asks = () => !person.guest() && toCheck(note(), today());
  const card = () => (asks() ? '<div class="banner finished"><p><b>What is finished in the fridge?</b></p><div class="row"><button type="button" class="btn main" data-act="finished">Check</button><button type="button" class="btn" data-act="finished-none">Nothing</button></div></div>' : '');
  const used = () => {
    const now = today(), from = plus(now, -6), names = [...readCooks(store.view().history).filter((c) => c.day >= from && c.day <= now), ...plannedMeals(0).filter((m) => m.date >= from && m.date <= now)].map((x) => x.name);
    return [...new Map(names.map((n) => [norm(n), recipe(n)])).values()].filter(Boolean);
  };
  const ticked = () => [...document.querySelectorAll('#sheet [data-gone]:checked')].map((i) => i.dataset.gone);
  const foot = () => { const n = ticked().length; return n ? `Remove ${n === 1 ? '1 item' : n + ' items'}` : 'Nothing is finished'; };
  acts.finished = () => {
    const row = (n) => `<li><label><input type="checkbox" data-gone="${esc(n)}"><b>${esc(cap(n))}</b><span class="amount">${all().has(n) ? esc(sayDate(all().get(n), today())) : ''}</span></label></li>`;
    const groups = groupsOf(readKitchen(note()), all(), used(), today());
    sheet(`<div class="shut"><h2>What is finished?</h2><button class="btn" data-act="close">Later</button></div><div class="in shop-add gone-list">${groups.map(([title, list]) => `<section><h3>${title}</h3><ul class="buy">${list.map(row).join('')}</ul></section>`).join('')}<div class="foot"><button type="button" class="btn main" data-act="finished-done">${foot()}</button></div></div>`);
  };
  document.addEventListener('change', (e) => { if (e.target.dataset.gone !== undefined) $('#sheet [data-act=finished-done]').textContent = foot(); });
  const checked = { doc: 'kitchen', do: 'checked' };
  acts['finished-none'] = () => { store.add({ ...checked, at: today() }); refresh(); };
  acts['finished-done'] = () => {
    const gone = ticked(), { items, checked: was } = readDates(note()); // `was`: with Undo the question comes back too
    $('#sheet').close();
    store.add(...gone.map((item) => ({ doc: 'kitchen', do: 'kitchen', item, on: false })), { ...checked, at: today() });
    refresh();
    if (gone.length) toast(`${gone.length === 1 ? cap(gone[0]) : gone.length + ' items'} taken out of your fridge.`, ['Undo', () => store.add(...gone.map((item) => ({ doc: 'kitchen', do: 'kitchen', item, on: true, at: items.get(norm(item))?.in, by: items.get(norm(item))?.by })), { ...checked, was })], 10000);
  };
  return { button, card, dates: all };
}
