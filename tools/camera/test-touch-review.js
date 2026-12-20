/*
  Tests for js/touch-review.js (the after-the-drill count) using made-up
  (simulated) movement, so it can be checked without a camera or a recording.

  Usage:  node tools/camera/test-touch-review.js
  Prints PASS/FAIL per case. Exits with an error if any case fails.
  Run it after any change to js/touch-review.js, along with score.js on
  the real recordings.

  The "out and back" cases copy what the Dec 20 recordings showed: each tap
  is a big lift (foot goes out) and a smaller one about half a second later
  (foot comes back), and his body rises a little with every tap, so the
  other foot seems to lift too.
*/
const fs = require('fs'), vm = require('vm'), path = require('path');
const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../js/touch-review.js'), 'utf8') + ';this.review=reviewTouches;', ctx);

// Repeatable "random" noise, so every run gives the same result.
let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const LEG = 300;

// One frame in the same shape as a recording: hips at hipX/hipY, his left
// foot on the right of the picture (he faces the camera). y: bigger = lower.
function frame(t, yL, yR, hipX = 300, hipY = 300, v = 1) {
  const pts = {};
  pts[23] = { x: hipX + 35, y: hipY, v }; pts[24] = { x: hipX - 35, y: hipY, v };
  pts[25] = { x: hipX + 35, y: hipY + 150, v }; pts[26] = { x: hipX - 35, y: hipY + 150, v };
  [27, 29, 31].forEach((i) => { pts[i] = { x: hipX + 35, y: yL, v }; });
  [28, 30, 32].forEach((i) => { pts[i] = { x: hipX - 35, y: yR, v }; });
  return { t, pts };
}

// A smooth bump: 0 → 1 → 0 over `len` ms, starting at `start`.
const bump = (t, start, len) => (t >= start && t < start + len ? Math.sin(Math.PI * (t - start) / len) : 0);

// Alternating taps, left first. period: time for one tap.
// outBack: each tap also has a smaller "coming back" lift 0.5 s later.
// body: how much the other foot seems to rise with each tap (share of the tap).
// tilt: the left foot rests this many pixels higher in the picture (camera angle).
function alternating({ taps = 6, period = 1100, outBack = true, body = 0.5, tilt = 0, noise = 3, fps = 50 }) {
  seed = 11;
  const frames = [];
  const total = taps * 2 * period + 1000;
  for (let t = 0; t < total; t += 1000 / fps) {
    let liftL = 0, liftR = 0;
    for (let k = 0; k < taps * 2; k++) {
      const start = 500 + k * period;
      const main = 0.25 * bump(t, start, 300);
      const back = outBack ? 0.15 * bump(t, start + 500, 250) : 0;
      if (k % 2 === 0) { liftL += main + back; liftR += body * (main + back); }
      else { liftR += main + back; liftL += body * (main + back); }
    }
    frames.push(frame(t, 600 - tilt - LEG * liftL + (rnd() - 0.5) * 2 * noise, 600 - LEG * liftR + (rnd() - 0.5) * 2 * noise));
  }
  return frames;
}

// One foot tapping, the other still.
function oneFoot({ taps = 10, period = 1000 }) {
  seed = 13;
  const frames = [];
  for (let t = 0; t < taps * period + 1000; t += 20) {
    let lift = 0;
    for (let k = 0; k < taps; k++) lift += 0.22 * bump(t, 500 + k * period, 300);
    frames.push(frame(t, 600 - LEG * lift + (rnd() - 0.5) * 6, 600 + (rnd() - 0.5) * 6));
  }
  return frames;
}

// Small hops: both feet leave the floor together.
function hops() {
  seed = 15;
  const frames = [];
  for (let t = 0; t < 8000; t += 20) {
    let lift = 0;
    for (let k = 0; k < 8; k++) lift += 0.15 * bump(t, 500 + k * 900, 350);
    frames.push(frame(t, 600 - LEG * lift + (rnd() - 0.5) * 6, 600 - LEG * lift + (rnd() - 0.5) * 6));
  }
  return frames;
}

// Standing still: just tracker jitter.
function standing(noise) {
  seed = 17;
  const frames = [];
  for (let t = 0; t < 8000; t += 20) frames.push(frame(t, 600 + (rnd() - 0.5) * 2 * noise, 600 + (rnd() - 0.5) * 2 * noise));
  return frames;
}

// Walking across the picture: feet take turns lifting, hips keep moving.
function walking() {
  seed = 19;
  const frames = [];
  for (let t = 0; t < 6000; t += 20) {
    let liftL = 0, liftR = 0;
    for (let k = 0; k < 10; k++) {
      const b = 0.18 * bump(t, k * 600, 350);
      if (k % 2) liftR += b; else liftL += b;
    }
    frames.push(frame(t, 600 - LEG * liftL + (rnd() - 0.5) * 6, 600 - LEG * liftR + (rnd() - 0.5) * 6, 100 + t * 0.4));
  }
  return frames;
}

// Taps, but his feet can't be seen for 2 seconds in the middle.
function hidden() {
  const frames = alternating({ taps: 3 });
  return frames.map((f) => (f.t > 2000 && f.t <= 4000 ? { t: f.t, pts: null } : f));
}

const count = (frames) => { const r = ctx.review(frames); return [r.left, r.right]; };

const cases = [
  ['alternating, out and back, body rises with each tap', () => count(alternating({})), [6, 6]],
  ['same, camera angled (left foot rests 25 px higher)', () => count(alternating({ tilt: 25 })), [6, 6]],
  ['same, body rises a lot (0.7 of the tap)', () => count(alternating({ body: 0.7 })), [6, 6]],
  ['same, noisy (±8 px)', () => count(alternating({ noise: 8 })), [6, 6]],
  ['same, 15 fps', () => count(alternating({ fps: 15 })), [6, 6]],
  ['alternating, plain taps (no out and back)', () => count(alternating({ outBack: false })), [6, 6]],
  ['fast alternating taps (0.35 s), 10 each', () => count(alternating({ taps: 10, period: 350, outBack: false })), [10, 10]],
  ['fast alternating taps (0.27 s), noisy ±8 px', () => count(alternating({ taps: 10, period: 270, outBack: false, noise: 8 })), [10, 10]],
  ['very fast alternating taps (0.25 s)', () => count(alternating({ taps: 10, period: 250, outBack: false })), [10, 10]],
  ['one foot only, 1 s apart', () => count(oneFoot({})), [10, 0]],
  ['hops (both feet together) are not taps', () => count(hops()), [0, 0]],
  ['standing still, noise ±6', () => count(standing(6)), [0, 0]],
  ['standing still, noise ±10', () => count(standing(10)), [0, 0]],
  ['walking across, steps are not taps', () => count(walking()), [0, 0]],
  ['feet hidden for 2 s: reports it', () => { const r = ctx.review(hidden()); return [Math.round(r.unseenMs / 100) / 10]; }, [2]],
];

let ok = true;
for (const [name, run, want] of cases) {
  const got = run();
  const pass = got.join() === want.join();
  if (!pass) ok = false;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + ': ' + got.join('/') + ' (want ' + want.join('/') + ')');
}
process.exit(ok ? 0 : 1);
