// The screen shown after signing in, for as long as a device needs to read its notes and no longer: the little chef in a thin ring.
// It does not wait for photos or for a movement to end. The photos follow on the page itself.
import { chef } from './chef.js';
import { colour } from './names.js';

const SLOW = 9000; // ms: when it says that Google is slow

export const greeting = (hour) => (hour >= 5 && hour < 12 ? 'Good morning' : hour >= 12 && hour < 18 ? 'Good afternoon' : 'Good evening');

const RING = `<svg class="halo" viewBox="0 0 240 240" aria-hidden="true"><defs><linearGradient id="halo" x1="0" y1="0" x2="1" y2="1"><stop class="from"/><stop class="to" offset="1"/></linearGradient></defs><circle cx="120" cy="120" r="116"/><circle class="arc" cx="120" cy="120" r="116" pathLength="100" transform="rotate(-90 120 120)" stroke="url(#halo)"/></svg>`;

// who: '' for a guest. gear: { hat, tool } of the chef, as this device last saw them, or null. read(): reads the notes
export async function welcome({ box, esc, who, gear, read, now = () => new Date() }) {
  box.innerHTML = `<div class="hello"><div class="plate">${RING}<div class="stage">${chef(colour(who) || 'side', gear ?? undefined)}</div></div>
    <h1>${greeting(now().getHours())}${who ? ', ' + esc(who) : ''}</h1><p class="telling" role="status">Dusting off the recipe book</p><p class="while">Loading your recipes and personal setup</p></div>`;
  const $ = (s) => box.querySelector(s), foods = [...box.querySelectorAll('.food')], one = Math.floor(Math.random() * foods.length);
  foods.forEach((f, i) => f.classList.toggle('now', i === one)); // something else in the pan each time
  $('.arc').getBoundingClientRect(); $('.arc').style.strokeDasharray = '92 100'; // how long reading takes is not known, so the ring slows down towards its end
  const slow = setTimeout(() => { $('.telling').textContent = 'Google Drive is slow today. Keeping things warm'; }, SLOW);
  try { await read(); } finally { clearTimeout(slow); }
}
