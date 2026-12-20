/*
  After-the-drill touch count (Camera lab only, for now).

  The live counter (js/touch-counter.js) has to decide about each lift the
  moment it happens. This one waits until the drill is over and looks at
  the whole thing at once, which lets it see patterns the live counter can't.

  What it gets: the same body-tracking numbers the lab already reads, kept
  in memory between "Go" and "Stop count" and thrown away afterwards.
  No picture or video is kept, and nothing leaves the iPad.

  How it works, in plain terms:
  1. For each foot, its height in the picture over the whole drill.
  2. "Floor" for each foot is where that foot usually is when it's down
     (around that moment), so it adjusts to wherever the camera is.
  3. "Lift" is how far a foot is above its floor, measured against his leg
     length. When his whole body bobs, both feet seem to lift together, so
     what counts is how much MORE one foot lifted than the other.
  4. Each clear lift of one foot is an "event".
  5. A small lift of one foot squeezed between two lifts of the OTHER foot
     (less than BOUNCE_MS apart, and weaker than the lift before it) is his
     body bouncing during that tap, not a tap of its own. Alternating taps
     are further apart than that unless they're very fast (see the limits).
  6. A tap often shows up as two lifts of the same foot about half a second
     apart: the foot goes out, then comes back. So lifts of the same foot
     close together, with no lift of the other foot between them, count as
     ONE tap.
  7. Lifts while his hips are moving a lot are walking, not taps.

  Known limits:
  - One-foot taps quicker than MERGE_MS apart are undercounted (two quick
    taps of the same foot look like one out-and-back).
  - Alternating taps quicker than about 4 a second (under BOUNCE_MS / 2
    each) can be undercounted (a tap can look like a bounce).

  Input: frames = [{ t (ms), pts }], where pts is null (nobody seen) or
  maps a body point number to { x, y, v }: pixels and how sure the tracker
  is (0–1). Same numbers as a "Record numbers" recording.
*/

const REVIEW = {
  SEEN: 0.6,          // a point counts as seen above this
  SMOOTH_MS: 60,      // smooth out jitter over this much time either side
  FLOOR_MS: 1200,     // "floor" looks this far either side of each moment
  MIN_LIFT: 0.08,     // a foot must be at least this far above its floor (x leg length)
  MIN_MORE: 0.05,     // ...and this much more than the other foot
  MERGE_MS: 800,      // same-foot lifts closer than this are one tap
  BOUNCE_MS: 450,     // a weaker lift squeezed between two lifts of the other foot this close is a bounce
  MAX_TAP_MS: 1300,   // but one tap never lasts longer than this
  WALK_MS: 500,       // hip movement is checked this far either side of a lift
  WALK: 0.45          // hips moved more than this x leg length = walking
};

function reviewTouches(frames) {
  const R = REVIEW;
  const FEET = { left: [27, 29, 31], right: [28, 30, 32] };
  const seen = (p, ids) => ids.every((i) => p[i] && p[i].v >= R.SEEN);
  const mean = (a) => a.reduce((sum, v) => sum + v, 0) / a.length;
  // The value 80% of the way from highest to lowest: "usually down", but not one odd low frame.
  const lowish = (a) => { const sorted = a.slice().sort((x, y) => x - y); return sorted[Math.floor(0.8 * (sorted.length - 1))]; };

  // 1. Each foot's height (pixels, bigger = lower, or null if that foot
  //    can't be seen), leg length and hips, per frame. Each foot is judged on
  //    its own points, like the live counter: at an angle the far foot is
  //    often less clear, and that shouldn't hide the near foot's taps.
  const rows = [];
  let unseenMs = 0;
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i], p = f.pts;
    const footY = (side, hip) => (p && seen(p, FEET[side].concat([hip])) ? FEET[side].reduce((a, j) => a + p[j].y, 0) / 3 : null);
    const left = footY('left', 23), right = footY('right', 24);
    if (left === null && right === null) {
      if (i > 0) unseenMs += f.t - frames[i - 1].t;
      continue;
    }
    const legs = [];
    if (left !== null) legs.push(Math.hypot(p[23].x - p[27].x, p[23].y - p[27].y));
    if (right !== null) legs.push(Math.hypot(p[24].x - p[28].x, p[24].y - p[28].y));
    rows.push({ t: f.t, left, right, leg: mean(legs), hx: (p[23].x + p[24].x) / 2, hy: (p[23].y + p[24].y) / 2 });
  }
  const result = { left: 0, right: 0, touches: [], unseenMs: Math.round(unseenMs) };
  if (rows.length < 10) return result;

  // Values from the rows within ms either side of row i (leaving out unseen ones).
  const around = (i, ms, get) => {
    const out = [];
    for (let j = i; j >= 0 && rows[i].t - rows[j].t <= ms; j--) out.push(get(rows[j]));
    for (let j = i + 1; j < rows.length && rows[j].t - rows[i].t <= ms; j++) out.push(get(rows[j]));
    return out.filter((v) => v !== null);
  };

  // 2–3. Smooth, find each foot's floor, and work out the lifts.
  const lift = rows.map((r, i) => {
    const leg = mean(around(i, R.FLOOR_MS, (x) => x.leg));
    const footLift = (side) => (r[side] === null ? null
      : (lowish(around(i, R.FLOOR_MS, (x) => x[side])) - mean(around(i, R.SMOOTH_MS, (x) => x[side]))) / leg);
    const left = footLift('left'), right = footLift('right');
    // more > 0: left is up more than right. If one foot can't be seen, go by the other alone.
    const more = left !== null && right !== null ? left - right : left !== null ? left : -right;
    return { left, right, more, leg };
  });

  // 7. Walking: did his hips move a lot around this moment?
  const walking = (i) => {
    const xs = around(i, R.WALK_MS, (x) => x.hx), ys = around(i, R.WALK_MS, (x) => x.hy);
    return (Math.max(...xs) - Math.min(...xs)) + (Math.max(...ys) - Math.min(...ys)) > R.WALK * lift[i].leg;
  };

  // 4. Events: the top of each clear lift of one foot.
  const events = [];
  let best = null;   // the highest point of the lift we're in, if any
  for (let i = 0; i < rows.length; i++) {
    const m = lift[i].more;
    const side = m >= R.MIN_MORE ? 'left' : m <= -R.MIN_MORE ? 'right' : null;
    const clear = side && lift[i][side] >= R.MIN_LIFT;
    if (clear && best && best.side === side) {
      if (Math.abs(m) > Math.abs(lift[best.i].more)) best.i = i;
      continue;
    }
    if (best) { events.push(best); best = null; }
    if (clear) best = { side, i };
  }
  if (best) events.push(best);

  // 5. Drop bounces: a lift squeezed between two close lifts of the other foot,
  //    and weaker than the one before it (the tap it bounced in).
  const strength = (e) => Math.abs(lift[e.i].more);
  const kept = events.filter((e, k) => {
    const before = events[k - 1], after = events[k + 1];
    return !(before && after && before.side === after.side && before.side !== e.side &&
      rows[after.i].t - rows[before.i].t < R.BOUNCE_MS &&
      strength(e) < strength(before));
  });

  // 6. Same-foot lifts close together, with no other-foot lift between, are one tap.
  let group = null;   // { side, startT, lastT }
  for (const e of kept) {
    const t = rows[e.i].t;
    if (walking(e.i)) { group = null; continue; }   // a step ends any tap in progress
    if (group && group.side === e.side && t - group.lastT < R.MERGE_MS && t - group.startT < R.MAX_TAP_MS) {
      group.lastT = t;
      continue;
    }
    group = { side: e.side, startT: t, lastT: t };
    result[e.side] += 1;
    result.touches.push({ t, side: e.side });
  }
  return result;
}
