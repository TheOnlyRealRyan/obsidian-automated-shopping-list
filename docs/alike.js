// Finds the saved foods that a new one may already be: "Cadbury Wholenut chocolate" is "Cadbury Whole Nut Chocolate Slab 80g". Pure.
const SIZE = /\b\d+([.,]\d+)?\s?(kg|g|ml|l|pack|x)\b/g, ACCENT = /[\u0300-\u036f]/g;
const words = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(ACCENT, '').replace(/['’]/g, '').replace(SIZE, ' ').split(/[^a-z0-9%]+/).filter(Boolean);
const pairs = (s) => { const n = new Map(); for (let i = 0; i < s.length - 1; i++) { const p = s.slice(i, i + 2); n.set(p, (n.get(p) ?? 0) + 1); } return n; };
function overlap(a, b) { // of the letter pairs: 1 is the same, 0 has none in common
  const x = pairs(a), y = pairs(b), all = a.length + b.length - 2;
  return all > 0 ? (2 * [...x].reduce((n, [p, c]) => n + Math.min(c, y.get(p) ?? 0), 0)) / all : 0;
}

const PLAIN = new Set('chocolate choc slab bar block pack packet tin can bottle box tub bag jar original classic flavour flavoured flavor the a of with and in'.split(' ')); // these seldom tell two foods apart
const core = (list) => { const c = list.filter((w) => !PLAIN.has(w)); return c.length > 1 ? c : list; };

function compare(x, y) {
  const one = x.join(''), two = y.join('');
  if (!one || !two) return 0;
  if (one === two) return 1;
  const [few, many, long] = one.length <= two.length ? [x, y, two] : [y, x, one], same = many.filter((w) => few.includes(w)).length, near = overlap(one, two);
  // every word of the shorter name is in the longer one, also where a space differs. One telling word, such as milk or chocolate drink, says too little
  if (few.filter((w) => !PLAIN.has(w)).length > 1 && few.every((w) => long.includes(w))) return Math.max(.8, near);
  return Math.max((2 * same) / (x.length + y.length), near);
}
export function likeness(a, b) { const x = words(a), y = words(b); return Math.max(compare(x, y), compare(core(x), core(y))); } // 0 to 1

export const alike = (name, foods, most = 3) => foods.map((f) => ({ f, n: likeness(name, f.name) })).filter((x) => x.n >= .72).sort((a, b) => b.n - a.n).slice(0, most).map((x) => x.f);
