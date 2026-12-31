// The part of gaps.js that Auto suggest needs, without the long list of vitamins and minerals, which comes with the Macros page (later.js).
const FULL = .5; // half a day's goal in one serving is as good as it gets

// How well one serving fills them, from 0 to 1, and the ones it is rich in: a quarter of the day's goal or more
export function fills(sum, gaps) {
  if (!sum || !gaps.length) return null;
  const all = gaps.reduce((n, g) => n + g.short, 0), of = (g) => sum[g.i] / g.goal;
  return { n: gaps.reduce((n, g) => n + g.short * Math.min(1, of(g) / FULL), 0) / all, rich: gaps.filter((g) => of(g) >= .25).sort((a, b) => b.short * Math.min(1, of(b) / FULL) - a.short * Math.min(1, of(a) / FULL)) };
}
export const short = (name) => name.replace(/ \(.*\)/, '').replace(/^Vitamin/, 'vitamin').replace(/^(?!vitamin|B\d)./, (c) => c.toLowerCase()); // "B1 (Thiamine)" is B1 in a sentence
