/*
  Camera lab (parent-only test page): can body tracking see him and his
  feet from the stand?

  - Back camera, live. The picture is analysed on the iPad by MediaPipe
    Pose (vendor/mediapipe/) and a stick figure is drawn over it.
  - Nothing is recorded, saved or sent. The page also blocks any connection
    to anywhere but this app (see the Content-Security-Policy in camera.html).
  - The camera stops when you leave the page or tap Stop.

  The tracking files (about 17 MB) load the first time the lab is used and
  are then kept on the iPad, so it works offline afterwards.
*/

import { PoseLandmarker } from '../vendor/mediapipe/vision_bundle.mjs';

const $ = (id) => document.getElementById(id);
const WINDOW_MS = 5000;          // stats cover the last 5 seconds
const SEEN = 0.6;                // a point counts as seen above this visibility
// MediaPipe point numbers: his left side is odd, right side even.
const LEFT_FOOT = [27, 29, 31];  // ankle, heel, toes
const RIGHT_FOOT = [28, 30, 32];
const LEFT_COLOUR = '#f5a04a';
const RIGHT_COLOUR = '#5aa9e6';

let tracker = null;
let stream = null;
let running = false;
let lastVideoTime = -1;
let frames = [];                 // { t, person, left, right } for the last 5 s
// Touch counting (js/touch-counter.js). His left hip/ankle are 23/27, right 24/28.
const counters = { left: makeTouchCounter('normal'), right: makeTouchCounter('normal') };
const LEGS = { left: { hip: 23, ankle: 27, foot: LEFT_FOOT }, right: { hip: 24, ankle: 28, foot: RIGHT_FOOT } };

const video = $('lab-video');
const canvas = $('lab-overlay');
const ctx = canvas.getContext('2d');

function fileUrl(path) { return new URL('../vendor/mediapipe/' + path, import.meta.url).href; }

async function loadTracker() {
  const fileset = {
    wasmLoaderPath: fileUrl('vision_wasm_internal.js'),
    wasmBinaryPath: fileUrl('vision_wasm_internal.wasm')
  };
  const options = (delegate) => ({
    baseOptions: { modelAssetPath: fileUrl('pose_landmarker_lite.task'), delegate },
    runningMode: 'VIDEO',
    numPoses: 1
  });
  try {
    tracker = await PoseLandmarker.createFromOptions(fileset, options('GPU'));
    $('lab-engine').textContent = 'Tracking runs on the iPad\'s graphics chip.';
  } catch (e) {
    tracker = await PoseLandmarker.createFromOptions(fileset, options('CPU'));
    $('lab-engine').textContent = 'Tracking runs on the iPad\'s main chip (slower).';
  }
}

// Which camera: 'environment' (back, for drills) or 'user' (front, so you can
// see yourself on the screen while finding the right stand angle).
function facing() { return $('lab-camera').value; }

async function switchCamera() {
  showMarkStatus();
  stopSetupCheck();
  clearSetupRecent();
  showSetupButtons();
  if (running) { stop(); await start(); }
}

async function start() {
  $('lab-start').disabled = true;
  try {
    if (!tracker) {
      $('lab-loading').textContent = 'Loading the tracker (about 17 MB the first time, then it\'s kept on the iPad)…';
      await loadTracker();
    }
    $('lab-loading').textContent = 'Starting the camera…';
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: facing() }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false
    });
    video.srcObject = stream;
    $('lab').classList.toggle('front-camera', facing() === 'user');
    await video.play();
    $('lab-placeholder').hidden = true;
    $('lab-stop').hidden = false;
    running = true;
    frames = [];
    presence.reset();
    lastResult = '';
    resetCounts();
    requestAnimationFrame(loop);
  } catch (e) {
    $('lab-loading').textContent = 'Couldn\'t start: ' + (e.name === 'NotAllowedError'
      ? 'camera permission was refused. Allow it in Settings → Safari → Camera (or for the app), then try again.'
      : e.message);
    rememberError('Camera lab: ' + e.message);
  } finally {
    $('lab-start').disabled = false;
  }
}

function stop() {
  running = false;
  stopRecording();
  if (repCounter) toggleReps();
  stopCount();
  stopSetupCheck();
  clearSetupRecent();
  if (stream) stream.getTracks().forEach((t) => t.stop());
  stream = null;
  video.srcObject = null;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  $('lab-placeholder').hidden = false;
  $('lab-loading').textContent = '';
  $('lab-stop').hidden = true;
}

function seenShare(points, ids) {
  return ids.every((i) => points[i] && (points[i].visibility ?? 1) >= SEEN);
}

function loop() {
  if (!running) return;
  if (video.readyState >= 2 && video.currentTime !== lastVideoTime) {
    lastVideoTime = video.currentTime;
    const now = performance.now();
    const result = tracker.detectForVideo(video, now);
    const points = result.landmarks && result.landmarks[0];
    frames.push({ t: now, person: !!points, left: !!points && seenShare(points, LEFT_FOOT), right: !!points && seenShare(points, RIGHT_FOOT) });
    frames = frames.filter((f) => now - f.t <= WINDOW_MS);
    recordFrame(now, points);
    countTouches(now, points);
    watchPresence(now, points);
    watchSetup(now, points);
    watchSpots();
    draw(points);
    showStats(now);
  }
  requestAnimationFrame(loop);
}

/* ---------- Record numbers (js/recorder.js) ---------- */

const recorder = makeRecorder();
let recStart = null;             // lab counts when recording started, to report what the lab counted
let recText = '';

function recordFrame(now, points) {
  if (!recorder.on) return;
  recorder.add(now, points, video.videoWidth, video.videoHeight);
  const ms = recorder.elapsed(now);
  $('rec-state').textContent = 'Recording… ' + Math.floor(ms / 1000) + ' s (stops by itself at 30 s)';
  if (ms >= REC_MAX_MS) stopRecording();
}

function startRecording() {
  recText = '';
  $('rec-done').hidden = true;
  recStart = {
    left: counters.left.count, right: counters.right.count,
    trail: repCounter ? repCounter.trail.length : 0
  };
  recorder.start(performance.now());
  $('rec-go').textContent = 'Stop recording';
}

function stopRecording() {
  if (!recorder.on) return;
  recorder.stop();
  $('rec-go').textContent = 'Start recording';
  $('rec-state').textContent = 'Recorded ' + recorder.frames + ' frames. Fill in what he did, then Save as file.';
  $('rec-done').hidden = false;
  // What the lab itself counted during the recording, to compare.
  recStart.labLeft = counters.left.count - recStart.left;
  recStart.labRight = counters.right.count - recStart.right;
  recStart.labTrail = repCounter ? repCounter.trail.slice(recStart.trail).join(' ') : '';
}

async function recordingText() {
  let version = 'unknown';
  try { version = ((await caches.keys()).find((k) => k.startsWith('footwork-')) || '').replace('footwork-', '') || version; } catch (e) { /* ignore */ }
  const spots = {};
  Object.entries(spotsInPixels()).forEach(([n, p]) => { spots[n] = [Math.round(p.x), Math.round(p.y)]; });
  return recorder.text({
    date: new Date().toISOString().slice(0, 10),
    version,
    did: $('rec-did').value.trim(),
    camera: facing() === 'user' ? 'front' : 'back',
    size: [video.videoWidth, video.videoHeight],
    sensitivity: $('count-sensitivity').value,
    spots,
    repDrill: repCounter && repDrill ? repDrill.id : null,
    lab: { left: recStart.labLeft, right: recStart.labRight, trail: recStart.labTrail }
  });
}

async function copyRecording() {
  const text = await recordingText();
  try {
    await navigator.clipboard.writeText(text);
    $('rec-msg').textContent = 'Copied (' + Math.round(text.length / 1024) + ' KB). Saving as a file is easier for long recordings.';
  } catch (e) {
    $('rec-msg').textContent = 'Couldn\'t copy. Use Save as file instead.';
  }
}

// File name like "footwork-rec 2026-12-20 1432 4 left taps then 4 right.txt",
// so recordings are easy to tell apart. Only safe characters from "what he did".
function recordingFileName() {
  const d = new Date();
  const two = (n) => String(n).padStart(2, '0');
  const stamp = d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + ' ' + two(d.getHours()) + two(d.getMinutes());
  const did = $('rec-did').value.replace(/[^A-Za-z0-9 ,.-]/g, '').trim().slice(0, 40);
  return 'footwork-rec ' + stamp + (did ? ' ' + did : '') + '.txt';
}

// Opens the iPad's share sheet with the recording as a text file
// (AirDrop, Save to Files, ...). If there's no share sheet, saves the file
// to the device's downloads instead.
async function shareRecording() {
  const text = await recordingText();
  const name = recordingFileName();
  const file = new File([text], name, { type: 'text/plain' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      $('rec-msg').textContent = 'Shared "' + name + '". Attach that file in the chat with Claude.';
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;   // the parent closed the share sheet
      // Any other problem: save the file to downloads instead (below).
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  $('rec-msg').textContent = 'Saved "' + name + '" to downloads. Attach that file in the chat with Claude.';
}

/* ---------- Touch counting ---------- */

// Counting only happens between "Go" and "Stop count", so stepping onto
// the ball before, or off it after, isn't counted.
let counting = 'off';            // 'off' | 'countdown' | 'on'
let countdownTimer = null;
let atGo = { left: 0, right: 0 };   // counts when Go was said; shown counts start from here
let touches = [];                // { t, side } since Go, for balance and tempo (js/touch-stats.js)
let goT = 0, stopT = 0;          // when counting started and stopped
// For the after-the-drill count (js/touch-review.js): the tracker's numbers from
// "Go" to "Stop count", in memory only. Cleared at the next Start count.
let drillFrames = [];
let drillCut = false;                    // the drill ran past DRILL_MAX_FRAMES
const DRILL_MAX_FRAMES = 60 * 60 * 10;   // about 10 minutes at 60 frames a second

function countTouches(now, points) {
  // Where each foot is: its height in pixels (bigger = lower), or null if unseen.
  const px = (p) => [p.x * video.videoWidth, p.y * video.videoHeight];
  if (counting === 'on') {
    if (drillFrames.length < DRILL_MAX_FRAMES) drillFrames.push({ t: now, pts: points ? pixelPoints(points) : null });
    else drillCut = true;
  }
  const feet = {};
  ['left', 'right'].forEach((side) => {
    const leg = LEGS[side];
    feet[side] = points && seenShare(points, leg.foot.concat([leg.hip]))
      ? leg.foot.reduce((sum, i) => sum + px(points[i])[1], 0) / leg.foot.length
      : null;
  });
  ['left', 'right'].forEach((side) => {
    const leg = LEGS[side];
    if (feet[side] === null) { counters[side].lost(); return; }
    // Work in pixels so up-down and side-to-side are measured the same way.
    const [hx, hy] = px(points[leg.hip]), [ax, ay] = px(points[leg.ankle]);
    const legLength = Math.hypot(hx - ax, hy - ay);
    const other = side === 'left' ? 'right' : 'left';
    const [lx, ly] = px(points[LEGS.left.hip]), [rx, ry] = px(points[LEGS.right.hip]);
    const hip = { x: (lx + rx) / 2, y: (ly + ry) / 2 };   // to tell walking from tapping
    const touched = counters[side].update(now, feet[side], feet[other], legLength, hip);   // keeps "floor level" up to date
    if (touched && counting === 'on') touches.push({ t: now, side });
  });
  if (counting === 'on') showCounts(now);
}

// The points the after-the-drill count uses (hips to toes), in pixels, with
// how sure the tracker is (0–1): the same numbers "Record numbers" keeps.
function pixelPoints(points) {
  const out = {};
  REC_POINTS.forEach((i) => {
    const p = points[i];
    out[i] = { x: p.x * video.videoWidth, y: p.y * video.videoHeight, v: p.visibility ?? 1 };
  });
  return out;
}

// After Stop count: count the whole drill at once and show it next to the live count.
function showReview() {
  const r = reviewTouches(drillFrames);
  $('review-left').textContent = String(r.left);
  $('review-right').textContent = String(r.right);
  $('review-total').textContent = String(r.left + r.right);
  const unseen = Math.round(r.unseenMs / 1000);
  const notes = [];
  if (drillCut) notes.push('Only the first 10 minutes were counted.');
  if (unseen >= 2) notes.push('His feet couldn\'t be seen for ' + unseen + ' seconds of the drill, so both counts may be low.');
  $('review-note').textContent = notes.join(' ');
  drillFrames = [];
  drillCut = false;
}

function clearReview() {
  drillFrames = [];
  drillCut = false;
  ['review-left', 'review-right', 'review-total'].forEach((id) => { $(id).textContent = '–'; });
  $('review-note').textContent = '';
}

let lastTempoShown = 0;

function showCounts(now) {
  const left = counters.left.count - atGo.left, right = counters.right.count - atGo.right;
  $('count-left').textContent = String(left);
  $('count-right').textContent = String(right);
  $('count-total').textContent = String(left + right);
  if (now - lastTempoShown >= 500) { lastTempoShown = now; showTempo(now); }   // twice a second
}

function showTempo(endT) {
  const lines = touchStatsLines(touchStats(touches, goT, endT));
  $('tempo-balance').textContent = lines.balance;
  $('tempo-pace').textContent = lines.pace;
  $('tempo-rhythm').textContent = lines.rhythm;
  $('tempo-trend').textContent = lines.trend;
}

function clearTempo() {
  touches = [];
  ['tempo-balance', 'tempo-pace', 'tempo-rhythm', 'tempo-trend'].forEach((id) => { $(id).textContent = '–'; });
}

function startCount() {
  clearInterval(countdownTimer);
  ['count-left', 'count-right', 'count-total'].forEach((id) => { $(id).textContent = '0'; });
  clearTempo();
  clearReview();
  counting = 'countdown';
  let n = 3;
  $('count-go').textContent = 'Stop count';
  $('count-state').textContent = 'Counting starts in ' + n + '…';
  countdownTimer = setInterval(() => {
    n -= 1;
    if (n > 0) { $('count-state').textContent = 'Counting starts in ' + n + '…'; return; }
    clearInterval(countdownTimer);
    atGo = { left: counters.left.count, right: counters.right.count };
    goT = performance.now();
    counting = 'on';
    $('count-state').textContent = 'Go! Counting…';
  }, 1000);
}

function stopCount() {
  clearInterval(countdownTimer);
  const was = counting;
  counting = 'off';
  if (was === 'on') { stopT = performance.now(); showTempo(stopT); showReview(); }
  $('count-go').textContent = 'Start count';
  $('count-state').textContent = was === 'on' ? 'Stopped. Compare with your count.' : '';
}

function resetCounts() {
  stopCount();
  counters.left.reset();
  counters.right.reset();
  ['count-left', 'count-right', 'count-total'].forEach((id) => { $(id).textContent = '0'; });
  clearReview();
}

/* ---------- Auto start and stop (js/presence.js) ---------- */

// Where each mat spot is in the picture: { '1': { x, y, leg }, ... } as shares
// (0–1) of the picture's width/height. Saved on this iPad only.
// The two cameras see the mat differently, so each keeps its own marks.
const spotsKey = () => 'footwork.camSpots' + (facing() === 'user' ? '.front' : '');
const presence = makePresence();
let lastFeet = null;                    // latest { x, y, leg } in pixels, for "Mark spot 1"
let lastResult = '';

function loadSpots() {
  try { return JSON.parse(localStorage.getItem(spotsKey())) || {}; } catch (e) { return {}; }
}
function loadMark() { return loadSpots()['1'] || null; }

// Marked spots in pixels, for the spot tracker.
function spotsInPixels() {
  const out = {};
  if (!video.videoWidth) return out;
  Object.entries(loadSpots()).forEach(([n, p]) => { out[n] = { x: p.x * video.videoWidth, y: p.y * video.videoHeight }; });
  return out;
}

// Midpoint between his feet and his leg length, in pixels; null if a foot or hip is unseen.
function feetAndLeg(points) {
  if (!points) return null;
  const all = LEFT_FOOT.concat(RIGHT_FOOT, [23, 24]);
  if (!seenShare(points, all)) return null;
  const px = (i) => ({ x: points[i].x * video.videoWidth, y: points[i].y * video.videoHeight });
  const feet = LEFT_FOOT.concat(RIGHT_FOOT).map(px);
  const leg = (Math.hypot(px(23).x - px(27).x, px(23).y - px(27).y) + Math.hypot(px(24).x - px(28).x, px(24).y - px(28).y)) / 2;
  return {
    x: feet.reduce((a, p) => a + p.x, 0) / feet.length,
    y: feet.reduce((a, p) => a + p.y, 0) / feet.length,
    leg
  };
}

function markInPixels() {
  const m = loadMark();
  return m && video.videoWidth ? { x: m.x * video.videoWidth, y: m.y * video.videoHeight } : null;
}

function watchPresence(now, points) {
  lastFeet = feetAndLeg(points);
  presence.setMark(markInPixels());
  const event = presence.update(now, lastFeet ? { x: lastFeet.x, y: lastFeet.y } : null, lastFeet ? lastFeet.leg : 0);
  if (event === 'end') {
    lastResult = 'Last one: started, then ended after ' + clock(presence.endedAt - presence.startedAt) + ' (he left).';
  }
  document.querySelectorAll('.mark-buttons button').forEach((b) => { b.disabled = !lastFeet; });
  showPresence(now);
}

function clock(ms) {
  const sec = Math.max(0, Math.round(ms / 1000));
  return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
}

function showPresence(now) {
  const state = presence.state;
  let text;
  if (state === 'running') text = 'Started · ' + clock(now - presence.startedAt);
  else if (state === 'holding') text = 'He\'s in position. Starting when he\'s still…';
  else text = presence.mark ? 'Waiting: stand on 1 and keep still.' : 'Waiting: stand still anywhere in view.';
  $('auto-state').textContent = text;
  $('auto-state').classList.toggle('running', state === 'running');
  $('auto-last').textContent = lastResult;
}

function showMarkStatus() {
  const spots = loadSpots();
  const marked = Object.keys(spots).sort();
  document.querySelectorAll('.mark-buttons button').forEach((b) => {
    b.classList.toggle('marked', !!spots[b.dataset.spot]);
  });
  $('mark-status').textContent = !marked.length
    ? 'No spots marked: auto start works anywhere he stands still, and only stops when he\'s out of sight. Rep counting needs the spots marked.'
    : 'Marked: ' + marked.join(', ') + (marked.length < 6 ? '. Mark the rest for rep counting.' : '. Re-mark them if the stand moves.');
  $('mark-clear').hidden = !marked.length;
}

function markSpot(n) {
  if (!lastFeet) return;
  const spots = loadSpots();
  spots[n] = { x: lastFeet.x / video.videoWidth, y: lastFeet.y / video.videoHeight, leg: lastFeet.leg / video.videoHeight };
  localStorage.setItem(spotsKey(), JSON.stringify(spots));
  if (n === '1') { presence.reset(); lastResult = ''; }
  showMarkStatus();
}

function clearMarks() {
  localStorage.removeItem(spotsKey());
  presence.reset();
  lastResult = '';
  showMarkStatus();
}

// A dashed white ring and number on each marked spot: "on the spot" is inside it.
function drawMark() {
  if (!video.videoWidth) return;
  const box = videoBox();
  const scale = box.w / video.videoWidth;
  Object.entries(loadSpots()).forEach(([n, m]) => {
    const r = SPOT_TRACK.ENTER * (m.leg || 0.25) * video.videoHeight * scale;
    const x = box.x + m.x * box.w, y = box.y + m.y * box.h;
    const lit = (n === '1' && presence.state === 'running') || spotTracker.current === Number(n);
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.5, 0, 0, Math.PI * 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = lit ? '#ffffff' : 'rgba(255,255,255,0.55)';
    ctx.setLineDash([8, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillStyle = lit ? '#ffffff' : 'rgba(255,255,255,0.8)';
    ctx.textAlign = 'center';
    ctx.save();
    ctx.translate(x, y - r * 0.5 - 6);
    if (facing() === 'user') ctx.scale(-1, 1);   // the picture is mirrored; keep numbers readable
    ctx.fillText(n, 0, 0);
    ctx.restore();
  });
}

/* ---------- Setup check (js/setup-check.js) ---------- */

// The right setup for each camera, saved on this iPad only: where his hips
// and ankles were in the picture (numbers, no picture).
const setupKey = () => 'footwork.camSetup' + (facing() === 'user' ? '.front' : '');
let setupRecent = [];            // { t, pose } for the last second, to save from
const SETUP_MIN_FRAMES = 5;      // clear views needed in that second to save
let setupCheck = null;           // set while checking
let setupSaved = null;           // the saved setup being checked against

function loadSetup() {
  try {
    const saved = JSON.parse(localStorage.getItem(setupKey()));
    const pose = saved && saved.pose;
    const ok = pose && Number.isFinite(pose.aspect) &&
      ['hipL', 'hipR', 'ankleL', 'ankleR'].every((k) => pose[k] && Number.isFinite(pose[k].x) && Number.isFinite(pose[k].y));
    return ok ? saved : null;   // ignore anything broken
  } catch (e) { return null; }
}

function watchSetup(now, points) {
  const pose = setupPose(points, video.videoWidth / video.videoHeight, SEEN);
  setupRecent = setupRecent.filter((r) => now - r.t <= SETUP_SMOOTH_MS);
  if (pose && typeof pose === 'object') setupRecent.push({ t: now, pose });
  $('setup-save').disabled = setupRecent.length < SETUP_MIN_FRAMES;
  if (!setupCheck) return;
  if (shapeChanged(setupSaved)) {
    stopSetupCheck();
    $('setup-state').textContent = SHAPE_CHANGED;
    return;
  }
  const line = setupCheck.update(now, pose);
  if (line) sayNow(line);   // only the latest fix, never a queue of old ones
  showSetup();
  // Good: stop checking, so moving around the mat afterwards isn't "wrong".
  if (setupCheck.good) {
    setupCheck = null;
    setupSaved = null;
    $('setup-go').textContent = 'Check setup';
    $('setup-state').textContent = 'Setup\'s good: close to where it was saved. (If marked spots look off, mark them again.)';
  }
}

function saveSetup() {
  if (setupRecent.length < SETUP_MIN_FRAMES) {
    $('setup-state').textContent = 'Can\'t see his hips and feet clearly right now. Have him stand still on the start spot, then try again.';
    return;
  }
  const pose = setupMedianPose(setupRecent.map((r) => r.pose));
  // Side-on or squashed views can't be compared later (they'd divide by zero).
  const n = setupNumbers(pose);
  if (!(n.leg > 0.05 && n.width > 0.1)) {
    $('setup-state').textContent = 'Can\'t save this view: have him stand facing the iPad, with his whole body in the picture, then try again.';
    return;
  }
  stopSetupCheck();   // a check running against the old setup would be wrong now
  try {
    localStorage.setItem(setupKey(), JSON.stringify({ pose, savedAt: Date.now() }));
  } catch (e) {
    $('setup-state').textContent = 'Couldn\'t save on this iPad (storage full or blocked).';
    return;
  }
  $('setup-state').textContent = 'Saved. Next time the stand has moved, tap Check setup.';
  showSetupButtons();
}

function toggleSetupCheck() {
  if (setupCheck) { stopSetupCheck(); return; }
  const saved = loadSetup();
  if (!saved) return;
  if (!running || !video.videoWidth) {
    $('setup-state').textContent = 'Start the camera first, then tap Check setup.';
    return;
  }
  if (shapeChanged(saved)) {
    $('setup-state').textContent = SHAPE_CHANGED;
    return;
  }
  // The fixes need the recorded voice (the built-in one can't start outside a tap on iOS).
  if (!clipUrls[SETUP_LINES.good]) {
    $('setup-state').textContent = 'The voice is still loading. Tap Check setup again in a moment.';
    return;
  }
  // Counters talk too; stop them so the fixes aren't cut off or cutting them off.
  stopCount();
  if (repCounter) toggleReps();
  unlockVoice();   // must happen during the tap, so the fixes can be heard
  setupSaved = saved;
  setupCheck = makeSetupCheck(saved.pose);
  $('setup-go').textContent = 'Stop checking';
  $('setup-detail').hidden = false;
  $('setup-state').textContent = 'Checking: he stands on the start spot, facing the iPad.';
}

// A different picture shape (the iPad turned, or the camera picked another
// size) can't be compared fairly, so ask for a fresh save instead of giving wrong fixes.
const SHAPE_CHANGED = 'The camera\'s picture shape has changed since the setup was saved. Set the stand up right and tap Save setup again.';
function shapeChanged(saved) {
  return Math.abs(saved.pose.aspect / (video.videoWidth / video.videoHeight) - 1) > 0.02;
}

function stopSetupCheck() {
  if (setupCheck) stopSpeaking();   // don't finish a fix after checking has stopped
  setupCheck = null;
  setupSaved = null;
  $('setup-go').textContent = 'Check setup';
  $('setup-state').textContent = '';
  $('setup-detail').hidden = true;
}

// Forget the last second of poses (camera stopped or switched), so Save
// setup can't store a pose from the other camera.
function clearSetupRecent() {
  setupRecent = [];
  $('setup-save').disabled = true;
}

function forgetSetup() {
  stopSetupCheck();
  localStorage.removeItem(setupKey());
  showSetupButtons();
}

// How far off each check is, and whether that's close enough.
function showSetup() {
  const off = setupCheck.off;
  const tol = (k) => SETUP_TOLERANCE[k] * setupCheck.slack;   // the same room the check is using
  const fix = setupCheck.fix;
  $('setup-state').textContent = fix ? 'To fix: ' + SETUP_LINES[fix] : 'Looks right. Hold still…';
  const show = (id, ok, text) => { $(id).textContent = (ok ? '✓ ' : '✗ ') + text; };
  if (!off) { ['setup-distance', 'setup-across', 'setup-tilt', 'setup-facing'].forEach((id) => { $(id).textContent = '–'; }); return; }
  const pct = (v) => Math.round(Math.abs(v) * 100) + '%';
  show('setup-distance', Math.abs(off.distance) <= tol('distance'),
    off.distance >= 0 ? pct(off.distance) + ' bigger (closer)' : pct(off.distance) + ' smaller (further)');
  show('setup-across', Math.abs(off.across) <= tol('across'), Math.abs(off.across).toFixed(2) + ' leg lengths off');
  show('setup-tilt', Math.abs(off.tilt) <= tol('tilt'), Math.abs(off.tilt).toFixed(2) + ' leg lengths ' + (off.tilt >= 0 ? 'lower' : 'higher'));
  show('setup-facing', off.facing <= tol('facing'), off.facing > 0 ? pct(off.facing) + ' narrower' : 'straight on');
}

function showSetupButtons() {
  const saved = loadSetup();
  $('setup-go').disabled = !saved;
  $('setup-forget').hidden = !saved;
  $('setup-saved').textContent = saved
    ? 'Right setup saved ' + new Date(saved.savedAt).toLocaleDateString() + ' (this camera).'
    : 'No setup saved yet for this camera.';
}

// While checking: a faint dashed outline of where his hips and ankles should be.
function drawSetupOutline() {
  if (!setupCheck || !setupSaved || !video.videoWidth) return;
  const saved = setupSaved;
  const box = videoBox();
  const at = (p) => [box.x + p.x * box.w, box.y + p.y * box.h];
  const { hipL, hipR, ankleL, ankleR } = saved.pose;
  ctx.setLineDash([10, 8]);
  ctx.lineWidth = 4;
  ctx.strokeStyle = setupCheck.fix ? 'rgba(255,255,255,0.7)' : 'rgba(120,230,140,0.9)';
  [[hipL, hipR], [hipL, ankleL], [hipR, ankleR]].forEach(([a, b]) => {
    const [x1, y1] = at(a), [x2, y2] = at(b);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  });
  [ankleL, ankleR].forEach((p) => {
    const [x, y] = at(p);
    ctx.beginPath(); ctx.arc(x, y, 14, 0, Math.PI * 2); ctx.stroke();
  });
  ctx.setLineDash([]);
}

/* ---------- Rep counting (js/reps.js) ---------- */

const spotTracker = makeSpotTracker();
let repDrills = [];              // drills with a route he travels
let repCounter = null;           // set while counting reps
let repDrill = null;

async function loadRepDrills() {
  try {
    const data = await (await fetch('drills.json')).json();
    repDrills = data.drills.filter((d) => countableRoutes(d));
  } catch (e) { repDrills = []; }
  $('rep-drill').innerHTML = repDrills.map((d) => '<option value="' + d.id + '">' + d.name + '</option>').join('');
  showRoute();
}

function showRoute() {
  repDrill = repDrills.find((d) => d.id === $('rep-drill').value) || null;
  $('rep-route').textContent = repDrill
    ? 'One rep = ' + countableRoutes(repDrill).map((r) => r.join(' → ')).join('  or  ')
    : '';
}

function watchSpots() {
  spotTracker.setSpots(spotsInPixels());
  const arrived = spotTracker.update(lastFeet ? { x: lastFeet.x, y: lastFeet.y } : null, lastFeet ? lastFeet.leg : 0);
  $('rep-spot').textContent = spotTracker.current === null ? '–' : String(spotTracker.current);
  if (arrived !== null && repCounter) {
    repCounter.visit(arrived);
    $('rep-count').textContent = String(repCounter.reps);
    $('rep-trail').textContent = repCounter.trail.slice(-14).join(' ');
  }
}

function toggleReps() {
  if (repCounter) {
    repCounter = null;
    $('rep-go').textContent = 'Start reps';
    $('rep-drill').disabled = false;
    return;
  }
  if (!repDrill) return;
  repCounter = makeRepCounter(countableRoutes(repDrill));
  if (spotTracker.current !== null) repCounter.visit(spotTracker.current);   // he usually starts on 1
  $('rep-count').textContent = '0';
  $('rep-trail').textContent = repCounter.trail.join(' ') || '–';
  $('rep-go').textContent = 'Stop reps';
  $('rep-drill').disabled = true;
}

/* ---------- Drawing ---------- */

// Where the video actually sits inside its box (it keeps its shape).
function videoBox() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const scale = Math.min(w / video.videoWidth, h / video.videoHeight);
  const vw = video.videoWidth * scale, vh = video.videoHeight * scale;
  return { x: (w - vw) / 2, y: (h - vh) / 2, w: vw, h: vh };
}

function draw(points) {
  const ratio = window.devicePixelRatio || 1;
  if (canvas.width !== canvas.clientWidth * ratio) {
    canvas.width = canvas.clientWidth * ratio;
    canvas.height = canvas.clientHeight * ratio;
  }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
  drawMark();
  drawSetupOutline();
  if (!points) return;
  const box = videoBox();
  const at = (p) => [box.x + p.x * box.w, box.y + p.y * box.h];
  const seen = (p) => (p.visibility ?? 1) >= SEEN;

  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  PoseLandmarker.POSE_CONNECTIONS.forEach(({ start, end }) => {
    const a = points[start], b = points[end];
    if (!a || !b || !seen(a) || !seen(b) || start < 11 || end < 11) return;   // skip the face
    const [x1, y1] = at(a), [x2, y2] = at(b);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  });
  [[LEFT_FOOT, LEFT_COLOUR], [RIGHT_FOOT, RIGHT_COLOUR]].forEach(([ids, colour]) => {
    ids.forEach((i) => {
      const p = points[i];
      if (!p) return;
      const [x, y] = at(p);
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.fillStyle = seen(p) ? colour : 'rgba(255,255,255,0.25)';
      ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#000000'; ctx.stroke();
    });
  });
}

/* ---------- Numbers ---------- */

let lastShown = 0;

function percent(key) {
  if (!frames.length) return 0;
  return Math.round(100 * frames.filter((f) => f[key]).length / frames.length);
}

function showStats(now) {
  if (now - lastShown < 500) return;   // update twice a second
  lastShown = now;
  const span = frames.length > 1 ? (frames[frames.length - 1].t - frames[0].t) / 1000 : 0;
  const fps = span > 0 ? Math.round((frames.length - 1) / span) : 0;
  const person = percent('person'), left = percent('left'), right = percent('right');
  $('stat-person').textContent = person + '%';
  $('stat-left').textContent = left + '%';
  $('stat-right').textContent = right + '%';
  $('stat-fps').textContent = String(fps);
  let verdict;
  if (person < 50) verdict = 'Can\'t see him well. Check he\'s in the picture, the lighting, and the stand angle.';
  else if (Math.min(left, right) >= 80 && fps >= 15) verdict = 'Good: both feet tracked most of the time.';
  else if (Math.min(left, right) >= 80) verdict = 'Feet tracked well, but checks are slow (' + fps + ' a second). Touch counting needs about 15 or more.';
  else if (Math.min(left, right) >= 50) verdict = 'Partly: feet are lost some of the time. Try tilting the stand down, or more light.';
  else verdict = 'Feet are mostly lost. The camera may not see the floor well from here.';
  $('lab-verdict').textContent = verdict;
}

/* ---------- Start ---------- */

$('lab-start').addEventListener('click', start);
$('lab-stop').addEventListener('click', stop);
$('lab-camera').addEventListener('change', switchCamera);
$('rec-go').addEventListener('click', () => { if (recorder.on) stopRecording(); else startRecording(); });
$('rec-copy').addEventListener('click', copyRecording);
$('rec-share').addEventListener('click', shareRecording);
document.querySelectorAll('.mark-buttons button').forEach((b) => b.addEventListener('click', () => markSpot(b.dataset.spot)));
$('mark-clear').addEventListener('click', clearMarks);
$('setup-save').addEventListener('click', saveSetup);
$('setup-go').addEventListener('click', toggleSetupCheck);
$('setup-forget').addEventListener('click', forgetSetup);
showSetupButtons();
$('rep-drill').addEventListener('change', showRoute);
$('rep-go').addEventListener('click', toggleReps);
loadRepDrills();
showMarkStatus();
$('count-go').addEventListener('click', () => { if (counting === 'off') startCount(); else stopCount(); });
$('count-sensitivity').addEventListener('change', (e) => {
  counters.left.setSensitivity(e.target.value);
  counters.right.setSensitivity(e.target.value);
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') stop(); });
window.addEventListener('pagehide', stop);

parentGate(() => { $('lab').hidden = false; });
