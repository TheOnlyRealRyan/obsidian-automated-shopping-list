// "Last made" helpers
// Location: Dev/Scripts/recipe-lib/cooked.js
//
// Not a Dataview view. The dinner planner loads this file and calls it like a module:
//   const cooked = new Function(await app.vault.adapter.read("Dev/Scripts/recipe-lib/cooked.js"))();
//
// Reads and writes the recipe's frontmatter key "last made", a local date and time without a
// zone (2026-11-22T13:28:00). No other key is changed.
//
//   stamp(date)                      -> "2026-12-25T18:30:00"
//   parse(value)                     -> Date, or null when the value holds no date
//   getLastMade(app, file)           -> Date or null, including a write made a moment ago
//   ago(date, now)                   -> "today", "5 days ago", "not recorded", ...
//   markCooked(app, file, when)      -> the raw old value, to hand to restore()
//   restore(app, file, previous)     puts the raw old value back

const KEY = "last made";

// ---------- dates ----------

// Built from the local parts: toISOString() is UTC and gives the wrong day just after midnight.
function stamp(date) {
  const two = (n) => String(n).padStart(2, "0");
  return (
    String(date.getFullYear()).padStart(4, "0") + "-" + two(date.getMonth() + 1) + "-" + two(date.getDate()) +
    "T" + two(date.getHours()) + ":" + two(date.getMinutes()) + ":" + two(date.getSeconds())
  );
}

const DATE_RE = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?)?$/i;

// Accepts whatever the frontmatter holds. A list gives its latest date; anything unreadable gives null.
function parse(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (Array.isArray(value)) {
    const dates = value.map(parse).filter(Boolean);
    return dates.length ? new Date(Math.max(...dates)) : null;
  }
  if (typeof value !== "string") return null;
  const m = value.trim().match(DATE_RE);
  if (!m) return null;

  const [year, month, day, hour, minute, second] = m.slice(1, 7).map((s) => Number(s ?? 0));
  const d = new Date(year, month - 1, day, hour, minute, second);
  // new Date() rolls impossible dates over (30 February becomes 2 March), so check nothing moved.
  if (d.getMonth() !== month - 1 || d.getDate() !== day || hour > 23 || minute > 59 || second > 59) return null;
  if (!m[7]) return d;

  // With a zone the value is an exact moment, not local time.
  const offset = /^z$/i.test(m[7]) ? 0 : Number(m[7][0] + "1") * (Number(m[7].slice(1, 3)) * 60 + Number(m[7].slice(-2)));
  return new Date(Date.UTC(year, month - 1, day, hour, minute, second) - offset * 60000);
}

// Counts calendar days, not 24-hour periods: 21:00 yesterday is "yesterday" at 07:00 today.
function ago(date, now = new Date()) {
  const d = parse(date);
  if (!d) return "not recorded";
  const dayNumber = (x) => Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) / 86400000;
  const days = dayNumber(now) - dayNumber(d);
  if (days < 0) return "in the future"; // a typo in the note
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 14) return days + " days ago";
  let months = (now.getFullYear() - d.getFullYear()) * 12 + now.getMonth() - d.getMonth();
  if (now.getDate() < d.getDate()) months--;
  if (months < 2) return Math.floor(days / 7) + " weeks ago";
  if (months < 12) return months + " months ago";
  return "over a year ago";
}

// ---------- frontmatter ----------

const OVERRIDE = "__recipeLastMadeOverride";

// The metadata cache can lag a moment behind a write, so a fresh write is remembered for a few
// seconds (the same approach as getScale in lib.js).
function remember(file, value) {
  const store = (globalThis[OVERRIDE] = globalThis[OVERRIDE] || {});
  store[file.path] = { v: value, t: Date.now() };
}

function getLastMade(app, file) {
  const store = (globalThis[OVERRIDE] = globalThis[OVERRIDE] || {});
  const o = store[file.path];
  if (o && Date.now() - o.t < 15000) return parse(o.v);
  if (o) delete store[file.path];
  return parse(app.metadataCache.getFileCache(file)?.frontmatter?.[KEY]);
}

// The old value is undefined when the recipe had no "last made" key, and null when it was blank.
async function markCooked(app, file, when = new Date()) {
  const value = stamp(when);
  let previous;
  await app.fileManager.processFrontMatter(file, (fm) => {
    previous = fm[KEY];
    fm[KEY] = value;
  });
  remember(file, value);
  return previous;
}

async function restore(app, file, previous) {
  await app.fileManager.processFrontMatter(file, (fm) => {
    if (previous === undefined) delete fm[KEY];
    else fm[KEY] = previous;
  });
  remember(file, previous);
}

return { stamp, parse, getLastMade, ago, markCooked, restore };
