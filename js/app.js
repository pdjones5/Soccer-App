/*
  Shared by every page:
  - registers the service worker (offline support)
  - reports whether we're running as a Home Screen app or a Safari tab
*/

// True when opened from the Home Screen icon (not inside a Safari tab).
function isInstalledApp() {
  return window.navigator.standalone === true ||
         window.matchMedia('(display-mode: standalone)').matches ||
         window.matchMedia('(display-mode: fullscreen)').matches;
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return Promise.resolve(null);
  return navigator.serviceWorker.register('sw.js').catch((err) => {
    console.warn('Service worker failed to register:', err);
    return null;
  });
}

function describeMode() {
  return isInstalledApp()
    ? 'Running as Home Screen app'
    : 'Running in a browser tab. To install: Share button → Add to Home Screen';
}

registerServiceWorker();

const statusEl = document.getElementById('app-status');
if (statusEl) {
  statusEl.textContent = describeMode() + (navigator.onLine ? '' : ' · offline');
}
