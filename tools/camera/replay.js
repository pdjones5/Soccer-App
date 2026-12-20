/*
  Replays a Camera lab recording ("Record numbers") through the app's own
  counters, exactly as the Camera lab would count it.

  Usage:  node tools/camera/replay.js my-recording.txt

  Prints the counts at Low, Normal and High sensitivity. The "by position"
  column is an experiment: it ignores the camera's left/right labels and
  decides which foot is which by where it is in the picture. It is NOT used
  by the app (it made front-on recordings worse).

  Recordings are pose data of a child: keep them out of this repo.
*/
const fs = require('fs'), vm = require('vm'), path = require('path');
const ctx = {}; vm.createContext(ctx);
for (const f of ['touch-counter.js', 'reps.js', 'presence.js'])
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../../js', f), 'utf8'), ctx);
vm.runInContext('this.makeTouchCounter=makeTouchCounter;this.makeSpotTracker=makeSpotTracker;this.makeRepCounter=makeRepCounter;', ctx);

function parse(text) {
  const lines = text.trim().split('\n');
  if (!lines[0].startsWith('FOOTWORK-REC')) throw new Error('not a recording');
  const head = JSON.parse(lines[1]);
  const frames = lines.slice(2).map((l) => {
    const [t, ...rest] = l.trim().split(' ');
    if (rest[0] === '-') return { t: +t, pts: null };
    const pts = {};
    head.points.forEach((id, i) => { const [x, y, v] = rest[i].split(',').map(Number); pts[id] = { x, y, v: v / 9 }; });
    return { t: +t, pts };
  });
  return { head, frames };
}

function replay({ head, frames }, sensitivity, opts = {}) {
  const SEEN = 0.6;
  const seen = (pts, ids) => ids.every((i) => pts[i] && pts[i].v >= SEEN);
  const LEGS = { left: { hip: 23, ankle: 27, foot: [27, 29, 31] }, right: { hip: 24, ankle: 28, foot: [28, 30, 32] } };
  const counters = { left: ctx.makeTouchCounter(sensitivity), right: ctx.makeTouchCounter(sensitivity) };
  const touches = [];
  const tracker = ctx.makeSpotTracker();
  const spots = {}; Object.entries(head.spots || {}).forEach(([n, [x, y]]) => { spots[n] = { x, y }; });
  tracker.setSpots(spots);
  const routes = opts.routes;
  const reps = routes ? ctx.makeRepCounter(routes) : null;
  for (let { t, pts } of frames) {
    if (pts && opts.byX) {
      const mx = (ids) => ids.reduce((a, i) => a + pts[i].x, 0) / ids.length;
      if (mx([27, 29, 31]) < mx([28, 30, 32])) {   // facing camera: his left foot is on the right of the picture
        const q = Object.assign({}, pts);
        for (const [a, b] of [[23, 24], [25, 26], [27, 28], [29, 30], [31, 32]]) { q[a] = pts[b]; q[b] = pts[a]; }
        pts = q;
      }
    }
    const feet = {};
    for (const side of ['left', 'right']) {
      const L = LEGS[side];
      feet[side] = pts && seen(pts, L.foot.concat([L.hip])) ? L.foot.reduce((a, i) => a + pts[i].y, 0) / 3 : null;
    }
    for (const side of ['left', 'right']) {
      const L = LEGS[side];
      if (feet[side] === null) { counters[side].lost(); continue; }
      const leg = Math.hypot(pts[L.hip].x - pts[L.ankle].x, pts[L.hip].y - pts[L.ankle].y);
      if (counters[side].update(t, feet[side], feet[side === 'left' ? 'right' : 'left'], leg, { x: (pts[23].x + pts[24].x) / 2, y: (pts[23].y + pts[24].y) / 2 })) touches.push({ t, side, liftT: counters[side].liftedAt });
    }
    if (pts && seen(pts, [27, 29, 31, 28, 30, 32, 23, 24])) {
      const fp = [27, 29, 31, 28, 30, 32].map((i) => pts[i]);
      const mid = { x: fp.reduce((a, p) => a + p.x, 0) / 6, y: fp.reduce((a, p) => a + p.y, 0) / 6 };
      const leg = (Math.hypot(pts[23].x - pts[27].x, pts[23].y - pts[27].y) + Math.hypot(pts[24].x - pts[28].x, pts[24].y - pts[28].y)) / 2;
      const s = tracker.update(mid, leg);
      if (s !== null && reps) reps.visit(s);
    } else tracker.update(null, 0);
  }
  return { left: counters.left.count, right: counters.right.count, touches, reps: reps ? reps.reps : null, trail: reps ? reps.trail.join(' ') : null };
}

if (require.main === module) {
  const rec = parse(fs.readFileSync(process.argv[2], 'utf8'));
  const n = rec.frames.length, secs = (rec.frames[n - 1].t - rec.frames[0].t) / 1000;
  console.log('did:', rec.head.did, '| lab counted:', JSON.stringify(rec.head.lab), '| frames:', n, '| fps:', (n / secs).toFixed(1));
  for (const s of ['low', 'normal', 'high']) {
    const r = replay(rec, s), x = replay(rec, s, { byX: true });
    console.log(s.padEnd(7), 'left', r.left, 'right', r.right, '| by position: left', x.left, 'right', x.right);
  }
}
module.exports = { parse, replay };
