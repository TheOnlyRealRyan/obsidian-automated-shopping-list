// The note "Grocery Prices": what an item cost in a shop, as typed on the site or in Obsidian. Pure text in, text out.
//
//   | Item          | Shop     | Price | Pack | Date       | Note         |
//   | chicken thigh | Checkers | R89.99 | 1 kg | 2026-12-31 | special, 5s |
// One row for each item in each shop: a newer price takes the place of the older one.
import { eolOf, lines, norm, rebuild, tableWith } from './vault.js';

const HEAD = ['Item', 'Shop', 'Price', 'Pack', 'Date', 'Note'];
export const SHOPS = ['Checkers', 'Woolworths', 'Pick n Pay', "Food Lover's Market", 'Spar', 'Shoprite', 'Makro', 'Butcher', 'Market'];
export const PRICE_NOTE = `# Grocery prices

What things cost in the shops, for the cost of dinners and Better prices on the Dinners site. One row for each item in each shop.

| ${HEAD.join(' | ')} |
|${' --- |'.repeat(HEAD.length)}
`;

const cell = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().replace(/\\?\|/g, '\\|');
const plain = (c) => (c ?? '').replace(/\\\|/g, '|').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').trim();

export function randOf(v) { // "R89.99", "89,99" or "1 250" in rand, or null
  const m = String(v ?? '').trim().match(/^R?\s*(\d[\d\s]*(?:[.,]\d{1,2})?)$/i), n = m ? Number(m[1].replace(/\s/g, '').replace(',', '.')) : 0;
  return n > 0 ? n : null;
}
export function packOf(v) { // "1 kg", "6 x 400 g", "500ml", "each" -> { grams } or { count }, or null
  const t = norm(v).replace(',', '.'), many = t.match(/^(\d+)\s*[x×]\s*(.+)$/), times = many ? Number(many[1]) : 1, m = (many ? many[2] : t).match(/^(\d+(?:\.\d+)?)?\s*(kg|g|l|ml|each)?$/);
  if (!m || (!m[1] && !m[2])) return null;
  const n = m[1] ? Number(m[1]) : 1, unit = m[2] ?? 'each', size = n * times;
  if (!(size > 0)) return null;
  return unit === 'each' ? { count: size } : { grams: size * (unit === 'kg' || unit === 'l' ? 1000 : 1) };
}

function table(all) {
  const t = tableWith(all, 'item');
  if (!t) return null;
  const at = Object.fromEntries(HEAD.map((h) => [norm(h), t.rows[0].cells.findIndex((c) => norm(c) === norm(h))]));
  return at.price < 0 || at.shop < 0 || at.pack < 0 ? null : { ...t, at };
}

export function readPrices(text) { // [{ item, shop, rand, pack, grams or count, date, note }], without rows that cannot be read
  return (table(lines(text))?.rows.slice(2) ?? []).map(({ cells }, _, __, at = table(lines(text)).at) => {
    const get = (k) => plain(cells[at[k]]);
    return { item: norm(get('item')), shop: get('shop'), rand: randOf(get('price')), pack: get('pack'), ...packOf(get('pack')), date: /^\d{4}-\d\d-\d\d$/.test(get('date')) ? get('date') : '', note: get('note') };
  }).filter((p) => p.item && p.shop && p.rand && (p.grams || p.count));
}

export function setPrice(text, { item, shop, to = null }) { // to: { rand, pack, date, note }, or null to take the row away
  if (!table(lines(text))) { if (!to) return text; text = text.trimEnd() + '\n\n' + PRICE_NOTE.split('\n').slice(-3).join('\n'); }
  const all = lines(text), t = table(all), first = t.rows[0].line, count = t.rows.length;
  const same = (r) => norm(plain(r.cells[t.at.item])) === norm(item) && norm(plain(r.cells[t.at.shop])) === norm(shop), old = t.rows.slice(2).find(same);
  if (!to && !old) return text;
  t.rows = t.rows.filter((r, i) => i < 2 || !same(r));
  if (to) {
    const cells = old?.cells ?? t.rows[0].cells.map(() => ''), put = { item: norm(item), shop, price: 'R' + to.rand.toFixed(2), pack: to.pack, date: to.date, note: to.note };
    for (const [k, i] of Object.entries(t.at)) if (i >= 0) cells[i] = cell(put[k]);
    const next = t.rows.findIndex((r, i) => i > 1 && norm(plain(r.cells[t.at.item])) > norm(item));
    t.rows.splice(next < 0 ? t.rows.length : next, 0, { cells });
  }
  all.splice(first, count, ...rebuild(t));
  return all.join(eolOf(text));
}
