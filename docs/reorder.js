// Reorder dinners: the days of a week stay where they are, and the dinners are dragged from one to another.
import { norm } from './vault.js';
import { gone, shortDay } from './dates.js';

// The swaps that turn one order of names into another: [[i, j]]. Each one is written whole or not at all, so no dinner can get lost halfway
export function swapsOf(names, order) { // order[i] is the place that the dinner of day i comes from
  const at = names.map((_, i) => i), out = [];
  order.forEach((want, i) => {
    const j = at.indexOf(want);
    if (j === i) return;
    if (norm(names[at[i]]) !== norm(names[at[j]])) out.push([i, j]);
    [at[i], at[j]] = [at[j], at[i]];
  });
  return out;
}

const GRIP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7.500h14M5 12h14M5 16.500h14"/></svg>';

export function reorder({ sides, $, esc, store, plan, recipe, node, fullDay, acts, sheet, toast, redrawPlan, meal }) {
  const open = () => plan().map((d, row) => ({ ...d, row })).filter((d) => !gone(d)); // a day that is over keeps its dinner
  const can = () => open().length > 1 && open().some((d) => d.name);
  let days = [];

  acts.reorder = () => {
    if (!can()) return toast('There are no dinners left to reorder this week.');
    days = open();
    sheet(`<div class="shut"><h2>Reorder dinners</h2><button class="btn" data-act="close">Close</button></div><div class="in"><p class="muted">Drag a dinner to another day. The ones in between move along.</p>
      <div class="sort"><ul aria-hidden="true">${days.map((d) => `<li>${esc(shortDay(d))}</li>`).join('')}</ul><ol data-sort>${days.map((d, i) => `<li data-from="${i}"${d.name ? '' : ' class="vacant"'}>${node(recipe(d.name), d.name ? '' : 'empty')}<span>${esc(d.name || 'Nothing planned')}</span><button type="button" class="icon" data-grip title="Drag to move">${GRIP}</button></li>`).join('')}</ol></div>
      <p class="hide" role="status" data-said></p><div class="row" style="margin-top:18px"><button class="btn main" data-act="reorder-save">Save order</button><button class="btn" data-act="close">Cancel</button></div></div>`);
    label();
  };

  const items = () => [...document.querySelectorAll('[data-sort] > li')];
  const nameOf = (li) => days[li.dataset.from].name || 'Nothing planned';
  function label() { items().forEach((li, i) => $('[data-grip]', li).setAttribute('aria-label', `${nameOf(li)}, ${fullDay(days[i].day)}. Drag, or use the up and down arrow keys.`)); }
  function place(li, to) { // puts one dinner on the day at place `to`
    const all = items(), from = all.indexOf(li);
    if (to === from || to < 0 || to >= all.length) return;
    all[to][to > from ? 'after' : 'before'](li);
    label();
  }

  acts['reorder-save'] = () => {
    const list = days, order = items().map((li) => Number(li.dataset.from)), swaps = swapsOf(list.map((d) => d.name), order), now = list.map((d) => d.name);
    $('#sheet').close();
    if (!swaps.length) return;
    const op = ([i, j]) => {
      const o = { doc: 'plan', do: 'swap', row: list[i].row, day: list[i].day, from: now[i], row2: list[j].row, day2: list[j].day, to: now[j], fromLink: !!recipe(now[i]), toLink: !!recipe(now[j]) };
      [now[i], now[j]] = [now[j], now[i]];
      return o;
    };
    // what is known about a dinner without a recipe moves along with it
    const along = list.some((d) => meal.entry(d.date, d.name)) ? ([i, j]) => [{ doc: 'meals', do: 'meal-swap', date: list[i].date, date2: list[j].date }] : () => [], both = (s) => [op(s), ...along(s)];
    const moved = order.flatMap((from, i) => (from === i ? [] : sides(list[from].date).map((s) => ({ s, to: { ...s, date: list[i].date } })))), slot = (was, to) => ({ doc: 'mealplan', do: 'slot', was, to }); // first all off and then all on, as two days can have the same side
    store.add(...swaps.flatMap(both), ...moved.map((m) => slot(m.s, null)), ...moved.map((m) => slot(null, m.to))); redrawPlan();
  };

  // ---------- dragging: by the stripes with a finger, so that the rest still scrolls, and by the whole row with a mouse ----------

  let held = null;
  document.addEventListener('pointerdown', (e) => {
    const li = e.target.closest?.('[data-sort] > li');
    if (!li || held || !e.isPrimary || e.button || (e.pointerType !== 'mouse' && !e.target.closest('[data-grip]'))) return;
    if (e.pointerType === 'mouse') e.preventDefault(); // no text is selected
    const all = items(), from = all.indexOf(li);
    held = { li, all, from, to: from, id: e.pointerId, y: e.clientY, tops: all.map((x) => x.offsetTop) };
    li.setPointerCapture(e.pointerId); li.classList.add('held'); li.parentElement.classList.add('moving');
  });
  document.addEventListener('pointermove', (e) => {
    if (e.pointerId !== held?.id) return;
    const { li, all, from, tops } = held, y = Math.max(tops[0] - tops[from], Math.min(tops.at(-1) - tops[from], e.clientY - held.y)), step = tops[1] - tops[0];
    const to = Math.round((tops[from] + y - tops[0]) / step);
    li.style.transform = `translateY(${y}px)`;
    if (to !== held.to) navigator.userActivation?.hasBeenActive && navigator.vibrate?.(6);
    held.to = to;
    all.forEach((x, i) => { if (x !== li) x.style.transform = i > from && i <= to ? `translateY(${-step}px)` : i < from && i >= to ? `translateY(${step}px)` : ''; });
  });
  const drop = (e) => {
    if (e.pointerId !== held?.id) return;
    const { li, all, to } = held; held = null;
    li.classList.remove('held'); li.parentElement?.classList.remove('moving');
    for (const x of all) x.style.transform = '';
    if (e.type === 'pointerup' && li.isConnected) place(li, to);
  };
  document.addEventListener('pointerup', drop);
  document.addEventListener('pointercancel', drop);
  document.addEventListener('keydown', (e) => {
    const li = e.target.closest?.('[data-grip]')?.closest('li'), way = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!li || !way) return;
    e.preventDefault();
    place(li, items().indexOf(li) + way);
    $('[data-grip]', li).focus();
    $('[data-said]').textContent = `${nameOf(li)}: ${fullDay(days[items().indexOf(li)].day)}`;
  });

  return { can };
}
