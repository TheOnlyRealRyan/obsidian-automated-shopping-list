// Reads and edits the vault's Markdown. Pure text in, text out: no network, no page.
// Every edit replaces only the lines it is about, so the rest of a note stays exactly as Obsidian has it.

export const lines = (text) => text.split(/\r?\n/);
export const eolOf = (text) => (text.includes('\r\n') ? '\r\n' : '\n');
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
export const TYPES = ['chicken', 'beef', 'lamb', 'pork', 'seafood', 'vegetarian', 'dessert', 'side', 'spice', 'drink'];
export const PARTS = ['dessert', 'side', 'spice', 'drink']; // not a dinner on their own, so never suggested as one
export const ANY_SEASON = ['side', 'spice', 'drink']; // fine without a season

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
    made: one('last made'), from: one('shared by'), cooked: /^(?:yes|no|true|false)$/i.test(one('cooked') || '') ? one('cooked') : '', scale: Number(one('scale')) > 0 ? Number(one('scale')) : 1, sized: Number(one('scale')) > 0,
    notes: n ? trimBlank(all.slice(...n).map((l) => l.replace(/^\s*>\s?/, '').replace(/^Notes:\s*/i, '').trimEnd())).join('\n') : '',
    ingredients: readIngredients(all), directions: readSteps(all),
    image: body.map((l) => l.match(/!\[\[([^\]|]+\.(?:png|jpe?g|webp|gif))/i)?.[1]).find(Boolean) || '',
  };
}

// Links another picture in place of the first one, or where the template says "insert image". No name takes the picture out
export function setImage(text, file) {
  const all = lines(text), from = (block(all)?.[1] ?? -1) + 1, put = file ? `![[${file}]]` : 'insert image';
  const PIC = /!\[\[[^\]|]+\.(?:png|jpe?g|webp|gif)(\|[^\]]*)?\]\]/i;
  let i = all.findIndex((l, n) => n >= from && PIC.test(l));
  if (i >= 0) all[i] = all[i].replace(PIC, (_, size) => (file ? `![[${file}${size ?? ''}]]` : put));
  else if (!file) return text;
  else if ((i = all.findIndex((l, n) => n >= from && /^\s*insert image\s*$/i.test(l))) >= 0) all[i] = put;
  else all.splice(from, 0, put);
  return all.join(eolOf(text));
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

export const planTable = (all) => tableWith(all, 'dinner');
export function tableWith(all, column) { // the first table that has this column: { rows: [{ line, prefix, cells }], col } or null
  let fence = false;
  for (let i = 0; i < all.length; i++) {
    if (/^[\s>]*(```|~~~)/.test(all[i])) { fence = !fence; continue; }
    if (fence || !parseRow(all[i])) continue;
    const rows = [];
    let j = i;
    for (let r; j < all.length && (r = parseRow(all[j])); j++) rows.push({ line: j, ...r });
    const col = rows[0].cells.findIndex((c) => norm(c) === column);
    if (col >= 0 && rows.length > 1 && rows[1].cells.every((c) => /^:?-{2,}:?$/.test(c))) return { rows, col };
    i = j - 1;
  }
  return null;
}

export function rebuild({ rows }) {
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
export const cellName = (cell) => cell.match(/\[\[([^\]|\\#]+)/)?.[1].trim().split('/').pop() ?? cell.trim();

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

// Another week: the table gets new rows. `was` is what it held when that was decided, and a dinner that was put
// in since then, in Obsidian or by another device, stays on its weekday
export function setWeek(text, { rows, was }) {
  const all = lines(text), t = planTable(all), cells = new Map(rows.map((r) => [norm(r.day), r.name && r.link ? '[[' + r.name + ']]' : r.name.replace(/[|\r\n]/g, ' ').trim()]));
  if (!t) return { refused: '' };
  t.rows.slice(2).forEach((r, i) => {
    const day = r.cells[0] ?? '', cell = r.cells[t.col] ?? '', same = was[i]?.day === day && norm(was[i].name) === norm(cellName(cell));
    if (!same && cell && cells.has(norm(day))) cells.set(norm(day), cell);
  });
  const { line } = t.rows[0], count = t.rows.length, blank = t.rows[0].cells.map(() => '');
  t.rows = [t.rows[0], t.rows[1], ...rows.map((r) => ({ cells: blank.map((c, i) => (i === t.col ? cells.get(norm(r.day)) : i ? c : r.day)) }))];
  all.splice(line, count, ...rebuild(t));
  return { text: all.join(eolOf(text)) };
}

// Two days trade places, cell for cell, so an alias or a link to a heading moves along. Both or neither.
export function swapPlan(text, { row, day, from, row2, day2, to }) {
  const all = lines(text), t = planTable(all), rows = t?.rows.slice(2) ?? [], a = rows[row], b = rows[row2];
  if (!a || !b || a === b || (a.cells[0] ?? '') !== day || (b.cells[0] ?? '') !== day2) return { refused: true };
  for (const r of [a, b]) while (r.cells.length <= t.col) r.cells.push('');
  const now = [a, b].map((r) => norm(cellName(r.cells[t.col])));
  if (now[0] === norm(to) && now[1] === norm(from)) return { text }; // already done
  if (now[0] !== norm(from) || now[1] !== norm(to)) return { refused: true };
  [a.cells[t.col], b.cells[t.col]] = [b.cells[t.col], a.cells[t.col]];
  all.splice(t.rows[0].line, t.rows.length, ...rebuild(t));
  return { text: all.join(eolOf(text)) };
}

// ---------- tags ----------

export const FAVOURITE = 'favourite';
const OWN = ['recipe', FAVOURITE, ...SEASONS, ...TYPES]; // the tags that have a place of their own on the site
export const ownTags = (tags) => tags.filter((t) => !OWN.includes(norm(t)));

// What Obsidian accepts as a tag: letters, digits, _ - and / for a tag inside a tag, and not only digits
export function cleanTag(s) {
  const t = String(s ?? '').trim().replace(/^#+/, '').replace(/\s+/g, '-').replace(/[^\p{L}\p{M}\p{N}_/-]/gu, '')
    .replace(/-{2,}/g, '-').replace(/\/{2,}/g, '/').replace(/^[-/]+|[-/]+$/g, '');
  return /^[\d/]*$/.test(t) ? '' : t;
}

export function setTag(text, tag, on) { // every other tag stays, in its order
  const tags = asList(getProp(text, 'tags')), has = tags.some((t) => norm(t) === norm(tag));
  if (has === on) return text;
  return setProp(text, 'tags', on ? [...tags, tag] : tags.filter((t) => norm(t) !== norm(tag)));
}

// ---------- the ideas in the note "Dinner ideas" ----------

export const IDEAS = '# Dinner ideas\n\n## To try\n';
const TO_TRY = /^#{1,6}\s*to try\s*:?\s*$/i;
const BULLET = /^(\s*)[-*+]\s+(?:\[(.)\]\s+)?(.*\S)\s*$/;

function ideasAt(all) { // one entry per top bullet, with the lines indented under it
  const s = section(all, TO_TRY), out = [];
  if (!s) return null;
  for (let i = s[0]; i < s[1]; i++) {
    const m = all[i].match(BULLET);
    if (!m) continue;
    const start = i;
    while (i + 1 < s[1] && /^\s+\S/.test(all[i + 1]) && all[i + 1].match(/^\s*/)[0].length > m[1].length) i++;
    out.push({ at: [start, i + 1], done: !!m[2]?.trim(), text: [m[3], ...all.slice(start + 1, i + 1)].join('\n') });
  }
  return { s, list: out };
}

// An idea is a dish, perhaps with a note or a link: "Ramen: https://...", "[Ramen](https://...)" or "[[Ramen]] for winter"
function readIdea(text) {
  const first = text.split('\n')[0], link = text.match(/https?:\/\/[^\s<>)\]]+/)?.[0] ?? '';
  const md = first.match(/^\[([^\]]+)\]\([^)]*\)\s*(.*)$/), wiki = first.match(/^\[\[([^\]|#]+)[^\]]*\]\]\s*(.*)$/);
  const [, name, rest] = md ?? wiki ?? first.match(/^(.+?)(?::\s+| - |\s+(?=\(|https?:))(.*)$/) ?? [null, first, ''];
  const more = [rest, ...text.split('\n').slice(1).map((l) => l.trim().replace(/^[-*+]\s+/, ''))].join('\n');
  const note = more.replace(link, '').replace(/\[([^\]]*)\]\(\s*\)/g, '$1').replace(/^[\s:,-]+|\(\s*\)/g, '').trim();
  return { text, name: name.replace(/[*_`]{2,}/g, '').trim(), note, link };
}

export const readIdeas = (text) => (ideasAt(lines(text))?.list ?? []).filter((x) => !x.done).map((x) => readIdea(x.text));
export const writeIdea = (name, note) => [name, note].map((s) => String(s ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean).join(': ');

export function setIdea(text, { idea, on, at }) { // adds or removes one bullet; `at` puts a removed one back in its place
  const all = lines(text), eol = eolOf(text), found = ideasAt(all);
  const same = found?.list.find((x) => norm(x.text) === norm(idea));
  if (!!same === on) return text;
  if (!on) { all.splice(same.at[0], same.at[1] - same.at[0]); return all.join(eol); }
  const put = idea.split('\n').map((l, i) => (i ? l : '- ' + l));
  if (!found) {
    while (all.length && !all.at(-1).trim()) all.pop();
    all.push(...(all.length ? [''] : []), '## To try', '', ...put, '');
    return all.join(eol);
  }
  const { s, list } = found, next = list[at];
  if (next) all.splice(next.at[0], 0, ...put);
  else if (list.length) all.splice(list.at(-1).at[1], 0, ...put);
  else { // an empty section: after what it says, with one blank line on either side
    let end = s[1];
    while (end > s[0] && !all[end - 1].trim()) end--;
    all.splice(end, s[1] - end, '', ...put, '');
  }
  return all.join(eol);
}

// ---------- the ingredients at home, in the note "In the kitchen" ----------

export const KITCHEN = '# In the kitchen\n';

export const readKitchen = (text) => [...new Map(lines(text).map((l) => l.match(BULLET)?.[3]).filter(Boolean).map((n) => [norm(n), n])).values()];

export function setKitchen(text, { item, on }) { // adds or removes one bullet
  const all = lines(text), same = (l) => norm(l.match(BULLET)?.[3]) === norm(item);
  if (all.some(same) === on) return text;
  if (!on) return all.filter((l) => !same(l)).join(eolOf(text));
  let at = all.findLastIndex((l) => BULLET.test(l)) + 1;
  if (at) all.splice(at, 0, '- ' + item);
  else { while (all.length && !all.at(-1).trim()) all.pop(); all.push(...(all.length ? [''] : []), '- ' + item, ''); }
  return all.join(eolOf(text));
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
