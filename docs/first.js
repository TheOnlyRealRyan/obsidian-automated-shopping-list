// The first thing the page runs, before it asks for app.js and all that needs: the colours, and on a device that is not signed
// in the sign-in form, so that a name and a password can be typed at once. See door.js for how app.js takes over.
import { earlyForm, setTheme } from './door.js';
import { setPeople, users } from './people.js';

const main = document.querySelector('#main'), kept = (k) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } }; // a private window can refuse
const said = (k, d) => { try { return JSON.parse(kept('site:' + k)) ?? d; } catch { return d; } };
setTheme(said('theme', ''));

let stop = () => false;
if (main.querySelector('.wait') && !/"key":"[^"]/.test(kept('recipes'))) { // no key of the script, which app.js keeps there
  setPeople(said('people', []));
  const last = String(said('person', '')).toLowerCase(), user = users().find((u) => u.toLowerCase() === last) ?? '';
  document.body.classList.add('out');
  stop = earlyForm({ box: main, who: user, user });
}

// Only now the rest, so that the form had the line to itself. stamp.py lists the files in index.html. When one does not arrive, the page says so
for (const { href } of document.querySelectorAll('link[rel=later]')) document.head.append(Object.assign(document.createElement('link'), { rel: 'modulepreload', href }));
import('./app.js').catch((e) => {
  console.error(e);
  const why = 'The site did not load completely. Check your connection and try again.';
  if (stop(why) || !main.querySelector('.wait')) return;
  main.innerHTML = `<div class="wait"><p style="margin-bottom:16px">${why}</p><button class="btn main">Try again</button></div>`;
  main.querySelector('button').addEventListener('click', () => location.reload());
});
