/*
  Draws a small picture of the mat for a drill's intro screen, from the
  drill's optional "diagram" in drills.json:

    "diagram": { "routes": [[1, 4, 1]] }
        Arrows from spot to spot, in order: here 1 → 4 → back to 1.
    "diagram": { "routes": [[1, 2], [1, 3]], "dashed": true }
        Dashed lines: "one of these, when it's called".

  No diagram: the drill is done on the spot, so the picture shows the ball
  on 1.

  The mat (as printed): 1 is the bottom middle, 2 bottom-left, 3 top-left,
  4 top-middle, 5 top-right, 6 bottom-right. Lines run round the edge, and
  from 1 up to 3, 4 and 5.
*/

const SPOTS = {
  1: [150, 172], 2: [28, 172], 3: [28, 28], 4: [150, 28], 5: [272, 28], 6: [272, 172]
};
const SPOT_R = 13;
const MAT_LINES = [[1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 1], [1, 3], [1, 4], [1, 5]];

// Returns an <svg> element.
function matDiagram(drill) {
  const NS = 'http://www.w3.org/2000/svg';
  const make = (tag, attrs, parent) => {
    const el = document.createElementNS(NS, tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    if (parent) parent.appendChild(el);
    return el;
  };
  const svg = make('svg', { viewBox: '0 0 300 200', class: 'mat-diagram', role: 'img' });
  const diagram = drill.diagram || null;
  svg.setAttribute('aria-label', diagram ? 'Mat diagram: where to dribble' : 'Mat diagram: on the spot, on 1');

  const defs = make('defs', {}, svg);
  const marker = make('marker', { id: 'arrow', viewBox: '0 0 10 10', refX: '8', refY: '5', markerWidth: '4', markerHeight: '4', orient: 'auto-start-reverse' }, defs);
  make('path', { d: 'M0,0 L10,5 L0,10 z', fill: '#ff9a3c' }, marker);

  // The mat: green stripes and its printed white lines.
  make('rect', { x: 2, y: 2, width: 296, height: 196, rx: 10, fill: '#2f7a3d' }, svg);
  for (let i = 0; i < 8; i += 2) make('rect', { x: 2 + i * 37, y: 2, width: 37, height: 196, fill: '#348543' }, svg);
  MAT_LINES.forEach(([a, b]) => {
    make('line', { x1: SPOTS[a][0], y1: SPOTS[a][1], x2: SPOTS[b][0], y2: SPOTS[b][1], stroke: 'rgba(255,255,255,0.45)', 'stroke-width': 3 }, svg);
  });

  // The drill's path. A stretch done both ways gets an arrow at each end.
  if (diagram && diagram.routes) {
    const legs = {};
    diagram.routes.forEach((route) => {
      for (let i = 1; i < route.length; i++) {
        const a = route[i - 1], b = route[i];
        const back = b + '-' + a;
        if (legs[back]) legs[back].both = true;
        else if (!legs[a + '-' + b]) legs[a + '-' + b] = { a, b, both: false };
      }
    });
    Object.values(legs).forEach(({ a, b, both }) => {
      const [x1, y1] = SPOTS[a], [x2, y2] = SPOTS[b];
      const len = Math.hypot(x2 - x1, y2 - y1);
      const ux = (x2 - x1) / len, uy = (y2 - y1) / len;
      const gap = SPOT_R + 4;
      const attrs = {
        x1: x1 + ux * gap, y1: y1 + uy * gap, x2: x2 - ux * gap, y2: y2 - uy * gap,
        stroke: '#ff9a3c', 'stroke-width': 5, 'stroke-linecap': 'round', 'marker-end': 'url(#arrow)'
      };
      if (both) attrs['marker-start'] = 'url(#arrow)';
      if (diagram.dashed) attrs['stroke-dasharray'] = '9 7';
      make('line', attrs, svg);
    });
  }

  // The numbered spots. 1 is where the ball starts.
  Object.entries(SPOTS).forEach(([n, [x, y]]) => {
    const isStart = n === '1';
    make('circle', { cx: x, cy: y, r: SPOT_R, fill: isStart ? '#ffffff' : '#f3d27a', stroke: '#1b3a24', 'stroke-width': 2 }, svg);
    const label = make('text', { x, y: y + 5, 'text-anchor': 'middle', 'font-size': 15, 'font-weight': 800, fill: '#1b3a24' }, svg);
    label.textContent = n;
  });
  return svg;
}

// A short line under the picture.
function diagramCaption(drill) {
  if (!drill.diagram) return 'On the spot, with the ball on 1.';
  return drill.diagram.dashed ? 'Dashed: go when that number is called.' : 'Follow the arrows.';
}
