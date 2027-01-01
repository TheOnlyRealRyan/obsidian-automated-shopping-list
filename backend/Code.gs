/**
 * Connects the recipe site to the Obsidian vault in Google Drive.
 * Runs in the vault owner's own Google account and answers only to the site's password.
 * It can read and write the notes in the Recipes folder, "Dinner Plan", "Master Shopping List", "Dinner ideas", "Cooking History", "In the kitchen", "Dinner People", "Dinner Weeks", "Meals", "My Foods", "Macro Goals", "Ingredient Macros", "Meal Plan" and "Grocery Prices", Abby's and Leandre's own copies of six of them, the meals and goals of Micaela, Abby and Leandre, the recipes of Abby and Leandre in folders of their own, the same notes of whoever signed up on the site, and nothing else in Drive.
 * A deleted recipe goes to the trash of Drive.
 * It adds photos of recipes to Media/Images, saves recipes as PDF in a folder "Recipe PDFs" in My Drive, and reads the web page of a recipe when the site asks for it.
 *
 * Install: see README.md. Fill in CONFIG in the installed copy only; the repository is public.
 */
const CONFIG = {
  RECIPES: '', // Drive folder IDs: Personal/Food/Recipes
  LISTS: '',   // Personal/Food/Lists
  IMAGES: '',  // Media/Images
  FIRST_PASSWORD: '',    // "salt:hash" of the password that works until one is chosen on the site
  GUEST_PASSWORD: '',    // "salt:hash" of the guest's password. Empty: nobody can sign in as a guest
  ACCESS_PASSWORD: '',   // "salt:hash" of the password that lets somebody sign up on the site. Empty: nobody can
};
const LISTS_USED = { plan: 'Dinner Plan.md', shop: 'Master Shopping List.md', ideas: 'Dinner ideas.md', history: 'Cooking History.md', kitchen: 'In the kitchen.md', people: 'Dinner People.md', weeks: 'Dinner Weeks.md', meals: 'Meals.md', goals: 'Macro Goals.md', foods: 'My Foods.md', macros: 'Ingredient Macros.md', mealplan: 'Meal Plan.md', prices: 'Grocery Prices.md',
  'plan-abby': 'Dinner Plan Abby.md', 'weeks-abby': 'Dinner Weeks Abby.md', 'shop-abby': 'Shopping List Abby.md', 'kitchen-abby': 'In the kitchen Abby.md', 'history-abby': 'Cooking History Abby.md', 'meals-abby': 'Meals Abby.md', 'meals-micaela': 'Meals Micaela.md', 'goals-micaela': 'Macro Goals Micaela.md', 'goals-abby': 'Macro Goals Abby.md',
  'plan-leandre': 'Dinner Plan Leandre.md', 'weeks-leandre': 'Dinner Weeks Leandre.md', 'shop-leandre': 'Shopping List Leandre.md', 'kitchen-leandre': 'In the kitchen Leandre.md', 'history-leandre': 'Cooking History Leandre.md', 'meals-leandre': 'Meals Leandre.md', 'goals-leandre': 'Macro Goals Leandre.md' };
const MADE_LATER = { ideas: 'made when the first idea is added', history: 'made when the first dinner is marked as cooked', kitchen: 'made when the first ingredient is added', people: 'made with the first swipe or favourite', weeks: 'made when the site is first opened', meals: 'made with the first breakfast, lunch or details of a dinner', goals: 'made with the first target or weight', foods: 'made with the first food saved from a label', mealplan: 'made with the first breakfast, lunch, snack or separate dinner that is planned', prices: 'made with the first price typed on the site',
  'plan-abby': 'made when Abby first uses it', 'weeks-abby': 'made when Abby first uses it', 'shop-abby': 'made when Abby first uses it', 'kitchen-abby': 'made when Abby first uses it', 'history-abby': 'made when Abby first uses it', 'meals-abby': 'made when Abby first uses it', 'meals-micaela': 'made when Micaela first logs a meal', 'goals-micaela': 'made with the first target or weight', 'goals-abby': 'made with the first target or weight',
  'plan-leandre': 'made when Leandre first uses it', 'weeks-leandre': 'made when Leandre first uses it', 'shop-leandre': 'made when Leandre first uses it', 'kitchen-leandre': 'made when Leandre first uses it', 'history-leandre': 'made when Leandre first uses it', 'meals-leandre': 'made when Leandre first uses it', 'goals-leandre': 'made with the first target or weight' };

// Whose recipes are not in the Recipes folder but in one of their own beside it, "Recipes Abby", made with the first recipe.
// The notes there end in the name, "Lasagna (Abby).md", so that a link to Lasagna in the vault always means the shared one. The site sees "Lasagna"
const OWN_RECIPES = { 'recipe-abby': 'Abby', 'recipe-leandre': 'Leandre' };

const PRIVATE = ['goals', 'goals-micaela', 'goals-abby', 'goals-leandre']; // notes that go only to the profile that asks for its own, and never to a guest
const GUEST_MAY = ['sync', 'image', 'images']; // the requests that change nothing

// Who signed up on the site: { slug: { name, password: "salt:hash", key } }, in the script property PEOPLE. They have a password and a key
// of their own, and the same notes as Abby. The four from before share one password and the key KEY
const FIRST_PEOPLE = ['Ryan', 'Micaela', 'Abby', 'Leandre'], MOST_PEOPLE = 20;
const slug_ = name => String(name || '').normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, '');
const signedUp_ = () => JSON.parse(props_().getProperty('PEOPLE') || '{}');
const one_ = (people, slug) => (Object.prototype.hasOwnProperty.call(people, slug) ? people[slug] : null);
const names_ = people => Object.keys(people).map(slug => ({ name: people[slug].name, slug }));

function people_() { // adds the notes of who signed up to the ones the site may use, at the start of each request
  const people = signedUp_();
  for (const slug in people) {
    const name = people[slug].name, first = 'made when ' + name + ' first uses it';
    const notes = { plan: 'Dinner Plan', weeks: 'Dinner Weeks', shop: 'Shopping List', kitchen: 'In the kitchen', history: 'Cooking History', meals: 'Meals', goals: 'Macro Goals' };
    for (const k in notes) { LISTS_USED[k + '-' + slug] = notes[k] + ' ' + name + '.md'; MADE_LATER[k + '-' + slug] = first; }
    OWN_RECIPES['recipe-' + slug] = name;
    if (!PRIVATE.includes('goals-' + slug)) PRIVATE.push('goals-' + slug);
  }
  return people;
}

// Whether a request may have this note. The goals of someone who signed up are for their own key alone, and that key opens no other goals
function may_(kind, me) {
  if (!PRIVATE.includes(kind)) return true;
  return me ? kind === 'goals-' + me : !one_(signedUp_(), kind.replace(/^goals-?/, ''));
}

const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const props_ = () => PropertiesService.getScriptProperties();
const random_ = () => (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
const hash_ = (salt, text) => Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + text, Utilities.Charset.UTF_8));

function doPost(e) {
  let out;
  try {
    if (props_().getProperty('MOVED')) throw Error('The site has a new home. Close it and open it again.'); // see Move.gs
    const q = JSON.parse(e.postData.contents);
    const run = { sync: sync_, rollover: rollover_, write: write_, create: create_, image: image_, images: images_, photo: photo_, trash: trash_, pdf: pdf_, page: page_, password: password_, guest: guest_ }[q.action], people = people_();
    q.me = Object.keys(people).find(slug => q.key && people[slug].key === q.key) || ''; // never what the browser says
    const role = q.me ? 'member' : role_(q.key);
    if (q.action === 'login') out = login_(q);
    else if (q.action === 'join') out = join_(q);
    else if (!role) out = { error: 'key' };
    else if (role === 'guest' && !GUEST_MAY.includes(q.action)) out = { error: 'A guest can look, but not change anything.' };
    else out = run ? run(q, role) : { error: 'unknown request' };
  } catch (err) { out = { error: String(err.message || err) }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() { return ContentService.createTextOutput('The recipe site talks to this address. There is nothing to see here.'); }

/** Run this once from the editor. It asks for permission and checks that the vault can be read. */
function test() {
  people_();
  const files = list_();
  console.log(files.filter(f => f.kind === 'recipe').length + ' recipes found');
  for (const kind in OWN_RECIPES) console.log(OWN_RECIPES[kind] + ': ' + files.filter(f => f.kind === kind).length + ' recipes');
  for (const kind in LISTS_USED) console.log(LISTS_USED[kind] + ': ' + (files.some(f => f.kind === kind) ? 'found' : MADE_LATER[kind] || 'NOT FOUND'));
}

// ---------- signing in ----------

function login_(q) { // twenty wrong tries stop new sign-ins for ten minutes. Browsers already signed in carry on
  const cache = CacheService.getScriptCache(), tries = Number(cache.get('tries')) || 0;
  if (tries >= 20) return { error: 'wait' };
  const guest = q.user === 'Guest', people = signedUp_(), slug = slug_(q.user), own = one_(people, slug);
  const known = !q.user || FIRST_PEOPLE.some(n => slug_(n) === slug);
  if (!(guest ? same_(q.password, CONFIG.GUEST_PASSWORD) : own ? same_(q.password, own.password) : known && right_(q.password))) { cache.put('tries', String(tries + 1), 600); return { error: 'password' }; }
  if (own) return { key: own.key, name: own.name, own: true, people: names_(people) };
  return { key: key_(guest ? 'GUEST_KEY' : 'KEY'), people: names_(people) };
}

/** Signing up. With the access password alone it says whether that is right, and with a name and a new password it makes the person. */
function join_(q) {
  const cache = CacheService.getScriptCache(), tries = Number(cache.get('tries')) || 0;
  if (tries >= 20) return { error: 'wait' };
  if (!same_(q.access, CONFIG.ACCESS_PASSWORD)) { cache.put('tries', String(tries + 1), 600); return { error: 'access' }; }
  if (q.name === undefined) return { ok: true };
  const name = String(q.name).normalize('NFC').replace(/\s+/g, ' ').trim(), slug = slug_(name), text = String(q.password || '');
  if (!/^[A-Za-z\u00c0-\u024f]+(?:[ -][A-Za-z\u00c0-\u024f]+)*$/.test(name) || !slug || name.length > 20) return { error: 'A name has up to 20 letters. Spaces and hyphens are fine between them.' };
  if (text.length < 8 || text.length > 200) return { error: 'The new password needs at least 8 characters.' };
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const people = signedUp_();
    if (one_(people, slug) || FIRST_PEOPLE.concat('Guest').some(n => slug_(n) === slug)) return { error: 'taken' };
    if (Object.keys(people).length >= MOST_PEOPLE) return { error: 'There is no room for more people.' };
    const salt = random_(), key = random_(), shown = name.charAt(0).toUpperCase() + name.slice(1);
    people[slug] = { name: shown, password: salt + ':' + hash_(salt, text), key };
    props_().setProperty('PEOPLE', JSON.stringify(people));
    return { key, name: shown, own: true, people: names_(people) };
  } finally { lock.releaseLock(); }
}

function key_(name) { // made when it is first needed
  if (!props_().getProperty(name)) props_().setProperty(name, random_());
  return props_().getProperty(name);
}

function role_(key) { // who a request comes from: a browser that may do everything, one of a guest, or neither
  if (!key) return '';
  return key === props_().getProperty('KEY') ? 'member' : key === props_().getProperty('GUEST_KEY') ? 'guest' : '';
}

const guest_ = () => ({ key: key_('GUEST_KEY') }); // for a browser that is signed in and is handed to a guest

const right_ = password => same_(password, props_().getProperty('PASSWORD') || CONFIG.FIRST_PASSWORD);

function same_(password, saved) { // saved is "salt:hash"
  const [salt, hash] = String(saved || '').split(':');
  return !!salt && !!hash && hash_(salt, String(password || '')) === hash;
}

function password_(q) { // a new password also makes a new key, so every other browser has to sign in again
  const text = String(q.password || ''), short = text.length < 8 || text.length > 200 ? { error: 'The new password needs at least 8 characters.' } : null;
  if (q.me) { // someone with a password of their own changes only that one
    const lock = LockService.getScriptLock(); lock.waitLock(20000);
    try {
      const people = signedUp_(), own = people[q.me];
      if (!same_(q.old, own.password)) return { error: 'password' };
      if (short) return short;
      const salt = random_(); own.key = random_(); own.password = salt + ':' + hash_(salt, text);
      props_().setProperty('PEOPLE', JSON.stringify(people));
      return { key: own.key };
    } finally { lock.releaseLock(); }
  }
  if (!right_(q.old)) return { error: 'password' };
  if (short) return short;
  const salt = random_(), key = random_();
  props_().setProperties({ PASSWORD: salt + ':' + hash_(salt, text), KEY: key, GUEST_KEY: random_() });
  return { key };
}

// ---------- Drive ----------

function request_(url, options) {
  return Object.assign({ url, muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } }, options);
}

function check_(r) {
  if (r.getResponseCode() < 300) return r;
  throw Error('Google Drive answered ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 300));
}

function call_(url, options) {
  const q = request_(url, options); delete q.url;
  return check_(UrlFetchApp.fetch(url, q));
}

const query_ = o => '?' + Object.keys(o).map(k => k + '=' + encodeURIComponent(o[k])).join('&');

function kind_(f) { // which note this is, or '' for one the site has nothing to do with
  if (f.trashed || !/\.md$/i.test(f.name) || / \(conflict \d{4}-[\d-]+\)\.md$/i.test(f.name)) return '';
  if ((f.parents || []).includes(CONFIG.RECIPES)) return 'recipe';
  const own = Object.keys(OWN_RECIPES).find(k => (f.parents || []).includes(folders_()[k]));
  if (own) return own;
  if ((f.parents || []).includes(CONFIG.LISTS)) return Object.keys(LISTS_USED).find(k => LISTS_USED[k].toLowerCase() === f.name.toLowerCase()) || '';
  return '';
}

let known_ = null; // read once for each request
function folders_() { // { kind: folder ID } of the people whose own folder was made
  if (!known_) { known_ = {}; for (const k in OWN_RECIPES) { const id = props_().getProperty('FOLDER_' + k); if (id) known_[k] = id; } }
  return known_;
}

function there_(id) { // whether a folder exists and is not in the trash
  const r = UrlFetchApp.fetch(API + '/' + encodeURIComponent(id) + '?fields=id,trashed', { muteHttpExceptions: true, headers: request_('').headers });
  return r.getResponseCode() !== 404 && !JSON.parse(check_(r).getContentText()).trashed;
}

function folderFor_(kind) { // where a new recipe goes. Someone's own folder is found or made beside Recipes
  if (kind === 'recipe') return CONFIG.RECIPES;
  const has = folders_()[kind];
  if (has && there_(has)) return has;
  const name = 'Recipes ' + OWN_RECIPES[kind], type = 'application/vnd.google-apps.folder', parent = JSON.parse(call_(API + '/' + CONFIG.RECIPES + '?fields=id,parents').getContentText()).parents[0];
  const old = JSON.parse(call_(API + query_({ q: "'" + parent + "' in parents and name = '" + name + "' and mimeType = '" + type + "' and trashed = false", fields: 'files(id)' })).getContentText()).files[0];
  const id = (old || JSON.parse(call_(API + '?fields=id', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ name, parents: [parent], mimeType: type }) }).getContentText())).id;
  props_().setProperty('FOLDER_' + kind, id); folders_()[kind] = id;
  return id;
}

const ending_ = kind => (OWN_RECIPES[kind] ? ' (' + OWN_RECIPES[kind] + ')' : '');
function title_(f, kind) { // the name of a note as the site shows it
  const name = f.name.replace(/\.md$/i, ''), end = ending_(kind);
  return end && name.toLowerCase().endsWith(end.toLowerCase()) ? name.slice(0, -end.length) : name;
}

function list_() { // the newest first, so that of two notes with one name the newest counts
  const inside = () => [CONFIG.RECIPES, CONFIG.LISTS].concat(Object.keys(folders_()).map(k => folders_()[k]));
  const q = '(' + inside().map(id => "'" + id + "' in parents").join(' or ') + ') and trashed = false';
  const out = [], seen = {};
  let page = '';
  do {
    const o = { q, pageSize: 1000, orderBy: 'modifiedTime desc', fields: 'nextPageToken,files(id,name,parents,md5Checksum)' }; if (page) o.pageToken = page;
    const got = UrlFetchApp.fetch(API + query_(o), { muteHttpExceptions: true, headers: request_('').headers });
    if (got.getResponseCode() === 404 && Object.keys(folders_()).some(k => !there_(folders_()[k]))) { // someone's folder was deleted for good
      for (const k of Object.keys(folders_())) if (!there_(folders_()[k])) { props_().setProperty('FOLDER_' + k, ''); delete folders_()[k]; }
      return list_();
    }
    const r = JSON.parse(check_(got).getContentText());
    for (const f of r.files) {
      const kind = kind_(f), name = title_(f, kind), id = kind + '/' + name.toLowerCase();
      if (!kind || !f.md5Checksum || seen[id]) continue;
      seen[id] = true; out.push({ id: f.id, name, kind, ver: f.md5Checksum });
    }
    page = r.nextPageToken || '';
  } while (page);
  return out;
}

const text_ = id => call_(API + '/' + id + '?alt=media').getContentText('UTF-8');

const kinds_ = () => Object.keys(LISTS_USED).concat(Object.keys(OWN_RECIPES));

/** Everything the site shows. The text is sent only for notes that differ from what the browser has: q.have is { id: version }. */
function sync_(q, role) {
  if (props_().getProperty('ROLL')) {
    if (role !== 'member') throw Error('A household member needs to finish syncing the week.');
    const lock = LockService.getScriptLock(); lock.waitLock(20000);
    try { recoverRoll_(); } finally { lock.releaseLock(); }
  }
  const epoch = props_().getProperty('ROLL_EPOCH');
  const mine = q.private === true ? 'goals' : q.private; // Ryan's browsers send true
  const have = q.have || {}, files = list_().filter(f => !PRIVATE.includes(f.kind) || (f.kind === mine && role === 'member' && may_(f.kind, q.me))), need = files.filter(f => have[f.id] !== f.ver);
  const manifest = hash_('', JSON.stringify([kinds_(), files.map(f => [f.id, f.ver, f.name, f.kind]).sort()]));
  if (q.manifest === manifest && !props_().getProperty('ROLL') && epoch === props_().getProperty('ROLL_EPOCH')) return { unchanged: true };
  if (q.manifest) return { changed: true };
  for (let i = 0; i < need.length; i += 100) {
    const part = need.slice(i, i + 100);
    UrlFetchApp.fetchAll(part.map(f => request_(API + '/' + f.id + '?alt=media')))
      .forEach((r, n) => { part[n].text = check_(r).getContentText('UTF-8'); });
  }
  if (props_().getProperty('ROLL') || epoch !== props_().getProperty('ROLL_EPOCH')) throw Error('Week changing. Sync again.');
  return { files, manifest, kinds: kinds_(), people: names_(signedUp_()) };
}

/** Saves a note only if it is still the version the browser changed. Otherwise the current one goes back and the browser tries again. */
function write_(q) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    if (props_().getProperty('ROLL')) recoverRoll_();
    return saveNote_(q);
  } finally { lock.releaseLock(); }
}

function saveNote_(q) {
  const r = UrlFetchApp.fetch(API + '/' + encodeURIComponent(q.id) + '?fields=id,name,parents,trashed,md5Checksum', { muteHttpExceptions: true, headers: request_('').headers });
  if (r.getResponseCode() === 404) return { gone: true };
  const f = JSON.parse(check_(r).getContentText());
  if (f.trashed) return { gone: true };
  if (!kind_(f) || (q.me !== undefined && !may_(kind_(f), q.me))) return { error: 'This note is not one the site may change.' };
  if (f.md5Checksum !== q.ver) return { conflict: true, ver: f.md5Checksum, text: text_(f.id) };
  if (typeof q.text !== 'string' || !q.text.trim() || q.text.length > 500000) return { error: 'The note is empty or too large.' };
  const saved = call_(UPLOAD + '/' + f.id + '?uploadType=media&fields=md5Checksum', { method: 'patch', contentType: 'text/markdown', payload: Utilities.newBlob(q.text, 'text/markdown').getBytes() });
  return { ver: JSON.parse(saved.getContentText()).md5Checksum };
}

// Journal only the short current plan. The weeks archive can be much larger.
// A lost response is safe: compare actual contents before repeating either write.
function recoverRoll_() {
  const raw = props_().getProperty('ROLL');
  if (!raw) return;
  const j = JSON.parse(raw), files = list_();
  const w = files.find(f => f.kind === j.kind && f.id === j.weeks);
  const p = files.find(f => f.kind === j.planKind && f.id === j.plan.id);
  const review = 'Week change paused. Check both dinner notes and the ROLL record in Apps Script before resuming.';
  if (!w || !p) throw Error(review);
  if (hash_('', text_(w.id)) === j.target) {
    if (text_(p.id) !== j.plan.text) {
      const result = saveNote_(j.plan);
      if (!result.ver || text_(p.id) !== j.plan.text) throw Error(review);
    }
  } else if (w.ver !== j.before) throw Error(review);
  props_().setProperties({ ROLL: '', ROLL_EPOCH: random_() });
}

function rollover_(q) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    recoverRoll_();
    const own = q.own === true ? 'abby' : q.own, files = list_(), kind = own ? 'weeks-' + own : 'weeks', planKind = own ? 'plan-' + own : 'plan'; // a browser with an older copy of the site sends true for Abby
    const w = files.find(f => f.kind === kind), p = files.find(f => f.kind === planKind);
    if (!w || !p || w.id !== q.weeks.id || p.id !== q.plan.id || w.ver !== q.weeks.ver || p.ver !== q.plan.ver) return { stale: true };
    const plan = { id: p.id, ver: p.ver, text: q.plan.text };
    if (typeof plan.text !== 'string' || !plan.text.trim()) throw Error('Missing week plan.');
    const journal = JSON.stringify({ kind, planKind, weeks: w.id, before: w.ver, target: hash_('', q.weeks.text), plan });
    if (Utilities.newBlob(journal).getBytes().length > 8500) throw Error('Dinner Plan too large for safe rollover. Shorten the note first.');
    props_().setProperty('ROLL', journal);
    const result = saveNote_(q.weeks);
    if (!result.ver) {
      props_().setProperty('ROLL', '');
      if (result.error) throw Error(result.error);
      return { stale: true };
    }
    recoverRoll_();
    return { done: true };
  } finally { lock.releaseLock(); }
}

/** Moves a recipe to the trash of Drive, or back out of it with q.back. Only recipes, and only the version the browser has seen. */
function trash_(q) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const r = UrlFetchApp.fetch(API + '/' + encodeURIComponent(q.id) + '?fields=id,name,parents,trashed,md5Checksum', { muteHttpExceptions: true, headers: request_('').headers });
    if (r.getResponseCode() === 404) return { gone: true };
    const f = JSON.parse(check_(r).getContentText()), back = q.back === true, kind = kind_({ name: f.name, parents: f.parents });
    if (kind !== 'recipe' && !OWN_RECIPES[kind]) return { error: 'Only recipes can be deleted.' };
    if (!!f.trashed === !back) return { done: true };
    if (!back && f.md5Checksum !== q.ver) return { conflict: true };
    if (back && list_().some(x => x.kind === kind && x.name.toLowerCase() === title_(f, kind).toLowerCase())) return { error: 'There is a new recipe with this name.' };
    call_(API + '/' + f.id + '?fields=id', { method: 'patch', contentType: 'application/json', payload: JSON.stringify({ trashed: !back }) });
    return { done: true };
  } finally { lock.releaseLock(); }
}

/** Makes a note from text in a folder. */
function make_(name, folder, text) {
  const edge = 'part' + random_();
  const body = '--' + edge + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify({ name: name + '.md', parents: [folder], mimeType: 'text/markdown' }) +
    '\r\n--' + edge + '\r\nContent-Type: text/markdown; charset=UTF-8\r\n\r\n' + text + '\r\n--' + edge + '--';
  const r = call_(UPLOAD + '?uploadType=multipart&fields=id,md5Checksum', { method: 'post', contentType: 'multipart/related; boundary=' + edge, payload: Utilities.newBlob(body).getBytes() });
  const made = JSON.parse(r.getContentText());
  return { id: made.id, ver: made.md5Checksum, name };
}

/** The ideas, the cooking history, what is in the kitchen or the people, made if the vault has none. An existing one comes back as it is. */
function listNote_(kind, text) {
  const f = list_().find(x => x.kind === kind);
  if (f) return { id: f.id, ver: f.ver, name: f.name, text: text_(f.id) };
  return Object.assign(make_(LISTS_USED[kind].replace(/\.md$/, ''), CONFIG.LISTS, text), { text });
}

/** Adds a recipe note, to the shared ones or with q.kind to someone's own. If the name is taken there it becomes "Name 2", so an existing recipe is never replaced. */
function create_(q) {
  if (!may_(q.kind, q.me)) return { error: 'This note is not one the site may change.' };
  if (Object.keys(MADE_LATER).includes(q.kind)) {
    if (typeof q.text !== 'string' || !q.text.trim() || q.text.length > 500000) return { error: 'The note is empty or too large.' };
    const lock = LockService.getScriptLock(); lock.waitLock(20000);
    try { return listNote_(q.kind, q.text); } finally { lock.releaseLock(); }
  }
  const kind = q.kind || 'recipe';
  if (kind !== 'recipe' && !OWN_RECIPES[kind]) return { error: 'unknown request' };
  const wanted = String(q.name || '').replace(/[\\/:*?"<>|#^[\]]/g, '').replace(/\s+/g, ' ').trim();
  if (!wanted || wanted.length > 120) return { error: 'The recipe needs a name.' };
  if (typeof q.text !== 'string' || !q.text.trim() || q.text.length > 500000) return { error: 'The note is empty or too large.' };
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    // A request that is sent twice, because the first answer got lost on the way, must not make two notes
    const cache = CacheService.getScriptCache(), before = q.once && cache.get('made ' + q.once);
    if (before) return JSON.parse(before);
    const taken = list_().filter(f => f.kind === kind).map(f => f.name.toLowerCase());
    let name = wanted;
    for (let n = 2; taken.includes(name.toLowerCase()); n++) name = wanted + ' ' + n;
    const out = Object.assign(make_(name + ending_(kind), folderFor_(kind), q.text), { name });
    if (q.once) cache.put('made ' + q.once, JSON.stringify(out), 21600);
    return out;
  } finally { lock.releaseLock(); }
}

/** A picture from Media/Images, scaled down by Drive because the originals are up to 10 MB. */
function image_(q) {
  const name = String(q.name || ''), r = images_({ names: [name] }).images[name];
  if (!r) throw Error('Google Drive did not send this picture.');
  return r;
}

/** Up to ten pictures in one answer, or up to a hundred small ones with q.small: { name: picture }. One that Drive would not send now is left out, so the others still arrive. */
function images_(q) {
  const names = (Array.isArray(q.names) ? q.names : []).map(String).filter((n, i, all) => all.indexOf(n) === i).slice(0, q.small ? 100 : 10), images = {}, ask = [], size = q.small ? '=s480' : '=s1200';
  if (!names.length) return { images };
  const quoted = n => "name = '" + n.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
  const pick = names.length > 10 ? '' : ' and (' + names.map(quoted).join(' or ') + ')'; // the address of a request has a limited length
  const found = [];
  let page = '';
  do {
    const o = { q: "'" + CONFIG.IMAGES + "' in parents" + pick + ' and trashed = false', pageSize: 1000, fields: 'nextPageToken,files(id,name,size,mimeType,thumbnailLink)' }; if (page) o.pageToken = page;
    const r = JSON.parse(call_(API + query_(o)).getContentText());
    found.push(...r.files); page = r.nextPageToken || '';
  } while (page);
  names.forEach(name => {
    const f = found.find(x => x.name === name) || found.find(x => x.name.toLowerCase() === name.toLowerCase()); // Drive does not mind capitals
    if (f && f.thumbnailLink) ask.push({ name, url: f.thumbnailLink.replace(/=s\d+$/, size + (q.small ? '-rj-l70' : '-rj-l80')), plain: f.thumbnailLink.replace(/=s\d+$/, size) }); // -rj: as a JPEG, because a photo scaled as PNG is up to ten times larger. -l: its quality, which without it is far higher than a screen shows
    else if (f && Number(f.size) < 3e6) ask.push({ name, url: API + '/' + f.id + '?alt=media', type: f.mimeType }); // a new photo, which Drive has not scaled down yet
    else images[name] = { missing: true };
  });
  const get = list => { // returns the ones that did not come
    if (!list.length) return [];
    return UrlFetchApp.fetchAll(list.map(a => request_(a.url))).map((r, i) => {
      if (r.getResponseCode() >= 300) return list[i];
      const blob = r.getBlob();
      images[list[i].name] = { type: list[i].type || blob.getContentType(), data: Utilities.base64Encode(blob.getBytes()) };
    }).filter(Boolean);
  };
  get(get(ask).filter(a => a.plain).map(a => ({ name: a.name, url: a.plain })));
  return { images };
}

/** Saves a photo of a recipe in Media/Images, under a name that no picture there has yet. The site links it in the note. */
function photo_(q) {
  const wanted = String(q.name || '').replace(/[\\/:*?"<>|#^[\]]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120), data = String(q.data || '');
  if (!wanted) return { error: 'The photo needs the name of a recipe.' };
  if (!/^\/9j\/[A-Za-z0-9+/]+=*$/.test(data) || data.length > 8e6) return { error: 'The photo is not a JPEG or is too large.' };
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const taken = n => JSON.parse(call_(API + query_({ q: "'" + CONFIG.IMAGES + "' in parents and name = '" + n.replace(/'/g, "\\'") + "' and trashed = false", fields: 'files(id)' })).getContentText()).files.length;
    let name = wanted + '.jpg';
    for (let n = 2; taken(name); n++) name = wanted + ' ' + n + '.jpg';
    const edge = 'part' + random_();
    const body = '--' + edge + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' +
      JSON.stringify({ name, parents: [CONFIG.IMAGES], mimeType: 'image/jpeg' }) +
      '\r\n--' + edge + '\r\nContent-Type: image/jpeg\r\nContent-Transfer-Encoding: base64\r\n\r\n' + data + '\r\n--' + edge + '--';
    call_(UPLOAD + '?uploadType=multipart&fields=id', { method: 'post', contentType: 'multipart/related; boundary=' + edge, payload: Utilities.newBlob(body).getBytes() });
    return { name };
  } finally { lock.releaseLock(); }
}

/** Saves a recipe as a PDF in the folder "Recipe PDFs" of My Drive, which is made when it is first needed. The PDF that this made earlier for the same recipe gets a new version. */
function pdf_(q) {
  const name = String(q.name || '').replace(/[\\/:*?"<>|#^[\]]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120), data = String(q.data || '');
  if (!name) return { error: 'The PDF needs the name of a recipe.' };
  if (!/^JVBERi[A-Za-z0-9+/]+=*$/.test(data) || data.length > 8e6) return { error: 'The file is not a PDF or is too large.' };
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const first = (parent, n, type) => JSON.parse(call_(API + query_({ q: "'" + parent + "' in parents and name = '" + n.replace(/'/g, "\\'") + "' and mimeType = '" + type + "' and trashed = false", fields: 'files(id)' })).getContentText()).files[0];
    const FOLDER = 'application/vnd.google-apps.folder';
    const folder = first('root', 'Recipe PDFs', FOLDER) || JSON.parse(call_(API + '?fields=id', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ name: 'Recipe PDFs', parents: ['root'], mimeType: FOLDER }) }).getContentText());
    const old = first(folder.id, name + '.pdf', 'application/pdf'), edge = 'part' + random_();
    const about = old ? {} : { name: name + '.pdf', parents: [folder.id], mimeType: 'application/pdf' };
    const body = '--' + edge + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(about) +
      '\r\n--' + edge + '\r\nContent-Type: application/pdf\r\nContent-Transfer-Encoding: base64\r\n\r\n' + data + '\r\n--' + edge + '--';
    const r = call_(UPLOAD + (old ? '/' + old.id : '') + '?uploadType=multipart&fields=id', { method: old ? 'patch' : 'post', contentType: 'multipart/related; boundary=' + edge, payload: Utilities.newBlob(body).getBytes() });
    return { id: JSON.parse(r.getContentText()).id };
  } finally { lock.releaseLock(); }
}

/** The parts of a web page that describe a recipe, for the site to read. Drive's sign-in never goes along. */
function page_(q) {
  if (q.photo) {
    const image = String(q.photo), host = /^https:\/\/([a-z0-9.-]+\.[a-z]{2,})\//i;
    const site = host.exec(String(q.url)), target = host.exec(image);
    if (!site || !target || site[1] !== target[1] || image.length > 2000 || /[\\\s]/.test(image)) return { missing: true };
    const response = UrlFetchApp.fetch(image, { followRedirects: false, muteHttpExceptions: true });
    if (response.getResponseCode() !== 200) return { missing: true };
    const blob = response.getBlob(), mime = blob.getContentType();
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) return { missing: true };
    const bytes = blob.getBytes();
    return bytes.length <= 4000000 ? { image: 'data:' + mime + ';base64,' + Utilities.base64Encode(bytes) } : { missing: true };
  }
  const url = String(q.url || '');
  if (!/^https?:\/\/[^\s/]+\.[^\s/]+/i.test(url) || url.length > 2000) return { error: 'This is not the address of a web page.' };
  let r;
  try {
    const headers = { Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'en' };
    r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, headers });
    // Some publishers reject the default HTTP client. Apps Script may override
    // User-Agent, so the form also accepts a locally saved page.
    if ([402, 403, 460, 502, 503, 504].includes(r.getResponseCode())) {
      r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, headers: {
        ...headers, 'User-Agent': 'Dinners/1.0 (personal recipe importer)'
      } });
    }
  }
  catch (err) { return { refused: String(err.message || err).slice(0, 200) }; }
  if (r.getResponseCode() !== 200) return { refused: 'The site answered ' + r.getResponseCode() };
  const html = r.getContentText(), blocks = [], find = /<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi;
  // Woolworths keeps per-100 nutrition inside the product script. Return only the label rows.
  if (q.nutrition && /^https:\/\/www\.woolworths\.co\.za\/prod\/_\/A-(?:\d{8}|\d{13})$/.test(url)) {
    const nutrition = [], row = /\{[^{}]{0,900}"type":"NUTRITIONAL"\}/g;
    for (let m; (m = row.exec(html)) && nutrition.length < 100;) {
      try {
        const { sequence, text, element1, element3 } = JSON.parse(m[0]);
        nutrition.push({ sequence, text, element1, element3 });
      } catch (_) { /* Ignore malformed rows. */ }
    }
    return { nutrition, page: html.replace(/<(script|style|svg|noscript)\b[\s\S]*?<\/\1>/gi, '').slice(0, 800000) };
  }
  for (let m; (m = find.exec(html));) if (/Recipe/.test(m[1]) && m[1].length < 500000) blocks.push(m[1]);
  return blocks.length ? { blocks } : { blocks, page: html.replace(/<(script|style|svg|noscript)\b[\s\S]*?<\/\1>/gi, '').slice(0, 800000) };
}
