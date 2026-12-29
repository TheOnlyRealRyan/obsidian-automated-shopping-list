/**
 * Puts the planned dinners in a Google Calendar of their own, called Dinners, with a reminder to start cooking and one to defrost.
 * It reads the notes "Dinner Plan" and "Dinner Weeks" every ten minutes, so dinners planned in Obsidian arrive too.
 * It changes only events it made itself and that have not started yet. The settings are properties of "Dinner Weeks".
 *
 * Install: a second file, Calendar, in the same Apps Script project as Code.gs. Run startCalendar once and allow access.
 */
const CALENDAR = { NAME: 'Dinners', DAYS: 35, SITE: 'https://theonlyrealryan.github.io/obsidian-automated-shopping-list/#/recipe/' };
const MEAT = /\b(mince|chicken|beef|steaks?|lamb|mutton|pork|sausages?|boerewors|ribs|brisket|oxtail|turkey|duck|ostrich|fish|hake|salmon|prawns?|shrimps?|calamari|mussels)\b/i;
const NOT_MEAT = /\b(stock|broth|bouillon|cubes?|spice|seasoning|rub|powder|gravy|sauce|soup|smoked salmon)\b/i;

/** Run this once from the editor. */
function startCalendar() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'updateCalendar').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('updateCalendar').timeBased().everyMinutes(10).create();
  props_().deleteProperty('CALENDAR_SEEN');
  updateCalendar();
}

function updateCalendar() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    if (props_().getProperty('ROLL')) return;
    const now = new Date(), files = list_();
    const seen = hash_('', isoDay_(now) + files.map(f => f.id + f.ver).sort().join());
    if (props_().getProperty('CALENDAR_SEEN') === seen) return; // no note has changed
    const note = kind => { const f = files.find(x => x.kind === kind); return f ? text_(f.id) : ''; };
    const weeks = note('weeks');
    let want = [];
    if (calendarProp_(weeks, 'calendar') !== 'off') {
      const byName = {}; files.filter(f => f.kind === 'recipe').forEach(f => { byName[f.name.toLowerCase()] = f; });
      const dinners = dinners_(note('plan'), weeks, now), texts = {};
      want = [].concat(...dinners.map(d => {
        const f = byName[d.name.toLowerCase()];
        if (f && !(f.id in texts)) texts[f.id] = text_(f.id);
        return events_(d.date, f ? f.name : d.name, f ? texts[f.id] : null, weeks);
      })).filter(e => e.start > now);
    }
    putEvents_(want, now);
    props_().setProperty('CALENDAR_SEEN', seen);
  } finally { lock.releaseLock(); }
}

// ---------- what is planned ----------

const isoDay_ = d => d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
const dayAfter_ = (date, n) => { const [y, m, d] = date.split('-').map(Number); return isoDay_(new Date(y, m - 1, d + n)); };
const dayNo_ = date => { const [y, m, d] = date.split('-').map(Number); return new Date(y, m - 1, d).getDay(); };
const timeOn_ = (date, time) => { const [y, m, d] = date.split('-').map(Number), [h, min] = time.split(':').map(Number); return new Date(y, m - 1, d, h, min); };

function calendarProp_(text, key) { // one property of a note, without quotes
  const top = (text.match(/^---\r?\n([\s\S]*?)\r?\n---/) || [])[1] || '';
  const line = top.split(/\r?\n/).find(l => l.toLowerCase().startsWith(key + ':'));
  return line ? line.slice(key.length + 1).trim().replace(/^(["'])(.*)\1$/, '$2') : '';
}

function dinnerTable_(text, first) { // rows of the table with a Dinner column: [{ day, name }], where day is the column `first`, or the first one
  const rows = text.split(/\r?\n/).map(l => (/^[\s>]*\|/.test(l) ? l.replace(/^[\s>]*\|/, '').trim().replace(/\|$/, '').split(/(?<!\\)\|/).map(c => c.trim()) : null));
  const at = rows.findIndex((r, i) => r && r.some(c => c.toLowerCase() === 'dinner') && rows[i + 1] && rows[i + 1].every(c => /^:?-{2,}:?$/.test(c)));
  if (at < 0) return [];
  const col = rows[at].findIndex(c => c.toLowerCase() === 'dinner'), day = first ? rows[at].findIndex(c => c.toLowerCase() === first) : 0, out = [];
  for (let i = at + 2; rows[i]; i++) {
    const cell = rows[i][col] || '', link = cell.match(/\[\[([^\]|\\#]+)/);
    out.push({ day: rows[i][day] || '', name: link ? link[1].trim().split('/').pop() : cell });
  }
  return out;
}

/** The dinners from today on: [{ date, name }]. The same rules as docs/dates.js. */
function dinners_(planText, weeksText, now) {
  const today = isoDay_(now), plan = dinnerTable_(planText), names = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const days = plan.map(r => names.indexOf(r.day.toLowerCase().slice(0, 3)));
  if (!days.length || days.includes(-1)) return [];
  let at = calendarProp_(weeksText, 'start');
  if (!/^\d{4}-\d\d-\d\d$/.test(at) || dayNo_(at) !== days[0]) at = dayAfter_(today, -((dayNo_(today) - days[0] + 7) % 7));
  const out = plan.map((r, i) => {
    if (i) do at = dayAfter_(at, 1); while (dayNo_(at) !== days[i]);
    return { date: at, name: r.name };
  });
  const last = at, end = dayAfter_(today, CALENDAR.DAYS - 2);
  dinnerTable_(weeksText, 'date').forEach(r => { if (r.day > last) out.push({ date: r.day, name: r.name }); });
  return out.filter(d => d.name && /^\d{4}-\d\d-\d\d$/.test(d.date) && d.date >= today && d.date <= end);
}

// ---------- what goes in the calendar ----------

function minutes_(text) { // "1 h 30 min" -> 90
  let n = 0;
  const s = text.toLowerCase().replace(/\bovernight\b/, '8 h').replace(/half an hour/, '30 min').replace(/\ban hour\b/, '1 h').replace(/½/g, '.5').replace(/(\d) \.5/g, '$1.5');
  if (/^\d+$/.test(s.trim())) return Number(s);
  s.replace(/(\d*[.,]?\d+)\s*(d(?:ays?)?|h(?:(?:ou)?rs?)?|m(?:in(?:ute)?s?)?)(?![a-z])/g, (all, amount, unit) => { n += Number(amount.replace(',', '.')) * { d: 1440, h: 60, m: 1 }[unit[0]]; });
  return Math.round(n);
}

function meat_(recipe) { // the ingredients that may be in the freezer
  const part = recipe.split(/^#{1,6}\s*ingredients\s*:?\s*$/im)[1];
  if (!part) return [];
  return part.split(/\r?\n(?:---\s*(?:\r?\n|$)|#{1,6}\s)/)[0].split(/\r?\n/)
    .filter(l => /^[\s>]*[-*+]\s+/.test(l)).map(l => l.replace(/^[\s>]*[-*+]\s+(\[.\]\s*)?/, '').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/\([^)]*\)/g, '').split(',')[0].replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim())
    .filter(l => MEAT.test(l) && !NOT_MEAT.test(l));
}

function events_(date, name, recipe, weeks) { // the events of one dinner; `recipe` is null for one without a note
  const time = (key, d) => { const t = calendarProp_(weeks, key); return /^\d{1,2}:\d\d$/.test(t) ? t : d; };
  const eat = timeOn_(date, time('dinner time', '18:30')), before = n => new Date(eat.getTime() - n * 60000);
  if (recipe === null) return [{ key: date + ' dinner', title: name, start: before(30), end: eat, text: '', remind: 0 }];
  const cook = calendarProp_(recipe, 'cook time'), all = minutes_(cook), work = minutes_(cook.split(/\bplus\b|\+/i)[0]) || all;
  const early = all - work >= 360; // hours of marinating belong to the evening before
  const need = Math.min(early ? work : all, 720) || 45, link = CALENDAR.SITE + encodeURIComponent(name);
  const out = [{ key: date + ' dinner', title: name, start: before(need), end: eat, text: (cook ? 'Total time: ' + cook + '\n' : '') + link, remind: 10 }];
  const meat = calendarProp_(weeks, 'defrost') === 'off' ? [] : meat_(recipe);
  if (!meat.length && !early) return out;
  const start = timeOn_(dayAfter_(date, -1), time('defrost time', '20:00'));
  const what = [meat.length ? 'Defrost ' + meat.slice(0, 2).join(' and ') : '', early ? 'prepare ahead' : ''].filter(Boolean).join(', ');
  const scale = Number(calendarProp_(recipe, 'scale'));
  const serves = (calendarProp_(recipe, 'servings').match(/^\s*(?:serves\s+)?(\d+)\s*$/i) || [])[1];
  const size = !(scale > 0) || scale === 1 ? [] : [serves ? 'Planned for ' + Math.round(serves * scale) + ', and these amounts are for ' + serves + '.' : 'Planned at ' + scale + 'x, so multiply the amounts.'];
  out.push({ key: date + ' before', title: what.charAt(0).toUpperCase() + what.slice(1) + ' for ' + name, start, end: new Date(start.getTime() + 900000),
    text: meat.concat(size, early ? ['Total time: ' + cook] : [], [link]).join('\n'), remind: 5 });
  return out;
}

function putEvents_(want, now) { // adds what is missing, takes out what is no longer planned, and leaves the rest alone
  const id = props_().getProperty('CALENDAR');
  let cal = id && CalendarApp.getCalendarById(id);
  if (!cal) {
    if (!want.length) return;
    cal = CalendarApp.createCalendar(CALENDAR.NAME, { summary: 'Planned dinners, filled in by the Dinners site.', timeZone: Session.getScriptTimeZone(), color: CalendarApp.Color.ORANGE });
    props_().setProperty('CALENDAR', cal.getId());
  }
  const sign = e => hash_('', [e.key, e.title, e.start.getTime(), e.end.getTime(), e.text, e.remind].join('|')), left = {};
  want.forEach(e => { left[sign(e)] = e; });
  cal.getEvents(now, new Date(now.getTime() + 60 * 86400000)).forEach(e => {
    const mark = e.getTag('dinner');
    if (!mark || e.getStartTime() <= now) return; // made by hand, or already going on
    if (left[mark]) delete left[mark]; else e.deleteEvent();
  });
  Object.keys(left).forEach(mark => {
    const e = left[mark], made = cal.createEvent(e.title, e.start, e.end, { description: e.text });
    made.setTag('dinner', mark);
    made.removeAllReminders();
    if (e.remind) made.addPopupReminder(e.remind);
  });
}
