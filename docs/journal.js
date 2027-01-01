// Scoring a dinner, the cooking clock, On this day, and the two Analytics sections built on them:
// the monthly report, and the passport with the badges. The counting is in cooks.js, the pictures in story.js.
import { norm } from './vault.js';
import { filters, history } from './vault-scripts.js';
import { groupLink } from './sidebar.js';
import { bars } from './charts.js';
import { BIN, PENCIL } from './lean.js';
import { at, badges, best, bookOf, dayOf, dinnersOf, howLong, monthName, monthsOf, onThisDay, passport, readCooks, report, reportMonth, slides, streaks } from './cooks.js';
import { scrapbook } from './scrapbook.js';
import { drawSlide, fonts, pictures } from './story.js';

const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1-5.4-3-5.4 3 1.1-6.1L3.2 9.6l6.1-.8z"/></svg>';
const num = (n) => String(Math.round(n * 10) / 10);
const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const ICONS = { first: 'M12 5v14M5 12h14', week5: 'M4 11l8-7 8 7v9H4z', days3: 'M5 19V13M12 19V9M19 19V5', days7: 'M3 17l5-6 4 3 8-9M15 5h5v5', weeks4: 'M4 6h16v14H4zM4 10.500h16M8 3v4M16 3v4', new10: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM15.500 8.500l-2 5-5 2 2-5z', new30: 'M5 4.500A1.500 1.500 0 0 1 6.500 3H19v18H6.500A1.500 1.500 0 0 1 5 19.500zM9 8h6', all25: 'M5 10h14v5a5 5 0 0 1-5 5h-4a5 5 0 0 1-5-5zM9 3v4M15 3v4', all100: 'M7 4h10v6a5 5 0 0 1-10 0zM12 15v5M8 20h8M7 6H4c0 3 1 4 3 4M17 6h3c0 3-1 4-3 4', place5: 'M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11zM12 8.500v3', place10: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18', clock1: 'M12 6a7.500 7.500 0 1 0 0 15 7.500 7.500 0 0 0 0-15zM12 10v4l2.500 1.500M9.500 3h5', clock10: 'M13 3L5 13.500h6L10 21l9-11h-6.500z', score10: 'M12 3.200l2.700 5.600 6.100.8-4.500 4.200 1.100 6.100-5.400-3-5.400 3 1.100-6.100L3.2 9.6l6.1-.8z', back: 'M4 12a8 8 0 1 0 3-6.200M4 4v5h5' };

export function journal(app) {
  const { $, esc, keep, store, recipes, recipe, recipeDoc, node, link, time, acts, forms, shared, sheet, toast, refresh, PARTS } = app;
  const today = () => dayOf(new Date()), me = () => app.person?.me?.() || '';
  const date = (day, year = true) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}) }); };
  const goalOf = (r) => filters.minutes(time(r)); // without "plus 2 h marinating", which nobody races
  let saved = {}, known = {};
  const rows = () => { const text = store.view().history; if (saved.text !== text) saved = { text, rows: readCooks(text) }; return saved.rows; };
  const book = () => { const all = recipes(); if (known.all !== all) known = { all, of: bookOf(all, goalOf) }; return known.of; };
  const rowsOf = (name) => rows().filter((x) => norm(x.name) === norm(name));
  const earned = () => new Map(badges(rows(), book(), PARTS).filter((b) => b.day).map((b) => [b.id, b]));
  const op = (x, more) => ({ doc: 'history', do: 'rate', name: x.name, at: at(x), ...more });
  const small = (n) => `<span class="score">${STAR}${num(n)}</span>`;

  // ---------- one window for a cook: its date, score, note and minutes ----------

  const log = (name, x, on, was) => ({ doc: 'history', do: 'cook', on, name, at: at(x), was, ...(recipe(name) ? {} : { link: name }) });
  const prop = (r, value) => ({ doc: recipeDoc(r.name), do: 'prop', key: 'last made', value });
  const stamp = (x) => x.day + 'T' + (x.time || '00:00') + ':00';
  const onDay = (name, day) => rowsOf(name).filter((x) => x.day === day).at(-1);
  const full = (x) => new Date(x.day + 'T12:00').toLocaleDateString('en-ZA', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
  let news = ''; // what saving brought, for the message that also has the Undo

  // `when` is the cook to change, without it one is added. `fresh`: it was put in the history just now, { was: badges before it, undo }.
  // `done`: straight after cooking
  function entry(name, when, { fresh, minutes, done } = {}) {
    const x = when ? rowsOf(name).find((r) => at(r) === when) : null;
    if (when && !x) return false;
    const mine = x?.ratings.find((r) => norm(r.who) === norm(me()))?.n ?? null, others = x?.ratings.filter((r) => norm(r.who) !== norm(me())) ?? [];
    const got = fresh ? [...earned().values()].filter((b) => !fresh.was.has(b.id)) : [], goal = name && book()(name).goal, c = !x && name ? clock.read(name) : null;
    const said = x?.minutes ? raced(x) : done && c ? raced({ name, minutes: c.minutes }, rowsOf(name)) : '', before = !x && !done && name ? [...rowsOf(name)].reverse() : [];
    sheet(`<div class="shut"><h2>${fresh || done ? 'How was it?' : x ? 'Change this date' : name ? 'Add a date' : 'Add a past date'}</h2><button class="btn" data-act="close">${fresh || done ? 'Not now' : 'Close'}</button></div><div class="in">
      ${name ? `<p><b>${esc(name)}</b>${fresh || said ? `<br><span class="muted">${esc([fresh && date(x.day), said].filter(Boolean).join(', '))}</span>` : ''}</p>` : ''}
      ${got.map((b) => `<p class="earned">${badgeIcon(b.id)}<span><b>Badge earned: ${esc(b.title)}</b><br>${esc(b.text)}</span></p>`).join('')}
      <form data-form="score" data-name="${esc(name ?? '')}" data-at="${x ? esc(at(x)) : ''}">
      ${name ? '' : `<label><span>Recipe</span><select class="field" name="name" style="width:100%" required><option value="">Choose a recipe</option>${recipes().map((r) => `<option>${esc(r.name)}</option>`).join('')}</select></label>`}
      ${fresh ? '' : `<label><span>Cooked on</span><input class="field" type="date" name="day" max="${today()}" value="${x?.day ?? today()}" required><small class="known" role="status"></small></label>`}
      <fieldset><legend>Score${me() ? ' from ' + esc(me()) : ''}</legend><div class="stars">${[1, 2, 3, 4, 5].map((n) => `<label title="${n} out of 5"><input type="radio" name="rating" value="${n}" data-act="star"${mine && Math.round(mine) === n ? ' checked data-on="1"' : ''} aria-label="${n} out of 5">${STAR}</label>`).join('')}</div>${others.length ? `<p class="muted">${esc(others.map((r) => `${r.who || 'Household'} gave ${num(r.n)}`).join(', '))}</p>` : ''}</fieldset>
      ${scrap.field(x)}
      <label><span>What to change next time</span><textarea class="field" name="next" rows="2" maxlength="600" placeholder="Less salt, 10 minutes longer in the oven">${esc(x?.next ?? '')}</textarea></label>
      <label><span>Minutes it took</span><input class="field short" name="minutes" type="number" inputmode="numeric" min="1" max="1440" value="${x?.minutes ?? minutes ?? (c?.done ? c.minutes : '')}">${goal ? `<small>The recipe says ${goal} min.</small>` : ''}</label>
      <p class="problem" role="alert"></p><div><button class="btn main">${x ? 'Save' : 'Add to history'}</button></div></form>
      ${before.length ? `<section class="earlier"><h3>Earlier dates</h3><ul class="list dates">${before.map((b) => `<li><span>${esc(full(b))}${b.minutes ? `<small class="muted">${b.minutes} min</small>` : ''}</span>${b.score === null ? '' : small(b.score)}<button class="icon" data-act="score" data-name="${esc(b.name)}" data-at="${esc(at(b))}" aria-label="Change ${esc(full(b))}" title="Change">${PENCIL}</button><button class="icon" data-act="date-off" data-name="${esc(b.name)}" data-at="${esc(at(b))}" aria-label="Remove ${esc(full(b))}" title="Remove">${BIN}</button></li>`).join('')}</ul></section>` : ''}</div>`, '', fresh ? () => { toast(`${x.name} marked as cooked.${news ? ' ' + news : ''}`, ['Undo', fresh.undo], 10000); news = ''; } : null);
    news = '';
    already();
    if (x?.photo) queueMicrotask(refresh); // fills in the photo
    return true;
  }
  const scrap = scrapbook({ ...app, rows, today, date: (day) => date(day), small, entry: (...a) => { entry(...a); refresh(); } });
  function already() { // a new entry on a date that is there already goes with that cook, so nothing counts twice
    const f = $('#sheet [data-form=score]'), el = f && $('.known', f);
    if (el) el.textContent = !f.dataset.at && onDay(f.dataset.name || f.elements.name.value, f.elements.day.value) ? 'Already in the history. What you fill in is saved with that date.' : '';
  }
  document.addEventListener('change', (e) => { if (e.target.closest('#sheet [data-form=score]')) already(); });
  acts.score = (b) => entry(b.dataset.name, b.dataset.at);
  acts.dates = (b) => entry(b.dataset.name);

  acts['date-off'] = (b) => {
    const { name } = b.dataset, r = recipe(name), gone = rowsOf(name).find((x) => at(x) === b.dataset.at);
    if (!gone) return entry(name);
    const old = r?.made, left = rowsOf(name).filter((x) => x !== gone).at(-1), moves = r && isLast(r, gone); // the one before takes its place in the note
    store.add(log(name, gone, false), ...(moves ? [prop(r, left ? stamp(left) : '')] : []));
    entry(name);
    toast(`${date(gone.day, false)} removed.`, ['Undo', () => { store.add(log(name, gone, true), op({ ...gone, name }, { ratings: gone.ratings, minutes: gone.minutes, next: gone.next, photo: gone.photo }), ...(moves ? [prop(r, old)] : [])); if ($('#sheet .earlier, #sheet [data-form=score][data-at=""]')) entry(name); }], 10000);
  };
  const isLast = (r, x) => { const last = history.split(r.made); return !!last && last.day === x.day && (!x.time || last.time === x.time); }; // it is the date in the note

  // Every cook of some dates, out of the history with all that is known about it: { cooks, ops, back: what undoes them }
  function wipe(dates) {
    const cooks = rows().filter((x) => dates.includes(x.day)), ops = cooks.map((x) => log(x.name, x, false));
    const back = cooks.flatMap((x) => [log(x.name, x, true), op(x, { ratings: x.ratings, minutes: x.minutes, next: x.next, photo: x.photo })]);
    for (const r of new Set(cooks.filter((x) => recipe(x.name) && isLast(recipe(x.name), x)).map((x) => recipe(x.name)))) { // the last one that stays is the date in the note now
      const last = rowsOf(r.name).filter((x) => !cooks.includes(x)).sort((a, b) => (at(a) < at(b) ? -1 : 1)).at(-1);
      ops.push(prop(r, last ? stamp(last) : '')); back.push(prop(r, r.made));
    }
    return { cooks: cooks.map((x) => ({ date: x.day, name: x.name })), ops, back };
  }

  function add(name, day) { // -> { x: the new cook, undo }
    if (day === today()) { setClock(name, null); const { at: when, undo } = app.cookedNow(name); return { x: { name, ...history.split(when) }, undo }; }
    const r = recipe(name), old = r?.made, last = history.split(old), x = { name, day, time: '' }, later = r && (!last || last.day < day); // the note keeps the latest date
    store.add(log(name, x, true, old), ...(later ? [prop(r, stamp(x))] : []));
    return { x, undo: () => store.add(log(name, x, false), ...(later ? [prop(r, old)] : [])) };
  }
  function move(x, day) { // the same cook on another date, with all that is known about it
    const r = recipe(x.name), to = { ...x, day }, last = r && [...rowsOf(x.name).filter((y) => y !== x), to].sort((a, b) => (at(a) < at(b) ? -1 : 1)).at(-1), now = r && history.split(r.made);
    store.add(log(x.name, x, false), log(x.name, to, true), op(to, { ratings: x.ratings, minutes: x.minutes, next: x.next, photo: x.photo }), ...(r && (isLast(r, x) || !now || now.day < day) ? [prop(r, stamp(last))] : []));
    return to;
  }

  acts.star = (b) => { const on = b.dataset.on; for (const el of b.form.querySelectorAll('[data-act=star]')) delete el.dataset.on; if (on) b.checked = false; else b.dataset.on = 1; }; // the chosen star again takes the score away
  forms.score = (f, d, say) => {
    const name = f.dataset.name || String(d.get('name') ?? ''), min = String(d.get('minutes')).trim(), next = String(d.get('next'));
    let x = f.dataset.at ? rowsOf(name).find((r) => at(r) === f.dataset.at) : null, undo = null;
    if (f.dataset.at && !x) return say('This date is no longer in the cooking history.');
    if (!name) return say('Choose a recipe.');
    const day = d.has('day') ? history.split(d.get('day'))?.day : x.day;
    if (!day) return say('Choose a date.');
    if (day > today()) return say('That date has not been yet.');
    if (x && day !== x.day && onDay(name, day)) return say(`${name} is already in the history on ${date(day)}.`);
    if (min && !(Number(min) >= 1 && Number(min) <= 1440)) return say('Give the time in whole minutes, up to 1440.');
    const before = earned(), first = best(rows(), name), minutes = min ? Math.round(Number(min)) : 0, isNew = !x;
    if (x && day !== x.day) x = move(x, day);
    if (!x) x = onDay(name, day);
    if (!x) ({ x, undo } = add(name, day));
    const was = x.ratings?.find((r) => norm(r.who) === norm(me()))?.n ?? 0, rating = Number(d.get('rating')) || 0, more = { who: me() };
    if (rating !== Math.round(was) && (rating || !isNew)) more.rating = rating;
    if (next.trim() || !isNew) more.next = next; // a new entry on a date that was there leaves what it does not fill in
    if (minutes || !isNew) more.minutes = minutes;
    if (Object.keys(more).length > 1) store.add(op(x, more));
    scrap.save({ ...x, name });
    const got = [...earned().values()].filter((b) => !before.has(b.id));
    news = got.length ? `Badge earned: ${got.map((b) => b.title).join(', ')}.` : minutes && first && at(first) !== at(x) && minutes < first.minutes ? `A personal best: ${minutes} min.` : '';
    $('#sheet').close();
    if (undo) { toast(`${name} added to the history.${news ? ' ' + news : ''}`, ['Undo', undo], 10000); news = ''; }
  };

  // ---------- the clock ----------

  const FORGET = 12 * 3600000; // a clock left running overnight says nothing
  const clocks = () => Object.fromEntries(Object.entries(keep.get('clocks', {})).filter(([, c]) => Date.now() - c.from < FORGET));
  const setClock = (name, c) => { const all = clocks(); if (c) all[norm(name)] = c; else delete all[norm(name)]; keep.set('clocks', all); };
  const seconds = (c) => Math.max(0, Math.floor(((c.to ?? Date.now()) - c.from) / 1000));
  const show = (s) => { const p = (n) => String(n).padStart(2, '0'), h = Math.floor(s / 3600); return (h ? h + ':' + p(Math.floor((s % 3600) / 60)) : Math.floor(s / 60)) + ':' + p(s % 60); };
  function raced(x, others = rowsOf(x.name).filter((r) => r !== x)) { // "42 min, 3 min faster than the recipe, a personal best"
    const goal = book()(x.name).goal, by = goal && goal - x.minutes, top = best(others, x.name);
    return [`${x.minutes} min`, by ? `${Math.abs(by)} min ${by > 0 ? 'faster' : 'slower'} than the recipe` : by === 0 ? 'the same as the recipe' : '', top && x.minutes < top.minutes ? 'a personal best' : ''].filter(Boolean).join(', ');
  }
  let box = null, racing = null, ticking = 0;
  function clockHtml() {
    const c = clocks()[norm(racing.name)], goal = goalOf(racing), top = best(rows(), racing.name);
    const aim = [goal ? `the recipe says ${goal} min` : '', top ? `your best is ${top.minutes} min` : ''].filter(Boolean).join(', ');
    const words = aim && aim[0].toUpperCase() + aim.slice(1);
    if (!c) return `<span>${words}</span><button class="btn" data-act="clock-start">Start the clock</button>`;
    return `<b role="timer">${show(seconds(c))}</b><span>${words}</span><button class="btn" data-act="clock-stop">${c.to ? 'Clear the clock' : 'Stop the clock'}</button>`;
  }
  function drawClock() { if (box?.isConnected) box.innerHTML = clockHtml(); }
  acts['clock-start'] = () => { setClock(racing.name, { from: Date.now() }); drawClock(); };
  acts['clock-stop'] = () => { const c = clocks()[norm(racing.name)]; setClock(racing.name, c && !c.to ? { ...c, to: Date.now() } : null); drawClock(); };
  const clock = {
    open(el, r) { // the strip in the cooking view
      box = el; racing = r; drawClock(); clearInterval(ticking);
      ticking = setInterval(() => { if (!box.isConnected || !box.closest('dialog').open) return clearInterval(ticking); const c = clocks()[norm(racing.name)], b = $('b', box); if (c && b) b.textContent = show(seconds(c)); }, 1000);
    },
    finish(name) { const c = clocks()[norm(name)]; if (c && !c.to) setClock(name, { ...c, to: Date.now() }); return clock.read(name); },
    read(name) { const c = clocks()[norm(name)]; return c ? { minutes: Math.max(1, Math.round(seconds(c) / 60)), done: !!c.to } : null; },
  };

  // Called around marking a dinner as cooked: `before` ahead of the change, and what it returns afterwards
  function before(name) {
    const was = earned();
    return (when, undo) => { // `when` as the history writes it
      const c = clock.read(name);
      if (c?.done) store.add({ doc: 'history', do: 'rate', name, at: when, minutes: c.minutes }); // a stopped clock counts even when the score is skipped
      setClock(name, null);
      if (!entry(name, when, { fresh: { was, undo }, minutes: c?.minutes })) toast(name + ' marked as cooked.', ['Undo', undo], 10000);
    };
  }

  // ---------- on the recipe's page and the plan ----------

  const props = (r) => {
    const mine = rowsOf(r.name), scored = mine.filter((x) => x.score !== null), top = best(mine, r.name), goal = goalOf(r);
    return [['Score', scored.length ? `${small(scored.reduce((n, x) => n + x.score, 0) / scored.length)} <span class="muted">from ${count(scored.length, 'dinner')}</span>` : ''],
      ['Best time', top ? `${top.minutes} min${goal && top.minutes < goal ? `, ${goal - top.minutes} min faster than the recipe` : ''}` : '']];
  };
  const notes = (r) => { const list = rowsOf(r.name).filter((x) => x.next).reverse().slice(0, 3); return list.length ? `<div class="callout"><h2>Next time</h2>${list.map((x) => `<p>${esc(x.next).replace(/\n/g, '<br>')} <small class="muted">${esc(date(x.day))}</small></p>`).join('')}</div>` : ''; };

  shared.today = () => {
    const now = today(), was = onThisDay(dinnersOf(rows(), book(), PARTS).filter((x) => recipe(x.name)), now), before = reportMonth(rows(), now);
    const news = before < now.slice(0, 7) && Number(now.slice(8)) <= 7 && keep.get('report seen', '') !== before;
    return (news ? `<div class="nudge"><p><b>Your ${esc(monthName(before))} report is ready.</b></p><a class="btn" href="#/analytics/month">See the report</a></div>` : '')
      + (was ? `<div class="nudge"><div><h2>${was.off ? 'Around this day' : 'On this day'}</h2><p>${node(recipe(was.name))}<a href="${esc(link(was.name))}">${esc(recipe(was.name).name)}</a></p><p class="muted">${esc(date(was.day))}${was.score ? `, scored ${num(was.score)} of 5` : ''}</p></div><button class="btn" data-act="planit" data-name="${esc(recipe(was.name).name)}">Plan it again</button></div>` : '');
  };

  // ---------- the monthly report ----------

  let month = null, story = [];
  const card = (title, body, { cls = '', note = '', side = '' } = {}) => `<section class="card ${cls}"><header><div><h2>${title}</h2>${note ? `<p>${note}</p>` : ''}</div>${side}</header>${body}</section>`;
  const badgeIcon = (id) => `<svg class="medal" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[id]}"/></svg>`;
  const dish = (name, end) => { const r = recipe(name); return `<li>${r ? `<a href="${esc(link(r.name))}">${node(r)}<span>${esc(r.name)}</span></a>` : `<span>${esc(name)}</span>`}<small>${end}</small></li>`; };
  const pickMonth = (all) => { const list = monthsOf(all); return month && list.includes(month) ? month : reportMonth(all, today()); };
  const canShare = () => { try { return matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [new File(['x'], 'x.png', { type: 'image/png' })] }); } catch { return false; } };

  const sections = [{
    id: 'month', label: 'Monthly report',
    side: (all) => (all.length ? `<select class="field" data-month aria-label="Month">${monthsOf(all).map((m) => `<option value="${m}"${m === pickMonth(all) ? ' selected' : ''}>${monthName(m)}</option>`).join('')}</select>` : ''),
    html(all, made) { // made: the example dates
      if (!all.length) return `<div class="cards">${card('Monthly report', '<p class="nothing">The first report starts here once a dinner is in the history.</p>', { cls: 'full' })}</div>`;
      const r = report(all, recipes(), pickMonth(all), today(), { parts: PARTS, goalOf }), top = r.top[0];
      if (r.over && !made) keep.set('report seen', r.month);
      story = slides(r);
      const tile = (label, value, more = '') => `<div class="tile"><dl><dt>${label}</dt><dd>${value}</dd>${more ? `<dd class="more">${more}</dd>` : ''}</dl></div>`;
      const strip = `<div class="story" tabindex="0" role="group" aria-label="Story, ${count(story.length, 'picture')}">${story.map((s, i) => `<canvas data-slide="${i}" role="img" aria-label="${esc([s.over, s.big, s.text, ...(s.rows ?? []).map((x) => x.join(' '))].filter(Boolean).join(', '))}" data-key="${esc(JSON.stringify(s))}"></canvas>`).join('')}</div>`;
      return `<div class="cards">${card(`${monthName(r.month)} as a story`, strip, { cls: 'full', note: r.over ? 'Swipe through it, or send it on' : 'The month so far. It fills in as you cook', side: `<button class="btn main" data-act="story">${canShare() ? 'Share story' : 'Save as picture'}</button>` })}</div>
      <div class="tiles month">${tile('Dinners cooked', r.total, r.diff === null ? '' : r.diff === 0 ? 'same as the month before' : `${Math.abs(r.diff)} ${r.diff > 0 ? 'more' : 'fewer'} than the month before`)}${tile('Different dishes', r.different, r.tried.length ? count(r.tried.length, 'first attempt') : '')}
        ${tile('Best streak', count(r.streak, 'day'))}${tile('Average score', r.score === null ? 'None yet' : num(r.score) + ' of 5', r.scored[0] ? `best: ${esc(r.scored[0].name)}` : '')}</div>
      <div class="cards">${top ? card('Top dishes', bars(r.top.slice(0, 6).map((x) => ({ label: x.label, n: x.n, href: recipe(x.label) && link(x.label) }))), { note: 'Times cooked' }) : ''}${r.cuisines.length ? card('Cuisines', bars(r.cuisines.slice(0, 6).map((x) => ({ ...x, href: groupLink('cuisine:' + norm(x.label)) }))), { note: 'Times cooked' }) : ''}
        ${r.wait.length ? card('Longest neglected', `<ul class="waits">${r.wait.slice(0, 5).map((x) => dish(x.name, howLong(x.days))).join('')}</ul>`, { note: `Time since it was last cooked, on ${date(r.end, false)}` }) : r.untried.length ? card('Still to try', `<ul class="chips">${r.untried.slice(0, 8).map((x) => `<li><a class="chip" href="${esc(link(x.name))}">${node(x)}${esc(x.name)}</a></li>`).join('')}</ul>`, { note: `${count(r.untried.length, 'recipe')} not cooked yet` }) : ''}
        ${r.wins.length ? card('Beat the clock', `<ul class="waits">${r.wins.slice(0, 5).map((x) => dish(x.name, `${x.minutes} min, ${x.by} faster`)).join('')}</ul>`, { note: 'Faster than the recipe says' }) : ''}
        ${made ? '' : shared.monthMacros?.(r.month, card) ?? ''}
        ${r.badges.length ? card('Badges earned', `<ul class="medals">${r.badges.map((b) => medal(b)).join('')}</ul>`, { side: '<a href="#/analytics/badges">All badges</a>' }) : ''}
        ${r.notes.length ? card('To change next time', `<ul class="waits">${r.notes.map((x) => dish(x.name, esc(x.next).replace(/\n/g, '<br>'))).join('')}</ul>`) : ''}</div>`;
    },
  }, {
    id: 'badges', label: 'Badges',
    html(all) {
      const list = badges(all, book(), PARTS), got = list.filter((b) => b.day).sort((a, b) => b.day.localeCompare(a.day)), stamps = passport(all, recipes()), have = stamps.filter((s) => s.n).length;
      const s = streaks(dinnersOf(all, book(), PARTS), today());
      const tile = (label, value, more) => `<div class="tile"><dl><dt>${label}</dt><dd>${value}</dd><dd class="more">${more}</dd></dl></div>`;
      return `<div class="tiles month">${tile('Days in a row', s.days, `best: ${s.bestDays}`)}${tile('Weeks in a row', s.weeks, `with 3 or more dinners, best: ${s.bestWeeks}`)}${tile('Badges', got.length, `of ${list.length}`)}${tile('Cuisines', have, `of ${stamps.length} in the book`)}</div>
      <div class="cards">${card('Cuisine passport', stamps.length ? `${shared.passportMap?.(stamps, ink) ?? ''}<ul class="stamps">${stamps.map((x, i) => `<li class="${x.n ? 'got' : ''}" style="--turn:${x.n ? [-4, 3, -2, 5, -5, 2][i % 6] : 0}deg;--ink:${ink(i)}"><a href="${esc(groupLink('cuisine:' + x.key))}"><b>${esc(x.label)}</b><small>${x.n ? `${esc(date(x.day))}<br>cooked ${count(x.n, 'time')}` : count(x.of, 'recipe') + ' to try'}</small></a></li>`).join('')}</ul>` : '<p class="nothing">Fill in the cuisine of your recipes to start collecting stamps.</p>', { cls: 'full', note: 'A stamp for the first dinner from each cuisine in the book' })}
        ${card('Badges', `<ul class="medals">${[...got, ...list.filter((b) => !b.day)].map(medal).join('')}</ul>`, { cls: 'full', note: 'Worked out from the cooking history, so past dates count too' })}</div>`;
    },
  }];
  const ink = (i) => `var(--${['beef', 'seafood', 'vegetarian', 'dessert', 'lamb', 'accent'][i % 6]})`; // of a stamp, and of its countries on the map
  const medal = (b) => `<li class="${b.day ? 'got' : ''}">${badgeIcon(b.id)}<div><b>${esc(b.title)}</b><p>${esc(b.text)}</p>${b.day ? `<small>Earned ${esc(date(b.day))}</small>` : b.of > 1 ? `<small><i><s style="width:${(b.n / b.of) * 100}%"></s></i>${b.n} of ${b.of}</small>` : '<small>Not yet</small>'}</div></li>`;

  document.addEventListener('change', (e) => { if (e.target.dataset.month === undefined) return; month = e.target.value; refresh(); $('[data-month]')?.focus(); });
  acts.story = async (b) => {
    b.disabled = true;
    try {
      await fonts();
      const name = 'Dinners ' + monthName(pickMonth(shownRows)), list = story, phone = canShare();
      if (phone) return await navigator.share({ files: await pictures(list, name) });
      const el = document.createElement('canvas'), one = document.createElement('canvas'), c = el.getContext('2d'), gap = 40; // one picture with the slides side by side
      el.width = list.length * (540 + gap) + gap; el.height = 960 + 2 * gap; c.fillStyle = '#fff'; c.fillRect(0, 0, el.width, el.height);
      list.forEach((s, i) => { drawSlide(one, s, i, list.length, .5); c.drawImage(one, gap + i * (540 + gap), gap); });
      const a = document.createElement('a'); a.href = URL.createObjectURL(await new Promise((done) => el.toBlob(done, 'image/png'))); a.download = name + '.png'; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    } catch (e) { if (e.name !== 'AbortError') toast('The story could not be shared. Try again.'); } finally { b.disabled = false; }
  };
  sections.push(scrap.section);
  let shownRows = [];
  for (const s of sections) { const draw = s.html; s.html = (all, made) => { shownRows = all; return draw(all, made); }; }

  function paint() { // canvases do not come with their picture, so they are drawn after the page is
    const tabs = $('.views:not([data-done])'), here = tabs && $('[aria-current]', tabs);
    if (here) { tabs.dataset.done = 1; tabs.scrollLeft = here.offsetLeft - tabs.offsetLeft - (tabs.clientWidth - here.offsetWidth) / 2; } // on a phone the sections do not all fit
    const list = [...document.querySelectorAll('canvas[data-slide]:not([data-done])')];
    for (const el of list) el.dataset.done = 1;
    if (list.length) fonts().then(() => { for (const el of list) if (el.isConnected) drawSlide(el, JSON.parse(el.dataset.key), Number(el.dataset.slide), story.length, .5); });
  }

  return { sections, wipe, paint, before, clock, props, notes, scrap, done: (name) => entry(name, '', { done: true }) };
}
