// How often a recipe was cooked this year, for its own page. Analytics (analytics.js) has the rest, and is not there from the start.
import { readCooks } from './cooks.js';
import { iso } from './dates.js';
import { norm } from './vault.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const short = (day) => `${Number(day.slice(8))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;

export function often({ person, esc, store }) {
  let saved = {};
  const own = () => { const text = store.view().history; if (saved.text !== text) saved = { text, rows: readCooks(text) }; return saved.rows; };
  return {
    line(r) {
      const all = own().filter((x) => norm(x.name) === norm(r.name)), y = iso(new Date()).slice(0, 4), mine = all.filter((x) => x.day.startsWith(y));
      if (person.guest() && !all.length) return '';
      return `${all.length ? `${mine.length} ${mine.length === 1 ? 'time' : 'times'} in ${y}${mine.length ? ` (${mine.slice(-4).map((x) => short(x.day)).join(', ')}${mine.length > 4 ? ' and before' : ''})` : ''} ` : ''}<button class="link" data-act="dates" data-name="${esc(r.name)}">${all.length ? 'Add or change dates' : 'Add a past date'}</button>`;
    },
  };
}
