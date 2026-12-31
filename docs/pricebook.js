// Which price counts for an ingredient, and where it is cheaper. Pure: price-book.js has the published prices, pricenote.js the typed ones.
//   typed on the site or in Obsidian, at most 120 days old: the cheapest shop. Else the published average. Else the line in prices.js
import { BOOK } from './price-book.js';

export const DAYS = 120;
const CHEAPER = .93; // less than 7% cheaper is not worth a mention
const rows = BOOK.split('\n').filter((l) => l.includes('|')), cells = (l) => l.replace(/^#\s*/, '').split('|').map((s) => s.trim());
export const SOURCES = rows.filter((l) => l.startsWith('#')).map((l) => { const [key, who, where, month, url] = cells(l); return { key, who, where, month, url }; });
export const PUBLISHED = rows.filter((l) => !l.startsWith('#')).map((l) => { const [item, rand, grams, key] = cells(l); return { item, rand: Number(rand), grams: Number(grams), source: SOURCES.find((s) => s.key === key), rate: (Number(rand) / Number(grams)) * 1000 }; });
const AVERAGE = SOURCES.find((s) => /average/.test(s.where))?.key;
export const averages = new Map(PUBLISHED.filter((p) => p.source.key === AVERAGE).map((p) => [p.item, Math.round(p.rate)])); // to the rand, as the list in prices.js

const month = (m) => new Date(m + '-15T12:00').toLocaleDateString('en-ZA', { month: 'long', year: 'numeric' });
export const said = (s) => `${s.who}, ${month(s.month)}`;
export const packText = (g) => (g >= 1000 ? `${+(g / 1000).toFixed(2)} kg` : `${g} g`);

// The typed prices as rand per kg or litre. find(item) is priceOf in costs.js: its name, and what one of it weighs
export function typed(prices, find, today) { // [{ item: as the price list has it, shop, rate, rand, pack, date, note, old }]
  const from = new Date(Date.parse(today) - DAYS * 864e5).toISOString().slice(0, 10);
  return prices.map((p) => {
    const known = find(p.item), grams = p.grams ?? p.count * (known?.one?.[''] ?? 100);
    return { ...p, typed: p.item, item: known?.name ?? p.item, rate: (p.rand / grams) * 1000, old: !!p.date && p.date < from };
  });
}
export function rates(list) { // item -> the lowest rate that is not too old
  const out = new Map();
  for (const p of list) if (!p.old && !(out.get(p.item) <= p.rate)) out.set(p.item, p.rate);
  return out;
}
// Where an ingredient costs less than it usually does: { usual, options: [{ where, pack, rate, rand, date, source }] }, the cheapest first
export function better(known, list) {
  if (!known) return { usual: null, options: [] };
  const own = list.filter((p) => p.item === known.name && !p.old), usual = own.length > 1 ? Math.max(...own.map((p) => p.rate)) : known.rate;
  const options = [
    ...own.map((p) => ({ where: p.shop, pack: p.pack, rate: p.rate, rand: p.rand, date: p.date, note: p.note })),
    ...PUBLISHED.filter((p) => p.item === known.name && p.source.key !== AVERAGE).map((p) => ({ where: `${p.source.where} shops`, pack: packText(p.grams), rate: p.rate, rand: p.rand, source: p.source })),
  ].filter((o) => o.rate <= usual * CHEAPER).sort((a, b) => a.rate - b.rate);
  return { usual, options };
}
