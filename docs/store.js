// Keeps the browser's copy of the vault in step with Google Drive.
//
// base  what Drive held when it was last read
// ops   changes made here that Drive does not have yet
// What the page shows is always base with ops applied. Saving means applying the ops to the newest
// version of the note, so an edit made in Obsidian in the meantime is kept.
import * as V from './vault.js';
import { history } from './vault-scripts.js';
import * as P from './people.js';
import { shopOps } from './shop.js';
import { kitchenOps } from './useby.js';
import { setCook } from './cooks.js';
import { WEEKS, applyWeeks, isDate } from './dates.js';
import { MEAL_NOTE, setLine, setMeal, swapMeals } from './mealnote.js';
import { FOOD_NOTE, setFood } from './foodnote.js';
import { PRICE_NOTE, setPrice } from './pricenote.js';
import { setPack } from './packs.js';
import { setNames } from './slipnames.js';
import { GOALS, setGoal } from './goalnote.js';
import { setSaved } from './savednote.js';
import { MEAL_PLAN, setSlot } from './mealplan.js';

const KEY = 'recipes', CHECKED = 'recipes:checked';

// The server omits unchanged bodies. Check both the displayed and persisted copies
// so another tab's edits, permission changes or a rename still take the normal path.
function unchanged(s, files, kinds) {
  if (!s.synced || s.ops.length || s.kinds?.length !== kinds.length ||
      !kinds.every((k, i) => k === s.kinds[i])) return false;
  const ids = new Set(Object.keys(s.files));
  return ids.size === files.length && files.every((f) => {
    const old = s.files[f.id];
    return ids.delete(f.id) && f.text == null && f.ver && old.ver === f.ver &&
      old.name === f.name && old.kind === f.kind && typeof old.text === 'string';
  });
}
const empty = () => ({ url: '', key: '', files: {}, ops: [], synced: 0 });
// Ryan and Micaela share one book of recipes, "recipe". Abby and Leandre each have their own, such as "recipe-abby", in which the same
// name can be another version. The rest of the site asks for "recipe/lasagna" and gets the one of whoever uses the device, see mine()
const isRecipe = (doc) => /^recipe(-\w+)?\//.test(doc), bookIn = (doc) => doc.slice(0, doc.indexOf('/')), nameIn = (doc) => doc.slice(doc.indexOf('/') + 1);
export const bookOf = (who) => (P.PLANNERS[who] ? 'recipe-' + P.PLANNERS[who] : 'recipe');
const books = () => [...new Set(P.MEMBERS.map(bookOf))]; // grows when someone signs up
export const docOf = (f) => (books().includes(f.kind) ? f.kind + '/' + V.norm(f.name) : f.kind);
export const recipeDoc = (name) => 'recipe/' + V.norm(name);
// Someone with a plan of their own has their own copy of these notes, such as "Dinner Plan Abby" with the kind "plan-abby".
// The rest of the site asks for "plan" and gets the right one
const OWN = ['plan', 'weeks', 'shop', 'kitchen', 'history', 'meals'];
const base = (doc) => (isRecipe(doc) ? doc : doc.split('-')[0]);
const PLAN = '# Dinner Plan\n\n| Day | Dinner |\n| --- | --- |\n| Mon |  |\n| Tue |  |\n| Wed |  |\n| Thu |  |\n| Fri |  |\n| Sat |  |\n| Sun |  |\n';
// What someone ate and aims for is their own: Ryan's is in Meals and Macro Goals, and the others have notes such as "Meals Micaela".
// Abby's and Leandre's Meals notes are theirs alone already, see OWN
export const logOf = (who) => (who === 'Micaela' ? 'meals-micaela' : 'meals');
export const goalsOf = (who) => (who && who !== P.OWNER ? 'goals-' + (P.PLANNERS[who] ?? who.toLowerCase()) : 'goals');
const PORTIONS = 'portions of ';
const STARTS = { ideas: V.IDEAS, history: history.EMPTY, kitchen: V.KITCHEN, people: P.PEOPLE, weeks: WEEKS, meals: MEAL_NOTE, foods: FOOD_NOTE, goals: GOALS, mealplan: MEAL_PLAN, prices: PRICE_NOTE };
const startOf = (doc) => STARTS[doc] ?? (isRecipe(doc) ? undefined : ['meals', 'goals'].includes(base(doc)) && doc.includes('-') ? STARTS[base(doc)].replace(/Ryan's/g, P.nameOf(doc.split('-')[1]) + "'s").replace('what Ryan had', `what ${P.nameOf(doc.split('-')[1])} had`) : { ...STARTS, plan: PLAN, shop: '# Shopping list\n' }[doc.split('-')[1] && base(doc)]); // notes the vault may not have yet, and what they start as
// An older backend/Code.gs does not know these notes. Changes to them wait, and nothing else waits for them
const held = (s, op) => (['history', 'kitchen', 'people', 'weeks', 'meals', 'foods', 'goals', 'mealplan', 'prices'].includes(op.doc) || base(op.doc) !== op.doc || (isRecipe(op.doc) && bookIn(op.doc) !== 'recipe')) && !s.kinds?.includes(isRecipe(op.doc) ? bookIn(op.doc) : op.doc);
const newId = () => crypto.randomUUID();

// Applies one change to a note's text: { text } or { refused: why }
export function apply(op, text) {
  if (op.do === 'restore') return text === op.was || text === op.text ? { text: op.text } : { refused: 'The note changed. Review the backup again.' };
  if (base(op.doc) !== op.doc) op = { ...op, doc: base(op.doc) };
  if (op.doc === 'weeks') return applyWeeks(op, text);
  if (op.do === 'plan') {
    const r = V.setPlan(text, op);
    if (r.text !== undefined) return r;
    return { refused: `${op.day} was changed in Obsidian${r.refused ? ' to ' + r.refused : ''}, so ${op.to ? op.to + ' was not planned' : 'it was not cleared'}.` };
  }
  if (op.do === 'week') return V.setWeek(text, op);
  if (op.do === 'swap') {
    const r = V.swapPlan(text, op);
    return r.text !== undefined ? r : { refused: `The plan was changed in Obsidian, so ${op.day} and ${op.day2} were not swapped.` };
  }
  if (op.do === 'slot') {
    const r = setSlot(text, op);
    return r.text !== undefined ? r : { refused: `${op.was.name} was changed on another device, so this change to it was not saved.` };
  }
  if (op.do === 'meal') return { text: setMeal(text, op) };
  if (op.do === 'line') return { text: setLine(text, op) };
  if (op.do === 'food') return { text: setFood(text, op) };
  if (op.do === 'price') return { text: setPrice(text, op) };
  if (op.do === 'pack') return { text: setPack(text, op) };
  if (op.do === 'slip-names') return { text: setNames(text, op) };
  if (op.do === 'meal-swap') return { text: swapMeals(text, op) };
  if (op.do === 'saved') return { text: setSaved(text, op) };
  if (op.doc === 'goals') return { text: setGoal(text, op) };
  if (op.do === 'like') return { text: P.setFavourite(text, op) };
  if (op.do === 'vote') return { text: P.setVote(text, op) };
  if (op.do === 'unvote') return { text: P.clearSwipes(text, op) };
  if (op.do === 'macros') return { text: P.setMacros(text, op) };
  if (op.do === 'prefs') return { text: P.setPrefs(text, op) };
  if (op.do === 'budget') return { text: P.setBudget(text, op) };
  if (op.do === 'instead') return { text: P.setSwap(text, op) };
  if (op.do === 'surprise') return { text: P.setSurprise(text, op) };
  if (op.do === 'match') return { text: P.setMatch(text, op) };
  if (op.doc === 'shop' && shopOps[op.do]) return { text: shopOps[op.do](text, op) };
  if (op.do === 'tag') return { text: V.setTag(text, op.tag, op.on) };
  if (op.do === 'photo') return { text: V.setImage(text, op.file) };
  if (op.do === 'idea') return { text: V.setIdea(text, op) };
  if (op.doc === 'kitchen' && kitchenOps[op.do]) return { text: kitchenOps[op.do](text, op) };
  if (op.do === 'cook') return { text: op.on ? history.add(text, op) : history.remove(text, op) };
  if (op.do === 'rate') return { text: setCook(text, op) }; // the score, minutes and note of one cook
  if (op.do === 'prop') return { text: V.setProp(text, op.key, op.value ?? undefined) };
  if (op.do === 'edit') {
    try { return { text: V.editRecipe(text, op.fields) }; } catch (e) { return { refused: 'Not saved: ' + e.message + '.' }; }
  }
  return { text };
}

export const originalFields = (recipe, fields) => Object.fromEntries(Object.keys(fields).map(k => [k, recipe[k] ?? '']));
const equal = (a, b) => String(a ?? '').trim() === String(b ?? '').trim();

export class Store {
  constructor({ storage, post, notice = () => {}, changed = () => {} }) {
    Object.assign(this, { storage, post, notice, changed, busy: null, error: '', mayChange: () => true, own: '', all: false, log: 'meals', goals: 'goals', private: false }); // all: true for a guest, who sees everyone's recipes.  private: true for Ryan's goals, else the kind of the goals note that goes only to its own person
    this.events = [];
    this.failures = 0;
    this.read();
  }

  // Another tab may have written since, so every change starts from what is stored
  read() {
    if (this.unsaved) return this.s;
    try { this.s = { ...empty(), ...JSON.parse(this.storage.getItem(KEY)) }; } catch { this.s ??= { ...empty() }; }
    // A timestamp belongs only to the snapshot it was checked against.
    this.snapshot = this.s.synced;
    if (this.snapshot) {
      try {
        const checked = JSON.parse(this.storage.getItem(CHECKED));
        if (checked?.snapshot === this.snapshot && Number.isFinite(checked.at)) this.s.synced = checked.at;
      } catch { /* the saved snapshot still has its own timestamp */ }
    }
    this.shown = null;
    return this.s;
  }
  change(fn) {
    const s = this.read();
    delete s.manifest;
    fn(s);
    this.snapshot = s.synced;
    try { this.storage.setItem(KEY, JSON.stringify(s)); this.unsaved = false; } catch { this.unsaved = true; this.notice('This browser is out of storage, so changes last only until the page is closed.'); }
    this.shown = null;
    this.changed();
  }

  // The site's address for Drive. From one Drive address to another everything carries over, unsaved changes too,
  // because both lead to the same notes. Test data never does: `test` is its address, and leaving or entering it starts clean.
  connect(url, test) {
    this.change((s) => {
      if (s.url === url) return;
      if (s.url === test || url === test) Object.assign(s, { resume: '', key: '', files: {}, ops: [], synced: 0, images: {} });
      s.url = url;
    });
  }

  get connected() { return !!(this.s.url && this.s.key); }
  get waiting() { return this.s.ops.length; }
  get held() { return this.s.ops.filter((op) => held(this.s, op)).length; }
  mine(doc) { return !this.own ? doc : OWN.includes(doc) || doc === 'recipe' ? doc + '-' + this.own : doc.startsWith('recipe/') ? this.mine('recipe') + doc.slice(6) : doc; } // the note that this person has for it
  knows(kind) { return !!this.s.kinds?.includes(this.mine(kind)); }
  file(doc) { return Object.values(this.s.files).find((f) => docOf(f) === doc); }

  portions(name) { return Number(V.getProp(this.view().weeks, PORTIONS + V.norm(name))) || 0; } // for someone with a plan of their own, 0 when never chosen

  view() { // { recipes: Map(lower name -> { name, text, whose }), books: the same for everyone's recipes, by kind, plan, shop, ideas, history, kitchen, people, weeks, meals, foods, goals, macros, mealplan, prices, log: the note with what this person ate }, and for someone with a plan of their own `ours`: { plan, weeks, history } that the others share
    if (this.shown) return this.shown;
    const v = { books: Object.fromEntries(books().map((k) => [k, new Map()])), plan: '', shop: '', ideas: '', history: '', kitchen: '', people: '', weeks: '', meals: '', foods: '', goals: '', macros: '', mealplan: '', prices: '', log: '' };
    const shown = (kind) => (kind === this.goals ? 'goals' : base(kind) === 'goals' ? '' : kind === this.log && kind !== 'meals' ? 'log' : this.mine(base(kind)) === kind ? base(kind) : ''); // '' for the notes of someone else
    if (this.own) for (const k of OWN) v[k] = startOf(this.mine(k));
    for (const f of Object.values(this.s.files)) {
      if (v.books[f.kind]) v.books[f.kind].set(V.norm(f.name), { name: f.name, text: f.text, whose: f.kind });
      else if (shown(f.kind)) v[shown(f.kind)] = f.text;
    }
    for (const op of this.s.ops) {
      if (op.do === 'new') { v.books[bookIn(op.doc)].set(V.norm(op.name), { name: op.name, text: op.text, whose: bookIn(op.doc) }); continue; }
      const r = isRecipe(op.doc) ? v.books[bookIn(op.doc)].get(nameIn(op.doc)) : null, doc = r ? op.doc : shown(op.doc);
      if (!r && !(doc in v)) continue;
      const out = apply(op, r ? r.text : v[doc]);
      if (out.text === undefined) continue;
      if (r) r.text = out.text; else v[doc] = out.text;
    }
    v.recipes = v.books[this.mine('recipe')];
    if (this.all) { // a name that two people have gets the owner behind it
      v.recipes = new Map(v.recipes);
      for (const k of books().slice(1)) for (const r of v.books[k].values()) { const name = v.recipes.has(V.norm(r.name)) ? `${r.name} (${P.nameOf(k.split('-')[1])})` : r.name; v.recipes.set(V.norm(name), { ...r, name, file: r.name }); }
    }
    if (this.log === 'meals') v.log = v.meals;
    if (this.own) v.ours = Object.fromEntries(['plan', 'weeks', 'history'].map((k) => [k, this.s.ops.filter((op) => op.doc === k).reduce((t, op) => apply(op, t).text ?? t, this.file(k)?.text ?? '')]));
    return (this.shown = v);
  }

  add(...ops) {
    if (!this.mayChange()) return;
    ops = ops.map((op) => (op.doc === 'plan' && isDate(op.day) ? { ...op, doc: 'weeks' } : op)); // a day of another week
    if (!this.own && this.along) ops = [...ops, ...ops.flatMap((op) => (op.do === 'plan' && op.link && op.to ? this.along(op.to) : []))]; // see servings.js
    if (!this.own && this.cover) ops = this.cover(ops); // see surprise.js
    if (!this.own) ops = ops.filter((op) => op.do !== 'prop' || !op.doc.startsWith('recipe/') || this.view().recipes.has(nameIn(op.doc))); // a dinner from someone else's recipe leaves that recipe alone
    if (this.own) ops = ops.flatMap((op) => { // the dates and the portions of someone with a plan of their own are in their own history and weeks
      if (op.ours) return [op]; // about what the others have
      if (op.do !== 'prop' || !op.doc.startsWith('recipe/')) return [{ ...op, doc: this.mine(op.doc) }];
      if (!['last made', 'scale'].includes(op.key)) return this.view().recipes.has(nameIn(op.doc)) ? [{ ...op, doc: this.mine(op.doc) }] : [];
      return op.key === 'scale' ? [{ ...op, doc: this.mine('weeks'), key: PORTIONS + nameIn(op.doc) }] : [];
    });
    if (!ops.length) return;
    for (const op of ops) {
      if (op.do === 'edit' && !op.before) {
        const r = this.view().books[bookIn(op.doc)]?.get(nameIn(op.doc));
        if (r) op.before = originalFields(V.readRecipe(r.name, r.text), op.fields);
      }
    }
    this.change((s) => s.ops.push(...ops.map((op) => ({ id: newId(), ...op }))));
    if (this.connected) this.sync({ pull: false }).catch(() => {});
  }

  record(message) {
    this.events.unshift({ at: Date.now(), message });
    this.events.length = Math.min(this.events.length, 30);
    this.onHistory?.(this.events);
  }

  async backup(...files) {
    if (!this.archive) return false;
    try {
      await this.archive.save(files.map(f => {
        if (!['plan', 'weeks'].includes(base(f.kind))) return f;
        const pair = this.file(f.kind.replace(/^(plan|weeks)/, k => k === 'plan' ? 'weeks' : 'plan'));
        return { ...f, pair };
      }));
    }
    catch { this.notice('Backup unavailable. Check browser storage.'); this.record('Local backup failed'); return false; }
    return true;
  }

  signOut(owner) {
    if (this.busy || this.unsaved) throw Error('Wait for saving to finish before signing out.');
    this.change(s => {
      const { url, ops } = s;
      for (const k of Object.keys(s)) delete s[k];
      Object.assign(s, { url, key: '', files: {}, synced: 0, ops, resume: ops.length ? owner : '' });
    });
    if (this.unsaved) throw Error('Could not clear this session. Check browser storage.');
  }

  resolve(id, mine) {
    this.change(s => {
      const op = s.ops.find(x => x.id === id);
      if (!op?.conflict) return;
      for (const [k, value] of Object.entries(op.conflict)) {
        if (mine) op.before[k] = value;
        else delete op.fields[k];
      }
      delete op.conflict;
      if (!Object.keys(op.fields).length) s.ops = s.ops.filter(x => x !== op);
    });
    return this.sync();
  }

  async rollWeek(steps, next, restore = null) {
    if (this.busy || this.waiting || !this.mayChange()) return false;
    const plan = this.file(this.mine('plan')), weeks = this.file(this.mine('weeks'));
    if (!plan || !weeks) {
      const kind = this.mine(!weeks ? 'weeks' : 'plan');
      await this.ask('create', { kind, text: startOf(kind) });
      await this.sync();
      return false;
    }
    const run = async () => {
      let text = weeks.text;
      for (const op of steps) {
        const result = apply(op, text);
        if (result.text === undefined) throw Error(result.refused);
        text = result.text;
      }
      if (restore) {
        if (restore.plan.id !== plan.id || restore.weeks.id !== weeks.id) throw Error('Week notes have been replaced. Review the originals.');
        text = restore.weeks.text;
      }
      const updated = restore ? restore.plan.text : V.setWeek(plan.text, next).text;
      if (!updated) throw Error('Check the Dinner Plan table before moving weeks.');
      const backedUp = await this.backup(plan, weeks);
      if (restore && this.archive && !backedUp) throw Error('Restore paused until a backup can be saved.');
      const r = await this.ask('rollover', { own: this.own || false, weeks: { id: weeks.id, ver: weeks.ver, text },
        plan: { id: plan.id, ver: plan.ver, text: updated } });
      if (r.stale) this.notice('Week notes changed. Refreshed from Drive without replacing them.');
      if (!r.done && !r.stale) throw Error('Update the Apps Script deployment for safe week changes.');
      await this.pull();
      this.record(r.done ? 'Week notes saved together' : 'Week changed elsewhere');
      return !!r.done;
    };
    this.busy = run().catch(e => {
      this.error = e.message === 'unknown request' ? 'Update Apps Script to enable safe week changes.' : e.message;
      this.notice(this.error); this.record(this.error); return false;
    }).finally(() => {
      this.busy = null; this.changed();
      if (this.again) this.sync().catch(() => {});
    });
    return this.busy;
  }

  // ---------- talking to Drive, one request at a time ----------

  async ask(action, body = {}) {
    const r = await this.post(this.s.url, { action, key: this.s.key, ...body });
    if (r.error === 'key') { this.change((s) => { s.key = ''; }); throw Object.assign(new Error('Sign in again.'), { signedOut: true }); }
    if (r.error) throw new Error(r.error);
    return r;
  }

  // Moves a recipe to the trash of Drive, once what was changed in it is saved. Returns what untrash() needs
  async trash(name) {
    if (!this.mayChange()) throw new Error('A guest cannot delete a recipe.');
    await this.sync({ pull: false });
    const doc = this.mine(recipeDoc(name)), file = this.file(doc);
    if (!file) throw new Error('It is not in Google Drive any more.');
    if (this.s.ops.some(o => o.doc === doc)) throw Error('Resolve waiting edits first.');
    await this.backup(file);
    const r = await this.ask('trash', { id: file.id, ver: file.ver });
    if (r.conflict) { await this.sync(); throw new Error('It was just changed in Obsidian. Have a look, and delete it again if you still want to.'); }
    this.change((s) => { delete s.files[file.id]; });
    return file;
  }
  async untrash(file) {
    const r = await this.ask('trash', { id: file.id, back: true });
    if (r.gone) throw new Error('It is not in the trash any more.');
    await this.pull();
  }

  sync({ pull = true } = {}) {
    this.want = (this.want || pull) && true;
    this.again = true;
    this.busy ??= (async () => {
      try {
        while (this.again) {
          this.again = false;
          const pullNow = this.want; this.want = false;
          this.changed('status');
          const first = !this.s.synced; // the saved copy knows no Drive files yet, so read before writing
          if (first) await this.pull();
          await this.push();
          if (pullNow && !first) await this.pull();
        }
        this.error = ''; this.failures = 0;
        this.record(this.waiting ? this.waiting + ' still waiting' : 'Sync complete');
      } catch (e) {
        this.failures++;
        this.error = e.offline ? 'Drive unreachable. Check your connection. Sync will retry automatically.' : e.message;
        this.record(this.error); throw e; } finally { this.busy = null; this.changed(); }
    })();
    return this.busy;
  }

  async pull() {
    const versions = () => Object.fromEntries(Object.values(this.s.files).map(f => [f.id, f.ver]));
    const scope = this.private || false, token = this.s.scope === scope && this.s.manifest;
    const request = scope ? { private: scope } : {};
    let reply = await this.ask('sync', { ...request, ...(token ? { manifest: token } : { have: versions() }) });
    if (reply.changed) reply = await this.ask('sync', { ...request, have: versions() });
    if (reply.unchanged) {
      if (this.s.manifest === token && token) reply = { manifest: token, kinds: this.s.kinds,
        files: Object.values(this.s.files).map(({ text, ...meta }) => meta) };
      else reply = await this.ask('sync', request);
    }
    const { files, kinds, manifest } = reply, before = this.held;
    if (reply.people) { P.setPeople(reply.people); this.met?.(reply.people); } // before the notes, whose kinds go by the people
    if ((!manifest || this.s.manifest === manifest) && unchanged(this.s, files, kinds ?? [])) {
      try {
        const saved = JSON.parse(this.storage.getItem(KEY));
        if (saved?.synced === this.snapshot && saved.url === this.s.url && saved.key === this.s.key &&
            unchanged(saved, files, kinds ?? []) && files.every((f) => saved.files[f.id].text === this.s.files[f.id].text)) {
          const at = Date.now();
          this.storage.setItem(CHECKED, JSON.stringify({ snapshot: this.snapshot, at }));
          this.s.synced = at;
          return; // sync's final notification still refreshes time-dependent controls
        }
      } catch { /* use the normal save and storage warning below */ }
    }
    this.change((s) => {
      const old = s.files;
      s.manifest = manifest; s.scope = scope;
      s.files = Object.fromEntries(files.map((f) => [f.id, { ...f, text: f.text ?? old[f.id]?.text ?? '' }]));
      s.synced = Date.now(); s.kinds = kinds ?? [];
    });
    if (before > this.held) this.again = true; // the script was updated: what waited for it can go now
  }

  async push() {
    for (let tries = 0; tries < 200; tries++) {
      const blocked = new Set(this.s.ops.filter(o => o.conflict).map(o => o.doc));
      const first = this.s.ops.find((op) => !blocked.has(op.doc) && !held(this.s, op));
      if (!first) break;
      if (first.do === 'new') { await this.pushNew(first); continue; }

      const ops = this.s.ops.filter((o) => o.doc === first.doc && o.do !== 'new'), file = this.file(first.doc);
      const drop = (then) => this.change((s) => { s.ops = s.ops.filter((o) => !ops.some((d) => d.id === o.id)); then?.(s); });
      if (!file && startOf(first.doc)) {
        const kind = first.doc, r = await this.ask('create', { kind, text: startOf(kind) });
        this.change((s) => { s.files[r.id] = { id: r.id, name: r.name, kind, ver: r.ver, text: r.text }; });
        continue;
      }
      if (!file) { drop(); this.notice(`${first.doc.replace(/^recipe(-\w+)?\//, '')} is no longer in Google Drive, so the change to it was not saved.`); continue; }

      let text = file.text;
      const refused = [];
      let paused = false;
      for (const op of ops) {
        if (op.do === 'edit' && op.before) {
          const now = V.readRecipe(file.name, text);
          const keys = Object.keys(op.fields).filter(k => !equal(now[k], op.before[k]) && !equal(now[k], op.fields[k]));
          if (keys.length) {
            const conflict = Object.fromEntries(keys.map(k => [k, now[k] ?? '']));
            this.change(s => { const item = s.ops.find(o => o.id === op.id); if (item) item.conflict = conflict; });
            this.notice(file.name + ' changed elsewhere. Review it in Sync and settings.');
            paused = true; break;
          }
        }
        const r = apply(op, text);
        if (r.text === undefined) refused.push(r.refused); else text = r.text;
      }
      if (paused) continue;
      if (text !== file.text) {
        const backedUp = await this.backup(file);
        if (!backedUp && this.archive && ops.some(op => op.do === 'restore')) throw Error('Restore paused until a backup can be saved.');
        const r = await this.ask('write', { id: file.id, ver: file.ver, text });
        if (r.conflict) { this.change((s) => { if (s.files[file.id]) Object.assign(s.files[file.id], { ver: r.ver, text: r.text }); }); continue; }
        if (r.gone) { this.change((s) => { delete s.files[file.id]; }); continue; }
        drop((s) => { if (s.files[file.id]) Object.assign(s.files[file.id], { ver: r.ver, text }); });
      } else drop();
      refused.forEach(t => { this.notice(t); this.record(t); });
    }
  }

  async pushNew(op) {
    const kind = bookIn(op.doc), r = await this.ask('create', { name: op.name, text: op.text, once: op.id, ...(kind === 'recipe' ? {} : { kind }) });
    const renamed = V.norm(r.name) !== V.norm(op.name);
    this.change((s) => {
      s.ops = s.ops.filter((o) => o.id !== op.id);
      s.files[r.id] = { id: r.id, name: r.name, kind, ver: r.ver, text: op.text };
      if (renamed) for (const o of s.ops) {
        if (o.doc === op.doc) o.doc = kind + '/' + V.norm(r.name);
        if (kind !== this.mine('recipe')) continue; // a copy for someone else: the plan here is about one's own
        if ((o.do === 'cook' || o.do === 'rate') && V.norm(o.name) === V.norm(op.name)) o.name = r.name;
        if (o.do === 'plan' || o.do === 'swap') for (const k of ['from', 'to']) if (V.norm(o[k]) === V.norm(op.name)) o[k] = r.name;
        if (o.do === 'slot') for (const k of ['was', 'to']) if (o[k] && V.norm(o[k].name) === V.norm(op.name)) o[k] = { ...o[k], name: r.name };
      }
    });
    if (renamed) this.notice(`Google Drive already had a recipe called ${op.name}, so ${kind === this.mine('recipe') ? 'this one' : 'the shared copy'} was saved as ${r.name}.`);
  }
}

// Sends a request to the script in the vault owner's Google account. No headers, so browsers send it without asking first.
export async function post(url, body) {
  let r;
  try { r = await fetch(url, { method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(90000) }); }
  catch { throw Object.assign(new Error('Google Drive cannot be reached.'), { offline: true }); }
  try { return await r.json(); } catch { throw new Error('The address for Google Drive did not give a usable answer.'); }
}
