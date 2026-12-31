// Why Auto suggest picked a dinner: the points of weights.js in words, one line and one icon for each weight that counted.
import { norm } from './vault.js';
import { MATCHERS } from './people.js';
import { isWeekday, minutesOf } from './weights.js';
import { sayDate } from './useby.js';
import { short } from './rich.js';

const PATHS = {
  likes: '<path d="M17 13V4h3v9zM17 13l-4 7.500c-1.500 0-2.500-1-2.500-2.500l.7-4H5a1.800 1.800 0 0 1-1.700-2.200l1.500-6.300a2 2 0 0 1 2-1.500H17"/>',
  labels: '<path d="M12 3.500L22 20.500H2zM12 10v4.500M12 17.500v.01"/>',
  favourites: '<path d="M12 4l2.500 5 5.500.8-4 3.900 1 5.500-5-2.600-5 2.600 1-5.500-4-3.900 5.500-.8z"/>',
  protein: '<path d="M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12"/>',
  tonight: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="4.500"/><circle cx="12" cy="12" r=".6"/>',
  gaps: '<path d="M12 20.500c-5 0-8-3.500-8-8C4 7 9 4 20 3.500c.5 11-2.500 17-8 17zM4.500 20.500C7 15 10.500 11.500 15 9"/>',
  swipes: '<path d="M12 19.500C6 15.500 3.500 12.300 3.500 9a4.300 4.300 0 0 1 8.500-1.500A4.300 4.300 0 0 1 20.500 9c0 3.300-2.500 6.500-8.500 10.500z"/>',
  scores: '<path d="M7 11v9H4v-9zM7 11l4-7.500c1.500 0 2.500 1 2.500 2.500l-.7 4H19a1.800 1.800 0 0 1 1.700 2.200l-1.500 6.300a2 2 0 0 1-2 1.500H7"/>',
  season: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M5.600 18.400L7 17M17 7l1.400-1.400"/>',
  waited: '<rect x="4" y="5.500" width="16" height="14.500" rx="2"/><path d="M4 10h16M8.500 3.500v4M15.500 3.500v4"/>',
  quick: '<circle cx="12" cy="13" r="7.500"/><path d="M12 9v4l2.500 2M9.500 2.500h5"/>',
  variety: '<path d="M4 7h3c5 0 5 10 10 10h3M4 17h3c1.600 0 2.700-1 3.600-2.400M13.500 9.300C14.400 8 15.400 7 17 7h3M17.500 4.500L20 7l-2.500 2.500M17.500 14.500L20 17l-2.500 2.500"/>',
  kitchen: '<rect x="6" y="3" width="12" height="18" rx="2"/><path d="M6 10h12M9 6v1.500M9 13v3"/>',
  soon: '<path d="M7 3.500h10M7 20.500h10M8 3.500v3.500l4 5 4-5V3.500M8 20.500V17l4-5 4 5v3.500"/>',
  shared: '<path d="M10 14a4 4 0 0 0 5.700 0l3-3A4 4 0 0 0 13 5.300l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>',
  cost: '<path d="M4 12V5a1 1 0 0 1 1-1h7l8 8-8 8z"/><circle cx="8.500" cy="8.500" r="1"/>',
  luck: '<rect x="4" y="4" width="16" height="16" rx="3.500"/><path d="M8.500 8.500v.01M15.500 8.500v.01M12 12v.01M8.500 15.500v.01M15.500 15.500v.01"/>',
};
export const icon = (key) => `<svg viewBox="0 0 24 24" aria-hidden="true">${PATHS[key]}</svg>`;

const and = (list) => (list.length > 1 ? list.slice(0, -1).join(', ') + ' and ' + list.at(-1) : list[0]);

// O: what the options go by (suggest.js), S: the scorer made from it, days: names for the rows, "Monday".
// [{ key, n: whole points, text }], what helped most first and what counted against it last. A weight that did nothing is left out,
// but in season and different enough from the days around it are worth knowing, although they only spare it points
export function reasons(r, { row, names, day, O, S, dayOf, made, rand, me }) {
  const p = S.parts(r, row, names), { mine, shared, soon } = S.saves(names, row)(r), v = O.macros(r), s = O.swiped?.(r), score = O.score?.(r), cost = O.cost?.(r), out = [];
  const add = (key, text, always) => { const n = Math.round(p[key] ?? 0); if (p[key] !== undefined || always) if (n || always) out.push({ key, n, text }); };
  add('favourites', 'One of your favourites');
  const { dislikes = [], maybe = [] } = O.about?.(r) ?? {};
  if (dislikes.length) add('likes', `Has ${and(dislikes)}, which ${dislikes.length > 1 ? 'are' : 'is'} not liked`);
  if (maybe.length) add('labels', `Check the labels for ${and(maybe)}`);
  if (v) add('protein', `${v.own ? '' : '~'}${Math.round(v.protein ?? 0)} g protein a serving`);
  add('tonight', p.tonight > 0 ? 'Fits what is left of your macros today' : 'Does not fit what is left of your macros today');
  const rich = O.gaps?.(r)?.rich ?? [];
  add('gaps', rich.length ? `Rich in ${and(rich.slice(0, 3).map((g) => short(g.name)))}, low for you this week` : 'A little of what you were low on this week');
  if (s) add('swipes', s.match || s.yes.length === MATCHERS.length ? 'You both swiped yes' : [...s.yes.map((w) => (w === me ? 'You' : w) + ' swiped yes'), ...s.no.map((w) => (w === me ? 'You' : w) + ' swiped not now')].join(', '));
  if (score) add('scores', `Scored ${Math.round(score.n * 10) / 10} of 5`);
  if (r.season.length && !O.off.includes('season')) add('season', p.season ? 'Not in season' : 'In season', true);
  add('waited', made(r));
  const { n: min, own } = minutesOf(r, O);
  if (isWeekday(day)) add('quick', min === null ? 'No cooking time given' : own ? `Takes you ${min} min${min <= 35 ? ', quick for a weekday' : ', on a weekday'}` : `${min} min${min <= 35 ? ', quick for' : ' on'} a weekday`);
  if (!O.off.includes('variety')) { const c = S.clashes(r, row, names); add('variety', c.length ? and([...new Set(c.map((x) => x.text))].slice(0, 3)).replace(/^./, (x) => x.toUpperCase()) : 'Different from the rest of the week', true); }
  if (mine.length) add('kitchen', `Uses your ${and(mine.slice(0, 3))}`);
  if (soon.length) add('soon', `Uses up ${and(soon.slice(0, 2).map((x) => `${x.item} (${sayDate(x, O.today)})`))}`);
  if (shared.length) { const at = names.findIndex((x) => norm(x) === norm(shared[0].name)); add('shared', `Shares ${and(shared.filter((x) => x.name === shared[0].name).slice(0, 2).map((x) => x.item))} with ${at < 0 ? shared[0].name : dayOf(at) + '’s dinner'}`); }
  if (cost) add('cost', `About ${rand(cost)} a serving${O.tight > 0 ? ', and the budget is tight' : ''}`);
  add('luck', 'Luck of this roll');
  const rank = (x) => (x.n < 0 ? 2 : x.key === 'luck' ? 1 : 0); // luck says nothing about the dinner, so it never leads
  return out.sort((a, b) => rank(a) - rank(b) || b.n - a.n);
}
export const signed = (n) => (n > 0 ? '+' + n : n < 0 ? '−' + -n : '0');
