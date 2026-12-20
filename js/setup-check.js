/*
  Setup check (used by the Camera lab only, for now).

  The music stand moves between uses, so before a session the app checks
  that the camera is back where it was. The parent sets it up right once
  and saves it ("the right setup"). After that, with him standing on the
  start spot facing the iPad, the check compares what the camera sees now
  with the saved setup, and says one short fix at a time, out loud.

  What's compared (all measured against his leg length, hip to ankle, so
  a different-sized picture doesn't matter):
  - Distance: how big he looks. Smaller = the stand is too far away.
  - Across:   where his hips are, side to side. Off = turn the stand.
  - Tilt:     where his feet are, up and down. Off = tilt the iPad.
  - Facing:   how wide his hips look. Narrower = the stand is off to the
              side, seeing him at an angle (the camera then mixes up his
              left and right legs).

  Small differences are fine: each check has a "close enough" range
  (SETUP_TOLERANCE below). Nobody puts a stand back perfectly.

  Only numbers are kept (where his hips and ankles were in the picture).
  No picture is saved.
*/

const SETUP_TOLERANCE = {
  distance: 0.12,   // he looks up to 12% bigger or smaller: fine
  across: 0.35,     // hips up to 0.35 leg lengths off to one side: fine
  tilt: 0.3,        // feet up to 0.3 leg lengths higher or lower: fine
  facing: 0.25      // hips look up to 25% narrower (about 40° off straight on): fine
};
const SETUP_SMOOTH_MS = 1000;   // judge from the last second, not one frame
const SETUP_GOOD_MS = 1500;     // all fine for this long = "Setup's good."
const SETUP_REPEAT_MS = 5000;
const SETUP_LEAVE_GOOD = 1.15;   // say the same fix again after this long, if still needed

// What the app says. Brief, one fix at a time, in order of importance.
const SETUP_LINES = {
  noBody: 'Stand on the start spot, facing the iPad.',
  // Feet missing can mean too close or tilted too high, so it names both.
  noFeet: 'Your feet aren\'t in the picture. Move the stand back, or tilt the iPad down.',
  noHips: 'Your hips aren\'t in the picture. Move the stand back, or tilt the iPad up.',
  closer: 'Move the stand a little closer.',
  back: 'Move the stand back a little.',
  // Said "from behind": whoever adjusts the stand stands behind it, and from
  // there left and right are the same as the camera's. True for both cameras:
  // the tracker gets the camera's own (unmirrored) picture, and whichever
  // camera faces him, "behind the iPad" is where that camera looks from.
  turnLeft: 'From behind the iPad, turn it a little to the left.',
  turnRight: 'From behind the iPad, turn it a little to the right.',
  tiltDown: 'Tilt the iPad down a little.',
  tiltUp: 'Tilt the iPad up a little.',
  straight: 'Move the stand round so it\'s straight in front of the mat.',
  good: 'Setup\'s good.'
};

// Where his hips and ankles are, from the tracker's points (shares 0–1 of
// the picture's width and height). Returns null if they can't all be seen,
// or 'noFeet' if his hips are seen but not his ankles.
// aspect: picture width ÷ height.
function setupPose(points, aspect, seenAt) {
  if (!points) return null;
  const seen = (i) => points[i] && (points[i].visibility ?? 1) >= seenAt;
  const hips = seen(23) && seen(24), feet = seen(27) && seen(28);
  if (!hips) return feet ? 'noHips' : null;
  if (!feet) return 'noFeet';
  const p = (i) => ({ x: points[i].x, y: points[i].y });
  // The tracker sometimes swaps his left and right (more at an angle), so
  // each pair is ordered by where it is in the picture instead: "L" is just
  // the one further right in the camera's picture, as it is when he faces it.
  const [hipL, hipR] = [p(23), p(24)].sort((a, b) => b.x - a.x);
  const [ankleL, ankleR] = [p(27), p(28)].sort((a, b) => b.x - a.x);
  return { hipL, hipR, ankleL, ankleR, aspect };
}

// The four numbers compared, in "picture heights" so width and height
// are measured the same way. Across is measured from the middle of the
// picture, so a different picture shape doesn't look like a sideways move.
function setupNumbers(pose) {
  const x = (p) => (p.x - 0.5) * pose.aspect;
  // Leg: middle of the hips to middle of the ankles (the same whichever
  // way round the tracker labels them).
  const hipX = (x(pose.hipL) + x(pose.hipR)) / 2, hipY = (pose.hipL.y + pose.hipR.y) / 2;
  const feetX = (x(pose.ankleL) + x(pose.ankleR)) / 2, feetY = (pose.ankleL.y + pose.ankleR.y) / 2;
  const leg = Math.hypot(hipX - feetX, hipY - feetY);
  return {
    leg,
    hipX,
    feetY,
    width: Math.abs(x(pose.hipL) - x(pose.hipR)) / leg
  };
}

// Middle value: one jumpy frame doesn't change it.
function setupMedian(values) {
  const s = values.slice().sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
}

// The middle value of each point over a list of poses (for saving the right
// setup), so one jumpy frame doesn't move it.
function setupMedianPose(poses) {
  const keys = ['hipL', 'hipR', 'ankleL', 'ankleR'];
  const out = { aspect: poses[0].aspect };
  keys.forEach((k) => {
    out[k] = { x: setupMedian(poses.map((p) => p[k].x)), y: setupMedian(poses.map((p) => p[k].y)) };
  });
  return out;
}

// Compares now with the saved setup. Returns how far off each check is
// (in the same units as SETUP_TOLERANCE), and the most important fix, or
// null if everything is close enough. slack stretches the tolerances
// (1.15 = 15% more room), used once things already look right.
// Directions: the tracker sees the camera's own picture (not the mirrored
// preview). If he's too far left in it, turning the camera to its left
// (to the left, seen from behind the iPad) brings him back to the middle.
function setupCompare(saved, now, slack = 1) {
  const tol = (k) => SETUP_TOLERANCE[k] * slack;
  const off = {
    distance: now.leg / saved.leg - 1,              // + = he looks bigger (too close)
    across: (now.hipX - saved.hipX) / saved.leg,    // + = he's further right in the picture
    tilt: (now.feetY - saved.feetY) / saved.leg,    // + = his feet are lower in the picture
    facing: 1 - now.width / saved.width             // + = hips look narrower (seen at an angle).
                                                    // Can't tell an angle to the left from one to the right.
  };
  let fix = null;
  if (off.distance < -tol('distance')) fix = 'closer';
  else if (off.distance > tol('distance')) fix = 'back';
  else if (off.across < -tol('across')) fix = 'turnLeft';
  else if (off.across > tol('across')) fix = 'turnRight';
  else if (off.tilt > tol('tilt')) fix = 'tiltDown';
  else if (off.tilt < -tol('tilt')) fix = 'tiltUp';
  else if (off.facing > tol('facing')) fix = 'straight';
  return { off, fix };
}

// The running check. Call update() every frame with setupPose()'s result.
// It returns a line to say right now, or null.
function makeSetupCheck(savedPose) {
  const saved = setupNumbers(savedPose);
  let recent = [];            // { t, numbers } for the last second
  let missing = [];           // { t, kind } frames with no body or no feet
  let fixSince = null, fixNow = 'start';   // the current fix and since when ('start' = not judged yet)
  let goodSince = null, saidGood = false;
  let lastSaid = null, lastSaidAt = -Infinity;
  let result = { off: null, fix: 'noBody' };
  let slack = 1;              // extra room given once it has looked right (see update)

  function choose(t, fix) {
    if (fix !== fixNow) { fixNow = fix; fixSince = t; }
    if (fix === null) {
      if (goodSince === null) goodSince = t;
      if (!saidGood && t - goodSince >= SETUP_GOOD_MS) { saidGood = true; lastSaid = 'good'; return SETUP_LINES.good; }
      return null;
    }
    goodSince = null;
    saidGood = false;
    // Only speak once the same fix has held for a moment (not one jumpy frame),
    // and don't repeat the same fix too often.
    if (t - fixSince < 600) return null;
    if (fix === lastSaid && t - lastSaidAt < SETUP_REPEAT_MS) return null;
    lastSaid = fix;
    lastSaidAt = t;
    return SETUP_LINES[fix];
  }

  return {
    update(t, pose) {
      recent = recent.filter((r) => t - r.t <= SETUP_SMOOTH_MS);
      missing = missing.filter((r) => t - r.t <= SETUP_SMOOTH_MS);
      const numbers = pose && typeof pose === 'object' ? setupNumbers(pose) : null;
      // A squashed view (crouching, a tracker glitch) can't be measured: count it as not seen.
      if (numbers && numbers.leg > 0.05 && Number.isFinite(numbers.width)) recent.push({ t, numbers });
      else missing.push({ t, kind: typeof pose === 'string' ? pose : 'noBody' });   // 'noFeet' or 'noHips'
      // Mostly not seen in the last second: say so.
      if (missing.length > recent.length) {
        const most = (kind) => missing.filter((m) => m.kind === kind).length > missing.length / 2;
        result = { off: null, fix: most('noFeet') ? 'noFeet' : most('noHips') ? 'noHips' : 'noBody' };
        return choose(t, result.fix);
      }
      const med = (k) => setupMedian(recent.map((r) => r.numbers[k]));
      // Once it has looked right for half a second, give a little extra room before calling it wrong
      // again, so a reading sitting right on the edge doesn't flicker.
      slack = fixNow === null && t - goodSince >= 500 ? SETUP_LEAVE_GOOD : 1;
      result = setupCompare(saved, { leg: med('leg'), hipX: med('hipX'), feetY: med('feetY'), width: med('width') }, slack);
      return choose(t, result.fix);
    },
    // For the screen: how far off each check is, and the current fix (null = good).
    get off() { return result.off; },
    get fix() { return result.fix; },
    get good() { return saidGood; },
    get slack() { return slack; }
  };
}
