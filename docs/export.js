// The Export window of a recipe: a preview of its PDF, and where it can go. The amounts are those on the recipe's page,
// for as many people and in the units that are chosen there.
import { lib } from './vault-scripts.js';
import { svg } from './lean.js';
import { shares } from './week.js';
import { OWNER } from './people.js';
import { convertLine, convertStep, neat } from './units.js';
import { PHOTO, layout, pdf, svgs } from './pdf.js';

const ICON = svg('<path d="M12 14.500V4M8 7.500L12 3.500l4 4M7 11H5v9.500h14V11h-2"/>');
const WAIT = 6000; // ms for the photo, after which the PDF goes without it
const MAIL = 6000; // characters of an address that Gmail surely takes

// Without the Markdown inside a line
export const bare = (s) => s.replace(/!\[\[[^\]]*\]\]/g, '').replace(/\[\[(?:[^\]|]+\|)?([^\]]+)\]\]/g, '$1').replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1').trim();
const rows = (t) => t.split('\n').filter((l) => l.trim());

// What goes in the PDF and in the text. serves: "2 people", units: see units.js
export function contentOf(r, { serves, units }) {
  let host = ''; try { host = new URL(r.source).hostname.replace(/^www\./, ''); } catch { /* not a link */ }
  return {
    name: r.name,
    facts: [['Time', r.time], ['Servings', serves], ['Cuisine', r.cuisine]].filter(([, v]) => v),
    source: r.source ? { text: host || bare(r.source), url: host ? r.source : '' } : null,
    ingredients: rows(r.ingredients).map((l) => (/^#/.test(l) ? { head: bare(l.replace(/^#+\s*/, '')) } : { text: bare(convertLine(r.scale === 1 ? l : neat(lib.scaleLine(l, r.scale)), units)) })).filter((l) => l.head || l.text),
    steps: rows(r.directions).map((l) => bare(convertStep(l, units)).replace(/^[-*+]\s+/, '').replace(/^step \d+\s*[:.]\s*/i, '')).filter(Boolean), // the numbers are added
    boxes: [...(r.notes ? [{ title: 'Notes', lines: rows(r.notes).map(bare) }] : []), ...r.extra.map((x) => ({ title: x.title, lines: rows(x.text).map(bare) }))],
  };
}

export const textOf = (c) => [
  c.name, c.facts.map(([k, v]) => `${k}: ${v}`).join('\n'),
  'Ingredients\n' + c.ingredients.map((l) => (l.head ? `\n${l.head}` : `- ${l.text}`)).join('\n'),
  'Directions\n' + c.steps.map((s, i) => `${i + 1}. ${s}`).join('\n'),
  ...c.boxes.map((b) => b.title + '\n' + b.lines.join('\n')), c.source ? 'Source: ' + (c.source.url || c.source.text) : '',
].filter(Boolean).join('\n\n');

export function mailTo(name, text) { // a new email in Gmail. A page cannot attach a file to it
  const link = (body) => 'https://mail.google.com/mail/?' + new URLSearchParams({ view: 'cm', fs: '1', su: name, body }), full = link(text);
  return full.length <= MAIL ? full : link(`The recipe for ${name} is in the attached PDF.`);
}

export function exporting({ $, esc, store, person, serve, recipe, acts, sheet, pictures, copy }) {
  const button = (r) => `<button type="button" class="icon" data-act="export" data-name="${esc(r.name)}" aria-label="Export recipe" title="Export recipe as PDF">${ICON}</button>`;
  let now = null; // { content, bytes, file } of the window that is open

  async function photoOf(name) { // cut to the shape it has on the page, as a JPEG
    const src = name && ((await pictures.get(name)) || (await pictures.card(name)));
    if (!src) return null;
    const img = new Image(); img.src = src; await img.decode();
    const w = Math.min(760, img.naturalWidth), h = Math.round((w * PHOTO.h) / PHOTO.w), c = Object.assign(document.createElement('canvas'), { width: w, height: h }), scale = Math.max(w / img.naturalWidth, h / img.naturalHeight), g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high';
    g.drawImage(img, (w - img.naturalWidth * scale) / 2, (h - img.naturalHeight * scale) / 2, img.naturalWidth * scale, img.naturalHeight * scale);
    return { data: c.toDataURL('image/jpeg', .85).split(',')[1], w, h };
  }

  const say = (html) => { const p = $('#sheet .export .said'); if (p) p.innerHTML = html; };

  acts.export = async (b) => {
    const r = recipe(b.dataset.name), to = (act, label, main) => `<button type="button" class="btn${main ? ' main' : ''}" data-act="${act}" disabled>${label}</button>`;
    sheet(`<div class="shut"><h2>Export ${esc(r.name)}</h2><button class="btn" data-act="close">Close</button></div><div class="in export"><div class="preview"><p class="muted">Making the preview</p></div>
      <div class="ways">${shares ? to('pdf-share', 'Send with Gmail or another app', true) : ''}${to('pdf-save', 'Save to this device', !shares)}${person.guest() ? '' : to('pdf-drive', 'Save to Google Drive')}${shares ? '' : to('pdf-mail', 'Send with Gmail')}${to('pdf-copy', 'Copy as text instead')}<p class="said muted" role="status"></p></div></div>`, 'exports');
    const mine = (now = { content: contentOf(r, { serves: serve.say(r).replace(/^for /, ''), units: serve.units(r) }) });
    const photo = await Promise.race([photoOf(r.image).catch(() => null), new Promise((done) => setTimeout(done, WAIT, null))]);
    if (mine !== now || !$('#sheet .export')) return; // closed, or another recipe by now
    const pages = layout({ ...mine.content, photo });
    mine.bytes = pdf(pages, { title: r.name, photo });
    mine.file = new File([mine.bytes], r.name + '.pdf', { type: 'application/pdf' });
    $('#sheet .preview').innerHTML = `<button type="button" data-act="pdf-zoom" aria-pressed="false" aria-label="Enlarge the preview">${svgs(pages, photo)}</button>`;
    for (const x of document.querySelectorAll('#sheet .ways button')) x.disabled = false;
  };
  acts['pdf-zoom'] = (b) => b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true');

  function save() {
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(now.file), download: now.file.name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  acts['pdf-save'] = () => { save(); say('Saved to your downloads.'); };
  acts['pdf-share'] = async () => {
    const what = { files: [now.file], title: now.content.name };
    if (!navigator.canShare?.(what)) return say('This browser cannot send files. Save the PDF to this device and send it from there.');
    try { await navigator.share(what); } catch (e) { if (e.name !== 'AbortError') say('This could not be sent. Try again, or save the PDF to this device.'); }
  };
  acts['pdf-mail'] = () => {
    save();
    window.open(mailTo(now.content.name, textOf(now.content)), '_blank', 'noopener');
    say('The PDF is in your downloads, and Gmail is open in a new tab. Drag the PDF into the email to attach it.');
  };
  acts['pdf-copy'] = () => copy(now.content.name, textOf(now.content));
  acts['pdf-drive'] = async (b) => {
    const mine = now;
    b.disabled = true; say('Saving to Google Drive');
    let done;
    try {
      const { id } = await store.ask('pdf', { name: mine.content.name + (store.own ? ` (${person.me()})` : ''), data: btoa(Array.from(mine.bytes, (c) => String.fromCharCode(c)).join('')) });
      done = person.user() === OWNER ? `Saved in the folder Recipe PDFs. <a href="https://drive.google.com/file/d/${encodeURIComponent(id)}/view" target="_blank" rel="noopener">Open in Drive</a>` : `Saved in the folder Recipe PDFs in ${OWNER}’s Google Drive.`;
    } catch (e) { done = esc(e.message === 'unknown request' ? 'Google Drive does not take PDFs from the site yet, because its script is older.' : e.offline ? 'No connection. Save the PDF to this device, or try again later.' : `Not saved: ${e.message}`); }
    if (mine !== now) return;
    b.disabled = false; say(done);
  };
  return { button };
}
