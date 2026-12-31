// The vitamins and minerals that someone ran low on, and the dinners that are rich in them. Auto suggest gives points for it (weights.js),
// and the window of a vitamin or mineral on the Macros page lists the richest dinners. Pure sums: no page, no notes.
import { MICROS, sumMicros } from './micros.js';

export { fills, short } from './rich.js';

export const WINDOW = 7, FEWEST = 3; // the days before today that are looked at, and how many of them have to be complete
const LOW = .8, MOST = 5; // under 80% of the goal is low and the five lowest count

// days: the foods of each complete day, as foodsOn() has them. The average of a day, or null when there are too few to say
export function averageOf(days) {
  if (days.length < FEWEST) return null;
  return sumMicros(days.map((foods) => ({ f: sumMicros(foods.flatMap((x) => x.parts)) }))).map((n) => n / days.length);
}
// [{ key, name, i, part: how full it was, short: what was missing }], the lowest first. Sodium is a limit, so it is never low
export const gapsOf = (mean, goals) => (!mean ? [] : MICROS.filter((m) => !m.limit && goals[m.key] > 0).map((m) => ({ key: m.key, name: m.name, i: m.i, goal: goals[m.key], part: mean[m.i] / goals[m.key], short: 1 - mean[m.i] / goals[m.key] }))
  .filter((g) => g.part < LOW).sort((a, b) => a.part - b.part).slice(0, MOST));

// [{ r, n }]: dinners by how much of one nutrient a serving has, the richest first. micros: r -> { parts } or null
export const richest = (recipes, i, micros) => recipes.map((r) => ({ r, n: (micros(r)?.parts ?? []).reduce((s, p) => s + (p.f[i] ?? 0), 0) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
