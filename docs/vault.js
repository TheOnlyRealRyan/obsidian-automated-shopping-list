// Reads and edits the vault's Markdown. Pure text in, text out: no network, no page.
// Every edit replaces only the lines it is about, so the rest of a note stays exactly as Obsidian has it.

const lines = (text) => text.split(/\r?\n/);
const eolOf = (text) => (text.includes('\r\n') ? '\r\n' : '\n');
export const norm = (s) => String(s ?? '').trim().toLowerCase();

// Names that Obsidian and Windows both accept
export const cleanName = (s) => String(s ?? '').replace(/[\\/:*?"<>|#^[\]]/g, '').replace(/\s+/g, ' ').trim().replace(/\.+$/, '');

// ---------- properties (frontmatter) ----------

function unquote(v) {
  v = v.trim();
  if (/^".*"$/.test(v)) { try { return JSON.parse(v); } catch { return v.slice(1, -1); } }
  if (/^'.*'$/.test(v)) return v.slice(1, -1).replace(/''/g, "'");
  return v;
}

function quote(v) {
  const s = String(v).replace(/[\r\n]+/g, ' ').trim();
  const risky = /^[\s\-?:,[\]{}#&*!|>'"%@`]/.test(s) || /:(\s|$)|\s#/.test(s) || /^(true|false|yes|no|null|~)$/i.test(s);
  return risky ? JSON.stringify(s) : s;
}

function block(all) { // the property lines: [first, end) or null
  if (all[0]?.trim() !== '---') return null;
  const end = all.findIndex((l, i) => i > 0 && l.trim() === '---');
  return end > 0 ? [1, end] : null;
}

function findKey(all, key) { // [first, end) of one property, its indented or "- " lines included
  const b = block(all);
  if (!b) return null;
  for (let i = b[0]; i < b[1]; i++) {
    const m = all[i].match(/^(?:"([^"]+)"|'([^']+)'|([^\s:#-][^:]*)):(?:\s|$)/);
    if (!m || norm(m[1] ?? m[2] ?? m[3]) !== norm(key)) continue;
    let j = i + 1;
    while (j < b[1] && /^(\s+\S|-\s|\s*$)/.test(all[j])) j++;
    return [i, j];
  }
  return null;
}

export function getProp(text, key) { // a string, a list of strings, or '' when empty or missing
  const all = lines(text), at = findKey(all, key);
  if (!at) return '';
  const first = all[at[0]].slice(all[at[0]].indexOf(':') + 1).trim();
  if (/^\[.*\]$/.test(first)) return first.slice(1, -1).split(',').map(unquote).filter(Boolean);
  if (first) return unquote(first);
  const items = all.slice(at[0] + 1, at[1]).map((l) => l.match(/^\s*-\s+(.*)$/)).filter(Boolean).map((m) => unquote(m[1]));
  return items.length ? items : '';
}

export function setProp(text, key, value) { // undefined removes the property, '' leaves it blank
  let all = lines(text);
  const eol = eolOf(text);
  if (!block(all)) all = ['---', '---', ...all];
  const at = findKey(all, key);
  const out = value === undefined ? [] : Array.isArray(value)
    ? [key + ':', ...value.map((v) => '  - ' + quote(v))]
    : [value === '' || value === null ? key + ':' : key + ': ' + quote(value)];
  if (at) all.splice(at[0], at[1] - at[0], ...out);
  else all.splice(block(all)[1], 0, ...out);
  return all.join(eol);
}

const asList = (v) => (Array.isArray(v) ? v : String(v || '').split(/[\s,]+/)).map((t) => t.replace(/^#+/, '')).filter(Boolean);

// ---------- the parts of a recipe note ----------

const isHead = (l) => /^#{1,6}\s/.test(l);
const HEAD = { ingredients: /^#{1,6}\s*ingredients\s*:?\s*$/i, directions: /^#{1,6}\s*directions\s*:?\s*$/i };

function section(all, re) { // [first, end) of the lines under a heading, up to the next heading or ---
  let fence = false, start = -1;
  const from = block(all)?.[1] ?? -1;
  for (let i = from + 1; i < all.length; i++) {
    if (/^\s*(```|~~~)/.test(all[i])) fence = !fence;
    if (fence) continue;
    if (start < 0) { if (re.test(all[i].trim())) start = i + 1; }
    else if (isHead(all[i]) || /^---\s*$/.test(all[i])) return [start, i];
  }
  return start < 0 ? null : [start, all.length];
}

function notesAt(all) { // the quote that starts with "Notes:"
  const i = all.findIndex((l) => /^\s*>\s*Notes:/i.test(l));
  if (i < 0) return null;
  let j = i + 1;
  while (j < all.length && /^\s*>/.test(all[j])) j++;
  return [i, j];
}

function ingredientsAt(all) { // the lines inside the "Base recipe" callout, or the plain list under the heading
  const s = section(all, HEAD.ingredients);
  if (!s) return null;
  for (let i = s[0]; i < s[1]; i++) {
    if (!/^>\s*\[![\w-]+\]/.test(all[i])) continue;
    let j = i + 1;
    while (j < s[1] && /^>/.test(all[j])) j++;
    return { at: [i + 1, j], mark: '> ' };
  }
  let a = s[0], fence = false;
  for (let i = s[0]; i < s[1]; i++) if (/^\s*```/.test(all[i])) { fence = !fence; if (!fence) a = i + 1; }
  return { at: [a, s[1]], mark: '' };
}

const trimBlank = (list) => {
  const l = [...list];
  while (l.length && !l[0].trim()) l.shift();
  while (l.length && !l.at(-1).trim()) l.pop();
  return l;
};

// Ingredients as they are typed in the form: one per line, "# Marinade" starts a group
function readIngredients(all) {
  const f = ingredientsAt(all);
  if (!f) return '';
  return trimBlank(all.slice(...f.at).map((l) => {
    const t = l.replace(/^>\s?/, '');
    if (isHead(t)) return t.replace(/^#+\s*/, '# ');
    return t.replace(/^\s*[-*+]\s*(.*)$/, '$1').trimEnd();
  })).join('\n');
}

function writeIngredients(typed, mark) {
  const out = lines(typed).map((l) => l.trim()).filter(Boolean)
    .map((l) => mark + (/^#/.test(l) ? '#### ' + l.replace(/^#+\s*/, '') : '- ' + l.replace(/^[-*+]\s+/, '')));
  return out.length ? out : [mark + '- '];
}

// Directions: one step per line; the numbers are put back on saving
function readSteps(all) {
  const s = section(all, HEAD.directions);
  if (!s) return '';
  return trimBlank(all.slice(...s)).map((l) => l.replace(/^\d+[.)]\s*/, '').trimEnd()).join('\n');
}

function writeSteps(typed) {
  const steps = lines(typed).map((l) => l.trim().replace(/^\d+[.)]\s+/, '')).filter(Boolean);
  return ['', ...(steps.length ? steps.map((l, i) => i + 1 + '. ' + l) : ['1. ']), ''];
}

export const SEASONS = ['summer', 'winter'];
export const TYPES = ['chicken', 'beef', 'lamb', 'pork', 'seafood', 'meatless', 'dessert', 'side', 'spice'];

export function readRecipe(name, text) {
  const all = lines(text);
  const n = notesAt(all), one = (k) => { const v = getProp(text, k); return Array.isArray(v) ? v.join(', ') : v; };
  const body = all.slice((block(all)?.[1] ?? -1) + 1);
  const tags = asList(getProp(text, 'tags'));
  const has = (list) => list.filter((t) => tags.some((x) => norm(x) === t));
  const extra = [];
  for (const [title, re] of [['Intro', /^#+\s*intro\s*:?\s*$/i], ['Original', /^#+\s*original\s*:?\s*$/i], ['To finish', /^#+\s*finish\s*:?\s*$/i]]) {
    const s = section(all, re), t = s && trimBlank(all.slice(...s)).join('\n');
    if (t) extra.push({ title, text: t });
  }
  return {
    name, tags, extra,
    season: has(SEASONS), types: has(TYPES),
    source: one('source'), cuisine: one('cuisine'), servings: one('servings'), time: one('cook time'),
    made: one('last made'), scale: Number(one('scale')) > 0 ? Number(one('scale')) : 1,
    notes: n ? trimBlank(all.slice(...n).map((l) => l.replace(/^\s*>\s?/, '').replace(/^Notes:\s*/i, '').trimEnd())).join('\n') : '',
    ingredients: readIngredients(all), directions: readSteps(all),
    image: body.map((l) => l.match(/!\[\[([^\]|]+\.(?:png|jpe?g|webp|gif))/i)?.[1]).find(Boolean) || '',
  };
}

// Applies only the fields given, and among those only the ones that differ from the note
export function editRecipe(text, fields) {
  const eol = eolOf(text), now = readRecipe('', text);
  const swap = (at, put) => { const all = lines(text); all.splice(at[0], at[1] - at[0], ...put); text = all.join(eol); };
  const differs = (k) => fields[k] !== undefined && String(fields[k]).trim() !== String(now[k]).trim();

  for (const [field, key] of [['source', 'source'], ['cuisine', 'cuisine'], ['servings', 'servings'], ['time', 'cook time']])
    if (differs(field)) text = setProp(text, key, String(fields[field]).trim());

  if (fields.season || fields.types) {
    const season = fields.season ?? now.season, types = fields.types ?? now.types;
    const known = [...SEASONS, ...TYPES], want = [...season, ...types];
    const kept = now.tags.filter((t) => !known.includes(norm(t)) || want.includes(norm(t)));
    const next = [...kept, ...want.filter((t) => !kept.some((k) => norm(k) === t))];
    if (!next.some((t) => norm(t) === 'recipe')) next.unshift('recipe');
    if (next.join() !== now.tags.join()) text = setProp(text, 'tags', next);
  }

  if (differs('notes')) {
    const all = lines(text), at = notesAt(all);
    const typed = trimBlank(lines(fields.notes));
    const put = [' >Notes: ' + (typed[0] ?? ''), ...typed.slice(1).map((l) => ' >' + l)];
    if (at) swap(at, put);
    else { const s = section(all, HEAD.ingredients); if (s) swap([s[0] - 1, s[0] - 1], [...put, '']); }
  }
  if (differs('ingredients')) {
    const f = ingredientsAt(lines(text));
    if (!f) throw new Error('this note has no Ingredients heading');
    const put = writeIngredients(fields.ingredients, f.mark);
    swap(f.at, f.mark ? put : ['', ...put, '']);
  }
  if (differs('directions')) {
    const s = section(lines(text), HEAD.directions);
    if (!s) throw new Error('this note has no Directions heading');
    swap(s, writeSteps(fields.directions));
  }
  return text;
}

// The vault's own Media/Templates/Template-Recipe.md
export const TEMPLATE = `---
aliases:
source:
tags:
  - recipe
cost:
cuisine:
servings:
cook time:
last made:
---
insert image
### Recipe Name 

 >Notes: 

### Ingredients
\`\`\`dataviewjs
await dv.view("Dev/Scripts/recipe-scaler");
\`\`\`
> [!info]- Base recipe (1x) - edit quantities here
> - 

---
#### Intro:

---
#### Directions

1. 

#### FINISH:

`;

export const newRecipe = (name, fields) => editRecipe(TEMPLATE.replace(/^### Recipe Name.*$/m, () => '### ' + name), fields);

// ---------- the Dinner Plan table (same rules as Dev/Scripts/dinner-planner.js) ----------

function parseRow(line) {
  const idx = line.indexOf('|');
  if (idx === -1 || !/^[\s>]*$/.test(line.slice(0, idx))) return null;
  const body = line.slice(idx).trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '');
  return { prefix: line.slice(0, idx), cells: body.split(/(?<!\\)\|/).map((c) => c.trim()) };
}

function planTable(all) {
  let fence = false;
  for (let i = 0; i < all.length; i++) {
    if (/^[\s>]*(```|~~~)/.test(all[i])) { fence = !fence; continue; }
    if (fence || !parseRow(all[i])) continue;
    const rows = [];
    let j = i;
    for (let r; j < all.length && (r = parseRow(all[j])); j++) rows.push({ line: j, ...r });
    const col = rows[0].cells.findIndex((c) => norm(c) === 'dinner');
    if (col >= 0 && rows.length > 1 && rows[1].cells.every((c) => /^:?-{2,}:?$/.test(c))) return { rows, col };
    i = j - 1;
  }
  return null;
}

function rebuild({ rows }) {
  const [header, delim, ...body] = rows;
  const ncol = Math.max(header.cells.length, ...body.map((r) => r.cells.length));
  const grid = [header, ...body].map((r) => Array.from({ length: ncol }, (_, c) => r.cells[c] ?? ''));
  const width = Array.from({ length: ncol }, (_, c) => Math.max(3, ...grid.map((r) => r[c].length)));
  const row = (cells) => header.prefix + '| ' + cells.map((s, c) => s.padEnd(width[c])).join(' | ') + ' |';
  const rule = Array.from({ length: ncol }, (_, c) => {
    const a = delim.cells[c] ?? '---', l = a.startsWith(':'), r = a.endsWith(':');
    return (l ? ':' : '') + '-'.repeat(width[c] - l - r) + (r ? ':' : '');
  });
  return [row(grid[0]), row(rule), ...grid.slice(1).map(row)];
}

// What a cell stands for: "[[Food/Recipes/Lasagna\|Ours]]" and "Lasagna" are both "Lasagna"
const cellName = (cell) => cell.match(/\[\[([^\]|\\#]+)/)?.[1].trim().split('/').pop() ?? cell.trim();

export function readPlan(text) { // [{ day, name }] or null when the table is missing
  const t = planTable(lines(text));
  return t && t.rows.slice(2).map((r) => ({ day: r.cells[0] ?? '', name: cellName(r.cells[t.col] ?? '') }));
}

// Returns { text } or { refused: what the day holds now }. A day is written only if it still holds `from`.
export function setPlan(text, { row, day, from, to, link }) {
  const all = lines(text), t = planTable(all), r = t?.rows.slice(2)[row];
  if (!r || (r.cells[0] ?? '') !== day) return { refused: '' };
  while (r.cells.length <= t.col) r.cells.push('');
  const now = cellName(r.cells[t.col]);
  if (norm(now) === norm(to)) return { text };
  if (norm(now) !== norm(from)) return { refused: now };
  const name = to.replace(/[|\r\n]/g, ' ').trim();
  r.cells[t.col] = name && link ? '[[' + name + ']]' : name;
  all.splice(t.rows[0].line, t.rows.length, ...rebuild(t));
  return { text: all.join(eolOf(text)) };
}

// ---------- ticks in the Master Shopping List (same callout as Dev/Scripts/shopping-planner) ----------

const TICKS = '> [!info]- Shopping state (ticked = already have; managed by the shopping list)';
const TICKS_RE = /^>\s*\[!info\]-\s*Shopping state/i;

function ticksAt(all) {
  const i = all.findIndex((l) => TICKS_RE.test(l));
  if (i < 0) return null;
  let j = i + 1;
  while (j < all.length && /^>/.test(all[j])) j++;
  return [i, j];
}

export function readTicks(text) {
  const all = lines(text), at = ticksAt(all);
  return new Set(at ? all.slice(...at).map((l) => l.match(/^>\s*[-*]\s+(.+)$/)?.[1].trim().toLowerCase()).filter(Boolean) : []);
}

export function writeTicks(text, change) {
  const all = lines(text), set = readTicks(text), at = ticksAt(all);
  change(set);
  const put = [TICKS, ...[...set].sort().map((k) => '> - ' + k)];
  if (at) all.splice(at[0], at[1] - at[0], ...put);
  else { while (all.length && !all.at(-1).trim()) all.pop(); all.push('', ...put, ''); }
  return all.join(eolOf(text));
}
