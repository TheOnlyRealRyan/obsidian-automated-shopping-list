// The drawings on the Analytics tab. Each one takes plain numbers and returns HTML.
// data-tip is the text of the tooltip, one line per line; the first line is the strong one.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const share = (n, all) => { const p = (n / all) * 100; return !all || !n ? '0%' : p < 1 ? 'under 1%' : Math.round(p) + '%'; };

// The top of an axis and its steps, in whole numbers: 7 -> [0, 2, 4, 6, 8]
export function ticks(max) {
  const rough = Math.max(1, max) / 4, ten = 10 ** Math.floor(Math.log10(rough)), step = Math.max(1, [1, 2, 5, 10].map((n) => n * ten).find((n) => n >= rough));
  const out = [0];
  while (out.at(-1) < Math.max(1, max)) out.push(out.at(-1) + step);
  return out;
}

// parts: [{ label, n, color, href }]. A circle split into its parts, with the total in the middle and every number beside it
export function donut(parts, { total, unit, shares = true }) { // shares: false when the parts are percents themselves
  const list = parts.filter((p) => p.n), all = list.reduce((n, p) => n + p.n, 0), R = 42, round = 2 * Math.PI * R, gap = list.length > 1 ? 1.6 : 0;
  let from = 0;
  const arcs = list.map((p) => {
    const len = (p.n / all) * round, at = from; from += len;
    return `<circle cx="60" cy="60" r="${R}" stroke="${p.color}" stroke-dasharray="${Math.max(.8, len - gap)} ${round}" stroke-dashoffset="${-(at + gap / 2)}" data-tip="${esc(`${shares ? `${p.n} (${share(p.n, all)})` : p.n + '%'}\n${p.label}`)}"/>`;
  }).join('');
  const row = (p) => `<i class="key" style="background:${p.color}"></i><span>${esc(p.label)}</span>${shares ? `<b>${p.n}</b><small>${share(p.n, all)}</small>` : `<b></b><small>${p.n}%</small>`}`;
  return `<div class="donut"><div class="ring"><svg viewBox="0 0 120 120" aria-hidden="true"><g transform="rotate(-90 60 60)">${arcs || `<circle cx="60" cy="60" r="${R}" stroke="var(--raise)"/>`}</g></svg><div class="mid"><b>${total ?? all}</b><span>${esc(unit)}</span></div></div>
    <ul class="legend">${list.map((p) => `<li>${p.href ? `<a href="${esc(p.href)}">${row(p)}</a>` : `<div>${row(p)}</div>`}</li>`).join('')}</ul></div>`;
}

// One share of a whole as a small ring
export const dial = (n, all) => `<svg class="dial" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="19" stroke="var(--tint)"/><circle cx="24" cy="24" r="19" stroke="var(--accent)" stroke-linecap="round" transform="rotate(-90 24 24)" stroke-dasharray="${all ? (n / all) * 119.4 : 0} 200"${n ? '' : ' opacity="0"'}/></svg>`;

// rows: [{ label, n, of, href, tip }]. With `of` the bar is n out of that many, otherwise it is measured against the largest
export function bars(rows) {
  const top = Math.max(1, ...rows.map((r) => r.n));
  return `<ul class="bars">${rows.map((r) => {
    const inside = `<span>${esc(r.label)}</span><i class="${r.of === undefined ? '' : 'track'}"><b style="width:${(r.n / (r.of ?? top)) * 100 || 0}%"></b></i><span class="n">${r.n}${r.of === undefined ? '' : `<small> of ${r.of}</small>`}</span>`;
    return `<li>${r.href ? `<a href="${esc(r.href)}">${inside}</a>` : `<div>${inside}</div>`}</li>`;
  }).join('')}</ul>`;
}

const grid = (steps) => `<div class="grid" aria-hidden="true">${steps.map((t) => `<span style="bottom:${(t / steps.at(-1)) * 100}%"><em>${t}</em></span>`).join('')}</div>`;

// cols: [{ label, parts: [{ label, n, color }], act }]. Standing bars, split into parts when there is more than one
// A column with an `act` is a button, also when it is empty if it says `open`
export function columns(cols, { name, amount = (n) => `${n} ${n === 1 ? 'time' : 'times'}` }) {
  const sum = (c) => c.parts.reduce((n, p) => n + p.n, 0), steps = ticks(Math.max(...cols.map(sum))), top = steps.at(-1);
  return `<div class="plot">${grid(steps)}<div class="cols" role="group" aria-label="${esc(name)}">${cols.map((c) => {
    const n = sum(c), some = c.parts.filter((p) => p.n), tip = `${amount(n)}\n${c.title ?? c.label}${some.length > 1 || some[0]?.label ? '\n' + some.map((p) => `${p.label}: ${p.n}`).join('\n') : ''}`;
    const tag = c.act && (n || c.open) ? 'button' : 'div';
    return `<${tag} class="col" ${n || tag === 'button' ? `data-tip="${esc(tip)}"` : ''} ${tag === 'button' ? c.act + ` aria-label="${esc(tip.replace(/\n/g, ', '))}"` : `role="img" aria-label="${esc((c.title ?? c.label) + ': ' + amount(n))}"`}><span class="stack" style="height:${(n / top) * 100}%">${some.map((p) => `<i style="flex:${p.n};background:${p.color}"></i>`).reverse().join('')}</span></${tag}>`;
  }).join('')}</div></div><div class="axis" aria-hidden="true">${cols.map((c) => `<span>${esc(c.label)}</span>`).join('')}</div>`;
}

// lines: [{ label, color, days: running total per day, wide }], over `length` days; marks: [[day, text]] along the bottom
export function line(lines, { length, marks, name, day }) {
  const steps = ticks(Math.max(...lines.map((l) => l.days.at(-1) ?? 0))), top = steps.at(-1), x = (i) => (length > 1 ? (i / (length - 1)) * 1000 : 0), y = (n) => 300 - (n / top) * 300;
  const path = (days) => days.reduce((d, n, i) => d + (i === 0 ? `M0 ${y(n)}` : n !== days[i - 1] || i === days.length - 1 ? `L${x(i).toFixed(1)} ${y(days[i - 1]).toFixed(1)}L${x(i).toFixed(1)} ${y(n).toFixed(1)}` : ''), '');
  const main = lines[0], end = main.days.length - 1;
  const said = `${name}. ${lines.map((l) => `${l.label}: ${l.days.at(-1) ?? 0}`).join(', ')}`;
  return `<div class="plot"><div class="lines" tabindex="0" role="img" aria-label="${esc(said)}" data-lines="${esc(JSON.stringify({ length, first: day, lines: lines.map((l) => ({ label: l.label, color: l.color, days: l.days })) }))}">${grid(steps)}
    <svg viewBox="0 0 1000 300" preserveAspectRatio="none" aria-hidden="true"><path d="${path(main.days)}L${x(end)} 300L0 300Z" fill="${main.color}" opacity=".1"/>${[...lines].reverse().map((l) => `<path d="${path(l.days)}" fill="none" stroke="${l.color}" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`).join('')}</svg>
    <span class="dot" style="left:${x(end) / 10}%;bottom:${((main.days.at(-1) ?? 0) / top) * 100}%;background:${main.color}"></span><span class="hair" hidden></span></div></div>
    <div class="marks" aria-hidden="true">${marks.map(([i, t]) => `<span style="left:${x(i) / 10}%">${esc(t)}</span>`).join('')}</div>`;
}

export const legend = (items) => `<ul class="keys">${items.map((i) => `<li><i class="key" style="background:${i.color}"></i>${esc(i.label)}</li>`).join('')}</ul>`;

// The one tooltip. It follows the pointer or the keyboard, and only repeats what the page also says
export function tooltips() {
  const box = document.createElement('div');
  box.id = 'tip'; box.setAttribute('aria-hidden', 'true'); box.popover = 'manual'; document.body.append(box);
  const hide = () => { if (box.matches(':popover-open')) box.hidePopover(); document.querySelectorAll('.hair').forEach((h) => { h.hidden = true; }); };
  function show(rows, x, y) { // rows: [{ text, color }]
    box.replaceChildren(...rows.map((r, i) => { const el = document.createElement(i ? 'span' : 'b'); el.textContent = r.text; if (r.color) { const k = document.createElement('i'); k.style.background = r.color; el.prepend(k); } return el; }));
    if (!box.matches(':popover-open')) box.showPopover();
    const w = box.offsetWidth, h = box.offsetHeight;
    box.style.left = Math.max(8, Math.min(innerWidth - w - 8, x - w / 2)) + 'px';
    box.style.top = (y - h - 14 > 8 ? y - h - 14 : y + 20) + 'px';
  }
  const text = (el) => el.dataset.tip.split('\n').map((t) => ({ text: t }));
  const at = new WeakMap();
  function lineAt(el, i) {
    const d = JSON.parse(el.dataset.lines), day = new Date(d.first + 'T12:00:00'), r = el.getBoundingClientRect(), n = Math.max(0, Math.min(d.length - 1, i));
    day.setDate(day.getDate() + n); at.set(el, n);
    const hair = el.querySelector('.hair'), part = d.length > 1 ? n / (d.length - 1) : 0;
    hair.hidden = false; hair.style.left = part * 100 + '%';
    show([{ text: day.toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', ...(d.lines.length > 1 ? {} : { year: 'numeric' }) }) }, ...d.lines.filter((l) => l.days[n] !== undefined).map((l) => ({ text: `${l.days[n]}  ${l.label}`, color: l.color }))], r.left + part * r.width, r.top + 30);
    return d;
  }
  document.addEventListener('pointermove', (e) => {
    const el = e.target.closest?.('[data-tip], [data-lines]');
    if (!el) return hide();
    if (el.dataset.lines) { const r = el.getBoundingClientRect(), n = JSON.parse(el.dataset.lines).length; lineAt(el, Math.round(((e.clientX - r.left) / r.width) * (n - 1))); } else show(text(el), e.clientX, e.clientY);
  });
  document.addEventListener('focusin', (e) => {
    const el = e.target;
    if (!el.matches?.(':focus-visible')) return;
    if (el.dataset.lines) lineAt(el, Infinity); else if (el.dataset.tip) { const r = el.getBoundingClientRect(); show(text(el), r.left + r.width / 2, r.top + r.height / 3); }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') return hide();
    const el = e.target, by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!by || !el.dataset?.lines) return;
    e.preventDefault(); lineAt(el, (at.get(el) ?? 0) + by * (e.shiftKey ? 30 : 7));
  });
  for (const gone of ['focusout', 'pointerleave', 'click']) document.addEventListener(gone, hide);
  addEventListener('scroll', hide, { passive: true, capture: true }); addEventListener('hashchange', hide);
}
