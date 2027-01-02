// The site as an app on a phone or computer: "Install app" in the menu under the person icon. Chrome, Edge and Samsung Internet ask by
// themselves once they are told to. An iPhone has no such question, so there the window says which buttons to press.
let prompt = null; // what the browser hands over when it is ready to install
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e; });
addEventListener('appinstalled', () => { prompt = null; });

export const isApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

// The steps for a browser, by what it calls itself. An iPad says that it is a Mac, and is told apart by its touch screen
export function steps(agent, touch = 0) {
  const apple = /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && touch > 1);
  if (apple) return [
    /CriOS|FxiOS|EdgiOS/.test(agent) ? 'Tap the Share button in the browser.' : 'Tap the Share button in Safari. If you do not see it, tap the button with the three dots first.',
    'Scroll down and tap Add to Home Screen.',
    'If you see Open as Web App, leave it on.',
    'Tap Add, then open Dinners from the home screen and sign in once more.',
  ];
  if (/Android/.test(agent)) return ['Open the menu of the browser, the button with the three dots.', 'Tap Install app or Add to Home screen.', 'Tap Install, then open Dinners from your apps.'];
  if (/Macintosh/.test(agent) && /Safari/.test(agent) && !/Chrome|Chromium|Edg/.test(agent)) return ['Open the File menu in Safari.', 'Choose Add to Dock.'];
  if (/Firefox/.test(agent)) return ['Open this site in Chrome or Edge.', 'Choose Install app in this same menu.'];
  return ['Open the menu of the browser.', 'Choose Install, or Install page as app.'];
}

export function installer({ acts, sheet }) {
  acts.install = async () => {
    if (prompt) { const p = prompt; prompt = null; await p.prompt(); return; } // it can be asked once. The browser hands over another one later
    sheet(`<div class="shut"><h2>Install app</h2><button class="btn" data-act="close">Close</button></div><div class="in"><p class="muted">Dinners gets its own icon and opens full screen, also without a signal.</p><ol class="install">${steps(navigator.userAgent, navigator.maxTouchPoints).map((t) => `<li>${t}</li>`).join('')}</ol></div>`);
  };
}
