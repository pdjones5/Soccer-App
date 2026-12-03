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

// On iOS 17+, this lets sounds play even when the iPad is set to silent.
function useLoudAudio() {
  if (navigator.audioSession) {
    try { navigator.audioSession.type = 'playback'; } catch (e) { /* not supported */ }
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
    const timer = setTimeout(() => resolve(null), 4000);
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
    title: 'Spoken cue',
    how: 'Turn the volume up, tap Run, and listen for "Ready. Switch feet."',
    run() {
      if (!('speechSynthesis' in window)) {
        return setResult('speech', 'fail', 'Speech is not available on this device.');
      }
      useLoudAudio();
      speechSynthesis.cancel();
      const say = new SpeechSynthesisUtterance('Ready. Switch feet.');
      say.lang = 'en-US';
      const voices = speechSynthesis.getVoices();
      const voice = voices.find((v) => v.lang === 'en-US' && v.localService) ||
                    voices.find((v) => v.lang && v.lang.startsWith('en'));
      if (voice) say.voice = voice;
      const voiceName = voice ? voice.name : 'default voice';

      let finished = false;
      const askUser = (note) => {
        if (finished) return;
        finished = true;
        setResult('speech', 'check', 'Voice: ' + voiceName + '. ' + note,
          'Did you hear "Ready. Switch feet." clearly?');
      };
      say.onend = () => askUser('Speech finished.');
      say.onerror = (e) => {
        finished = true;
        setResult('speech', 'fail', 'Speech error: ' + (e.error || 'unknown') + ' (voice: ' + voiceName + ')');
      };
      setResult('speech', 'running', 'Speaking…');
      speechSynthesis.speak(say);
      // iOS sometimes never reports "finished". Ask anyway after a few seconds.
      setTimeout(() => askUser('(The iPad did not report the end of speech.)'), 6000);
    }
  },

  /* 3 ---------------------------------------------------------- */
  {
    id: 'audio',
    title: 'Sound clip',
    how: 'Tap Run and listen for a short whistle. Try once with the iPad on silent too.',
    async run() {
      useLoudAudio();
      setResult('audio', 'running', 'Playing…');
      try {
        // Load the clip as a blob first: Safari can't stream audio that comes
        // from the offline cache, but it can always play a blob.
        const res = await fetch('audio/whistle.wav');
        if (!res.ok) throw new Error('Could not load the clip (' + res.status + ')');
        const url = URL.createObjectURL(await res.blob());
        const clip = new Audio(url);
        clip.onended = () => {
          URL.revokeObjectURL(url);
          setResult('audio', 'check', 'The clip played to the end.', 'Did you hear the whistle?');
        };
        await clip.play();
      } catch (e) {
        setResult('audio', 'fail', 'Could not play: ' + (e.name || '') + ' ' + (e.message || e));
      }
    }
  },

  /* 4 ---------------------------------------------------------- */
  {
    id: 'offline',
    title: 'Works offline',
    how: 'Tap Run (with internet). Then turn on Airplane Mode, swipe the app closed, ' +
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
      if (status.missing.length) {
        return setResult('offline', 'fail',
          'Missing offline files: ' + status.missing.join(', ') + '. Reload with internet and try again.');
      }
      if (!navigator.onLine) {
        return setResult('offline', 'pass', 'Running with no internet right now. All ' + status.total + ' files are saved.');
      }
      setResult('offline', 'waiting',
        'All ' + status.total + ' files are saved on the iPad (version ' + status.version + '). ' +
        'Now: Airplane Mode on → swipe the app closed → reopen → open this checklist.');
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
    title: 'Camera permission',
    how: 'Tap Run and allow the camera when asked. The camera switches off straight away.',
    async run() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        return setResult('campermission', 'fail', 'No camera access in this browser (the page must be on https).');
      }
      setResult('campermission', 'running', 'Asking for the camera…');
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
        stream.getTracks().forEach((t) => t.stop());
        setResult('campermission', 'pass', 'Camera allowed. It was switched off straight away.');
      } catch (e) {
        const fix = e.name === 'NotAllowedError'
          ? ' Permission refused. To fix: Settings → Apps → Safari → Camera → Ask or Allow, then try again.'
          : '';
        setResult('campermission', 'fail', 'Camera error: ' + e.name + '.' + fix);
      }
    }
  },

  /* 7 ---------------------------------------------------------- */
  {
    id: 'campreview',
    title: 'Camera preview',
    how: 'Tap Run to see the front camera full screen. Nothing is recorded or sent. Tap Close camera when done.',
    run() { openCamera(); }
  },

  /* 8 ---------------------------------------------------------- */
  {
    id: 'timer',
    title: 'Timer readable at 6 ft',
    how: 'Tap Run for a 30-second countdown. Step back 6 feet (2 m), about where you stand on the mat.',
    run() { openTimer(); }
  },

  /* 9 ---------------------------------------------------------- */
  {
    id: 'interruption',
    title: 'Handles interruptions',
    how: 'Tap Run to start a 60-second timer. Then press Home or swipe up, wait 5 seconds, and come back. ' +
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
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false
    });
  } catch (e) {
    return setResult('campreview', 'fail', 'Camera error: ' + e.name + '.');
  }
  const video = $('camera-video');
  video.srcObject = cameraStream;
  $('camera-overlay').hidden = false;
  video.onloadedmetadata = () => {
    $('camera-info').textContent = 'Preview ' + video.videoWidth + '×' + video.videoHeight +
      ' · stays on this iPad, nothing is recorded';
  };
  try { await video.play(); } catch (e) { /* autoplay attribute usually covers this */ }
}

function closeCamera() {
  if (cameraStream) cameraStream.getTracks().forEach((t) => t.stop());
  const video = $('camera-video');
  const size = video.videoWidth ? video.videoWidth + '×' + video.videoHeight : 'unknown size';
  cameraStream = null;
  video.srcObject = null;
  $('camera-overlay').hidden = true;
  setResult('campreview', 'check', 'Preview was ' + size + '. Camera is now off.',
    'Could you see yourself clearly, moving smoothly (not frozen)?');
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
  setLive('interruption', 'Timer finished.');
  if (interruption.awayCount === 0) {
    setResult('interruption', 'fail', 'Timer finished, but you never left the app. Run it again and leave mid-way.');
  }
}

function onAppHidden() {
  if (interruption.running && !interruption.hiddenAt) {
    // Pause the clock.
    interruption.remainingMs = interruptionTimeLeft();
    interruption.hiddenAt = Date.now();
    if ('speechSynthesis' in window) speechSynthesis.cancel();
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
    setResult('interruption', 'check',
      'Came back after ' + (awayMs / 1000).toFixed(1) + ' s (' + interruption.awayCount + ' time' +
      (interruption.awayCount === 1 ? '' : 's') + '). Timer paused at ' + formatClock(interruption.remainingMs) +
      ' and carried on from there. Screen kept on again: ' + wakeNote + '.',
      'Did the timer pick up where it left off, with nothing stuck or doubled?');
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') onAppHidden(); else onAppVisible();
});

// Leaving this page on purpose (e.g. the Home link) isn't an interruption.
window.addEventListener('pagehide', (e) => {
  if (!e.persisted) localStorage.removeItem(INTERRUPT_KEY);
});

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
  if (!navigator.onLine) {
    setResult('offline', 'pass', 'The app opened with no internet connection.');
  }

  // Interruption: did iPadOS close the app during the test last time?
  let marker = null;
  try { marker = JSON.parse(localStorage.getItem(INTERRUPT_KEY)); } catch (e) { marker = null; }
  if (marker && marker.loadId !== LOAD_ID) {
    localStorage.removeItem(INTERRUPT_KEY);
    if (Date.now() - marker.startedAt < 15 * 60 * 1000) {
      setResult('interruption', 'fail',
        'The app was fully closed during the test and restarted from the beginning. ' +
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

  // Footer: offline file status.
  askServiceWorker().then((s) => {
    $('sw-version').textContent = s
      ? 'Offline files: ' + (s.total - s.missing.length) + '/' + s.total + ' saved · version ' + s.version
      : 'Offline files: not ready yet (reload once with internet)';
  });
}

$('timer-stop').addEventListener('click', closeTimer);
$('camera-stop').addEventListener('click', closeCamera);
$('reset-all').addEventListener('click', async () => {
  if (!confirm('Clear all test results and saved test data?')) return;
  results = {};
  localStorage.removeItem(RESULTS_KEY);
  localStorage.removeItem(SAVE_TEST_KEY);
  localStorage.removeItem(INTERRUPT_KEY);
  try { await idbPut('savetest', null); } catch (e) { /* ignore */ }
  TESTS.forEach((t) => { setLive(t.id, ''); renderTest(t.id); });
});

buildPage();
checksOnLoad();
