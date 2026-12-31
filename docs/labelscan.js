// "Scan label": a photo of the nutrition table fills in the form of a food. The text is read on the device itself, by label/reader.js,
// and label.js makes figures of it. Nothing is sent anywhere, and nothing is saved before it was checked in the form.
import { nutrientOf, readLabel } from './label.js';
import { ABOUT } from './barcode.js';

// The start of the SHA-256 of each file, which sw.js checks. tests/label.test.mjs fails when one is out of date
export const FILES = { 'reader.js': 'd1431ef650', 'ort.wasm': '4b884c203b', 'det.onnx': 'c4049445c7', 'rec.onnx': 'a5223d97b9' };
const TOO_LONG = 90000;
const good = (r) => r?.found === 4 && r.fits === true;
const worth = (r) => (r ? r.found + (r.fits === true ? 3 : r.fits === null ? 1 : 0) : 0);

// The table, as shares of the photo: the names of its rows, and more room beside them for the figures
function around({ width, height }, named) {
  if (!named.length) return { x: 0, y: 0, w: 1, h: 1 };
  const l = Math.min(...named.map((n) => n.x - n.w / 2)), r = Math.max(...named.map((n) => n.x + n.w / 2)), t = Math.min(...named.map((n) => n.y)), b = Math.max(...named.map((n) => n.y)), h = named[0].h;
  const x = Math.max(0, l - h) / width, y = Math.max(0, t - 5 * h) / height;
  return { x, y, w: Math.min(1 - x, (r - l) * 2.6 / width), h: Math.min(1 - y, (b - t + 7 * h) / height) };
}

// ask: one look at the photo, { turn, look, part } to { lines, width, height, tall }. More looks only when the first gives no sound figures:
// at the print in another size, at the photo upside down or on its side, and closer to a small table
export async function figuresOf(ask) {
  let best = null;
  async function look(how) {
    const seen = await ask(how), got = readLabel(seen.lines);
    const named = seen.lines.filter((l) => ['energy', 'protein', 'carbs', 'fat', 'fibre', 'sodium'].includes(nutrientOf(l.text)));
    if (got && worth(got) > worth(best)) best = { ...got, view: { turn: how.turn, part: how.part ?? around(seen, named) } };
    return { ...seen, n: new Set(named.map((l) => nutrientOf(l.text))).size, named };
  }
  let turn = 0, seen = await look({ turn });
  if (!best) for (const t of seen.tall > seen.lines.length ? [90, 270] : [180]) { // some words can be read upside down, but never a whole table
    const next = await look({ turn: t });
    if (best || next.n > seen.n) { seen = next; turn = t; }
    if (best) break;
  }
  if (good(best) || seen.n < 2) return best;
  await look({ turn, look: 576, cut: .6 });
  if (good(best)) return best;
  const spot = around(seen, seen.named);
  if (spot.w * spot.h < .6) await look({ turn, part: spot });
  return best;
}

const NAMES = { kcal: 'energy', protein: 'protein', carbs: 'carbs', fat: 'fat' };
const listed = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : a[0]);
export function noteOf(got) { // what to look at in the form, in words
  const gone = Object.keys(NAMES).filter((k) => got.food[k] === null && got.extra?.key !== k).map((k) => NAMES[k]), out = [];
  if (got.fits === false) out.push('These figures do not add up, so at least one was read wrong. Compare them with the label.');
  for (const f of got.fixed) out.push(`The ${f.key} was read as ${f.was}. ${f.now} fits the rest of the label, so that is filled in.`);
  if (got.extra) out.push(`The ${got.extra.key} could not be read and is worked out from the energy.`);
  if (gone.length) out.push(`The ${listed(gone)} could not be read. Fill in what the label says.`);
  if (got.basis === 'serving') out.push(`The label only gives a serving${got.food.portion ? ` of ${got.food.portion} ${got.food.liquid ? 'ml' : 'g'}` : ''}, so this is worked out per 100 ${got.food.liquid ? 'ml' : 'g'}.`);
  if (!got.basis) out.push('The photo does not show what the figures are for. Check that below.');
  return out.length ? out.join(' ') : 'Read from the photo. Check the figures against it.';
}

function cut(photo, { turn, part: p }) { // the piece of the photo with the table, to compare the figures with
  const side = turn % 180 ? [photo.height, photo.width] : [photo.width, photo.height], by = Math.min(1, 1000 / Math.max(side[0] * p.w, side[1] * p.h)), c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = Math.max(1, Math.round(side[0] * p.w * by)); c.height = Math.max(1, Math.round(side[1] * p.h * by));
  g.translate(-side[0] * p.x * by, -side[1] * p.y * by); g.scale(by, by); g.translate(side[0] / 2, side[1] / 2); g.rotate(turn * Math.PI / 180);
  g.drawImage(photo, -photo.width / 2, -photo.height / 2);
  return c.toDataURL('image/jpeg', .85);
}

export function reader(say) { // the worker, and one question to it at a time
  const at = (f) => new URL(`label/${f}?v=${FILES[f]}`, document.baseURI).href;
  const w = new Worker(at('reader.js'), { type: 'module' }), urls = { wasm: at('ort.wasm'), find: at('det.onnx'), read: at('rec.onnx') };
  let photo = null, stop = null;
  return {
    show: (p) => { photo = p; },
    ask: (how) => new Promise((done, fail) => {
      const end = (f, x) => { clearTimeout(timer); stop = null; f(x); }, timer = setTimeout(() => end(fail, new Error('slow')), TOO_LONG);
      stop = () => end(fail, new Error('closed'));
      w.onerror = () => end(fail, new Error('load'));
      w.onmessage = ({ data }) => { if (data.step) say(data); else if (data.error) end(fail, new Error(data.error)); else end(done, data); };
      w.postMessage({ ...how, urls, ...(photo ? { photo } : {}) }); photo = null;
    }),
    close: () => { w.terminate(); stop?.(); },
  };
}

export const LABEL_ICON = '<path d="M4 7h3.500L9 4.500h6L16.500 7H20a1 1 0 0 1 1 1v10.500a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.700"/>';
export const SCAN_LABEL = '<button type="button" class="btn" data-act="food-label">Scan label</button>';

// eat, from eating.js: { editFood, at: the date and meal in view, shut: what a sheet does once it is closed }
export function labels({ $, acts, sheet }, eat) {
  let run = null, food = {}, to = {}; // the reader that is on; what the form had, and where it goes
  const say = (text) => { const el = $('#sheet [data-label]'); if (el) el.textContent = text; };
  function stop() { run?.close(); run = null; }

  function open(had, where) {
    stop(); food = had; to = where;
    const then = eat.shut(to.then ?? null), phone = matchMedia('(pointer: coarse)').matches;
    sheet(`<div class="shut"><h2>Scan a label</h2>${ABOUT}<button class="btn" data-act="close">Close</button></div><div class="in scan label-scan"><p class="about muted small" hidden>Fill the photo with the nutrition table, hold the phone straight above it and keep it sharp. The photo is read on this device and is not sent or kept. The first scan downloads the reader, about 16 MB.</p><p data-label role="status">${phone ? 'Take a photo of the nutrition label or upload a photo.' : 'Upload a photo of the nutrition label.'}</p>
      <div class="one-line" data-take>${phone ? '<button type="button" class="btn main" data-act="label-take" data-from="camera">Take photo</button>' : ''}<button type="button" class="btn${phone ? '' : ' main'}" data-act="label-take" data-from="files">Upload</button><button type="button" class="btn" data-act="label-type">Type it in</button></div>
      <input type="file" hidden accept="image/*" capture="environment" data-from="camera"><input type="file" hidden accept="image/*" data-from="files"></div>`, '', () => { stop(); then(); });
    for (const i of document.querySelectorAll('#sheet .label-scan input')) i.addEventListener('change', () => { if (i.files[0]) take(i.files[0]); i.value = ''; });
  }

  async function take(file) {
    stop();
    const buttons = $('#sheet [data-take]'); buttons.hidden = true;
    let looks = 0, mine;
    say('Loading the reader.');
    try {
      mine = run = reader(({ step, done }) => { if (run === mine) say(step === 'find' ? (looks > 1 ? 'Looking once more, in another way.' : 'Looking for the table.') : `Reading the label, ${Math.round(done * 100)}%.`); });
      const photo = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw new Error('photo'); });
      if (run !== mine) return;
      mine.show(photo);
      const got = await figuresOf((how) => { looks++; return mine.ask(how); });
      if (run !== mine) return;
      stop();
      if (!got) throw new Error('nothing');
      const { food: f, extra, view } = got, had = Object.fromEntries(Object.entries({ ...f, ...(extra ? { [extra.key]: extra.value } : {}) }).filter(([, v]) => v !== null));
      eat.editFood({ ...food, kcal: null, protein: null, carbs: null, fat: null, ...had, each: false, source: food.source && !/label/i.test(food.source) ? `${food.source}, figures from a photo of the label` : food.source || 'Label' }, { ...to, note: noteOf(got), photo: cut(photo, view), grams: to.grams ?? f.portion });
    } catch (e) {
      if (mine && run !== mine && run !== null) return; // another photo was chosen
      if (!$('#sheet .label-scan')) return; // closed
      stop(); buttons.hidden = false;
      say({ load: 'The reader could not be loaded. Check the signal and try again.', photo: 'This file cannot be opened as a photo. Choose another one.', nothing: 'No nutrition table could be read. Fill the picture with the table, hold the phone straight above it, avoid glare and try again.', slow: 'Reading took too long on this device. Try a photo with only the table in it.' }[e.message] ?? 'The label could not be read on this device. Type the figures in instead.');
    }
  }

  acts['label-take'] = (b) => $(`#sheet .label-scan input[data-from=${b.dataset.from}]`).click();
  acts['label-type'] = () => { stop(); eat.editFood(food, to); };
  acts.label = () => open({}, { ...eat.at() });
  return { open };
}
