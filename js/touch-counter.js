/*
  Touch counter (used by the Camera lab only, for now).

  Counts toe taps for one foot from the body-tracking points. A "touch" is
  the foot lifting off the floor (onto the ball) and coming back down.

  How it works, in plain terms:
  - Each frame we get where the foot is in the picture (in pixels).
  - "Start level" is the lowest the foot has been in the last 0.7 seconds.
  - "Lift" is how far the foot is above start level, measured against his
    leg length (hip to ankle), so it works whatever his distance from the camera.
  - The foot must also be above his OTHER foot by the same amount. A little
    hop lifts both feet together, so it doesn't count as a touch.
  - When the lift goes above UP, the foot is "up". It only counts as a
    touch once the foot comes back DOWN to where it started (within DOWN).
    Why: from the front, a foot that moves toward or away from the camera
    also moves up or down in the picture. After a tap the foot lands on the
    ball nearer the camera, which looks lower, then steps back to its spot,
    which looks like a second lift. That second "lift" never comes back down
    to where it started, so it isn't counted.
  - Walking isn't tapping: a step lifts the foot and puts it down nearer
    the camera, just like a tap. So if his hips moved a lot (more than
    WALK x leg length) in the half second before the lift started, it
    isn't counted. It's judged before the lift, so swaying, leaning or
    shifting his weight during a tap doesn't make it look like walking.
    Known limit: the very first step after standing still can count,
    because the hips hadn't moved yet. The 3-second countdown covers
    walking onto the mat.
  - If the foot doesn't come back within 1 second, it moved somewhere
    new rather than tapping, so nothing is counted.

  Sensitivity changes UP and DOWN: "high" counts smaller lifts.
*/

const TOUCH_SENSITIVITY = {
  low:    { up: 0.14, down: 0.07 },
  normal: { up: 0.09, down: 0.05 },
  high:   { up: 0.07, down: 0.035 }
};

function makeTouchCounter(sensitivity) {
  const FLOOR_MS = 700;      // start level = lowest point in the last 0.7 s
  const MIN_GAP_MS = 250;    // no two touches by one foot closer than this
  const RETURN_MS = 1000;    // a lifted foot must come back down within this
  const WALK_MS = 500;       // how far back to look at hip movement
  const WALK = 0.45;         // hips moved more than this x leg length = walking
  let level = TOUCH_SENSITIVITY[sensitivity] || TOUCH_SENSITIVITY.normal;
  let history = [];          // { t, y } smoothed foot height, last 0.7 s
  let hips = [];             // { t, x, y } middle of his hips, last 0.5 s
  let smoothY = null;
  let smoothOther = null;
  let pending = null;        // the foot is up: { startY, t, walking } as it was when the lift started
  let lastTouch = -Infinity;
  let liftedAt = null;       // when the last lift started (for the tuning tools)
  let count = 0;
  let lift = 0;

  // Did his hips move more than WALK x leg length (across plus up-down)?
  function walking(legLength) {
    if (hips.length < 2) return false;
    const xs = hips.map((h) => h.x), ys = hips.map((h) => h.y);
    const moved = (Math.max(...xs) - Math.min(...xs)) + (Math.max(...ys) - Math.min(...ys));
    return moved > WALK * legLength;
  }

  return {
    // t: time in ms. footY: this foot's height in pixels (bigger = lower in
    // the picture). otherY: the other foot's height, or null if it can't be
    // seen. legLength: hip to ankle in pixels. hip: { x, y } middle of his
    // hips in pixels, or null. Returns true on a new touch.
    update(t, footY, otherY, legLength, hip) {
      if (!(legLength > 0)) return false;
      if (hip) hips.push({ t, x: hip.x, y: hip.y });
      while (hips.length && t - hips[0].t > WALK_MS) hips.shift();
      smoothY = smoothY === null ? footY : smoothY * 0.4 + footY * 0.6;
      history.push({ t, y: smoothY });
      while (history.length && t - history[0].t > FLOOR_MS) history.shift();
      const floor = Math.max(...history.map((h) => h.y));
      lift = (floor - smoothY) / legLength;
      if (otherY === null) {
        smoothOther = null;
      } else {
        smoothOther = smoothOther === null ? otherY : smoothOther * 0.4 + otherY * 0.6;
        lift = Math.min(lift, (smoothOther - smoothY) / legLength);
      }
      if (pending && t - pending.t > RETURN_MS) pending = null;   // never came back
      if (!pending && lift > level.up) {
        pending = { startY: floor, t, walking: walking(legLength) };
        liftedAt = t;
        return false;
      }
      // Back down to (nearly) where it started: that's one touch.
      if (pending && smoothY >= pending.startY - level.down * legLength) {
        const wasWalking = pending.walking;
        pending = null;
        if (t - lastTouch < MIN_GAP_MS || wasWalking) return false;
        lastTouch = t;
        count += 1;
        return true;
      }
      return false;
    },
    // Lost sight of the foot: forget its recent heights (but not the hips), keep the count.
    lost() { history = []; smoothY = null; smoothOther = null; pending = null; },
    reset() { history = []; hips = []; smoothY = null; smoothOther = null; pending = null; count = 0; lastTouch = -Infinity; },
    setSensitivity(name) { level = TOUCH_SENSITIVITY[name] || TOUCH_SENSITIVITY.normal; },
    get count() { return count; },
    get lift() { return lift; },
    get liftedAt() { return liftedAt; }
  };
}
