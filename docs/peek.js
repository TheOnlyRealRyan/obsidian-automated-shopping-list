// A floating card with a recipe's photo and main facts, for anything on the page that has data-peek="recipe name".
// It follows the mouse. On a touch screen a tap shows it, and the next tap anywhere puts it away. A button or a link keeps
// its own tap, so there it is for the mouse only, and it waits a moment before it opens, to stay out of the way of a click.
import { DISH } from './match.js';

export function peek({ $, esc, cap, recipe, node, time, made, mainOf, picture, loaded, cost, macros }) {
  const box = document.createElement('div');
  box.id = 'peek'; box.setAttribute('aria-hidden', 'true'); box.popover = 'manual'; document.body.append(box);
  let now = null, soon = 0, next = null; // next: what the mouse is waiting on
  const hide = () => { clearTimeout(soon); now = next = null; if (box.matches(':popover-open')) box.hidePopover(); };

  function fill(r) {
    const facts = [['Time', time(r)], ['Servings', r.servings], ['Cost', cost(r)], ['Macros', macros(r)], ['Cuisine', r.cuisine], ['Season', r.season.map(cap).join(', ')]].filter(([, v]) => v);
    const main = mainOf(r);
    box.innerHTML = `<div class="pic"${r.types[0] ? ` style="--c:var(--${r.types[0]})"` : ''}>${DISH}</div><div class="facts"><h3>${node(r)}<span>${esc(r.name)}</span></h3><p class="muted">${esc(made(r))}</p>
      <dl>${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>${main.length ? `<p class="main">${esc(main.slice(0, 7).join(', '))}${main.length > 7 ? ` and ${main.length - 7} more` : ''}</p>` : ''}</div>`;
    const photo = () => now === r.name && picture(r.image).then((src) => { // the drawing of a plate stays until the photo is here
      if (!src || now !== r.name) return;
      const img = new Image(); img.alt = ''; img.src = src; $('.pic', box)?.append(img);
    });
    if (r.image) { if (loaded(r.image)) photo(); else setTimeout(photo, 150); } // not for every row the mouse only passes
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

  const at = (e) => { const el = e.target.closest?.('[data-peek]'); return el && !el.closest('.turning') ? el : null; };
  let mouse = null;
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const el = at(e), name = el?.dataset.peek;
    mouse = e;
    if (!name) { if (now || next) hide(); return; }
    if (now || !el.closest('button, a')) return show(name, e.clientX, e.clientY);
    if (next) { next = name; return; }
    next = name; soon = setTimeout(() => { const n = next; next = null; show(n, mouse.clientX, mouse.clientY); }, 300);
  });
  document.addEventListener('click', (e) => {
    const el = at(e), acts = el?.closest('button, a'), name = !acts && el?.dataset.peek, again = name && recipe(name)?.name === now;
    if (e.pointerType !== 'touch') { if (acts) hide(); return; }
    if (name && !again) show(name, e.clientX, e.clientY, true); else hide();
  });
  document.documentElement.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') hide(); });
  document.addEventListener('keydown', () => { if (now) hide(); });
  document.addEventListener('close', hide, true); // a sheet that closes takes it along
  document.addEventListener('scroll', hide, { capture: true, passive: true });
  addEventListener('hashchange', hide);
  return { hide };
}
