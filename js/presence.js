/*
  Auto start and stop (used by the Camera lab only, for now).

  Watches where his feet are and decides:
  - READY  : he's standing in position, still, for HOLD_MS → start the drill
  - LEFT   : he can't be seen, or is well away from the mat, for AWAY_MS → end it

  "In position" means both feet are seen and, if spot 1 has been marked,
  his feet are within ON_SPOT leg lengths of it. Moving around the mat during
  a drill is fine: only being out of sight or well off the mat (more than
  OFF_MAT leg lengths from spot 1) ends it.

  Distances are measured in leg lengths (hip to ankle), so they work
  whatever his distance from the camera.

  States: 'waiting' → 'holding' → 'running' → 'ended' (→ 'waiting' again
  once he's gone, so the next start needs him to come back).
*/

const PRESENCE = {
  HOLD_MS: 1500,    // stand still this long to start
  STILL: 0.15,      // "still" = feet move less than this (leg lengths) while holding
  ON_SPOT: 0.6,     // within this of spot 1 counts as on it
  OFF_MAT: 2.5,     // further than this from spot 1 counts as off the mat
  AWAY_MS: 3000     // out of sight / off the mat this long to end
};

function makePresence() {
  let state = 'waiting';
  let holdSince = null, holdStart = null;   // when holding began, and where the feet were
  let awaySince = null;
  let startedAt = null, endedAt = null;
  let mark = null;                          // spot 1 in pixels { x, y }, or null

  const dist = (a, b, leg) => Math.hypot(a.x - b.x, a.y - b.y) / leg;

  return {
    // t: ms. feet: midpoint between his feet in pixels { x, y }, or null if
    // either foot can't be seen. leg: leg length in pixels.
    // Returns 'start' or 'end' when that happens, otherwise null.
    update(t, feet, leg) {
      const seen = feet !== null && leg > 0;
      const onSpot = seen && (!mark || dist(feet, mark, leg) <= PRESENCE.ON_SPOT);
      const offMat = !seen || (mark && dist(feet, mark, leg) > PRESENCE.OFF_MAT);

      if (state === 'waiting' || state === 'holding') {
        if (!onSpot) { state = 'waiting'; holdSince = null; return null; }
        if (state === 'waiting' || dist(feet, holdStart, leg) > PRESENCE.STILL) {
          state = 'holding'; holdSince = t; holdStart = feet;   // (re)start the hold
          return null;
        }
        if (t - holdSince >= PRESENCE.HOLD_MS) {
          state = 'running'; startedAt = t; awaySince = null;
          return 'start';
        }
        return null;
      }

      if (state === 'running') {
        if (!offMat) { awaySince = null; return null; }
        if (awaySince === null) awaySince = t;
        if (t - awaySince >= PRESENCE.AWAY_MS) {
          state = 'ended'; endedAt = awaySince;   // he left when he first went away
          return 'end';
        }
        return null;
      }

      // 'ended': wait until he's actually gone before allowing a new start.
      if (offMat || !onSpot) state = 'waiting';
      return null;
    },
    setMark(point) { mark = point; },
    get mark() { return mark; },
    reset() { state = 'waiting'; holdSince = null; awaySince = null; startedAt = null; endedAt = null; },
    get state() { return state; },
    get startedAt() { return startedAt; },
    get endedAt() { return endedAt; },
    get holdSince() { return holdSince; }
  };
}
