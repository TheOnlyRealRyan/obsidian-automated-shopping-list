// Who uses this device, and "Swipe to match": everyone swipes on dinners, and one that all of them like goes on the plan.
import { norm } from './vault.js';
import { agreed, cleanPerson, dayOf, readPeople, recent } from './people.js';
import { rank } from './suggest.js';
import { gone, isDate } from './dates.js';

function steady(seed) { // the same luck all day, so that the order does not change between two visits
  let n = 7;
  for (const c of seed) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return () => { n = (Math.imul(n, 1664525) + 1013904223) >>> 0; return n / 4294967296; };
}

// The dinners someone can still swipe on, best first. What another person already likes comes early, so that matches happen
export function deckFor({ recipes, days, season, me, note, today }) {
  const mine = new Set(recent(note.votes, today).filter((v) => norm(v.who) === norm(me)).map((v) => norm(v.name)));
  const done = new Set(recent(note.matches, today).map((m) => norm(m.name)));
  const liked = new Set(recent(note.votes, today).filter((v) => v.yes && norm(v.who) !== norm(me)).map((v) => norm(v.name)));
  const names = days.map((d) => d.name), row = Math.max(0, days.findIndex((d) => !d.name && !gone(d, today)));
  const list = days.length ? rank({ recipes, days, names, row, season, luck: steady(me + today) }) : [];
  const left = list.filter((r) => !mine.has(norm(r.name)) && !done.has(norm(r.name)));
  const first = left.filter((r) => liked.has(norm(r.name))), rest = left.filter((r) => !liked.has(norm(r.name))), out = [];
  while (first.length || rest.length) out.push(...first.splice(0, 1), ...rest.splice(0, 2)); // mixed in, so it does not give the other away
  return out;
}

// Stands in for a photo: a plate with a knife and a fork, in the colour of the recipe's type
export const DISH = '<svg viewBox="0 0 120 72" aria-hidden="true"><circle cx="60" cy="36" r="25"/><circle cx="60" cy="36" r="15"/><path d="M18 12v12a6 6 0 0 0 12 0V12M24 12v48M98 60V12c-7 4-9 14-9 24h9"/></svg>';

const AHEAD = 5; // cards in the pile, so that the next photos are there before they are needed

const listed = (names) => (names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names.at(-1));

export function match({ $, esc, keep, store, plan, planDay, recipes, recipe, node, time, made, link, fullDay, pages, acts, forms, sheet, toast, refresh, route, DEFAULTS, mainOf, picture }) {
  let saved = {}, deck = null, last = null, leaving = false;
  const today = () => dayOf(new Date());
  const note = () => { const text = store.view().people; if (saved.text !== text) saved = { text, ...readPeople(text) }; return saved; };
  const all = () => note().people;
  const me = () => all().find((p) => norm(p) === norm(keep.get('person', ''))) ?? '';
  const others = () => all().filter((p) => p !== me());
  const twoWeeks = () => [...plan(0), ...plan(1)]; // this week and the next
  const put = (op) => store.add({ doc: 'people', ...op });
  const head = (title) => `<div class="shut"><h2>${esc(title)}</h2><button class="btn" data-act="close">Close</button></div>`;

  // ---------- who is who ----------

  const nameForm = (label, button) => `<form data-form="person" class="add"><input class="field" name="who" maxlength="30" autocomplete="off" aria-label="${label}" placeholder="${label}" required><button class="btn main">${button}</button><p class="problem" role="alert"></p></form>`;
  const whoHtml = () => `<div class="who-are">${all().length ? `<p class="muted">Who uses this device?</p><div class="row">${all().map((p) => `<button class="btn" data-act="person" data-who="${esc(p)}" aria-pressed="${p === me()}">${esc(p)}</button>`).join('')}</div><p class="muted">Or add someone.</p>` : '<p class="muted">Start with your own name. The other person adds theirs on their phone, with the same password.</p>'}${nameForm('Name', 'Add')}</div>`;
  const settings = () => `<section><h3>People</h3>${me() ? `<p>This device is used by ${esc(me())}.</p>` : '<p class="muted">Nobody is chosen on this device yet.</p>'}<button class="btn" data-act="people">${me() ? 'Change person' : 'Choose person'}</button></section>`;
  const pick = () => sheet(`${head('People')}<div class="in stack">${whoHtml()}${all().length ? `<div><p class="muted">Removing someone also removes their swipes.</p><div class="row">${all().map((p) => `<button class="btn" data-act="person-gone" data-who="${esc(p)}">Remove ${esc(p)}</button>`).join('')}</div></div>` : ''}</div>`);
  const be = (who) => { keep.set('person', who); deck = last = null; if ($('#sheet').open) $('#sheet').close(); refresh(); };

  acts.people = pick;
  acts.person = (b) => be(b.dataset.who);
  acts['person-gone'] = (b) => {
    const who = b.dataset.who;
    put({ do: 'person', who, on: false });
    deck = last = null; $('#sheet').close();
    toast(`${who} removed.`, ['Undo', () => put({ do: 'person', who, on: true })], 8000);
  };
  forms.person = (f, d, say) => {
    const who = cleanPerson(d.get('who'));
    if (!who) return say('Type a name.');
    if (all().some((p) => norm(p) === norm(who))) return say(`${who} is already here. Choose the name above.`);
    if (!me() || route()[0] !== 'match' || $('#sheet').open) keep.set('person', who);
    put({ do: 'person', who, on: true });
    be(who);
  };

  // ---------- swiping ----------

  function cards() { // kept while swiping, so that the card behind does not change
    const n = note(), voted = new Set(recent(n.votes, today()).filter((v) => norm(v.who) === norm(me())).map((v) => norm(v.name)));
    const fresh = (r) => recipe(r.name) && !voted.has(norm(r.name)) && !recent(n.matches, today()).some((m) => norm(m.name) === norm(r.name)) && !twoWeeks().some((d) => norm(d.name) === norm(r.name));
    deck = deck?.filter(fresh);
    if (!deck?.length) deck = dealt();
    return deck;
  }
  const dealt = () => deckFor({ recipes: recipes(), days: twoWeeks(), season: DEFAULTS.season, me: me(), note: note(), today: today() });
  const soon = () => (deck?.length ? deck : dealt()).slice(0, AHEAD); // the first cards, so that their photos can be there before the page is opened

  const tint = (r) => (r.types[0] ? ` style="--c:var(--${r.types[0]})"` : '');
  const card = (r) => `<div class="pic"${tint(r)}>${DISH}${r.image ? `<img data-photo="${esc(r.image)}" alt="" draggable="false" hidden>` : ''}</div><div class="says"><h2>${node(r)}${esc(r.name)}</h2>
    <p class="muted one">${esc([time(r), r.cuisine, made(r)].filter(Boolean).join(', '))}</p><p class="two">${esc(mainOf(r).slice(0, 8).join(', '))}</p><a href="${esc(link(r.name))}" draggable="false">Open recipe</a><span class="stamp yes" aria-hidden="true">Yes</span><span class="stamp no" aria-hidden="true">Not now</span></div>`;

  // The top card and the ones after it. A card stays the same element from the back of the pile to the top, so its photo
  // is loaded once, while it is still waiting behind the others
  function paint() {
    const box = $('.swipes');
    if (!box) return;
    const old = new Map([...box.children].map((el) => [el.dataset.name, el])), pile = cards().slice(0, AHEAD);
    pile.forEach((r, i) => {
      let el = old.get(r.name);
      const html = card(r);
      old.delete(r.name);
      if (!el) { el = document.createElement('article'); el.className = 'swipe-card'; el.dataset.name = r.name; box.append(el); }
      if (el.was !== html) { el.innerHTML = html; el.was = html; }
      el.inert = i > 0; el.style.zIndex = AHEAD - i;
      if (i) { delete el.dataset.swipe; el.ariaHidden = 'true'; } else { el.dataset.swipe = r.name; el.ariaHidden = null; }
      el.classList.toggle('later', i > 1);
      photo(el);
    });
    for (const el of old.values()) el.remove();
  }
  async function photo(card) {
    const img = $('[data-photo]', card);
    if (!img?.hidden || img.busy) return;
    img.busy = true;
    const src = await picture(img.dataset.photo);
    if (src) { img.src = src; await img.decode().catch(() => {}); img.hidden = false; } // shown when it is ready to draw
    img.busy = false;
  }

  function deckHtml() {
    if (!me()) return whoHtml();
    if (!cards().length) return `<p>That was every dinner for now. A “not now” comes back after two weeks.</p><div class="row" style="margin-top:14px"><button class="btn" data-act="swipe-again">Swipe again from the start</button></div>`;
    return `<div class="swipes"></div>
      <div class="swipe-do"><button class="btn" data-act="swipe" data-yes="">Not now</button><button class="btn main" data-act="swipe" data-yes="1">Yes</button></div>`;
  }

  function underHtml() { // apart from the cards, because it changes with every swipe
    if (!me() || !cards().length) return '';
    return `<div class="swipe-back"><button class="link" data-act="swipe-undo"${last ? '' : ' style="visibility:hidden"'}>Undo last swipe</button></div>${waiting()}`;
  }

  function waiting() {
    const all = recent(note().votes, today()), of = (p) => all.filter((v) => norm(v.who) === norm(p)), mine = new Set(of(me()).map((v) => norm(v.name)));
    const n = (p) => of(p).filter((v) => !mine.has(norm(v.name))).length; // the ones still to answer
    return `<p class="muted waiting">${esc(others().filter(n).map((p) => `${p} has ${n(p)} ${n(p) === 1 ? 'swipe' : 'swipes'} waiting for you.`).join(' '))}</p>`;
  }

  function topHtml() {
    if (!me()) return '';
    const with_ = others();
    return `<p class="muted">Swiping as ${esc(me())}. <button class="link" data-act="people">Change</button></p>${with_.length
      ? `<p class="muted">A dinner that ${esc(listed(['you', ...with_]))} ${all().length > 2 ? 'all' : 'both'} like goes on the first free day.</p>`
      : '<p class="callout">You are the only one here so far. The other person opens this page on their phone and adds their name. You can swipe already.</p>'}`;
  }

  function madeHtml() {
    const list = recent(note().matches, today()).reverse();
    if (!list.length) return '';
    return `<h2>Matches</h2><ul class="list">${list.map((m) => {
      const r = recipe(m.name), d = twoWeeks().find((x) => norm(x.name) === norm(m.name));
      return `<li class="offer">${node(r)}<div>${r ? `<a href="${esc(link(r.name))}"><b>${esc(r.name)}</b></a>` : `<b>${esc(m.name)}</b>`}<small>${d ? 'Planned for ' + esc(fullDay(d.day)) : 'Not on the plan'}</small></div>${d || !r ? '' : `<button class="btn" data-act="planit" data-name="${esc(r.name)}">Plan it</button>`}</li>`;
    }).join('')}</ul>`;
  }

  function vote(yes) {
    const r = cards()[0];
    if (!r) return;
    last = r;
    put({ do: 'vote', who: me(), name: r.name, yes, at: today() });
  }
  function fly(yes) { // the card leaves to the side it was swiped to, then the vote counts
    const el = $('[data-swipe]');
    if (!el || leaving) return;
    if (still()) return vote(yes);
    leaving = true; el.pull?.stop(); el.classList.remove('held'); el.dataset.to = yes ? 'yes' : 'no';
    el.style.transform = `translateX(${(yes ? 1 : -1) * (innerWidth / 2 + el.offsetWidth)}px) rotate(${yes ? 14 : -14}deg)`;
    setTimeout(() => { leaving = false; if (route()[0] === 'match') vote(yes); }, 200);
  }
  acts.swipe = (b) => fly(!!b.dataset.yes);
  acts['swipe-undo'] = () => { const r = last; last = null; if (!r) return; put({ do: 'vote', who: me(), name: r.name, yes: null, at: today() }); deck = [r, ...(deck ?? []).filter((x) => x.name !== r.name)]; refresh(); };
  acts['swipe-again'] = () => { deck = last = null; put({ do: 'unvote', who: me() }); };

  // The card on a spring. Under the finger it has three places: the middle, Yes and Not now. It gives a little within each
  // and jumps to the next one, so what letting go will do is always what the card shows
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function spring(el) {
    let x = 0, speed = 0, to = 0, then = 0, frame = 0;
    const show = () => { el.style.transform = `translateX(${x}px) rotate(${x / 24}deg)`; };
    const step = (now) => {
      for (let left = Math.min(now - then, 32) / 1000; left > 0; left -= .004) { speed += ((to - x) * 620 - speed * 27) * Math.min(left, .004); x += speed * Math.min(left, .004); }
      then = now;
      if (Math.abs(to - x) < .3 && Math.abs(speed) < 4) { x = to; speed = frame = 0; } else frame = requestAnimationFrame(step);
      if (!frame && !x && from?.el !== el) { el.style.transform = ''; el.classList.remove('held'); } else show();
    };
    return {
      pull(place) { to = place; if (still()) { x = to; show(); } else if (!frame) { then = performance.now(); frame = requestAnimationFrame(step); } },
      stop() { cancelAnimationFrame(frame); frame = 0; },
    };
  }

  let from = null;
  document.addEventListener('pointerdown', (e) => { const el = e.target.closest?.('[data-swipe]'); if (el && e.isPrimary && !e.button && !leaving) from = { el, id: e.pointerId, x: e.clientX, y: e.clientY, side: 0, on: false }; });
  document.addEventListener('pointermove', (e) => {
    if (e.pointerId !== from?.id) return;
    const { el } = from, x = e.clientX - from.x;
    if (!from.on) { if (Math.abs(x) < 8 || Math.abs(x) < Math.abs(e.clientY - from.y)) return; from.on = true; el.setPointerCapture(e.pointerId); el.classList.add('held'); el.pull ??= spring(el); }
    const out = Math.min(90, el.offsetWidth * .24), way = Math.sign(x), rest = Math.min(170, el.offsetWidth * .38);
    const side = Math.abs(x) > (from.side === way ? out * .6 : out) ? way : 0; // the way back is longer, so that a shaky finger does not make it flicker
    if (side !== from.side) { from.side = side; el.dataset.to = side > 0 ? 'yes' : side ? 'no' : ''; if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(side ? 12 : 6); }
    el.pull.pull(side ? side * rest + (x - side * out) * .12 : x * .35);
  });
  const drop = (e) => {
    if (e.pointerId !== from?.id) return;
    const { el, on, side } = from; from = null;
    if (!on) return;
    el.addEventListener('click', (c) => { c.preventDefault(); c.stopPropagation(); }, { capture: true, once: true }); // letting go over the link does not open it
    if (e.type === 'pointerup' && side && el.isConnected) return fly(side > 0);
    el.dataset.to = ''; el.pull.pull(0);
    if (still()) { el.style.transform = ''; el.classList.remove('held'); }
  };
  document.addEventListener('pointerup', drop);
  document.addEventListener('pointercancel', drop);
  document.addEventListener('keydown', (e) => {
    if (route()[0] !== 'match' || $('dialog[open]') || e.target.closest('input, select, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); fly(e.key === 'ArrowRight'); }
  });

  pages.match = {
    title: 'Swipe to match',
    html: () => `<div class="pad swiping"><h1>Swipe to match</h1><div data-part="match-top" class="intro">${topHtml()}</div><div data-part="match-deck">${deckHtml()}</div><div data-part="match-under">${underHtml()}</div><section data-part="match-made">${madeHtml()}</section></div>`,
    after: () => refresh(),
    parts: { 'match-top': topHtml, 'match-deck': deckHtml, 'match-under': underHtml, 'match-made': madeHtml },
  };

  // ---------- matches ----------

  // After each sync: what everyone likes in the saved note becomes a match and gets a day. Whichever device sees it first
  // does it, and doing it twice changes nothing. Then each device says so once.
  function check() {
    if (!store.connected || !store.s.synced) return;
    const file = store.file('people');
    if (file && !store.s.ops.some((op) => op.doc === 'people')) {
      const names = agreed(file.text, today()).filter((n) => recipe(n));
      const days = twoWeeks(), free = days.filter((d) => !d.name && !gone(d));
      const planned = (name) => { // this week is worked out against the newest note, a day of next week is named here
        const d = days.some((x) => norm(x.name) === norm(name)) ? null : free.shift();
        return !d ? [] : isDate(d.day) ? [{ doc: 'plan', do: 'plan', day: d.day, from: '', to: name, link: true }] : [{ doc: 'plan', do: 'free', name, start: plan(0)[0].date ?? '', today: today() }];
      };
      if (names.length) return store.add(...names.flatMap((name) => [...planned(name), { doc: 'people', do: 'match', name, at: today() }]));
    }
    const now = recent(note().matches, today()), key = (m) => norm(m.name) + ' ' + m.at, seen = keep.get('matches', null);
    const news = seen ? now.filter((m) => !seen.includes(key(m))) : [];
    if (!seen || news.length || seen.length !== now.length) keep.set('matches', now.map(key));
    for (const m of me() ? news : []) {
      const k = [0, 1].find((n) => plan(n).some((d) => norm(d.name) === norm(m.name))) ?? 0, row = plan(k).findIndex((d) => norm(d.name) === norm(m.name)), d = plan(k)[row];
      if (last && norm(last.name) === norm(m.name)) last = null;
      toast(d ? `${m.name} is a match, planned for ${fullDay(d.day)}.` : `${m.name} is a match. No day is free, so it waits under Swipe to match.`, d ? ['Undo', () => planDay(row, '', true, d)] : null, 9000);
    }
  }

  return { me, all, pick, settings, check, paint, soon };
}
