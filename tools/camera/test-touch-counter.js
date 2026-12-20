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
function hopping({ lead = 0 }) {
  seed = 3;
  const leg = 300, period = 500, taps = 10;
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
    L.update(t, yL, yR, leg); R.update(t, yR, yL, leg);
  }
  return [L.count, R.count];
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
];

let ok = true;
for (const [name, run, want] of cases) {
  const got = run();
  const pass = got.join() === want.join();
  if (!pass) ok = false;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + ': ' + got.join('/') + ' (want ' + want.join('/') + ')');
}
process.exit(ok ? 0 : 1);
