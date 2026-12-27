// The recipes' photos, kept in the browser so that they show at once and without a signal. After a sync the ones it does not
// have yet are fetched from Drive in the background, first the ones named in `first`: the cards that Swipe to match opens with.
const PLACE = 'dinners-photos', WEEK = 7 * 864e5, AT_ONCE = 2;
const key = (name) => './photo/' + encodeURIComponent(name);

export function photoStore({ store, disk = globalThis.caches, now = Date.now }) {
  const held = new Map(); // name -> a promise of its address, for this visit
  const failed = new Set(); // not asked for again until the next visit
  let kept = null, known = new Map(), queue = [], busy = 0, turn = 0; // kept: name -> when it was fetched. turn goes up at signing out
  const open = () => disk?.open(PLACE);

  const list = () => (kept ??= (async () => {
    const all = new Map(), box = await open();
    for (const q of (await box?.keys()) ?? []) all.set(decodeURIComponent(q.url.split('/photo/')[1]), Number((await box.match(q)).headers.get('x-at')));
    return (known = all);
  })().catch(() => new Map())); // no room or a private window: photos then last for this visit

  async function save(name, data) {
    const mine = turn, all = await list(), at = now();
    try {
      const box = await open();
      if (!box || mine !== turn) return;
      await box.put(key(name), new Response(data, { headers: { 'x-at': String(at) } }));
      if (mine === turn) all.set(name, at); else await disk.delete(PLACE);
    } catch { /* full */ }
  }

  async function fetched(name) {
    const mine = turn, r = await store.ask('image', { name }), data = r.data ? `data:${r.type};base64,${r.data}` : '';
    if (data && mine === turn) await save(name, data);
    return data;
  }

  function get(name) { // '' when there is none, or no way to get it now
    if (held.has(name)) return held.get(name);
    const it = (async () => {
      if ((await list()).has(name)) {
        const text = await open().then((box) => box.match(key(name))).then((r) => r?.text()).catch(() => '');
        if (text) return text;
      }
      if (store.s.images?.[name]) return store.s.images[name]; // where the last six were kept before
      if (store.connected) return fetched(name);
      held.delete(name);
      return '';
    })().catch(() => { if (held.get(name) === it) held.delete(name); return ''; });
    held.set(name, it);
    return it;
  }

  function put(name, data) { held.set(name, Promise.resolve(data)); save(name, data); }

  async function next() {
    if (busy >= AT_ONCE || !queue.length) return;
    const name = queue.shift(), mine = turn;
    busy++;
    try {
      const it = held.get(name), old = (await list()).has(name);
      if (it && !old) await it; // a card is already waiting for it
      else {
        const data = await fetched(name);
        if (mine === turn && !data) failed.add(name);
        if (mine === turn && data && held.has(name)) held.set(name, Promise.resolve(data));
      }
    } catch (e) { if (e.offline || e.signedOut) queue = []; else failed.add(name); }
    busy--;
    next();
  }

  // names: every photo the recipes have. The rest is taken out, and a week-old one is fetched again in case it was replaced
  async function warm(names, first = []) {
    const mine = turn, all = await list(), wanted = new Set(names);
    if (mine !== turn || !store.connected) return;
    if (store.s.images) store.change((s) => { delete s.images; });
    if (wanted.size) for (const name of [...all.keys()]) if (!wanted.has(name)) { all.delete(name); open().then((box) => box.delete(key(name))).catch(() => {}); }
    for (const name of first) if (all.has(name)) get(name); // off the disk, ready to show
    if (globalThis.navigator?.connection?.saveData) { first.forEach(get); return; }
    const order = [...new Set([...first, ...names])].filter((n) => !failed.has(n));
    queue = [...order.filter((n) => !all.has(n)), ...order.filter((n) => all.get(n) < now() - WEEK)];
    for (let i = 0; i < AT_ONCE; i++) next();
  }

  function clear() { // signing out leaves nothing behind
    turn++; queue = []; held.clear(); failed.clear(); kept = null; known = new Map();
    return Promise.resolve(disk?.delete(PLACE)).catch(() => {});
  }

  list(); // so that has() knows from the start
  return { get, put, warm, clear, has: (name) => held.has(name) || known.has(name) }; // here already, or on its way
}
