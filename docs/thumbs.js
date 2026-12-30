// The small photo in front of a recipe in a list. Until it is here, and for a recipe without one, its place shows a plate in the colour of the recipe's type.
// Each photo is kept as an element and moved into the list again after a redraw, so that nothing flickers while someone types in the search.
import { DISH } from './match.js';
import { svg } from './lean.js';

// How large the photos of a list are. Each list has its own size, kept on this device
const SIZES = {
  small: ['Small', '<path d="M4 6.500h2M10 6.500h10M4 12h2M10 12h10M4 17.500h2M10 17.500h10"/>'],
  medium: ['Medium', '<rect x="4" y="5" width="6" height="5.500" rx="1"/><rect x="4" y="13.500" width="6" height="5.500" rx="1"/><path d="M13.500 7.750H20M13.500 16.250H20"/>'],
  large: ['Large', '<rect x="4" y="4.500" width="16" height="11" rx="1.500"/><path d="M4 19.500h10"/>'],
};
export function photoSizes(keep) {
  const now = keep.get('sizes', {}), of = (where) => (Object.hasOwn(SIZES, now[where] ?? '') ? now[where] : 'small');
  return {
    of,
    set(where, v) { now[where] = v; keep.set('sizes', now); },
    html: (where) => `<div class="seg size" role="group" aria-label="Photo size">${Object.entries(SIZES).map(([v, [label, icon]]) => `<button type="button" data-act="size" data-where="${where}" data-v="${v}" aria-pressed="${of(where) === v}" aria-label="${label} photos" title="${label} photos">${svg(icon)}</button>`).join('')}</div>`,
  };
}

export function thumbs({ esc, pictures }) {
  const kept = new Map(); // photo name -> its element
  const sharp = new Set(); // names whose element is the sharp photo
  // Large photos need the sharp one, which is only looked up for those that come into view
  const seen = new IntersectionObserver((all) => all.forEach(({ isIntersecting, target: el }) => {
    if (!isIntersecting) return;
    seen.unobserve(el);
    const name = el.dataset.thumb;
    pictures.get(name).then(async (src) => {
      if (!src || sharp.has(name)) return;
      const img = new Image(); img.alt = ''; img.src = src;
      await img.decode();
      if (!el.isConnected) return; // redrawn meanwhile, and the new place asks again
      el.querySelector('img')?.remove(); el.append(img); kept.set(name, img); sharp.add(name);
    }).catch(() => {});
  }), { rootMargin: '300px' });
  function put(el, name, src) {
    let img = kept.get(name);
    if (!img) { img = new Image(); img.alt = ''; img.decoding = 'async'; img.src = src; kept.set(name, img); }
    el.append(img.isConnected ? img.cloneNode() : img); // two lists can show the same recipe
  }
  return {
    html: (r) => `<span class="pic thumb"${r.image ? ` data-thumb="${esc(r.image)}"` : ''}${r.types[0] ? ` style="--c:var(--${r.types[0]})"` : ''}>${DISH}</span>`,
    paint() {
      for (const el of document.querySelectorAll('[data-thumb]')) {
        const name = el.dataset.thumb;
        if (!sharp.has(name) && el.closest('.large')) seen.observe(el);
        if (el.querySelector('img')) continue;
        if (kept.has(name)) put(el, name);
        else pictures.thumb(name).then((src) => { if (src && el.isConnected && !el.querySelector('img')) put(el, name, src); });
      }
    },
    clear() { kept.clear(); sharp.clear(); },
  };
}
