// Scan a barcode on the Macros tab. A food that was saved before opens at once; a new one is looked up in Open Food Facts, a free
// public database, and opens in the food form to be checked and saved to My foods. Only the number of the barcode is sent there.
// Android's Chrome reads barcodes itself. Where the browser cannot (Safari), zxing-reader.js does, loaded the first time it is needed.
const DATA = 'https://world.openfoodfacts.org', WASM = 'zxing-reader.wasm?v=98354cd653'; // the start of its SHA-256, which sw.js checks
const FORMATS = ['ean_13', 'ean_8', 'upc_a'], WAIT = 12000;

// The number as it is saved: 13 digits, or 8 on a small pack. '' when the check digit is wrong, so a misread or a slip in typing is caught
export function codeOf(text) {
  const d = String(text ?? '').replace(/[\s-]/g, '');
  if (!/^(\d{8}|\d{12,13})$/.test(d) || !Number(d)) return '';
  const sum = [...d].reverse().slice(1).reduce((n, c, i) => n + c * (i % 2 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10 === Number(d.at(-1)) ? (d.length === 12 ? '0' + d : d) : '';
}

const tidy = (s, max) => String(s ?? '').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&').replace(/[\s|]+/g, ' ').trim().slice(0, max);
const within = (v, max) => (v !== null && v !== '' && Number(v) >= 0 && Number(v) <= max ? Number(v) : null);
const tenth = (n) => (n === null ? null : Math.round(n * 10) / 10);

// What Open Food Facts knows, as a food of My foods per 100 g or 100 ml: { food, doubt }, or null when it does not know the product.
// Volunteers type the labels in, so `doubt` says when the energy does not fit the macros
export function foodFrom(json, barcode) {
  const p = json?.product;
  if (!p || json.status === 0) return null;
  const n = p.nutriments ?? {}, get = (k, max) => within(n[k + '_100g'] ?? null, max);
  const kj = get('energy', 4000), kcal = get('energy-kcal', 950) ?? (kj === null ? null : kj / 4.184);
  const protein = get('proteins', 100), carbs = get('carbohydrates', 100), fat = get('fat', 100);
  const name = tidy(p.product_name, 80), brand = tidy(String(p.brands ?? '').split(',')[0], 40), has = name.toLowerCase().includes(brand.toLowerCase());
  const liquid = [p.product_quantity_unit, p.serving_quantity_unit].some((u) => /^(ml|cl|l)$/i.test(u ?? '')) || p.nutrition_data_per === '100ml';
  const sum = protein === null || carbs === null || fat === null ? null : protein * 4 + carbs * 4 + fat * 9 + (get('fiber', 100) ?? 0) * 2;
  const off = (a, b) => Math.abs(a - b) > Math.max(25, b * .2);
  const doubt = kcal !== null && ((sum !== null && !(get('alcohol', 100) > 0) && off(kcal, sum)) || (kj !== null && off(kcal, kj / 4.184)));
  return { food: { name: brand && !has ? `${brand} ${name}`.trim() : name, kcal: kcal === null ? null : Math.round(kcal), protein: tenth(protein), carbs: tenth(carbs), fat: tenth(fat), portion: within(p.serving_quantity ?? null, 1000) || null, liquid, barcode, source: 'Open Food Facts' }, doubt };
}

const FIELDS = 'product_name,brands,product_quantity_unit,serving_quantity,serving_quantity_unit,nutrition_data_per,nutriments';
export async function lookUp(barcode, get = fetch) { // as foodFrom. Throws when it cannot be reached
  const r = await get(`${DATA}/api/v2/product/${barcode}?fields=${FIELDS}`, { signal: AbortSignal.timeout(WAIT), credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('Open Food Facts answered ' + r.status);
  return foodFrom(await r.json(), barcode);
}

async function native() { // the reader of the browser, or null
  try {
    const known = await globalThis.BarcodeDetector?.getSupportedFormats();
    if (!known?.includes('ean_13')) return null;
    const d = new BarcodeDetector({ formats: FORMATS.filter((f) => known.includes(f)) });
    return async (video) => (await d.detect(video)).map((b) => b.rawValue);
  } catch { return null; }
}

async function own() { // zxing, on a still of the picture
  const z = await import('./zxing-reader.js');
  await z.prepareZXingModule({ overrides: { locateFile: () => new URL(WASM, document.baseURI).href }, fireImmediately: true });
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
  return async (video) => {
    const by = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
    c.width = Math.round(video.videoWidth * by); c.height = Math.round(video.videoHeight * by);
    g.drawImage(video, 0, 0, c.width, c.height);
    return (await z.readBarcodesFromImageData(g.getImageData(0, 0, c.width, c.height), { formats: ['EAN13', 'EAN8', 'UPCA'], maxNumberOfSymbols: 1 })).map((b) => b.text);
  };
}

export const SCAN = '<button type="button" class="btn" data-act="scan">Scan barcode</button>';
export const SCAN_ICON = '<button type="button" class="icon scan-icon" data-act="scan" title="Scan barcode" aria-label="Scan barcode"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8V5a1 1 0 0 1 1-1h3M17 4h3a1 1 0 0 1 1 1v3M21 16v3a1 1 0 0 1-1 1h-3M7 20H4a1 1 0 0 1-1-1v-3M7.5 8.5v7M11 8.5v7M13.5 8.5v7M16.5 8.5v7"/></svg></button>';

// eat, from eating.js: { foods, editFood, knownFood, at: the date and meal in view, shut: what a sheet does once it is closed }
export function barcodes({ $, acts, forms, sheet, toast }, eat) {
  let run = null, to = null; // the camera or search that is on, and the date and meal it is for

  function stop() { for (const t of run?.stream?.getTracks() ?? []) t.stop(); run = null; }
  const say = (text) => { const el = $('#sheet [data-scan]'); if (el) el.textContent = text; };

  async function watch() {
    const mine = run = {}, on = () => run === mine;
    if (!navigator.mediaDevices?.getUserMedia) return say('This browser gives no access to a camera. Type the number instead.');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      if (!on()) return stream.getTracks().forEach((t) => t.stop()); // closed before the camera was allowed
      mine.stream = stream;
      const video = $('#sheet video');
      video.srcObject = stream; video.hidden = false; await video.play();
      const read = await native() ?? await own();
      if (!on()) return;
      say('Hold the barcode in front of the camera.');
      let last = '';
      while (on()) {
        const code = video.readyState > 1 && !document.hidden ? (await read(video).catch(() => [])).map(codeOf).find(Boolean) ?? '' : '';
        if (code && code === last && on()) return found(code); // the same number twice in a row
        if (code) last = code;
        await new Promise((done) => setTimeout(done, 120));
      }
    } catch (e) {
      if (!on()) return;
      stop(); const video = $('#sheet video'); if (video) video.hidden = true;
      say(e.name === 'NotAllowedError' ? 'The camera is not allowed for this site. Allow it in the browser\'s settings, or type the number.' : e.name === 'NotFoundError' ? 'No camera was found. Type the number instead.' : 'The camera could not be used. Type the number instead.');
    }
  }

  async function found(code) {
    stop();
    const saved = eat.foods().find((f) => codeOf(f.barcode) === code);
    if (saved) return eat.knownFood(saved, to);
    navigator.vibrate?.(60);
    const mine = run = {}; // closing the sheet, or another number, calls the search off
    const video = $('#sheet video'); if (video) video.hidden = true;
    say(`Looking up ${code}.`);
    let got = null, failed = false;
    try { got = await lookUp(code); } catch { failed = true; }
    if (run !== mine) return;
    run = null;
    eat.editFood(got?.food ?? { barcode: code }, to);
    toast(failed ? 'Open Food Facts cannot be reached. Type the figures from the label, or scan again later.' : !got ? 'Open Food Facts does not have this product. Type the label once and the next scan finds it.' : got.food.kcal === null ? 'This product has no figures yet. Type them from the label once.' : got.doubt ? 'These figures do not add up. Compare them with the label before you save.' : 'Found in Open Food Facts. Compare it with the label before you save.', null, 8000);
  }

  acts.scan = () => {
    stop(); to = { ...eat.at() };
    const then = eat.shut(null);
    sheet(`<div class="shut"><h2>Scan a barcode</h2><button class="btn" data-act="close">Close</button></div><div class="in scan"><video muted playsinline hidden aria-label="Camera"></video><p data-scan role="status">Starting the camera.</p>
      <form data-form="barcode" novalidate><label><span>Or type the number under the barcode</span><input class="field" name="code" inputmode="numeric" maxlength="20" autocomplete="off"></label><p class="problem" role="alert"></p><button class="btn">Look it up</button></form>
      <p class="muted">Product data comes from <a href="https://za.openfoodfacts.org/" target="_blank" rel="noopener">Open Food Facts</a>, under the Open Database License. Volunteers keep it, so check the label.</p></div>`, '', () => { stop(); then(); });
    watch();
  };
  forms.barcode = (f, d, wrong) => {
    const code = codeOf(d.get('code'));
    if (!code) return wrong('That number is not a full barcode. Type all 8, 12 or 13 digits.');
    found(code);
  };
}
