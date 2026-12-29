// The synchronous journal protects edits even when the tab closes mid-transaction.
// In IndexedDB mode keep a rollback mirror while it fits. If it doesn't, retain
// credentials and the queue, and refetch notes when the DB cannot be opened.
const KEY = 'recipes', MODE = 'recipes:database';
export function openDatabase(factory = globalThis.indexedDB) {
  return new Promise((resolve, reject) => {
    const request = factory.open('dinners-offline', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('data');
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(Error('Close other Dinners tabs and try again.'));
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve((key, value) => new Promise((done, fail) => {
        const tx = db.transaction('data', value === undefined ? 'readonly' : 'readwrite');
        const table = tx.objectStore('data');
        const r = value === undefined ? table.get(key) : value === null ? table.delete(key) : table.put(value, key);
        tx.oncomplete = () => done(r.result);
        tx.onabort = () => fail(tx.error || Error('Database transaction cancelled.'));
      }));
    };
  });
}

export async function persistence(local, database, warn) {
  let enabled = local.getItem(MODE) === 'on', pending = Promise.resolve();
  let journal = local.getItem(KEY), current = journal;
  function compact(value) {
    const { files, manifest, ...rest } = JSON.parse(value);
    return JSON.stringify({ ...rest, synced: 0, compact: crypto.randomUUID() });
  }
  if (enabled) {
    try {
      const saved = await database('current');
      if (saved && saved.journal === journal && journal && typeof saved.value === 'string' &&
          (saved.value === journal || JSON.parse(journal)?.compact && JSON.parse(saved.value)?.files)) current = saved.value;
      else if (JSON.parse(journal)?.compact) warn('Offline cache incomplete. Reconnect to reload notes. Your waiting edits are retained.');
    } catch {
      warn('IndexedDB unavailable. Using the localStorage recovery copy.');
      enabled = false;
    }
  }
  function commit(value, mirror) {
    pending = pending.then(() => database('current', { value, journal: mirror }))
      .catch(() => warn('IndexedDB could not save. The local recovery copy is in use.'));
  }
  return {
    get enabled() { return enabled; },
    getItem(key) {
      const raw = local.getItem(key);
      return key === KEY && raw === journal ? current : raw;
    },
    setItem(key, value) {
      if (key !== KEY) return local.setItem(key, value);
      let mirror = value;
      try { local.setItem(KEY, value); }
      catch (e) {
        if (!enabled) throw e;
        mirror = compact(value);
        local.setItem(KEY, mirror);
      }
      journal = mirror; current = value;
      if (enabled) commit(value, mirror);
    },
    flush: () => pending,
    async switchMode(on, rescue) {
      await pending;
      const previous = this.getItem(KEY), value = rescue ?? previous;
      if (!value || JSON.parse(value).compact) throw Error('Sync this browser first.');
      const mirror = rescue && on ? compact(value) : value;
      if (on) {
        await database('current', { value, journal: mirror });
        const check = await database('current');
        if (check?.value !== value || check.journal !== mirror) throw Error('Database verification failed.');
      }
      if (previous !== this.getItem(KEY)) throw Error('Notes changed. Try again.');
      local.setItem(KEY, mirror); // quota failure leaves IndexedDB enabled on rollback
      local.setItem(MODE, on ? 'on' : 'off');
      enabled = on; current = value; journal = mirror;
      if (!on) await database('current', null);
    },
    async clearCache() {
      await pending;
      if (database) await database('current', null);
    }
  };
}

// Local history is independent of the sync cache and never contains a login key.
export function backups(database, owner) {
  const key = 'history:' + owner;
  const list = async () => (await database(key)) ?? [];
  return { list, async save(files) {
    const rows = await list();
    for (const file of files) {
      if (!file || rows.some(r => r.id === file.id && r.ver === file.ver && r.pair?.ver === file.pair?.ver)) continue;
      rows.unshift({ ...file, at: Date.now(), token: crypto.randomUUID() });
    }
    await database(key, rows.slice(0, 60));
  } };
}

export function delayFor(idle, failures, waiting) {
  if (failures) return Math.min(300000, 15000 * 2 ** Math.min(5, failures));
  return waiting ? 15000 : idle < 120000 ? 30000 : idle < 600000 ? 90000 : 300000;
}
