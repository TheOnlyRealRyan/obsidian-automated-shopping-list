// Puts the amounts of the ingredients into the cooking steps: "stir in the cream" becomes "stir in the cream (250 ml)".
// An amount shows where an ingredient is first used. Where it is not clear which ingredient is meant, or how much of it, nothing
// shows, because a wrong amount is worse than none. Pure text in, marks out: no page, no notes.
import { lib } from './vault-scripts.js';
import { neat } from './units.js';

const N = String.raw`(?:\d+\s+\d+\/\d+|\d+\/\d+|\d+\s*[¼½¾⅓⅔⅛]|[¼½¾⅓⅔⅛]|\d+(?:[.,]\d+)?)`;
const U = String.raw`(?:kg|g|mg|ml|l|litres?|liters?|oz|lbs?|cups?|tbsp|tsp|tablespoons?|teaspoons?)\b`;
const LEAD = new RegExp(String.raw`^(${N}(?:\s*[-–]\s*${N})?(?:\s*x\s*${N}(?=\s*(?:g|ml|kg|l)\b))?)(\s*${U}(?:\s+\d+\s*oz)?)?(?:\s*\/\s*(${N}\s*${U}))?(?:\s*\(\s*(${N}(?:\s*[-–]\s*${N})?\s*(?:tsp|tbsp|teaspoons?|tablespoons?))\s*\))?`, 'i');
const WRITTEN = new RegExp(String.raw`(?<![\d.,/])${N}\s*${U}`, 'i');
export const writtenAmount = (step) => WRITTEN.test(step); // the step itself says an amount, which does not follow the servings

// Words that say little on their own: "simmer the sauce" is not the soy sauce
const VAGUE = new Set('sauce powder seed leaf leave paste water mix mixture seasoning juice sheet cube flake wedge dressing stick spray fillet piece strip half crumb bean topping stock base zest rind bun roll wrap bread cutlet ball loin breast thigh drumstick wing vinegar dish round'.split(' '));
VAGUE.delete('stock'); VAGUE.delete('vinegar');
const NOT_AFTER = 'stock|broth|sauce|powder|paste|mixture|mix|water|juices?|cooker|cheese|cubes?|beans?|seeds?|flakes?|wash|marinade|packet|pan|pot|bowl|dressing|crumbs?|gravy|vinegar|flour|noodles?|soup|skin|bones?|fat|side|filling|layer|base|topping|salt|oil|milk|butter|cream|jar|drippings?';
const NOT_BEFORE = 'sour|coconut|spring|sweet|peanut|condensed|ice|like|as|cream|pasta|soy|fish|cocoa|almond|garlic|celery|onion|until|if|once|when|lemon|sesame|down';
const MEAT = /^(chicken|beef|lamb|pork|turkey)\b/, CUT = /\b(?:mince|breasts?|thighs?|fillets?|drumsticks?|wings?|strips|cubes|chunks|pieces|steaks?|chops?|shin|chuck|shank|leg|shoulder|neck|loin|knuckle)\b/;
const KINDS = [
  [/\b(?:pasta|spaghetti|penne|macaroni|tagliatelle|fettuccine|linguine|fusilli|rigatoni|orzo)\b/, ['pasta']],
  [/\bnoodles?\b/, ['noodles']], [/\b(?:steaks?|sirloin|rump|ribeye|brisket|chuck|shin)\b/, ['beef', 'meat', 'steak']],
  [/\bmince\b/, ['mince', 'meat']], [/\b(?:lamb|pork|beef)\b(?!.*\bstock)/, ['meat']], [/\b(?:hake|salmon|cod|haddock|kingklip|tuna|white fish)\b/, ['fish']],
  [/\b(?:mozzarella|cheddar|gruyere|parmesan|feta|gouda|halloumi|ricotta|paneer|provolone)\b/, ['cheese']], [/\b(?:prawns?|shrimp)\b/, ['prawns', 'shrimp']],
];
const one = (w) => (w.length > 3 && !/(?:ss|us|is|as)$/.test(w) ? w.replace(/ies$/, 'y').replace(/(?<=ch|sh|x|o)es$/, '').replace(/s$/, '') : w);
const safe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const flex = (phrase) => phrase.split(' ').map((w) => { const s = one(w); return /y$/.test(s) ? `${safe(s.slice(0, -1))}(?:y|ies|ey|eys)` : /^chilli$/.test(s) ? 'chill?i(?:e?s)?' : safe(s) + '(?:es|s)?'; }).join('[\\s-]+');

function phrasesOf(item) { // the ways a step can call it, "fresh cream" and "cream"
  const out = new Set();
  for (const n of [item.name, item.label ?? '']) {
    const words = n.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, ' ').split(/\s+/).filter(Boolean);
    for (let i = 0; i < words.length; i++) { const p = words.slice(i); if (words[i - 1] === 'spring') continue; if (p.length > 1 || !VAGUE.has(one(p[0]))) out.add(p.join(' ')); }
    if (MEAT.test(n) && CUT.test(n) && !/stock|bouillon/.test(n)) out.add(n.match(MEAT)[1]);
    for (const [re, names] of KINDS) if (re.test(n)) for (const x of names) { out.add(x); if (x === 'fish') out.add(n.match(re)[0]); }
  }
  return [...out].filter((p) => p.length > 2);
}

const significant = (s) => s.toLowerCase().replace(/\([^)]*\)/g, ' ').split(/[^\p{L}]+/u).filter((w) => w.length > 2 && !/^(?:the|for|and|with|ingredients?)$/.test(w)).map(one);

// "15 ml (1 tbsp) olive oil" -> "15 ml / 1 tbsp", and "3 garlic cloves" -> "3 cloves". part: how much of it, such as .5
function amountOf(line, unit = '', part = 1) {
  const text = part === 1 ? line : neat(lib.scaleLine(line, part)), m = text.trim().match(LEAD);
  if (!m) return '';
  const n = m[1].replace(/\s+/g, ' '), spoon = m[4] && !/tsp|tbsp|spoon/i.test(m[2] ?? '') ? m[4] : '';
  if (m[2]) return [n + ' ' + m[2].trim(), m[3], spoon].filter(Boolean).join(' / ');
  return n + (/^(?:clove|can|stick|sprig|slice|bunch|handful|head|packet|pack|rib|pinch|dash|bottle)$/.test(unit) ? ' ' + (/^1$|^\d\/\d$/.test(n) ? unit : unit.replace(/(ch|sh)$/, '$1e') + 's') : '');
}

const PARTS = [[/\bhalf (?:of )?(?:the |your )?$/i, .5], [/\b(?:a|one) third of (?:the )?$/i, 1 / 3], [/\btwo[- ]thirds of (?:the )?$/i, 2 / 3], [/\b(?:a|one) quarter of (?:the )?$/i, .25], [/\bthree[- ]quarters of (?:the )?$/i, .75]];
const TAIL = /^\s+(?:breasts?|thighs?|fillets?|pieces|sprigs?|cloves?|leaves|halves|slices|wedges|stalks?|zest|yolks?|whites?|cubes|stems)\b/i; // the amount goes behind all of "thyme sprigs"
const REST = /\b(?:rest of|remaining|other half of)(?: of)?(?: the)? $/i, SOME = /\b(?:some|most|part|a third|two thirds) (?:of )?(?:the )?$/i;
const SKIP = /\b(?:splash|drizzle|little|knob|pinch|bit|dash|extra|more|another|few|spoonfuls?|tablespoons?|teaspoons?|cups?|ladles?) (?:of )?(?:the |extra |more )?(?:(?!and |or )[a-z]+ )?$|\b(?:except|without|not|no|leftover)(?: for)?(?: the)? $/i;
const SAID = new RegExp(String.raw`${N}\s*${U}\s*(?:\([^)]*\)\s*)?(?:of\s+)?(?:the\s+)?(?:[a-z-]+\s+)?$`, 'i'), COUNT = /(?<![\d.])\b(?:\d+(?:\/\d+)?|one|two|three|four)\s+(?:[a-z-]+\s+)?$/i;
const HIDDEN = /!?\[\[[^\]]*\]\]|\[[^\]]*\]\([^)]*\)|https?:\/\/\S+/g;

// lines: [{ text: the ingredient as this person has it, for the servings and in the units of the page, own: what it stands in for, when it was swapped }],
// headings included as they are. Returns for each step { marks: [[place in the text, amount]], list: [texts] }. list: what "the marinade ingredients" are
export function stepAmounts(steps, lines) {
  const all = [], heads = [];
  for (const { text, own } of lines) {
    if (!text.trim()) continue;
    if (/^#/.test(text)) { heads.push(significant(text)); continue; }
    const items = lib.parseItems(own ?? text, {}), swapped = own !== undefined ? lib.parseItems(text, {})[0] : null;
    all.push({ text, sec: heads.length - 1, items, names: items.flatMap((i) => phrasesOf(i)), unit: items[0]?.unit ?? '', swapped });
  }
  const phrases = [...new Set(all.flatMap((l) => l.names))].sort((a, b) => b.length - a.length);
  if (!phrases.length) return steps.map(() => ({ marks: [], list: [] }));
  const find = new RegExp(`(?<![\\p{L}-])(?:${phrases.map((p, i) => `(?<p${i}>${flex(p)})`).join('|')})(?![\\p{L}])`, 'giu');
  const mentions = (text) => [...text.matchAll(find)].flatMap((m) => {
    const before = text.slice(0, m.index), after = text.slice(m.index + m[0].length);
    if (new RegExp(`^\\s+(?:${NOT_AFTER})\\b`, 'i').test(after) || new RegExp(`(?<![\\p{L}])(?:${NOT_BEFORE})(?: the)?[\\s-]+$`, 'iu').test(before)) return [];
    const phrase = phrases[Object.entries(m.groups).find(([, v]) => v !== undefined)[0].slice(1)];
    return [{ at: m.index, end: m.index + m[0].length + (after.match(TAIL)?.[0].length ?? 0), before, lines: all.filter((l) => l.names.includes(phrase)) }];
  });
  const plain = steps.map((s) => s.replace(HIDDEN, (x) => ' '.repeat(x.length)));
  const used = new Map(); // line -> how much of it, 1 for all
  const headOf = (words) => { const hits = heads.map((h, i) => [h.filter((w) => words.includes(w)).length, i]).filter(([n]) => n).sort((a, b) => b[0] - a[0]); return hits.length && hits[0][0] !== hits[1]?.[0] ? hits[0][1] : -1; };

  return plain.map((text, at) => {
    const marks = [], list = [], label = text.match(/^[\s*]*([^.:*]{3,40}):/)?.[1], named = label ? headOf(significant(label)) : -1, seen = mentions(text);
    const sure = seen.filter((m) => m.lines.length === 1).map((m) => m.lines[0].sec), section = named >= 0 ? named : sure.length && sure.every((s) => s === sure[0]) ? sure[0] : -1;
    const group = text.match(/((?:[\p{L}'-]+\s+){0,5})ingredients\b/iu), out = text.match(/\b(?:except|apart from|but not)\b([^.;)]*)/i)?.[1] ?? '';
    if (group && !/\b(?:first|last|next|\d|two|three|four|five)\b/i.test(group[1])) {
      const words = significant(group[1]).filter((w) => !/^(?:add|all|mix|combine|whisk|stir|blend|toss|put|place|together|remaining|rest|other|remain)$/.test(w)), sec = words.length ? headOf(words) : heads.length ? named : -1, rest = /\b(?:remaining|rest|other)\b/i.test(group[1]), top = rest && sec < 0 && all.some((l) => l.sec < 0); // top: those above the first heading
      const later = mentions(plain.slice(at + 1).join('\n')).flatMap((m) => m.lines), left = out ? mentions(out).flatMap((m) => m.lines) : [];
      if (sec >= 0 || top || (!words.length && !heads.length)) for (const l of all) {
        if (((sec >= 0 || top) && l.sec !== sec) || used.has(l) || left.includes(l) || (rest && sec < 0 && later.includes(l)) || seen.some((m) => m.at < group.index && m.lines.includes(l))) continue;
        list.push(l.text); used.set(l, 1);
      }
    }
    for (const m of seen) {
      let which = m.lines;
      if (which.length > 1 && section >= 0) { const near = which.filter((l) => l.sec === section); if (near.length) which = near; }
      if (which.length !== 1 || SKIP.test(m.before) || /\bletting (?:most|some) of the $/i.test(m.before)) continue;
      const [l] = which, rest = REST.test(m.before), had = used.get(l);
      if (SAID.test(m.before) || COUNT.test(m.before)) { if (!had) used.set(l, 0); continue; }
      if (had !== undefined && !(rest && had > 0 && had < 1)) continue;
      const part = rest && had ? 1 - had : PARTS.find(([re]) => re.test(m.before))?.[1] ?? 1;
      const again = new RegExp(`(?:rest of|remaining|other half of)(?: the)? (?:${l.names.map(flex).join('|')})(?![\\p{L}]|\\s+(?:${NOT_AFTER})\\b)`, 'iu'), more = part === 1 && (SOME.test(m.before) || again.test(text.slice(m.end)) || plain.slice(at + 1).some((s) => again.test(s)));
      const amount = l.items.length && l.items[0].qty !== null ? amountOf(l.text, l.swapped?.unit ?? l.unit, part) : '';
      used.set(l, rest ? 1 : part);
      const say = [amount, l.swapped && (l.swapped.label ?? l.swapped.name)].filter(Boolean).join(' ');
      if (say) marks.push([m.end, say + (more && amount ? ' in all' : '')]);
    }
    return { marks, list };
  });
}

// A mark travels through the Markdown and the units as a character that neither touches, and comes out as `show(amount)`
export const putMarks = (step, marks) => marks.toSorted((a, b) => b[0] - a[0]).reduce((s, [at], i) => s.slice(0, at) + '\u0002' + 'M'.repeat(marks.length - i) + '\u0002' + s.slice(at), step);
export const showMarks = (html, marks, show) => { const list = marks.toSorted((a, b) => a[0] - b[0]); return html.replace(/\u0002(M+)\u0002/g, (_, m) => show(list[m.length - 1][1])); };
