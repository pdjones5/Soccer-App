/*
  Tests for js/touch-counter.js using made-up (simulated) foot movement,
  so the counter can be checked without a camera or a recording.

  Usage:  node tools/camera/test-touch-counter.js
  Prints PASS/FAIL per case. Exits with an error if any case fails.
  Run it after any change to js/touch-counter.js, along with replay.js on
  the real recordings.
*/
const fs = require('fs'), vm = require('vm'), path = require('path');
const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../js/touch-counter.js'), 'utf8') + ';this.make=makeTouchCounter;', ctx);

// Repeatable "random" noise, so every run gives the same result.
let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// One foot tapping while the other stays still. y is pixels down the picture.
function oneFoot({ fps = 60, taps = 10, period = 800, liftFrac = 0.2, noise = 2, sens = 'normal', hold = 0, leg = 300 }) {
  seed = 1;
  const c = ctx.make(sens);
  const total = taps * period + 1000 + (hold ? 2000 + hold + 1000 : 0);
  for (let t = 0; t < total; t += 1000 / fps) {
    let y = 600;
    const k = Math.floor(t / period), ph = (t % period) / period;
    if (k < taps && ph < 0.4) y -= leg * liftFrac * Math.sin(Math.PI * ph / 0.4);
    if (hold && t > 2000 && t < 2000 + hold) y = 600 - leg * liftFrac;
    y += (rnd() - 0.5) * 2 * noise;
    c.update(t, y, 600 + (rnd() - 0.5) * 2 * noise, leg + (rnd() - 0.5) * 6);
  }
  return [c.count];
}

// Alternating toe taps with a small hop at each switch (both feet rise).
// lead: a second of standing still first (as after the 3-second countdown).
// shift: his weight swinging side to side over the standing foot (x leg length).
function hopping({ lead = 0, shift = 0, period = 500 }) {
  seed = 3;
  const leg = 300, taps = 10;
  const L = ctx.make('normal'), R = ctx.make('normal');
  for (let t = 0; t < taps * 2 * period + 1000 + lead; t += 1000 / 60) {
    const tt = t - lead;
    const k = tt < 0 ? Infinity : Math.floor(tt / period), ph = (((tt % period) + period) % period) / period;
    let yR = 600, yL = 600;
    if (k < taps * 2) {
      const lift = leg * 0.2 * Math.sin(Math.PI * Math.min(ph / 0.6, 1));
      if (k % 2 === 0) yR -= lift; else yL -= lift;
      const hop = ph < 0.6 ? 0 : leg * 0.12 * Math.sin(Math.PI * (ph - 0.6) / 0.4);
      yR -= hop; yL -= hop;
    }
    yR += (rnd() - 0.5) * 6; yL += (rnd() - 0.5) * 6;
    const hip = shift ? { x: 300 + leg * shift / 2 * Math.sin(Math.PI * t / period), y: 300 } : null;
    L.update(t, yL, yR, leg, hip); R.update(t, yR, yL, leg, hip);
  }
  return [L.count, R.count];
}

// Taps while his hips sway and bob (a lean or bounce), standing in place.
function swaying() {
  seed = 5;
  const leg = 300, period = 800, taps = 6, c = ctx.make('normal');
  for (let t = 0; t < taps * period + 1000; t += 1000 / 60) {
    const k = Math.floor(t / period), ph = t % period;
    const y = (k < taps && ph < 300 ? 600 - leg * 0.2 * Math.sin(Math.PI * ph / 300) : 600) + (rnd() - 0.5) * 4;
    const hip = { x: 300 + leg * 0.125 * Math.sin(2 * Math.PI * t / period), y: 300 + leg * 0.11 * Math.sin(4 * Math.PI * t / period) };
    c.update(t, y, 600, leg, hip);
  }
  return [c.count];
}

// Walking across the picture: steps lift a foot, hips keep moving one way.
function walkingAcross() {
  seed = 7;
  const leg = 300, period = 600, c = ctx.make('normal');
  let atGo = null;
  for (let t = 0; t < 8 * period; t += 1000 / 60) {
    const ph = t % period;
    const y = (ph < 300 ? 600 - leg * 0.15 * Math.sin(Math.PI * ph / 300) : 600) + (rnd() - 0.5) * 4;
    c.update(t, y, 600, leg, { x: 100 + t * 0.4, y: 300 });
    // Like the Camera lab: the counter runs all the time, but only touches
    // after "Go" (here 1 s in, after his first step) are shown.
    if (atGo === null && t >= 1000) atGo = c.count;
  }
  return [c.count - atGo];
}

// He stands still, then walks off. Known limit: the first step counts,
// because his hips hadn't started moving before that lift. Later steps don't.
// (The countdown covers walking onto the mat.) If this changes, update the want.
function walkingFromStanding() {
  seed = 9;
  const leg = 300, period = 600, c = ctx.make('normal');
  for (let t = 0; t < 1000 + 6 * period; t += 1000 / 60) {
    const w = t - 1000, ph = ((w % period) + period) % period;
    const y = (w >= 0 && ph < 300 ? 600 - leg * 0.15 * Math.sin(Math.PI * ph / 300) : 600) + (rnd() - 0.5) * 4;
    c.update(t, y, 600, leg, { x: 100 + Math.max(0, w) * 0.4, y: 300 });
  }
  return [c.count];
}

const cases = [
  ['clean 60fps, 10 taps', () => oneFoot({}), [10]],
  ['noisy (±6px) 60fps', () => oneFoot({ noise: 6 }), [10]],
  ['15 fps', () => oneFoot({ fps: 15 }), [10]],
  ['fast taps (0.4s) 30fps', () => oneFoot({ fps: 30, period: 400 }), [10]],
  ['small lift 0.12, normal', () => oneFoot({ liftFrac: 0.12 }), [10]],
  ['small lift 0.08, high', () => oneFoot({ liftFrac: 0.08, sens: 'high' }), [10]],
  ['small lift 0.08, low (too small to count)', () => oneFoot({ liftFrac: 0.08, sens: 'low' }), [0]],
  ['no taps, noise ±6', () => oneFoot({ taps: 0, noise: 6 }), [0]],
  ['no taps, noise ±10, high', () => oneFoot({ taps: 0, noise: 10, sens: 'high' }), [0]],
  ['foot held up 3s (a held foot is not a tap)', () => oneFoot({ taps: 0, hold: 3000 }), [0]],
  ['alternating taps with a hop, left/right', () => hopping({}), [10, 10]],
  ['same, after standing still for 1s', () => hopping({ lead: 1000 }), [10, 10]],
  ['alternating taps, weight shifting 0.4 leg side to side', () => hopping({ shift: 0.4 }), [10, 10]],
  ['fast alternating taps (0.35s), weight shifting 0.4 leg', () => hopping({ shift: 0.4, period: 350 }), [10, 10]],
  ['taps while swaying and bobbing (not walking)', swaying, [6]],
  ['walking across, steps are not taps', walkingAcross, [0]],
  ['walking off from standing: only the first step counts (known limit)', walkingFromStanding, [1]],
];

let ok = true;
for (const [name, run, want] of cases) {
  const got = run();
  const pass = got.join() === want.join();
  if (!pass) ok = false;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + ': ' + got.join('/') + ' (want ' + want.join('/') + ')');
}
process.exit(ok ? 0 : 1);
