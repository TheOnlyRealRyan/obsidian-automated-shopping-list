// The vitamins and minerals that someone ran low on, and the dinners that are rich in them. Auto suggest gives points for it (weights.js),
// and the window of a vitamin or mineral on the Macros page lists the richest dinners. Pure sums: no page, no notes.
import { MICROS, sumMicros } from './micros.js';

export const WINDOW = 7, FEWEST = 3; // the days before today that are looked at, and how many of them have to be complete
const LOW = .8, MOST = 5, FULL = .5; // under 80% of the goal is low, the five lowest count, and half a day's goal in one serving is as good as it gets

// days: the foods of each complete day, as foodsOn() has them. The average of a day, or null when there are too few to say
export function averageOf(days) {
  if (days.length < FEWEST) return null;
  return sumMicros(days.map((foods) => ({ f: sumMicros(foods.flatMap((x) => x.parts)) }))).map((n) => n / days.length);
}
// [{ key, name, i, part: how full it was, short: what was missing }], the lowest first. Sodium is a limit, so it is never low
export const gapsOf = (mean, goals) => (!mean ? [] : MICROS.filter((m) => !m.limit && goals[m.key] > 0).map((m) => ({ key: m.key, name: m.name, i: m.i, goal: goals[m.key], part: mean[m.i] / goals[m.key], short: 1 - mean[m.i] / goals[m.key] }))
  .filter((g) => g.part < LOW).sort((a, b) => a.part - b.part).slice(0, MOST));

// How well one serving fills them, from 0 to 1, and the ones it is rich in: a quarter of the day's goal or more
export function fills(sum, gaps) {
  if (!sum || !gaps.length) return null;
  const all = gaps.reduce((n, g) => n + g.short, 0), of = (g) => sum[g.i] / g.goal;
  return { n: gaps.reduce((n, g) => n + g.short * Math.min(1, of(g) / FULL), 0) / all, rich: gaps.filter((g) => of(g) >= .25).sort((a, b) => b.short * Math.min(1, of(b) / FULL) - a.short * Math.min(1, of(a) / FULL)) };
}
// [{ r, n }]: dinners by how much of one nutrient a serving has, the richest first. micros: r -> { parts } or null
export const richest = (recipes, i, micros) => recipes.map((r) => ({ r, n: (micros(r)?.parts ?? []).reduce((s, p) => s + (p.f[i] ?? 0), 0) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
export const short = (name) => name.replace(/ \(.*\)/, '').replace(/^Vitamin/, 'vitamin').replace(/^(?!vitamin|B\d)./, (c) => c.toLowerCase()); // "B1 (Thiamine)" is B1 in a sentence
