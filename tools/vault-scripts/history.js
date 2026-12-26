// Cooking history: every date a recipe was cooked
// Location: Dev/Scripts/recipe-lib/history.js
//
// Not a Dataview view. The dinner planner loads this file and calls it like a module:
//   const history = new Function(await app.vault.adapter.read("Dev/Scripts/recipe-lib/history.js"))();
//
// The history is the table in Personal/Food/Lists/Cooking History.md, one row per time a recipe was cooked:
//   | Cooked           | Recipe      |
//   | ---------------- | ----------- |
//   | 2026-12-26 18:30 | [[Lasagna]] |
// The recipe itself keeps only the latest date, in "last made" (see cooked.js). The table can be edited by
// hand: rows may be in any order, and the time may be left out. The recipe website uses this same file.
//
// Text in, text out:
//   read(text)                          -> [{ name, day: "2026-12-26", time: "18:30" or "" }], oldest first
//   add(text, { name, at, was, link })  adds a row. `was` is the old "last made": it gets a row too if its day has none
//   remove(text, { name, at })          takes out the one row with that date and time
//   split(value)                        -> { day, time } of a "last made" value, or null for none and for the stand-in
// In the vault:
//   log(app, file, when, was)           adds a row, and makes the note if it is missing
//   unlog(app, file, when)              takes the row out again

const PATH = "Personal/Food/Lists/Cooking History.md";
const HEAD = "| Cooked | Recipe |";
const EMPTY = "# Cooking History\n\nEvery time a recipe was cooked. The dinner planner and the recipe website add a row here before they change \"last made\" in the recipe. Rows can be added or changed by hand.\n\n" + HEAD + "\n| --- | --- |\n";

// Recipes were first filled in with this date. It says nothing about when they were cooked.
const STAND_IN = "2026-01-01T00:00:00";

const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

function split(value) {
  if (Array.isArray(value)) value = value[value.length - 1];
  const s = String(value ?? "").trim();
  if (s.replace(" ", "T") === STAND_IN) return null;
  const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2}))?/);
  if (!m) return null;
  const [year, month, day] = m.slice(1, 4).map(Number), d = new Date(year, month - 1, day);
  if (d.getMonth() !== month - 1 || d.getDate() !== day) return null; // 30 February
  const two = (n) => String(n).padStart(2, "0");
  return { day: m[1] + "-" + two(month) + "-" + two(day), time: m[4] ? two(m[4]) + ":" + m[5] : "" };
}

// The table with a "Cooked" and a "Recipe" column: { cooked, recipe, end, rows: [{ line, name, day, time }] } or null
function find(lines) {
  const cells = (l) => (/^\s*\|/.test(l ?? "") ? l.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "").split(/(?<!\\)\|/).map((c) => c.trim()) : null);
  for (let i = 0; i < lines.length; i++) {
    const head = cells(lines[i]), rule = cells(lines[i + 1]);
    if (!head || !rule || !rule.every((c) => /^:?-+:?$/.test(c))) continue;
    const cooked = head.findIndex((c) => same(c, "Cooked")), recipe = head.findIndex((c) => same(c, "Recipe"));
    if (cooked < 0 || recipe < 0) continue;
    const rows = [];
    let end = i + 2;
    for (let c; (c = cells(lines[end])); end++) {
      const at = split(c[cooked]), cell = c[recipe] ?? "";
      const name = cell.match(/\[\[([^\]|\\#]+)/)?.[1].trim().split("/").pop() ?? cell;
      if (at && name) rows.push({ line: end, name, ...at });
    }
    return { cooked, recipe, width: head.length, end, rows };
  }
  return null;
}

function read(text) {
  const key = (r) => r.day + " " + r.time;
  return (find(text.split(/\r?\n/))?.rows ?? []).map(({ name, day, time }) => ({ name, day, time })).sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
}

function add(text, { name, at, was, link }) {
  const now = split(at);
  if (!now) return text;
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  if (!text.trim()) text = EMPTY;
  let lines = text.split(/\r?\n/);
  if (!find(lines)) { // the note has no table yet, or lost it
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    lines.push("", HEAD, "| --- | --- |", "");
  }
  const table = find(lines), mine = table.rows.filter((r) => same(r.name, name)), before = split(was), put = [];
  const row = (d) => {
    const c = Array(table.width).fill("");
    c[table.cooked] = (d.day + " " + d.time).trim();
    c[table.recipe] = link ?? "[[" + name + "]]";
    return "| " + c.join(" | ") + " |";
  };
  if (before && before.day !== now.day && !mine.some((r) => r.day === before.day)) put.push(row(before));
  if (!mine.some((r) => r.day === now.day && r.time === now.time)) put.push(row(now));
  if (!put.length) return text;
  lines.splice(table.end, 0, ...put);
  return lines.join(eol);
}

function remove(text, { name, at }) {
  const eol = text.includes("\r\n") ? "\r\n" : "\n", lines = text.split(/\r?\n/), now = split(at);
  const row = now && find(lines)?.rows.find((r) => same(r.name, name) && r.day === now.day && r.time === now.time);
  if (!row) return text;
  lines.splice(row.line, 1);
  return lines.join(eol);
}

// ---------- in the vault ----------

const stamp = (d) => {
  const two = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()) + "T" + two(d.getHours()) + ":" + two(d.getMinutes());
};

async function log(app, file, when, was) {
  let note = app.vault.getAbstractFileByPath(PATH);
  if (!note) note = await app.vault.create(PATH, EMPTY);
  const twins = app.vault.getMarkdownFiles().filter((f) => f.basename === file.basename).length > 1;
  const link = twins ? "[[" + file.path.replace(/\.md$/, "") + "\\|" + file.basename + "]]" : undefined;
  await app.vault.process(note, (text) => add(text, { name: file.basename, at: stamp(when), was, link }));
}

async function unlog(app, file, when) {
  const note = app.vault.getAbstractFileByPath(PATH);
  if (note) await app.vault.process(note, (text) => remove(text, { name: file.basename, at: stamp(when) }));
}

return { PATH, EMPTY, split, read, add, remove, log, unlog };
