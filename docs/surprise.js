// Surprise dinners: one of the two who share the plan plans it, and everyone else sees "Surprise" until dinner time that evening.
//
// The plan itself holds the word "Surprise", so Obsidian, the calendar and anything else that reads it cannot give the dish away.
// What it really is, and whose surprise, is in the section Surprises of the note "Dinner People". Whoever planned it sees the real
// dish. Once it is dinner time the first device that syncs puts the name in the plan and takes the line out of that section.
import { getProp, norm, readPlan, readRecipe } from './vault.js';
import { readSurprises } from './people.js';
import { daysOf, isDate, iso } from './dates.js';
import { svg } from './lean.js';

export const SURPRISE = 'Surprise';
export const GIFT = svg('<path d="M4.500 11.500h15v9h-15zM3 7.500h18v4H3zM12 7.500v13M12 7.500C9 7.500 7 6.500 7 5a2 2 0 0 1 2-2c2 0 3 2.500 3 4.500zM12 7.500c3 0 5-1 5-2.500a2 2 0 0 0-2-2c-2 0-3 2.500-3 4.500z"/>');
const covered = (name) => norm(name) === norm(SURPRISE), UNDO = 15000; // ms that taking one off can be undone

export const isOpen = (rec, { today, time, dinner }) => rec.date < today || (rec.date === today && time >= dinner);

// What the page does to the plan is about real names. This turns it into what the notes hold. `recs`: Map(date -> { date, who, name }) of
// the surprises that are in the plan, `dateOf(day, row)`: the date of an op's day, `open(rec)`: everyone can see it, `back`: Map that remembers what was
// just taken off, for an Undo. An op with `tidy` is about the notes already
export function coverOps(ops, { recs, dateOf, me, open, back = new Map(), now = Date.now() }) {
  const sim = new Map(recs), out = [];
  const put = (date, rec) => { if (rec) sim.set(date, { ...rec, date }); else sim.delete(date); out.push({ doc: 'people', do: 'surprise', date, who: rec?.who ?? '', name: rec?.name ?? '' }); };
  for (const op of ops) {
    if (op.do === 'surprise') { if (op.name) sim.set(op.date, op); else sim.delete(op.date); out.push(op); continue; }
    if (op.tidy || !['plan', 'weeks'].includes(op.doc) || !['plan', 'swap'].includes(op.do)) { out.push(op); continue; }
    const date = dateOf(op.day, op.row), rec = sim.get(date);
    if (op.do === 'swap') {
      const date2 = dateOf(op.day2, op.row2), other = sim.get(date2);
      if (!rec && !other) { out.push(op); continue; }
      if (!rec || !other) out.push({ ...op, ...(rec && { from: SURPRISE, fromLink: false }), ...(other && { to: SURPRISE, toLink: false }) });
      put(date, other); put(date2, rec);
      continue;
    }
    if (!rec) {
      const was = back.get(date);
      if (was && op.to && now - was.at < UNDO && [norm(was.rec.name), norm(SURPRISE)].includes(norm(op.to))) { out.push({ ...op, to: SURPRISE, link: false }); put(date, was.rec); back.delete(date); } else out.push(op);
    } else if (op.from === undefined) { // written over whatever is there, for a day that is over
      out.push(op);
      if (open(rec) || !op.to) put(date, null);
    } else if (![norm(rec.name), norm(SURPRISE)].includes(norm(op.from))) out.push(op); // it is about something that is no longer there, and will be refused
    else if (op.to && [norm(rec.name), norm(SURPRISE)].includes(norm(op.to))) continue;
    else if (op.to && rec.who === me && !open(rec)) put(date, { ...rec, name: op.to }); // another dish, still a surprise
    else { out.push({ ...op, from: SURPRISE }); back.set(date, { rec, at: now }); put(date, null); }
  }
  return out;
}

export function surprises({ store, person, esc, acts, refresh, prefs, partner, recipe, raw }) { // raw(): the notes as they are, { plan, weeks }
  let read = {};
  const all = () => { const text = store.view().people; if (read.text !== text) read = { text, by: new Map(readSurprises(text).map((s) => [s.date, s])) }; return read.by; };
  const clock = () => { const d = new Date(), v = store.view(), set = String(getProp(v.ours?.weeks ?? v.weeks, 'dinner time') || ''); return { today: iso(d), time: d.toTimeString().slice(0, 5), dinner: /^\d{1,2}:\d\d$/.test(set) ? set.padStart(5, '0') : '18:30' }; };
  const open = (rec) => isOpen(rec, clock());

  // A day as this person may see it. `cell`: what the note holds for it, when `d` has the name filled in already
  function show(d, cell = d.name) {
    const rec = d.date && covered(cell) ? all().get(d.date) : null;
    if (!rec || ![norm(rec.name), norm(SURPRISE)].includes(norm(d.name))) return d;
    if (open(rec)) return { ...d, name: rec.name };
    return rec.who === person.me() ? { ...d, name: rec.name, surprise: { who: rec.who, mine: true } } : { ...d, name: SURPRISE, surprise: { who: rec.who, hidden: true, name: rec.name } };
  }
  const name = (date, cell) => show({ date, name: cell }).name;

  const cells = () => { const { plan, weeks } = raw(); return { plan: daysOf(0, { plan, weeks }).map((d, row) => ({ ...d, row })), weeks }; };
  const cellOf = (date, c) => (c.plan.find((d) => d.date === date) ?? c.weeks.days.get(date))?.name ?? '';
  const back = new Map();
  store.cover = (ops) => {
    if (!all().size && !back.size && !ops.some((op) => op.do === 'surprise')) return ops;
    const c = cells(), recs = new Map([...all()].filter(([date]) => covered(cellOf(date, c))));
    return coverOps(ops, { recs, me: person.me(), open, back, dateOf: (day, row) => (isDate(day) ? day : c.plan[row]?.date) });
  };

  // ---------- making one, and giving it away ----------

  const can = (d) => !!partner() && !!d?.date && !!d.name && !d.surprise?.hidden && !open({ date: d.date }); // `d`: a day of the plan
  // [change, undo] pairs, for a dinner that is in the plan by its own name, or the other way round
  function steps(d, on) {
    const me = person.me(), rec = (n) => ({ doc: 'people', do: 'surprise', date: d.date, who: n ? me : '', name: n }), cell = (from, to) => ({ doc: 'plan', do: 'plan', row: d.row, day: d.day, from, to, link: to !== SURPRISE && !!recipe(to), tidy: true });
    const hide = [[rec(d.name), rec('')], [cell(d.name, SURPRISE), cell(SURPRISE, d.name)]];
    return on ? hide : hide.map(([a, z]) => [z, a]).reverse();
  }
  const button = (d) => (can(d) ? `<button type="button" class="icon gift" data-act="surprise" data-row="${d.row}" data-date="${d.date}" aria-pressed="${!!d.surprise}" title="${d.surprise ? `A surprise for ${esc(partner())}. Tap to show it` : `Keep it a surprise for ${esc(partner())}`}" aria-label="Surprise for ${esc(partner())}">${GIFT}</button>` : '');
  acts.surprise = (b) => { const d = daysNow(b.dataset.date); if (can(d)) { store.add(...steps(d, !d.surprise).map(([op]) => op)); refresh(); } };
  let daysNow = () => null;

  // After a sync: what everyone may see goes into the plan by its own name
  function reveal() {
    if (store.own || !partner() || !store.connected || !store.s.synced || !store.knows('weeks') || !store.knows('people')) return;
    const c = cells(), ops = [];
    for (const rec of all().values()) {
      if (!open(rec)) continue;
      const link = !!recipe(rec.name), d = c.plan.find((x) => x.date === rec.date && covered(x.name)), note = c.weeks.days.get(rec.date);
      if (d) ops.push({ doc: 'plan', do: 'plan', row: d.row, day: d.day, from: SURPRISE, to: rec.name, link, tidy: true });
      if (note && covered(note.name)) ops.push({ doc: 'weeks', do: 'plan', day: rec.date, from: SURPRISE, to: rec.name, link, said: note.said, tidy: true });
      ops.push({ doc: 'people', do: 'surprise', date: rec.date, who: '', name: '' });
    }
    if (ops.length) store.add(...ops);
  }

  // ---------- what the others see of it ----------

  let known = {};
  function secret(rec) { // the recipe behind it, to check it for allergies only. It is one of those who share the plan
    const found = store.view().books.recipe.get(norm(rec.name));
    if (!found) return null;
    if (known.text !== found.text) known = { text: found.text, r: readRecipe(found.name, found.text) };
    return known.r;
  }
  const warning = (s) => (s?.hidden ? prefs.warning(secret(s)) : '');
  const tag = (s) => (!s ? '' : s.mine ? `Surprise for ${partner()}` : `From ${s.who}, shown at ${clock().dinner}`);
  const hidden = () => [...all().values()].filter((rec) => !open(rec) && rec.who !== person.me()); // the ones this person must not see
  const mine = (dish) => [...all().values()].some((rec) => !open(rec) && rec.who === person.me() && norm(rec.name) === norm(dish));
  const hides = (dish) => !store.own && hidden().some((rec) => norm(rec.name) === norm(dish));

  return { show, name, mine, can, steps, button, reveal, warning, tag, hidden, hides, days: (fn) => { daysNow = fn; } };
}
