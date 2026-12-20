/*
  Checks how steady the camera's left/right labels are in a recording.

  Usage:  node tools/camera/check-sides.js rec1.txt [rec2.txt ...]

  "left/right swaps" counts how often the hips' left and right labels traded
  places. Near 0 is good (front-on). Hundreds means the camera keeps mixing
  up his legs (for example when he is turned partly sideways), and per-foot
  counts can't be trusted. Also prints his average size in the picture.
*/
const fs = require('fs');
const { parse } = require('./replay.js');

for (const file of process.argv.slice(2)) {
  const rec = parse(fs.readFileSync(file, 'utf8'));
  let prev = null, swaps = 0, n = 0, hipWidth = 0, leg = 0;
  for (const f of rec.frames) {
    if (!f.pts) continue;
    const p = f.pts;
    n++;
    const side = Math.sign(p[23].x - p[24].x);
    if (prev !== null && side !== prev) swaps++;
    prev = side;
    hipWidth += Math.abs(p[23].x - p[24].x);
    leg += (p[27].y + p[28].y) / 2 - (p[23].y + p[24].y) / 2;
  }
  console.log(file, '| frames', n, '| left/right swaps', swaps,
    '| avg hip width', (hipWidth / n).toFixed(0) + 'px', '| avg leg', (leg / n).toFixed(0) + 'px');
}
