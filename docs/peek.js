// A floating card with a recipe's photo and main facts, for anything on the page that has data-peek="recipe name".
// It follows the mouse. On a touch screen a tap shows it, and the next tap anywhere puts it away. A button or a link keeps
// its own tap, so there it is for the mouse only, and it waits a moment before it opens, to stay out of the way of a click.
// With data-go as well, a click opens the recipe. On a touch screen the first tap shows the card and a tap on the card opens it.
import { DISH } from './match.js';

export function peek({ prefs, $, esc, cap, recipe, node, time, made, link, mainOf, picture, loaded, cost, macros }) {
  const box = document.createElement('div');
  box.id = 'peek'; box.setAttribute('aria-hidden', 'true'); box.popover = 'manual'; document.body.append(box);
  let now = null, soon = 0, next = null; // next: what the mouse is waiting on
  const hide = () => { clearTimeout(soon); now = next = null; if (box.matches(':popover-open')) box.hidePopover(); };

  function fill(r) {
    const facts = [['Time', time(r)], ['Servings', r.servings], ['Cost', cost(r)], ['Macros', macros(r)], ['Cuisine', r.cuisine], ['Season', r.season.map(cap).join(', ')]].filter(([, v]) => v);
    const main = mainOf(r);
    box.innerHTML = `<div class="pic"${r.types[0] ? ` style="--c:var(--${r.types[0]})"` : ''}>${DISH}</div><div class="facts"><h3>${node(r)}<span>${esc(r.name)}</span></h3><p class="muted">${esc(made(r))}</p>${prefs.badge(r)}
      <dl>${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>${main.length ? `<p class="main">${esc(main.slice(0, 7).join(', '))}${main.length > 7 ? ` and ${main.length - 7} more` : ''}</p>` : ''}</div>`;
    const photo = () => now === r.name && picture(r.image).then((src) => { // the drawing of a plate stays until the photo is here
      if (!src || now !== r.name) return;
      const img = new Image(); img.alt = ''; img.src = src; $('.pic', box)?.append(img);
    });
    if (r.image) { if (loaded(r.image)) photo(); else setTimeout(photo, 150); } // not for every row the mouse only passes
  }

  function show(name, x, y, touch, go) {
    const r = recipe(name);
    if (!r) return hide();
    if (now !== r.name || !box.matches(':popover-open')) {
      now = r.name; fill(r);
      if (!box.matches(':popover-open')) { (document.querySelector('dialog:modal') ?? document.body).append(box); box.showPopover(); } // outside an open sheet it could not be tapped
    }
    box.classList.toggle('go', !!(touch && go));
    if (touch && go && !$('.open', box)) $('.facts', box).insertAdjacentHTML('beforeend', '<p class="open">Open recipe</p>');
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
  const visit = (name) => { hide(); location.hash = link(name); };
  document.addEventListener('click', (e) => {
    if (box.contains(e.target)) { if (now) visit(now); return; }
    const el = at(e), acts = el?.closest('button, a'), name = !acts && el?.dataset.peek, again = name && recipe(name)?.name === now;
    if (e.pointerType !== 'touch') { if (acts) hide(); else if (name && 'go' in el.dataset) visit(recipe(name).name); return; }
    if (name && !again) show(name, e.clientX, e.clientY, true, 'go' in el.dataset); else hide();
  });
  document.documentElement.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') hide(); });
  document.addEventListener('keydown', () => { if (now) hide(); });
  document.addEventListener('close', hide, true); // a sheet that closes takes it along
  document.addEventListener('scroll', hide, { capture: true, passive: true });
  addEventListener('hashchange', hide);
  return { hide };
}
