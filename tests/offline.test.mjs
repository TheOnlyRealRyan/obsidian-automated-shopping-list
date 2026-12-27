// Runs docs/sw.js with a pretend network and cache.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createHash } from 'node:crypto';

const HOME = 'https://site.example/dinners/', docs = new URL('../docs/', import.meta.url);
const stamp = (t) => createHash('sha256').update(t).digest('hex').slice(0, 10);
const release = (app) => ({ '': `<script type="importmap">{"imports":{"./app.js":"./app.js?v=${stamp(app)}"}}</script><script src="app.js?v=${stamp(app)}">`, 'app.js': app });

function world(files) {
  const kept = new Map(), on = {}, net = { files, up: true };
  const cache = { match: async (k) => kept.get(k)?.clone(), put: async (k, r) => void kept.set(k, r), keys: async () => [...kept.keys()].map((url) => ({ url })), delete: async (k) => kept.delete(k.url) };
  const fetch = async (r) => {
    if (!net.up) throw new TypeError('no signal');
    const t = net.files[new URL(r.url ?? r).pathname.slice('/dinners/'.length)];
    return new Response(t ?? 'none', { status: t === undefined ? 404 : 200 });
  };
  const self = { location: HOME + 'sw.js', addEventListener: (k, f) => { on[k] = f; }, skipWaiting() {}, clients: { claim: async () => {}, matchAll: async () => [] } };
  vm.runInNewContext(fs.readFileSync(new URL('sw.js', docs), 'utf8'), { self, caches: { open: async () => cache }, fetch, URL, Response, Uint8Array, crypto, setTimeout: (f, ms, ...a) => setTimeout(f, ms, ...a).unref() });
  const run = async (kind, e = {}) => { const waits = []; let out; on[kind]({ ...e, waitUntil: (p) => waits.push(p), respondWith: (p) => { out = p; } }); const r = await out; await Promise.all(waits); return r; };
  const open = (path = '', mode = 'navigate') => run('fetch', { request: { method: 'GET', mode, url: HOME + path } }).then((r) => r?.text());
  return { net, kept, run, open };
}

test('the site opens without a signal, and a new release replaces the kept one', async () => {
  const one = release('one'), two = release('two'), w = world(one);
  await w.run('install');
  w.net.up = false;
  assert.equal(await w.open(), one['']);
  assert.equal(await w.open('app.js?v=' + stamp('one'), 'cors'), 'one');
  Object.assign(w.net, { up: true, files: two });
  assert.equal(await w.open(), two[''], 'with a signal the newest version comes first');
  w.net.up = false;
  assert.equal(await w.open(), two['']);
  assert.equal(await w.open('app.js?v=' + stamp('two'), 'cors'), 'two');
  assert.deepEqual([...w.kept.keys()].filter((k) => k.includes('?')), [HOME + 'app.js?v=' + stamp('two')], 'the old files are gone');
});

test('a release that has only partly arrived is not kept', async () => {
  const one = release('one'), two = release('two'), w = world(one);
  await w.run('install');
  w.net.files = { ...two, 'app.js': 'one' };
  await w.open();
  w.net.files = { '': 'wifi sign-in' };
  assert.equal(await w.open(), one[''], 'a page that is not the site is not shown');
  w.net.up = false;
  assert.equal(await w.open(), one['']);
  assert.equal(await w.open('app.js?v=' + stamp('one'), 'cors'), 'one');
  assert.ok(![...w.kept.keys()].includes(HOME + 'app.js?v=' + stamp('two')));
});

test('requests to Google Drive are left alone', async () => {
  const w = world(release('one'));
  assert.equal(await w.run('fetch', { request: { method: 'POST', mode: 'cors', url: 'https://script.google.com/x' } }), undefined);
});
