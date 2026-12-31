// A till slip, from the lines of text that label/reader.js read in a photo: the shop, the date, and each item with its shelf price and pack.
// Pure: no page. slipscan.js has the window. Then matcher() finds which ingredient of the recipes a short name such as "FR BF XL Mince" is.
//   A line with a minus, or that starts as a saving does, is a special: it goes with an item above it and is not an item itself.
//   "2 @ R32.99" and "0.586 kg @ R89.99" say what one, or a kilogram, costs. The items less the specials must come to the total.
import { apart, upright } from './label.js';
import { packOf } from './pricenote.js';

const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const cents = (n) => Math.round(n * 100) / 100;

// ---------- rows ----------

export function rowsOf(lines) { // the pieces of text beside each other, also when the paper is bent: each piece goes on from the one to its left
  const rows = [], all = upright(lines.map((l) => ({ ...l, at: l.y }))).sort((a, b) => a.left - b.left);
  for (const l of all) {
    const near = rows.map((r) => ({ r, last: r.at(-1) })).filter(({ last }) => l.left > last.right - l.h).map((o) => ({ ...o, off: Math.min(Math.abs(o.last.y - l.y), Math.abs(o.last.y + Math.tan(o.last.a) * (l.x - o.last.x) - l.y)) })).filter((o) => o.off < Math.min(l.h, o.last.h) * .55).sort((a, b) => a.off - b.off)[0];
    if (near) near.r.push(l); else rows.push([l]);
  }
  return rows.map((r) => ({ cells: r, y: r.reduce((n, l) => n + l.y, 0) / r.length, text: r.map((l) => l.text).join(' ').replace(/\s+/g, ' ').trim() })).sort((a, b) => a.y - b.y);
}

// ---------- one row ----------

const PRICE = /(?:^|\s)([-–—~]?)\s*[Rr]?\s?([-–—]?)(\d{1,3}(?:[ ,]\d{3})+|\d{1,5})\s?[.,]\s?(\d\d)\s*([-–—]?)\s*[A-Z*#]?$/, SPACED = /(?:^|\s)([-–—]?)R([-–—]?)(\d{1,4}) (\d\d)()$/; // SPACED: the point was not seen
export function priceAt(text) { // the price that a row ends with: { n: below zero for a saving, rest: the text before it }, or null
  const m = text.match(PRICE) ?? text.match(SPACED);
  if (!m) return null;
  const n = Number(m[3].replace(/\D/g, '') + '.' + m[4]);
  return { n: m[1] || m[2] || m[5] ? -n : n, rest: text.slice(0, m.index).trim() };
}
const SAVING = /^(?:x?tra ?sav\w*|x\w{2,4}ave\b|smart ?(?:shopper|price)|sav(?:e|ed|ing|ings)\b|promo\w*|disc(?:ount)?\b|less\b|deal\b|combo (?:deal|disc|sav)\w*|special\b|coupon|voucher|loyalty|wrewards?|instant sav\w*|you save|cash ?off|multi ?(?:buy|sav\w*))/;
const STOP = /^(?:[*\-=\s]*)(?:sub ?-?total|total|tota1|amount due|balance due|due\b|nett? total|to pay|bal\b)/, SKIP = /^(?:sub ?-?total|total|cash\b(?! ?off)|change\b|card\b|visa|master ?card|debit|credit|eft|tender|rounding|round(?:ed)?\b|vat\b|tax\b|electronic|payment|balance|amount|points|account|auth|gross|nett?\b|rate\b|tel\b|deposit refund|today you|.*\byou(?:'ve)? saved)/;
const LESS = /\bless\b.*?R?\s*(\d+)[.,\s](\d\d)\s*$/i;
const EACH = /^(\d{1,3})\s*(?:[@©®xX×eE8&*a]|[aA]t)\s*R?\s*(\d{1,4})[.,\s]\s?(\d\d)\b/, WEIGHED = /(\d{1,2})\s?[.,]\s?(\d{3})\s*k\s?g?\b\D{0,6}?(\d{1,4})\s?[.,]\s?(\d\d)/i;

// The size in a name: "MINCE 500G", "MILK 2L", "ENERGADE 6PK", "6X330ML". The g is often read as a 9 or an s, and a long name loses the end of its size
export function sizeIn(name) { // { pack, name: without it }
  const out = (m, pack) => (packOf(pack) ? { pack, name: (name.slice(0, m.index) + ' ' + name.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim() } : null);
  const num = (s) => s.replace(/\s?[.,]\s?/, '.').replace(/[oO]/g, '0');
  let m, got = null;
  if ((m = name.match(/\b(\d{1,2})\s?[xX×]\s?(\d{1,4}(?:[.,]\d+)?)\s?(kg|g|ml|lt?r?|9)(?![a-z])/i))) got = out(m, `${m[1]} x ${num(m[2])} ${unit(m[3])}`);
  if (!got && (m = name.match(/\b(\d{1,4}(?:\s?[.,]\s?\d{1,3})?)\s?(kgs?|gr?|gm|ml|mi|lt?r?|litre)(?![a-z0-9])/i))) got = out(m, `${num(m[1])} ${unit(m[2])}`);
  if (!got && (m = name.match(/\b(\d{1,3})\s?(?:pk|pack|'?s|ea|pc|pcs|un)\b/i))) got = Number(m[1]) > 60 ? /s$/i.test(m[0]) && Number(m[1]) % 5 === 0 ? out(m, `${m[1]} g`) : null : out(m, `${m[1]} each`);
  if (!got && (m = name.match(/\b(\d{2,3}[05])\s?m$/i))) got = out(m, `${m[1]} ml`);
  if (!got && (m = name.match(/\b(\d{1,3}[05])\s?9$/)) && Number(m[1]) >= 50) got = out(m, `${m[1]} g`);
  return got ?? { pack: '', name };
}
const unit = (u) => { const x = u.toLowerCase(); return /^k/.test(x) ? 'kg' : /^m/.test(x) ? 'ml' : /^l/.test(x) ? 'l' : 'g'; };

// ---------- the shop and the date ----------

const SHOPS = [['Woolworths', /\bwoolworths?\b|\bwoolies\b/], ['Pick n Pay', /\bpick ?'?n'? ?pay\b|\bpnp\b/], ["Food Lover's Market", /\bfood ?lover'?s?\b/], ['Makro', /\bmakro\b/], ['Boxer', /\bboxer\b/], ['Usave', /\busave\b/], ['Dis-Chem', /\bdis ?-?chem\b/], ['Clicks', /\bclicks\b/], ['Spar', /\b(?:super|kwik)?spar\b/], ['Checkers', /\bcheckers\b/], ['Shoprite', /\bshoprite\b/]];
export function shopIn(rows) {
  const text = rows.map((r) => plain(r.text)), own = text.map((t) => t.replace(/shoprite checkers.*$/, '')); // the company's name is on the slips of both shops
  for (const list of [own, text]) for (const t of list) { const hit = SHOPS.find(([, is]) => is.test(t)); if (hit) return hit[0]; }
  for (const w of own.slice(0, 6).flatMap((t) => t.match(/[a-z]{7,}/g) ?? [])) { const hit = ['woolworths', 'checkers', 'shoprite'].find((s) => apart(w, s, 2) <= 2); if (hit) return hit[0].toUpperCase() + hit.slice(1); }
  return '';
}
const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
export function dateIn(rows, today) { // the day it was printed: beside a time, else the latest one that is not about returns. '' when there is none
  const all = [];
  for (const { text } of rows) {
    const t = plain(text), put = (y, m, d, at) => {
      const year = Number(y) < 100 ? 2000 + Number(y) : Number(y), iso = `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, day = new Date(iso + 'T12:00Z');
      if (year > 2015 && !Number.isNaN(day.getTime()) && day.toISOString().startsWith(iso) && iso <= today) all.push({ iso, sure: (/\d\d?[:.h]\d\d/.test(t.slice(at)) ? 2 : 0) - (/refund|return|exchang|valid|expir|until|after|before|last day/.test(t) ? 3 : 0) });
    };
    for (const m of t.matchAll(/(?<!\d)(20\d\d)\s?[-/.]\s?(\d\d?)\s?[-/.]\s?(\d\d?)(?!\d)/g)) put(m[1], m[2], m[3], m.index + m[0].length);
    for (const m of t.matchAll(/(?<![\d/.-])(\d\d?)\s?[-/.]\s?(\d\d?)\s?[-/.]\s?(20\d\d|\d\d)(?!\d)/g)) put(m[3], m[2], m[1], m.index + m[0].length);
    for (const m of t.matchAll(/(?<!\d)(\d\d?)(?:st|nd|rd|th)?[\s/-]*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s/'-]*(20\d\d|\d\d)(?!\d)/g)) put(m[3], MONTHS.indexOf(m[2]) + 1, m[1], m.index + m[0].length);
  }
  return all.filter((d) => d.sure >= 0).sort((a, b) => b.sure - a.sure || b.iso.localeCompare(a.iso))[0]?.iso ?? '';
}

// ---------- the slip ----------

const wordsIn = (s) => plain(s).match(/[a-z]{3,}/g) ?? [];
export function readSlip(lines, today) { // { shop, date, items: [{ text, name, paid: on this line, rand: for one, pack, n, off, top, bottom: in the photo }], total, adds: true, false or null without a total }, or null
  const rows = rowsOf(lines), items = [], told = [];
  let total = null, one = null; // one: what one of the next item costs, when that comes first
  for (const r of rows) {
    const t = plain(r.text), p = priceAt(r.text), less = r.text.match(LESS), top = Math.min(...r.cells.map((c) => c.at - c.h / 2)), bottom = Math.max(...r.cells.map((c) => c.at + c.h / 2));
    if (STOP.test(t) && p && items.length) { if (!/^[*\-=\s]*sub/.test(t)) { total = Math.abs(p.n); break; } continue; }
    const kg = r.text.match(WEIGHED), each = r.text.match(EACH), last = items.at(-1);
    if (kg || (each && !/[a-z]{3}/i.test(r.text.slice(each[0].length)))) {
      const u = kg ? { rate: Number(`${kg[3]}.${kg[4]}`), n: Number(`${kg[1]}.${kg[2]}`), kg: true } : { rate: Number(`${each[2]}.${each[3]}`), n: Number(each[1]) }, sum = u.rate * u.n;
      const head = kg && r.text.slice(0, kg.index).trim();
      if (kg && /[a-z]{3}/i.test(head) && p) { items.push({ text: head, paid: p.n, one: u, off: 0, top, bottom }); continue; }
      if (last && !last.one && Math.abs(last.paid - sum) < .06) { last.one = u; last.bottom = bottom; } else one = { ...u, sum };
      continue;
    }
    if (less && items.length && /promo|disc|sav|deal|special/i.test(r.text)) { items.at(-1).before = Number(`${less[1]}.${less[2]}`); continue; } // already taken off the price above it
    if (!p) continue;
    const name = p.rest.replace(/^[^\p{L}\d]+/u, '').trim(), key = plain(name);
    if (SKIP.test(key)) continue;
    if (p.n < 0 || SAVING.test(key)) { if (items.length) told.push({ name, off: Math.abs(p.n), after: items.length }); continue; }
    if (!/\p{L}{2}/u.test(name) || !p.n) continue;
    items.push({ text: name, paid: p.n, one: one && Math.abs(one.sum - p.n) < .06 ? one : null, off: 0, top, bottom });
    one = null;
  }
  if (!items.length) return null;

  // The tax letter in front of each name, and the one behind it
  const letter = /^[A-Za-z\d$] (?=\S)/, many = items.filter((i) => letter.test(i.text)).length > items.length / 2;
  for (const i of items) i.text = (many ? i.text.replace(letter, '') : i.text).replace(/(?<=[a-z\d]) ?V$|\s+V$/, '').trim();

  const paid = () => cents(items.reduce((n, i) => n + i.paid, 0) - told.reduce((n, x) => n + x.off, 0)), fits = () => (total === null ? null : Math.abs(paid() - total) < .11); // cash is rounded to 10 cents
  if (fits() === false) { // a saving whose minus was not seen counts double
    const extra = cents(paid() - total) / 2, at = items.findIndex((x, i) => i && Math.abs(x.paid - extra) < .006 && !x.one);
    if (at > 0) { const [x] = items.splice(at, 1); told.push({ name: x.text, off: x.paid, after: at }); }
  }
  for (const x of told) { // to the item it names, else to the one above it
    const said = wordsIn(x.name.replace(SAVING, '')), above = items.slice(0, x.after), score = (i) => wordsIn(i.text).filter((w) => said.some((s) => s === w || (w.length > 3 && (s.startsWith(w) || w.startsWith(s) || apart(s, w, 1) <= 1)))).length;
    const to = above.toReversed().toSorted((a, b) => score(b) - score(a))[0] ?? items[0];
    if (to) to.off = cents(to.off + x.off);
  }
  return {
    shop: shopIn(rows), date: dateIn(rows, today), total, adds: fits(), sum: paid(),
    items: items.map(({ text, paid: p, one: u, off, before = 0, top, bottom }) => {
      const { pack, name } = sizeIn(text);
      return { text, name, paid: p, rand: cents(u ? u.rate : p + before), pack: u?.kg ? '1 kg' : pack, n: u && !u.kg ? u.n : 1, off: cents(off + before), top, bottom };
    }),
  };
}

// Two photos of one long slip, the second from where the first ends or a little above it
export function join(a, b) {
  const same = (x, y) => Math.abs(x.paid - y.paid) < .005 && apart(plain(x.text), plain(y.text), 3) <= 3;
  let n = Math.min(a.items.length, b.items.length);
  while (n && !a.items.slice(-n).every((x, i) => same(x, b.items[i]))) n--;
  const items = [...a.items, ...b.items.slice(n)], total = b.total ?? a.total, taken = a.items.slice(a.items.length - n).reduce((s, x) => s + x.paid, 0), sum = cents(a.sum + b.sum - taken);
  return { shop: a.shop || b.shop, date: b.date || a.date, items, total, sum, adds: total === null ? null : Math.abs(sum - total) < .11 };
}

// ---------- which ingredient it is ----------

const SHORT = Object.entries({ // how tills shorten words. In front: the word, behind it: what is printed
  beef: 'bf bee', chicken: 'ckn chkn chk chck chick chckn chic', mince: 'mnc minc', pork: 'prk', lamb: 'lmb', breast: 'brst brsts bst', thigh: 'thgh thg thighs', fillet: 'flt fllt fill filt filet fillets', drumstick: 'drum drums drmstk', sausage: 'saus sausg', bacon: 'bcn bac', smoked: 'smkd smk',
  tomato: 'tom toms tmto tmt tomat', potato: 'pot pots ptto potat', onion: 'oni onio onin', mushroom: 'mush mushr mshrm mushrm', spinach: 'spin spnch', pepper: 'pep peps ppr', butternut: 'bttrnut btrnut', garlic: 'garl grlc', lettuce: 'lett lettce', carrot: 'carr carrt', cucumber: 'cuc cucum', avocado: 'avo avos', broccoli: 'broc brocc',
  milk: 'mlk', butter: 'buttr bttr btr', cream: 'crm crem', cheddar: 'ched chedd chdr', mozzarella: 'mozz mozza mozzar', cheese: 'chs chse chees', yogurt: 'yog yoghurt yogh yoghrt yghrt', parmesan: 'parm parmes', eggs: 'egg', bread: 'brd', flour: 'flr', sugar: 'sugr sgr', oil: 'ol', sauce: 'sce sauc', vinegar: 'vngr vineg vin', mustard: 'must mstrd', mayonnaise: 'mayo mayon', ketchup: 'ktchp', worcestershire: 'worcester',
  coconut: 'coco cocon ccnut', peanut: 'pnut', chickpeas: 'chickpea chkpea', spaghetti: 'spag spagh', macaroni: 'mac maca', coriander: 'corian coriandr dhania', parsley: 'parsl prsly', basil: 'basl', lemon: 'lem lemn', crushed: 'crshd', frozen: 'frzn frz', white: 'wht whte', brown: 'brn brwn', green: 'grn', red: 'rd', yellow: 'yel yllw', baby: 'bby', sweet: 'swt', fresh: 'frsh', greek: 'grk', plain: 'pln', salmon: 'salm', brinjal: 'aubergine eggplant', passata: 'pass passat',
}).flatMap(([w, list]) => list.split(' ').map((s) => [s, w]));
const LONG = new Map(SHORT);
// What says nothing about which ingredient it is
const FILLER = new Set('fr free range xl lg large med medium small extra virgin virsin virg virgin ex exv lean slcd sliced slice cooked full fat low medium lf ff cream2 org organic pnp ww woolies housebrand ritebrand no name simple truth select choice bulk loose each per kg pack value fresh ripe new prem premium classic original orig trad pure sa salted unsalted salt2 the and with in of blk whole grade'.split(' ').filter((w) => !/\d/.test(w)));
// Words that make another thing of it: tomato sauce is no tomato, and a chicken pie no chicken
const TURNS = new Set('mash schnitzel schnitzl schnitz fritter fritters pie pies soup sauce juice chips crisps chip nuggets nugget burger burgers patties patty spice stock cube cubes flavour flavoured biscuit biscuits bread cake salad mix jam jelly paste puree passata pesto oil milk cheese vinegar powder seasoning noodles noodle sandwich wrap pizza lasagne lasagna samosa pasta gravy dip spread crackers cracker muffin muffins yogurt ice drink cordial soda squash dog cat pet food shampoo lotion soap stew curry casserole kiev strips crumbed viennas polony biltong water flakes butter cream sour condensed evaporated wine beer peanut coconut seeds seed bar chocolate cereal syrup'.split(' '));
const SOFT = new Set('fresh tinned crushed fillet frozen dried plain ground sheet'.split(' ')); // may be left out on a slip
const ALIAS = [[/\bcheddar/, 'cheddar'], [/\bgouda/, 'gouda'], [/^(?!.*(stick|pizza)).*\bmozzarella/, 'mozzarella'], [/\bfeta\b/, 'feta'], [/\bparmesan/, 'parmesan'], [/\bhalloumi/, 'halloumi'], [/\b(?:cake|bread|white) flour/, 'flour'], [/^(?=.*\bbasmati|.*\bjasmine|.*\btastic)(?!.*\bbrown)/, 'white rice'], [/^(?!.*(tomato|sun)).*\bpesto/, 'basil pesto'], [/\btomato puree/, 'tomato passata'], [/\bolive (?:o|oi|oil)\b/, 'olive oil'], [/\bsunflower (?:o|oi|oil)\b/, 'sunflower oil'], [/^(?!.*(lamb|pork|soya|chicken|ostrich|pie|tart)).*\bmince\b/, 'beef mince'], [/\b(?:tomato|all gold) sauce/, 'ketchup'], [/\bsteakhouse|^(?!.*(beef|rump)).*\bstew(?:ing)?\b(?!.*\b(?:lamb|chicken|can|tin))/, 'stewing beef'], [/\bchop(?:ped)? tomato|\btomato chop/, 'tinned crushed tomatoes'], [/\bspring onion|\bspr onion/, 'spring onions'], [/\bbaby marrow|\bcourgette|\bzucchini/, 'baby marrow'], [/\bmielie|\bmealie/, 'mealy'], [/\brump\b/, 'rump steak'], [/\bsirloin\b/, 'sirloin steak'], [/\bribeye|\brib eye/, 'ribeye steak']];

const one = (w) => w.replace(/ies$/, 'y').replace(/(?<=o|ch|sh|x)es$/, '').replace(/(?<![su])s$/, '');
export const slipKey = (text) => plain(sizeIn(text).name).replace(/[^a-z0-9%]+/g, ' ').trim(); // the name on the slip, to know it again
const spelled = (text) => slipKey(text).split(' ').map((w) => w.replace(/\d+/g, '')).filter(Boolean).map((w) => LONG.get(w) ?? w);

const NONE = /\bgarlic (?:bread|roll|loaf|bagu\w*)|\b(?:dish|wash|clean|bleach|candle|scent|deo|bag|bags|wipes?)\w*/;
function like(token, word) { // how well a word of the slip stands for a word of the ingredient, 0 to 1
  if (one(token) === one(word)) return 1;
  if (token.length > 2 && word.startsWith(token)) return .9;
  if (word.length > 5 && token.length > 4 && apart(one(token), one(word), 1) <= 1) return .85;
  return 0;
}
// names: the ingredients to choose from. learned: Map(slipKey -> ingredient), what was chosen before.
// Returns (text) => { name, sure } or null. Not sure: worth showing, to be ticked by hand
export function matcher(names, learned = new Map()) {
  const list = names.map((name) => ({ name, words: plain(name).split(/[^a-z]+/).filter(Boolean) })), has = new Map(list.map((x) => [plain(x.name), x.name]));
  return (text) => {
    const known = learned.get(slipKey(text));
    if (known) return { name: known, sure: true };
    const tokens = spelled(text), said = tokens.join(' ');
    if (NONE.test(said)) return null;
    for (const [is, name] of ALIAS) if (is.test(said) && has.has(name)) return { name: has.get(name), sure: true };
    let best = null;
    for (const { name, words } of list) {
      const left = [...tokens], need = words.some((w) => !SOFT.has(one(w))) ? words.filter((w) => !SOFT.has(one(w))) : words;
      let sum = 0, miss = false;
      for (const w of words) {
        const at = left.map((t, i) => [like(t, w), i]).sort((a, b) => b[0] - a[0])[0];
        if (at?.[0]) { sum += at[0]; left.splice(at[1], 1); } else if (need.includes(w)) { miss = true; break; }
      }
      if (miss || !sum || left.some((t) => TURNS.has(t))) continue;
      const over = left.filter((t) => t.length > 1 && !FILLER.has(t)).length, share = sum / (sum + over), score = sum + share - .1 * (words.length - need.length);
      if (!best || score > best.score) best = { name, score, sure: share >= .5 };
    }
    return best && { name: best.name, sure: best.sure };
  };
}
