// Dinner roulette: a wheel of dinners in season decides for one day. There is one veto, and then the wheel's word is final.
import { PARTS, norm } from './vault.js';
import { gone } from './dates.js';

export const SLICES = 10;

// Dinners in season that are not on the plan yet, in a random order
export function deal({ recipes, names, season, luck = Math.random }) {
  const taken = new Set(names.filter(Boolean).map(norm));
  const pool = recipes.filter((r) => r.season.includes(season) && !r.types.some((t) => PARTS.includes(t)) && r.ingredients.trim() && !taken.has(norm(r.name)));
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(luck() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  return pool;
}

// How far the wheel has to stand turned, in degrees, for slice i of n to be under the pointer at the top.
// At least five whole turns further than now. `off` is where in the slice it stops, from -0.5 to 0.5
export function turnTo(now, i, n, off = 0) {
  const want = -(i + 0.5 + off * 0.8) * (360 / n), from = now + 5 * 360;
  return from + ((((want - from) % 360) + 360) % 360);
}

export function roulette({ $, esc, plan, planDay, recipes, recipe, time, made, fullDay, acts, sheet, toast, DEFAULTS, redrawPlan, nearby }) {
  let g = null; // { row, list, spare, angle, hit, veto, spinning }
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const point = (deg, r) => { const a = (deg - 90) * Math.PI / 180; return `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`; };
  const short = (s) => (s.length > 19 ? s.slice(0, 18).trimEnd() + '…' : s);

  function wheel() {
    const n = g.list.length, size = 360 / n;
    return `<svg viewBox="-104 -112 208 216" aria-hidden="true"><g class="spin" style="transform:rotate(${g.angle}deg)">${g.list.map((r, i) => {
      const mid = (i + 0.5) * size, fill = `fill:color-mix(in srgb, var(--${r.types[0] ?? 'none'}) 34%, var(--page))`;
      const shape = n === 1 ? `<circle r="100" style="${fill}"/>` : `<path d="M0 0L${point(i * size, 100)}A100 100 0 ${size > 180 ? 1 : 0} 1 ${point((i + 1) * size, 100)}Z" style="${fill}"/>`;
      return `${shape}<text transform="rotate(${mid - 90})" x="95" text-anchor="end" dominant-baseline="central">${esc(short(r.name))}</text>`;
    }).join('')}<circle r="9" class="hub"/></g><path class="pointer" d="M-8 -110H8L0 -92Z"/></svg>`;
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
    if (all) $('.wheel', el).innerHTML = wheel();
    $('.says', el).innerHTML = says(); $('.turns', el).innerHTML = buttons();
  };

  acts.roulette = () => {
    const days = plan(), pool = deal({ recipes: recipes(), names: [...days.map((d) => d.name), ...nearby()], season: DEFAULTS.season });
    const head = '<div class="shut"><h2>Dinner roulette</h2><button class="btn" data-act="close">Close</button></div>';
    if (!days.length || !pool.length) return sheet(`${head}<div class="in"><p>There is no ${DEFAULTS.season} dinner left that is not on the plan. <a href="#/analytics/check">Check which recipes have no season</a></p></div>`);
    const mine = g = { row: Math.max(0, days.findIndex((d) => !d.name && !gone(d))), list: pool.slice(0, SLICES), spare: pool.slice(SLICES), angle: 0, hit: null, veto: true, spinning: false };
    sheet(`${head}<div class="in roulette" data-roulette><label><span>Dinner for</span><select class="field" data-roulette-day>${days.map((d, i) => `<option value="${i}"${i === g.row ? ' selected' : ''}>${esc(fullDay(d.day) + (d.name ? ', replaces ' + d.name : ''))}</option>`).join('')}</select></label>
      <div class="wheel">${wheel()}</div><div class="says" role="status">${says()}</div><div class="row turns">${buttons()}</div></div>`, '', () => { if (g === mine) g = null; });
  };
  acts['roulette-deal'] = () => { // the next ten; the ones shown go to the back of the queue
    const queue = [...g.spare, ...g.list];
    g.list = queue.slice(0, SLICES); g.spare = queue.slice(SLICES); g.angle = 0;
    draw(true); $('[data-act=roulette-deal]')?.focus();
  };
  acts['roulette-spin'] = () => {
    const mine = g, i = Math.floor(Math.random() * g.list.length), el = $('#sheet .spin');
    g.angle = turnTo(g.angle, i, g.list.length, Math.random() - 0.5); g.spinning = true;
    draw();
    let timer = 0, done = false;
    const stop = () => {
      clearTimeout(timer);
      if (done || g !== mine) return; // stopped already, or closed
      done = true;
      g.spinning = false; g.hit = g.list[i];
      draw(); $('#sheet [data-act=roulette-take]')?.focus({ preventScroll: true });
    };
    el.style.transform = `rotate(${g.angle}deg)`;
    if (still()) return stop();
    el.addEventListener('transitionend', stop, { once: true });
    timer = setTimeout(stop, 4600); // in case the browser skipped the turning, as in a tab in the background
  };
  acts['roulette-veto'] = () => {
    g.list = g.list.filter((r) => r !== g.hit); g.hit = null; g.veto = false; g.angle = 0;
    draw(true); $('[data-act=roulette-spin]')?.focus();
  };
  acts['roulette-take'] = () => {
    const row = g.row, name = g.hit.name, d = planDay(row, name);
    $('#sheet').close(); redrawPlan();
    toast(`${name} planned for ${fullDay(d.day)}.`, ['Undo', () => { planDay(row, d.name, !!recipe(d.name), d); redrawPlan(); }], 8000);
  };
  document.addEventListener('change', (e) => { if (g && e.target.dataset.rouletteDay !== undefined) g.row = Number(e.target.value); });
}
