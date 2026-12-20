/*
  Prints the foot heights over time, frame by frame, and marks where the
  touch counter counted a touch (at Normal sensitivity).

  Usage:  node tools/camera/trace.js my-recording.txt

  y is in pixels, measured down from the top of the picture, so a smaller
  y means the foot is higher. Lx/Rx are the ankles' sideways positions.
*/
const fs = require('fs');
const { parse, replay } = require('./replay.js');

const rec = parse(fs.readFileSync(process.argv[2], 'utf8'));
const r = replay(rec, 'normal');
let i = 0;
for (const f of rec.frames) {
  if (!f.pts) continue;
  const p = f.pts;
  const L = (p[27].y + p[29].y + p[31].y) / 3, R = (p[28].y + p[30].y + p[32].y) / 3;
  const hits = r.touches.filter((x) => x.t === f.t).map((x) => x.side.toUpperCase()).join(' ');
  if (i++ % 3 === 0 || hits) {
    console.log(String(f.t).padStart(6), 'L', L.toFixed(0).padStart(5), 'R', R.toFixed(0).padStart(5),
      'hipY', ((p[23].y + p[24].y) / 2).toFixed(0), 'Lx', p[27].x, 'Rx', p[28].x, hits);
  }
}
