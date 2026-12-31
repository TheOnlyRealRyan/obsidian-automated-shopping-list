// The list of names on the sign-in screen, and the colour that goes with each person.
import { MEMBERS } from './people.js';

const COLOUR = { Ryan: 'accent', Micaela: 'dessert', Abby: 'seafood', Leandre: 'spice' };
const MORE = ['chicken', 'vegetarian', 'drink', 'pork', 'beef', 'side']; // for who signed up, in turn
export const colour = (who) => COLOUR[who] ?? (MEMBERS.includes(who) ? MORE[(MEMBERS.indexOf(who) - Object.keys(COLOUR).length) % MORE.length] : '');
const PERSON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="4"/><path d="M4.5 20.5c.8-4 3.7-6 7.5-6s6.7 2 7.5 6"/></svg>';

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
