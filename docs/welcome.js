// The way in: the list of names on the sign-in screen, and the screen shown while a device gets its recipes and photos for the first time.
import { chef } from './chef.js';
import { confetti } from './confetti.js';
import { MEMBERS } from './people.js';

const COLOUR = { Ryan: 'accent', Micaela: 'dessert', Abby: 'seafood', Leandre: 'spice' };
const MORE = ['chicken', 'vegetarian', 'drink', 'pork', 'beef', 'side']; // for who signed up, in turn
export const colour = (who) => COLOUR[who] ?? (MEMBERS.includes(who) ? MORE[(MEMBERS.indexOf(who) - Object.keys(COLOUR).length) % MORE.length] : '');
const PERSON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="4"/><path d="M4.5 20.5c.8-4 3.7-6 7.5-6s6.7 2 7.5 6"/></svg>';
const PHOTOS = 6000, SLOW = 9000, LAST = 800; // ms: the longest it waits for photos, when it says that Google is slow, and how long the end stays

// ---------- the list of names ----------

export function names({ users, esc, other = '' }) { // other: what the last line says, for somebody whose name this device does not know
  const face = (who) => `<span class="face"${colour(who) ? ` style="--c:var(--${colour(who)})"` : ''} aria-hidden="true">${colour(who) ? esc(who[0]) : PERSON}</span>`;
  const shown = (who) => `${face(who)}<span class="as">${who ? esc(who) : 'Name'}</span><svg class="way" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg>`;
  const html = (who) => `<div class="names"><input type="hidden" name="who" value="${esc(who)}"><button type="button" class="field${who ? '' : ' none'}" aria-haspopup="listbox" aria-expanded="false" aria-controls="names" aria-label="${who ? `Name: ${esc(who)}` : 'Name'}">${shown(who)}</button>
    <ul id="names" role="listbox" aria-label="Name" tabindex="-1" hidden>${users.map((u, i) => `<li role="option" id="name-${i}" data-who="${esc(u)}" aria-selected="${u === who}">${face(u)}<span class="as">${esc(u)}</span><svg class="on" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg></li>`).join('')}${other ? `<li role="option" id="name-other" data-other aria-selected="false">${face('')}<span class="as">${esc(other)}</span></li>` : ''}</ul></div>`;

  function setup(box, picked) { // picked: called with the name once one is chosen, or with null for another one
    const [input, button, list] = box.children, all = [...list.children];
    let at = 0;
    const move = (i) => { at = (i + all.length) % all.length; all.forEach((li, n) => li.classList.toggle('at', n === at)); list.setAttribute('aria-activedescendant', all[at].id); };
    const open = () => { list.hidden = false; button.setAttribute('aria-expanded', true); move(Math.max(0, users.indexOf(input.value))); list.focus({ preventScroll: true }); };
    const shut = (back) => { if (list.hidden) return; list.hidden = true; button.setAttribute('aria-expanded', false); if (back) button.focus({ preventScroll: true }); };
    const take = (li) => {
      if ('other' in li.dataset) { shut(); return picked(null); }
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

export const greeting = (hour) => (hour >= 5 && hour < 12 ? 'Good morning' : hour >= 12 && hour < 18 ? 'Good afternoon' : 'Good evening');

// What the chef says at each step. The screen does not speak of photos: to who signs in, it is their recipes and their setup that load.
// about: { recipes: how many, tonight, next: { name, day }, favourites: how many, gear: { hat, tool } of the chef, or null }
export function lines(who, { recipes, tonight, next, favourites }) {
  return [
    !recipes ? 'A fresh recipe book, ready to fill' : `${recipes} ${recipes === 1 ? 'recipe' : 'recipes'}, fresh off the shelf`,
    who ? `Setting your place at the table, ${who}` : 'Setting an extra place at the table',
    tonight ? `${tonight} tonight? Good choice` : next ? `Peeking at the menu: ${next.name} on ${next.day}` : 'The menu is wide open this week',
    favourites ? `Adding a generous pinch of your ${favourites === 1 ? 'favourite' : favourites + ' favourites'}` : 'Tasting everything, just to be sure',
    who ? `Order up, ${who}!` : 'Order up!',
  ];
}

const DOTS = ['vegetarian', 'chicken', 'accent', 'seafood', 'beef'], STEPS = DOTS.length; // the ones of the sign-in screen, now around a circle. Each step fills the part of the ring that ends in one
const part = (c, i) => `<circle class="arc" cx="120" cy="120" r="108" pathLength="100" transform="rotate(${-90 + (360 / STEPS) * i} 120 120)" style="--c:var(--${c})"/>`;
const spot = (c, i) => {
  const a = ((i + 1) / STEPS) * 2 * Math.PI, rays = Array.from({ length: 8 }, (_, n) => `<path d="M0-15v-7" transform="rotate(${n * 45})"/>`).join('');
  return `<g class="spot" transform="translate(${(120 + 108 * Math.sin(a)).toFixed(1)} ${(120 - 108 * Math.cos(a)).toFixed(1)})" style="--c:var(--${c})"><circle class="wave" r="11"/><g class="rays">${rays}</g><circle class="bead" r="9"/></g>`;
};

// who: '' for a guest. read(): reads the notes. about(): what lines() needs, once they are read.
// photos(tell): fetches the photos and calls tell(names that are here, how many there will be)
export async function welcome({ box, esc, who, read, about, photos, now = () => new Date() }) {
  const pause = (ms) => new Promise((done) => setTimeout(done, ms)), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  box.innerHTML = `<div class="hello"><div class="plate"><svg class="round" viewBox="0 0 240 240" aria-hidden="true"><circle cx="120" cy="120" r="108"/>${DOTS.map(part).join('')}${DOTS.map(spot).join('')}</svg><div class="stage">${chef(colour(who) || 'side')}</div><div class="burst" aria-hidden="true"></div></div>
    <h1>${greeting(now().getHours())}${who ? ', ' + esc(who) : ''}</h1><p class="telling" role="status">Dusting off the recipe book</p><p class="while">Loading your recipes and personal setup</p></div>`;
  const $ = (s) => box.querySelector(s), all = (s) => [...box.querySelectorAll(s)], arcs = all('.arc'), spots = all('.spot'), says = $('.telling');
  const say = (t) => { says.textContent = t; if (!still) says.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' }); };
  const fill = (i, share, ms) => { const a = arcs[i]; if (!a) return; a.style.transitionDuration = ms + 'ms'; a.style.strokeDasharray = `${(100 / STEPS) * share} 100`; a.style.opacity = 1; };
  $('.plate').getBoundingClientRect(); fill(0, 0.75, 5000); // how long a step takes is not known, so the ring creeps towards its end
  const slow = setTimeout(() => say('Google Drive is slow today. Keeping things warm'), SLOW);
  try { await read(); } finally { clearTimeout(slow); }

  const known = about(), said = lines(who, known), here = new Set();
  if (known.gear) $('.stage').innerHTML = chef(colour(who) || 'side', known.gear); // what the chef earned is known once the notes are here
  const foods = all('.food');
  let step = 0, reached = 1, settle = null;
  const complete = new Promise((done) => { settle = done; });
  const tell = (names, of) => {
    names.forEach((n) => here.add(n));
    if (here.size >= of) return settle();
    reached = Math.max(reached, 1 + Math.floor((here.size / of) * (STEPS - 1)));
  };
  const climb = (async () => { // one step at a time, so that each is seen, also when several are reached at once
    while (step < STEPS) {
      if (step >= reached) { await pause(40); continue; }
      const i = step++;
      fill(i, 1, 260); spots[i].classList.add('here'); say(said[i]);
      foods.forEach((f, n) => f.classList.toggle('now', n === step % foods.length));
      if (!still) $('.chef').animate([{ transform: 'none' }, { transform: 'scale(1.08, .9)', offset: 0.2 }, { transform: 'translateY(-9%) scale(.96, 1.06)', offset: 0.5 }, { transform: 'scale(1.05, .95)', offset: 0.8 }, { transform: 'none' }], { duration: 460, easing: 'ease-out' });
      await pause(260);
      fill(step, 0.7, 4000);
      await pause(reached === STEPS ? 240 : 500);
    }
  })();
  await Promise.race([Promise.resolve(photos(tell)).catch(() => {}), complete, pause(PHOTOS)]);
  reached = STEPS;
  await climb;
  $('.hello').classList.add('served');
  if (!still) confetti($('.burst'), DOTS, { bits: 40, reach: 1.3 });
  await pause(LAST);
}
