// The Garden and Album sections of Analytics, the map of the passport, and what the chef of the loading screen wears. This is the small
// part that is always there; garden.js, passport.js and what they need are fetched the first time one of them is shown.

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
  // The loading screen comes before the notes, so it asks this device what the chef wore last
  const key = () => 'chef:' + app.person.me(), remember = (g) => app.keep.set(key(), g.outfit());
  const section = (id, label) => ({ id, label, quiet: true, html: (rows, made) => { if (!got.garden) return wait('garden', 320); remember(got.garden); return got.garden[id](rows, made); } });

  return {
    sections: [section('garden', 'Garden'), section('album', 'Album')],
    gear: () => app.keep.get(key(), null),
    dress: () => load('garden').then(remember).catch(() => {}), // for the next time
  };
}
