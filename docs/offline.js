// Sets up sw.js, which lets the site open without a signal, and offers a new release to a page that was left open.
export function offline({ toast }) {
  const sw = navigator.serviceWorker;
  if (!sw) return;
  const mine = [document.querySelector('script[type=importmap]').textContent, document.querySelector('link[rel=stylesheet]').getAttribute('href')];
  let offered = '';
  sw.addEventListener('message', ({ data }) => {
    if (!data?.release || data.release === offered || mine.every((t) => data.release.includes(t))) return;
    offered = data.release;
    toast('A new version of the site is ready.', ['Reload', () => location.reload()], 15000);
  });
  sw.startMessages();
  sw.register('sw.js').catch(() => {}); // private windows can refuse; the site then works with a signal only
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sw.controller?.postMessage('check'); });
}
