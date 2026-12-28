// The way in: the list of names on the sign-in screen, and the screen shown while a device gets its recipes and photos for the first time.
import { DISH } from './match.js';

const COLOUR = { Ryan: 'accent', Micaela: 'dessert', Abby: 'seafood' };
const PERSON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="4"/><path d="M4.5 20.5c.8-4 3.7-6 7.5-6s6.7 2 7.5 6"/></svg>';
const LEAST = 1200, PHOTOS = 6000, SLOW = 9000, EACH = 1300; // ms: the shortest it shows, the longest it waits for photos, when it says that Google is slow, and how long each photo stays

// ---------- the list of names ----------

export function names({ users, esc }) {
  const face = (who) => `<span class="face"${COLOUR[who] ? ` style="--c:var(--${COLOUR[who]})"` : ''} aria-hidden="true">${COLOUR[who] ? who[0] : PERSON}</span>`;
  const shown = (who) => `${face(who)}<span class="as">${who ? esc(who) : 'Name'}</span><svg class="way" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg>`;
  const html = (who) => `<div class="names"><input type="hidden" name="who" value="${esc(who)}"><button type="button" class="field${who ? '' : ' none'}" aria-haspopup="listbox" aria-expanded="false" aria-controls="names" aria-label="${who ? `Name: ${esc(who)}` : 'Name'}">${shown(who)}</button>
    <ul id="names" role="listbox" aria-label="Name" tabindex="-1" hidden>${users.map((u, i) => `<li role="option" id="name-${i}" data-who="${esc(u)}" aria-selected="${u === who}">${face(u)}<span class="as">${esc(u)}</span><svg class="on" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg></li>`).join('')}</ul></div>`;

  function setup(box, picked) { // picked: called with the name once one is chosen
    const [input, button, list] = box.children, all = [...list.children];
    let at = 0;
    const move = (i) => { at = (i + all.length) % all.length; all.forEach((li, n) => li.classList.toggle('at', n === at)); list.setAttribute('aria-activedescendant', all[at].id); };
    const open = () => { list.hidden = false; button.setAttribute('aria-expanded', true); move(Math.max(0, users.indexOf(input.value))); list.focus({ preventScroll: true }); };
    const shut = (back) => { if (list.hidden) return; list.hidden = true; button.setAttribute('aria-expanded', false); if (back) button.focus({ preventScroll: true }); };
    const take = (li) => {
      const who = li.dataset.who;
      input.value = who; button.innerHTML = shown(who); button.classList.remove('none'); button.setAttribute('aria-label', 'Name: ' + who);
      for (const x of all) x.setAttribute('aria-selected', x === li);
      shut(true); picked(who);
    };
    button.addEventListener('pointerdown', (e) => { if (!list.hidden) e.preventDefault(); }); // the press closes it below, and not the loss of focus before it
    button.addEventListener('click', () => (list.hidden ? open() : shut(true)));
    button.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(); } });
    list.addEventListener('pointermove', (e) => { const li = e.target.closest('li'); if (li && all[at] !== li) move(all.indexOf(li)); });
    list.addEventListener('click', (e) => { const li = e.target.closest('li'); if (li) take(li); });
    list.addEventListener('focusout', () => shut());
    list.addEventListener('keydown', (e) => {
      const go = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[e.key], letter = e.key.length === 1 ? users.findIndex((u) => u.toLowerCase().startsWith(e.key.toLowerCase())) : -1;
      if (go !== undefined) move(go);
      else if (e.key === 'Enter' || e.key === ' ') take(all[at]);
      else if (e.key === 'Escape') shut(true);
      else if (letter >= 0) move(letter);
      else return;
      e.preventDefault();
    });
    return { open };
  }
  return { html, setup };
}

// ---------- while the recipes and photos arrive ----------

const SETUP = 'Loading your personal setup'; // Ryan's words: the screen does not speak of photos

export const greeting = (hour) => (hour >= 5 && hour < 12 ? 'Good morning' : hour >= 12 && hour < 18 ? 'Good afternoon' : 'Good evening');

const DOTS = ['vegetarian', 'chicken', 'accent', 'seafood', 'beef']; // the ones of the sign-in screen, now around a plate
const dot = (c, i) => { const part = (i + 1) / DOTS.length, a = part * 2 * Math.PI; return `<circle class="spot" data-from="${part}" cx="${(120 + 108 * Math.sin(a)).toFixed(1)}" cy="${(120 - 108 * Math.cos(a)).toFixed(1)}" r="9" fill="var(--${c})"/>`; };
const PLATE = `<div class="plate"><svg class="round" viewBox="0 0 240 240" aria-hidden="true"><circle cx="120" cy="120" r="108"/><circle class="arc" cx="120" cy="120" r="108" pathLength="100" transform="rotate(-90 120 120)"/>${DOTS.map(dot).join('')}</svg>
  <div class="pic">${DISH}<svg class="steam" viewBox="0 0 60 40" aria-hidden="true"><path d="M14 36c-6-8 6-12 0-20s6-10 0-14"/><path d="M30 36c-6-8 6-12 0-20s6-10 0-14"/><path d="M46 36c-6-8 6-12 0-20s6-10 0-14"/></svg></div></div>`;

// who: '' for a guest. read(): reads the notes. dinners(): [{ image, says }] to show, once they are read.
// photos(tell): fetches the photos and calls tell(names that are here, how many there will be)
export async function welcome({ box, esc, who, read, dinners, photos, picture, now = () => new Date() }) {
  const began = performance.now(), pause = (ms) => new Promise((done) => setTimeout(done, ms));
  box.innerHTML = `<div class="hello">${PLATE}<h1>${greeting(now().getHours())}${who ? ', ' + esc(who) : ''}</h1><p class="telling" role="status">Loading your recipes</p><p class="count"></p></div>`;
  const $ = (s) => box.querySelector(s), says = $('.telling'), pic = $('.pic');
  const ring = (part, ms = 500) => {
    const done = $('.arc'); if (!done) return;
    done.style.transitionDuration = ms + 'ms'; done.style.strokeDashoffset = 100 - 100 * part;
    for (const d of box.querySelectorAll('.spot')) if (part >= Number(d.dataset.from) - 0.001) d.classList.add('here');
  };
  pic.offsetWidth; ring(0.3, 5000); // how long the notes take is not known, so the first part moves slowly
  const slow = setTimeout(() => { says.textContent = 'Still loading your recipes. Google Drive is slow right now.'; }, SLOW);
  try { await read(); } finally { clearTimeout(slow); }

  says.textContent = SETUP;
  const show = dinners(), here = new Set();
  let total = 0, over = false, all;
  const complete = new Promise((done) => { all = done; });
  const tell = (names, of) => {
    names.forEach((n) => here.add(n)); total = of;
    ring(0.3 + 0.7 * (total ? here.size / total : 1));
    if (here.size >= total) all();
  };
  const slides = (async () => { // the person's own dinners, each as soon as its photo is here
    let left = show;
    while (!over) {
      const next = left.find((d) => here.has(d.image));
      if (!next) { await pause(60); continue; }
      left = left.filter((d) => d !== next);
      const img = new Image(); img.alt = ''; img.src = await picture(next.image);
      if (over || !img.src || !await img.decode().then(() => true, () => false)) continue;
      const old = pic.querySelectorAll('img');
      pic.append(img); says.textContent = next.says; $('.count').textContent = SETUP;
      setTimeout(() => old.forEach((o) => o.remove()), 600);
      await pause(EACH);
    }
  })();
  await Promise.race([Promise.resolve(photos(tell)).catch(() => {}), complete, pause(PHOTOS)]);
  ring(1);
  await pause(Math.max(450, LEAST - (performance.now() - began)));
  over = true; await slides;
}
