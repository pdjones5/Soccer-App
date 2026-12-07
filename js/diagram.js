/*
  Drill pictures for the intro screen, from the drill's optional "diagram"
  in drills.json. Two kinds:

  1. A route on the mat (spot numbers):
       "diagram": { "routes": [[1, 4, 1, 2, 1], [1, 4, 1, 6, 1]] }
     Routes are done in order: here 1 → 4 → 1 → 2 → 1, then 1 → 4 → 1 → 6 → 1.
     A ball travels the route once when the intro opens ("Show again" replays
     it). Out-and-back legs are drawn as two arrows side by side.

       "diagram": { "routes": [[1, 2], [1, 3]], "dashed": true }
     Dashed: "go to whichever number is called". Not animated.

  2. A move on the spot, seen close up from above (he faces up the picture):
       "diagram": { "move": [[0, 0], [0, 1.2], [-1.4, 1.2]] }
     Points the ball moves through, in ball-widths: x right (+) / left (-),
     y back towards him (+) / forward (-). Steps are numbered. One-foot
     drills show the right foot; on the left foot it's the mirror image.
       "diagram": { "move": [...], "steps": ["Sole: pull it back", "Inside: push it across"] }
     "steps" says what each numbered step is; shown under the picture.
       "diagram": { "move": [...], "feetAt": 0.5 }
     Where his feet are (y, in ball-widths). Default: just behind the ball's path.
       "diagram": { "move": [...], "curve": true }
     A smooth curve through the points (circles, figure eights), with
     arrows but no step numbers.

  Either kind can have "caption": "..." to replace the line under it.
  No diagram: the ball on 1, done on the spot.

  The mat (as printed): 1 bottom middle, 2 bottom-left, 3 top-left,
  4 top-middle, 5 top-right, 6 bottom-right. Lines run round the edge and
  from 1 up to 3, 4 and 5.
*/

const SPOTS = {
  1: [150, 172], 2: [28, 172], 3: [28, 28], 4: [150, 28], 5: [272, 28], 6: [272, 172]
};
const SPOT_R = 13;
const MAT_LINES = [[1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 1], [1, 3], [1, 4], [1, 5]];
const PATH_COLOUR = '#ff9a3c';
const LEG_MS = 650;   // animation: time per leg

const SVG_NS = 'http://www.w3.org/2000/svg';
function svgEl(tag, attrs, parent) {
  const el = document.createElementNS(SVG_NS, tag);
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
  if (parent) parent.appendChild(el);
  return el;
}

function arrowMarker(svg, id, colour) {
  const defs = svgEl('defs', {}, svg);
  const marker = svgEl('marker', { id, viewBox: '0 0 10 10', refX: '8', refY: '5', markerWidth: '4', markerHeight: '4', orient: 'auto' }, defs);
  svgEl('path', { d: 'M0,0 L10,5 L0,10 z', fill: colour }, marker);
}

let markerCount = 0;

// Draws one straight leg from `from` to `to`, trimmed at both ends, shifted
// sideways by `shift` (so out and back sit side by side). Returns
// { line: the <path>, a: start, b: end }.
function drawLeg(svg, from, to, trim, shift, markerId, dashed) {
  const [x1, y1] = from, [x2, y2] = to;
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const ux = (x2 - x1) / len, uy = (y2 - y1) / len;
  const px = -uy * shift, py = ux * shift;   // to the right of the direction of travel
  const a = [x1 + ux * trim + px, y1 + uy * trim + py];
  const b = [x2 - ux * trim + px, y2 - uy * trim + py];
  return pathLeg(svg, 'M' + a.join(',') + ' L' + b.join(','), markerId, dashed, a, b);
}

function pathLeg(svg, d, markerId, dashed, a, b) {
  const attrs = { d, fill: 'none', stroke: PATH_COLOUR, 'stroke-width': 4.5, 'stroke-linecap': 'round', 'marker-end': 'url(#' + markerId + ')' };
  if (dashed) attrs['stroke-dasharray'] = '9 7';
  return { line: svgEl('path', attrs, svg), a, b };
}

// Smooth curve legs through the points (a closed loop if it ends where it starts).
function drawCurve(svg, pts, markerId) {
  const closed = pts[0].join() === pts[pts.length - 1].join();
  const at = (i) => {
    if (closed) { const n = pts.length - 1; return pts[((i % n) + n) % n]; }
    return pts[Math.max(0, Math.min(pts.length - 1, i))];
  };
  const legs = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = at(i - 1), p1 = pts[i], p2 = pts[i + 1], p3 = at(i + 2);
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    legs.push(pathLeg(svg, 'M' + p1.join(',') + ' C' + c1.join(',') + ' ' + c2.join(',') + ' ' + p2.join(','), markerId, false, p1, p2));
  }
  return legs;
}

// Moves the ball along the legs once, lighting each leg up as it goes.
function animateLegs(svg, legs, ballR) {
  if (!legs.length) return;
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (svg.ballAnim) cancelAnimationFrame(svg.ballAnim);
  const old = svg.querySelector('.demo-ball');
  if (old) old.remove();
  if (reduce) return;
  legs.forEach((l) => l.line.setAttribute('opacity', '0.3'));
  const ball = svgEl('circle', { class: 'demo-ball', r: ballR, fill: '#ffffff', stroke: '#1b3a24', 'stroke-width': 2.5 }, svg);
  const start = performance.now();
  const frame = (now) => {
    const t = Math.max(0, now - start) / LEG_MS;   // the first frame can be timed a little before start
    const i = Math.min(Math.floor(t), legs.length - 1);
    const f = Math.min(1, t - i);
    const path = legs[i].line;
    const point = path.getPointAtLength(path.getTotalLength() * f);
    ball.setAttribute('cx', point.x);
    ball.setAttribute('cy', point.y);
    legs[i].line.setAttribute('opacity', '1');
    if (t < legs.length) svg.ballAnim = requestAnimationFrame(frame);
    else { ball.remove(); legs.forEach((l) => l.line.setAttribute('opacity', '1')); }
  };
  svg.ballAnim = requestAnimationFrame(frame);
}

/* ---------- 1. Routes on the mat ---------- */

function drawMat(drill) {
  const diagram = drill.diagram || {};
  const svg = svgEl('svg', { viewBox: '0 0 300 200', class: 'mat-diagram', role: 'img' });
  const markerId = 'arrow' + (++markerCount);
  arrowMarker(svg, markerId, PATH_COLOUR);

  svgEl('rect', { x: 2, y: 2, width: 296, height: 196, rx: 10, fill: '#2f7a3d' }, svg);
  for (let i = 0; i < 8; i += 2) svgEl('rect', { x: 2 + i * 37, y: 2, width: 37, height: 196, fill: '#348543' }, svg);
  MAT_LINES.forEach(([a, b]) => {
    svgEl('line', { x1: SPOTS[a][0], y1: SPOTS[a][1], x2: SPOTS[b][0], y2: SPOTS[b][1], stroke: 'rgba(255,255,255,0.45)', 'stroke-width': 3 }, svg);
  });

  // Every leg, in order. A leg also done the other way is shifted sideways.
  const order = [];
  (diagram.routes || []).forEach((route) => {
    for (let i = 1; i < route.length; i++) order.push([route[i - 1], route[i]]);
  });
  const has = new Set(order.map(([a, b]) => a + '-' + b));
  const drawn = {};
  const legs = order.map(([a, b]) => {
    const key = a + '-' + b;
    if (drawn[key]) return drawn[key];   // the same leg again: animate on the same arrow
    const shift = has.has(b + '-' + a) ? 6 : 0;
    drawn[key] = drawLeg(svg, SPOTS[a], SPOTS[b], SPOT_R + 3, shift, markerId, diagram.dashed);
    return drawn[key];
  });

  Object.entries(SPOTS).forEach(([n, [x, y]]) => {
    svgEl('circle', { cx: x, cy: y, r: SPOT_R, fill: n === '1' ? '#ffffff' : '#f3d27a', stroke: '#1b3a24', 'stroke-width': 2 }, svg);
    const label = svgEl('text', { x, y: y + 5, 'text-anchor': 'middle', 'font-size': 15, 'font-weight': 800, fill: '#1b3a24' }, svg);
    label.textContent = n;
  });

  svg.replay = diagram.dashed ? null : () => animateLegs(svg, legs, 8);
  return svg;
}

/* ---------- 2. A move on the spot, close up ---------- */

const MOVE_SCALE = 70;   // pixels per ball-width

// onBall: the foot is on top of the ball (see-through, label below the ball).
function drawFoot(svg, x, y, side, working, onBall) {
  const colour = side === 'right' ? '#5aa9e6' : '#f5a04a';
  const g = svgEl('g', { transform: 'translate(' + x + ',' + y + ')' }, svg);
  svgEl('ellipse', { cx: 0, cy: 0, rx: 13, ry: 26, fill: working ? colour : 'none', stroke: colour, 'stroke-width': 3, opacity: onBall ? 0.55 : working ? 0.9 : 0.7 }, g);
  const t = svgEl('text', { x: 0, y: onBall ? 22 : 5, 'text-anchor': 'middle', 'font-size': 14, 'font-weight': 800, fill: working ? '#08140d' : colour }, g);
  t.textContent = side === 'right' ? 'R' : 'L';
}

function drawMove(drill) {
  const g = drill.diagram;
  const pts = g.move.map(([x, y]) => [x * MOVE_SCALE, y * MOVE_SCALE]);
  const feetY = g.feetAt !== undefined ? g.feetAt * MOVE_SCALE : Math.max(...pts.map((p) => p[1])) + 72;
  const feet = [[-30, feetY], [30, feetY]];
  const xs = pts.map((p) => p[0]).concat([-60, 60]);
  const ys = pts.map((p) => p[1]).concat([feetY + 30, feetY - 30]);
  const pad = 26;
  const minX = Math.min(...xs) - pad, maxX = Math.max(...xs) + pad;
  const minY = Math.min(...ys) - pad - 8, maxY = Math.max(...ys) + 22;
  const svg = svgEl('svg', { viewBox: [minX, minY, maxX - minX, maxY - minY].join(' '), class: 'mat-diagram move-diagram', role: 'img' });
  svgEl('rect', { x: minX, y: minY, width: maxX - minX, height: maxY - minY, rx: 10, fill: '#2f7a3d' }, svg);
  const markerId = 'arrow' + (++markerCount);
  arrowMarker(svg, markerId, PATH_COLOUR);

  // His feet. One-foot drills: the left foot stands, and the right foot is
  // drawn on the ball, because it's the one moving it.
  const oneFoot = isOneFoot(drill);
  drawFoot(svg, feet[0][0], feet[0][1], 'left', !oneFoot);
  if (oneFoot) drawFoot(svg, pts[0][0], pts[0][1] + 12, 'right', true, true);
  else drawFoot(svg, feet[1][0], feet[1][1], 'right', true);

  // Where the ball starts.
  svgEl('circle', { cx: pts[0][0], cy: pts[0][1], r: 13, fill: 'none', stroke: '#ffffff', 'stroke-width': 2, 'stroke-dasharray': '4 3' }, svg);

  if (drill.diagram.curve) {
    const legs = drawCurve(svg, pts, markerId);
    svgEl('circle', { cx: pts[0][0], cy: pts[0][1], r: 11, fill: '#ffffff', stroke: '#1b3a24', 'stroke-width': 2.5 }, svg);
    svg.replay = () => animateLegs(svg, legs, 11);
    return svg;
  }

  const has = new Set();
  for (let i = 1; i < pts.length; i++) has.add(pts[i - 1].join() + '>' + pts[i].join());
  const legs = [];
  for (let i = 1; i < pts.length; i++) {
    const back = has.has(pts[i].join() + '>' + pts[i - 1].join());
    const leg = drawLeg(svg, pts[i - 1], pts[i], 15, back ? 7 : 0, markerId, false);
    legs.push(leg);
    // Step number in the middle of the leg.
    const mx = (leg.a[0] + leg.b[0]) / 2, my = (leg.a[1] + leg.b[1]) / 2;
    const len = Math.hypot(leg.b[0] - leg.a[0], leg.b[1] - leg.a[1]) || 1;
    const nx = -(leg.b[1] - leg.a[1]) / len, ny = (leg.b[0] - leg.a[0]) / len;
    const off = back ? 18 : 15;
    svgEl('circle', { cx: mx + nx * off, cy: my + ny * off, r: 10, fill: '#1b3a24', stroke: PATH_COLOUR, 'stroke-width': 2 }, svg);
    const t = svgEl('text', { x: mx + nx * off, y: my + ny * off + 5, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 800, fill: '#ffffff' }, svg);
    t.textContent = String(i);
  }
  // The ball, at the start.
  svgEl('circle', { cx: pts[0][0], cy: pts[0][1], r: 11, fill: '#ffffff', stroke: '#1b3a24', 'stroke-width': 2.5 }, svg);
  svg.replay = () => animateLegs(svg, legs, 11);
  return svg;
}

/* ---------- What the intro screen uses ---------- */

// The numbered steps, in words (from "steps" in the diagram), or [].
function diagramSteps(drill) {
  return (drill.diagram && drill.diagram.steps) || [];
}

// Returns an <svg>. svg.replay() plays the animation (null if none).
function matDiagram(drill) {
  const svg = drill.diagram && drill.diagram.move ? drawMove(drill) : drawMat(drill);
  svg.setAttribute('aria-label', 'Diagram: ' + diagramCaption(drill));
  return svg;
}

// The line under the picture.
function diagramCaption(drill) {
  const d = drill.diagram;
  if (d && d.caption) return d.caption;
  if (!d) return 'On the spot, with the ball on 1.';
  if (d.move) {
    return 'Close up, from above. You face up the picture.' +
      (isOneFoot(drill) ? ' Right foot on the ball, left foot standing. Mirror it for the left foot.' : '');
  }
  if (d.dashed) return 'When a number is called: 1 → that number → back to 1.';
  return 'In order: ' + d.routes.map((r) => r.join(' → ')).join(', then ') + '.';
}
