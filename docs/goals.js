// Someone's daily targets: the rings on the Macros tab, the protein streak, the weekly title and the weight. Only on their own profile.
// The note is read and written in goalnote.js and the sums are in goalsums.js. The script sends each person's note to their own profile only.
import { MACROS, MY_DINNER, numberOf } from './mealnote.js';
import { readGoals } from './goalnote.js';
import { SKIPPED, byDay, favouritePlace, filled, kcalRing, monday, monthOf, proteinStreak, rings, targetOn, titleOf, weightWeeks } from './goalsums.js';
import { columns } from './charts.js';
import { confetti } from './confetti.js';
import { isSold } from './meals.js';
import { iso, plus, spoken } from './dates.js';

const COLOUR = { kcal: 'var(--seafood)', protein: 'var(--step1)', carbs: 'var(--step2)', fat: 'var(--step3)' };
const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const kg = (n) => (Math.round(n * 10) / 10).toFixed(1) + ' kg';
const num = (n) => Math.round(n).toLocaleString('en-ZA').replace(/[\s\u00a0,]/g, ' ');
const LIMITS = { kcal: [500, 10000], protein: [10, 500], carbs: [10, 1500], fat: [10, 500] };

export function goals({ $, esc, cap, keep, store, recipe, meal, acts, forms, sheet, toast, shared }) {
  const today = () => iso(new Date()), mine = () => meal.mine();
  let read = {}, sums = {};
  const note = () => { const text = mine() ? store.view().goals : ''; if (read.text !== text) read = { text, ...readGoals(text) }; return read; };
  const days = () => { const list = meal.eaten(); if (sums.list !== list) sums = { list, by: byDay(list) }; return sums.by; };
  const on = (date) => (mine() ? targetOn(note().targets, date) : null);
  const kinds = { sold: (x) => isSold(x.name) || !!x.was?.some((d) => isSold(d.name)), meatless: (x) => !!recipe(x.name)?.types.includes('vegetarian') };
  const title = (start) => titleOf(days(), start, note().targets, kinds);

  // What is open on a date before dinner: { kcal, protein, carbs, fat }, null for a macro without a target, or null without targets
  function left(date) {
    const t = on(date);
    if (!t) return null;
    const had = days().get(date)?.list.filter((x) => x.meal !== 'dinner' && x.v) ?? [];
    return Object.fromEntries(MACROS.map((k) => [k, t[k] ? Math.round(t[k] - had.reduce((n, x) => n + (x.v[k] ?? 0), 0)) : null]));
  }

  // ---------- the rings on the Macros tab ----------

  const R = [54, 42, 30, 18]; // the calories outside, then the macros
  const drawn = (list) => `<svg viewBox="0 0 120 120" aria-hidden="true"><g transform="rotate(-90 60 60)">${list.map((r, i) => { const round = 2 * Math.PI * R[i], part = r.closed ? 1 : r.part, arc = (n, color) => (n ? `<circle cx="60" cy="60" r="${R[i]}" stroke="${color}" stroke-linecap="round" stroke-dasharray="${n * round} ${round}"/>` : ''); return `<circle cx="60" cy="60" r="${R[i]}" stroke="var(--raise)"/>${arc(part, COLOUR[r.k])}${arc(r.over, 'var(--over)')}`; }).join('')}</g></svg>`;
  const EDIT = '<button class="icon" data-act="goals" title="Change targets" aria-label="Change targets"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1zM14.5 6.5l3 3"/></svg></button>';

  function gapHtml() { // the latest half-logged day of the last three, once breakfast or lunch is being tracked
    const first = meal.eaten().find((x) => x.meal !== 'dinner')?.date;
    const d = [1, 2, 3].map((n) => plus(today(), -n)).filter((x) => first && x >= first).map((x) => days().get(x) ?? { date: x, missing: ['breakfast', 'lunch', 'dinner'], list: [] }).find((x) => x.missing.length);
    if (!d) return '';
    const m = d.missing[0], there = d.list.find((x) => x.meal === m), kind = m === 'dinner' ? MY_DINNER : m;
    return `<div class="gaps-in"><p>${there ? `${cap(m)} on ${esc(spoken(d.date))} has no macros yet` : `Nothing logged for ${m} on ${esc(spoken(d.date))}`}, so that day is not in your averages.</p><div class="row"><button class="btn" data-act="meal" data-date="${d.date}" data-meal="${kind}" data-name="${esc(there?.name ?? '')}">${there ? 'Add macros' : `Add ${m}`}</button>${there ? '' : `<button class="btn" data-act="skipped" data-date="${d.date}" data-meal="${kind}">I skipped it</button>`}</div></div>`;
  }
  acts.skipped = (b) => {
    const { date, meal: m } = b.dataset;
    store.add({ doc: store.log, do: 'meal', date, meal: m, to: { name: SKIPPED, from: '', details: '', cost: null, kcal: 0, protein: 0, carbs: 0, fat: 0, est: false } });
  };

  function ringsHtml() { // for the day that the Macros page is on
    if (!mine()) return '';
    const now = today(), date = meal.shown(), [first] = note().targets, early = !!first && date < first.date, t = early ? targetOn([first], first.date) : on(date), sum = date > now ? meal.sumOn(date) : days().get(date)?.sum;
    if (!t) return `<div class="goals none"><div><h2>Daily targets</h2><p class="muted">Set your kcal and protein for the day to see what is left, fill the rings and start a protein streak.</p></div><div class="row"><button class="btn" data-act="goals">Set targets</button></div></div>`;
    if (date !== now) return cardHtml(date, t, sum, [date > now && sum ? 'Counts what is planned for this day' : '', early ? `Your targets start on ${esc(spoken(first.date))}. This day is held against those` : '']);
    const s = proteinStreak(days(), note().targets, now), start = monday(now), was = title(plus(start, -7)), so = title(start);
    setTimeout(() => cheer(now, rings(t, sum), s.now));
    return cardHtml(now, t, sum, [t.protein && s.now ? `<b>${count(s.now, 'day')} in a row</b> on your protein target${s.best > s.now ? `, best ${s.best}` : ''}` : '',
      so ? `On course for <b>${so.title}</b> this week` : was ? `Last week: <b>${was.title}</b>. ${esc(was.why)}` : ''], gapHtml());
  }
  function cardHtml(date, t, sum, lines, more = '') {
    const list = [kcalRing(t, sum), ...rings(t, sum)].filter(Boolean), open = t.kcal ? t.kcal - Math.round(sum?.kcal ?? 0) : null;
    return `<div class="goals">${EDIT}<div class="now-left"><div class="rings">${drawn(list)}</div><div><h2>${date === today() ? 'Today' : esc(spoken(date).replace(/^(\w{3})\w*/, '$1'))}</h2>${open === null ? '' : `<p class="big${open < 0 ? ' over' : ''}"><b>${num(Math.abs(open))}</b> kcal ${open < 0 ? 'over' : date < today() ? 'under' : 'left'}</p>`}
      <ul>${list.map((r) => `<li><i class="key" style="background:${COLOUR[r.k]}"></i><span>${r.k === 'kcal' ? 'kcal' : cap(r.k)}</span><b>${num(r.n)} <small>of ${num(r.of)}${r.k === 'kcal' ? '' : ' g'}</small></b></li>`).join('')}</ul></div></div>
      ${lines.filter(Boolean).map((l) => `<p class="said">${l}</p>`).join('')}${more}</div>`;
  }
  shared.rings = ringsHtml;

  function cheer(date, list, streak) { // once a day for each: the protein target, and all three rings
    const box = $('.goals'), seen = keep.get('rings', {}), was = seen.date === date ? seen.done : [], done = [list.find((r) => r.k === 'protein')?.closed && 'protein', list.length > 1 && list.every((r) => r.closed) && 'all'].filter(Boolean);
    const news = done.filter((x) => !was.includes(x));
    if (!box || !news.length) return;
    keep.set('rings', { date, done: [...was, ...news] });
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const el = document.createElement('div'); el.className = 'burst cheer'; box.append(el);
    confetti(el, ['accent', 'chicken', 'seafood', 'vegetarian', 'beef'], { bits: news.includes('all') ? 44 : 16, reach: news.includes('all') ? 1 : .7 });
    setTimeout(() => el.remove(), 2500);
  }

  // ---------- setting them ----------

  acts.goals = () => {
    const t = on(today()), full = [...days().values()].filter((d) => !d.gap && d.date < today()).slice(-30), mean = (k) => Math.round(full.reduce((n, d) => n + (d.sum[k] ?? 0), 0) / full.length);
    const field = (k, label, hint = '') => `<label><span>${label}</span><input class="field" name="${k}" inputmode="numeric" autocomplete="off" value="${t?.[k] ?? ''}" placeholder="${hint}"></label>`, rest = t ? filled(t) : {};
    sheet(`<div class="shut"><h2>Daily targets</h2><button class="btn" data-act="close">Close</button></div><div class="in"><form data-form="goals" novalidate>
      ${full.length > 2 ? `<p class="muted">Your last ${full.length} complete days averaged ${num(mean('kcal'))} kcal and ${mean('protein')} g protein.</p>` : ''}
      <div class="four">${field('kcal', 'kcal')}${field('protein', 'Protein, g')}</div>
      <div class="four">${field('carbs', 'Carbs, g', rest.carbs ?? '')}${field('fat', 'Fat, g', rest.fat ?? '')}</div>
      <small class="muted">Carbs and fat can stay empty. They then follow from the kcal: 30% of the energy from fat, and the rest from carbs. New targets count from today, and earlier days keep the ones they had.</small>
      <p class="problem" role="alert"></p><div class="row"><button class="btn main">Save</button>${t ? '<button type="button" class="btn" data-act="goals-off">Stop using targets</button>' : ''}</div></form></div>`);
  };
  const saveTarget = (to) => store.add({ doc: store.goals, do: 'goal', date: today(), to });
  forms.goals = (f, d, wrong) => {
    const to = {};
    for (const k of MACROS) {
      const s = String(d.get(k) ?? '').trim().replace(/\s/g, ''), [min, max] = LIMITS[k];
      if (s && !/^\d+([.,]\d+)?$/.test(s)) return wrong('Type whole numbers, such as 2200.');
      to[k] = s ? Math.round(numberOf(s)) : null;
      if (to[k] !== null && (to[k] < min || to[k] > max)) return wrong(`${k === 'kcal' ? 'The kcal' : cap(k)} should be between ${min} and ${max}.`);
    }
    if (!to.kcal || !to.protein) return wrong('Fill in both the kcal and the protein.');
    if (to.protein * 4 + (to.carbs ?? 0) * 4 + (to.fat ?? 0) * 9 > to.kcal * 1.05) return wrong('These macros add up to more than the kcal.');
    saveTarget(to); $('#sheet').close();
  };
  acts['goals-off'] = () => {
    const now = today(), was = note().targets.find((x) => x.date === now), old = was && Object.fromEntries(MACROS.map((k) => [k, was[k]]));
    saveTarget(Object.fromEntries(MACROS.map((k) => [k, null]))); $('#sheet').close();
    toast('Targets switched off.', ['Undo', () => saveTarget(old ?? null)], 8000);
  };

  // ---------- weight ----------

  function weightSheet() {
    const list = [...note().weights].reverse();
    sheet(`<div class="shut"><h2>Weight</h2><button class="btn" data-act="close">Close</button></div><div class="in"><form data-form="weight" novalidate>
      <div class="four"><label><span>Weight, kg</span><input class="field" name="kg" inputmode="decimal" autocomplete="off" placeholder="${list[0]?.kg ?? ''}"></label><label><span>Date</span><input class="field" type="date" name="day" value="${today()}" max="${today()}"></label></div>
      <small class="muted">Only on your profile. Weigh yourself a few times a week, as the trend goes by weekly averages.</small><p class="problem" role="alert"></p><div class="row"><button class="btn main">Save</button><a class="btn" href="#/analytics/macros">See the trend</a></div></form>
      ${list.length ? `<ul class="list dates">${list.slice(0, 10).map((w) => `<li><span>${esc(spoken(w.date))}, ${kg(w.kg)}</span><button class="btn" data-act="weight-off" data-date="${w.date}" aria-label="Remove ${kg(w.kg)} of ${esc(spoken(w.date))}">Remove</button></li>`).join('')}</ul>` : ''}</div>`);
  }
  acts.weight = weightSheet;
  const weigh = (date, n) => store.add({ doc: store.goals, do: 'weigh', date, to: n ? { weight: n } : null });
  forms.weight = (f, d, wrong) => {
    const s = String(d.get('kg')).trim().replace(/\s*kg$/i, ''), date = String(d.get('day')), n = /^\d+([.,]\d+)?$/.test(s) ? Math.round(numberOf(s) * 10) / 10 : 0;
    if (n < 30 || n > 300) return wrong('Type your weight in kg, such as 80.5.');
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || date > today()) return wrong('Choose a date up to today.');
    weigh(date, n); $('#sheet').close();
  };
  acts['weight-off'] = (b) => {
    const { date } = b.dataset, was = note().weights.find((w) => w.date === date);
    if (!was) return;
    weigh(date, null); weightSheet();
    toast(`${kg(was.kg)} of ${spoken(date)} removed.`, ['Undo', () => { weigh(date, was.kg); if ($('#sheet [data-form=weight]')) weightSheet(); }], 8000);
  };

  const brief = (date) => Number(date.slice(8)) + ' ' + new Date(date).toLocaleDateString('en-ZA', { month: 'short', timeZone: 'UTC' });
  function weightChart(weeks) { // the weight above the kcal, week under week, each with a scale of its own
    const known = weeks.filter((w) => w.kg !== null).map((w) => w.kg), low = Math.floor(Math.min(...known) - .5), span = Math.max(2, Math.ceil(Math.max(...known) + .5) - low), step = Math.ceil(span / 4), top = low + step * Math.ceil(span / step);
    const y = (n) => ((n - low) / (top - low)) * 100, x = (i) => ((i + .5) / weeks.length) * 100, marks = [], pts = weeks.map((w, i) => (w.kg === null ? null : [x(i), y(w.kg)])).filter(Boolean);
    for (let n = low; n <= top; n += step) marks.push(n);
    return `<h3>Weight, kg</h3><div class="plot weight"><div class="grid" aria-hidden="true">${marks.map((n) => `<span style="bottom:${y(n)}%"><em>${n}</em></span>`).join('')}</div><div class="marks-on"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts.map(([a, b]) => `${a},${100 - b}`).join(' ')}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>
      ${weeks.map((w, i) => (w.kg === null ? '' : `<b role="img" tabindex="0" style="left:${x(i)}%;bottom:${y(w.kg)}%" data-tip="${esc(`${kg(w.kg)}\nWeek of ${brief(w.start)}, average`)}" aria-label="Week of ${esc(brief(w.start))}: ${kg(w.kg)}"></b>`)).join('')}</div></div>
      <h3>Eaten, kcal a day</h3>${columns(weeks.map((w, i) => ({ label: weeks.length > 6 && (weeks.length - 1 - i) % 2 ? '' : brief(w.start), title: `Week of ${brief(w.start)}, ${count(w.days, 'complete day')}`, parts: [{ label: '', n: Math.round(w.kcal ?? 0), color: 'var(--accent)' }] })), { name: 'Average kcal a day, by week', amount: (n) => `${num(n)} kcal` })}`;
  }
  function trend(weeks) { // in words, from the first of these weeks to the last one with a weight
    const w = weeks.filter((x) => x.kg !== null);
    if (w.length < 2) return 'The trend starts with a weight in a second week.';
    const a = w[0], z = w.at(-1), by = Math.round((z.kg - a.kg) * 10) / 10, n = Math.round((Date.parse(z.start) - Date.parse(a.start)) / 604800000);
    const ate = weeks.filter((x) => x.start >= a.start && x.start <= z.start && x.kcal !== null), all = ate.reduce((s, x) => s + x.days, 0), mean = ate.reduce((s, x) => s + x.kcal * x.days, 0) / all;
    return `Your weekly average ${by ? `went ${by > 0 ? 'up' : 'down'} by ${kg(Math.abs(by))}` : 'stayed the same'} in ${count(n, 'week')}, from ${kg(a.kg)} to ${kg(z.kg)}.${all ? ` You ate ${num(mean)} kcal a day on average, over ${count(all, 'complete day')}.` : ''}`;
  }

  // ---------- in Analytics ----------

  function cards(card) { // the streak, the titles and the weight, under Macros
    if (!mine()) return '';
    const { targets, weights } = note(), now = today(), s = proteinStreak(days(), targets, now), weeks = weightWeeks(weights, days(), now), won = [];
    for (let w = plus(monday(now), -7); won.length < 12 && w >= (days().keys().next().value ?? now); w = plus(w, -7)) { const t = title(w); if (t) won.push({ ...t, w }); }
    return card('Weight', weights.length ? `<p class="trend">${trend(weeks)}</p>${weightChart(weeks)}` : '<p class="nothing">Log your weight to see it beside what you eat.</p>', { cls: 'full', note: weights.length ? 'Weekly averages. Only on your profile' : 'Only on your profile', side: '<button class="btn" data-act="weight">Log weight</button>' })
      + card('Protein streak', on(now)?.protein ? `<p class="streak"><b>${s.now}</b> ${s.now === 1 ? 'day' : 'days'} in a row</p><p class="muted">Best: ${count(s.best, 'day')}. The target is ${on(now).protein} g a day.</p>` : '<p class="nothing">Set a protein target to start a streak.</p>', { side: '<button class="btn" data-act="goals">Targets</button>' })
      + card('Weekly titles', won.length ? `<ul class="titles">${won.map((t) => `<li><b>${t.title}</b><span>${esc(t.why)}</span><small>Week of ${brief(t.w)}</small></li>`).join('')}</ul>` : '<p class="nothing">A week with three or more complete days earns a title once it is over.</p>');
  }

  function monthHtml(month, card) { // for the monthly report. Its story stays without these, as that is made for sharing
    const place = favouritePlace(meal.dinnersSoFar(), month), took = ['Favourite takeaway', place && esc(place.label), place && count(place.n, 'time')];
    const m = mine() ? monthOf(meal.eaten(), month, note().targets) : null;
    const facts = [...(m ? [['Top protein day', m.top && `${Math.round(m.top.sum.protein)} g`, m.top && esc(spoken(m.top.date))], ['Most repeated lunch', m.lunch && esc(m.lunch.label), m.lunch && count(m.lunch.n, 'time')], ...(m.counted ? [['Protein target reached', `${m.hits} of ${count(m.counted, 'day')}`, '']] : [])] : []), took].filter(([, v]) => v);
    return facts.length ? card(m ? 'Your macros' : 'Takeaways', `<dl class="best">${facts.map(([k, v, more]) => `<div><dt>${k}</dt><dd>${v}</dd>${more ? `<dd class="muted">${more}</dd>` : ''}</div>`).join('')}</dl>`, { cls: m ? 'full' : '', note: m ? 'Only on your profile, and not in the story' : '' }) : '';
  }
  shared.monthMacros = monthHtml; // not a data-part: journal.js asks for it

  return { on, left, cards };
}
