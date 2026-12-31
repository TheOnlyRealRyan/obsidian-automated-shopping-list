// The Garden and Album sections of Analytics, the map of the passport, and what the chef of the loading screen wears. This is the small
// part that is always there; garden.js, passport.js and what they need are fetched the first time one of them is shown.
const WAIT = 1500; // ms that the loading screen gives the chef to dress

export function collecting(app) {
  const { shared, acts, refresh } = app, got = {}, bad = {}, busy = {};
  // ready(): brings the Macros page, which has what someone ate beside the dinners (later.js)
  const files = { garden: () => Promise.all([import('./garden.js'), app.ready()]).then(([m]) => m.garden(app)), map: () => import('./passport.js') };
  function load(id) {
    busy[id] ??= files[id]().then((m) => { got[id] = m; delete bad[id]; return m; }).finally(() => { delete busy[id]; });
    return busy[id];
  }
  const show = (id) => { if (!bad[id]) load(id).catch(() => { bad[id] = true; }).then(refresh); }; // refresh() draws the section again with it
  const wait = (id, height) => { show(id); return `<div class="soon" style="min-height:${height}px">${bad[id] ? '<p class="muted">This part could not be loaded. Check your connection.</p><button class="btn" data-act="load-again">Try again</button>' : '<span class="spinner" role="status" aria-label="Loading"></span>'}</div>`; };
  acts['load-again'] = () => { for (const id in bad) delete bad[id]; refresh(); };

  shared.passportMap = (stamps, ink) => (got.map ? got.map.mapHtml(stamps, { esc: app.esc, ink, href: (x) => '#/recipes/' + encodeURIComponent('cuisine:' + x.key) }) : wait('map', 150));
  const section = (id, label) => ({ id, label, quiet: true, html: (rows, made) => (got.garden ? got.garden[id](rows, made) : wait('garden', 320)) });

  let gear = null;
  return {
    sections: [section('garden', 'Garden'), section('album', 'Album')],
    gear: () => gear,
    async dress() { // for the welcome. Without a signal, or when it takes long, the chef comes in the first hat
      gear = await Promise.race([load('garden').then((g) => g.outfit()).catch(() => null), new Promise((done) => setTimeout(done, WAIT, null))]);
    },
  };
}
