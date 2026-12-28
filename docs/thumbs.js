// The small photo in front of a recipe in a list. Until it is here, and for a recipe without one, its place shows a plate in the colour of the recipe's type.
// Each photo is kept as an element and moved into the list again after a redraw, so that nothing flickers while someone types in the search.
import { DISH } from './match.js';

export function thumbs({ esc, pictures }) {
  const kept = new Map(); // photo name -> its element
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
        if (el.querySelector('img')) continue;
        if (kept.has(name)) put(el, name);
        else pictures.thumb(name).then((src) => { if (src && el.isConnected && !el.querySelector('img')) put(el, name, src); });
      }
    },
    clear: () => kept.clear(),
  };
}
