/*
  Scores both touch counters against every recording whose real count is known.

  Usage:  node tools/camera/score.js [recordings folder]   (default: recordings/)

  The real counts come from recordings/expected.json (kept outside the repo,
  like the recordings), one entry per file:

    {
      "footwork-rec 2026-12-20 0807.txt": { "left": 6, "right": 6, "from": 2500, "note": "alternate, angled" }
    }

  "from" and "to" (ms, optional) are when he was in position. In the lab,
  counting only runs between "Go" and "Stop count", so stepping on and off
  isn't counted; this does the same for recordings.

  Prints, for each recording: the real count, the live counter (Normal) and
  the after-the-drill counter, then how far off each one is in total.
*/
const fs = require('fs'), vm = require('vm'), path = require('path');
const { parse, replay } = require('./replay.js');

const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../js/touch-review.js'), 'utf8') + ';this.reviewTouches=reviewTouches;', ctx);

const dir = process.argv[2] || path.join(__dirname, '../../recordings');
let expected = {};
try { expected = JSON.parse(fs.readFileSync(path.join(dir, 'expected.json'), 'utf8')); } catch (e) { /* none yet */ }

const inWindow = (t, ex) => t >= (ex.from || 0) && t <= (ex.to ?? Infinity);
const count = (touches, ex) => {
  const c = { left: 0, right: 0 };
  touches.filter((x) => inWindow(x.t, ex)).forEach((x) => { c[x.side] += 1; });
  return c;
};
const off = (got, ex) => Math.abs(got.left - ex.left) + Math.abs(got.right - ex.right);

let totalReal = 0, liveOff = 0, reviewOff = 0, scored = 0;
for (const name of fs.readdirSync(dir).filter((n) => n.endsWith('.txt')).sort()) {
  const ex = expected[name];
  if (!ex) { console.log('(no real count in expected.json) ' + name); continue; }
  const rec = parse(fs.readFileSync(path.join(dir, name), 'utf8'));
  const live = count(replay(rec, 'normal').touches, ex);
  const frames = rec.frames.filter((f) => inWindow(f.t, ex));
  const review = ctx.reviewTouches(frames);
  scored += 1;
  totalReal += ex.left + ex.right;
  liveOff += off(live, ex);
  reviewOff += off(review, ex);
  console.log(name + (ex.note ? '  (' + ex.note + ')' : ''));
  console.log('  real ' + ex.left + '/' + ex.right +
    ' | live ' + live.left + '/' + live.right + ' (off by ' + off(live, ex) + ')' +
    ' | after the drill ' + review.left + '/' + review.right + ' (off by ' + off(review, ex) + ')' +
    (review.unseenMs > 1000 ? ' | feet unseen ' + (review.unseenMs / 1000).toFixed(1) + ' s' : ''));
}
if (scored) {
  console.log('\n' + scored + ' recording(s), ' + totalReal + ' real touches.');
  console.log('Live counter off by ' + liveOff + ' in total, after-the-drill counter off by ' + reviewOff + '.');
}
