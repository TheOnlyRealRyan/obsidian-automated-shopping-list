// "Swipe to match": Ryan and Micaela swipe on dinners, and one that both like is a match.
import { norm, ownTags } from './vault.js';
import { MATCHERS, agreed, dayOf, readPeople, recent } from './people.js';
import { rank } from './suggest.js';
import { gone } from './dates.js';
import { keyItems } from './have.js';
import { confetti } from './confetti.js';
import { player } from './sounds.js';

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

export function match({ $, esc, keep, store, person, plan, planDay, recipes, recipe, node, time, made, link, fullDay, pages, acts, forms, sheet, toast, ask, refresh, route, DEFAULTS, draw }) {
  let saved = {}, deck = null, last = null, leaving = 0;
  const today = () => dayOf(new Date());
  const note = () => { const text = store.view().people; if (saved.text !== text) saved = { text, ...readPeople(text) }; return saved; };
  const me = () => (person.swipes() ? person.me() : ''), others = () => MATCHERS.filter((p) => p !== me());
  const twoWeeks = () => [...plan(0), ...plan(1)]; // this week and the next
  const put = (op) => store.add({ doc: 'people', ...op });
  // ---------- swiping ----------

  function cards() { // kept while swiping, so that the card behind does not change
    const n = note(), voted = new Set(recent(n.votes, today()).filter((v) => norm(v.who) === norm(me())).map((v) => norm(v.name)));
    const fresh = (r) => recipe(r.name) && !voted.has(norm(r.name)) && !recent(n.matches, today()).some((m) => norm(m.name) === norm(r.name)) && !twoWeeks().some((d) => norm(d.name) === norm(r.name));
    deck = deck?.filter(fresh);
    if (!deck?.length) deck = dealt();
    return deck;
  }
  const dealt = () => deckFor({ recipes: recipes(), days: twoWeeks(), season: DEFAULTS.season, me: me(), note: note(), today: today() });
  const soon = () => (!me() ? [] : deck?.length ? deck : dealt()).slice(0, AHEAD); // the first cards, so that their photos can be there before the page is opened

  const tint = (r) => (r.types[0] ? ` style="--c:var(--${r.types[0]})"` : '');
  const line = (path) => `<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
  const CLOCK = line('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'), GLOBE = line('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c5 5 5 12 0 17M12 3.5c-5 5-5 12 0 17"/>'), PAST = line('<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>');
  const LABEL = line('<path d="M4 12V5a1 1 0 0 1 1-1h7l8 8-8 8z"/><circle cx="8.5" cy="8.5" r="1"/>'), BOOK = line('<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v18H6.5A1.5 1.5 0 0 1 5 19.5zM5 17.5h14M9 7.5h6"/>');
  function facts(r) { // the tags of a card: what it is in its own colour, then time, cuisine, when it was last made, and your own tags
    const chip = (svg, text) => (text ? `<li>${svg}${esc(text)}</li>` : '');
    return r.types.map((t) => `<li class="type" style="--c:var(--${t})">${esc(t[0].toUpperCase() + t.slice(1))}</li>`).join('') + chip(CLOCK, time(r).replace(/ minutes?\b/, ' min')) + chip(GLOBE, r.cuisine)
      + chip(PAST, r.madeAt ? made(r).replace(/^Made /, '') : 'Not made yet') + ownTags(r.tags).map((t) => chip(LABEL, t)).join('');
  }
  const card = (r) => `<div class="pic"${tint(r)}>${DISH}${r.image ? `<img data-photo="${esc(r.image)}" alt="" draggable="false" hidden>` : ''}</div><div class="says"><div class="name"><h2>${esc(r.name)}</h2><a class="icon" href="${esc(link(r.name))}" draggable="false" title="Open recipe" aria-label="Open recipe">${BOOK}</a></div>
    <ul class="told">${facts(r)}</ul><p class="muted gist">${esc(keyItems(r).join(', '))}</p><span class="stamp yes" aria-hidden="true">Yes</span><span class="stamp no" aria-hidden="true">Not now</span></div>`;

  // The top card and the ones after it. A card stays the same element from the back of the pile to the top, so its photo
  // is loaded once, while it is still waiting behind the others
  function paint() {
    const box = $('.swipes');
    if (!box) return;
    const old = new Map([...box.children].filter((el) => !el.matches('.gone')).map((el) => [el.dataset.name, el])), pile = cards().slice(0, AHEAD);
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
    await draw(img.dataset.photo, async (src) => { img.src = src; await img.decode().catch(() => {}); img.hidden = false; }); // shown when it is ready to draw
    img.busy = false;
  }

  function deckHtml() {
    if (!me()) return '';
    if (!cards().length) return `<p>That was every dinner for now.</p><div class="row" style="margin-top:14px"><button class="btn" data-act="swipe-again">Clear my swipes</button></div>`;
    return `<div class="swipes"></div>
      <div class="swipe-do"><button class="btn" data-act="swipe" data-yes="">Not now</button><button class="btn main" data-act="swipe" data-yes="1">Yes</button></div>`;
  }

  function underHtml() { // apart from the cards, because it changes with every swipe
    if (!me()) return '';
    const all = recent(note().votes, today()), of = (p) => all.filter((v) => norm(v.who) === norm(p)), mine = new Set(of(me()).map((v) => norm(v.name)));
    const n = (p) => of(p).filter((v) => !mine.has(norm(v.name))).length; // the ones still to answer
    return others().filter(n).map((p) => `<p class="muted waiting">${esc(p)} has ${n(p)} waiting for you</p>`).join('');
  }

  function topHtml() {
    if (!me()) return '';
    const tool = (act, label, path, off) => `<button type="button" class="icon" data-act="${act}" title="${label}" aria-label="${label}"${off ? ' disabled' : ''}>${line(path)}</button>`;
    return tool('swipe-undo', 'Undo last swipe', '<path d="M8 4.5L4 8.5l4 4M4 8.5h10a5.5 5.5 0 0 1 0 11H8"/>', !last)
      + tool('people', `Switch profile, now ${esc(me())}`, '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 19.5c.6-3.3 3-5 6.5-5 1.3 0 2.4.2 3.4.7M14 16.5h7M18.5 14l2.5 2.5-2.5 2.5M15.5 4.8a3.5 3.5 0 0 1 0 6.4"/>')
      + tool('swipe-again', 'Clear my swipes', '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10.5 11v5M13.5 11v5"/>');
  }

  function madeHtml() {
    const list = recent(note().matches, today()).reverse();
    if (!list.length) return '';
    return `<h2>Matches</h2><ul class="list">${list.map((m) => {
      const r = recipe(m.name), d = twoWeeks().find((x) => norm(x.name) === norm(m.name));
      return `<li class="offer">${node(r)}<div>${r ? `<a href="${esc(link(r.name))}"><b>${esc(r.name)}</b></a>` : `<b>${esc(m.name)}</b>`}${d ? `<small>${esc(fullDay(d.day))}</small>` : ''}</div>${d || !r ? '' : `<button class="btn" data-act="planit" data-name="${esc(r.name)}">Plan it</button>`}</li>`;
    }).join('')}</ul>`;
  }

  function vote(yes) {
    const r = cards()[0];
    if (!r) return;
    last = r;
    put({ do: 'vote', who: me(), name: r.name, yes, at: today() });
  }
  function cheer(r) { // for every yes: a tick springs up where the card was, with a handful of confetti
    const el = document.createElement('div');
    el.className = 'burst cheer'; el.ariaHidden = 'true'; el.innerHTML = '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="22"/><path d="M14 25l7 7 13-15"/></svg>';
    $('.cheer')?.remove(); $('[data-part=match-deck]').append(el);
    confetti(el, ['accent', ...(r?.types ?? [])], { bits: 14, reach: .8 });
    setTimeout(() => el.remove(), 1800);
  }
  function fly(yes) { // the vote counts at once, so the next card can be taken while this one is still on its way out
    const el = $('[data-swipe]');
    if (!el) return;
    const wins = yes && settles(el.dataset.swipe);
    if (wins && loud()) setTimeout(sound.wake, 220); // sound needs a press, and the match shows a moment later
    if (still()) return vote(yes);
    if (yes && !wins) cheer(recipe(el.dataset.swipe)); // the match window takes its place
    leaving += 1; el.pull?.stop(); el.classList.remove('held'); el.classList.add('gone'); delete el.dataset.swipe; el.ariaHidden = 'true'; el.style.zIndex = AHEAD + 1; el.dataset.to = yes ? 'yes' : 'no';
    el.style.transform = `translateX(${(yes ? 1 : -1) * (innerWidth / 2 + el.offsetWidth)}px) rotate(${yes ? 14 : -14}deg)`;
    vote(yes);
    setTimeout(() => { leaving -= 1; el.remove(); check(); }, 200); // a match shows once the card is out of the way
  }
  acts.swipe = (b) => { if (!leaving) fly(!!b.dataset.yes); }; // a double press is one answer
  acts['swipe-undo'] = () => { const r = last; last = null; if (!r) return; put({ do: 'vote', who: me(), name: r.name, yes: null, at: today() }); deck = [r, ...(deck ?? []).filter((x) => x.name !== r.name)]; refresh(); };
  async function clear(who) { // the swipes of one person, or of everyone, and the matches made with them
    const votes = recent(note().votes, today()).filter((v) => !who || norm(v.who) === norm(who)), n = votes.length, m = recent(note().matches, today()).length;
    if (!n && !m) return toast(who ? 'You have no swipes to clear.' : 'There are no swipes to clear.');
    const what = [n && `${n} ${n === 1 ? 'swipe' : 'swipes'} by ${who ? 'you' : listed([...new Set(votes.map((v) => v.who))])}`, m && (m === 1 ? '1 match' : `${m} matches`)].filter(Boolean).join(' and ');
    if (!await ask(who ? 'Clear your swipes and matches?' : 'Clear all swipes and matches?', `This removes ${what}, and those dinners can come up again. Dinners on the plan stay there. This cannot be undone.`, who ? 'Clear my swipes' : 'Clear all swipes', 'Keep them')) return;
    deck = last = null; put({ do: 'unvote', ...(who ? { who } : {}) });
    toast(who ? 'Your swipes and matches are cleared.' : 'All swipes and matches are cleared.');
  }
  acts['swipe-again'] = () => clear(me());
  acts['swipe-clear-all'] = () => clear('');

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
  document.addEventListener('pointerdown', (e) => { const el = e.target.closest?.('[data-swipe]'); if (el && e.isPrimary && !e.button) from = { el, id: e.pointerId, x: e.clientX, y: e.clientY, side: 0, on: false }; });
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
    letGo(el);
  };
  function letGo(el) { // back to the middle
    el.dataset.to = ''; el.pull.pull(0);
    if (still()) { el.style.transform = ''; el.classList.remove('held'); }
  }
  document.addEventListener('dragstart', (e) => { if ((e.target.closest ? e.target : e.target.parentElement)?.closest('.swiping')) e.preventDefault(); }); // the browser's own dragging would take the mouse away from the card
  document.addEventListener('pointerup', drop);
  document.addEventListener('pointercancel', drop);
  document.addEventListener('keydown', (e) => {
    if (route()[0] !== 'match' || $('dialog[open]') || e.target.closest('input, select, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); if (!leaving) fly(e.key === 'ArrowRight'); }
  });

  pages.match = {
    title: 'Swipe to match',
    html: () => `<div class="pad swiping"><div class="title"><h1>Swipe to match</h1><div data-part="match-top" class="tune">${topHtml()}</div></div><div data-part="match-deck">${deckHtml()}</div><div data-part="match-under">${underHtml()}</div><section data-part="match-made">${madeHtml()}</section></div>`,
    after: () => refresh(),
    parts: { 'match-top': topHtml, 'match-deck': deckHtml, 'match-under': underHtml, 'match-made': madeHtml },
  };

  // ---------- matches ----------

  const sound = player(), loud = () => keep.get('roulette sound', true); // one switch for both celebrations
  let showing = null; // the match in the window
  const settles = (name) => others().every((p) => recent(note().votes, today()).some((v) => v.yes && norm(v.who) === norm(p) && norm(v.name) === norm(name)));
  const onPlan = (name) => twoWeeks().find((d) => norm(d.name) === norm(name));
  const freeDays = () => [0, 1].flatMap((week) => plan(week).map((d, row) => ({ d, week, row }))).filter(({ d }) => !d.name && !gone(d));

  // What both like becomes a match. Whichever device sees it first notes it, and doing it twice changes nothing.
  // Then each device celebrates it once, at once: it goes before the next swipe, even one that has begun
  function check() {
    if (!store.s.synced || !me()) return;
    const names = agreed(note().text ?? '', today()).filter((n) => recipe(n));
    if (names.length) return store.add(...names.map((name) => ({ doc: 'people', do: 'match', name, at: today() })));
    if (showing && onPlan(showing) && $('#sheet[open] [data-match]')) return windowFor(showing); // the other person was quicker
    const now = recent(note().matches, today()), key = (m) => norm(m.name) + ' ' + m.at, seen = keep.get('matches', null);
    const news = seen ? now.filter((m) => !seen.includes(key(m)) && recipe(m.name)) : [];
    if (!news.length) { if (seen?.length !== now.length) keep.set('matches', now.map(key)); return; }
    if ($('dialog[open]') || leaving || ['edit', 'new'].includes(route()[0])) return;
    const m = news[0], d = onPlan(m.name);
    keep.set('matches', [...seen, key(m)]);
    if (last && norm(last.name) === norm(m.name)) { last = null; refresh(); }
    if (d) { toast(`${m.name} is a match, planned for ${fullDay(d.day)}.`, null, 9000); return check(); }
    $('.cheer')?.remove();
    if (from) { const { el, on } = from; from = null; if (on) letGo(el); }
    windowFor(m.name); celebrate(recipe(m.name));
  }

  function windowFor(name) {
    const r = recipe(name), d = onPlan(name), days = freeDays();
    showing = name;
    sheet(`<div class="shut"><h2>It’s a match</h2><button type="button" class="chip" data-act="match-sound" aria-pressed="${loud()}">Sound</button></div><div class="in matched" data-match><div class="pic"${tint(r)}>${DISH}${r.image ? `<img data-photo="${esc(r.image)}" alt="" hidden>` : ''}</div><div class="burst" aria-hidden="true"></div>
      <h3>${esc(r.name)}</h3><p class="muted">${esc(listed(['You', ...others()]))} both said yes.</p>
      ${d ? `<p>Planned for ${esc(fullDay(d.day))}.</p><div class="row"><button class="btn main" data-act="close">Done</button></div>`
        : `${days.length ? `<label><span>Day</span><select class="field" data-match-day>${days.map((x) => `<option value="${x.week}:${x.row}">${esc(fullDay(x.d.day))}${x.week && !/\d/.test(fullDay(x.d.day)) ? ', next week' : ''}</option>`).join('')}</select></label>` : '<p>Every day of this week and the next has a dinner.</p>'}
      <div class="row"><button class="btn main" data-act="${days.length ? 'match-plan' : 'planit'}" data-name="${esc(r.name)}">${days.length ? 'Plan it' : 'Replace a dinner'}</button><button class="btn" data-act="close">Plan later</button></div><p class="muted">Later, you find it under Swipe to match.</p>`}</div>`, '', () => { showing = null; sound.hush(); setTimeout(check, 300); });
    photo($('#sheet'));
  }
  async function celebrate(r) {
    const cover = $('#sheet .burst'); // for a moment it catches the taps of someone who is still swiping, so that they do not plan or close it
    cover.style.pointerEvents = 'auto'; setTimeout(() => { cover.style.pointerEvents = ''; }, 500);
    if (!still()) {
      confetti($('#sheet .burst'), ['accent', ...r.types, 'chicken', 'seafood', 'beef'], { bits: 44 });
      $('#sheet .matched').classList.add('new');
    }
    if (!loud()) return;
    if (navigator.userActivation?.hasBeenActive) await sound.wake();
    if (showing === r.name) sound.play('fanfare');
  }
  acts['match-sound'] = (b) => { keep.set('roulette sound', !loud()); b.setAttribute('aria-pressed', loud()); if (loud()) sound.wake().then(() => sound.play('fanfare')); else sound.hush(); };
  acts['match-plan'] = (b) => {
    const [week, row] = $('[data-match-day]').value.split(':').map(Number), d = plan(week)[row], name = b.dataset.name;
    if (!d || d.name) { windowFor(name); return toast('That day was just taken. Choose another one.'); }
    showing = null; $('#sheet').close(); planDay(row, name, true, d);
    toast(`${name} planned for ${fullDay(d.day)}.`, ['Undo', () => planDay(row, '', true, d)], 8000);
  };

  return { check, paint, soon };
}
