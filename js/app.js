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

/*
  Sound on silent mode.
  By default iOS mutes web-page sound when the iPad/iPhone is set to silent.
  Asking for a "playback" audio session (iOS 17+) tells iOS this app plays
  audio on purpose, like a music app, so it plays even on silent.
  It has to be set before any sound is created, so it runs as soon as the page loads.
  Side effect: like a music app, it may pause other audio (e.g. Spotify) when a cue plays.
*/
function usePlaybackAudio() {
  if (!navigator.audioSession) return false;          // iOS 16 or older
  try { navigator.audioSession.type = 'playback'; } catch (e) { return false; }
  return navigator.audioSession.type === 'playback';
}

// Short description for test results.
function audioSessionNote() {
  if (!navigator.audioSession) return 'Silent-mode override: not supported on this iOS version (needs iOS 17+).';
  return 'Silent-mode override: ' + (navigator.audioSession.type === 'playback' ? 'on.' : 'off (' + navigator.audioSession.type + ').');
}

usePlaybackAudio();
registerServiceWorker();

const statusEl = document.getElementById('app-status');
if (statusEl) {
  statusEl.textContent = describeMode() + (navigator.onLine ? '' : ' · offline');
}
