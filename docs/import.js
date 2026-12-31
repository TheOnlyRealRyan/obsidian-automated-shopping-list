// A recipe from a link: the script in the vault owner's Google account reads the web page, and this file finds the recipe in it.
// Nearly every recipe site describes its recipes for search engines, as JSON-LD or as itemprop attributes. That is what is read.
import { takeButton } from './take.js';
import { shrink } from './photo.js';
import { svg } from './lean.js';
import { TYPES, cleanName } from './vault.js';

const list = (v) => (Array.isArray(v) ? v : v === undefined || v === null || v === '' ? [] : [v]);
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', deg: '°', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', frac12: '½', frac14: '¼', frac34: '¾', times: '×', eacute: 'é', egrave: 'è', ecirc: 'ê', agrave: 'à', acirc: 'â', aacute: 'á', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', ccedil: 'ç', ouml: 'ö', uuml: 'ü', auml: 'ä' };
const char = (n) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '');
const decode = (s) => s.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, d, x, name) => (d ? char(Number(d)) : x ? char(parseInt(x, 16)) : NAMED[name] ?? all));

// Plain lines from text that may hold HTML, sometimes encoded twice
const linesOf = (v) => decode(decode(String(v ?? '')).replace(/<br\s*\/?>|<\/(?:p|li|div|h\d)>/gi, '\n').replace(/<\/?[a-z][^>]*>/gi, ''))
  .split(/\n/).map((l) => l.replace(/[\s\u200b\ufeff]+/g, ' ').trim()).filter(Boolean);
const line = (v) => linesOf(v).join(' ');

const typeIs = (o, type) => list(o['@type']).some((t) => String(t).split(/[/#]/).pop() === type);

function parse(block) {
  for (const text of [block, block.replace(/[\u0000-\u001f]+/g, ' '), decode(block)]) { try { return JSON.parse(text.trim().replace(/;$/, '')); } catch { /* the next way */ } }
  return null;
}

function recipesIn(o, out = [], deep = 0) {
  if (!o || typeof o !== 'object' || deep > 12) return out;
  if (!Array.isArray(o) && typeIs(o, 'Recipe')) out.push(o);
  for (const v of Object.values(o)) recipesIn(v, out, deep + 1);
  return out;
}

const bullet = /^(?:[▢☐□•*·]\s*|[-–]\s+)+/;
const ingredient = (v) => line(v).replace(bullet, '').replace(/^#+\s*/, '').replace(/\s+([,.;)])/g, '$1').replace(/\(\s+/g, '(');
const step = (v) => v.replace(bullet, '').replace(/^(?:step\s*)?\d{1,2}\s*[.):]\s+/i, '');

function steps(v) { // text, a list of steps, or sections with steps of their own
  const out = [];
  for (const s of list(v)) {
    if (typeof s !== 'object') {
      const all = linesOf(s);
      out.push(...(all.length === 1 ? all[0].split(/\s+(?=\d{1,2}[.)]\s+[A-Z])/) : all).map(step));
    } else if (s && s.itemListElement) {
      const inside = steps(s.itemListElement), name = typeIs(s, 'HowToSection') ? line(s.name).replace(/[:.]+$/, '') : '';
      if (inside.length && name) inside[0] = `${name}: ${inside[0]}`;
      out.push(...inside);
    } else if (s) out.push(...(s.item ? steps(s.item) : linesOf(s.text || s.name || s.description).map(step)));
  }
  return out.filter(Boolean);
}

function minutesIn(v) { // "PT1H30M" and what sites make of it
  const m = String(list(v)[0] ?? '').trim().match(/^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:[\d.]+S)?)?$/i);
  return m ? Math.round((Number(m[1]) || 0) * 1440 + (Number(m[2]) || 0) * 60 + (Number(m[3]) || 0)) : 0;
}
export function timeText(n) { // as the vault writes it: "1 h 30 min"
  const d = Math.floor(n / 1440), h = Math.floor((n % 1440) / 60), m = n % 60;
  return [d && `${d} ${d === 1 ? 'day' : 'days'}`, h && `${h} h`, m && `${m} min`].filter(Boolean).join(' ');
}

function servings(v) {
  const all = list(v).map(line).filter((s) => /\d/.test(s)), s = all.find((x) => /[a-z]/i.test(x)) ?? all[0] ?? '';
  return s.replace(/^(?:serves|servings?|makes|yields?)\s*:?\s*/i, '').replace(/\s*(?:servings?|people|persons?|portions?)\.?$/i, '');
}

const MEAT = { chicken: /\bchicken\b/i, beef: /\b(?:beef|steak|brisket)\b/i, lamb: /\blamb\b/i, pork: /\b(?:pork|bacon|gammon)\b/i, seafood: /\b(?:fish|salmon|tuna|prawns?|shrimp|hake|calamari|seafood)\b/i };

const CUISINES = `Afghan|African|Albanian|Algerian|American|Andean|Angolan|Argentinian|Armenian|Asian|Australian|Austrian|Azerbaijani|Bahamian|Bangladeshi|Barbadian|Basque|Belarusian|Belgian|Belizean|Beninese|Bhutanese|Bolivian|Bosnian|Botswanan|Brazilian|British|Bruneian|Bulgarian|Burmese|Burundian|Cajun|Cambodian|Cameroonian|Canadian|Cantonese|Cape Malay|Cape Verdean|Caribbean|Catalan|Central American|Central Asian|Chilean|Chinese|Colombian|Congolese|Costa Rican|Creole|Croatian|Cuban|Cypriot|Czech|Danish|Dominican|Dutch|East African|East Asian|Eastern European|Ecuadorian|Egyptian|Emirati|English|Eritrean|Estonian|Ethiopian|European|Fijian|Filipino|Finnish|French|Fusion|Georgian|German|Ghanaian|Greek|Guatemalan|Haitian|Hawaiian|Honduran|Hong Kong|Hungarian|Icelandic|Indian|Indonesian|International|Iranian|Iraqi|Irish|Israeli|Italian|Ivorian|Jamaican|Japanese|Jewish|Jordanian|Kazakh|Kenyan|Korean|Kurdish|Laotian|Latin American|Latvian|Lebanese|Levantine|Libyan|Lithuanian|Macedonian|Malagasy|Malawian|Malaysian|Malian|Maltese|Mauritian|Mediterranean|Mexican|Middle Eastern|Moldovan|Mongolian|Moroccan|Mozambican|Namibian|Native American|Nepalese|New Zealand|Nicaraguan|Nigerian|Nordic|North African|North American|North Indian|Norwegian|Pakistani|Palestinian|Panamanian|Paraguayan|Persian|Peruvian|Polish|Polynesian|Portuguese|Puerto Rican|Romanian|Russian|Rwandan|Salvadoran|Samoan|Saudi Arabian|Scandinavian|Scottish|Senegalese|Serbian|Sichuan|Sicilian|Singaporean|Slovak|Slovenian|Somali|South African|South American|South Asian|South Indian|Southeast Asian|Southern US|Southwestern US|Spanish|Sri Lankan|Sudanese|Swedish|Swiss|Syrian|Taiwanese|Tanzanian|Tex-Mex|Thai|Tibetan|Trinidadian|Tunisian|Turkish|Ugandan|Ukrainian|Uruguayan|Uzbek|Venezuelan|Vietnamese|Welsh|West African|Yemeni|Zambian|Zimbabwean`.split('|');

export function inferTypes(name, ingredients, category = '', diet = '') {
  const types = new Set();
  const label = name + ' ' + category;
  if (/\b(?:desserts?|cakes?|cookies?|brownies?|pudding|ice cream|cheesecake|cupcakes?|mousse)\b/i.test(label) && !/\b(?:fish|crab|salmon|potato|rice) cakes?\b/i.test(label)) types.add('dessert');
  if (/\b(?:drinks?|beverages?|cocktails?|smoothies?|milkshakes?|lemonade|mocktails?)\b/i.test(label)) types.add('drink');
  if (/\b(?:seasoning|spice (?:mix|blend)|dry rub)\b/i.test(label)) types.add('spice');
  if (/\bside dish(?:es)?\b/i.test(category)) types.add('side');
  const veg = /\b(?:vegetarian|vegan|meatless|plant-based)\b/i.test(label) || /VegetarianDiet|VeganDiet/i.test(diet);
  if (veg) types.add('vegetarian');
  else if (!['drink', 'spice', 'dessert'].some(t => types.has(t))) {
    const main = (name + '\n' + ingredients).replace(/\b(?:chicken|beef|fish|pork|lamb)\s+(?:stock|broth|bouillon|sauce|seasoning|flavou?r)\b/gi, '');
    for (const [type, re] of Object.entries(MEAT)) if (re.test(main)) types.add(type);
    if (/\b(?:ham|prosciutto|pancetta|chorizo)\b/i.test(main)) types.add('pork');
    if (/\b(?:cod|tilapia|crab|lobster|scallops?|mussels?|sardines?|trout|anchovies)\b/i.test(main)) types.add('seafood');
    if (!types.size && /\b(?:tofu|tempeh|lentils?|chickpeas?|paneer)\b/i.test(main)
        && !/\b(?:broth|gelatin|turkey|duck|sausage|meat|chicken|beef|pork|fish|lamb)\b/i.test(ingredients)) types.add('vegetarian');
  }
  return TYPES.filter(t => types.has(t));
}

/** What the script found on the page -> the fields of the recipe form, or null when the page describes no recipe. */
export function readPage({ url, blocks = [], page = '' }, readHtml = microdata) {
  const found = blocks.flatMap((b) => recipesIn(parse(b)));
  if (!found.length && page) found.push(...list(readHtml(page)));
  const count = (r) => list(r.recipeIngredient ?? r.ingredients).length + list(r.recipeInstructions).length;
  const r = found.sort((a, b) => count(b) - count(a))[0];
  if (!r) return null;
  const name = cleanName(line(r.name || r.headline)).slice(0, 100).trim(), total = minutesIn(r.totalTime) || minutesIn(r.prepTime) + minutesIn(r.cookTime);
  const given = list(r.recipeIngredient ?? r.ingredients);
  const out = {
    name, source: url, time: timeText(total), servings: servings(r.recipeYield ?? r.yield), cuisine: line(list(r.recipeCuisine)[0]).split(',')[0].trim(),
    ingredients: (given.length === 1 ? linesOf(given[0]) : given).map(ingredient).filter(Boolean).join('\n'),
    directions: steps(r.recipeInstructions).join('\n'),
  };
  out.types = inferTypes(name, out.ingredients, list(r.recipeCategory).join(' '), list(r.suitableForDiet).join(' '));
  // Older Allrecipes readers included the finished dish only on the last step.
  const last = list(r.recipeInstructions).at(-1);
  const photo = list(r.image)[0] || (/^https:\/\/www\.allrecipes\.com\/recipe\//i.test(url) && list(last?.image)[0]);
  if (typeof photo === 'string' && /^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(photo)) out.image = photo;
  else if (url && photo) {
    try {
      const src = typeof photo === 'string' ? photo : photo.url || photo.contentUrl;
      const link = new URL(src, url);
      if (src && link.protocol === 'https:' && link.origin === new URL(url).origin && !link.username && !link.password) out.photoUrl = link.href;
    } catch { /* invalid optional image */ }
  }
  const source = r.url || r.mainEntityOfPage?.['@id'];
  if (!url && typeof source === 'string' && /^https?:\/\/[^\s]+$/i.test(source)) out.source = source;
  return out.ingredients || out.directions ? out : null;
}

function microdata(html) { // older sites: <li itemprop="recipeIngredient">. The page is only read, nothing in it runs or loads
  const doc = new DOMParser().parseFromString(html, 'text/html'), root = doc.querySelector('[itemtype*="schema.org/Recipe" i]');
  if (!root) return null;
  const all = (...names) => names.flatMap((n) => [...root.querySelectorAll(`[itemprop~="${n}"]`)]);
  const value = (el) => el && (el.getAttribute('content') || el.getAttribute('datetime') || el.textContent);
  const one = (n) => value(all(n)[0]);
  return {
    name: one('name'), totalTime: one('totalTime'), prepTime: one('prepTime'), cookTime: one('cookTime'), recipeYield: one('recipeYield'), recipeCuisine: one('recipeCuisine'), recipeCategory: one('recipeCategory'),
    recipeIngredient: all('recipeIngredient', 'ingredients').map(value), recipeInstructions: all('recipeInstructions').map((el) => el.innerHTML),
  };
}

export const linkIn = (text) => String(text ?? '').match(/https?:\/\/[^\s<>"]+/i)?.[0] ?? (/^[\w-]+(\.[\w-]+)+\/\S*$/.test(String(text ?? '').trim()) ? 'https://' + text.trim() : '');

const LABELS = { name: 'name', ingredients: 'ingredients', directions: 'directions', time: 'time', servings: 'servings' };
const andList = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' or ' + a.at(-1) : a[0]);

// Read only JSON-LD from disk. Never render the saved HTML or load its resources.
export function readSaved(text, url = '') {
  const blocks = text.trimStart().startsWith('<')
    ? [...text.matchAll(/<script\b[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script\s*>/gi)].map(m => m[1])
    : [text];
  return readPage({ blocks, url });
}

// The optional Windows reader handles only public Allrecipes recipe paths.
// It never receives the site's session key, URL tracking parameters or fragments.
export async function fetchRecipe(url, store, request = fetch) {
  const target = new URL(url);
  if (/^(www\.)?allrecipes\.com$/.test(target.host) &&
      /^\/(?:recipe\/\d+(?:\/[a-z0-9-]+)?|[a-z0-9-]+-\d+)\/?$/i.test(target.pathname)) {
    try {
      const read = () => request('http://127.0.0.1:47831/recipe', {
        method: 'POST', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: 'https://www.allrecipes.com' + target.pathname }),
        signal: AbortSignal.timeout(18000),
      });
      let response = await read();
      // The reader reports a transient publisher failure as 502.
      if (response.status === 502) {
        await new Promise(resolve => setTimeout(resolve, 800));
        response = await read();
      }
      if (response.ok) {
        const recipe = readPage({ url, blocks: [await response.text()] });
        if (recipe?.ingredients && recipe.directions) return { recipe };
      }
    } catch { /* The reader may be unavailable on this device. */ }
  }
  const answer = await store.ask('page', { url });
  return { refused: answer.refused, recipe: answer.refused ? null : readPage({ ...answer, url }) };
}

export function importing({ $, esc, store, forms, acts }) {
  let filled = {}, manual = false, image = '', picked = false;
  const put = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
  const tick = (form, types) => {
    if (!manual) for (const box of form.querySelectorAll('[name=types]')) box.checked = types.includes(box.value);
  };
  const preview = (value) => {
    image = value;
    const panel = $('#dish-preview');
    panel.hidden = !value;
    if (value) $('img', panel).src = value;
    else $('img', panel).removeAttribute('src');
  };
  acts['remove-import-photo'] = () => { picked = false; preview(''); };
  acts['pick-recipe'] = b => b.form.elements[b.dataset.pick].click();

  forms.link = async (f, d, say) => {
    const source = $('#from', f), url = linkIn(source.value), done = $('[role=status]', f), form = $('[data-form=recipe]');
    const scan = d.get('scan')?.name ? d.get('scan') : null;
    const dish = d.get('dish')?.name ? d.get('dish') : null;
    const file = dish || scan || (d.get('saved')?.name ? d.get('saved') : null);
    const controls = [...f.querySelectorAll('button'), $('.save button', form)];
    say(''); done.textContent = '';
    if (!url && !file) return say('Paste a recipe link, choose a saved copy or scan a recipe.');
    f.elements.saved.value = ''; f.elements.scan.value = ''; f.elements.dish.value = '';
    if (file && file.size > (scan ? 20000000 : 10000000)) return say('Choose a file smaller than ' + (scan ? 20 : 10) + ' MB.');
    if (f.ariaBusy === 'true') return;
    f.ariaBusy = 'true';
    for (const button of controls) button.disabled = true;
    source.readOnly = true;
    done.textContent = 'Reading recipe…';
    const raw = $('[data-scan-text]', f);
    if (!dish) raw.hidden = true;
    try {
      if (dish) {
        const data = await shrink(dish);
        if (form.isConnected) {
          picked = true; preview(data);
          done.textContent = 'Photo ready to save with the recipe.';
          source.dispatchEvent(new Event('input', { bubbles: true }));
        }
        return;
      }
      let got, refused, missingPhoto = false;
      if (scan) {
        const { scanRecipe, parseScan } = await import('./scan.js');
        const text = await scanRecipe(scan, message => { done.textContent = message; });
        if (!form.isConnected) return;
        if (!text) throw Error('No text found. Try a clearer photo in good light.');
        raw.hidden = false; $('textarea', raw).value = text;
        got = parseScan(text);
        got.name = cleanName(got.name).slice(0, 100);
        got.types = inferTypes(got.name, got.ingredients);
        if (!got.ingredients && !got.directions) {
          raw.open = true;
          throw Error('Check the scanned text below. No ingredient or direction sections were found.');
        }
      } else if (file) got = readSaved(await file.text());
      else ({ recipe: got, refused } = await fetchRecipe(url, store));
      if (!form.isConnected) return;
      if (!got) {
        const code = String(refused).match(/^The site answered (\d{3})$/)?.[1];
        throw Error(file ? 'No recipe found. Choose a saved HTML or recipe JSON file.' :
          (refused ? 'Could not download the page' + (code ? ' (HTTP ' + code + ')' : '') + '.' : 'No recipe found on the page.') +
          ' Try a saved copy or scan a recipe.');
      }
      let photo = '';
      if (!file && !picked && got.photoUrl) {
        done.textContent = 'Reading dish photo…';
        try {
          got.image = (await store.ask('page', { url, photo: got.photoUrl })).image;
          missingPhoto = !got.image;
        } catch { missingPhoto = true; }
      }
      if (got.image) {
        try {
          const [header, bytes] = got.image.split(',');
          const blob = new Blob([Uint8Array.from(atob(bytes), c => c.charCodeAt(0))], { type: header.slice(5, -7) });
          photo = await shrink(blob);
        } catch { missingPhoto = true; }
      }
      if (!form.isConnected) return;
      if (!picked) preview(photo);
      if (got.source && (!file || !source.value.trim() || source.value === filled.source)) source.value = filled.source = got.source;
      else if (!got.source && filled.source && source.value === filled.source) source.value = filled.source = '';
      const kept = [];
      for (const k of ['name', 'time', 'servings', 'cuisine', 'ingredients', 'directions']) {
        const el = $(`[name=${k}]`, form);
        if (el.value.trim() && el.value !== filled[k]) { if (el.value.trim() !== got[k]) kept.push(k); continue; }
        put(el, got[k]); filled[k] = el.value;
      }
      tick(form, got.types);
      const none = Object.keys(LABELS).filter(k => !got[k]).map(k => LABELS[k]);
      const origin = file ? file.name : new URL(url).hostname.replace(/^www\./, '');
      done.textContent = [
        'Filled in from ' + origin + '.',
        scan ? 'Check quantities and steps against the original.' : 'Check it, then add the recipe.',
        none.length ? 'Missing ' + andList(none) + '.' : '',
        kept.length ? 'Kept your ' + kept.join(', ') + '.' : '',
        missingPhoto ? 'The photo could not be read.' : '',
      ].filter(Boolean).join(' ');
    } catch (e) {
      done.textContent = '';
      say(e.message === 'unknown request' ? 'Reading links needs the newest script in Google Apps Script.' : e.message);
    } finally {
      for (const button of controls) button.disabled = false;
      source.readOnly = false; f.ariaBusy = 'false';
    }
  };

  return {
    selectedPhoto: () => image,
    suggestTypes(form, changed) {
      if (changed === 'types') manual = true;
      else tick(form, inferTypes(form.elements.namedItem('name').value, form.elements.ingredients.value));
    },
    cuisines(all) {
      const names = new Set([...CUISINES, ...all.map(r => r.cuisine).filter(Boolean)]);
      return `<datalist id="cuisines">${[...names].sort().map(n => `<option value="${esc(n)}"></option>`).join('')}</datalist>`;
    },
    html(url = '') {
      filled = {}; manual = false; image = ''; picked = false;
      return `<form data-form="link" class="from" novalidate>
        <label for="from">Source</label>
        <div class="add"><input class="field" id="from" name="url" value="${esc(url)}" placeholder="Paste a recipe link or enter a source" autocomplete="off" enterkeyhint="go" aria-describedby="from-problem"><button class="btn main">Fill in</button></div>
        <div class="row import-actions">
          <button class="btn" type="button" data-act="pick-recipe" data-pick="scan">${svg('<path d="M3 8V4h4m10 0h4v4M3 16v4h4m10 0h4v-4M7 9h10M7 12h10M7 15h6"/>')}Scan recipe</button>
          <button class="btn" type="button" data-act="pick-recipe" data-pick="saved">${svg('<path d="M3 6h7l2 2h9v11H3zM3 11h18"/>')}Use a saved copy</button>
          <button class="btn" type="button" data-act="pick-recipe" data-pick="dish">${svg('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m3 17 5-4 4 3 4-5 5 6"/>')}Choose photo</button>
          ${takeButton}
        </div>
        <input type="file" hidden name="dish" data-import-file accept="image/*">
        <input type="file" hidden name="saved" data-import-file accept=".html,.htm,.json,.jsonld">
        <input type="file" hidden name="scan" data-import-file accept="image/*">
        <small>Scan English text from a photo or screenshot on this device, or open a saved HTML or JSON file.</small>
        <p class="problem" id="from-problem" role="alert"></p><p role="status"></p>
        <details data-scan-text hidden><summary>Scanned text</summary><textarea class="field" readonly rows="8" aria-label="Scanned recipe text"></textarea></details>
        <div id="dish-preview" hidden><img alt="Imported dish"><button type="button" class="btn" data-act="remove-import-photo">Remove photo</button></div>
      </form>`;
    },
  };
}
