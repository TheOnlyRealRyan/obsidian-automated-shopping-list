// A photo for a recipe, from the phone's camera or its gallery. It is made smaller here, saved in the vault's Media/Images
// by the script, and linked in the recipe note, so Obsidian shows it too.
import { svg } from './lean.js';

const LONGEST = 1600;
const CAMERA = svg('<path d="M4 8h3.500L9 5.500h6L16.500 8H20v11H4z"/><circle cx="12" cy="13" r="3.500"/>');

export async function shrink(file) { // a JPEG of at most 1600 pixels, the right way up, without the location a phone puts in a photo
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw new Error('This photo cannot be opened here. Try a JPEG or PNG.'); }
  const by = Math.min(1, LONGEST / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
  c.width = Math.round(bmp.width * by); c.height = Math.round(bmp.height * by);
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  return c.toDataURL('image/jpeg', .82);
}

export function photos({ esc, store, recipe, recipeDoc, acts, sheet, toast, refresh, pictures, $ }) {
  const saving = new Set(); // recipes whose photo is on its way

  function pick(name, camera) {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', hidden: true });
    if (camera) input.setAttribute('capture', 'environment');
    input.onchange = () => { const f = input.files[0]; input.remove(); if (f) save(name, f); };
    input.oncancel = () => input.remove();
    document.body.append(input); input.click();
  }

  async function save(name, file) {
    if (!store.connected) return toast('Sign in to add a photo.');
    saving.add(name); refresh();
    try {
      const data = typeof file === 'string' ? file : await shrink(file), r = await store.ask('photo', { name, data: data.slice(data.indexOf(',') + 1) });
      const was = recipe(name)?.image;
      if (was === undefined) throw new Error('This recipe was removed in Obsidian, so the photo was not added.');
      pictures.put(r.name, data); // shown at once, without reading it back
      const link = (to) => store.add({ doc: recipeDoc(name), do: 'photo', file: to });
      saving.delete(name); link(r.name);
      if (was) toast('Photo changed.', ['Undo', () => link(was)], 8000);
    } catch (e) {
      toast(e.message === 'unknown request' ? 'Photos need the newest script in Google Apps Script.' : e.offline ? 'The photo was not saved, because Google Drive cannot be reached. Try again with a connection.' : 'The photo was not saved. ' + e.message, null, 9000);
    } finally { saving.delete(name); refresh(); }
  }

  acts.photo = (b) => {
    const { name } = b.dataset;
    if (!matchMedia('(pointer: coarse)').matches) return pick(name, false);
    // two buttons, because some Android phones offer only the gallery when asked for "a picture"
    sheet(`<div class="shut"><h2>Photo of ${esc(name)}</h2><button class="btn" data-act="close">Close</button></div><div class="in"><div class="row"><button class="btn main" data-act="photo-from" data-camera="yes" data-name="${esc(name)}">Take a photo</button><button class="btn" data-act="photo-from" data-name="${esc(name)}">Choose from gallery</button></div></div>`);
  };
  acts['photo-from'] = (b) => { const { name, camera } = b.dataset; pick(name, !!camera); $('#sheet').close(); };

  return { save, button(r) { const label = saving.has(r.name) ? 'Saving photo' : r.image ? 'Change photo' : 'Add photo'; return `<button class="icon snap" data-act="photo" data-name="${esc(r.name)}" aria-label="${label}" title="${label}"${saving.has(r.name) ? ' disabled' : ''}>${CAMERA}</button>`; } };
}
