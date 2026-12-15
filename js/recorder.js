/*
  Record numbers (Camera lab only): a short recording of the tracker's
  numbers, so the counters can be tuned against what he really did.

  What's kept: for each frame, the time and where his hips, knees, ankles,
  heels and toes were in the picture (pixels), and how sure the tracker was.
  No picture, video or sound is kept, and nothing leaves the iPad unless
  the parent copies or shares it.

  Text format (one frame per line after the header):
    FOOTWORK-REC 1
    {header as JSON}
    <ms since start> x,y,v x,y,v ...   (points in REC_POINTS order; v = 0–9)
    <ms since start> -                 (no person seen)
*/

const REC_POINTS = [23, 24, 25, 26, 27, 28, 29, 30, 31, 32];   // hips, knees, ankles, heels, toes (left odd, right even)
const REC_MAX_MS = 30000;

function makeRecorder() {
  let lines = [];
  let startT = 0;
  let on = false;

  return {
    start(t) { lines = []; startT = t; on = true; },
    stop() { on = false; },
    get on() { return on; },
    get frames() { return lines.length; },
    elapsed(t) { return t - startT; },
    // points: the tracker's landmarks (0–1 of width/height) or null.
    add(t, points, width, height) {
      if (!on) return;
      const ms = Math.round(t - startT);
      if (!points) { lines.push(ms + ' -'); return; }
      const parts = REC_POINTS.map((i) => {
        const p = points[i];
        const v = Math.max(0, Math.min(9, Math.round((p.visibility ?? 1) * 9)));
        return Math.round(p.x * width) + ',' + Math.round(p.y * height) + ',' + v;
      });
      lines.push(ms + ' ' + parts.join(' '));
    },
    text(header) {
      return 'FOOTWORK-REC 1\n' + JSON.stringify(Object.assign({ points: REC_POINTS }, header)) + '\n' + lines.join('\n') + '\n';
    }
  };
}
