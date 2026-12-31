// Reads the text of a photo, in a worker so the page stays free: finds the lines, then reads each one. Nothing leaves the device.
// The two models are PP-OCRv6 small (see NOTICE.txt). In: { photo, turn, part, urls }. Out: { step } on the way, then { lines, width, height } or { error }.
import * as ort from './ort.js?v=559822fa5b';

const CHARS = ` !"#$%&'()*+,-./:;<=>?@[\\]^_\`{|}~0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz£©®°±µ¼½¾ÀÁÂÃÄÅÆÇÈÉÊËÍÎÏÑÓÔÕÖØÚÛÜßàáâãäåæçèéêëíîïñóôõöøùúûüýœμ–—‘’“”•€™≤≥`.slice(1) + ' ';
const SOURCE = 2800, FIND = 1216, HIGH = 48; // the longest side that lines are cut from, and are looked for in; the height of a line for its model
const pen = (w, h) => { const g = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; return g; };

let models = null;
function load(urls) {
  return (models ??= (async () => {
    ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = { wasm: urls.wasm };
    const open = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error('load'); return ort.InferenceSession.create(new Uint8Array(await r.arrayBuffer()), { executionProviders: ['wasm'] }); };
    const [find, read] = await Promise.all([urls.find, urls.read].map(open));
    return { find, read };
  })().catch((e) => { models = null; throw Object.assign(e, { loading: true }); }));
}

function tensor(g, w, h) { // blue, green, red, from -1 to 1
  const px = g.getImageData(0, 0, w, h).data, n = w * h, out = new Float32Array(n * 3);
  for (let i = 0, p = 0; i < n; i++, p += 4) { out[i] = px[p + 2] / 127.5 - 1; out[i + n] = px[p + 1] / 127.5 - 1; out[i + 2 * n] = px[p] / 127.5 - 1; }
  return new ort.Tensor('float32', out, [1, 3, h, w]);
}

function hullOf(pts) {
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list) => { const out = []; for (const p of list) { while (out.length > 1) { const [a, b] = out.slice(-2); if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break; out.pop(); } out.push(p); } out.pop(); return out; };
  return [...half(pts), ...half(pts.reverse())];
}
function tightest(hull) { // the smallest rectangle around it: { x, y (middle), w, h, a (angle) }
  let best = null;
  for (let i = 0; i < hull.length; i++) {
    const [p, q] = [hull[i], hull[(i + 1) % hull.length]], a = Math.atan2(q[1] - p[1], q[0] - p[0]), c = Math.cos(a), s = Math.sin(a);
    let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
    for (const [x, y] of hull) { const u = x * c + y * s, v = y * c - x * s; if (u < l) l = u; if (u > r) r = u; if (v < t) t = v; if (v > b) b = v; }
    const w = r - l, h = b - t;
    if (!best || w * h < best.w * best.h) best = { w, h, a, x: (l + r) / 2 * c - (t + b) / 2 * s, y: (l + r) / 2 * s + (t + b) / 2 * c };
  }
  while (best.a > Math.PI / 4) { best.a -= Math.PI / 2; [best.w, best.h] = [best.h, best.w]; }
  while (best.a <= -Math.PI / 4) { best.a += Math.PI / 2; [best.w, best.h] = [best.h, best.w]; }
  return best;
}
function boxesOf(map, w, h, cut) { // each patch of likely text, as a slightly larger tilted rectangle
  const seen = new Uint8Array(w * h), stack = new Int32Array(w * h), out = [];
  for (let start = 0; start < map.length; start++) {
    if (seen[start] || map[start] <= cut) continue;
    let top = 0, n = 0, sum = 0; const ends = new Map();
    stack[top++] = start; seen[start] = 1;
    while (top) {
      const i = stack[--top], x = i % w, y = (i - x) / w, e = ends.get(y);
      n++; sum += map[i];
      if (!e) ends.set(y, [x, x]); else if (x < e[0]) e[0] = x; else if (x > e[1]) e[1] = x;
      for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) {
        const nx = x + dx, ny = y + dy, j = ny * w + nx;
        if (nx >= 0 && ny >= 0 && nx < w && ny < h && !seen[j] && map[j] > cut) { seen[j] = 1; stack[top++] = j; }
      }
    }
    if (n < 12 || sum / n < .5) continue;
    const box = tightest(hullOf([...ends].flatMap(([y, [l, r]]) => [[l, y], [r + 1, y], [l, y + 1], [r + 1, y + 1]])));
    const grow = box.w * box.h * (cut > .3 ? 2 : 1.6) / (2 * (box.w + box.h));
    out.push({ ...box, w: box.w + 2 * grow, h: box.h + 2 * grow });
  }
  return out;
}

function decode(data, steps, size) {
  let text = '', last = 0, sum = 0, n = 0;
  for (let t = 0; t < steps; t++) {
    let k = 0, p = -1;
    for (let c = 0; c < size; c++) { const v = data[t * size + c]; if (v > p) { p = v; k = c; } }
    if (k && k !== last) { text += CHARS[k - 1]; sum += p; n++; }
    last = k;
  }
  return { text: text.trim(), sure: n ? sum / n : 0 };
}

let kept = null; // the photo, for another turn or a closer look
async function run({ photo, turn = 0, part = null, look = FIND, cut = .3, urls }) {
  if (photo) kept = photo;
  const { find, read } = await load(urls);
  postMessage({ step: 'find' });
  // look: the longest side to look for lines at; very large print is found better on a small picture. part: the piece of the turned photo to look at, as shares of its size
  const side = turn % 180 ? [kept.height, kept.width] : [kept.width, kept.height], p = part ?? { x: 0, y: 0, w: 1, h: 1 };
  const by = Math.min(1, SOURCE / Math.max(side[0] * p.w, side[1] * p.h)), width = Math.round(side[0] * p.w * by), height = Math.round(side[1] * p.h * by);
  const g = pen(width, height);
  g.fillStyle = '#fff'; g.fillRect(0, 0, width, height);
  g.translate(-side[0] * p.x * by, -side[1] * p.y * by); g.scale(by, by); g.translate(side[0] / 2, side[1] / 2); g.rotate(turn * Math.PI / 180);
  g.drawImage(kept, -kept.width / 2, -kept.height / 2);
  const small = Math.min(2, look / Math.max(width, height)), w = Math.max(32, Math.round(width * small / 32) * 32), h = Math.max(32, Math.round(height * small / 32) * 32);
  const f = pen(w, h); f.drawImage(g.canvas, 0, 0, w, h);
  const map = Object.values(await find.run({ x: tensor(f, w, h) }))[0];
  const boxes = boxesOf(map.data, w, h, cut).map((b) => ({ ...b, x: b.x * width / w, y: b.y * height / h, w: b.w * width / w, h: b.h * height / h }));
  const lines = [], flat = boxes.filter((b) => b.w > b.h * .6);
  for (const [i, b] of flat.entries()) {
    if (i % 8 === 0) postMessage({ step: 'read', done: i / flat.length });
    const scale = HIGH / b.h, long = Math.max(16, Math.min(1600, Math.round(b.w * scale))), c = pen(long, HIGH);
    c.scale(long / b.w, scale); c.translate(b.w / 2, b.h / 2); c.rotate(-b.a); c.drawImage(g.canvas, -b.x, -b.y);
    const out = Object.values(await read.run({ x: tensor(c, long, HIGH) }))[0], got = decode(out.data, out.dims[1], out.dims[2]);
    if (got.text && got.sure > .4) lines.push({ ...got, x: b.x, y: b.y, w: b.w, h: b.h, a: b.a });
  }
  return { lines, width, height, tall: boxes.length - flat.length };
}

onmessage = async ({ data }) => { try { postMessage(await run(data)); } catch (e) { postMessage({ error: e.loading ? 'load' : 'read', why: String(e.message ?? e) }); } };
