// Draws the monthly report as pictures the size of a phone's story (1080 by 1920).
const W = 1080, H = 1920, FONT = '"Schibsted Grotesk", system-ui, sans-serif';
const TONES = [['#2b1d6b', '#ad97f7'], ['#7c2a22', '#f3a79c'], ['#1f4f2b', '#9fd8a8'], ['#174a73', '#9accf2'], ['#5b2a70', '#dcb0ee'], ['#6a4408', '#f2c877']]; // ground and accent; white and the accent read well on every one

function wrap(c, text, width) {
  const out = [];
  for (const part of String(text).split('\n')) {
    let line = '';
    for (const word of part.split(' ')) { const next = line ? line + ' ' + word : word; if (line && c.measureText(next).width > width) { out.push(line); line = word; } else line = next; }
    out.push(line);
  }
  return out;
}
function fit(c, text, width, weight, sizes, lines) { // the largest size at which the text needs no more than so many lines
  for (const size of sizes) { c.font = `${weight} ${size}px ${FONT}`; const list = wrap(c, text, width); if (list.length <= lines && list.every((l) => c.measureText(l).width <= width)) return { size, list }; }
  const size = sizes.at(-1), list = wrap(c, text, width).slice(0, lines);
  return { size, list };
}
function cut(c, text, width) { let t = text; while (t.length > 1 && c.measureText(t + '…').width > width) t = t.slice(0, -1); return t === text || c.measureText(text).width <= width ? text : t.trimEnd() + '…'; }

export function drawSlide(canvas, slide, n, all, scale = 1) {
  canvas.width = W * scale; canvas.height = H * scale;
  const c = canvas.getContext('2d'), [ground, accent] = TONES[n % TONES.length], X = 96, wide = W - 2 * X;
  c.scale(scale, scale);
  c.fillStyle = ground; c.fillRect(0, 0, W, H);
  // the days of the plan as a line of dots, as on the sign-in page
  const dots = Array.from({ length: 7 }, (_, i) => [X + (i * wide) / 6, 1610 + [30, -50, 20, -90, 0, -60, 25][(i + n * 2) % 7]]);
  c.strokeStyle = accent; c.globalAlpha = .45; c.lineWidth = 5; c.lineJoin = 'round';
  c.beginPath(); dots.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); c.globalAlpha = 1;
  dots.forEach(([x, y], i) => { c.beginPath(); c.arc(x, y, i === n % 7 ? 34 : 20, 0, 7); c.fillStyle = i === n % 7 ? '#fff' : accent; c.fill(); });
  c.textBaseline = 'alphabetic';
  c.fillStyle = accent; c.font = `600 46px ${FONT}`; c.fillText(slide.over, X, 300);
  const rows = slide.rows ?? [], big = fit(c, slide.big, wide, 750, rows.length ? [132, 112, 96, 80] : [208, 176, 148, 124, 104, 88], rows.length ? 1 : 5);
  c.fillStyle = '#fff'; c.font = `750 ${big.size}px ${FONT}`;
  let y = 330 + big.size * .95;
  for (const l of big.list) { c.fillText(l, X - big.size * .04, y); y += big.size * 1.06; }
  y += rows.length ? 0 : 30 - big.size * .45;
  if (slide.text) { const t = fit(c, slide.text, wide, 500, [56, 48], 6); c.fillStyle = '#fff'; c.font = `500 ${t.size}px ${FONT}`; for (const l of t.list) { c.fillText(l, X, y); y += t.size * 1.35; } }
  for (const [label, value] of rows) {
    c.fillStyle = accent; c.globalAlpha = .4; c.fillRect(X, y - 6, wide, 2); c.globalAlpha = 1; y += 74;
    c.font = `500 44px ${FONT}`; c.fillStyle = accent; const room = wide - c.measureText(label).width - 40; c.fillText(label, X, y);
    c.font = `650 48px ${FONT}`; c.fillStyle = '#fff'; c.textAlign = 'right'; c.fillText(cut(c, value, room), W - X, y); c.textAlign = 'left'; y += 42;
  }
  c.font = `600 38px ${FONT}`; c.fillStyle = accent; c.fillText('Dinners', X, 1790); c.textAlign = 'right'; c.fillText(`${n + 1} of ${all}`, W - X, 1790); c.textAlign = 'left';
}

export async function pictures(list, name) { // the slides as files, for sharing or saving
  const out = [];
  for (const [i, s] of list.entries()) {
    const el = document.createElement('canvas'); drawSlide(el, s, i, list.length);
    out.push(new File([await new Promise((done) => el.toBlob(done, 'image/png'))], `${name} ${i + 1}.png`, { type: 'image/png' }));
  }
  return out;
}
export const fonts = () => Promise.all([500, 600, 650, 750].map((w) => document.fonts.load(`${w} 40px "Schibsted Grotesk"`))).catch(() => {});
