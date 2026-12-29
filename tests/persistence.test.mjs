import test from 'node:test';
import assert from 'node:assert/strict';
import { persistence, backups, delayFor } from '../docs/persistence.js';

function fixture() {
  const local = new Map(), db = new Map(), warnings = [];
  const storage = { getItem: k => local.get(k) ?? null, setItem: (k, v) => local.set(k, v) };
  const database = async (k, v) => v === undefined ? db.get(k) : v === null ? db.delete(k) : db.set(k, structuredClone(v));
  const open = (fn = database) => persistence(storage, fn, t => warnings.push(t));
  return { local, db, storage, open, database, warnings };
}
const state = n => JSON.stringify({ synced: 1, files: { a: { text: 'abc'.repeat(1000) } }, ops: [{ id: n }] });

test('opt-in, pending edits, reopen and roll back to the exact latest snapshot', async () => {
  const { local, db, open } = fixture();
  local.set('recipes', state(1));
  const a = await open();
  assert.equal(a.enabled, false);
  await a.switchMode(true);
  a.setItem('recipes', state(2)); a.setItem('recipes', state(3));
  await a.flush();
  const b = await open();
  assert.equal(b.enabled, true);
  assert.equal(b.getItem('recipes'), state(3));
  await b.switchMode(false);
  assert.equal(db.has('current'), false);
  assert.equal((await open()).enabled, false);
  assert.equal(local.get('recipes'), state(3));
});

test('failed verification never enables migration', async () => {
  const { local, open } = fixture();
  local.set('recipes', state(1));
  const a = await open(async () => null);
  await assert.rejects(a.switchMode(true), /verification/);
  assert.equal(a.enabled, false);
  assert.equal(local.get('recipes'), state(1));
});

test('quota overflow reopens from IndexedDB and preserves the queue through a failed rollback', async () => {
  const { local, storage, open } = fixture();
  local.set('recipes', state(1));
  const a = await open(); await a.switchMode(true);
  const save = storage.setItem;
  storage.setItem = (k, v) => { if (v.length > 500) throw Error('full'); save(k,v); };
  a.setItem('recipes', state(2)); await a.flush();
  assert.equal(JSON.parse(local.get('recipes')).ops[0].id, 2);
  const b = await open();
  assert.equal(b.getItem('recipes'), state(2));
  await assert.rejects(b.switchMode(false), /full/);
  assert.equal(b.enabled, true);
  storage.setItem = save;
  await b.switchMode(false);
  assert.equal(local.get('recipes'), state(2));
});

test('a stale or inaccessible database cannot overwrite newer local edits', async () => {
  const { local, open, warnings } = fixture();
  local.set('recipes', state(1));
  const a = await open(); await a.switchMode(true);
  local.set('recipes', state(2));
  assert.equal((await open()).getItem('recipes'), state(2));
  const failed = await open(async () => { throw Error('blocked'); });
  assert.equal(failed.enabled, false);
  assert.equal(failed.getItem('recipes'), state(2));
  assert.ok(warnings.length);
});

test('backups are bounded, deduplicated and separated by profile', async () => {
  const { database } = fixture(), a = backups(database, 'A'), b = backups(database, 'B');
  for (let ver = 0; ver < 65; ver++) await a.save([{ id: 'f', ver, text: 'old' }]);
  await a.save([{ id: 'f', ver: 64, text: 'old' }]);
  assert.equal((await a.list()).length, 60);
  assert.equal((await a.list())[0].ver, 64);
  assert.deepEqual(await b.list(), []);
});

test('polling slows down when idle or failing and prioritizes the queue', () => {
  assert.deepEqual([0,120000,600000].map(t => delayFor(t,0,0)), [30000,90000,300000]);
  assert.equal(delayFor(600000,0,1), 15000);
  assert.equal(delayFor(0,2,1), 60000);
  assert.equal(delayFor(0,100,1), 300000);
});

test('opt-in can rescue edits held in memory when the old snapshot no longer fits', async () => {
  const { local, storage, open } = fixture();
  local.set('recipes', state(1));
  const a = await open(), save = storage.setItem;
  storage.setItem = (k, v) => { if (v.length > 500) throw Error('full'); save(k, v); };
  await a.switchMode(true, state(2));
  assert.equal((await open()).getItem('recipes'), state(2));
  assert.equal(JSON.parse(local.get('recipes')).ops[0].id, 2);
});
