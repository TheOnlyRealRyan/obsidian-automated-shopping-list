/**
 * Brings everything from Google Drive to the server in backend/cloudflare, once. A file Move in the same Apps Script project as Code.gs.
 * It first stops Code.gs from answering, so that nothing changes in Drive any more. Drive itself is only read.
 * Before: the key of CloudCalendar.gs (CLOUD_KEY) is known to the server as 'mover'. moveBack lets Code.gs answer again.
 */
function moveToCloud() {
  const send = body => {
    const r = UrlFetchApp.fetch(CLOUD.SITE + '/move', { method: 'post', contentType: 'application/json', payload: JSON.stringify(body), muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + props_().getProperty('CLOUD_KEY') } });
    const out = r.getResponseCode() === 200 ? JSON.parse(r.getContentText()) : { error: 'Answer ' + r.getResponseCode() };
    if (out.error) throw Error(out.error);
    return out;
  };
  send({ start: true }); // before Code.gs is stopped, so a wrong key stops nothing
  const lock = LockService.getScriptLock(); lock.waitLock(30000); // a change that is being saved is finished first
  try {
    const signedUp = people_();
    if (props_().getProperty('ROLL')) recoverRoll_();
    props_().setProperty('MOVED', 'yes');
    const files = list_();
    for (let i = 0; i < files.length; i += 100) {
      const part = files.slice(i, i + 100);
      UrlFetchApp.fetchAll(part.map(f => request_(API + '/' + f.id + '?alt=media'))).forEach((r, n) => { part[n].text = check_(r).getContentText('UTF-8'); });
    }
    const notes = files.filter(f => f.text.trim());
    for (let i = 0; i < notes.length;) {
      const rows = []; let size = 0;
      do { rows.push(notes[i]); size += notes[i++].text.length; } while (i < notes.length && size + notes[i].text.length < 150000);
      send({ rows });
    }
    const named = {}, lost = []; let pictures = 0;
    notes.forEach(f => { for (const m of f.text.matchAll(/\[\[([^\]|#]+\.(?:jpe?g|png|webp|gif))/gi)) { const n = m[1].split('/').pop().trim(); named[n.toLowerCase()] = n; } });
    const names = Object.keys(named).map(k => named[k]);
    for (let i = 0; i < names.length; i += 5) {
      const part = names.slice(i, i + 5), small = images_({ names: part, small: true }).images, sharp = images_({ names: part }).images;
      const photos = part.filter(n => small[n] && small[n].data && sharp[n] && sharp[n].data).map(name => ({ name, small: small[name], sharp: sharp[name] }));
      part.forEach(n => { if (!photos.some(p => p.name === n)) lost.push(n); });
      if (photos.length) send({ photos });
      pictures += photos.length;
    }
    const old = { shared: props_().getProperty('PASSWORD') || CONFIG.FIRST_PASSWORD, guest: CONFIG.GUEST_PASSWORD, access: CONFIG.ACCESS_PASSWORD };
    Object.keys(signedUp).forEach(slug => { old['person ' + slug] = signedUp[slug].password; });
    send({ notes: notes.length, pictures, people: names_(signedUp), old, kinds: kinds_() });
    console.log('Moved ' + notes.length + ' notes and ' + pictures + ' photos. Not found: ' + (lost.join(', ') || 'none'));
  } finally { lock.releaseLock(); }
}

function moveBack() { props_().deleteProperty('MOVED'); }
