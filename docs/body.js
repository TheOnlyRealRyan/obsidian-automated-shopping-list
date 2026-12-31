// The questions about nutrition in the intro and under Preferences: whether to follow it at all, the body, the goal, maintenance
// calories, and the plan that comes out. The sums are in nutrition.js. The answers are kept in the person's own Macro Goals note, which
// only reaches their own profile, and whether they see macros is in Dinner People.
import { numberOf } from './mealnote.js';
import { readGoals } from './goalnote.js';
import { targetOn } from './goalsums.js';
import { dayOf, saidMacros } from './people.js';
import { ACTIVITIES, AIMS, GENDERS, LIMITS, OWN_AIM, ageOn, needsFor, planFor } from './nutrition.js';
import { norm } from './vault.js';

const TRACK = [
  ['plan', 'Yes, make me a plan', 'Calories, macros, vitamins and minerals worked out for you'],
  ['numbers', 'Just show me the numbers', 'See calories and macros, and set your own targets'],
  ['no', 'No thanks, only the recipes', 'No calories or macros anywhere'],
];
const num = (n) => Math.round(n).toLocaleString('en-ZA').replace(/[\s\u00a0,]/g, '\u00a0');
const BODY = ['age', 'height', 'weight'], KEPT = ['age', 'gender', 'height', 'activity', 'aim', 'maintenance'];
const SAY = { age: 'your age in years, from 18. These sums are only for adults', height: 'your height in cm, such as 172', weight: 'your weight in kg, such as 70.5', maintenance: 'your maintenance calories, between 1000 and 6000 kcal' };

export function bodyQuestions({ $, esc, store, person, press }) {
  const today = () => dayOf(new Date());
  let f = null; // the answers so far. The typed ones are text: { track, age, gender, height, weight, activity, aim, knows: 'yes' | 'no', maintenance, use: 'plan' | 'keep', was, target }

  const value = (k) => {
    const s = String(f[k] ?? '').trim().replace(/\s*(kg|cm|m|kcal|years?)$/i, '').replace(/\s/g, ''), n = /^\d+([.,]\d+)?$/.test(s) ? numberOf(s) : null;
    if (n === null) return null;
    const v = k === 'height' && n < 3 ? Math.round(n * 100) : k === 'weight' ? Math.round(n * 10) / 10 : Math.round(n); // 1.72 m is 172 cm
    return v >= LIMITS[k][0] && v <= LIMITS[k][1] ? v : null;
  };
  const answers = () => ({ ...Object.fromEntries(BODY.map((k) => [k, value(k)])), gender: f.gender, activity: f.activity, aim: f.aim, maintenance: f.knows === 'yes' ? value('maintenance') : null });
  const plan = () => (f.knows === 'yes' && !value('maintenance') ? null : f.knows ? planFor(answers()) : null);
  const same = () => { const a = answers(); return f.was !== null && [...KEPT, 'weight'].every((k) => (a[k] ?? null) === (f.was[k] ?? null)); };
  const off = () => !f.target && !!f.was?.aim; // they had a plan, and switched the targets off since
  const differs = (p) => off() || !!f.target && ['kcal', 'protein', 'carbs', 'fat'].some((k) => (f.target[k] ?? null) !== p[k]);

  function start() {
    const g = readGoals(store.view().goals), a = g.about, known = (list, v) => list.find(([k]) => k === norm(v))?.[0] ?? '', said = saidMacros(store.view().people, person.me());
    const was = a && { age: ageOn(a, today()), gender: known(GENDERS, a.gender), height: a.height, weight: g.weights.at(-1)?.kg ?? null, activity: known(ACTIVITIES, a.activity), aim: known(AIMS, a.aim), maintenance: a.maintenance };
    f = { was, target: targetOn(g.targets, today()), track: a?.aim && person.macros() ? (was.aim ? 'plan' : 'numbers') : said === false ? 'no' : '', use: '', knows: was?.aim ? (a.maintenance ? 'yes' : 'no') : '',
      gender: was?.gender ?? '', activity: was?.activity ?? '', aim: was?.aim ?? '', ...Object.fromEntries(['age', 'height', 'maintenance'].map((k) => [k, String(was?.[k] ?? '')])), weight: String(g.weights.at(-1)?.kg ?? '') };
  }
  // Asked once: not who switched the macros off, nor who has chosen a plan or their own targets
  const open = () => saidMacros(store.view().people, person.me()) !== false && !readGoals(store.view().goals).about?.aim;
  const steps = () => ['track', ...(f.track === 'plan' ? ['body', 'aim', 'energy', 'plan'] : [])];

  // ---------- the questions ----------

  const group = (k, list, note = true) => `<div class="row choices" role="group" aria-labelledby="ask-${k}">${list.map(([v, label, more]) => press(k, v, f[k] === v, label, note ? more : '')).join('')}</div>`;
  const box = (k, label, mode, hint) => `<label><span>${label}</span><input class="field" data-body="${k}" inputmode="${mode}" maxlength="8" autocomplete="off" value="${esc(f[k])}" placeholder="${hint}"></label>`;
  const section = (k, title, hint, inside) => `<section class="query" data-ask="${k}"><h3 id="ask-${k}">${title}</h3>${hint ? `<p class="muted">${hint}</p>` : ''}${inside}<p class="problem" role="alert"></p></section>`;
  const html = (k) => ({
    track: () => section(k, 'Would you like help eating towards a goal?', 'We can follow your calories, protein and vitamins from the meals you plan, so you see how a day adds up.', group('track', TRACK)),
    body: () => section(k, 'About you', 'This sets what your body needs in a day. It shows only on your profile.', `<div class="four">${box('age', 'Age', 'numeric', '')}${box('height', 'Height, cm', 'decimal', '')}${box('weight', 'Weight, kg', 'decimal', '')}</div>
      <h4 id="ask-gender">Gender</h4>${group('gender', GENDERS)}<small class="muted">Calorie and vitamin needs differ between the two. Without it, your calories are the middle of both.</small>
      <h4 id="ask-activity">How active are you in a normal week?</h4>${group('activity', ACTIVITIES)}`),
    aim: () => section(k, 'What is your goal?', '', group('aim', AIMS)),
    energy: () => section(k, 'Do you know your maintenance calories?', 'That is what you can eat in a day without gaining or losing weight.', `${group('knows', [['no', 'No, work it out for me'], ['yes', 'Yes, I know them']])}${f.knows === 'yes' ? `<div class="four">${box('maintenance', 'Maintenance, kcal a day', 'numeric', '2200')}</div>` : ''}`),
    plan: () => section(k, 'Your plan for a day', '', `<div data-plan>${planHtml()}</div>`),
  })[k]();

  function planHtml() {
    const p = plan();
    if (!p) return '<p class="muted">Your calories show here once the questions above are answered.</p>';
    const a = answers(), aim = AIMS.find(([k]) => k === a.aim), week = Math.abs(p.week), need = needsFor({ ...a, kcal: p.kcal }), choose = differs(p), use = f.use || (same() ? 'keep' : 'plan');
    const why = p.note === 'light' ? 'Your weight is already low for your height, so this plan keeps you at your weight instead of losing more.'
      : p.note === 'least' ? `This is the lowest we suggest without a dietitian, so you may lose weight more slowly.` : p.change ? `${num(Math.abs(p.change))} kcal ${p.change < 0 ? 'below' : 'above'} maintenance${week >= .1 ? `, which is about ${week} kg a week at first` : ''}.` : 'The same as your maintenance.';
    return `<p class="plan-kcal"><b>${num(p.kcal)}</b> kcal a day</p><p>${esc(aim[1])}. ${why}</p>
      <dl class="plan-macros">${[['Protein', p.protein], ['Carbs', p.carbs], ['Fat', p.fat]].map(([l, n]) => `<div><dt>${l}</dt><dd>${n} g</dd></div>`).join('')}</dl>
      <p class="muted small">Maintenance: ${num(p.maintenance)} kcal, ${p.known ? 'as you gave it' : 'estimated from your age, gender, height, weight and activity'}. Your vitamin and mineral goals follow too, such as iron ${need.iron} mg, calcium ${num(need.calcium)} mg and vitamin B1 ${need.b1} mg.</p>
      ${choose ? `<h4 id="ask-use">${off() ? 'Your daily targets are switched off' : `You have targets already: ${num(f.target.kcal ?? 0)} kcal and ${num(f.target.protein ?? 0)} g protein`}</h4><div class="row choices" role="group" aria-labelledby="ask-use">${press('use', 'plan', use === 'plan', 'Use this plan')}${press('use', 'keep', use === 'keep', off() ? 'Leave them off' : 'Keep my targets')}</div>` : ''}
      <p class="muted small">An estimate for healthy adults. If you are pregnant, breastfeeding or have a medical condition, ask a doctor or dietitian first. You can change the targets with the pencil on the Macros page.</p>`;
  }

  const choose = (k, v) => { f[k] = v; if (k !== 'use') f.use = ''; };
  function complete(k) { // true when everything in a question is answered, else it says there what is missing
    const missing = {
      track: () => (f.track ? '' : 'Choose one of the three.'),
      body: () => { const off = BODY.find((x) => value(x) === null); return off ? `Type ${SAY[off]}.` : !f.gender ? 'Choose a gender, or “Prefer not to say”.' : !f.activity ? 'Choose how active you are.' : ''; },
      aim: () => (f.aim ? '' : 'Choose a goal.'),
      energy: () => (!f.knows ? 'Choose one of the two.' : f.knows === 'yes' && value('maintenance') === null ? `Type ${SAY.maintenance}.` : ''),
      plan: () => '',
    }[k]();
    if (!missing) return true;
    const at = $(`#sheet [data-ask="${k}"]`); $('.problem', at).textContent = missing; at.scrollIntoView({ block: 'nearest' });
    return false;
  }
  function save() {
    const who = person.me(), goals = (op) => store.add({ doc: store.goals, ...op }), p = f.track === 'plan' ? plan() : null, now = today();
    store.add({ doc: 'people', do: 'macros', who, on: f.track !== 'no' });
    if (f.track === 'numbers') return void (f.was?.aim !== '' && goals({ do: 'about', to: { aim: OWN_AIM } }));
    if (!p) return;
    const a = answers(), use = f.use || (same() ? 'keep' : 'plan');
    if (!same()) goals({ do: 'about', to: { ...Object.fromEntries(KEPT.map((k) => [k, a[k] ?? null])), asked: now } });
    if (a.weight !== readGoals(store.view().goals).weights.at(-1)?.kg) goals({ do: 'weigh', date: now, to: { weight: a.weight } });
    if (differs(p) ? use === 'plan' : !f.target) goals({ do: 'goal', date: now, to: { kcal: p.kcal, protein: p.protein, carbs: p.carbs, fat: p.fat } });
  }

  document.addEventListener('input', (e) => { // the plan follows what is typed, without drawing the boxes again
    const k = e.target.dataset?.body, at = $('#sheet [data-plan]');
    if (!k || !f) return;
    f[k] = e.target.value; f.use = '';
    if (at) at.innerHTML = planHtml();
  });
  return { start, open, steps, html, choose, complete, save };
}
