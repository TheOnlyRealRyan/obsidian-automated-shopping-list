// Shows a recipe in metric or in US units. Only what is on the screen changes: the note, the shopping list, the cost
// and the macros keep the amounts as they were written.
import { lib } from './vault-scripts.js';

export const SYSTEMS = [['original', 'Original'], ['metric', 'Metric'], ['us', 'US']];

const N = String.raw`(?:\d+\s+\d+\/\d+|\d+\/\d+|\d+\s*[¼½¾⅓⅔⅛]|[¼½¾⅓⅔⅛]|\d+(?:[.,]\d+)?)`;
const WEIGHT = { g: 1, gram: 1, kg: 1000, kilogram: 1000, oz: 28.35, ounce: 28.35, lb: 453.6, pound: 453.6 }; // in g
const VOLUME = { ml: 1, millilitre: 1, milliliter: 1, l: 1000, litre: 1000, liter: 1000, pt: 473, pint: 473, quart: 946, cup: 250, tbsp: 15, tablespoon: 15, tsp: 5, teaspoon: 5 }; // in ml
const METRIC = ['g', 'gram', 'kg', 'kilogram', 'ml', 'millilitre', 'milliliter', 'l', 'litre', 'liter'], SPOONS = ['tbsp', 'tablespoon', 'tsp', 'teaspoon'];
const UNIT = [...Object.keys(WEIGHT), ...Object.keys(VOLUME)].sort((a, b) => b.length - a.length).join('|');
const AMOUNT = String.raw`((${N})(?:(\s*[-–]\s*)(${N}))?\s*(${UNIT})s?\b)`; // the whole, from, dash, to, unit
const ONE = new RegExp(String.raw`(?<![\d./,])${AMOUNT}`, 'gi');
const TWICE = new RegExp(String.raw`(?<![\d./,])${AMOUNT}([^()/,\d]*)(?:\(\s*${AMOUNT}\s*\)|\/\s*${AMOUNT})`, 'gi'); // "250 ml (1 cup)", "250 ml red wine (1 cup)", "1 lb / 500 g"

const isMetric = (unit) => METRIC.includes(unit.toLowerCase());
const near = (v, step) => Math.round(v / step) * step;
const fraction = (v) => lib.fmt(v, true), decimal = (v) => lib.fmt(v, false);

// Scaling leaves amounts such as 93.75 g, which no kitchen scale shows
export const neat = (line) => line.replace(/(?<![\d./])(\d+\.\d+)(?=\s*(?:g|ml)\b)/gi, (n) => decimal(near(Number(n), n >= 20 ? 1 : n >= 5 ? .5 : .1)));

function toMetric(v, unit) {
  const n = v * (WEIGHT[unit] ?? VOLUME[unit]), big = near(n / 1000, .05);
  if (n >= 1000) return [decimal(big), WEIGHT[unit] ? 'kg' : big > 1 ? 'litres' : 'litre'];
  return [decimal(near(n, n < 20 ? .5 : n < 100 ? 1 : 5)), WEIGHT[unit] ? 'g' : 'ml'];
}
function toUs(v, unit) {
  if (WEIGHT[unit]) {
    const oz = (v * WEIGHT[unit]) / 28.35, whole = Math.round(oz);
    if (whole >= 16) return [String(Math.floor(whole / 16)), 'lb' + (whole % 16 ? ` ${whole % 16} oz` : '')];
    return [oz < 1 ? decimal(Math.max(.05, near(oz, .05))) : fraction(near(oz, oz < 4 ? .25 : .5)), 'oz'];
  }
  const ml = v * VOLUME[unit], cups = ml / 236.6;
  if (ml < 14) return [fraction(Math.max(.125, near(ml / 4.93, ml < 2 ? .125 : .25))), 'tsp'];
  if (ml < 118) return [fraction(near(ml / 14.79, ml < 59 ? .5 : 1)), 'tbsp'];
  const at = Math.floor(cups) + [0, 1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4, 1].reduce((a, b) => (Math.abs(b - cups % 1) < Math.abs(a - cups % 1) ? b : a));
  return [fraction(at), at > 1 ? 'cups' : 'cup'];
}

function change(all, from, dash, to, unit, system) {
  const u = unit.toLowerCase();
  if (system === 'metric' ? isMetric(u) || SPOONS.includes(u) : !isMetric(u)) return all; // spoons measure the same in a metric kitchen
  const convert = system === 'metric' ? toMetric : toUs, [a, first] = convert(lib.parseNum(from), u);
  if (!to) return `${a} ${first}`;
  const [b, last] = convert(lib.parseNum(to), u);
  return first === last ? `${a}-${b} ${last}` : `${a} ${first} - ${b} ${last}`;
}

// A line of the ingredients or the directions, already at the wanted servings
export function convertLine(line, system) {
  if (system !== 'metric' && system !== 'us') return line;
  const kept = [], keep = (s) => `\u0001${'L'.repeat(kept.push(s))}\u0001`; // links, and amounts that have their final form
  return line.replace(/!?\[\[[^\]]*\]\]|\[[^\]]*\]\([^)]*\)|https?:\/\/\S+/g, keep)
    .replace(TWICE, (all, ...m) => { // an amount in both systems keeps the one asked for
      const one = m.slice(0, 5), between = m[5], two = m[6] ? m.slice(6, 11) : m.slice(11, 16);
      if (isMetric(one[4]) === isMetric(two[4])) return all;
      const [text, from, , to, unit] = isMetric(one[4]) === (system === 'metric') ? one : two, u = unit.toLowerCase();
      const odd = system === 'us' && !to && /[.,]/.test(from); // "0.17 cup", from scaling
      return keep(odd ? toUs(lib.parseNum(from), u).join(' ') : text) + between.trimEnd();
    })
    .replace(ONE, (all, text, from, dash, to, unit) => change(all, from, dash, to, unit, system))
    .replace(/\u0001(L+)\u0001/g, (_, l) => kept[l.length - 1]);
}

// The directions: their amounts, and the temperatures of the oven and the meat
export function convertStep(line, system) {
  const degrees = (to, turn, oven) => (all, a, dash, b) => { const say = (v) => { const t = turn(Number(v)); return String(Math.round(near(t, t >= oven ? 5 : 1))); }; return `${say(a)}${b ? '-' + say(b) : ''}${to}`; };
  const C = /\b(\d{2,3})(?:(\s*[-–]\s*)(\d{2,3}))?\s*°?\s*C\b/g, F = /\b(\d{2,3})(?:(\s*[-–]\s*)(\d{2,3}))?\s*°?\s*F\b/g;
  const out = convertLine(line, system);
  if (system === 'us') return out.replace(C, degrees('F', (c) => (c * 9) / 5 + 32, 200));
  return system === 'metric' ? out.replace(F, degrees('C', (f) => ((f - 32) * 5) / 9, 100)) : out;
}
