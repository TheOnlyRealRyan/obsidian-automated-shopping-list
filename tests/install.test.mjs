import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
globalThis.addEventListener ??= () => {};
const { steps } = await import('../docs/install.js');
const docs = new URL('../docs/', import.meta.url), read = (f) => fs.readFileSync(new URL(f, docs));

test('the app has the icons that phones ask for, and the offline copy keeps them', () => {
  const m = JSON.parse(read('manifest.webmanifest')), sw = read('sw.js').toString();
  const size = (f) => { const b = read(f); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; };
  for (const i of m.icons) { if (i.type === 'image/png') assert.equal(size(i.src), i.sizes, i.src); assert.ok(sw.includes(`'${i.src}'`), i.src); }
  for (const purpose of ['any', 'maskable']) for (const s of ['192x192', '512x512']) assert.ok(m.icons.some((i) => i.purpose === purpose && i.sizes === s), purpose + s);
  assert.equal(size('icon-apple.png'), '180x180');
  assert.ok(read('index.html').toString().includes('<link rel="apple-touch-icon" href="icon-apple.png">'));
});

test('every device gets its own steps', () => {
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 Version/26.0 Mobile/15E148 Safari/604.1', mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/26.0 Safari/605.1.15';
  assert.match(steps(iphone).join(' '), /Safari.*Add to Home Screen/);
  assert.match(steps(mac, 5).join(' '), /Add to Home Screen/, 'an iPad');
  assert.match(steps(mac).join(' '), /Add to Dock/);
  assert.match(steps('Mozilla/5.0 (Android 15; Mobile; rv:140.0) Firefox/140.0').join(' '), /three dots/);
});
