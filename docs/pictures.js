// The recipes' photos, kept in the browser so that they show at once and without a signal. After a sync the ones it does not
// have yet are fetched from Drive in the background: first a small copy of every photo, which takes a few seconds and is
// enough for the cards, and then the sharp ones, starting with those in `first`: the cards that Swipe to match opens with.
// Every request to the script takes over a second before it does anything, so it is asked for many photos at a time.
const WEEK = 7 * 864e5, SMALL = 8, SHARP = 10, AT_ONCE = 3; // photos in one request, and requests for sharp ones at once
const key = (name) => './photo/' + encodeURIComponent(name);

// One place in the browser with photos: name -> address
function shelf(place, disk, now) {
  let kept = null, known = new Map(), turn = 0; // known: name -> when it was fetched. turn goes up at signing out
  const open = () => disk?.open(place);
  const list = () => (kept ??= (async () => {
    const mine = turn, all = new Map(), box = await open();
    const keys = (await box?.keys()) ?? [];
    // Overlap cache metadata reads, with a bound on simultaneous response handles.
    for (let i = 0; i < keys.length && mine === turn; i += 12) {
      await Promise.all(keys.slice(i, i + 12).map(async (q) => {
        const r = await box.match(q);
        if (r) all.set(decodeURIComponent(q.url.split('/photo/')[1]), Number(r.headers.get('x-at')));
      }));
    }
    return mine === turn ? (known = all) : new Map();
  })().catch(() => new Map())); // no room or a private window: photos then last for this visit
  return {
    list, has: (name) => known.has(name),
    read: async (name) => ((await list()).has(name) ? open().then((box) => box.match(key(name))).then((r) => r?.text()).catch(() => '') : ''),
    async save(name, data) {
      const mine = turn, all = await list(), at = now();
      try {
        const box = await open();
        if (!box || mine !== turn) return;
        await box.put(key(name), new Response(data, { headers: { 'x-at': String(at) } }));
        if (mine === turn) all.set(name, at); else await disk.delete(place);
      } catch { /* full */ }
    },
    async only(names) { // takes the rest out
      const all = await list();
      for (const name of [...all.keys()]) if (!names.has(name)) { all.delete(name); open().then((box) => box.delete(key(name))).catch(() => {}); }
    },
    clear() { turn++; kept = null; known = new Map(); return Promise.resolve(disk?.delete(place)).catch(() => {}); },
  };
}

export function photoStore({ store, disk = globalThis.caches, now = Date.now }) {
  const sharp = shelf('dinners-photos', disk, now), little = shelf('dinners-previews', disk, now);
  const held = new Map(), heldSmall = new Map(), heldThumb = new Map(); // name -> a promise of its address, for this visit
  const coming = new Map(), comingSmall = new Map(); // the same, while the background fetches it
  const failed = new Set(), failedSmall = new Set(); // not asked for again until the next visit
  let queue = [], busy = 0, turn = 0;

  const address = (r) => (r?.data ? `data:${r.type};base64,${r.data}` : '');

  // Several photos in one request. on: where they are noted while they are on their way. Map(name -> address, '' when there is none)
  async function fetched(names, on, place, small) {
    const mine = turn, it = store.ask('images', small ? { names, small } : { names }).then((r) => new Map(names.map((n) => [n, address(r.images?.[n])])));
    for (const n of names) { const one = it.then((got) => got.get(n)); one.catch(() => {}); on.set(n, one); }
    try {
      const got = await it;
      if (mine === turn) await Promise.all([...got].map(([n, data]) => data && place.save(n, data)));
      return got;
    } finally { if (mine === turn) names.forEach((n) => on.delete(n)); }
  }

  const once = (map, name, find) => { // one search for each name. A search that found nothing may be done again
    if (map.has(name)) return map.get(name);
    const it = find().catch(() => '').then((data) => { if (!data && map.get(name) === it) map.delete(name); return data; });
    map.set(name, it);
    return it;
  };

  // Limit sharp photos read from disk. Keep memory-only photos when storage is unavailable.
  const recent = new Map();
  const get = (name) => once(held, name, async () => { // the sharp one. '' when there is none, or no way to get it now
    const generation = turn, cached = await sharp.read(name);
    if (generation !== turn) return '';
    if (cached) {
      recent.set(name, held.get(name));
      if (recent.size > 12) {
        const [old, promise] = recent.entries().next().value;
        if (held.get(old) === promise) held.delete(old);
        recent.delete(old);
      }
      return cached;
    }
    const data = store.s.images?.[name] || await coming.get(name)?.catch(() => ''); // images: where the last six were kept before
    if (data || !store.connected || failed.has(name)) return data || '';
    const mine = turn, one = address(await store.ask('image', { name }));
    if (mine !== turn) return '';
    if (one) await sharp.save(name, one); else failed.add(name);
    return one;
  });

  const small = (name) => once(heldSmall, name, async () => (await little.read(name)) || (await comingSmall.get(name)?.catch(() => '')) || get(name));
  const card = async (name) => { await sharp.list(); return sharp.has(name) ? get(name) : small(name); }; // for a small picture: whichever is here first

  // For a list with many of them: never the sharp one from Drive, and those that are missing are asked for together
  const THUMBS = 50; // ms to gather them, which also lets the background go first
  let gathered = null;
  const together = (name) => {
    gathered ??= { names: [], it: new Promise((done) => setTimeout(done, THUMBS)).then(() => {
      const names = gathered.names.filter((n) => !comingSmall.has(n)); gathered = null;
      for (let i = 0; i < names.length; i += SMALL) { const part = names.slice(i, i + SMALL); fetched(part, comingSmall, little, true).then((got) => { for (const [n, data] of got) if (!data) failedSmall.add(n); }, () => {}); }
    }) };
    gathered.names.push(name);
    return gathered.it.then(() => comingSmall.get(name));
  };
  const thumb = (name) => once(heldThumb, name, async () => (await little.read(name)) || (await sharp.read(name)) || (store.connected && !failedSmall.has(name) ? comingSmall.get(name) ?? together(name) : ''));

  async function draw(name, show) { // the small one until the sharp one is here
    await sharp.list();
    const first = sharp.has(name) ? '' : await small(name);
    if (first) await show(first);
    const data = await get(name);
    if (data && data !== first) await show(data);
    return data || first;
  }

  function put(name, data) { for (const [map, place] of [[held, sharp], [heldSmall, little], [heldThumb]]) { map.set(name, Promise.resolve(data)); place?.save(name, data); } }

  async function next() {
    if (busy >= AT_ONCE || !queue.length) return;
    const mine = turn, names = queue.splice(0, SHARP);
    busy++;
    try {
      const got = await fetched(names, coming, sharp);
      if (mine === turn) for (const [n, data] of got) { if (!data) failed.add(n); else if (held.has(n)) held.set(n, Promise.resolve(data)); }
    } catch (e) { if (mine === turn) { if (e.offline || e.signedOut) queue = []; else names.forEach((n) => failed.add(n)); } }
    busy--;
    next();
  }

  async function previews(names, tell) { // all at once, because together they are no larger than a few sharp ones
    const all = await little.list(), mine = turn;
    const ask = names.filter((n) => !failedSmall.has(n) && !comingSmall.has(n) && !(all.get(n) > now() - WEEK)), parts = [];
    for (let i = 0; i < ask.length; i += SMALL) parts.push(ask.slice(i, i + SMALL));
    tell?.(names.filter((n) => all.has(n)), names.length);
    await Promise.all(parts.map((part) => fetched(part, comingSmall, little, true).then((got) => {
      if (mine === turn) for (const [n, data] of got) { if (!data) failedSmall.add(n); else { heldThumb.set(n, Promise.resolve(data)); if (heldSmall.has(n)) heldSmall.set(n, Promise.resolve(data)); } }
      tell?.(part, names.length);
    }, (e) => { if (mine === turn && !e.offline && !e.signedOut) part.forEach((n) => failedSmall.add(n)); })));
  }

  // names: every photo the recipes have. The rest is taken out, and a week-old one is fetched again in case it was replaced.
  // Done when the small ones are here. tell(names, total): those that have just come, for the screen that waits for them
  async function warm(names, first = [], tell = null, others = []) { // others: photos that may stay once they are here, and are not fetched for it
    const mine = turn, all = await sharp.list(), wanted = new Set(names);
    if (mine !== turn || !store.connected) return;
    if (store.s.images) store.change((s) => { delete s.images; });
    if (wanted.size) { const stay = new Set([...names, ...others]); sharp.only(stay); little.only(stay); }
    for (const name of first) if (all.has(name)) get(name); // off the disk, ready to show
    const order = [...new Set([...first, ...names])], save = globalThis.navigator?.connection?.saveData;
    await previews(save ? [...new Set(first)] : order, tell);
    if (mine !== turn || save) return;
    const ask = order.filter((n) => !failed.has(n) && !coming.has(n));
    queue = [...ask.filter((n) => !all.has(n) && !held.has(n)), ...ask.filter((n) => all.get(n) < now() - WEEK)];
    for (let i = 0; i < AT_ONCE; i++) next();
  }

  function clear() { // signing out leaves nothing behind
    turn++; queue = [];
    for (const x of [recent, held, heldSmall, heldThumb, coming, comingSmall, failed, failedSmall]) x.clear();
    return Promise.all([sharp.clear(), little.clear()]);
  }

  sharp.list(); little.list(); // so that has() knows from the start
  return { get, card, thumb, draw, put, warm, clear, has: (name) => sharp.has(name) || little.has(name) }; // here already
}
