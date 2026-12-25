// Cooking step by step: one step at a time in large type, timers for the times in the step, and a screen that stays on.
const UNIT = '(h(?:ours?|rs?|r)?|min(?:ute)?s?|sec(?:ond)?s?)\\b';
const TIME = new RegExp(`(\\d+(?:\\.\\d+)?)(?:\\s*(?:-|–|to)\\s*\\d+(?:\\.\\d+)?)?\\s*${UNIT}(?:\\s*(?:and\\s*)?(\\d+)\\s*min(?:ute)?s?\\b)?`, 'gi');
const SECONDS = { h: 3600, m: 60, s: 1 };

export function timesIn(step) { // seconds for each time named in a step. A range gives its start, to look in early
  const out = [];
  for (const [, n, unit, more] of step.matchAll(TIME)) {
    const per = SECONDS[unit[0].toLowerCase()], s = Math.round(n * per) + (per === 3600 && more ? more * 60 : 0);
    if (s >= 30 && s <= 6 * 3600 && !out.includes(s)) out.push(s);
  }
  return out;
}
export const spell = (s) => [[Math.floor(s / 3600), 'h'], [Math.floor(s / 60) % 60, 'min'], [s % 60, 'sec']].filter(([n]) => n).map((x) => x.join(' ')).join(' ');
export function clock(s) {
  const two = (n) => String(n).padStart(2, '0'), h = Math.floor(s / 3600);
  return (h ? h + ':' + two(Math.floor(s / 60) % 60) : Math.floor(s / 60)) + ':' + two(s % 60);
}

export function cook({ $, esc, recipe, acts, sheet, toast, inline, ingredientsHtml, markCooked }) {
  const left = new Map(); // where each recipe was left, for as long as the page is open
  let name = '', timers = [], sound = null, lock = null, tick = 0;

  const steps = () => (recipe(name)?.directions ?? '').split('\n').filter((l) => l.trim());
  const at = () => Math.min(left.get(name) ?? 0, steps().length - 1);
  const shown = () => $('#sheet [data-cook]');

  const rest = (t) => clock(Math.max(0, Math.ceil((t.end - Date.now()) / 1000)));
  function drawTimers() { // the rows only when one starts, ends or goes, and the clocks in between
    const box = $('#sheet .timers'), key = timers.map((t) => t.id + t.done).join();
    if (!box) return;
    if (box.dataset.key !== key) {
      box.dataset.key = key;
      box.innerHTML = timers.map((t) => `<div class="timer"${t.done ? ' role="alert"' : ''}><b>${rest(t)}</b><span>${t.done ? `${esc(spell(t.seconds))} is up. ` : ''}${esc(t.of)}</span><button class="btn" data-act="cook-stop" data-id="${t.id}">${t.done ? 'Close' : 'Stop'}</button></div>`).join('');
    } else [...box.children].forEach((el, i) => { el.firstChild.textContent = rest(timers[i]); });
  }
  function body() {
    const all = steps(), i = at(), r = recipe(name);
    return `<p class="muted">Step ${i + 1} of ${all.length}</p><p class="step" tabindex="-1">${inline(all[i])}</p>
      <div class="row">${timesIn(all[i]).map((s) => `<button class="btn" data-act="cook-time" data-s="${s}">Start ${spell(s)} timer</button>`).join('')}</div>
      <details><summary>Ingredients${r.scale === 1 ? '' : ` at ${r.scale}x`}</summary>${ingredientsHtml(r)}</details>`;
  }
  const footHtml = () => `<button class="btn" data-act="cook-step" data-by="-1"${at() ? '' : ' disabled'}>Back</button>${at() < steps().length - 1 ? '<button class="btn main" data-act="cook-step" data-by="1">Next step</button>' : '<button class="btn main" data-act="cook-done">Mark as cooked</button>'}`;
  function draw() {
    const open = $('#sheet details')?.open;
    shown().innerHTML = body(); $('#sheet .cookfoot').innerHTML = footHtml(); drawTimers();
    if (open) $('#sheet details').open = true;
  }

  // The screen stays on while the steps are open. The browser lets go when the page is hidden, so it is asked again
  async function awake() {
    if (!shown() || lock || document.visibilityState !== 'visible') return;
    try { const l = lock = await navigator.wakeLock?.request('screen'); l?.addEventListener('release', () => { lock = null; }); if (!shown()) sleep(); } catch { lock = null; }
  }
  const sleep = () => { lock?.release(); lock = null; };

  function beat() {
    const up = timers.filter((t) => !t.done && t.end <= Date.now());
    for (const t of up) { t.done = true; if (!shown()) toast(`${spell(t.seconds)} is up: ${t.of}.`, null, 60000); }
    if (up.length) ring();
    if (!shown()) timers = timers.filter((t) => !t.done);
    if (timers.every((t) => t.done)) { clearInterval(tick); tick = 0; }
    drawTimers();
  }
  function ring() {
    navigator.vibrate?.([300, 150, 300, 150, 300]);
    if (!sound) return;
    for (let i = 0; i < 3; i++) {
      const o = sound.createOscillator(), g = sound.createGain(), t = sound.currentTime + i * 0.5;
      o.frequency.value = 880; g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
      o.connect(g).connect(sound.destination); o.start(t); o.stop(t + 0.4);
    }
  }

  acts.cook = (b) => {
    name = recipe(b.dataset.name).name;
    timers = timers.filter((t) => !t.done);
    sheet(`<div class="shut"><h2>${esc(name)}</h2><button class="btn" data-act="close">Close</button></div><div class="timers"></div><div class="in stack" data-cook></div><div class="cookfoot"></div>`, 'tall cooking', sleep);
    draw(); awake();
  };
  acts['cook-step'] = (b) => { left.set(name, Math.max(0, at() + Number(b.dataset.by))); draw(); shown().scrollTop = 0; $('#sheet .step').focus(); };
  acts['cook-time'] = (b) => {
    const seconds = Number(b.dataset.s);
    try { sound ??= new AudioContext(); sound.resume(); } catch { /* no sound here */ } // browsers allow sound only after a tap
    timers.push({ id: crypto.randomUUID(), seconds, done: false, end: Date.now() + seconds * 1000, of: `${name}, step ${at() + 1}` });
    tick ||= setInterval(beat, 500); beat();
  };
  acts['cook-stop'] = (b) => { timers = timers.filter((t) => t.id !== b.dataset.id); beat(); };
  acts['cook-done'] = () => { left.delete(name); timers = []; $('#sheet').close(); markCooked(recipe(name)); };
  document.addEventListener('visibilitychange', () => { awake(); if (timers.length) beat(); });
}
