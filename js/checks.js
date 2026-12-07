/*
  iPad checklist (Stage 0).

  Each test below has:
    id     – short key used to store its result
    title  – shown on the card and the summary strip
    how    – what to do, in plain words
    run()  – what happens when you tap "Run test"

  A test's result is one of:
    untested – not run yet
    running  – in progress
    waiting  – needs you to do something (e.g. close the app), then it finishes by itself
    check    – the app can't tell on its own; answer Yes or No on the card
    pass / fail

  Results are kept in this iPad's local storage so they survive a restart
  (some tests need one). Nothing is sent anywhere.
*/

const RESULTS_KEY = 'footwork.checks.v1';
const SAVE_TEST_KEY = 'footwork.savetest';
const INTERRUPT_KEY = 'footwork.interrupttest';
const CAM_TEST_KEY = 'footwork.camtest';

// Which camera to use: 'environment' = back camera, 'user' = front (selfie) camera.
const CAMERA_FACING = 'environment';

// A random id for this page load, so "saved data" can tell old data from new.
const LOAD_ID = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

const STATUS_LABEL = {
  untested: 'NOT RUN',
  running: 'RUNNING',
  waiting: 'NEXT STEP',
  check: 'YOUR CALL',
  pass: 'PASS',
  fail: 'FAIL'
};

/* ---------- Small helpers ---------- */

function $(id) { return document.getElementById(id); }

function formatClock(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0');
}

function formatTime(ts) {
  return new Date(ts).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });
}

function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }

// Plays sound even on silent (see usePlaybackAudio in js/app.js).
function useLoudAudio() { usePlaybackAudio(); }

/* ---------- Countdown shown on a card (speech + whistle live in js/sound.js) ---------- */

// Wait a number of seconds, showing "Next cue in 7…" on the card.
function countdownLive(id, seconds, label) {
  return new Promise((resolve) => {
    let left = seconds;
    setLive(id, label + ' ' + left + '…');
    const t = setInterval(() => {
      left -= 1;
      if (left <= 0) { clearInterval(t); resolve(); } else setLive(id, label + ' ' + left + '…');
    }, 1000);
  });
}

/* ---------- Is there really an internet connection? ---------- */

// navigator.onLine isn't reliable on iOS, so try to reach the website.
// Returns true (internet), false (no internet) or null (too slow to tell).
async function hasInternet() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    await fetch('manifest.webmanifest?ping=' + Date.now(), { cache: 'no-store', signal: controller.signal });
    return true;
  } catch (e) {
    return e.name === 'AbortError' ? null : false;
  } finally {
    clearTimeout(timer);
  }
}

/* ---------- Camera permission state ---------- */

// Returns "granted", "prompt", "denied", or "unknown" (if the iPad won't say).
async function cameraPermissionState() {
  try {
    const status = await navigator.permissions.query({ name: 'camera' });
    return status.state;
  } catch (e) {
    return 'unknown';
  }
}

/* ---------- Saving results ---------- */

let results = {};
try { results = JSON.parse(localStorage.getItem(RESULTS_KEY)) || {}; } catch (e) { results = {}; }

function setResult(id, status, detail, question) {
  results[id] = {
    status,
    detail: detail || '',
    question: question || '',
    ts: Date.now(),
    loadId: LOAD_ID,
    mode: isInstalledApp() ? 'Home Screen app' : 'browser tab'
  };
  try { localStorage.setItem(RESULTS_KEY, JSON.stringify(results)); } catch (e) { /* storage full or blocked */ }
  renderTest(id);
}

/* ---------- Tiny IndexedDB helper (for the saved-data test) ---------- */

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('footwork-checks', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('kv');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction('kv').objectStore('kv').get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut(key, value) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('kv', 'readwrite');
    tx.objectStore('kv').put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/* ---------- Wake lock (keeps the screen on) — shared by two tests ---------- */

let wakeLock = null;
let wakeLockWanted = false;

async function acquireWakeLock() {
  if (!('wakeLock' in navigator)) return false;
  try {
    wakeLock = await navigator.wakeLock.request('screen');
    wakeLock.addEventListener('release', () => { wakeLock = null; });
    return true;
  } catch (e) {
    return false;
  }
}

/* ---------- Ask the service worker for its status ---------- */

function askServiceWorker() {
  return new Promise((resolve) => {
    if (!('serviceWorker' in navigator)) return resolve(null);
    const timer = setTimeout(() => resolve(null), 10000);
    navigator.serviceWorker.ready.then((reg) => {
      navigator.serviceWorker.addEventListener('message', function onMsg(event) {
        if (event.data && event.data.type === 'status') {
          navigator.serviceWorker.removeEventListener('message', onMsg);
          clearTimeout(timer);
          resolve(event.data);
        }
      });
      reg.active.postMessage({ type: 'status' });
    });
  });
}

/* ================================================================
   THE TESTS
   ================================================================ */

const TESTS = [

  /* 1 ---------------------------------------------------------- */
  {
    id: 'wakelock',
    title: 'Screen stays on',
    how: 'Tap Run, then leave the iPad untouched for longer than its Auto-Lock time ' +
         '(Settings → Display & Brightness → Auto-Lock). Then answer below.',
    async run() {
      if (!('wakeLock' in navigator)) {
        return setResult('wakelock', 'fail',
          'This iPad does not support keeping the screen on from a web app. ' +
          'Needs iPadOS 16.4+ in Safari, or 18.4+ as a Home Screen app.');
      }
      const ok = await acquireWakeLock();
      if (!ok) return setResult('wakelock', 'fail', 'The iPad refused to keep the screen on.');
      wakeLockWanted = true;
      const started = Date.now();
      setResult('wakelock', 'check',
        'Screen-lock blocker is on. Leave the iPad alone and watch the timer below.',
        'Did the screen stay on past the Auto-Lock time?');
      clearInterval(this.ticker);
      this.ticker = setInterval(() => {
        setLive('wakelock', 'Kept on for ' + formatClock(Date.now() - started) +
          (wakeLock ? '' : ' · (blocker was released; it comes back when the app is visible)'));
      }, 1000);
    }
  },

  /* 2 ---------------------------------------------------------- */
  {
    id: 'speech',
    title: 'Voice cues, hands-free',
    how: 'Turn the volume up, put it on silent, and tap Run. You will hear "Ready" now, then "Switch feet" ' +
         '8 seconds later. Don\'t touch the screen in between, just like during a drill.',
    async run() {
      setResult('speech', 'running', 'Speaking…');
      try {
        await speak('Ready.');
        await countdownLive('speech', 8, 'Next cue in');
        await speak('Switch feet.');
        setLive('speech', '');
        setResult('speech', 'check',
          'Voice clips loaded: ' + clipCount() + '. Both cues were sent. ' + audioSessionNote(),
          'Did you hear "Ready", then "Switch feet" without touching anything?');
      } catch (e) {
        setLive('speech', '');
        setResult('speech', 'fail', e.message || String(e));
      }
    }
  },

  /* 3 ---------------------------------------------------------- */
  {
    id: 'audio',
    title: 'Voice and whistle together',
    how: 'Put the iPad on silent and tap Run, then don\'t touch it. Like a real drill you\'ll hear: ' +
         '"Get ready", 3-2-1, whistle, then "Switch feet", whistle, "Done". About 15 seconds.',
    async run() {
      unlockSound();
      setResult('audio', 'running', 'Playing…');
      const heard = [];
      const step = async (label, fn) => {
        setLive('audio', 'Now: ' + label);
        try { await fn(); heard.push(label + ' ✓'); } catch (e) { heard.push(label + ' ✗ (' + e.message + ')'); }
      };
      await step('"Get ready"', () => speak('Get ready.'));
      for (const n of ['3', '2', '1']) { await step(n, () => speak(n)); await wait(400); }
      await step('whistle', () => playWhistle());
      await countdownLive('audio', 4, 'Next cue in');
      await step('"Switch feet"', () => speak('Switch feet.'));
      await step('whistle', () => playWhistle());
      await step('"Done"', () => speak('Done.'));
      setLive('audio', '');
      setResult('audio', 'check', 'Sent: ' + heard.join(', ') + '. ' + audioSessionNote(),
        'Did you hear ALL of it: every spoken word AND both whistles?');
    }
  },

  /* 4 ---------------------------------------------------------- */
  {
    id: 'offline',
    title: 'Works offline',
    how: 'Tap Run (with internet). Then turn on Airplane Mode and make sure Wi-Fi is off too ' +
         '(Airplane Mode can leave Wi-Fi on). Swipe the app closed, ' +
         'reopen it, and come back to this page. It passes by itself.',
    async run() {
      if (!('serviceWorker' in navigator)) {
        return setResult('offline', 'fail', 'This browser cannot work offline (no service worker).');
      }
      setResult('offline', 'running', 'Checking saved files…');
      const status = await askServiceWorker();
      if (!status) {
        return setResult('offline', 'fail',
          'The offline helper is not running. Reload the page once with internet and try again.');
      }
      const repairNote = status.repaired ? ' (' + status.repaired + ' missing files were just re-downloaded.)' : '';
      if (status.missing.length) {
        return setResult('offline', 'fail',
          'Missing offline files: ' + status.missing.join(', ') + '. Reload with internet and try again.');
      }
      if (!navigator.onLine || (await hasInternet()) === false) {
        return setResult('offline', 'pass', 'Running with no internet right now. All ' + status.total + ' files are saved.' + repairNote);
      }
      setResult('offline', 'waiting',
        'All ' + status.total + ' files are saved on the iPad (version ' + status.version + ').' + repairNote + ' ' +
        'Now: Airplane Mode on AND Wi-Fi off → swipe the app closed → reopen → open this checklist.');
    }
  },

  /* 5 ---------------------------------------------------------- */
  {
    id: 'saved',
    title: 'Data survives restart',
    how: 'Tap Run to save a test value. Swipe the app closed, reopen it, come back and tap Run again. ' +
         'Note: Safari and the Home Screen app keep separate data, so use the same one both times.',
    async run() {
      setResult('saved', 'running', 'Checking…');
      try {
        let before = null;
        try { before = JSON.parse(localStorage.getItem(SAVE_TEST_KEY)); } catch (e) { before = null; }
        const beforeDb = await idbGet('savetest');

        let persistNote = '';
        if (navigator.storage && navigator.storage.persist) {
          const kept = await navigator.storage.persist();
          persistNote = kept ? ' Storage is marked "keep".' : ' Storage is not marked "keep" (normal on iPad).';
        }

        const fromEarlierLaunch = before && before.loadId !== LOAD_ID;
        if (fromEarlierLaunch) {
          if (beforeDb && beforeDb.token === before.token) {
            return setResult('saved', 'pass',
              'Data saved ' + formatTime(before.savedAt) + ' was still here after a restart ' +
              '(both local storage and database).' + persistNote);
          }
          return setResult('saved', 'fail',
            'Local storage kept its data but the database (IndexedDB) did not.' + persistNote);
        }
        if (!before && beforeDb && beforeDb.loadId !== LOAD_ID) {
          return setResult('saved', 'fail',
            'The database kept its data but local storage did not.' + persistNote);
        }

        // Nothing from an earlier launch: save fresh test data.
        const record = { token: Math.random().toString(36).slice(2), loadId: LOAD_ID, savedAt: Date.now() };
        localStorage.setItem(SAVE_TEST_KEY, JSON.stringify(record));
        await idbPut('savetest', record);
        setResult('saved', 'waiting',
          'Saved a test value. Now swipe the app closed, reopen it, and tap Run again.' + persistNote);
      } catch (e) {
        setResult('saved', 'fail', 'Could not save: ' + (e.message || e));
      }
    }
  },

  /* 6 ---------------------------------------------------------- */
  {
    id: 'campermission',
    title: 'Camera permission sticks',
    how: 'Tap Run and allow the camera. Then swipe the app closed, reopen it, and tap Run again. ' +
         'This checks whether the iPad asks every time the app opens. The camera switches off straight away.',
    async run() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        return setResult('campermission', 'fail', 'No camera access in this browser (the page must be on https).');
      }
      const stateBefore = await cameraPermissionState();
      let earlier = null;
      try { earlier = JSON.parse(localStorage.getItem(CAM_TEST_KEY)); } catch (e) { earlier = null; }

      setResult('campermission', 'running', 'Asking for the camera…');
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: CAMERA_FACING }, audio: false });
        stream.getTracks().forEach((t) => t.stop());
      } catch (e) {
        const fix = e.name === 'NotAllowedError'
          ? ' Permission refused. To fix: Settings → Apps → Safari → Camera → Ask or Allow, then try again.'
          : '';
        return setResult('campermission', 'fail', 'Camera error: ' + e.name + '.' + fix);
      }

      if (earlier && earlier.loadId !== LOAD_ID) {
        // Second run, after a restart.
        localStorage.removeItem(CAM_TEST_KEY);
        return setResult('campermission', 'check',
          'Camera allowed after a restart. Before asking, the iPad reported permission as "' + stateBefore + '".',
          'Did the camera open this time WITHOUT a permission pop-up?');
      }
      localStorage.setItem(CAM_TEST_KEY, JSON.stringify({ loadId: LOAD_ID }));
      setResult('campermission', 'waiting',
        'Camera allowed (permission was "' + stateBefore + '" before asking). ' +
        'Now swipe the app closed, reopen it, and tap Run again.');
    }
  },

  /* 7 ---------------------------------------------------------- */
  {
    id: 'campreview',
    title: 'Camera preview',
    how: 'Put the iPad on its stand by the mat first. Tap Run to see the back camera full screen. ' +
         'Nothing is recorded or sent. Tap Close camera when done.',
    run() { openCamera(); }
  },

  /* 8 ---------------------------------------------------------- */
  {
    id: 'layout',
    title: 'Fits on the stand',
    how: 'Put the iPad on its stand in landscape and turn on Rotation Lock (Control Center). Then tap Run.',
    run() {
      const size = window.innerWidth + '×' + window.innerHeight;
      if (!window.matchMedia('(orientation: landscape)').matches) {
        return setResult('layout', 'fail', 'The screen is in portrait (' + size + '). Turn the iPad sideways and run again.');
      }
      setResult('layout', 'check',
        'Landscape, ' + size + ' points, ' + (isInstalledApp() ? 'running as the Home Screen app' : 'inside Safari') + '.',
        'On the stand, is this whole page easy to see, with nothing cut off, and are the buttons easy to tap?');
    }
  },

  /* 9 ---------------------------------------------------------- */
  {
    id: 'timer',
    title: 'Timer readable at 6 ft',
    how: 'Tap Run for a 30-second countdown. Step back 6 feet (2 m), about where you stand on the mat.',
    run() { openTimer(); }
  },

  /* 10 --------------------------------------------------------- */
  {
    id: 'interruption',
    title: 'Handles interruptions',
    how: 'Tap Run to start a 60-second timer. Then press Home or swipe up, wait 5 seconds, and come back. ' +
         'Let the timer finish and listen for "Time". ' +
         'Also try locking the screen, or pulling down Control Center.',
    run() { startInterruptionTest(); }
  }
];

/* ================================================================
   Camera preview
   ================================================================ */

let cameraStream = null;

async function openCamera() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return setResult('campreview', 'fail', 'No camera access in this browser (the page must be on https).');
  }
  setResult('campreview', 'running', 'Starting camera…');
  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: CAMERA_FACING, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false
    });
  } catch (e) {
    return setResult('campreview', 'fail', 'Camera error: ' + e.name + '.');
  }
  const video = $('camera-video');
  video.srcObject = cameraStream;
  $('camera-overlay').hidden = false;
  video.onloadedmetadata = () => {
    $('camera-info').textContent = cameraName() + ' camera · ' + video.videoWidth + '×' + video.videoHeight +
      ' · stays on this iPad, nothing is recorded';
  };
  try { await video.play(); } catch (e) { /* autoplay attribute usually covers this */ }
}

// "Back" or "Front", from what the iPad reports about the open camera.
// If the back camera isn't available, iPadOS may quietly use the front one.
function cameraName() {
  const track = cameraStream && cameraStream.getVideoTracks()[0];
  const facing = track && track.getSettings ? track.getSettings().facingMode : '';
  if (facing === 'environment') return 'Back';
  if (facing === 'user') return 'Front';
  return 'Unknown';
}

function closeCamera() {
  if (cameraStream) cameraStream.getTracks().forEach((t) => t.stop());
  const video = $('camera-video');
  const size = cameraName() + ' camera, ' + (video.videoWidth ? video.videoWidth + '×' + video.videoHeight : 'unknown size');
  cameraStream = null;
  video.srcObject = null;
  $('camera-overlay').hidden = true;
  setResult('campreview', 'check', 'Preview was ' + size + '. Camera is now off.',
    'From the stand, could the camera see the whole mat and his feet, with smooth movement (not frozen)?');
}

/* ================================================================
   Big timer
   ================================================================ */

let timerInterval = null;

function openTimer() {
  const endsAt = Date.now() + 30000;
  $('timer-overlay').hidden = false;
  setResult('timer', 'running', 'Countdown showing.');
  const tick = () => {
    const left = endsAt - Date.now();
    $('timer-digits').textContent = formatClock(left);
    if (left <= 0) clearInterval(timerInterval);
  };
  tick();
  clearInterval(timerInterval);
  timerInterval = setInterval(tick, 200);
}

function closeTimer() {
  clearInterval(timerInterval);
  $('timer-overlay').hidden = true;
  setResult('timer', 'check', 'Countdown closed.',
    'From 6 feet away, could you read the numbers easily at a glance?');
}

/* ================================================================
   Interruption test
   ================================================================ */

const interruption = {
  running: false,
  remainingMs: 0,   // time left when last paused / resumed
  resumedAt: 0,     // when the clock last started running
  hiddenAt: 0,      // when the app last went to the background
  awayCount: 0,
  summary: '',      // what happened on the last return, shown at the end
  ticker: null
};

function interruptionTimeLeft() {
  if (!interruption.running) return 0;
  if (interruption.hiddenAt) return interruption.remainingMs;   // paused
  return interruption.remainingMs - (Date.now() - interruption.resumedAt);
}

async function startInterruptionTest() {
  Object.assign(interruption, { running: true, remainingMs: 60000, resumedAt: Date.now(), hiddenAt: 0, awayCount: 0 });
  localStorage.setItem(INTERRUPT_KEY, JSON.stringify({ loadId: LOAD_ID, startedAt: Date.now() }));
  wakeLockWanted = true;
  await acquireWakeLock();
  setResult('interruption', 'running',
    'Timer running. Now leave the app (Home / swipe up), wait 5 seconds, and come back.');
  clearInterval(interruption.ticker);
  interruption.ticker = setInterval(() => {
    const left = interruptionTimeLeft();
    setLive('interruption', 'Timer: ' + formatClock(left));
    if (left <= 0) finishInterruptionTest();
  }, 250);
}

function finishInterruptionTest() {
  clearInterval(interruption.ticker);
  interruption.running = false;
  localStorage.removeItem(INTERRUPT_KEY);
  if (interruption.awayCount === 0) {
    setLive('interruption', 'Timer finished.');
    return setResult('interruption', 'fail', 'Timer finished, but you never left the app. Run it again and leave mid-way.');
  }
  // Say a cue at the end, to check sound still works after an interruption.
  setLive('interruption', 'Timer finished. Saying "Time"…');
  speak('Time.').catch(() => {}).then(() => {
    setLive('interruption', '');
    setResult('interruption', 'check', interruption.summary,
      'Did the timer carry on from where it paused, and did you hear "Time" at the end?');
  });
}

function onAppHidden() {
  if (interruption.running && !interruption.hiddenAt) {
    // Pause the clock.
    interruption.remainingMs = interruptionTimeLeft();
    interruption.hiddenAt = Date.now();
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    // Note the time, in case iPadOS closes the app while it's away.
    try {
      const marker = JSON.parse(localStorage.getItem(INTERRUPT_KEY)) || {};
      marker.hiddenAt = interruption.hiddenAt;
      localStorage.setItem(INTERRUPT_KEY, JSON.stringify(marker));
    } catch (e) { /* ignore */ }
  }
}

async function onAppVisible() {
  // iPadOS drops the wake lock when the app is hidden; take it back.
  let wakeNote = 'not supported on this iPad';
  if (wakeLockWanted && 'wakeLock' in navigator) {
    wakeNote = (await acquireWakeLock()) ? 'yes' : 'no';
  }
  if (interruption.running && interruption.hiddenAt) {
    const awayMs = Date.now() - interruption.hiddenAt;
    interruption.awayCount += 1;
    interruption.hiddenAt = 0;
    interruption.resumedAt = Date.now();   // resume the clock
    interruption.summary =
      'Came back after ' + (awayMs / 1000).toFixed(1) + ' s (' + interruption.awayCount + ' time' +
      (interruption.awayCount === 1 ? '' : 's') + '). Timer paused at ' + formatClock(interruption.remainingMs) +
      ' and carried on from there. Screen kept on again: ' + wakeNote + '.';
    setResult('interruption', 'running', interruption.summary + ' Let the timer finish, then listen for "Time".');
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') onAppHidden(); else onAppVisible();
});

// During the interruption test, note every page event with its time, so if
// iPadOS restarts the app we can see what happened just before.
function logInterruptEvent(name) {
  try {
    const marker = JSON.parse(localStorage.getItem(INTERRUPT_KEY));
    if (!marker || marker.loadId !== LOAD_ID) return;
    marker.events = (marker.events || []).concat([{ name, t: Date.now() }]).slice(-12);
    localStorage.setItem(INTERRUPT_KEY, JSON.stringify(marker));
  } catch (e) { /* ignore */ }
}
document.addEventListener('visibilitychange', () => logInterruptEvent(document.visibilityState === 'hidden' ? 'went to background' : 'came back'));
window.addEventListener('pagehide', (e) => logInterruptEvent(e.persisted ? 'page put on hold' : 'page closed'));
window.addEventListener('pageshow', (e) => { if (e.persisted) logInterruptEvent('page restored'); });
document.addEventListener('freeze', () => logInterruptEvent('page frozen'));
document.addEventListener('resume', () => logInterruptEvent('page unfrozen'));

// Leaving this page on purpose with the Home link isn't an interruption.
document.querySelector('.back').addEventListener('click', () => localStorage.removeItem(INTERRUPT_KEY));

/* ================================================================
   Drawing the page
   ================================================================ */

const cards = {};   // id -> { card, badge, detail, live, question, yesNo }

function buildPage() {
  const summary = $('summary');
  const cardsEl = $('cards');

  TESTS.forEach((test, i) => {
    // Summary chip
    const chip = document.createElement('a');
    chip.className = 'chip';
    chip.href = '#card-' + test.id;
    chip.innerHTML = '<span class="chip-name"></span><span class="chip-status"></span>';
    chip.querySelector('.chip-name').textContent = (i + 1) + '. ' + test.title;
    summary.appendChild(chip);

    // Card
    const card = document.createElement('article');
    card.className = 'card';
    card.id = 'card-' + test.id;
    card.innerHTML =
      '<div class="card-head"><h2></h2><span class="badge"></span></div>' +
      '<p class="how"></p>' +
      '<p class="detail"></p>' +
      '<p class="live" aria-live="polite"></p>' +
      '<div class="question"><p></p>' +
      '  <button class="yes">Yes</button><button class="no">No</button></div>' +
      '<button class="run">Run test</button>';
    card.querySelector('h2').textContent = (i + 1) + '. ' + test.title;
    card.querySelector('.how').textContent = test.how;
    cardsEl.appendChild(card);

    card.querySelector('.run').addEventListener('click', () => {
      unlockVoice();   // let this page's sound play (iOS needs a tap first)
      setLive(test.id, '');
      test.run();
    });
    card.querySelector('.yes').addEventListener('click', () => answer(test.id, true));
    card.querySelector('.no').addEventListener('click', () => answer(test.id, false));

    cards[test.id] = {
      chip,
      card,
      badge: card.querySelector('.badge'),
      detail: card.querySelector('.detail'),
      live: card.querySelector('.live'),
      question: card.querySelector('.question'),
      questionText: card.querySelector('.question p')
    };
    renderTest(test.id);
  });
}

function renderTest(id) {
  const el = cards[id];
  if (!el) return;
  const r = results[id] || { status: 'untested', detail: '' };
  const label = STATUS_LABEL[r.status] || r.status;

  el.badge.textContent = label;
  el.badge.className = 'badge s-' + r.status;
  el.chip.className = 'chip s-' + r.status;
  el.chip.querySelector('.chip-status').textContent = label;

  let detail = r.detail;
  if (r.ts && r.status !== 'running') detail += ' — ' + formatTime(r.ts) + ', ' + r.mode;
  el.detail.textContent = detail;

  el.question.hidden = r.status !== 'check';
  el.questionText.textContent = r.question || '';
}

function setLive(id, text) {
  if (cards[id]) cards[id].live.textContent = text;
}

function answer(id, yes) {
  const r = results[id] || {};
  const test = TESTS.find((t) => t.id === id);
  if (id === 'wakelock') {
    clearInterval(test.ticker);
    wakeLockWanted = false;
    if (wakeLock) wakeLock.release();
  }
  setLive(id, '');
  setResult(id, yes ? 'pass' : 'fail', (r.question ? r.question + ' ' : '') + (yes ? 'You said yes.' : 'You said no.'));
}

/* ================================================================
   Start-up
   ================================================================ */

function checksOnLoad() {
  // Offline: if this page opened with no internet, the offline test has passed.
  hasInternet().then((online) => {
    if (!navigator.onLine || online === false) {
      setResult('offline', 'pass', 'The app opened with no internet connection.');
    }
  });

  // Interruption: did iPadOS close the app during the test last time?
  let marker = null;
  try { marker = JSON.parse(localStorage.getItem(INTERRUPT_KEY)); } catch (e) { marker = null; }
  if (marker && marker.loadId !== LOAD_ID) {
    localStorage.removeItem(INTERRUPT_KEY);
    if (Date.now() - marker.startedAt < 15 * 60 * 1000) {
      const away = marker.hiddenAt
        ? 'It was in the background for about ' + Math.round((Date.now() - marker.hiddenAt) / 1000) +
          ' seconds before you came back. '
        : '';
      const events = (marker.events || [])
        .map((ev) => ev.name + ' (' + Math.round((ev.t - marker.startedAt) / 1000) + ' s)')
        .join(', ');
      setResult('interruption', 'fail',
        'The app was fully closed during the test and restarted from the beginning. ' + away +
        'What happened: test started (0 s)' + (events ? ', ' + events : '') +
        ', then the app restarted (' + Math.round((Date.now() - marker.startedAt) / 1000) + ' s). ' +
        '(If you swiped it closed yourself, just run the test again.)');
    }
  }

  // A "running" result left over from an earlier launch never finished.
  TESTS.forEach((t) => {
    const r = results[t.id];
    if (r && r.status === 'running' && r.loadId !== LOAD_ID) {
      setResult(t.id, 'untested', 'The last run did not finish.');
    }
  });

  // Footer: drill file and event log, for checking Stage 1 on the iPad.
  showDrillFileStatus();
  showEventLog();
  showVoiceClips();

  // Footer: offline file status.
  askServiceWorker().then((s) => {
    $('sw-version').textContent = s
      ? 'Offline files: ' + (s.total - s.missing.length) + '/' + s.total + ' saved · version ' + s.version
      : 'Offline files: not ready yet (reload once with internet)';
  });
}

async function showDrillFileStatus() {
  try {
    const loaded = await loadDrills();
    $('drill-file').textContent = 'Drill file: ' + loaded.drills.length + ' drills OK' +
      (loaded.problems.length ? '. Problems: ' + loaded.problems.join(' | ') : '.');
    $('drill-file').classList.toggle('has-problem', loaded.problems.length > 0);
  } catch (e) {
    $('drill-file').textContent = 'Drill file: could not load (' + e.message + ')';
    $('drill-file').classList.add('has-problem');
  }
}

const EVENT_WORDS = {
  session_start: 'Session started',
  drill_start: 'Started',
  drill_complete: 'Finished',
  drill_abandon: 'Stopped early',
  session_end: 'Session ended',
  personal_best: 'Personal best'
};

// Plain-English event log, newest first.
async function showEventLog() {
  const events = getEvents();
  let names = {};
  try { (await loadDrills()).drills.forEach((d) => { names[d.id] = d.name; }); } catch (e) { names = {}; }
  $('event-count').textContent = 'Event log: ' + events.length + ' events saved on this device (tap to show the last 30).';
  const lines = events.slice(-30).reverse().map((e) => {
    const when = new Date(e.ts).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    let text = EVENT_WORDS[e.type] || e.type;
    if (e.drillId) text += ': ' + (names[e.drillId] || e.drillId);
    const extra = [];
    if (e.durationMs) extra.push(formatClock(e.durationMs) + (e.type === 'session_end' ? ' total' : ' active'));
    if (e.type === 'personal_best') extra.push('count ' + e.reps + (e.footMode === 'right' || e.footMode === 'left' ? ', ' + e.footMode + ' foot' : ''));
    else if (e.reps) extra.push(e.reps + ' reps');
    if (extra.length) text += ' (' + extra.join(', ') + ')';
    return when + '  ·  ' + text + (e.type === 'session_start' ? '\n' : '');
  });
  $('event-list').textContent = lines.join('\n') || '(none yet)';

  const err = (() => { try { return JSON.parse(localStorage.getItem(LAST_ERROR_KEY)); } catch (e) { return null; } })();
  $('last-error').textContent = err
    ? 'Last app error: ' + err.message + ' (' + err.page + ', ' + new Date(err.ts).toLocaleString() + ')'
    : 'No app errors recorded.';
  $('last-error').classList.toggle('has-problem', !!err);
}

/* ---------- Voice clips readout ---------- */

async function showVoiceClips() {
  await loadVoiceClips();
  let missing = [];
  try { missing = JSON.parse(localStorage.getItem(MISSING_CLIPS_KEY)) || []; } catch (e) { missing = []; }
  $('voice-clips').textContent = 'Voice clips: ' + clipCount() + ' of ' + Object.keys(clipFiles).length + ' loaded (voice: Daniel).' +
    (missing.length ? ' Lines with no clip, said by the built-in voice: ' + missing.join(' | ') : '');
  $('voice-clips').classList.toggle('has-problem', missing.length > 0 || clipCount() === 0);
}

$('timer-stop').addEventListener('click', closeTimer);
$('camera-stop').addEventListener('click', closeCamera);
$('reset-all').addEventListener('click', async () => {
  if (!confirm('Clear all test results and saved test data?')) return;
  results = {};
  localStorage.removeItem(RESULTS_KEY);
  localStorage.removeItem(SAVE_TEST_KEY);
  localStorage.removeItem(INTERRUPT_KEY);
  localStorage.removeItem(CAM_TEST_KEY);
  localStorage.removeItem(LAST_ERROR_KEY);
  localStorage.removeItem(MISSING_CLIPS_KEY);
  try { await idbPut('savetest', null); } catch (e) { /* ignore */ }
  TESTS.forEach((t) => { setLive(t.id, ''); renderTest(t.id); });
});

/* ---------- Player profile (name and weaker foot) ---------- */

function showProfile() {
  const profile = getProfile();
  $('profile-name').value = profile.name;
  $('profile-foot').value = profile.weakerFoot;
}

$('profile-form').addEventListener('submit', (event) => {
  event.preventDefault();
  saveProfile({ name: $('profile-name').value, weakerFoot: $('profile-foot').value });
  showProfile();
  $('profile-saved').textContent = 'Saved.';
});
$('profile-hear').addEventListener('click', () => {
  saveProfile({ name: $('profile-name').value, weakerFoot: $('profile-foot').value });
  unlockVoice();
  sayName();
});

showProfile();
buildPage();
checksOnLoad();
preloadWhistle();
