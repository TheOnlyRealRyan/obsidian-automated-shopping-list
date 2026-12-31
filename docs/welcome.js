// The screen shown after signing in, while a device gets its notes: the little chef in a thin ring, which fills as things arrive.
// It ends as soon as the notes are read and the first photos are here. Nothing in it holds up the page for the sake of a movement.
import { chef } from './chef.js';
import { colour } from './names.js';

const PHOTOS = 1200, LINE = 600, SLOW = 9000, LAST = 400; // ms: the longest it waits for photos, how long a line stays, when it says that Google is slow, and how long the end stays

export const greeting = (hour) => (hour >= 5 && hour < 12 ? 'Good morning' : hour >= 12 && hour < 18 ? 'Good afternoon' : 'Good evening');

// What the chef says once the notes are read. The screen does not speak of photos: to who signs in, it is their recipes and their setup that load.
// about: { recipes: how many, tonight, next: { name, day }, favourites: how many, gear: { hat, tool } of the chef, or null }
export function lines(who, { recipes, tonight, next, favourites }) {
  return [
    !recipes ? 'A fresh recipe book, ready to fill' : `${recipes} ${recipes === 1 ? 'recipe' : 'recipes'}, fresh off the shelf`,
    tonight ? `${tonight} tonight? Good choice` : next ? `Peeking at the menu: ${next.name} on ${next.day}` : favourites ? `Adding a generous pinch of your ${favourites === 1 ? 'favourite' : favourites + ' favourites'}` : 'The menu is wide open this week',
    who ? `Order up, ${who}!` : 'Order up!',
  ];
}

const RING = `<svg class="halo" viewBox="0 0 240 240" aria-hidden="true"><defs><linearGradient id="halo" x1="0" y1="0" x2="1" y2="1"><stop class="from"/><stop class="to" offset="1"/></linearGradient></defs><circle cx="120" cy="120" r="116"/><circle class="arc" cx="120" cy="120" r="116" pathLength="100" transform="rotate(-90 120 120)" stroke="url(#halo)"/></svg>`;

// who: '' for a guest. read(): reads the notes. about(): what lines() needs, once they are read.
// photos(tell): fetches the photos and calls tell(names that are here, how many there will be). Those that are not here in time follow by themselves
export async function welcome({ box, esc, who, read, about, photos, now = () => new Date() }) {
  const pause = (ms) => new Promise((done) => setTimeout(done, ms)), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  box.innerHTML = `<div class="hello"><div class="plate">${RING}<div class="stage">${chef(colour(who) || 'side')}</div></div>
    <h1>${greeting(now().getHours())}${who ? ', ' + esc(who) : ''}</h1><p class="telling" role="status">Dusting off the recipe book</p><p class="while">Loading your recipes and personal setup</p></div>`;
  const $ = (s) => box.querySelector(s), arc = $('.arc'), says = $('.telling');
  const say = (t) => { says.textContent = t; if (!still) says.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 }); };
  const fill = (share, ms) => { arc.style.transitionDuration = ms + 'ms'; arc.style.strokeDasharray = share + ' 100'; };
  arc.getBoundingClientRect(); fill(70, 6000); // how long reading takes is not known, so the ring slows down towards three quarters
  const slow = setTimeout(() => say('Google Drive is slow today. Keeping things warm'), SLOW);
  try { await read(); } finally { clearTimeout(slow); }

  const known = about(), said = lines(who, known), here = new Set();
  if (known.gear) $('.stage').innerHTML = chef(colour(who) || 'side', known.gear); // what the chef earned is known once the notes are here
  say(said[0]); fill(80, 300);
  const second = setTimeout(() => say(said[1]), LINE);
  const complete = new Promise((done) => photos((names, of) => { names.forEach((n) => here.add(n)); if (here.size >= of) done(); else fill(80 + 20 * (here.size / of), 300); })?.catch?.(() => {}).then(done));
  await Promise.race([complete, pause(PHOTOS)]);
  clearTimeout(second);
  $('.hello').classList.add('served'); say(said[2]); fill(100, 250);
  await pause(LAST);
}
