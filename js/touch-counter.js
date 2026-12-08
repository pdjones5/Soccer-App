/*
  Touch counter (used by the Camera lab only, for now).

  Counts toe taps for one foot from the body-tracking points. A "touch" is
  the foot lifting off the floor (onto the ball) and coming back down.

  How it works, in plain terms:
  - Each frame we get where the foot is in the picture (in pixels).
  - "Floor level" is the lowest the foot has been in the last 1.5 seconds.
  - "Lift" is how far the foot is above floor level, measured against his
    leg length (hip to ankle), so it works whatever his distance from the camera.
  - The foot must also be above his OTHER foot by the same amount. A little
    hop lifts both feet together, so it doesn't count as a touch.
  - When the lift goes above UP, that's one touch. It can't count again
    until the foot comes back below DOWN (so wobbles don't double count).

  Sensitivity changes UP and DOWN: "high" counts smaller lifts.
*/

const TOUCH_SENSITIVITY = {
  low:    { up: 0.14, down: 0.07 },
  normal: { up: 0.10, down: 0.05 },
  high:   { up: 0.07, down: 0.035 }
};

function makeTouchCounter(sensitivity) {
  const FLOOR_MS = 1500;     // floor level = lowest point in the last 1.5 s
  const MIN_GAP_MS = 250;    // no two touches by one foot closer than this
  let level = TOUCH_SENSITIVITY[sensitivity] || TOUCH_SENSITIVITY.normal;
  let history = [];          // { t, y } smoothed foot height, last 1.5 s
  let smoothY = null;
  let smoothOther = null;
  let up = false;
  let lastTouch = -Infinity;
  let count = 0;
  let lift = 0;

  return {
    // t: time in ms. footY: this foot's height in pixels (bigger = lower in
    // the picture). otherY: the other foot's height, or null if it can't be
    // seen. legLength: hip to ankle in pixels. Returns true on a new touch.
    update(t, footY, otherY, legLength) {
      if (!(legLength > 0)) return false;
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
      if (!up && lift > level.up && t - lastTouch >= MIN_GAP_MS) {
        up = true;
        lastTouch = t;
        count += 1;
        return true;
      }
      if (up && lift < level.down) up = false;
      return false;
    },
    // Lost sight of the foot: forget the recent heights, keep the count.
    lost() { history = []; smoothY = null; smoothOther = null; up = false; },
    reset() { history = []; smoothY = null; smoothOther = null; up = false; count = 0; lastTouch = -Infinity; },
    setSensitivity(name) { level = TOUCH_SENSITIVITY[name] || TOUCH_SENSITIVITY.normal; },
    get count() { return count; },
    get lift() { return lift; }
  };
}
