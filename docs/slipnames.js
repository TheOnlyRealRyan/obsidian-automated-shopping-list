// What the short names on till slips stand for, as chosen when a slip was checked, so that the next slip needs no choosing. In the note "Grocery Prices":
//   ## Till slip names
//   - goldcrest pesto: basil pesto
import { eolOf, lines, norm } from './vault.js';
import { LINE, section } from './packs.js';

const HEAD = 'Till slip names', tidy = (s) => norm(String(s).replace(/[:|\r\n]/g, ' ')).replace(/\s+/g, ' ');
export function readNames(text) { // Map(name on the slip -> ingredient)
  const all = lines(text), at = section(all, HEAD);
  return new Map((at ? all.slice(...at) : []).map((l) => l.match(LINE)).filter(Boolean).map((m) => [norm(m[1]), norm(m[2])]));
}
export function setNames(text, { names }) { // names: { name on the slip: ingredient }
  const all = lines(text), put = Object.entries(names).map(([k, v]) => [tidy(k), tidy(v)]).filter(([k, v]) => k && v);
  if (!put.length || put.every(([k, v]) => readNames(text).get(k) === v)) return text;
  if (!section(all, HEAD)) { while (all.length && !all.at(-1).trim()) all.pop(); all.push('', '## ' + HEAD, '', ''); }
  const [from, end] = section(all, HEAD), is = (l) => norm(l.match(LINE)?.[1] ?? ''), kept = all.slice(from, end).filter((l) => !put.some(([k]) => k === is(l))), last = kept.findLastIndex((l) => LINE.test(l));
  kept.splice(last < 0 ? Math.min(1, kept.length) : last + 1, 0, ...put.map(([k, v]) => `- ${k}: ${v}`));
  all.splice(from, end - from, ...kept);
  return all.join(eolOf(text));
}
