// Lays a recipe out on A4 pages and writes them as a PDF, without a library. The preview is drawn from the same layout, as
// SVG, so what it shows is what the file has. The letters are Helvetica, which every PDF reader brings along.
const WIDTHS = [
  '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584 350 556 350 222 556 333 1000 556 556 333 1000 667 333 1000 350 611 350 350 222 222 333 333 350 556 1000 333 1000 500 333 944 350 500 667 278 333 556 556 556 556 260 556 333 737 370 556 584 333 737 333 400 584 333 333 333 556 537 278 333 333 365 556 834 834 834 611 667 667 667 667 667 667 1000 722 667 667 667 667 278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 556 556 556 556 556 556 889 500 556 556 556 556 278 278 278 278 556 556 556 556 556 556 556 584 611 556 556 556 556 500 556 500',
  '278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584 350 556 350 278 556 500 1000 556 556 333 1000 667 333 1000 350 611 350 350 278 278 500 500 350 556 1000 333 1000 556 333 944 350 500 667 278 333 556 556 556 556 280 556 333 737 370 556 584 333 737 333 400 584 333 333 333 611 556 278 333 333 365 556 834 834 834 611 722 722 722 722 722 722 1000 722 667 667 667 667 278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 556 556 556 556 556 556 889 556 556 556 556 556 278 278 278 278 611 611 611 611 611 611 611 584 611 611 611 611 611 556 611 556',
].map((t) => t.split(' ').map(Number)); // of the characters 32 to 255, regular and bold, in thousandths of the letter size
const HIGH = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ'; // 128 to 159 in the letters of a PDF, the rest is Latin-1

// The text in the letters that the PDF has. What it lacks becomes something close, or goes
export function plain(s) {
  return [...String(s ?? '').replace(/(\d)\s*(?=[⅐-⅞])/g, '$1 ').replace(/[\u200b-\u200d\u2060\ufe0f]/g, '').replace(/\s/g, ' ').replace(/[‐‑]/g, '-').replace(/−/g, '-').replace(/→/g, '->').replace(/≈/g, '~')]
    .map((c) => (fits(c) ? c : [...c.normalize('NFKD').replace(/⁄/g, '/')].filter(fits).join(''))).join('').replace(/ {2,}/g, ' ').trim();
}
const fits = (c) => (c >= ' ' && c <= '~') || (c >= '\u00a0' && c <= 'ÿ') || (c > 'ÿ' && HIGH.includes(c));
const code = (c) => (HIGH.includes(c) ? 128 + HIGH.indexOf(c) : c.charCodeAt(0));
export const widthOf = (s, size, bold) => ([...s].reduce((n, c) => n + WIDTHS[bold ? 1 : 0][code(c) - 32], 0) * size) / 1000;

export function wrap(text, width, size, bold) {
  const out = [];
  let line = '';
  for (let word of plain(text).split(' ')) {
    const next = line ? line + ' ' + word : word;
    if (widthOf(next, size, bold) <= width) { line = next; continue; }
    if (line) out.push(line);
    while (widthOf(word, size, bold) > width) { // a word longer than the line, such as an address
      let n = word.length - 1;
      while (n > 1 && widthOf(word.slice(0, n), size, bold) > width) n--;
      out.push(word.slice(0, n)); word = word.slice(n);
    }
    line = word;
  }
  return line ? [...out, line] : out;
}

// ---------- the layout ----------

export const PAGE = { w: 595, h: 842 };
export const PHOTO = { w: 190, h: 142 };
const EDGE = 48, FOOT = 60, GAP = 30, LEFT = 176, INK = '#25252a', SOFT = '#696972', ACCENT = '#6847d6', LINE = '#e1e1e5';

// r: { name, facts: [[label, text]], source: { text, url } or null, ingredients: [{ head } or { text }], steps: [text], boxes: [{ title, lines }], photo: { data, w, h } or null }
// Returns the pages, each a list of what is on it. y counts from the top, and is the line that the letters stand on
export function layout(r) {
  const pages = [[]], put = (page, item) => { while (pages.length <= page) pages.push([]); pages[page].push(item); };
  const text = (page, s, x, y, size, { bold = false, color = INK, url } = {}) => put(page, { is: 'text', s, x, y, size, bold, color, url, w: widthOf(s, size, bold) });

  // The top: the name and the facts, with the photo on the right
  const room = PAGE.w - EDGE * 2 - (r.photo ? PHOTO.w + 24 : 0);
  let y = EDGE;
  for (const l of wrap(r.name, room, 25, true)) { y += 29; text(0, l, EDGE, y - 7, 25, { bold: true }); }
  y += 8;
  for (const [label, value, url] of [...r.facts, ...(r.source ? [['Source', r.source.text, r.source.url]] : [])]) {
    const all = wrap(value, room - 66, 10);
    all.forEach((l, i) => { y += 15; if (!i) text(0, plain(label), EDGE, y, 10, { color: SOFT }); text(0, l, EDGE + 66, y, 10, { url, color: url ? ACCENT : INK }); });
  }
  if (r.photo) { put(0, { is: 'photo', x: PAGE.w - EDGE - PHOTO.w, y: EDGE, ...PHOTO }); y = Math.max(y, EDGE + PHOTO.h); }
  y += 20;
  put(0, { is: 'box', x: EDGE, y, w: PAGE.w - EDGE * 2, h: 1, color: LINE });
  const top = y + 8;

  // Two columns, each of which goes on by itself on the next page
  const column = (x, width) => {
    let page = 0, at = top;
    const need = (h) => { if (at + h > PAGE.h - FOOT) { page++; at = EDGE; } };
    const lines = (all, size, step, o = {}) => all.forEach((l) => { need(step); at += step; text(page, l, x + (o.in ?? 0), at, size, o); });
    return {
      gap: (h) => { if (at > EDGE) at += h; },
      head: (t, size, o) => { const all = wrap(t, width, size, true); need(all.length * size * 1.3 + 34); lines(all, size, size * 1.3, { bold: true, ...o }); }, // never alone at the foot of a page
      item(t, mark) { // mark: the number of a step
        const inset = mark ? 20 : 0, all = wrap(t, width - inset, 10.5);
        if (all.length < 5) need(all.length * 14.5); // a short one stays together
        else need(29);
        if (mark) { text(page, mark, x, at + 14.5, 10.5, { bold: true, color: ACCENT }); }
        lines(all, 10.5, 14.5, { in: inset });
      },
      rule: () => { at += 5; put(page, { is: 'box', x, y: at, w: width, h: .5, color: LINE }); },
    };
  };
  const a = column(EDGE, LEFT), b = column(EDGE + LEFT + GAP, PAGE.w - EDGE * 2 - LEFT - GAP);
  a.gap(10); a.head('Ingredients', 14);
  a.gap(4);
  r.ingredients.forEach((l, i) => {
    if (l.head) { a.gap(9); a.head(l.head, 10.5); a.gap(3); } else { a.item(l.text); if (r.ingredients[i + 1]?.text) a.rule(); }
  });
  if (!r.ingredients.length) a.item('No ingredients yet.');
  b.gap(10); b.head('Directions', 14); b.gap(4);
  r.steps.forEach((s, i) => { b.item(s, String(i + 1)); b.gap(6); });
  if (!r.steps.length) b.item('No directions yet.');
  for (const x of r.boxes) { b.gap(12); b.head(x.title, 12); b.gap(2); x.lines.forEach((l) => { b.item(l); b.gap(3); }); }

  if (pages.length > 1) pages.forEach((_, i) => {
    const n = `${i + 1} / ${pages.length}`;
    text(i, wrap(r.name, 380, 9)[0] ?? '', EDGE, PAGE.h - 32, 9, { color: SOFT });
    text(i, n, PAGE.w - EDGE - widthOf(n, 9), PAGE.h - 32, 9, { color: SOFT });
  });
  return pages;
}

// ---------- the preview ----------

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const num = (v) => String(Math.round(v * 100) / 100);
export const svgs = (pages, photo) => pages.map((items, i) => `<svg class="sheet-a4" viewBox="0 0 ${PAGE.w} ${PAGE.h}" role="img" aria-label="Page ${i + 1} of ${pages.length}" font-family="Helvetica, Arial, sans-serif">${items.map((x) =>
  x.is === 'text' ? `<text x="${num(x.x)}" y="${num(x.y)}" font-size="${x.size}" fill="${x.color}"${x.bold ? ' font-weight="700"' : ''} textLength="${num(x.w)}" lengthAdjust="spacingAndGlyphs">${esc(x.s)}</text>`
    : x.is === 'box' ? `<rect x="${x.x}" y="${num(x.y)}" width="${x.w}" height="${x.h}" fill="${x.color}"/>`
      : `<image x="${x.x}" y="${x.y}" width="${x.w}" height="${x.h}" preserveAspectRatio="none" href="data:image/jpeg;base64,${photo.data}"/>`).join('')}</svg>`).join('');

// ---------- the file ----------

const ink = (hex) => [1, 3, 5].map((i) => num(parseInt(hex.slice(i, i + 2), 16) / 255)).join(' ') + ' rg';
const inLetters = (s) => '(' + [...s].map((c) => String.fromCharCode(code(c))).join('').replace(/[\\()]/g, '\\$&') + ')';
const inUnicode = (s) => '<FEFF' + [...Array(s.length).keys()].map((i) => s.charCodeAt(i).toString(16).padStart(4, '0')).join('') + '>';

// photo: { data: a JPEG in base64, w, h in pixels } or null. Returns the bytes
export function pdf(pages, { title, photo = null }) {
  const parts = [], add = (body) => parts.push(body); // the objects, numbered from 1
  const stream = (dict, data) => `<< ${dict}/Length ${data.length} >>\nstream\n${data}\nendstream`;
  const FIRST = photo ? 7 : 6; // the first page. 1 catalog, 2 pages, 3 about, 4 and 5 letters, 6 photo
  add('<< /Type /Catalog /Pages 2 0 R /Lang (en) /ViewerPreferences << /DisplayDocTitle true >> >>');
  add(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${FIRST + i * 2} 0 R`).join(' ')}] >>`);
  add(`<< /Title ${inUnicode(title)} >>`);
  for (const name of ['Helvetica', 'Helvetica-Bold']) add(`<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`);
  if (photo) add(stream(`/Type /XObject /Subtype /Image /Width ${photo.w} /Height ${photo.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode `, atob(photo.data)));
  pages.forEach((items, i) => {
    const links = items.filter((x) => x.url && /^https?:\/\/[\x21-\x7e]+$/.test(x.url)).map((x) => `<< /Type /Annot /Subtype /Link /Border [0 0 0] /Rect [${[x.x, PAGE.h - x.y - 3, x.x + x.w, PAGE.h - x.y + x.size].map(num).join(' ')}] /A << /S /URI /URI ${inLetters(x.url)} >> >>`);
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.w} ${PAGE.h}] /Resources << /Font << /F0 4 0 R /F1 5 0 R >>${photo ? ' /XObject << /P 6 0 R >>' : ''} >> /Contents ${FIRST + i * 2 + 1} 0 R${links.length ? ` /Annots [${links.join(' ')}]` : ''} >>`);
    add(stream('', items.map((x) => (x.is === 'text' ? `BT ${ink(x.color)} /F${x.bold ? 1 : 0} ${x.size} Tf ${num(x.x)} ${num(PAGE.h - x.y)} Td ${inLetters(x.s)} Tj ET`
      : x.is === 'box' ? `${ink(x.color)} ${num(x.x)} ${num(PAGE.h - x.y - x.h)} ${num(x.w)} ${x.h} re f`
        : `q ${x.w} 0 0 ${x.h} ${num(x.x)} ${num(PAGE.h - x.y - x.h)} cm /P Do Q`)).join('\n')));
  });
  let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
  const at = parts.map((body, i) => { const here = out.length; out += `${i + 1} 0 obj\n${body}\nendobj\n`; return here; });
  const xref = out.length;
  out += `xref\n0 ${parts.length + 1}\n0000000000 65535 f \n${at.map((n) => String(n).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${parts.length + 1} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(out, (c) => c.charCodeAt(0));
}
