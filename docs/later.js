// The parts of the site that are fetched after the first screen, so that a new device has less to wait for: the Macros page and Analytics.
// A part comes when it is opened, or by itself once the first screen has settled. sw.js keeps its files too, so it opens without a signal.
//
// A file belongs to a part when only the files of that part import it. So import a new file of the Macros page in eating.js, daypage.js or
// goals.js, and a new section of Analytics in app.js, inside analyticsPart. tests/later.test.mjs says so when one is loaded at the start after all.

export function part(load, make) { // it: what make() returned, or null until the files are here
  let coming = null;
  const p = { it: null, here: false, load: () => (coming ??= load().then((files) => { p.it = make(...files); p.here = true; }, (e) => { coming = null; throw e; })) };
  return p;
}

// parts: { page id: { title, part } }. arrived(id): draws the page again, now that it is here
export function later({ $, esc, pages, acts, route, toast, parts, arrived }) {
  const list = Object.values(parts).map((x) => x.part);
  const all = () => list.reduce((before, p) => before.then(p.load), Promise.resolve());
  const wait = (title) => `<p class="wait late" role="status">Opening ${esc(title)}</p>`;
  const spot = (id) => (route()[0] === id ? $(`[data-later="${id}"]`) : null);
  async function bring(id) {
    try { await parts[id].part.load(); if (spot(id)) arrived(id); } catch (e) {
      console.error(e);
      const box = spot(id);
      if (box) box.innerHTML = `<div class="wait" role="alert"><p>${esc(parts[id].title)} could not be opened. Check your connection and try again.</p><p style="margin-top:14px"><button class="btn main" data-act="later-again" data-id="${id}">Try again</button></p></div>`;
    }
  }
  for (const [id, { title }] of Object.entries(parts)) pages[id] = { title, html: () => { bring(id); return `<div class="pad" data-later="${id}">${wait(title)}</div>`; } };
  acts['later-again'] = async (b) => {
    const { id } = b.dataset;
    b.closest('[data-later]').innerHTML = wait(parts[id].title);
    try { await parts[id].part.load(); } catch { if (navigator.onLine) return location.reload(); } // a browser may keep a failed file as failed until the page is loaded again
    bring(id);
  };

  let asked = false;
  return {
    settle() { // once, some time after the first screen
      if (asked) return;
      asked = true;
      setTimeout(() => (window.requestIdleCallback ?? setTimeout)(() => all().catch(() => {}), { timeout: 4000 }), 1500);
    },
    act(b) { // a button whose part is not here yet
      if (list.every((p) => p.here)) return;
      all().then(() => acts[b.dataset.act]?.(b), () => toast('This needs a connection the first time. Try again in a moment.'));
    },
  };
}
