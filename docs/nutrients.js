// The cards at the top of the Macros page, and the windows behind them: the vitamins or the minerals of a day with a bar for each, and
// for one macro, vitamin or mineral every food it came from. The sums are in micros.js and the targets in goals.js.
import { GROUPS, MICROS, amount, goalsWith, score, sumMicros } from './micros.js';
import { MACROS, numberOf } from './mealnote.js';
import { groupCups } from './drinks.js';
import { spoken } from './dates.js';
import { isDinner } from './weights.js';
import { richest, short } from './gaps.js';

const ICONS = { // filled, as in a food label
  protein: '<path d="M14.6 2.6c3.600-.6 7 2.300 7 6 0 4.200-3.300 6.900-7.400 6.900-1.300 0-2.200.2-3 1l-1.300 1.300c.5 1.300.2 2.500-.7 3.100-1 .7-2.300.3-2.700-.9-.2-.5-.5-.8-1-1-1.200-.4-1.600-1.700-.9-2.700.6-.9 1.800-1.200 3.100-.7L9 14.300c.8-.8.9-1.700.9-3 0-4.300 1.600-8.200 4.700-8.700z"/>',
  carbs: '<path d="M12 1.500c1.700 1.600 2.300 3.400 0 5.900-2.300-2.500-1.700-4.300 0-5.900zM11.300 11.600C7.900 11.300 6.500 9.700 6.600 6.700c3.200.3 4.700 1.900 4.700 4.900zM12.700 11.600c3.400-.3 4.800-1.900 4.700-4.900-3.200.3-4.700 1.900-4.700 4.900zM11.300 16.200c-3.400-.3-4.800-1.900-4.700-4.900 3.200.3 4.700 1.900 4.700 4.900zM12.700 16.200c3.400-.3 4.800-1.900 4.700-4.900-3.200.3-4.700 1.900-4.700 4.900zM11.300 20.800c-3.400-.3-4.800-1.900-4.700-4.900 3.200.3 4.700 1.900 4.700 4.900zM12.700 20.800c3.400-.3 4.800-1.900 4.700-4.900-3.200.3-4.700 1.900-4.700 4.900zM11.300 8h1.400v14.500h-1.400z"/>',
  fat: '<path d="M12 2c3.200 4.200 6.500 8 6.500 12.300a6.500 6.500 0 0 1-13 0C5.500 10 8.800 6.200 12 2z"/>',
};
const LABEL = { kcal: 'Energy', protein: 'Protein', carbs: 'Carbs', fat: 'Fat' }, UNIT = { kcal: 'kcal', protein: 'g', carbs: 'g', fat: 'g' };
const whole = (n) => Math.round(n).toLocaleString('en-ZA').replace(/[\s\u00a0,]/g, ' ');
const percent = (n, of) => (of ? Math.floor((n / of) * 100 + 1e-9) : null);

// A ring with a gap at its end, filled from the top. over: the part past the goal, in red
export function dial(kind, part, over = 0) {
  const r = 52, round = 2 * Math.PI * r, arc = (n, color) => (n > 0 ? `<circle cx="60" cy="60" r="${r}" stroke="${color}" stroke-linecap="round" stroke-dasharray="${Math.max(.001, Math.min(1, n)) * round} ${round * 2}"/>` : '');
  const blend = { kcal: ['--k1', '--k2'], vitamins: ['--v1', '--v2'], minerals: ['--m1', '--m2'] }[kind];
  return `<svg class="dial-ring" viewBox="0 0 120 120" aria-hidden="true">${blend ? `<defs><linearGradient id="ring-${kind}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(${blend[1]})"/><stop offset="1" stop-color="var(${blend[0]})"/></linearGradient></defs>` : ''}<g transform="rotate(-90 60 60)"><circle cx="60" cy="60" r="${r}" stroke="${blend ? 'var(--raise)' : `color-mix(in srgb, var(--${kind}) 24%, transparent)`}"/>${arc(part, blend ? `url(#ring-${kind})` : `var(--${kind})`)}${arc(over, 'var(--over)')}</g></svg>`;
}

export function nutrients({ $, esc, cap, store, recipes, recipeDoc, link, node, prefs, food, meal, acts, forms, sheet, shared, DEFAULTS }, { targetOn, own, needs, lately }) {
  const goals = () => goalsWith(own(), needs());
  let at = null; // { date, from: the group that a nutrient was opened from }

  // ---------- the cards ----------

  function cards(date, target, sum) { // target: { kcal, protein, carbs, fat } or null
    const foods = meal.foodsOn(date), micro = sumMicros(foods.flatMap((x) => x.parts)), g = goals(), n = (k) => sum?.[k] ?? 0, day = `data-date="${date}"`;
    const of = target?.kcal, kcal = Math.round(n('kcal')), left = of ? of - kcal : null;
    const macro = (k) => `<button class="nut" data-act="nutrient" data-key="${k}" ${day} aria-label="${LABEL[k]}, ${whole(n(k))} g${target?.[k] ? ` of ${whole(target[k])} g` : ''}. See where it comes from"><span class="face">${dial(k, target?.[k] ? n(k) / target[k] : 0)}<svg class="sign" viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg></span><b>${whole(n(k))}<small>g</small></b><span>${LABEL[k]}</span>${target?.[k] ? `<small>of ${whole(target[k])} g</small>` : ''}</button>`;
    const group = (k) => { const s = score(micro, k, g); return `<button class="nut group" data-act="micros" data-group="${k}" ${day} aria-label="${GROUPS[k]}, ${s}% of your daily goals. See each one"><span class="face">${dial(k, s / 100)}<span class="mid"><span>${GROUPS[k]}</span><b>${s}<small>%</small></b></span></span></button>`; };
    return `<div class="nuts"><button class="nut energy-card" data-act="nutrient" data-key="kcal" ${day} aria-label="${whole(kcal)} kcal${of ? ` of ${whole(of)}` : ''}. See where it comes from"><span class="face">${dial('kcal', of ? kcal / of : 0, of ? (kcal - of) / of : 0)}<span class="mid"><b>${whole(kcal)}</b><span>kcal</span></span></span>${of ? `<span class="${left < 0 ? 'over' : ''}"><b>${whole(Math.abs(left))}</b> ${left < 0 ? 'over' : 'left'} of ${whole(of)} kcal</span>` : ''}</button>${MACROS.slice(1).map(macro).join('')}${Object.keys(GROUPS).map(group).join('')}</div>`;
  }

  // ---------- the windows ----------

  const bar = (n, of, cls = '') => `<span class="bar ${cls}" aria-hidden="true"><i style="width:${of ? Math.min(100, (n / of) * 100) : 0}%"></i></span>`;
  function rows(group, sum, g, date = '') { // one line and bar for each. Without a date they are not buttons
    return `<ul class="micros">${MICROS.filter((m) => m.group === group).map((m) => {
      const n = sum[m.i], of = g[m.key], over = m.limit && n > of, inside = `<b>${m.name}${m.limit ? ' <small>limit</small>' : ''}</b><span class="n">${amount(n)} / ${amount(of)} ${m.unit}</span><strong${over ? ' class="over"' : ''}>${percent(n, of)}%</strong>${date ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>' : ''}${bar(n, of, over ? 'over' : m.limit ? 'limit' : '')}`;
      return `<li>${date ? `<button data-act="nutrient" data-key="${m.key}" data-date="${date}" data-from="${group}">${inside}</button>` : `<div>${inside}</div>`}</li>`;
    }).join('')}</ul>`;
  }
  const notCounted = (names) => { const list = [...new Set(names)]; return list.length ? `<p class="muted small">Not counted, as ${list.length === 1 ? 'its' : 'their'} vitamins and minerals are not known: ${esc(list.join(', '))}.</p>` : ''; };

  const lowLine = (group) => { // what this week was short of. The window of each has the dinners that are rich in it
    const low = (lately()?.gaps ?? []).filter((g) => MICROS[g.i].group === group);
    return low.length ? `<p class="small"><b>Low this week:</b> ${low.map((g) => `${esc(short(g.name))} ${Math.floor(g.part * 100)}%`).join(', ')}.</p>` : '';
  };
  // For a vitamin or mineral that is low, over the week when enough days are complete and else on this day: the dinners with the most of it
  function richHtml(m, sum, of) {
    const week = lately(), part = week ? week.mean[m.i] / of : sum / of;
    if (m.limit || !(of > 0) || part >= .8) return '';
    const list = richest(recipes().filter((r) => isDinner(r) && prefs.fits(r) && (!r.season.length || r.season.includes(DEFAULTS.season)) && food.serving(r)), m.i, food.micros).slice(0, 4);
    if (!list.length) return '';
    return `<h3>Dinners rich in ${esc(short(m.name))}</h3>${week ? `<p class="muted small">You averaged ${Math.floor(part * 100)}% of your goal over ${week.days} complete days this week.</p>` : ''}<ul class="rich">${list.map(({ r, n }) => `<li><a href="${esc(link(r.name))}">${node(r)}<span><b>${esc(r.name)}</b><small>${amount(n)} ${m.unit}, ${percent(n, of)}% of a day</small></span></a>${prefs.badge(r)}<button class="btn" data-act="planit" data-name="${esc(r.name)}" aria-label="Plan ${esc(r.name)}">Plan it</button></li>`).join('')}</ul>`;
  }

  function groupSheet(group, date) {
    const foods = meal.foodsOn(date), sum = sumMicros(foods.flatMap((x) => x.parts)), g = goals(), s = score(sum, group, g);
    sheet(`<div class="shut"><h2>${GROUPS[group]}</h2><button class="btn" data-act="close">Close</button></div><div class="in nut-sheet"><div class="nut-top"><p class="muted">${esc(spoken(date))}. Choose one to see which foods it comes from.</p><span class="face mini">${dial(group, s / 100)}<span class="mid"><b>${s}<small>%</small></b></span></span></div>${rows(group, sum, g, date)}
      ${lowLine(group)}${notCounted(foods.flatMap((x) => x.unknown))}<p class="muted small">Estimates. What cooking usually destroys is taken off, as each recipe's steps say. ${group === 'minerals' ? 'Sodium is a limit and does not count in the percentage. ' : ''}Goals are ${needs() ? 'the reference intakes for your age and gender, with B1 and B3 following your calories' : 'the reference values of South African food labels'}${group === 'minerals' ? ', and the WHO guideline for potassium and sodium' : ''}, unless you set your own.</p></div>`);
  }
  acts.micros = (b) => groupSheet(b.dataset.group, b.dataset.date);

  // One macro, vitamin or mineral: how far the day is, and every food by how much it gave
  function sourceSheet(key, date, from = '') {
    at = { key, date, from };
    const micro = MICROS.find((m) => m.key === key), t = micro ? null : targetOn(date), of = micro ? goals()[key] : t?.[key] ?? null, unit = micro?.unit ?? UNIT[key], name = micro?.name ?? LABEL[key], show = micro ? amount : whole;
    const got = (p) => p.f[micro.i] ?? 0, foods = meal.foodsOn(date), counted = groupCups(foods.map((x) => ({ ...x.line, food: x }))).map(({ line, count }) => {
      const x = line.food, n = micro ? x.parts.reduce((s, p) => s + got(p), 0) : x.v?.[key] ?? 0;
      return { name: `${count > 1 ? `${count}\u00d7 ` : ''}${x.line.name}`, meal: x.meal, n: n * count, known: micro ? x.parts.length > 0 : !!x.v && x.v[key] !== null, parts: micro && x.parts.length > 1 ? x.parts.map((p) => ({ name: p.name, n: got(p) * count })).filter((p) => p.n > 0).sort((a, b) => b.n - a.n) : [] };
    });
    const sum = counted.reduce((s, x) => s + x.n, 0), gave = counted.filter((x) => x.n > 0).sort((a, b) => b.n - a.n), nothing = counted.filter((x) => x.known && !(x.n > 0)).map((x) => x.name), pct = percent(sum, of), over = of && sum > of && (key === 'kcal' || micro?.limit);
    const share = (n) => { const p = (n / (of || sum)) * 100; return p > 0 && p < 1 ? '<1%' : `${Math.floor(p + 1e-9)}%`; }, kind = micro ? micro.limit ? 'limit' : '' : `m-${key}`;
    const figure = (n) => `<span class="n">${show(n)} ${unit}</span><strong>${share(n)}</strong>`;
    const row = (x) => `<li><div><b>${esc(x.name)} <small>${cap(x.meal)}</small></b>${figure(x.n)}${bar(x.n, of || sum, kind)}</div>${x.parts.length > 1 ? `<details><summary>Ingredients</summary><ul>${x.parts.slice(0, 8).map((p) => `<li><span>${esc(cap(p.name))}</span>${figure(p.n)}</li>`).join('')}${x.parts.length > 8 ? `<li><span class="muted">${x.parts.length - 8} more</span>${figure(x.parts.slice(8).reduce((s, p) => s + p.n, 0))}</li>` : ''}</ul></details>` : ''}</li>`;
    const mine = micro && own()[micro.name.toLowerCase()];
    sheet(`<div class="shut"><h2>${name}</h2>${from ? `<button class="btn" data-act="micros" data-group="${from}" data-date="${date}">Back</button>` : ''}<button class="btn" data-act="close">Close</button></div><div class="in nut-sheet">
      <div class="nut-sum"><p><b>${show(sum)}</b> ${of ? `${micro?.limit ? 'of at most' : 'of'} ${show(of)} ` : ''}${unit}</p>${of ? `<strong${over ? ' class="over"' : ''}>${pct}%</strong>${bar(sum, of, over ? 'over' : kind)}` : ''}</div>
      <p class="muted">${esc(spoken(date))}. ${of ? micro?.limit ? over ? `${show(sum - of)} ${unit} over the limit.` : `${show(of - sum)} ${unit} below the limit.` : sum >= of ? key === 'kcal' && sum > of ? `${show(sum - of)} ${unit} over.` : 'Goal reached.' : `${show(of - sum)} ${unit} to go.` : `No daily target set, so each part is of what you ate.`}</p>
      <h3>Where it comes from</h3>${gave.length ? `<ul class="micros sources">${gave.map(row).join('')}</ul>` : `<p class="nothing">${foods.length ? `Nothing with ${name.toLowerCase() === 'energy' ? 'energy' : esc(name)} yet.` : 'Nothing logged or planned for this day.'}</p>`}
      ${nothing.length ? `<p class="muted small">None from: ${esc(nothing.join(', '))}.</p>` : ''}${micro ? notCounted(foods.flatMap((x) => x.unknown)) : counted.some((x) => !x.known) ? `<p class="muted small">Not counted, as ${LABEL[key].toLowerCase()} is not filled in: ${esc(counted.filter((x) => !x.known).map((x) => x.name).join(', '))}.</p>` : ''}
      ${micro ? richHtml(micro, sum, of) : ''}
      ${micro ? `<details class="own-goal"><summary>Change my ${micro.limit ? 'limit' : 'goal'}</summary><form data-form="micro-goal" novalidate><label><span>${micro.limit ? 'Limit' : 'Goal'} a day, ${unit}</span><input class="field short" name="goal" inputmode="decimal" autocomplete="off" value="${of}"></label><small class="muted">The usual ${micro.limit ? 'limit' : 'goal'} is ${amount(goalsWith({}, needs())[micro.key])} ${unit}${needs() && !micro.limit && micro.key !== 'potassium' ? ' for your age and gender' : ''}. Yours is kept in your Macro Goals note.</small><p class="problem" role="alert"></p><div class="row"><button class="btn main">Save</button>${mine ? '<button type="button" class="btn" data-act="micro-usual">Use the usual one</button>' : ''}</div></form></details>` : `<button class="btn" data-act="goals">${of ? 'Change' : 'Set'} targets</button>`}</div>`);
  }
  acts.nutrient = (b) => sourceSheet(b.dataset.key, b.dataset.date, b.dataset.from);
  const save = (to) => { const m = MICROS.find((x) => x.key === at.key); store.add({ doc: store.goals, do: 'micro', date: m.name, to: to && { goal: to, unit: m.unit } }); sourceSheet(at.key, at.date, at.from); };
  forms['micro-goal'] = (f, d, wrong) => {
    const s = String(d.get('goal')).trim().replace(/\s/g, ''), n = /^\d+([.,]\d+)?$/.test(s) ? numberOf(s) : 0;
    if (!n || n > 20000) return wrong('Type a number above 0, such as 90.');
    save(n);
  };
  acts['micro-usual'] = () => save(null);

  // One serving of a recipe, in its Macros window
  // How its ingredients were read, and a way to say otherwise. The answer is the property `cooked` of the note, so it counts for everyone who has the recipe
  function cookingHtml(m, r) {
    const c = m.cooking;
    if (!c || !r) return '';
    const names = (list) => esc(list.slice(0, 12).join(', ')) + (list.length > 12 ? ` and ${list.length - 12} more` : ''), said = /^(?:yes|true)$/i.test(c.said) ? 'yes' : /^(?:no|false)$/i.test(c.said) ? 'no' : '';
    const say = !c.cooks ? said ? 'You marked this as not cooked, so nothing is taken off.' : 'The steps have no cooking in them, so nothing is taken off.' : `${c.read ? '' : 'There are no cooking steps to read, so this is a guess. '}Taken off for cooking: ${names(c.cooked) || 'nothing'}.${c.raw.length ? ` Counted as raw: ${names(c.raw)}.` : ''}`;
    return `<div class="cooking"><p class="muted small">${say}</p>${r.lent ? '' : `<div class="row" role="group" aria-label="Is this recipe cooked?">${[['', 'From the steps'], ['yes', 'Cooked'], ['no', 'Not cooked']].map(([k, label]) => `<button type="button" class="chip" data-act="cooked" data-name="${esc(r.name)}" data-k="${k}" aria-pressed="${k === said}">${label}</button>`).join('')}</div>`}</div>`;
  }
  acts.cooked = (b) => {
    const { name, k } = b.dataset;
    store.add({ doc: recipeDoc(name), do: 'prop', key: 'cooked', value: k || null });
    acts.macros({ dataset: { name } });
    const d = $('#sheet .recipe-micros'); if (d) { d.open = true; $(`[data-act=cooked][data-k="${k}"]`, d)?.focus(); }
  };
  shared.recipeMicros = (m, r) => {
    if (!m?.parts.length) return '';
    const sum = sumMicros(m.parts), g = goals();
    return `<details class="recipe-micros"><summary>Vitamins and minerals</summary><p class="muted small">Estimated for the same amount, beside your goals for a day.</p>${cookingHtml(m, r)}${Object.entries(GROUPS).map(([k, label]) => `<h3>${label}</h3>${rows(k, sum, g)}`).join('')}${notCounted(m.unknown)}</details>`;
  };
  return { cards };
}
