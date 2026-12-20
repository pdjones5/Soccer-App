/*
  For each counted touch, shows how much the hips moved in the half second
  before the lift started, the same window the touch counter uses. The
  counter ignores "touches" while he's walking: hip movement (sideways +
  up/down) bigger than 0.45 x leg length.

  Usage:  node tools/camera/check-walking.js my-recording.txt

  (Earlier numbers, measured up to the landing instead: real taps 0.07
  to 0.25, a walking step 0.81.)
*/
const fs = require('fs');
const { parse, replay } = require('./replay.js');

for (const file of process.argv.slice(2)) {
  const rec = parse(fs.readFileSync(file, 'utf8'));
  const r = replay(rec, 'normal');
  const frames = rec.frames.filter((f) => f.pts);
  const hip = (f) => ({ x: (f.pts[23].x + f.pts[24].x) / 2, y: (f.pts[23].y + f.pts[24].y) / 2 });
  console.log(file);
  for (const t of r.touches) {
    const win = frames.filter((f) => f.t <= t.liftT && f.t >= t.liftT - 500);
    const xs = win.map((f) => hip(f).x), ys = win.map((f) => hip(f).y);
    const last = win[win.length - 1];
    const leg = Math.hypot(last.pts[23].x - last.pts[27].x, last.pts[23].y - last.pts[27].y);
    const moved = Math.max(...xs) - Math.min(...xs) + Math.max(...ys) - Math.min(...ys);
    console.log(String(t.t).padStart(6), t.side.padEnd(5), 'hip moved', moved.toFixed(0) + 'px',
      'leg', leg.toFixed(0) + 'px', 'ratio', (moved / leg).toFixed(2));
  }
}
