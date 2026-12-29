const report = body => fetch('/result', { method: 'POST', body });
const check = (ok, message) => { if (!ok) throw Error(message); };
const wait = async predicate => {
  for (let i = 0; i < 200; i++) {
    if (predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  throw Error('Timed out: ' + predicate + ' ' + document.body.innerText.slice(0, 400));
};
try {
  const { persistence, openDatabase, backups } = await import('./persistence.js');
  const database = await openDatabase();
  const latest = JSON.stringify({ files: {}, ops: [{ id: 'pending' }], synced: 1 });
  if (!sessionStorage.getItem('reopen')) {
    localStorage.setItem('recipes', JSON.stringify({ files: {}, ops: [], synced: 1 }));
    const original = await persistence(localStorage, database, msg => { throw Error(msg); });
    await original.switchMode(true);
    original.setItem('recipes', latest);
    await original.flush();
    await backups(database, 'check').save([{ id: 'file', ver: '1', text: 'old' }]);
    sessionStorage.setItem('reopen', '1');
    location.reload();
  } else {
    const reopened = await persistence(localStorage, database, msg => { throw Error(msg); });
    check(reopened.enabled && reopened.getItem('recipes') === latest, 'lost queue');
    check((await backups(database, 'check').list())[0].text === 'old', 'lost backup');
    await reopened.switchMode(false);
    check(localStorage.getItem('recipes') === latest && !await database('current'), 'rollback failed');
    localStorage.setItem('site:person', JSON.stringify('Ryan'));
    localStorage.setItem('recipes', JSON.stringify({ url: 'test', key: 'test', files: {}, ops: [], synced: 1 }));
    localStorage.setItem('testdb', JSON.stringify({ notes: [], images: {}, made: {}, n: 0 }));
    await import('./app.js');
    const button = name => document.querySelector('[data-act="' + name + '"]');
    await wait(() => button('settings'));
    button('settings').click();
    await wait(() => button('storage-mode'));
    button('storage-mode').click();
    await wait(() => button('storage-mode')?.textContent.includes('Roll back'));
    button('storage-mode').click();
    await wait(() => button('storage-mode')?.textContent.includes('Try IndexedDB'));
    button('backups').click();
    await wait(() => document.body.innerText.includes('Local backups'));
    await report('PASS');
  }
} catch (e) { await report(String(e.stack ?? e)); }
