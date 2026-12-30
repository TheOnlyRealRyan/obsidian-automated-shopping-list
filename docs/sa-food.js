// Search public SA product pages through the signed-in reader. Never mount remote HTML.
const plain = (s) => s.replace(/<!--[\s\S]*?-->|<[^>]*>/g, ' ').replace(/&nbsp;|&#160;|&#8211;|&ndash;/gi, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const words = (s) => plain(s).toLowerCase().replace(/\b\d+(?:[.,]\d+)?\s*(kg|g|ml|l)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
const title = (html) => plain(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '').split('|')[0].trim();
const measure = (s) => {
  const v = s.replace(/^(\d)\s(\d{3})$/, '$1$2').replace(',', '.');
  return /^\d+(\.\d+)?$/.test(v) ? Number(v) : null;
};

function figures(rows, liquid, jungle = false) {
  const out = { liquid };
  for (const [label, unit, raw] of rows) {
    const value = measure(raw);
    if (value === null) continue;
    const key = { energy: 'kcal', protein: 'protein', carbohydrate: 'carbs', carbohydrates: 'carbs',
      'glycaemic carbohydrate': 'carbs', 'glycaemic carbohydrates': 'carbs', 'total fat': 'fat', fat: 'fat' }[label.toLowerCase()];
    if (key === 'kcal') {
      if (/^kj$/i.test(unit) || (jungle && !unit && value > 902)) out.kcal = Math.round(value / 4.184);
      if (/^kcal$/i.test(unit)) out.kcal = Math.round(value);
    } else if (key && (/^g$/i.test(unit) || (jungle && !unit && key === 'protein'))) out[key] = value;
  }
  const { kcal, protein, carbs, fat } = out;
  const sum = 4 * (protein + carbs) + 9 * fat;
  if (Object.keys(out).length === 5 && kcal <= 902 && protein + carbs + fat <= 101 && Math.abs(sum - kcal) <= Math.max(25, kcal * .2)) return out;
  return null;
}

export function labelTable(html, jungle = false) {
  for (const [table] of html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)) {
    let col = -1, liquid;
    const rows = [];
    for (const [tr] of table.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)) {
      const cells = [...tr.matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((m) => plain(m[1].split(/<br\b/i)[0]));
      const header = cells.findIndex((v) => /^per\s*100\s*(g|ml)$/i.test(v));
      if (header > 0) {
        if (col !== -1) return null;
        col = header;
        liquid = /ml$/i.test(cells[col]);
      } else if (col > 0 && cells[col]) {
        const unit = cells[0].match(/\((kJ|kcal|g)\)$/i);
        rows.push([unit ? cells[0].slice(0, unit.index).trim() : cells[0], unit?.[1] ?? (col === 2 ? cells[1].replace(/[()]/g, '') : ''), cells[col]]);
      }
    }
    const result = figures(rows, liquid, jungle);
    if (result) return result;
  }
  return null;
}

const clover = 'https://www.clover.co.za', bokomo = 'https://bokomo.co.za', knysna = 'https://knysnahealth.co.za';
const jungle = 'https://www.jungleoats.co.za/Products/';
const catalogues = new Map();

async function manufacturer(name, read) {
  const key = words(name);
  if (/^jungle /.test(key)) {
    const path = { 'jungle oats': 'Oats/Jungle-Oats/Original', 'jungle oats original': 'Oats/Jungle-Oats/Original',
      'jungle instant oats': 'Instant/Jungle-Instant-Oats/Original', 'jungle instant oats original': 'Instant/Jungle-Instant-Oats/Original' }[key];
    if (!path) return;
    const url = jungle + path, { page = '' } = await read(url);
    if (words(title(page)) !== key.replace(/ original$/, '') || !/\|\s*Original\s*<\/title>/i.test(page)) return;
    return proposal(page, url, 'Jungle', title(page) + ' Original');
  }
  const dairy = /^clover /.test(key);
  if (!dairy && !/^(bokomo |weet ?bix |pronutro |nutri b )/.test(key)) return;
  const source = dairy ? 'Clover' : 'Bokomo';
  const index = dairy ? clover + '/product-sitemap.xml' : bokomo + '/sitemap.xml';
  if (!catalogues.has(index)) {
    const { page = '' } = await read(index);
    const urls = [...page.matchAll(/<loc>(https:\/\/[^<]+)<\/loc>/gi)].map((m) => m[1]).filter((url) => dairy
      ? /^https:\/\/www\.clover\.co\.za\/product\/[a-z0-9/-]+\/$/i.test(url)
      : /^https:\/\/bokomo\.co\.za\/our-products\/[\w-]+\/products\/[\w-]+\/$/i.test(url));
    if (!urls.length) return;
    catalogues.set(index, urls);
  }
  const normalize = (s) => words(s).replace(/^bokomo /, '').replace(/ (bottle|carton|tub|box)$/, '');
  const url = catalogues.get(index).find((u) => normalize(u.split('/').at(-2).replaceAll('-', ' ')) === normalize(key));
  if (!url) return;
  const { page = '' } = await read(url);
  if (normalize(title(page)) === normalize(key)) return proposal(page, url, source, title(page));
}

function proposal(page, url, source, name) {
  const label = labelTable(page, source === 'Jungle');
  if (label) return { ...label, url, name, source };
}

async function faithful(name, read) {
  const key = words(name);
  if (!key.includes(' ')) return;
  const url = 'https://www.faithful-to-nature.co.za/' + key.replaceAll(' ', '-');
  const { page = '' } = await read(url);
  const heading = plain(page.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? '');
  if (words(heading) === key) return proposal(page, url, 'Faithful to Nature', heading);
}

async function retailer(name, read) {
  const key = words(name);
  if (!key.includes(' ')) return;
  const url = knysna + '/?s=' + encodeURIComponent(key) + '&post_type=product';
  const { page = '' } = await read(url);
  const links = [...page.matchAll(/href="(https:\/\/knysnahealth\.co\.za\/product\/[a-z0-9-]+\/)"/gi)];
  const product = links.find((m) => words(m[1].split('/').at(-2).replaceAll('-', ' ')) === key)?.[1];
  if (product) {
    const detail = (await read(product)).page ?? '';
    const heading = plain(detail.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? '');
    if (words(heading) === key) return proposal(detail, product, 'Knysna Health', heading);
  }
}

async function woolworths(code, read) {
  const url = 'https://www.woolworths.co.za/prod/_/A-' + code;
  const { page = '', nutrition = [] } = await read(url);
  if (!page.includes('rel="canonical" href="' + url + '"')) return;
  const name = plain(page.match(/class="prod-name">([^<]+)/)?.[1] ?? '');
  if (!name) return;
  const header = nutrition.find((r) => r.sequence === 0)?.element1;
  const label = nutrition.filter((r) => r.sequence === 0).length === 1 && /^per 100 ?(ml|g)$/i.test(header) && figures(nutrition.map((r) => [r.text, r.element3, r.element1]), /ml$/i.test(header));
  return { name, url, source: 'Woolworths', barcode: code, ...label };
}

export async function southAfrica(code, name, page, signal) {
  if (!/^(?:\d{8}|\d{13})$/.test(code)) return {};
  const controller = new AbortController();
  const stop = () => controller.abort();
  signal?.addEventListener('abort', stop, { once: true });
  const read = async (url) => {
    if (signal?.aborted || controller.signal.aborted) return {};
    try { return await page(url) ?? {}; } catch { return {}; }
  };
  let pending = {};
  async function byName(query) {
    const direct = await manufacturer(query, read);
    if (direct) return direct;
    const results = await Promise.all([retailer(query, read), faithful(query, read)].map(async (request) => {
      const result = await request;
      if (result) pending.suggestion ??= result;
      return result;
    }));
    return results.find(Boolean);
  }
  async function search() {
    const brand = name && byName(name).then((result) => (pending.suggestion = result));
    const exact = pending.exact = await woolworths(code, read);
    if (exact?.kcal != null) return { exact };
    const query = name || exact?.name;
    if (!query) return {};
    const suggestion = await (brand || byName(query));
    return { exact, suggestion };
  }
  let timer;
  try {
    return await Promise.race([search(), new Promise((resolve) => {
      timer = setTimeout(stop, 16000);
      controller.signal.addEventListener('abort', () => resolve({ ...pending }), { once: true });
    })]);
  } finally {
    stop();
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
}
