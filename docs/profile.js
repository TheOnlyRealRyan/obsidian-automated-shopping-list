// Who uses this device. Ryan, Micaela, Abby and Leandre sign in with the same password, so a name says who someone is and does not prove it.
// Who signed up on the site (docs/join.js) has a password and a key of their own.
// Guest has a password of its own, and gets a key that the script lets read and not write.
import { norm } from './vault.js';
import { GUEST, MATCHERS, OWNER, PLANNERS, hasOwnPassword, wantsMacros, users } from './people.js';
import { goalsOf, logOf } from './store.js';
import { groupLink } from './sidebar.js';
import { isApp } from './install.js';

// What changes something in Drive. A guest does not see these, and they do nothing if one is reached anyway
const EDITS = ['text', 'other', 'scale', 'planit', 'addto', 'addto-list', 'makeit', 'make', 'make-save', 'cheaper', 'price-add', 'slip', 'pack', 'pack-usual', 'planmeal', 'slot', 'slot-add', 'slot-meal', 'slot-who', 'slot-pick', 'slot-other', 'slot-save', 'slot-off', 'date-off', 'check-season', 'check-fix', 'cost-notes', 'have', 'have-add', 'have-ask', 'have-none',
  'idea-new', 'idea-gone', 'idea-plan', 'idea-on', 'score', 'clock-start', 'clock-stop', 'macro-notes', 'swipe', 'swipe-undo', 'swipe-again', 'swipe-clear-all', 'match-plan',
  'was-not', 'surprise', 'photo', 'shot-add', 'shot-from', 'shot-off', 'photo-from', 'recipe-del', 'reorder', 'reorder-save', 'roulette-take', 'tick', 'shop-cost', 'shop-cost-off', 'shop-off', 'shop-add', 'shop-own', 'shop-week-on', 'shop-recipe', 'shop-empty', 'shop-clear',
  'offer', 'offer-swap', 'offer-drop', 'offer-take', 'tags', 'tag', 'favourite', 'clear-plan', 'day-edit', 'slot-del', 'meal', 'meal-off', 'meal-again', 'goals', 'goals-off', 'weight', 'weight-off', 'micro-usual', 'cooked', 'skipped', 'use-macros', 'prefs', 'swap-pick', 'swap-back', 'share', 'share-to', 'share-keep', 'take', 'take-from', 'take-all', 'take-add', 'food-add', 'food-open', 'quick', 'keep', 'keep-new', 'keep-add', 'keep-off', 'copy-from', 'copy-this', 'copy-to', 'day-cup', 'skip-off'];
const FORMS = ['shop-cost', 'price', 'pack', 'other', 'check', 'cost', 'calendar', 'have', 'idea', 'link', 'score', 'macros', 'extra', 'tag', 'recipe', 'password', 'meal', 'eat', 'line', 'food', 'goals', 'weight', 'micro-goal', 'quick', 'keep', 'keep-new', 'copy-to'];
const LOCKED = ['have', 'tick']; // checkboxes that say something to a guest too, so they stay in view

const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="4"/><path d="M4.5 20.5c.8-4 3.7-6 7.5-6s6.7 2 7.5 6"/></svg>';

export function profile({ $, esc, keep, store, acts, forms, sheet, toast, ask, door, testing }) {
  const user = () => users().find((u) => norm(u) === norm(keep.get('person', ''))) ?? '';
  const guest = () => user() === GUEST;
  const me = () => (guest() ? '' : user()); // '' for a guest, who has no swipes, scores or favourites
  const swipes = () => MATCHERS.includes(user());
  let said = {}; // whether this person wants to see macros, kept until the note changes
  const macros = () => { const text = store.view().people; if (said.text !== text) said = { text, on: wantsMacros(text, me()) }; return said.on; };
  const refuse = () => toast('Guests can look around, but not change anything.');

  const button = () => `<button class="icon me" data-act="me" aria-haspopup="menu" aria-expanded="false" title="${esc(user())}" aria-label="Profile: ${esc(user())}">${ICON}</button>`;

  // Everything on the page belongs to one person, so another one starts with a fresh page
  function become(who) {
    keep.set('person', who);
    const { fav, ...rest } = keep.get('find', {}); keep.set('find', rest); keep.set('open', []); // the open tabs are recipes of the one before
    if (who === GUEST || /favourites$/.test(location.hash)) history.replaceState(null, '', '#/plan');
    location.reload();
  }
  async function choose(who) { // for a device that is signed in
    if (who === user()) return $('#sheet').open && $('#sheet').close();
    if (guest()) { if ($('#sheet').open) $('#sheet').close(); return door('', who); } // the guest key is all this device has, so it takes the password
    if (who !== GUEST && (hasOwnPassword(who) || hasOwnPassword(user()))) { if ($('#sheet').open) $('#sheet').close(); return door('', who); } // another key, so it takes the password
    if (who !== GUEST) return become(who);
    if (store.waiting) await store.sync().catch(() => {});
    if (store.waiting) return toast('Some changes on this device are not saved yet. Connect to the internet first, then switch to Guest.', null, 7000);
    try { const { key } = await store.ask('guest'); store.change((s) => { s.key = key; }); become(GUEST); } catch (e) { toast(e.message, null, 7000); }
  }

  const pick = () => sheet(`<div class="shut"><h2>Switch profile</h2><button class="btn" data-act="close">Close</button></div><div class="in stack"><div class="row who-are">${users().map((u) => `<button class="btn" data-act="profile" data-who="${esc(u)}" aria-pressed="${u === user()}">${esc(u)}</button>`).join('')}</div>${!swipes() ? '' : '<div><button class="btn" data-act="swipe-clear-all">Clear all swipes</button></div>'}</div>`);
  acts['new-password'] = () => sheet(`<div class="shut"><h2>Change password</h2><button class="btn" data-act="close">Close</button></div><div class="in"><p class="muted" style="margin-bottom:16px">${hasOwnPassword(user()) ? 'This is your own password. Your other devices have to sign in again.' : 'Ryan, Micaela, Abby and Leandre share it. Every other browser of theirs has to sign in again.'}</p><form data-form="password"><input type="text" name="user" value="${hasOwnPassword(user()) ? esc(user()) : 'dinners'}" autocomplete="username" hidden><label><span>Current password</span><input class="field" type="password" name="old" autocomplete="current-password" required></label><label><span>New password</span><input class="field" type="password" name="password" autocomplete="new-password" minlength="8" required><small>At least 8 characters.</small></label><p class="problem" role="alert"></p><div><button class="btn">Change password</button></div></form></div>`);

  { const run = acts.prefs; acts.prefs = (b) => { shut(); run?.(b); }; }
  acts.people = () => { shut(); pick(); };
  acts.profile = (b) => choose(b.dataset.who);

  // ---------- the menu under the icon ----------

  const menu = document.createElement('div');
  menu.id = 'me'; menu.popover = 'auto';
  document.body.append(menu);
  const shut = () => { if (menu.matches(':popover-open')) menu.hidePopover(); };
  let shutAt = -1000;
  const dark = () => (keep.get('theme', '') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
  menu.addEventListener('toggle', (e) => { const open = e.newState === 'open'; if (!open) shutAt = performance.now(); $('[data-act=me]')?.setAttribute('aria-expanded', open); });
  menu.addEventListener('click', (e) => { if (e.target.closest('a, .out, [data-act=install]')) shut(); });
  acts.me = (b) => {
    if (performance.now() - shutAt < 300) return; // the press on the icon has just closed it
    const at = b.getBoundingClientRect();
    menu.innerHTML = `<p><small>Signed in as</small><b>${esc(user())}</b></p><button data-act="people">Switch profile</button>${guest() ? '' : `<a href="${groupLink('favourites')}">Favourites</a><button data-act="prefs">Preferences</button>${store.connected && !testing() ? '<button data-act="new-password">Change password</button>' : ''}`}
      <div class="theme"><span id="me-theme">Theme</span><div class="seg" role="group" aria-labelledby="me-theme">${[['light', 'Light'], ['dark', 'Dark']].map(([v, t]) => `<button data-act="theme" data-v="${v}" aria-pressed="${dark() === (v === 'dark')}">${t}</button>`).join('')}</div></div>${guest() ? '' : `<button class="switch" role="switch" data-act="use-macros" aria-checked="${macros()}"><span>Enable macros</span><i aria-hidden="true"></i></button>`}${isApp() ? '' : '<button data-act="install">Install app</button>'}<button class="out" data-act="signout">Sign out</button>`;
    menu.style.top = at.bottom + 4 + 'px'; menu.style.right = Math.max(8, document.documentElement.clientWidth - at.right) + 'px';
    menu.showPopover(); $('button', menu).focus({ preventScroll: true });
  };
  acts['use-macros'] = (b) => { // the page follows by itself, see refresh() in app.js
    const on = !macros();
    store.add({ doc: 'people', do: 'macros', who: me(), on });
    b.setAttribute('aria-checked', on);
  };
  menu.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const all = [...menu.querySelectorAll('button, a')]; all[(all.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length].focus();
  });

  // ---------- guests ----------

  const guarded = new Set();
  let styled = false;
  function guard() { // once every part of the site has added its actions, and again after a part that came later (later.js)
    const open = (list, k) => list[k] && !guarded.has(list[k]);
    for (const k of EDITS) { const run = acts[k]; if (open(acts, k)) acts[k] = (b, ...rest) => { if (!guest()) return run(b, ...rest); if (b?.type === 'checkbox') b.checked = !b.checked; refuse(); }; guarded.add(acts[k]); }
    for (const k of FORMS) { const run = forms[k]; if (open(forms, k)) forms[k] = (...a) => (guest() ? refuse() : run(...a)); guarded.add(forms[k]); }
    if (styled) return;
    styled = true;
    const hide = [...EDITS.filter((k) => !LOCKED.includes(k)).map((k) => `[data-act="${k}"]`), ...FORMS.filter((k) => !['have', 'extra'].includes(k)).map((k) => `[data-form="${k}"]`), '[data-form="extra"] [name]', '[data-form="extra"] .btn', 'a[href^="#/new"]', 'a[href^="#/edit"]', 'a[href="#/recipes/favourites"]', '[data-k="fav"]', '[data-act="tool"][data-v="none"]', '[data-act="dates"]:not([data-name])', '.fill'];
    const style = document.createElement('style'); style.textContent = `body.guest :is(${hide.join(', ')}) { display: none !important; } body.unmatched a[href="#/match"] { display: none; }`; document.head.append(style);
    document.body.classList.toggle('guest', guest()); document.body.classList.toggle('unmatched', !swipes());
  }
  const edits = (act) => EDITS.includes(act);
  store.log = logOf(user()); store.goals = goalsOf(me());
  store.private = user() === OWNER ? true : me() && store.goals; // the note with the targets and the weight goes only to the profile it is about
  store.own = PLANNERS[user()] ?? '';
  store.all = guest(); // a guest sees everyone's recipes
  store.shown = null;
  store.mayChange = () => !guest() || (refuse(), false);

  return { user, guest, me, macros, swipes, button, choose, guard, edits };
}
