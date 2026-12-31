import { southAfrica } from './sa-food.js';

// Complete saved foods open locally. Only public product names and barcodes go to the catalogues.
// Android's Chrome reads barcodes itself. Where the browser cannot (Safari), zxing-reader.js does, loaded the first time it is needed.
const USDA = 'https://api.nal.usda.gov/fdc/v1';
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
const within = (v, max) => ((typeof v === 'number' || (typeof v === 'string' && v.trim())) && Number(v) >= 0 && Number(v) <= max ? Number(v) : null);
const tenth = (n) => (n === null ? null : Math.round(n * 10) / 10);

// What Open Food Facts knows, as a food of My foods per 100 g or 100 ml: { food, doubt }, or null when it does not know the product.
// Volunteers type the labels in, so `doubt` says when the energy does not fit the macros
export function foodFrom(json, barcode) {
  const p = json?.product;
  if (!p || json.status === 0) return null;
  const n = p.nutriments ?? {}, serving = within(p.serving_quantity, 1000);
  function get(k, max) {
    const value = within(n[k + '_100g'], max);
    if (value !== null || !serving || !/^(g|ml)$/i.test(p.serving_quantity_unit)) return value;
    const amount = within(n[k + '_serving'], max * serving / 100);
    return amount === null ? null : amount * 100 / serving;
  }
  const kj = get('energy-kj', 4000) ?? get('energy', 4000), kcal = get('energy-kcal', 950) ?? (kj === null ? null : kj / 4.184);
  const protein = get('proteins', 100), carbs = get('carbohydrates', 100), fat = get('fat', 100);
  const name = tidy(p.product_name || p.product_name_en, 80), brand = brandOf(p), has = name.toLowerCase().includes(brand.toLowerCase());
  const liquid = [p.product_quantity_unit, p.serving_quantity_unit].some((u) => /^(ml|cl|l)$/i.test(u ?? '')) || p.nutrition_data_per === '100ml';
  const sum = protein === null || carbs === null || fat === null ? null : protein * 4 + carbs * 4 + fat * 9 + (get('fiber', 100) ?? 0) * 2;
  const off = (a, b) => Math.abs(a - b) > Math.max(25, b * .2);
  const doubt = kcal !== null && ((sum !== null && !(get('alcohol', 100) > 0) && off(kcal, sum)) || (kj !== null && off(kcal, kj / 4.184)));
  return { food: { name: brand && !has ? `${brand} ${name}`.trim() : name, kcal: kcal === null ? null : Math.round(kcal), protein: tenth(protein), carbs: tenth(carbs), fat: tenth(fat), portion: within(p.serving_quantity ?? null, 1000) || null, liquid, barcode, source: 'Open Food Facts' }, doubt };
}

const brandOf = (p) => tidy(String(p.brands ?? '').split(',')[0].replace(/^[a-z]{2}:/i, ''), 40);
const FIELDS = 'code,product_name,product_name_en,brands,product_quantity_unit,serving_quantity,serving_quantity_unit,nutrition_data_per,nutriments';
const keys = ['kcal', 'protein', 'carbs', 'fat'];
const count = (food) => keys.filter((k) => Number.isFinite(food?.[k])).length;
const complete = (food) => count(food) === keys.length;
const disagree = (a, b) => keys.some((k) => a[k] != null && b[k] != null && Math.abs(a[k] - b[k]) > (k === 'kcal' ? 2 : .5));
// One missing macro, worked out from the energy that the others leave: { key, value }, or null when that would be a guess.
// Fibre has 2 kcal per g. In a drink the rest may be alcohol, so there it only counts when nothing is left
const PER = { protein: 4, carbs: 4, fat: 9 };
export function remainder(food, { fibre = null, alcohol = null } = {}) {
  const gone = Object.keys(PER).filter((k) => food?.[k] == null), [key] = gone;
  if (gone.length !== 1 || food.kcal == null || alcohol > 0) return null;
  const others = Object.keys(PER).filter((k) => k !== key), left = food.kcal - others.reduce((n, k) => n + food[k] * PER[k], 0) - (fibre ?? 0) * 2;
  if (left < -Math.max(10, food.kcal * .05) || (food.liquid && left > 5)) return null;
  const value = tenth(Math.max(0, left) / PER[key]);
  return value + others.reduce((n, k) => n + food[k], 0) > 101 ? null : { key, value };
}
const identity = (name) => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const gtin = (code) => /^\d{8,14}$/.test(code) ? String(code).padStart(14, '0') : '';

function usda(row, barcode) {
  // FoodData Central branded search values are normalized, not amounts per serving.
  const unit = String(row.servingSizeUnit).toLowerCase();
  if (!['g', 'grm', 'ml', 'mlt'].includes(unit)) return null;
  const n = {};
  for (const nutrient of Array.isArray(row.foodNutrients) ? row.foodNutrients : []) {
    const { nutrientId, value, unitName } = nutrient ?? {};
    const key = { 1003: 'proteins', 1004: 'fat', 1005: 'carbohydrates', 1008: 'energy-kcal' }[nutrientId];
    if (key && String(unitName).toUpperCase() === (key === 'energy-kcal' ? 'KCAL' : 'G')) n[key + '_100g'] = value;
  }
  // The full USDA label has per-serving figures, unlike the search summary.
  for (const [field, key] of Object.entries({ calories: 'energy-kcal', protein: 'proteins', carbohydrates: 'carbohydrates', fat: 'fat' })) {
    n[key + '_serving'] = row.labelNutrients?.[field]?.value;
  }
  const result = foodFrom({ product: { product_name: row.description, brands: row.brandName,
    serving_quantity: row.servingSize, serving_quantity_unit: unit.startsWith('ml') ? 'ml' : 'g', nutriments: n } }, barcode);
  result.food.source = 'USDA FoodData Central';
  return result;
}

export async function lookUp(barcode, get = fetch, { signal, progress, page } = {}) {
  let failed = false;
  async function request(url) {
    try {
      signal?.throwIfAborted();
      const timeout = AbortSignal.timeout(url.startsWith(DATA) ? WAIT : 6000);
      const r = await get(url, { signal: signal && AbortSignal.any ? AbortSignal.any([signal, timeout]) : timeout, credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(String(r.status));
      return await r.json();
    } catch (e) {
      if (signal?.aborted) throw e;
      failed = true;
      return null;
    }
  }
  const data = await request(`${DATA}/api/v2/product/${barcode}?fields=${FIELDS}`);
  const product = data?.product;
  const id = gtin(barcode);
  let best = product?.code && gtin(product.code) !== id ? null : foodFrom(data, barcode);
  if (complete(best?.food) && !best.doubt) return best;
  const name = best?.food.name, brand = best && brandOf(product);
  progress?.(name);
  function consider(next) {
    if (!next || (!count(next.food) && (best || !next.food.name))) return;
    if (best && best.food.liquid !== next.food.liquid &&
        (count(best.food) || product?.product_quantity_unit || product?.serving_quantity_unit || product?.nutrition_data_per)) return;
    if (!best || !count(best.food) || (best.doubt && !next.doubt && complete(next.food))) {
      if (best?.food.liquid === next.food.liquid) next.food.portion = best.food.portion ?? next.food.portion;
      if (best && disagree(best.food, next.food)) next.conflict = true;
      best = next;
      if (name) best.food.name = name;
      return;
    }
    const f = best.food, other = next.food;
    if (next.doubt) return;
    const missing = keys.filter((k) => f[k] == null && other[k] != null);
    if (!missing.length) return;
    // Avoid splicing together different formulations of the same barcode.
    const conflict = disagree(f, other);
    if (conflict && !complete(other)) return;
    if (conflict) {
      next.conflict = true;
      best = next;
      other.name = name || other.name;
      other.portion = f.portion ?? other.portion;
    } else {
      for (const k of missing) f[k] = other[k];
      if (complete(f)) {
        const sum = 4 * (f.protein + f.carbs) + 9 * f.fat;
        best.doubt ||= Math.abs(f.kcal - sum) > Math.max(25, sum * .2);
      }
      if (f.source !== other.source) f.source += ' + ' + other.source;
    }
  }
  let detailId, unavailable = false;
  async function branded(query) {
    if (unavailable) return;
    const json = await request(`${USDA}/foods/search?api_key=DEMO_KEY&dataType=Branded&pageSize=25&query=` + encodeURIComponent(query));
    if (!json) unavailable = true;
    for (const row of Array.isArray(json?.foods) ? json.foods : []) {
      if (!id || gtin(row?.gtinUpc) !== id) continue;
      consider(usda(row, barcode));
      if (Number.isSafeInteger(row.fdcId)) detailId ??= row.fdcId;
    }
  }
  const done = () => complete(best?.food) && !best.doubt;
  const searchFor = (q) => request(`https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&fields=${FIELDS}&page_size=24`);
  await branded(id);
  if (done()) return best;
  // Search the literal retail code separately. Appending the name can hide UPC matches.
  const retail = barcode.length === 13 && barcode.startsWith('0') ? barcode.slice(1) : barcode;
  async function finishUSDA() {
    if (!detailId) await branded(retail);
    if (!detailId && retail !== barcode && !done()) await branded(barcode);
    if (!detailId && name && !done()) await branded(name);
    if (!detailId || done()) return;
    const label = await request(`${USDA}/food/${detailId}?api_key=DEMO_KEY`);
    if (gtin(label?.gtinUpc) === id) consider(usda(label, barcode));
  }
  const [, search] = await Promise.all([finishUSDA(), searchFor(name || barcode)]);
  let suggestion;
  for (const hit of Array.isArray(search?.hits) ? search.hits : []) {
    const code = codeOf(hit?.code);
    if (!code) continue;
    const candidate = foodFrom({ product: hit }, code);
    if (gtin(code) === id) consider(candidate);
    else if (!suggestion && brand && identity(brand) === identity(brandOf(hit)) &&
      identity(name) === identity(candidate.food.name) && identity(name) !== identity(brand) &&
      complete(candidate.food) && !candidate.doubt && candidate.food.liquid === best.food.liquid) {
      suggestion = candidate.food;
    }
  }
  if (name && !done()) {
    const exact = await searchFor(barcode);
    for (const hit of Array.isArray(exact?.hits) ? exact.hits : []) {
      if (gtin(hit?.code) === id) consider(foodFrom({ product: hit }, barcode));
    }
  }
  const worked = () => (best && !best.doubt && !best.conflict ? remainder(best.food, { fibre: within(product?.nutriments?.fiber_100g, 100), alcohol: within(product?.nutriments?.alcohol_100g, 100) }) : null);
  if (page && !complete(best?.food) && !worked() && !signal?.aborted) { // the shops take up to 16 seconds, so not for a figure that the energy gives
    const query = best?.food.name || name;
    progress?.(query, true);
    const sa = await southAfrica(barcode, query, page, signal);
    if (sa.exact) {
      const food = { kcal: null, protein: null, carbs: null, fat: null, portion: null, liquid: false, ...sa.exact };
      if (!best) best = { food, doubt: false };
      else if (food.kcal != null && food.liquid !== best.food.liquid && (count(best.food) || product?.product_quantity_unit || product?.serving_quantity_unit || product?.nutrition_data_per)) {
        suggestion = food;
      } else consider({ food, doubt: false });
    }
    if (sa.suggestion && !complete(best?.food) && !suggestion?.url) suggestion = sa.suggestion;
  }
  if (!best && failed) throw new Error('Catalogue unavailable');
  if (suggestion && !complete(best.food)) best.suggestion = suggestion;
  const extra = worked();
  if (extra) best.extra = extra; // apart from the food, as it is not a figure of the label
  return best;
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
export const SCAN_PATH = '<path d="M3 8V5a1 1 0 0 1 1-1h3M17 4h3a1 1 0 0 1 1 1v3M21 16v3a1 1 0 0 1-1 1h-3M7 20H4a1 1 0 0 1-1-1v-3M7.5 8.5v7M11 8.5v7M13.5 8.5v7M16.5 8.5v7"/>';
// The i in the title of a window, which shows and hides its small print
export const ABOUT = '<button type="button" class="icon about-btn" data-act="about" aria-expanded="false" aria-label="Information" title="Information"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5h.01"/></svg></button>';
export const SCAN_ICON = '<button type="button" class="icon scan-icon" data-act="scan" title="Scan barcode" aria-label="Scan barcode"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8V5a1 1 0 0 1 1-1h3M17 4h3a1 1 0 0 1 1 1v3M21 16v3a1 1 0 0 1-1 1h-3M7 20H4a1 1 0 0 1-1-1v-3M7.5 8.5v7M11 8.5v7M13.5 8.5v7M16.5 8.5v7"/></svg></button>';

// eat, from eating.js: { foods, editFood, knownFood, at: the date and meal in view, shut: what a sheet does once it is closed }
export function barcodes({ $, acts, forms, sheet, toast, page }, eat) {
  let run = null, to = null; // the camera or search that is on, and the date and meal it is for

  function stop() { run?.controller?.abort(); for (const t of run?.stream?.getTracks() ?? []) t.stop(); run = null; }
  const say = (text) => { const el = $('#sheet [data-scan]'); if (el) el.textContent = text; };

  const finder = (on) => { const el = $('#sheet .viewfinder'); if (el) el.hidden = !on; }; // the picture of the camera, with the frame on it

  async function watch() {
    const mine = run = {}, on = () => run === mine;
    if (!navigator.mediaDevices?.getUserMedia) return say('This browser gives no access to a camera. Type the number instead.');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      if (!on()) return stream.getTracks().forEach((t) => t.stop()); // closed before the camera was allowed
      mine.stream = stream;
      const video = $('#sheet video');
      video.srcObject = stream; finder(true); await video.play();
      const read = await native() ?? await own();
      if (!on()) return;
      say('');
      let last = '';
      while (on()) {
        const code = video.readyState > 1 && !document.hidden ? (await read(video).catch(() => [])).map(codeOf).find(Boolean) ?? '' : '';
        if (code && code === last && on()) return found(code); // the same number twice in a row
        if (code) last = code;
        await new Promise((done) => setTimeout(done, 120));
      }
    } catch (e) {
      if (!on()) return;
      stop(); finder(false);
      say(e.name === 'NotAllowedError' ? 'The camera is not allowed for this site. Allow it in the browser\'s settings, or type the number.' : e.name === 'NotFoundError' ? 'No camera was found. Type the number instead.' : 'The camera could not be used. Type the number instead.');
    }
  }

  async function found(code) {
    stop();
    const saved = eat.foods().find((f) => codeOf(f.barcode) === code);
    if (saved && complete(saved)) return eat.knownFood(saved, to);
    navigator.vibrate?.(60);
    const mine = run = { controller: new AbortController() }; // closing the sheet, or another number, calls the search off
    finder(false);
    say(`Looking up ${code}.`);
    let got = null, failed = false;
    try {
      got = await lookUp(code, fetch, {
        signal: mine.controller.signal, page,
        progress: (name, local) => { if (run === mine) say(`Checking ${local ? 'South African shops and manufacturers' : 'other sources'} for ${name || code}.`); }
      });
    } catch { failed = true; }
    if (run !== mine) return;
    run = null;
    // A saved piece can only use weight-based data when its weight is known.
    function forSaved(food) {
      if (!saved?.each || !food) return food;
      if (food.liquid || !saved.portion) return null;
      const piece = { ...food };
      for (const k of keys) if (food[k] != null) {
        const amount = food[k] * saved.portion / 100;
        piece[k] = k === 'kcal' ? Math.round(amount) : tenth(amount);
      }
      return piece;
    }
    function open(food) { // the figures that it still leaves empty
      if (got?.extra && food === got.food) food = { ...food, [got.extra.key]: got.extra.value, source: `${food.source}, ${got.extra.key} worked out from the energy` };
      const empty = (f) => keys.filter((k) => f?.[k] == null);
      if (!saved) { eat.editFood(food ?? { barcode: code }, to); return empty(food); }
      // Leave the saved label intact until the user explicitly updates it.
      food = forSaved(food);
      const news = {};
      if (food?.liquid === saved.liquid) {
        for (const k of keys) if (saved[k] == null && food[k] != null) news[k] = food[k];
      }
      if (!Object.keys(news).length) { eat.editFood({ ...saved }, { ...to, edit: saved }); return empty(saved); }
      eat.editFood({ ...saved, ...news, source: food.source.startsWith(saved.source ?? '') ? food.source : `${saved.source} + ${food.source}` }, { ...to, edit: saved });
      return empty({ ...saved, ...news });
    }
    // Local name matches stay on the device. Never silently treat a name as a barcode.
    const base = got?.food ?? (saved?.each ? null : saved);
    const matches = (f) => !f.each && complete(f) && !!identity(base.name) && identity(f.name) === identity(base.name) &&
      !!f.liquid === base.liquid && !disagree(base, f) && (!saved || !disagree(saved, f));
    let alt = got?.suggestion, local;
    if (!alt && !saved?.each && base?.name && !complete(base)) {
      alt = eat.foods().find(matches);
      if (alt) local = 'My foods';
      else if (!base.liquid) {
        const ingredient = eat.ingredients?.().find(matches);
        if (ingredient) alt = { ...ingredient, liquid: false };
        if (alt) local = 'Ingredient Macros';
      }
    }
    if (alt && (!saved || (forSaved(alt) && saved.liquid === alt.liquid))) {
      acts['scan-label'] = () => open(base);
      acts['scan-match'] = () => open({ ...base, ...Object.fromEntries(keys.map((k) => [k, local ? base[k] ?? alt[k] : alt[k]])),
        liquid: alt.liquid, portion: alt.liquid === base.liquid ? base.portion : null,
        source: local ? `${base.source} + ${local} (label checked)` : alt.url ? alt.source + ' (label confirmed)' : `Open Food Facts (similar product ${alt.barcode})` });
      sheet(`<div class="shut"><h2>Check the label</h2><button class="btn" data-act="close">Close</button></div>
        <div class="in"><p data-match></p><p data-origin></p>
        <p>Per 100 ${alt.liquid ? 'ml' : 'g'} &middot; ${alt.kcal} kcal &middot; ${alt.protein} g protein &middot; ${alt.carbs} g carbs &middot; ${alt.fat} g fat</p>
        <div class="row"><button class="btn" data-act="scan-label">Enter from label</button><button class="btn" data-act="scan-match">These match my label</button></div></div>`, '', eat.shut(null));
      $('#sheet [data-match]').textContent = `${base.name} - Scanned ${code}`;
      const origin = $('#sheet [data-origin]');
      if (local) origin.textContent = local + ' has the same name. Check these figures against the pack before filling the gaps.';
      else if (alt.url) {
        const link = document.createElement('a');
        link.href = alt.url; link.target = '_blank'; link.rel = 'noopener noreferrer';
        link.textContent = alt.source + ' - ' + alt.name;
        origin.append(link, alt.barcode === code ? ' uses different units. Confirm the amounts and units on your pack.' : ' matches by name only. Check the recipe and amounts on your pack.');
      } else origin.textContent = 'Open Food Facts has the same brand and name under a different barcode, ' + alt.barcode + '. The recipe may differ.';
      return;
    }
    const missing = open(got?.food);
    const scanned = forSaved(got?.food);
    const conflict = got?.conflict || (saved && scanned && (saved.liquid !== scanned.liquid || disagree(saved, scanned)));
    const doubt = saved?.each && !scanned ? 'Check the label per piece. A known piece weight and figures per 100 g are needed to convert it.' : conflict ? 'The figures differ between records. Check the amounts and units against your label.' : failed ? 'Could not reach all food databases. Check the label or try again later.' : !got ? 'No product found. Enter the label once to save it.' : missing.length ? `Missing ${missing.join(', ')}. Check the label before saving.` : got.doubt ? 'These figures do not add up. Compare them with the label before you save.' : '';
    if (doubt) toast(doubt, null, 8000);
  }

  acts.about = (b) => { const el = $('#sheet .about'); el.hidden = !el.hidden; b.setAttribute('aria-expanded', String(!el.hidden)); };
  acts.scan = () => {
    stop(); to = { ...eat.at() };
    const then = eat.shut(null);
    sheet(`<div class="shut"><h2>Scan a barcode</h2>${ABOUT}<button class="btn" data-act="close">Close</button></div><div class="in scan"><p class="about muted small" hidden>Product data comes from <a href="https://za.openfoodfacts.org/" target="_blank" rel="noopener">Open Food Facts</a>, under the Open Database License. If figures are missing or inconsistent, the barcode and public product name may also be searched in USDA FoodData Central, Open Food Facts and South African supermarket and manufacturer sites. Check the label.</p>
      <div class="viewfinder" hidden><video muted playsinline aria-label="Camera"></video><div class="aim" aria-hidden="true"><svg viewBox="0 0 220 100" preserveAspectRatio="none"><path d="M12 0v100M20 0v100M36 0v100M48 0v100M56 0v100M74 0v100M84 0v100M100 0v100M108 0v100M126 0v100M138 0v100M146 0v100M164 0v100M174 0v100M190 0v100M208 0v100"/></svg><i></i></div></div><p data-scan role="status">Starting the camera.</p>
      <form data-form="barcode" novalidate><label><span>Or type the barcode number:</span><input class="field" name="code" inputmode="numeric" maxlength="20" autocomplete="off"></label><p class="problem" role="alert"></p><button class="btn">Look it up</button></form></div>`, '', () => { stop(); then(); });
    watch();
  };
  forms.barcode = (f, d, wrong) => {
    const code = codeOf(d.get('code'));
    if (!code) return wrong('That number is not a full barcode. Type all 8, 12 or 13 digits.');
    found(code);
  };
}
