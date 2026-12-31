// The scrapbook: a photo for each time a dish was cooked, so that you can see it get better. The photo is asked for in the window with the
// score, saved in Media/Images by the script like a recipe's own photo, and named in the Photo column of the note "Cooking History".
// It shows on the recipe's page, oldest first, and all together under Scrapbook in Analytics.
import { norm } from './vault.js';
import { at } from './cooks.js';
import { shrink } from './photo.js';
import { BIN, svg } from './lean.js';

const CAMERA = svg('<path d="M4 8h3.500L9 5.500h6L16.500 8H20v11H4z"/><circle cx="12" cy="13" r="3.500"/>');
const BEFORE = svg('<path d="M15 5l-7 7 7 7"/>'), AFTER = svg('<path d="M9 5l7 7-7 7"/>');
const RECENT = 3; // days in which a photo goes with the last time it was cooked, and not with a new date

// The dishes with photos, the one photographed last first: [{ name, shots: [cook], oldest first }]
export function albums(rows) {
  const by = new Map();
  for (const x of rows) if (x.photo) { const k = norm(x.name); if (!by.has(k)) by.set(k, { name: x.name, shots: [] }); by.get(k).shots.push(x); }
  return [...by.values()].sort((a, b) => (at(a.shots.at(-1)) < at(b.shots.at(-1)) ? 1 : -1));
}
// Which cook a photo taken now belongs to: the last one, if it was just now and has none yet
export function latestWithout(rows, today) {
  const x = rows.at(-1), days = x ? (Date.parse(today) - Date.parse(x.day)) / 864e5 : -1;
  return x && !x.photo && days >= 0 && days <= RECENT ? x : null;
}

export function scrapbook({ $, esc, store, person, recipe, link, acts, sheet, toast, refresh, pictures, rows, today, date, small, entry }) {
  const of = (name) => rows().filter((x) => x.photo && norm(x.name) === norm(name));
  const saving = new Set(), key = (x) => norm(x.name) + at(x); // cooks whose photo is on its way
  const link_ = (x, photo) => store.add({ doc: 'history', do: 'rate', name: x.name, at: at(x), photo });

  // ---------- in the window with the score ----------

  let draft = { data: '', was: '', had: '' }; // data: a new photo, was: the one it has, had: the one it had when the window opened
  const finger = () => matchMedia('(pointer: coarse)').matches;
  function fieldHtml() {
    const has = draft.data || draft.was, pick = (camera, label) => `<button type="button" class="btn" data-act="shot-from"${camera ? ' data-camera="yes"' : ''}>${camera || !finger() ? CAMERA : ''}${label}</button>`;
    return `${has ? `<div class="shot-now"><img alt="Photo of this time" ${draft.data ? `src="${draft.data}"` : `data-image="${esc(draft.was)}" hidden`}><button type="button" class="icon" data-act="shot-off" title="Remove photo" aria-label="Remove photo">${BIN}</button></div>` : ''}<div class="row">${finger() ? pick(true, has ? 'New photo' : 'Take a photo') + pick(false, 'Gallery') : pick(false, has ? 'Change photo' : 'Add a photo')}</div>`;
  }
  function field(x) {
    draft = { data: '', was: x?.photo ?? '', had: x?.photo ?? '' };
    return `<fieldset><legend>Photo for the scrapbook</legend><div data-shot>${fieldHtml()}</div></fieldset>`;
  }
  const draw = () => { const el = $('#sheet [data-shot]'); if (el) { el.innerHTML = fieldHtml(); refresh(); } };
  acts['shot-from'] = (b) => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', hidden: true }), mine = draft;
    if (b.dataset.camera) input.setAttribute('capture', 'environment');
    input.onchange = async () => {
      const f = input.files[0]; input.remove();
      if (!f) return;
      try { mine.data = await shrink(f); if (mine === draft) draw(); } catch (e) { toast(e.message, null, 8000); }
    };
    input.oncancel = () => input.remove();
    document.body.append(input); input.click();
  };
  acts['shot-off'] = () => { if (draft.data) draft.data = ''; else draft.was = ''; draw(); };

  // Once the window is saved: `x` is the cook it is about
  function save(x) {
    const { data, was, had } = draft;
    draft = { data: '', was: '', had: '' };
    if (data) send(x, data); else if (had && !was) link_(x, '');
  }
  async function send(x, data) {
    if (saving.has(key(x))) return;
    saving.add(key(x)); refresh();
    try {
      const r = await store.ask('photo', { name: `${x.name} ${x.day}`, data: data.slice(data.indexOf(',') + 1) });
      pictures.put(r.name, data);
      link_(x, r.name);
    } catch (e) {
      toast(`The photo of ${x.name} was not saved. ${e.offline ? 'Google Drive cannot be reached.' : e.message}`, ['Try again', () => send(x, data)], 60000);
    } finally { saving.delete(key(x)); refresh(); }
  }

  // ---------- on the recipe's page ----------

  const brief = (day) => new Date(day + 'T12:00').toLocaleDateString('en-ZA', { month: 'short', year: 'numeric' }).replace(/^/, Number(day.slice(8)) + ' '); // fits beside the score
  const tile = (x) => `<li><button type="button" class="shot" data-act="shot" data-name="${esc(x.name)}" data-at="${esc(at(x))}"><span class="pic" data-thumb="${esc(x.photo)}"></span><span class="cap"><span>${esc(brief(x.day))}</span>${x.score === null ? '' : small(x.score)}</span></button></li>`;
  function html(r) {
    const all = rows().filter((x) => norm(x.name) === norm(r.name)), shots = all.filter((x) => x.photo), busy = all.some((x) => saving.has(key(x)));
    if (!shots.length && (!all.length || person.guest())) return ''; // nothing to show before it was ever cooked
    const add = person.guest() ? '' : `<button type="button" class="btn" data-act="shot-add" data-name="${esc(r.name)}"${busy ? ' disabled' : ''}>${CAMERA}${busy ? 'Saving photo' : 'Add photo'}</button>`;
    return `<section class="callout scrap"><div class="head"><h2>Scrapbook</h2>${add}</div>${shots.length ? `<ul class="shots">${shots.map(tile).join('')}</ul>` : ''}</section>`;
  }
  acts['shot-add'] = (b) => { const { name } = b.dataset, x = latestWithout(rows().filter((y) => norm(y.name) === norm(name)), today()); entry(name, x ? at(x) : ''); };

  // ---------- one photo, with the ones before and after it ----------

  acts.shot = (b) => {
    const shots = of(b.dataset.name), i = shots.findIndex((x) => at(x) === b.dataset.at), x = shots[i];
    if (!x) return;
    const go = (y, label, icon) => `<button type="button" class="icon" data-act="shot" data-name="${esc(x.name)}" data-at="${y ? esc(at(y)) : ''}" title="${label}" aria-label="${label}"${y ? '' : ' disabled'}>${icon}</button>`;
    sheet(`<div class="shut"><h2>${esc(x.name)}</h2><button class="btn" data-act="close">Close</button></div><div class="in stack shot-view">
      <div class="big"><img data-image="${esc(x.photo)}" alt="${esc(x.name)}, ${esc(date(x.day))}" hidden></div>
      <div class="turn">${go(shots[i - 1], 'The time before', BEFORE)}<p role="status"><b>${esc(date(x.day))}</b><small class="muted">${shots.length > 1 ? `Photo ${i + 1} of ${shots.length}` : 'The first photo'}${x.minutes ? `, ${x.minutes} min` : ''}</small></p>${x.score === null ? '' : small(x.score)}${go(shots[i + 1], 'The time after', AFTER)}</div>
      ${x.next ? `<p><b>To change next time</b><br>${esc(x.next).replace(/\n/g, '<br>')}</p>` : ''}
      <div class="row">${person.guest() ? '' : `<button type="button" class="btn" data-act="score" data-name="${esc(x.name)}" data-at="${esc(at(x))}">Change</button>`}${recipe(x.name) ? `<a class="btn" href="${esc(link(recipe(x.name).name))}">Open recipe</a>` : ''}</div></div>`);
    refresh();
  };

  // ---------- all of them, in Analytics ----------

  const section = {
    id: 'scrapbook', label: 'Scrapbook', plain: true,
    html() {
      const all = albums(rows());
      if (!all.length) return '<div class="cards"><section class="card full"><p class="nothing">Add a photo when you score a dinner, or on the page of a recipe you have cooked. Each dish then shows how it changed over time.</p></section></div>';
      return `<div class="cards albums">${all.map(({ name, shots }) => `<section class="card"><header><div><h2>${recipe(name) ? `<a href="${esc(link(recipe(name).name))}">${esc(name)}</a>` : esc(name)}</h2><p>${shots.length === 1 ? '1 photo' : `${shots.length} photos, the first and the latest`}</p></div></header><ul class="shots two">${(shots.length > 1 ? [shots[0], shots.at(-1)] : shots).map(tile).join('')}</ul></section>`).join('')}</div>`;
    },
  };
  const names = () => rows().map((x) => x.photo).filter(Boolean); // to keep on the device once they have been looked at

  return { field, save, html, section, names };
}
