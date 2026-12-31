// The sign-in form. first.js draws it before app.js is here, and app.js then takes that same form over, with all that was typed or
// pressed in the meantime. Keep what this file imports small: a new device waits for it before it sees anything.
import { GUEST, hasOwnPassword, users } from './people.js';
import { names } from './names.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const setTheme = (t) => { // '' follows the device
  if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  for (const m of document.querySelectorAll('meta[name=theme-color]')) m.content = (t || (m.media.includes('dark') ? 'dark' : 'light')) === 'dark' ? '#56359f' : '#b299f6'; // the bar of the browser around the page
};
export const front = (rest = '') => `<div class="door"><svg viewBox="0 0 340 132" aria-hidden="true"><path d="M20 92 88 40l70 50 74-62 88 58" fill="none" stroke="var(--line)" stroke-width="2.5"/><g stroke="var(--page)" stroke-width="5"><circle cx="20" cy="92" r="11" fill="var(--vegetarian)"/><circle cx="88" cy="40" r="15" fill="var(--chicken)"/><circle cx="158" cy="90" r="19" fill="var(--accent)"/><circle cx="232" cy="28" r="13" fill="var(--seafood)"/><circle cx="320" cy="86" r="11" fill="var(--beef)"/></g></svg>
    <h1>What’s for dinner?</h1>${rest}</div>`;
const account = (who) => (hasOwnPassword(who) ? who : 'dinners'); // what a password manager keeps the password under

let early = null; // the form that is on the screen before app.js is here: { key, list, pressed, done }

// who: the name that is filled in. user: who used this device last. known: the device is signed in, and only the name is asked.
// others: also offers a name that this device does not know, and a new profile. Returns the list of names
export function signInForm({ box, who, user, known = false, others = true, message = '' }) {
  const key = JSON.stringify([who, user, known, others, users()]), was = early;
  early = null; was?.done();
  if (was?.key === key && was.form.isConnected && !message) { setTimeout(was.again); return was.list; }

  const hail = (name) => (!name ? 'Sign in to plan the week.' : name === GUEST ? 'Guests can look around, and have their own password.' : name === user ? `Welcome back, ${name}.` : `Hi ${name}, good to see you.`);
  const pickName = names({ users: users(), esc, other: others ? 'Another name' : '' });
  box.innerHTML = front(`<p class="muted hail" style="margin-top:8px">${known ? 'Who is using this device?' : hail(who)}</p>
    <form data-form="login"><input type="text" name="user" value="${esc(account(who))}" autocomplete="username" hidden>${pickName.html(who)}${known ? '' : '<input class="field" type="password" name="password" autocomplete="current-password" placeholder="Password" aria-label="Password" required aria-describedby="problem"><label class="check"><input type="checkbox" data-act="peek"><span>Show password</span></label>'}<p class="problem" id="problem" role="alert">${esc(message)}</p><button class="btn main">${known ? 'Continue' : 'Sign in'}</button>${others ? '<button type="button" class="link" data-act="join">Create a new profile</button>' : ''}</form>`);
  const $ = (s) => box.querySelector(s);
  return pickName.setup($('.names'), (name) => {
    $('.problem').textContent = '';
    if (name === null) { // someone who signed up on another device types the name
      $('[name=user]').remove(); $('.names').outerHTML = '<input class="field" name="who" autocomplete="username" maxlength="20" placeholder="Name" aria-label="Name" required>';
      $('.hail').textContent = hail(''); return $('[name=who]').focus();
    }
    $('[name=user]').value = account(name);
    if (!known) { $('.hail').textContent = hail(name); $('[name=password]').focus(); }
  });
}

// Draws the form before app.js is here. What is pressed waits, and happens once app.js takes over. Returns stop(why), for when app.js does not come
export function earlyForm({ box, who, user }) {
  const list = signInForm({ box, who, user }), form = box.querySelector('form'), go = form.querySelector('.btn.main'), join = form.querySelector('[data-act=join]');
  let pressed = null;
  const wait = (b, text) => { rest(); pressed = b; b.innerHTML = `<span class="spinner"></span>${text}`; b.setAttribute('aria-busy', true); form.querySelector('.problem').textContent = ''; };
  const rest = () => { pressed = null; go.textContent = 'Sign in'; join.textContent = 'Create a new profile'; go.removeAttribute('aria-busy'); join.removeAttribute('aria-busy'); };
  const submit = (e) => { e.preventDefault(); if (new FormData(form).get('who')) wait(go, 'Signing in'); else list.open(); };
  const click = (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'join') wait(join, 'One moment');
    if (act === 'peek') form.querySelector('[name=password]').type = e.target.checked ? 'text' : 'password';
  };
  form.addEventListener('submit', submit); form.addEventListener('click', click);
  const done = () => { form.removeEventListener('submit', submit); form.removeEventListener('click', click); };
  early = { key: JSON.stringify([who, user, false, true, users()]), form, list, done, again: () => { const b = pressed; if (!b) return; rest(); if (b === go) form.requestSubmit(); else b.click(); } };
  return (why) => { if (early?.form !== form) return false; early = null; done(); rest(); go.type = 'button'; go.textContent = 'Try again'; go.addEventListener('click', () => location.reload()); join.remove(); form.querySelector('.problem').textContent = why; return true; };
}
