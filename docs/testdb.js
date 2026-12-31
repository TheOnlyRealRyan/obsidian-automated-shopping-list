// A stand-in for Google Drive, used until DRIVE_URL is set in config.js.
// It keeps its own notes in this browser and answers the same requests as backend/Code.gs, so the site syncs with it
// exactly as it will with Drive. Nothing in here ever reaches the real vault.
import * as V from './vault.js';

export const TEST = 'test';
const KEY = 'testdb';
const NAMES = { ideas: 'Dinner ideas', history: 'Cooking History', kitchen: 'In the kitchen', people: 'Dinner People', weeks: 'Dinner Weeks', meals: 'Meals', foods: 'My Foods', goals: 'Macro Goals', mealplan: 'Meal Plan', prices: 'Grocery Prices', 'plan-abby': 'Dinner Plan Abby', 'weeks-abby': 'Dinner Weeks Abby', 'shop-abby': 'Shopping List Abby', 'kitchen-abby': 'In the kitchen Abby', 'history-abby': 'Cooking History Abby', 'meals-abby': 'Meals Abby', 'meals-micaela': 'Meals Micaela', 'goals-micaela': 'Macro Goals Micaela', 'goals-abby': 'Macro Goals Abby', 'plan-leandre': 'Dinner Plan Leandre', 'weeks-leandre': 'Dinner Weeks Leandre', 'shop-leandre': 'Shopping List Leandre', 'kitchen-leandre': 'In the kitchen Leandre', 'history-leandre': 'Cooking History Leandre', 'meals-leandre': 'Meals Leandre', 'goals-leandre': 'Macro Goals Leandre' }; // notes made when first needed
const OWN = ['recipe-abby', 'recipe-leandre']; // the recipes of who has their own
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
const write = (db) => localStorage.setItem(KEY, JSON.stringify(db));
const ver = (text) => { let a = 5381, b = 52711; for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31) ^ c; } return (a >>> 0).toString(36) + (b >>> 0).toString(36) + text.length; };
const find = (db, id) => db.notes.find((n) => n.id === id);

export const hasTest = () => !!read()?.notes;
export const clearTest = () => localStorage.removeItem(KEY);
export function fillTest({ files, images }) { write({ notes: files.map(({ id, name, kind, text }) => ({ id, name, kind, text })), images, made: {}, n: 0 }); }

export async function testPost(q) {
  const db = read();
  if (!db) return { error: 'key' };
  const out = (n) => ({ id: n.id, name: n.name, kind: n.kind, ver: ver(n.text) });
  if (q.action === 'guest') return { key: TEST };
  if (q.action === 'sync') return { kinds: ['plan', 'shop', ...Object.keys(NAMES), ...OWN], files: db.notes.filter((n) => !n.kind.startsWith('goals') || n.kind === (q.private === true ? 'goals' : q.private)).map((n) => { const f = out(n); return q.have?.[n.id] === f.ver ? f : { ...f, text: n.text }; }) };
  const picture = (name) => { const m = db.images?.[name]?.match(/^data:([^;]+);base64,(.*)$/); return m ? { type: m[1], data: m[2] } : { missing: true }; };
  if (q.action === 'image') return picture(q.name);
  if (q.action === 'images') return { images: Object.fromEntries(q.names.map((n) => [n, picture(n)])) };
  if (q.action === 'photo') { const name = `${V.cleanName(q.name)} ${++db.n}.jpg`; (db.images ??= {})[name] = 'data:image/jpeg;base64,' + q.data; write(db); return { name }; }
  if (q.action === 'trash') {
    const from = q.back ? 'trash' : 'notes', to = q.back ? 'notes' : 'trash', n = (db[from] ?? []).find((x) => x.id === q.id);
    if (!n) return { gone: true };
    db[from] = db[from].filter((x) => x !== n); (db[to] ??= []).push(n); write(db);
    return { done: true };
  }
  if (q.action === 'pdf') return { error: 'The test data cannot save to Drive.' };
  if (q.action === 'page') return { error: 'The test data cannot read web pages.' };
  if (q.action === 'rollover') {
    const pair = [q.weeks, q.plan];
    if (pair.some(f => ver(find(db, f.id).text) !== f.ver)) return { stale: true };
    for (const f of pair) find(db, f.id).text = f.text;
    write(db); return { done: true };
  }
  if (q.action === 'write') {
    const n = find(db, q.id);
    if (!n) return { gone: true };
    if (ver(n.text) !== q.ver) return { conflict: true, ver: ver(n.text), text: n.text };
    n.text = q.text; write(db);
    return { ver: ver(n.text) };
  }
  if (q.action === 'create' && NAMES[q.kind]) {
    let n = db.notes.find((x) => x.kind === q.kind);
    if (!n) { n = { id: 't' + ++db.n, name: NAMES[q.kind], kind: q.kind, text: q.text }; db.notes.push(n); write(db); }
    return { id: n.id, name: n.name, ver: ver(n.text), text: n.text };
  }
  if (q.action === 'create') {
    if (db.made[q.once]) return db.made[q.once];
    const kind = OWN.includes(q.kind) ? q.kind : 'recipe', taken = new Set(db.notes.filter((n) => n.kind === kind).map((n) => V.norm(n.name)));
    let name = V.cleanName(q.name);
    for (let i = 2; taken.has(V.norm(name)); i++) name = V.cleanName(q.name) + ' ' + i;
    const note = { id: 't' + ++db.n, name, kind, text: q.text };
    db.notes.push(note);
    const r = { id: note.id, name, ver: ver(note.text) };
    db.made[q.once] = r; write(db);
    return r;
  }
  return { error: 'unknown request' };
}

// Changes the test notes behind the site's back, the way an edit in Obsidian would. Returns what it did.
export function editAsObsidian() {
  const db = read(), plan = db.notes.find((n) => n.kind === 'plan'), days = V.readPlan(plan.text) ?? [];
  const planned = new Set(days.map((d) => V.norm(d.name)));
  const pool = db.notes.filter((n) => n.kind === 'recipe' && !planned.has(V.norm(n.name)) && !V.readRecipe('', n.text).types.some((t) => V.PARTS.includes(t)));
  const row = Math.max(0, days.findIndex((d) => !d.name)), pick = pool[Math.floor(Math.random() * pool.length)];
  plan.text = V.setPlan(plan.text, { row, day: days[row].day, from: days[row].name, to: pick.name, link: true }).text;
  write(db);
  return { day: days[row].day, name: pick.name };
}
