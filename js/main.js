/*
  The main app: drill list → drill intro → drill → wrap-up → session done.

  Sessions:
    - A session starts when the first drill starts (session_start).
    - It ends when he taps "Done for today" (session_end).
    - If the app is left open or closed without that, the session is closed
      the next time the app opens, 30+ minutes later.

  Restarts: while a drill runs, its progress is saved every second. If iPadOS
  restarts the app mid-drill, it reopens on that drill, paused.
*/

const SESSION_KEY = 'footwork.session';
const ACTIVE_KEY = 'footwork.activeDrill';
const SESSION_TIMEOUT_MS = 30 * 60 * 1000;   // close a forgotten session after 30 min
const RESUME_WINDOW_MS = 15 * 60 * 1000;     // offer to continue a drill for 15 min

const NUDGES = [
  'Show someone at home a move you worked on.',
  'Try one of these with a teammate.',
  'Teach one of these moves to someone.'
];

let drills = [];
let settings = DEFAULT_SETTINGS;
let currentDrill = null;
let runner = null;
let lastSave = 0;

function $(id) { return document.getElementById(id); }

function show(viewId) {
  document.querySelectorAll('.view').forEach((v) => { v.hidden = v.id !== viewId; });
  window.scrollTo(0, 0);
}

function formatClock(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0');
}

function readJson(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; }
}

/* ================================================================
   Sessions
   ================================================================ */

function getSession() { return readJson(SESSION_KEY); }

function touchSession(drillName) {
  let session = getSession();
  if (!session) {
    session = { startedAt: Date.now(), lastActivityAt: Date.now(), drills: [] };
    logEvent('session_start');
  }
  session.lastActivityAt = Date.now();
  if (drillName && !session.drills.includes(drillName)) session.drills.push(drillName);
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}

function endSession(atTime) {
  const session = getSession();
  if (!session) return null;
  const end = atTime || Date.now();
  logEvent('session_end', { durationMs: end - session.startedAt }, end);
  localStorage.removeItem(SESSION_KEY);
  return session;
}

// On launch: close a session that was never finished.
function closeStaleSession() {
  const session = getSession();
  if (session && Date.now() - session.lastActivityAt > SESSION_TIMEOUT_MS) {
    endSession(session.lastActivityAt);
  }
}

/* ================================================================
   Screen stays on while a drill runs
   ================================================================ */

let wakeLock = null;

async function keepScreenOn() {
  if (!('wakeLock' in navigator)) return;
  try { wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { wakeLock = null; }
}

function letScreenSleep() {
  if (wakeLock) wakeLock.release().catch(() => {});
  wakeLock = null;
}

/* ================================================================
   1. Drill list
   ================================================================ */

const GROUPS = [
  { title: 'One foot', match: (d) => isOneFoot(d) },
  { title: 'Both feet, alternating', match: (d) => d.footMode === 'alternating' },
  { title: 'Both feet, combined', match: (d) => d.footMode === 'combined' }
];

function buildList() {
  const container = $('drill-groups');
  container.innerHTML = '';
  GROUPS.forEach((group) => {
    const inGroup = drills.filter(group.match)
      .sort((a, b) => (a.level === b.level ? 0 : a.level === 'core' ? -1 : 1));
    if (!inGroup.length) return;

    const section = document.createElement('section');
    section.className = 'drill-group';
    const h2 = document.createElement('h2');
    h2.textContent = group.title;
    section.appendChild(h2);

    const grid = document.createElement('div');
    grid.className = 'drill-grid';
    inGroup.forEach((drill) => {
      const card = document.createElement('button');
      card.className = 'drill-card' + (drill.level === 'challenge' ? ' is-challenge' : '');
      card.innerHTML = '<span class="drill-name"></span><span class="drill-meta"></span>';
      card.querySelector('.drill-name').textContent = drill.name;
      card.querySelector('.drill-meta').textContent =
        durationLabel(drill) + (drill.level === 'challenge' ? ' · Challenge' : '');
      card.addEventListener('click', () => openIntro(drill));
      grid.appendChild(card);
    });
    section.appendChild(grid);
    container.appendChild(section);
  });
}

/* ================================================================
   2. Drill intro
   ================================================================ */

function openIntro(drill) {
  currentDrill = drill;
  $('intro-tags').textContent = footModeLabel(drill) + ' · ' + durationLabel(drill) +
    (drill.level === 'challenge' ? ' · Challenge' : '');
  $('intro-name').textContent = drill.name;
  const list = $('intro-cues');
  list.innerHTML = '';
  drill.cues.forEach((cue) => {
    const li = document.createElement('li');
    li.textContent = cue;
    list.appendChild(li);
  });
  show('view-intro');
}

/* ================================================================
   3. Running a drill
   ================================================================ */

function startDrill() {
  unlockVoice();                          // must happen during the tap, so later cues can play
  if (settings.whistle) unlockSound();
  touchSession(currentDrill.name);
  logEvent('drill_start', { drillId: currentDrill.id, footMode: currentDrill.footMode });
  runner = new DrillRunner(currentDrill, settings, drawRun, finishDrill);
  $('run-drill').textContent = currentDrill.name;
  show('view-run');
  keepScreenOn();
  runner.start();
  drawRun();
}

function drawRun() {
  if (!runner) return;
  const v = runner.view();

  const side = $('run-side');
  side.textContent = v.sideName;
  side.className = 'side-label side-' + v.side;

  let phase = '';
  let big = '';
  if (v.briefing) {
    phase = 'Listen';
    big = '';
  } else if (v.resumeCountdown > 0) {
    phase = 'Get ready';
    big = String(Math.ceil(v.resumeCountdown / 1000));
  } else if (v.kind === 'ready') {
    phase = 'Get ready';
    big = String(Math.ceil(v.remainingMs / 1000));
  } else if (v.kind === 'switch') {
    phase = 'Switch feet';
    big = String(Math.ceil(v.remainingMs / 1000));
  } else if (v.reps) {
    phase = 'Reps done';
    big = v.rep + ' of ' + v.reps;
  } else {
    phase = '';
    big = formatClock(v.remainingMs);
  }
  $('run-phase').textContent = phase;
  $('run-big').textContent = big;
  $('run-big').classList.toggle('is-reps', !!v.reps && v.kind === 'work' && !v.resumeCountdown);

  // Calls shown on screen (eyes-up drills); spoken calls also appear as text.
  const callEl = $('run-call');
  const showCall = v.kind === 'work' && v.call && !v.resumeCountdown;
  callEl.hidden = !showCall;
  if (showCall) {
    callEl.textContent = v.call;
    callEl.className = 'run-call' + (v.callIsShown ? ' is-shown call-' + v.call.toLowerCase() : '');
  }

  // Paused panel
  $('run-paused').hidden = !v.paused;
  $('run-pause').hidden = v.paused;
  if (v.paused) {
    $('paused-where').textContent = currentDrill.name + ' · ' + v.sideName +
      (v.kind === 'work' && !v.reps ? ' · ' + formatClock(v.remainingMs) + ' left' : '') +
      (v.kind === 'work' && v.reps ? ' · ' + v.rep + ' of ' + v.reps + ' reps done' : '');
  }

  saveProgress();
}

// Save where he is, about once a second, in case iPadOS restarts the app.
function saveProgress(force) {
  if (!runner || runner.finished) return;
  const now = Date.now();
  if (!force && now - lastSave < 1000) return;
  lastSave = now;
  const snap = runner.snapshot();
  snap.savedAt = now;
  localStorage.setItem(ACTIVE_KEY, JSON.stringify(snap));
  touchSession();
}

function finishDrill() {
  localStorage.removeItem(ACTIVE_KEY);
  letScreenSleep();
  const reps = runner.totalReps();
  logEvent('drill_complete', {
    drillId: currentDrill.id,
    footMode: currentDrill.footMode,
    durationMs: Math.round(runner.activeMs),
    reps: reps || undefined
  });
  touchSession();
  $('wrap-title').textContent = currentDrill.name + ': done.';
  $('wrap-detail').textContent = isOneFoot(currentDrill)
    ? 'Right and left, ' + durationLabel(currentDrill).replace(' each foot', '') + ' each.'
    : durationLabel(currentDrill) + ', both feet.';
  runner = null;
  show('view-wrap');
}

function endDrillEarly() {
  if (!runner) return;
  runner.stop();
  localStorage.removeItem(ACTIVE_KEY);
  letScreenSleep();
  logEvent('drill_abandon', {
    drillId: currentDrill.id,
    footMode: currentDrill.footMode,
    durationMs: Math.round(runner.activeMs),
    reps: runner.totalReps() || undefined
  });
  touchSession();
  $('wrap-title').textContent = currentDrill.name + ': stopped.';
  $('wrap-detail').textContent = 'That\'s fine. Pick it up again whenever you like.';
  runner = null;
  show('view-wrap');
}

/* ================================================================
   5. Session done
   ================================================================ */

function finishSession() {
  try {
    const session = endSession();
    const names = session && session.drills ? session.drills : [];
    $('end-drills').textContent = names.length ? 'You did: ' + names.join(', ') + '.' : '';
    $('end-nudge').textContent = NUDGES[Math.floor(Math.random() * NUDGES.length)];
  } catch (e) {
    rememberError('Done for today: ' + e.message);
  }
  show('view-end');   // always reach the end screen, even if something above failed
}

/* ================================================================
   Leaving and coming back
   ================================================================ */

document.addEventListener('visibilitychange', () => {
  if (!runner) return;
  if (document.visibilityState === 'hidden') {
    runner.pause();          // he taps Resume when he's back and ready
    saveProgress(true);
  } else if (!runner.finished) {
    keepScreenOn();          // iPadOS drops this while the app is hidden
  }
});

// If iPadOS restarted the app mid-drill, reopen that drill, paused.
function restoreDrill() {
  const saved = readJson(ACTIVE_KEY);
  if (!saved) return false;
  const drill = drills.find((d) => d.id === saved.drillId);
  if (!drill || Date.now() - saved.savedAt > RESUME_WINDOW_MS) {
    localStorage.removeItem(ACTIVE_KEY);
    if (drill) {
      logEvent('drill_abandon', { drillId: drill.id, footMode: drill.footMode, durationMs: Math.round(saved.activeMs) }, saved.savedAt);
    }
    return false;
  }
  currentDrill = drill;
  runner = new DrillRunner(drill, settings, drawRun, finishDrill);
  runner.restore(saved);
  $('run-drill').textContent = drill.name;
  show('view-run');
  drawRun();
  return true;
}

/* ================================================================
   Buttons and start-up
   ================================================================ */

$('intro-back').addEventListener('click', () => show('view-list'));
$('intro-start').addEventListener('click', startDrill);
$('run-pause').addEventListener('click', () => { runner.pause(); saveProgress(true); });
$('run-resume').addEventListener('click', () => { unlockVoice(); if (settings.whistle) unlockSound(); keepScreenOn(); runner.resume(); });
$('run-end').addEventListener('click', endDrillEarly);
$('wrap-done').addEventListener('click', finishSession);
$('wrap-another').addEventListener('click', () => show('view-list'));
$('end-home').addEventListener('click', () => show('view-list'));

// Small version label next to the parent link, so we can tell which version is running.
function showVersion() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'status') $('app-version').textContent = 'Version ' + event.data.version;
  });
  navigator.serviceWorker.ready.then((reg) => reg.active && reg.active.postMessage({ type: 'status' }));
}

async function startApp() {
  preloadWhistle();
  closeStaleSession();
  try {
    const loaded = await loadDrills();
    drills = loaded.drills;
    settings = loaded.settings;
    if (loaded.problems.length) console.warn('Drill file problems:', loaded.problems);
  } catch (e) {
    $('load-error').hidden = false;
    $('load-error').textContent = 'The drills could not be loaded. Ask a parent to check the iPad checklist.';
    console.error(e);
  }
  buildList();
  showVersion();
  if (!restoreDrill()) show('view-list');
}

startApp();
