// Dinner roulette: a wheel of dinners in season decides for one day. There is one veto, and then the wheel's word is final.
import { PARTS, norm } from './vault.js';
import { player } from './sounds.js';
import { confetti } from './confetti.js';
import { gone } from './dates.js';
import { mainOf } from './have.js';

export const SLICES = 10;
const SPEED = 0.56, RAMP = 350; // degrees a millisecond at its fastest, the same for every spin, and how long it takes to get there

// Dinners in season that are not on the plan yet, in a random order
export function deal({ recipes, names, season, luck = Math.random }) {
  const taken = new Set(names.filter(Boolean).map(norm));
  const pool = recipes.filter((r) => r.season.includes(season) && !r.types.some((t) => PARTS.includes(t)) && r.ingredients.trim() && !taken.has(norm(r.name)));
  return shuffle(pool, luck);
}
function shuffle(pool, luck = Math.random) {
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(luck() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  return pool;
}

// The wheels: the dinners that suit one best, in a random order. `value` says how much a dinner suits it, null when that is not known.
// It takes the best two in five, and at least six, so a wheel can have fewer slices than the ordinary one
const HEARTY = /stew|\bpies?\b|mash|curry|roast|pasta|spaghetti|lasagn|gnocchi|nachos|burger|\bsubs?\b|stroganoff|schnitzel|bourguignon|bolog|bolag|butter chicken|noodle soup|sunday|fried|mac\b/, RICH = /cream|cheese|cheddar|mozzarella|butter\b|bacon|potato|pasta|spaghetti|\bbuns?\b|gravy|chips/;
export function comfort(r, v) { // your own tag "comfort" or "comfort-food" settles it
  if (r.tags.some((t) => /^comfort/.test(norm(t)))) return 10;
  return (HEARTY.test(norm(r.name)) ? 3 : 0) + Math.min(3, mainOf(r).filter((i) => RICH.test(i) && !/coconut|peanut/.test(i)).length) + (v ? Math.min(v.kcal, 1000) / 500 : 0);
}
export const MODES = { '': ['All', null], protein: ['High protein', (r, v) => v?.protein ?? null], light: ['Light', (r, v) => (v?.kcal && v.kcal <= 650 ? -v.kcal : null)], comfort: ['Comfort', comfort] };
export function suits(pool, mode, macros, luck = Math.random) {
  const value = MODES[mode][1], list = value ? pool.map((r) => [value(r, macros(r)), r]).filter(([n]) => n !== null).sort((a, b) => b[0] - a[0]).map(([, r]) => r) : pool;
  return value ? shuffle(list.slice(0, Math.max(6, Math.ceil(list.length * .4))), luck) : list;
}

// How far the wheel has to stand turned, in degrees, for slice i of n to be under the pointer at the top.
// At least four whole turns further than now. `off` is where in the slice it stops, from -0.5 to 0.5
export function turnTo(now, i, n, off = 0) {
  const want = -(i + 0.5 + off * 0.8) * (360 / n), from = now + 4 * 360;
  return from + ((((want - from) % 360) + 360) % 360);
}

// The pegs on the rim: one on every border between slices, and more in between on a wheel with few slices
export const pegs = (n) => n * Math.ceil(9 / n);

// One spin worked out ahead: it picks up speed evenly, then slows down evenly, as a wheel with friction does.
// Returns how long it takes, how far it is when it stops speeding up, and the moment each peg goes past the flap, in milliseconds
export function course(from, to, step) {
  const far = to - from, length = 2 * far / SPEED, ramp = SPEED * RAMP / 2, rest = length - RAMP, beats = [];
  for (let at = (Math.floor(from / step) + 1) * step; at <= to; at += step) {
    const gone = at - from;
    beats.push(gone < ramp ? Math.sqrt(2 * gone * RAMP / SPEED) : length - Math.sqrt(2 * (far - gone) * rest / SPEED));
  }
  return { length, ramp, beats };
}

// The flap: every peg pushes it aside by the same amount, and it springs back before the next one
function flicks(beats, length) {
  const out = [{ transform: 'rotate(0deg)', offset: 0 }], add = (ms, deg) => { const offset = ms / length; if (offset > out.at(-1).offset && offset < 1) out.push({ transform: `rotate(${deg}deg)`, offset, easing: deg ? 'ease-out' : 'linear' }); };
  beats.forEach((ms, i) => { add(ms - 14, 0); add(ms, -17); add(ms + Math.min(120, (beats[i + 1] ?? Infinity) - ms - 16), 0); });
  return [...out, { transform: 'rotate(0deg)', offset: 1 }];
}

export function roulette({ prefs, $, person, keep, esc, plan, planDay, recipes, recipe, time, made, fullDay, acts, sheet, toast, DEFAULTS, redrawPlan, nearby, picture, card, food }) {
  let g = null; // { mode, pool, row, list, spare, angle, hit, veto, spinning }
  const sound = player(), loud = () => keep.get('roulette sound', true);
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const point = (deg, r) => { const a = (deg - 90) * Math.PI / 180; return `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`; };
  const short = (s) => (s.length > 19 ? s.slice(0, 18).trimEnd() + '…' : s);

  function wheel() {
    const n = g.list.length, size = 360 / n;
    return `<svg class="spin" viewBox="-108 -108 216 216" aria-hidden="true" style="transform:rotate(${g.angle}deg)">${g.list.map((r, i) => {
      const mid = (i + 0.5) * size, fill = `fill:color-mix(in srgb, var(--${r.types[0] ?? 'none'}) 34%, var(--page))`;
      const shape = n === 1 ? `<circle r="100" style="${fill}"/>` : `<path d="M0 0L${point(i * size, 100)}A100 100 0 ${size > 180 ? 1 : 0} 1 ${point((i + 1) * size, 100)}Z" style="${fill}"/>`;
      return `<g class="slice" data-peek="${esc(r.name)}" data-go>${shape}<text transform="rotate(${mid - 90})" x="95" text-anchor="end" dominant-baseline="central">${esc(short(r.name))}</text></g>`;
    }).join('')}${Array.from({ length: pegs(n) }, (_, i) => `<circle class="peg" r="1.7" transform="translate(${point(i * 360 / pegs(n), 97)})"/>`).join('')}<circle r="9" class="hub"/></svg><svg class="flap" viewBox="-12 -2 24 24" aria-hidden="true"><path class="pointer" d="M-8 0H8L0 18Z"/></svg>`;
  }

  function says() {
    if (g.spinning) return '<p class="muted">Spinning</p>';
    if (!g.hit) return `<p class="muted">${g.veto ? 'Spin to pick a dinner. You have one veto.' : 'Vetoed. The next one is final.'}</p>`;
    return `<h3>${esc(g.hit.name)}</h3><p class="muted">${esc([time(g.hit), made(g.hit).toLowerCase()].filter(Boolean).join(', '))}</p>`;
  }
  const canVeto = () => g.veto && g.list.length > 1;
  const buttons = () => (g.hit && !g.spinning
    ? `<button class="btn main" data-act="roulette-take">Plan it</button>${canVeto() ? '<button class="btn" data-act="roulette-veto">Veto</button>' : '<span class="muted">No veto left</span>'}`
    : `<button class="btn main" data-act="roulette-spin"${g.spinning ? ' disabled' : ''}>Spin</button>${g.veto && g.spare.length ? `<button class="btn" data-act="roulette-deal"${g.spinning ? ' disabled' : ''}>Other dinners</button>` : ''}`);
  const draw = (all) => {
    const el = $('#sheet [data-roulette]');
    if (!el) return;
    if (all) { $('.wheel', el).innerHTML = wheel(); photos(); }
    for (const b of el.querySelectorAll('[data-act=roulette-mode]')) { b.setAttribute('aria-pressed', b.dataset.v === g.mode); if (g.spinning) b.disabled = true; } // from the first spin on the wheel stays, or it would be a second veto
    $('.wheel', el).classList.toggle('turning', g.spinning);
    $('.outcome', el).innerHTML = says(); $('.turns', el).innerHTML = buttons();
  };

  async function photos() { // fetched ahead, two at a time, so that a card has its photo when it is asked for
    const mine = g, list = g.list, queue = list.filter((r) => r.image);
    const next = async () => { while (queue.length && g === mine && g.list === list) await picture(queue.shift().image); };
    next(); next();
  }

  acts.roulette = () => {
    const days = plan(), pool = deal({ recipes: recipes().filter(prefs.fits), names: [...days.map((d) => d.name), ...nearby()], season: DEFAULTS.season });
    const head = '<div class="shut"><h2>Dinner roulette</h2><button class="btn" data-act="close">Close</button></div>';
    if (!days.length || !pool.length) return sheet(`${head}<div class="in"><p>There is no ${DEFAULTS.season} dinner left that is not on the plan${prefs.any() ? ' and suits everyone’s allergies and diet' : ''}. <a href="#/analytics/check">Check which recipes have no season</a></p></div>`);
    const mine = g = { row: Math.max(0, days.findIndex((d) => !d.name && !gone(d))), mode: '', pool, list: pool.slice(0, SLICES), spare: pool.slice(SLICES), angle: 0, hit: null, veto: true, spinning: false };
    sheet(`${head}<div class="in roulette" data-roulette><div class="who"><label><span>Dinner for</span><select class="field" data-roulette-day>${days.map((d, i) => `<option value="${i}"${i === g.row ? ' selected' : ''}>${esc(fullDay(d.day) + (d.name ? ', replaces ' + d.name : ''))}</option>`).join('')}</select></label><button type="button" class="chip" data-act="roulette-sound" aria-pressed="${loud()}">Sound</button></div>
      <div class="seg" role="group" aria-label="Kind of wheel">${Object.entries(MODES).filter(([k]) => person.macros() || !['protein', 'light'].includes(k)).map(([k, [label]]) => `<button type="button" data-act="roulette-mode" data-v="${k}" aria-pressed="${!k}"${suits(pool, k, food.serving).length ? '' : ' disabled'}>${label}</button>`).join('')}</div>
      <div class="wheel">${wheel()}</div><div class="burst" aria-hidden="true"></div><div class="outcome" role="status">${says()}</div><div class="row turns">${buttons()}</div></div>`, '', () => { if (g === mine) { g = null; sound.hush(); } });
    photos();
    if (loud()) setTimeout(sound.wake, 50); // ready before the first spin
  };
  acts['roulette-mode'] = (b) => {
    const list = suits(g.pool, b.dataset.v, food.serving);
    Object.assign(g, { mode: b.dataset.v, list: list.slice(0, SLICES), spare: list.slice(SLICES), angle: 0 });
    draw(true);
  };
  acts['roulette-deal'] = () => { // the next ten; the ones shown go to the back of the queue
    const queue = [...g.spare, ...g.list];
    g.list = queue.slice(0, SLICES); g.spare = queue.slice(SLICES); g.angle = 0;
    draw(true); $('[data-act=roulette-deal]')?.focus();
  };
  acts['roulette-spin'] = async () => {
    const mine = g, i = Math.floor(Math.random() * g.list.length), el = $('#sheet .spin'), from = g.angle;
    g.angle = turnTo(g.angle, i, g.list.length, Math.random() - 0.5); g.spinning = true;
    card.hide(); draw();
    let timer = 0, done = false;
    const stop = () => {
      clearTimeout(timer);
      if (done || g !== mine) return; // stopped already, or closed
      done = true;
      el.style.transform = `rotate(${g.angle}deg)`; el.getAnimations().forEach((x) => x.cancel());
      g.spinning = false; g.hit = g.list[i]; g.beats = [];
      draw(); land(el, i); $('#sheet [data-act=roulette-take]')?.focus({ preventScroll: true });
    };
    if (loud()) await sound.wake();
    if (g !== mine) return; // closed while the sound woke up
    if (still()) { if (loud()) sound.play('fanfare'); return stop(); }
    // The browser gets the whole turn at once and plays it apart from the page's own work, so nothing on the page can make it stutter
    const { length, ramp, beats } = course(from, g.angle, 360 / pegs(g.list.length)), start = performance.now() + 60; // the sound needs a moment's notice
    const turn = el.animate([
      { transform: `rotate(${from}deg)`, easing: 'cubic-bezier(.33333, 0, .66667, .33333)' }, // these two curves are exactly t² and its mirror image
      { transform: `rotate(${from + ramp}deg)`, offset: RAMP / length, easing: 'cubic-bezier(.33333, .66667, .66667, 1)' },
      { transform: `rotate(${g.angle}deg)` },
    ], { duration: length, fill: 'both' });
    const flap = $('#sheet .flap').animate(flicks(beats, length), { duration: length, fill: 'backwards' });
    turn.startTime = flap.startTime = start;
    g.beats = [...beats.map((ms) => ['thump', start + ms]), ['fanfare', start + length]];
    if (loud()) sound.queue(g.beats);
    turn.finished.then(stop, () => {});
    timer = setTimeout(stop, length + 1500); // in case the browser holds the turning back, as in a tab in the background
  };

  // The slice that won lifts out of the wheel, its colours burst from the flap, and the name springs up
  function land(el, i) {
    const slice = el.children[i];
    el.append(slice); // drawn last, so it lies over its neighbours
    el.classList.add('landed'); slice.classList.add('won');
    if (still()) return;
    $('#sheet .outcome').firstElementChild?.animate([{ transform: 'scale(.6)', opacity: 0 }, { transform: 'scale(1.12)', opacity: 1, offset: .55 }, { transform: 'none' }], { duration: 520, easing: 'ease-out' });
    confetti($('#sheet .burst'), ['accent', ...g.list.flatMap((r) => r.types)]);
  }
  acts['roulette-sound'] = (b) => {
    keep.set('roulette sound', !loud()); b.setAttribute('aria-pressed', loud());
    if (!loud()) return sound.hush();
    sound.wake().then(() => { if (g?.beats?.length) sound.queue(g.beats); else sound.play('thump'); }); // halfway through a spin it joins in
  };
  acts['roulette-veto'] = () => {
    g.list = g.list.filter((r) => r !== g.hit); g.hit = null; g.veto = false; g.angle = 0;
    draw(true); $('[data-act=roulette-spin]')?.focus();
  };
  acts['roulette-take'] = () => {
    const row = g.row, name = g.hit.name, d = planDay(row, name);
    $('#sheet').close(); redrawPlan();
    if (d.name && d.name !== name) toast(`${d.name} replaced by ${name}.`, ['Undo', () => { planDay(row, d.name, !!recipe(d.name), d); redrawPlan(); }], 8000);
  };
  document.addEventListener('change', (e) => { if (g && e.target.dataset.rouletteDay !== undefined) g.row = Number(e.target.value); });
}
