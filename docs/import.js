// A recipe from a link: the script in the vault owner's Google account reads the web page, and this file finds the recipe in it.
// Nearly every recipe site describes its recipes for search engines, as JSON-LD or as itemprop attributes. That is what is read.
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
    types: Object.keys(MEAT).filter((t) => TYPES.includes(t) && MEAT[t].test(name)),
  };
  if (/dessert/i.test(list(r.recipeCategory).join())) out.types.push('dessert');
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
      const response = await request('http://127.0.0.1:47831/recipe', {
        method: 'POST', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: 'https://www.allrecipes.com' + target.pathname }),
        signal: AbortSignal.timeout(18000),
      });
      if (response.ok) {
        const recipe = readPage({ url, blocks: [await response.text()] });
        if (recipe?.ingredients && recipe.directions) return { recipe };
      }
    } catch { /* The reader may be unavailable on this device. */ }
  }
  const answer = await store.ask('page', { url });
  return { refused: answer.refused, recipe: answer.refused ? null : readPage({ ...answer, url }) };
}

export function importing({ $, esc, store, forms }) {
  let filled = {}; // what the last link put in the form, so that another link replaces it and leaves typed text alone

  forms.link = async (f, d, say) => {
    const url = linkIn(d.get('url')), button = $('button', f), done = $('[role=status]', f), form = $('[data-form=recipe]');
    say(''); done.textContent = '';
    const file = d.get('saved'), local = !!file?.name;
    if (!url && !local) return say('Paste a recipe address or choose a saved recipe page.');
    if (local && file.size > 10000000) return say('Choose a file smaller than 10 MB.');
    button.disabled = true; button.textContent = 'Reading';
    try {
      const answer = local ? null : await fetchRecipe(url, store);
      if (!form.isConnected) return;
      const got = local ? readSaved(await file.text(), url) : answer.recipe;
      if (!form.isConnected) return;
      if (!got) {
        if (local) return say('No structured recipe found. Choose the original recipe page saved as HTML or a recipe JSON file.');
        const source = $('[name=source]', form); if (!source.value.trim() || source.value === filled.source) { put(source, url); filled.source = url; }
        $('details', f).open = true;
        const code = String(answer.refused).match(/^The site answered (\d{3})$/)?.[1];
        return say((answer.refused ? 'Could not download the page' + (code ? ' (HTTP ' + code + ')' : '') + '.' : 'No recipe found on the page.') + ' Try a saved copy below.');
      }
      const kept = [];
      for (const k of ['name', 'time', 'servings', 'cuisine', 'source', 'ingredients', 'directions']) {
        const el = $(`[name=${k}]`, form);
        if (el.value.trim() && el.value !== filled[k]) { if (el.value.trim() !== got[k]) kept.push(k); continue; }
        put(el, got[k]); filled[k] = el.value;
      }
      const boxes = [...form.querySelectorAll('[name=types]')], ticked = boxes.filter((x) => x.checked).map((x) => x.value).join();
      if (!ticked || ticked === filled.types) { for (const x of boxes) x.checked = got.types.includes(x.value); filled.types = boxes.filter((x) => x.checked).map((x) => x.value).join(); }
      const none = Object.keys(LABELS).filter((k) => !got[k]).map((k) => LABELS[k]);
      const origin = local ? file.name : new URL(url).hostname.replace(/^www\./, '');
      if (local) f.elements.saved.value = '';
      done.textContent = `Filled in from ${origin}. Check it, then add the recipe.${none.length ? ` The page gave no ${andList(none)}.` : ''}${kept.length ? ` What you had typed was kept: ${kept.join(', ')}.` : ''}`;
    } catch (e) {
      say(e.message === 'unknown request' ? 'Reading links needs the newest script in Google Apps Script.' : e.message);
    } finally { button.disabled = false; button.textContent = 'Fill in'; }
  };
  const put = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };

  return { // the box above the form of a new recipe
    html: (url = '') => { filled = {}; return `<form data-form="link" class="from" novalidate><label for="from">From a link</label><div class="add"><input class="field" id="from" name="url" inputmode="url" value="${esc(url)}" placeholder="https://" autocomplete="off" enterkeyhint="go" aria-describedby="from-problem"><button class="btn">Fill in</button></div><small>Reads the ingredients, directions and time from a recipe page.</small><p class="problem" id="from-problem" role="alert"></p><details><summary>Use a saved copy</summary><small>Open the recipe in your browser and save the page as HTML. Choose that file or recipe JSON here, then press Fill in. The file stays on this device. Leave the link blank to use the source in the file.</small><input class="field" type="file" name="saved" aria-label="Saved recipe" accept=".html,.htm,.json,.jsonld"></details><p role="status"></p></form>`; },
  };
}
