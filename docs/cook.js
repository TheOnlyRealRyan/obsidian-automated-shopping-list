// Cooking view: one step at a time over the whole screen, for a phone propped up in the kitchen.
// Timers belong to the page and not to a step, so they carry on between steps and after closing the view.

const NUM = String.raw`\d+(?:[.,]\d+)?(?:\s+\d\/\d)?|\d\/\d|an?|half an`;
const TIME = new RegExp(String.raw`(?<!\bevery )(?<![\d.\/])(${NUM})(?:\s*(?:-|–|to|or)\s*(${NUM}))?\s*(?:more\s+)?(hours?|hrs?|h|minutes?|mins?|seconds?|secs?)\b(?:\s*(?:and\s*)?(\d+)\s*(?:minutes?|mins?)\b)?(?!\s*(?:early|less|ago)\b)`, 'gi');
const value = (s) => (/^half/i.test(s) ? 0.5 : /^an?$/i.test(s) ? 1 : s.replace(',', '.').split(/\s+/).reduce((n, x) => n + (x.includes('/') ? x.split('/')[0] / x.split('/')[1] : Number(x)), 0));

export const spoken = (sec) => {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return [h && h + ' h', m && m + ' min', s && s + ' sec'].filter(Boolean).join(' ');
};
export const clock = (sec) => {
  const p = (n) => String(n).padStart(2, '0'), h = Math.floor(sec / 3600);
  return (h ? h + ':' + p(Math.floor((sec % 3600) / 60)) : Math.floor(sec / 60)) + ':' + p(sec % 60);
};

// The times written in a step, in seconds. "15-20 minutes" gives 15: time to look, with a minute more one tap away.
export function times(text) {
  const out = [];
  for (const m of text.matchAll(TIME)) {
    const unit = /^h/i.test(m[3]) ? 3600 : /^m/i.test(m[3]) ? 60 : 1;
    const sec = Math.round(value(m[1]) * unit + (unit === 3600 && m[4] ? m[4] * 60 : 0));
    if (sec >= 10 && sec <= 12 * 3600 && !out.includes(sec)) out.push(sec);
  }
  return out;
}

let kit = null; // what app.js lends: { esc, steps: (r, steps) -> [{ html, under }], size, ingredients, recipe, keep, toast, closed, finish }
let view = null, pill = null, now = null, timers = [], tick = 0, sound = null, lock = null;
const reached = new Map(); // recipe -> the step it was left at

export const begun = (name) => reached.get(name) > 0;
const secondsLeft = (t) => Math.max(0, Math.ceil((t.ends - Date.now()) / 1000));
const save = () => kit.keep.set('timers', timers);

export function setupCook(tools) {
  kit = tools;
  timers = kit.keep.get('timers', []).filter((t) => Date.now() - t.ends < 600000); // a reload does not lose a timer
  pill = document.createElement('button');
  pill.className = 'btn main pill'; pill.hidden = true;
  pill.onclick = () => { const t = next(), r = t && kit.recipe(t.name); if (r?.directions) openCook(r); else { timers = timers.filter((x) => x !== t); save(); drawPill(); } };
  document.body.append(pill);
  if (timers.length) { run(); drawPill(); }
  document.addEventListener('visibilitychange', awake);
  addEventListener('hashchange', () => view?.open && view.close());
}

async function awake() { // keeps the screen on; browsers drop the lock whenever the page is hidden
  if (!view?.open || document.visibilityState !== 'visible') return;
  try { lock = await navigator.wakeLock?.request('screen'); if (!view.open) lock?.release(); } catch { /* battery saver, or not allowed */ }
}

export function openCook(r) {
  const steps = [...r.directions.split('\n'), ...r.extra.filter((x) => x.title === 'To finish').flatMap((x) => x.text.split('\n'))].filter((l) => l.trim());
  now = { r, steps, at: Math.min(reached.get(r.name) ?? 0, steps.length - 1), list: false };
  if (!view) {
    view = document.createElement('dialog');
    view.id = 'cook';
    document.body.append(view);
    view.addEventListener('click', click);
    view.addEventListener('keydown', keys);
    view.addEventListener('close', () => { lock?.release?.(); lock = null; document.documentElement.style.overflow = ''; drawPill(); kit.closed(); });
    swipes();
  }
  view.setAttribute('aria-label', 'Cooking ' + r.name);
  view.innerHTML = `<header><button class="btn" data-cook="close">Close</button><b>${kit.esc(r.name)}</b><button class="btn" data-cook="list" aria-expanded="false" aria-controls="cook-list">Ingredients</button></header>
    <div class="cook-clock"></div><div class="cook-timers"></div>
    <div class="cook-main"><section class="cook-step" tabindex="-1" aria-live="polite"></section><section id="cook-list" class="cook-list" aria-label="Ingredients"><h2>Ingredients ${kit.esc(kit.size(r))}</h2>${kit.ingredients(r)}</section></div>
    <footer><button class="btn" data-cook="back">Back</button><button class="btn main" data-cook="next"></button></footer>`;
  document.documentElement.style.overflow = 'hidden';
  view.showModal(); drawPill(); kit.clock.open(view.querySelector('.cook-clock'), r);
  draw(); drawTimers(); awake();
  view.querySelector('.cook-step').focus({ preventScroll: true });
}

function draw() {
  const { r, steps, at, list } = now, said = kit.steps(r, steps)[at], step = view.querySelector('.cook-step'), last = at === steps.length - 1;
  reached.set(r.name, at);
  step.innerHTML = `<h2>Step ${at + 1} of ${steps.length}</h2><p>${said.html}</p>${said.under}${times(steps[at]).length ? `<div class="row">${times(steps[at]).map((s) => `<button class="btn" data-cook="start" data-sec="${s}">Start ${spoken(s)} timer</button>`).join('')}</div>` : ''}`;
  step.scrollTop = 0;
  view.style.setProperty('--done', (at + 1) / steps.length);
  view.classList.toggle('listing', list);
  const b = view.querySelector('[data-cook=list]');
  b.textContent = list ? 'Show step' : 'Ingredients'; b.setAttribute('aria-expanded', list);
  view.querySelector('[data-cook=back]').disabled = at === 0;
  view.querySelector('[data-cook=next]').textContent = last ? 'Finish' : 'Next';
}

export const redrawStep = () => { if (view?.open) draw(); }; // after a swap

function move(by) {
  const to = now.at + by;
  if (to < 0) return;
  if (to >= now.steps.length) { const { r } = now; reached.delete(r.name); timers = timers.filter((t) => t.name !== r.name || secondsLeft(t)); save(); view.close(); kit.finish(r); return; }
  now.at = to; now.list = false; draw();
}

function click(e) {
  const b = e.target.closest('[data-cook]');
  if (!b) return;
  const { cook, id } = b.dataset;
  if (cook === 'close') view.close();
  if (cook === 'next' && by(b)) move(1);
  if (cook === 'back') move(-1);
  if (cook === 'list') { now.list = !now.list; draw(); }
  if (cook === 'start') start(Number(b.dataset.sec));
  if (cook === 'more') { const t = timers.find((x) => x.id === id); if (t) { t.ends = Math.max(t.ends, Date.now()) + 60000; t.rung = 0; save(); drawTimers(); } }
  if (cook === 'stop' && !b.dataset.sure && secondsLeft(timers.find((x) => x.id === id))) { // a slip of the finger should not lose a running timer
    b.dataset.sure = 1; b.textContent = 'Tap again to stop';
    setTimeout(() => { delete b.dataset.sure; b.textContent = 'Stop'; }, 4000);
    return;
  }
  if (cook === 'stop') { timers = timers.filter((x) => x.id !== id); save(); drawTimers(); view.querySelector('.cook-step').focus({ preventScroll: true }); }
}
const by = (b) => !(b.dataset.at && Date.now() - b.dataset.at < 250) && (b.dataset.at = Date.now()); // a double tap is one step

function keys(e) {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'ArrowRight' && now.at < now.steps.length - 1) { e.preventDefault(); move(1); }
  if (e.key === 'ArrowLeft') { e.preventDefault(); move(-1); }
}

function swipes() {
  let from = null;
  view.addEventListener('touchstart', (e) => { from = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
  view.addEventListener('touchend', (e) => {
    if (!from) return;
    const x = e.changedTouches[0].clientX - from[0], y = e.changedTouches[0].clientY - from[1];
    from = null;
    if (Math.abs(x) < 60 || Math.abs(x) < 2 * Math.abs(y)) return;
    if (x > 0) move(-1); else if (now.at < now.steps.length - 1) move(1); // finishing is left to the button
  }, { passive: true });
}

// ---------- timers ----------

function start(sec) {
  try { sound ??= new AudioContext(); sound.resume(); } catch { /* no sound here */ } // sound is only allowed after a tap
  timers.push({ id: crypto.randomUUID(), sec, ends: Date.now() + sec * 1000, name: now.r.name, step: now.at + 1, rung: 0 });
  save(); drawTimers(); run();
}

function run() {
  clearInterval(tick);
  tick = setInterval(() => {
    if (!timers.length) return clearInterval(tick);
    for (const t of timers) {
      if (secondsLeft(t) > 0 || t.rung >= 20) continue;
      if (!t.rung && !view?.open) kit.toast(`Time is up: ${spoken(t.sec)}, step ${t.step} of ${t.name}.`, null, 10000);
      if (++t.rung === 1) save();
      if (t.rung % 2) ring();
    }
    if (view?.open) drawTimers(); else drawPill();
  }, 1000);
}

function ring() {
  navigator.vibrate?.([200, 100, 200]);
  if (sound?.state !== 'running') return;
  for (const [at, hz] of [[0, 880], [0.22, 1175]]) {
    const o = sound.createOscillator(), g = sound.createGain(), t = sound.currentTime + at;
    o.frequency.value = hz; g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o.connect(g).connect(sound.destination); o.start(t); o.stop(t + 0.2);
  }
}

// With the view closed, the timer that is up first stays in sight and leads back to it
const next = () => timers.toSorted((a, b) => a.ends - b.ends)[0];
function drawPill() {
  const t = next();
  pill.hidden = !t || !!view?.open;
  if (t) pill.textContent = `${t.name}, ${secondsLeft(t) ? clock(secondsLeft(t)) : 'time is up'}`;
}

function drawTimers() {
  const box = view.querySelector('.cook-timers'), shape = timers.map((t) => t.id + !secondsLeft(t)).join();
  if (box.dataset.shape !== shape) { // the buttons stay in place while a timer counts, so that a tap or focus is not lost
    box.dataset.shape = shape;
    box.innerHTML = timers.map((t) => { const up = !secondsLeft(t); return `<div class="timer${up ? ' up' : ''}"${up ? ' role="alert"' : ''}><b data-left="${t.id}"></b><span>${up ? `${spoken(t.sec)}, ` : ''}step ${t.step}${t.name === now.r.name ? '' : ' of ' + kit.esc(t.name)}</span><button class="btn" data-cook="more" data-id="${t.id}">Add 1 min</button><button class="btn" data-cook="stop" data-id="${t.id}">Stop</button></div>`; }).join('');
  }
  for (const t of timers) box.querySelector(`[data-left="${t.id}"]`).textContent = secondsLeft(t) ? clock(secondsLeft(t)) : 'Time is up';
}
