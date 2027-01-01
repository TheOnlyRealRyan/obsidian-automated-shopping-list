// Takes a row of a list off with a swipe to the left or right, for fingers and pens. A mouse gets a cross on the row instead.
// Up and down still scrolls: the rows have `touch-action: pan-y` in style.css. The listeners are on the document, as the rows are drawn again often
const START = 10, FAR = .35, FAST = .5; // px before it counts as a swipe, part of the width that takes it off, px per ms that does too

export const takesOff = (x, width, ms) => Math.abs(x) > width * FAR || (Math.abs(x) > 40 && Math.abs(x) / Math.max(1, ms) > FAST);

export function swipeOff(rows, gone) { // rows: the selector, gone(row): what to do once it has left
  let from = null, quiet = 0;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const place = (el, x) => el.style.setProperty('--x', x + 'px');
  document.addEventListener('pointerdown', (e) => {
    const el = e.pointerType !== 'mouse' && e.isPrimary && e.target.closest?.(rows);
    if (el) from = { el, id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, by: 0, on: false };
  });
  document.addEventListener('pointermove', (e) => {
    if (e.pointerId !== from?.id) return;
    const x = e.clientX - from.x, y = e.clientY - from.y;
    if (!from.on) {
      if (Math.hypot(x, y) < START) return;
      if (Math.abs(x) <= Math.abs(y)) { from = null; return; }
      from.on = true; from.el.classList.add('swiped');
      try { from.el.setPointerCapture(e.pointerId); } catch { /* drawn again meanwhile */ }
    }
    from.by = x; place(from.el, x);
  });
  const end = (e) => {
    if (e.pointerId !== from?.id) return;
    const { el, by, at, on } = from; from = null;
    if (!on) return;
    quiet = performance.now(); // the click after it must not tick the item
    const off = e.type === 'pointerup' && el.isConnected && takesOff(by, el.offsetWidth, e.timeStamp - at);
    el.classList.add('let-go'); place(el, off ? Math.sign(by) * el.offsetWidth : 0);
    setTimeout(() => { if (off) gone(el); else el.classList.remove('swiped', 'let-go'); }, still.matches ? 0 : 180);
  };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  document.addEventListener('click', (e) => { if (performance.now() - quiet < 350 && e.target.closest?.(rows)) { e.preventDefault(); e.stopPropagation(); } }, true);
}
