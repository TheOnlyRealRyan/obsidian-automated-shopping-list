// A floating card with a recipe's photo and main facts, for anything on the page that has data-peek="recipe name".
// It follows the mouse. On a touch screen a tap shows it, and the next tap anywhere puts it away.
import { DISH } from './match.js';

export function peek({ $, esc, cap, recipe, node, time, made, mainOf, picture, cost, macros }) {
  const box = document.createElement('div');
  box.id = 'peek'; box.setAttribute('aria-hidden', 'true'); box.popover = 'manual'; document.body.append(box);
  let now = null;
  const hide = () => { now = null; if (box.matches(':popover-open')) box.hidePopover(); };

  function fill(r) {
    const facts = [['Time', time(r)], ['Servings', r.servings], ['Cost', cost(r)], ['Macros', macros(r)], ['Cuisine', r.cuisine], ['Season', r.season.map(cap).join(', ')]].filter(([, v]) => v);
    const main = mainOf(r);
    box.innerHTML = `<div class="pic"${r.types[0] ? ` style="--c:var(--${r.types[0]})"` : ''}>${DISH}</div><div class="facts"><h3>${node(r)}<span>${esc(r.name)}</span></h3><p class="muted">${esc(made(r))}</p>
      <dl>${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>${main.length ? `<p class="main">${esc(main.slice(0, 7).join(', '))}${main.length > 7 ? ` and ${main.length - 7} more` : ''}</p>` : ''}</div>`;
    if (r.image) picture(r.image).then((src) => { // the drawing of a plate stays until the photo is here
      if (!src || now !== r.name) return;
      const img = new Image(); img.alt = ''; img.src = src; $('.pic', box)?.append(img);
    });
  }

  function show(name, x, y, touch) {
    const r = recipe(name);
    if (!r) return hide();
    if (now !== r.name) { now = r.name; fill(r); if (!box.matches(':popover-open')) box.showPopover(); }
    const w = box.offsetWidth, h = box.offsetHeight, fit = (n, size, all) => Math.max(8, Math.min(all - size - 8, n));
    const left = touch ? x - w / 2 : x + 20 + w + 8 < innerWidth ? x + 20 : x - w - 20;
    const top = touch ? (y - h - 24 > 8 ? y - h - 24 : y + 24) : y - h / 3;
    box.style.transform = `translate(${Math.round(fit(left, w, innerWidth))}px, ${Math.round(fit(top, h, innerHeight))}px)`;
  }

  const at = (e) => { const el = e.target.closest?.('[data-peek]'); return el && !el.closest('.turning') ? el.dataset.peek : null; };
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const name = at(e);
    if (name) show(name, e.clientX, e.clientY); else if (now) hide();
  });
  document.addEventListener('click', (e) => {
    const name = at(e), again = name && recipe(name)?.name === now;
    if (e.pointerType !== 'touch') return;
    if (name && !again) show(name, e.clientX, e.clientY, true); else hide();
  });
  document.documentElement.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') hide(); });
  document.addEventListener('keydown', () => { if (now) hide(); });
  document.addEventListener('close', hide, true); // a sheet that closes takes it along
  document.addEventListener('scroll', hide, { capture: true, passive: true });
  addEventListener('hashchange', hide);
  return { hide };
}
