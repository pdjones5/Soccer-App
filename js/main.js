/*
  The main app: drill list → drill intro → drill → wrap-up → session done.
  Or: drill list → today's routine → drills with rests between → wrap-up.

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
// While a routine runs: { drillIds: [...], index: which drill now, firstSide: his weaker foot }
let routine = null;
let justDone = [];   // drills just finished, for "Add my count"

const ROUTINE_START_LINE = 'Here\'s today\'s routine.';
const ROUTINE_END_LINE = 'That\'s the routine.';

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
  logEvent('session_end', { durationMs: Math.max(0, end - session.startedAt) }, Math.max(end, session.startedAt));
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
    const inGroup = drills.filter((d) => group.match(d) && d.id !== settings.warmUpDrillId)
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
  const picture = matDiagram(drill);
  $('intro-diagram').replaceChildren(picture);
  $('intro-diagram-caption').textContent = diagramCaption(drill);
  $('intro-diagram-steps').replaceChildren(...diagramSteps(drill).map((text) => {
    const li = document.createElement('li');
    li.textContent = text;
    return li;
  }));
  $('intro-replay').hidden = !picture.replay;
  $('intro-replay').onclick = picture.replay;
  show('view-intro');
  if (picture.replay) setTimeout(picture.replay, 400);   // plays once; "Show again" replays it
}

/* ================================================================
   Today's routine (preview)
   ================================================================ */

function todaysRoutine() { return buildRoutine(drills, settings, new Date(), getProfile().routineLevel); }

function routineList() {
  const r = todaysRoutine();
  return ($('routine-warmup').checked && r.warmUp ? [r.warmUp] : []).concat(r.drills);
}

function drawRoutinePreview() {
  const r = todaysRoutine();
  const weaker = getProfile().weakerFoot;
  $('routine-warmup').parentElement.hidden = !r.warmUp;
  if (r.warmUp) $('routine-warmup-name').textContent = r.warmUp.name + ' (' + durationLabel(r.warmUp) + ')';
  const list = $('routine-list');
  list.innerHTML = '';
  r.drills.forEach((d) => {
    const li = document.createElement('li');
    li.textContent = d.name + ' ';
    const foot = document.createElement('span');
    foot.className = 'foot';
    foot.textContent = '· ' + footModeLabel(d) + ', ' + durationLabel(d);
    li.appendChild(foot);
    list.appendChild(li);
  });
  $('routine-tags').textContent = 'About ' + routineMinutes(routineList(), settings) + ' min · a short rest between drills';
  $('routine-note').textContent = 'One-foot drills start with your ' + weaker + ' foot.';
}

function openRoutine() {
  drawRoutinePreview();
  show('view-routine');
}

// Options for the drill runner, for the drill the routine is on now.
function routineOptions(drill) {
  return {
    firstSide: isOneFoot(drill) ? routine.firstSide : undefined,
    rest: routine.index > 0
  };
}

function startRoutine() {
  // All of this must happen during the tap, so the iPad lets it make sound.
  unlockVoice();
  if (settings.whistle) unlockSound();
  const list = routineList();
  if (!list.length) return;
  routine = { drillIds: list.map((d) => d.id), index: 0, firstSide: getProfile().weakerFoot };
  justDone = [];
  // His name (built-in voice), then "Here's today's routine.", then the first drill.
  const before = sayName().then(() => speak(ROUTINE_START_LINE)).catch(() => {});
  runDrill(list[0], before);
}

/* ================================================================
   3. Running a drill
   ================================================================ */

function startDrill() {
  unlockVoice();                          // must happen during the tap, so later cues can play
  if (settings.whistle) unlockSound();
  routine = null;
  justDone = [];
  runDrill(currentDrill);
}

// Start one drill (on its own, or the routine's current drill).
function runDrill(drill, before) {
  currentDrill = drill;
  touchSession(drill.name);
  logEvent('drill_start', { drillId: drill.id, footMode: drill.footMode, inRoutine: routine ? true : undefined });
  const options = routine ? routineOptions(drill) : {};
  options.before = before;
  runner = new DrillRunner(drill, settings, drawRun, finishDrill, options);
  drawRunTitle();
  show('view-run');
  keepScreenOn();
  runner.start();
  drawRun();
}

function drawRunTitle() {
  // "2 of 6" in a routine (the warm-up isn't counted).
  let where = '';
  if (routine && currentDrill.id !== settings.warmUpDrillId) {
    const main = routine.drillIds.filter((id) => id !== settings.warmUpDrillId);
    where = ' · ' + (main.indexOf(currentDrill.id) + 1) + ' of ' + main.length;
  }
  $('run-drill').textContent = currentDrill.name + where;
  $('run-skip').hidden = !routine || routine.index >= routine.drillIds.length - 1;
  $('run-end').textContent = routine ? 'End routine' : 'End drill';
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
  } else if (v.resting && !v.paused) {
    phase = 'Rest · next up';
    big = v.remainingMs > 0 ? String(Math.ceil(v.remainingMs / 1000)) : '';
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
    $('paused-where').textContent = (v.resting ? 'Rest before ' : '') + currentDrill.name + ' · ' + v.sideName +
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
  snap.routine = routine;
  try { localStorage.setItem(ACTIVE_KEY, JSON.stringify(snap)); } catch (e) { /* storage full: carry on without saving */ }
  touchSession();
}

function finishDrill() {
  localStorage.removeItem(ACTIVE_KEY);
  const reps = runner.totalReps();
  logEvent('drill_complete', {
    drillId: currentDrill.id,
    footMode: currentDrill.footMode,
    durationMs: Math.round(runner.activeMs),
    reps: reps || undefined
  });
  touchSession();
  if (currentDrill.id !== settings.warmUpDrillId) justDone.push(currentDrill);
  const doneSaid = runner.doneSaid;
  runner = null;

  if (routine && nextRoutineDrill()) return;   // on to the rest before the next drill
  letScreenSleep();
  if (routine) {
    // "Done." then his name (built-in voice), then "That's the routine."
    Promise.resolve(doneSaid).then(sayName).then(() => speak(ROUTINE_END_LINE)).catch(() => {});
    showWrap('Today\'s routine: done.', justDone.length + ' drills done.');
    routine = null;
    return;
  }
  showWrap(currentDrill.name + ': done.', isOneFoot(currentDrill)
    ? 'Right and left, ' + durationLabel(currentDrill).replace(' each foot', '') + ' each.'
    : durationLabel(currentDrill) + ', both feet.');
}

// Routine: start the next drill (with a rest first). False if there are none left.
function nextRoutineDrill() {
  while (routine.index < routine.drillIds.length - 1) {
    routine.index += 1;
    const next = drills.find((d) => d.id === routine.drillIds[routine.index]);
    if (next) { runDrill(next); return true; }
  }
  return false;
}

// ts: when it stopped (default now).
function abandonDrill(ts) {
  runner.stop();
  localStorage.removeItem(ACTIVE_KEY);
  logEvent('drill_abandon', {
    drillId: currentDrill.id,
    footMode: currentDrill.footMode,
    durationMs: Math.round(runner.activeMs),
    reps: runner.totalReps() || undefined
  }, ts);
  if (!ts) touchSession();
  runner = null;
}

function endDrillEarly() {
  if (!runner) return;
  abandonDrill();
  letScreenSleep();
  if (routine) {
    routine = null;
    showWrap('Routine stopped.', 'That\'s fine. Pick it up again whenever you like.');
    return;
  }
  showWrap(currentDrill.name + ': stopped.', 'That\'s fine. Pick it up again whenever you like.');
}

// Routine only: skip the rest of this drill and go to the next one.
function skipDrill() {
  if (!runner || !routine) return;
  abandonDrill();
  if (!nextRoutineDrill()) endDrillEarly();
}

function showWrap(title, detail) {
  $('wrap-title').textContent = title;
  $('wrap-detail').textContent = detail;
  $('wrap-count').hidden = justDone.length === 0;
  $('wrap-count-note').hidden = true;
  show('view-wrap');
}

/* ================================================================
   4b. Add my count (optional) and My bests
   ================================================================ */

const SIDE_WORDS = { right: 'Right foot', left: 'Left foot', both: '' };

function openCounts() {
  const rows = $('count-rows');
  rows.innerHTML = '';
  justDone.forEach((drill, i) => {
    const row = document.createElement('div');
    row.className = 'count-row';
    const h2 = document.createElement('h2');
    h2.textContent = drill.name + ' · ' + drill.metric;
    row.appendChild(h2);
    const inputs = document.createElement('div');
    inputs.className = 'count-inputs';
    countSides(drill).forEach((side) => {
      const label = document.createElement('label');
      if (SIDE_WORDS[side]) label.append(SIDE_WORDS[side] + ' ');
      const input = document.createElement('input');
      input.type = 'number';
      input.inputMode = 'numeric';
      input.min = '0';
      input.max = '999';
      input.dataset.index = i;
      input.dataset.side = side;
      label.appendChild(input);
      inputs.appendChild(label);
    });
    row.appendChild(inputs);
    rows.appendChild(row);
  });
  show('view-count');
}

function saveCounts() {
  const bests = [];
  let saved = 0;
  $('count-rows').querySelectorAll('input').forEach((input) => {
    const count = Math.round(Number(input.value));
    if (input.value === '' || !(count > 0) || count > 999) return;
    const drill = justDone[Number(input.dataset.index)];
    saved += 1;
    if (addCount(drill, input.dataset.side, count)) {
      bests.push(drill.name + (SIDE_WORDS[input.dataset.side] ? ', ' + SIDE_WORDS[input.dataset.side].toLowerCase() : '') +
        ': ' + count + ' ' + drill.metric);
    }
  });
  const note = $('wrap-count-note');
  note.textContent = !saved ? 'Nothing saved.'
    : 'Saved.' + (bests.length ? ' New best: ' + bests.join('. ') + '.' : '');
  note.hidden = false;
  $('wrap-count').hidden = saved > 0;
  show('view-wrap');
}

function openBests() {
  const list = $('bests-list');
  list.innerHTML = '';
  drills.forEach((drill) => {
    const parts = countSides(drill)
      .map((side) => ({ side, best: bestCount(drill.id, side) }))
      .filter((b) => b.best !== null)
      .map((b) => (SIDE_WORDS[b.side] ? SIDE_WORDS[b.side] + ' ' : '') + b.best);
    if (!parts.length) return;
    const row = document.createElement('div');
    row.className = 'count-row';
    const h2 = document.createElement('h2');
    h2.textContent = drill.name;
    const p = document.createElement('p');
    p.className = 'best-line';
    p.textContent = parts.join(' · ') + ' ' + drill.metric;
    row.append(h2, p);
    list.appendChild(row);
  });
  if (!list.children.length) {
    const p = document.createElement('p');
    p.className = 'safety';
    p.textContent = 'Nothing here yet. After a drill, you can add your count if you counted.';
    list.appendChild(p);
  }
  show('view-bests');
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
  syncNow().catch(() => {});   // send the session to the parent's account (if sync is on); quietly retried later if offline
}

/* ================================================================
   Leaving and coming back
   ================================================================ */

let hiddenAt = null;

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    hiddenAt = Date.now();
    if (runner) {
      runner.pause();        // he taps Resume when he's back and ready
      saveProgress(true);
    }
    return;
  }
  const awayMs = hiddenAt ? Date.now() - hiddenAt : 0;
  const leftAt = hiddenAt;
  hiddenAt = null;
  if (awayMs > SESSION_TIMEOUT_MS) { cameBackLater(leftAt); return; }
  if (runner && !runner.finished) keepScreenOn();   // iPadOS drops this while the app is hidden
});

// Back after more than 30 minutes with the app still open: that drill and
// session are over. Close them as of when he left, and start fresh at the list.
function cameBackLater(leftAt) {
  try {
    if (runner) {
      abandonDrill(leftAt);
      routine = null;
      letScreenSleep();
    }
    closeStaleSession();
  } catch (e) {
    rememberError('Coming back later: ' + e.message);
  }
  show('view-list');
  syncNow().catch(() => {});
}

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
  routine = saved.routine || null;
  justDone = [];
  runner = new DrillRunner(drill, settings, drawRun, finishDrill, routine ? routineOptions(drill) : {});
  runner.restore(saved);
  drawRunTitle();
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
$('run-skip').addEventListener('click', skipDrill);
$('open-routine').addEventListener('click', openRoutine);
$('routine-back').addEventListener('click', () => show('view-list'));
$('routine-start').addEventListener('click', startRoutine);
$('routine-warmup').addEventListener('change', drawRoutinePreview);
$('wrap-count').addEventListener('click', openCounts);
$('count-back').addEventListener('click', () => show('view-wrap'));
$('count-save').addEventListener('click', saveCounts);
$('open-bests').addEventListener('click', openBests);
$('bests-back').addEventListener('click', () => show('view-list'));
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
  if (drills.length) $('routine-meta').textContent = 'About ' + routineMinutes(routineList(), settings) + ' min · one foot and both feet';
  showVersion();
  if (!restoreDrill()) show('view-list');
  syncNow().catch(() => {});   // anything not sent yet (if sync is on)
}

startApp();
