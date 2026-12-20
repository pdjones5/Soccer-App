/*
  Tests for js/setup-check.js using made-up poses, so the setup check can
  be tested without a camera.

  Usage:  node tools/camera/test-setup-check.js
  Prints PASS/FAIL per case. Exits with an error if any case fails.
*/
const fs = require('fs'), vm = require('vm'), path = require('path');
const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../js/setup-check.js'), 'utf8') +
  ';this.makeSetupCheck=makeSetupCheck;this.setupPose=setupPose;this.setupMedianPose=setupMedianPose;this.LINES=SETUP_LINES;', ctx);
const L = ctx.LINES;

// Repeatable "random" jitter, like a tracker's frame-to-frame wobble.
let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const ASPECT = 720 / 1280;   // a portrait picture, like the recordings

// A pose in the tracker's units (shares of width/height), from simple numbers
// in picture heights: hip middle (x), feet height (y), leg length, hip width
// as a share of leg length. jitter: wobble in picture heights.
function pose({ x = 0.28, feet = 0.55, leg = 0.25, width = 0.3, jitter = 0.003, aspect = ASPECT } = {}) {
  const j = () => (rnd() - 0.5) * 2 * jitter;
  const half = (width * leg) / 2;
  const pt = (px, py) => ({ x: (px + j()) / aspect, y: py + j(), visibility: 0.95 });
  const points = [];
  points[23] = pt(x + half, feet - leg);   // his left hip: on the right of the camera's picture
  points[24] = pt(x - half, feet - leg);
  points[27] = pt(x + half * 0.8, feet);
  points[28] = pt(x - half * 0.8, feet);
  return points;
}

const SAVED = ctx.setupMedianPose(Array.from({ length: 30 }, () => ctx.setupPose(pose(), ASPECT, 0.6)));

// Runs the check for `seconds` at 30 fps. makePoints(t) gives the points (or null).
// Returns everything it said, with times. aspect: the picture's shape now.
function run(seconds, makePoints, aspect = ASPECT) {
  seed = 7;
  const check = ctx.makeSetupCheck(SAVED);
  const said = [];
  for (let t = 0; t < seconds * 1000; t += 1000 / 30) {
    const line = check.update(t, ctx.setupPose(makePoints(t), aspect, 0.6));
    if (line) said.push({ t: Math.round(t), line });
  }
  return said;
}
const lines = (said) => said.map((s) => s.line);

const cases = [
  ['same setup: says "Setup\'s good." once, nothing else',
    () => lines(run(6, () => pose())), [L.good]],
  ['small differences together (7% nearer, a bit across, tilted, slightly angled) are fine',
    () => lines(run(6, () => pose({ leg: 0.25 * 1.07, x: 0.28 + 0.2 * 0.25, feet: 0.55 + 0.15 * 0.25, width: 0.3 * 0.85 }))), [L.good]],
  ['jumpy tracking (a wild frame now and then) is still fine',
    () => lines(run(6, (t) => (Math.round(t / 33) % 9 === 0 ? pose({ leg: 0.4, x: 0.1 }) : pose()))), [L.good]],
  ['stand too far: "closer"', () => lines(run(3, () => pose({ leg: 0.25 * 0.8 }))), [L.closer]],
  ['stand too close: "back"', () => lines(run(3, () => pose({ leg: 0.25 * 1.2 }))), [L.back]],
  ['he\'s too far left in the picture: turn left (from behind)',
    () => lines(run(3, () => pose({ x: 0.28 - 0.5 * 0.25 }))), [L.turnLeft]],
  ['he\'s too far right in the picture: turn right (from behind)',
    () => lines(run(3, () => pose({ x: 0.28 + 0.5 * 0.25 }))), [L.turnRight]],
  ['feet too low in the picture: tilt down', () => lines(run(3, () => pose({ feet: 0.55 + 0.5 * 0.25 }))), [L.tiltDown]],
  ['feet too high in the picture: tilt up', () => lines(run(3, () => pose({ feet: 0.55 - 0.5 * 0.25 }))), [L.tiltUp]],
  ['seen at an angle (hips look 40% narrower): move round to straight on',
    () => lines(run(3, () => pose({ width: 0.3 * 0.6 }))), [L.straight]],
  ['too far AND off to the side: distance first', () => lines(run(3, () => pose({ leg: 0.2, x: 0.1 }))), [L.closer]],
  ['nobody there: asks him to stand on the spot', () => lines(run(3, () => null)), [L.noBody]],
  ['hips out of the picture, feet in: says so (not "stand on the spot")',
    () => lines(run(3, () => { const p = pose(); p[23].visibility = 0.1; p[24].visibility = 0.1; return p; })), [L.noHips]],
  ['feet out of the picture: says so', () => lines(run(3, () => { const p = pose(); p[27].visibility = 0.1; p[28].visibility = 0.1; return p; })), [L.noFeet]],
  ['a fix that isn\'t done is repeated every 5 s, no more',
    () => run(12, () => pose({ leg: 0.2 })).length, 3],
  ['fixed after 3 s: says the fix, then "Setup\'s good."',
    () => lines(run(7, (t) => (t < 3000 ? pose({ leg: 0.2 }) : pose()))), [L.closer, L.good]],
  ['one fix at a time: after moving closer, then the turn',
    () => lines(run(8, (t) => (t < 3000 ? pose({ leg: 0.2, x: 0.1 }) : pose({ x: 0.1 })))), [L.closer, L.turnLeft]],
  ['right on the edge (distance 11-13% off, flickering): settles on good, no nagging',
    () => { const said = lines(run(8, (t) => pose({ leg: 0.25 * (Math.round(t / 33) % 2 ? 0.87 : 0.89) })));
            return said.length <= 2 && said[said.length - 1] === L.good; }, true],
  ['just outside (13.5% too far) from the very start: still "closer" (extra room only once good)',
    () => lines(run(3, () => pose({ leg: 0.25 * 0.865 }))), [L.closer]],
  ['a different picture shape (wider), same stand: still good',
    () => lines(run(6, () => pose({ x: 0.28 + 0.5 * (4 / 3 - ASPECT), aspect: 4 / 3 }), 4 / 3)), [L.good]],
];

let ok = true;
for (const [name, run_, want] of cases) {
  const got = run_();
  const pass = JSON.stringify(got) === JSON.stringify(want);
  if (!pass) ok = false;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass ? '' : '\n     got:  ' + JSON.stringify(got) + '\n     want: ' + JSON.stringify(want)));
}
process.exit(ok ? 0 : 1);
