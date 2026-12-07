/*
  Loads drills.json and checks each drill is written correctly.
  A drill with a mistake is left out (and listed on the iPad checklist page),
  so one typo can't break the app.
*/

const DEFAULT_SETTINGS = {
  getReadySeconds: 5, switchSeconds: 8, repSeconds: 4, restSeconds: 20,
  whistle: false, voiceLeadMs: 0, warmUpDrillId: ''
};
const LEVELS = ['core', 'challenge'];
const FOOT_MODES = ['right', 'left', 'alternating', 'combined'];

function isOneFoot(drill) {
  return drill.footMode === 'right' || drill.footMode === 'left';
}

// Returns a list of problems with one drill (empty list = fine).
function checkDrill(d) {
  const problems = [];
  const isText = (v) => typeof v === 'string' && v.trim() !== '';
  const isPositive = (v) => typeof v === 'number' && v > 0;
  if (!isText(d.id)) problems.push('missing "id"');
  if (!isText(d.name)) problems.push('missing "name"');
  if (!LEVELS.includes(d.level)) problems.push('"level" must be one of: ' + LEVELS.join(', '));
  if (!FOOT_MODES.includes(d.footMode)) problems.push('"footMode" must be one of: ' + FOOT_MODES.join(', '));
  const dur = d.duration || {};
  if (isPositive(dur.seconds) === isPositive(dur.reps)) problems.push('"duration" needs either { "seconds": N } or { "reps": N }');
  if (!Array.isArray(d.cues) || !d.cues.every(isText)) problems.push('"cues" must be a list of text');
  if (!isText(d.metric)) problems.push('missing "metric"');
  if (!Array.isArray(d.progression)) problems.push('"progression" must be a list');
  if (d.calls !== undefined) {
    const c = d.calls;
    const every = c && c.everySeconds;
    if (!Array.isArray(every) || every.length !== 2 || !every.every(isPositive)) problems.push('"calls.everySeconds" must be [min, max]');
    const list = c && (c.say || c.show);
    if (!Array.isArray(list) || list.length === 0 || !list.every(isText)) problems.push('"calls" needs a "say" or "show" list');
    if (c && c.firstAfterSeconds !== undefined && !(c.firstAfterSeconds >= 0)) problems.push('"calls.firstAfterSeconds" must be a number');
  }
  if (d.diagram !== undefined) {
    const g = d.diagram || {};
    const isSpot = (n) => Number.isInteger(n) && n >= 1 && n <= 6;
    const isPoint = (p) => Array.isArray(p) && p.length === 2 && p.every((v) => typeof v === 'number' && Math.abs(v) <= 4);
    if (g.move !== undefined) {
      if (!Array.isArray(g.move) || g.move.length < 2 || !g.move.every(isPoint)) problems.push('"diagram.move" must be a list of [x, y] points, like [[0, 0], [0, 1]]');
      if (g.steps !== undefined && (!Array.isArray(g.steps) || !g.steps.every(isText))) problems.push('"diagram.steps" must be a list of text');
    } else if (!Array.isArray(g.routes) || !g.routes.every((r) => Array.isArray(r) && r.length >= 2 && r.every(isSpot))) {
      problems.push('"diagram.routes" must be lists of spot numbers 1 to 6, like [[1, 4, 1]]');
    }
  }
  return problems;
}

// Loads the file. Returns { settings, drills, problems }.
async function loadDrills() {
  const res = await fetch('drills.json');
  if (!res.ok) throw new Error('Could not load drills.json (' + res.status + ')');
  const data = await res.json();
  const settings = Object.assign({}, DEFAULT_SETTINGS, data.settings || {});
  const drills = [];
  const problems = [];
  const seen = new Set();
  (data.drills || []).forEach((d, i) => {
    const issues = checkDrill(d);
    if (d.id && seen.has(d.id)) issues.push('the id "' + d.id + '" is used twice');
    if (issues.length) {
      problems.push('Drill ' + (i + 1) + ' (' + (d.name || d.id || 'no name') + '): ' + issues.join('; '));
    } else {
      seen.add(d.id);
      drills.push(d);
    }
  });
  return { settings, drills, problems };
}

/* ---------- Words for the screen ---------- */

function footModeLabel(drill) {
  if (isOneFoot(drill)) return 'One foot';
  return drill.footMode === 'alternating' ? 'Both feet, alternating' : 'Both feet, combined';
}

function durationLabel(drill) {
  const each = isOneFoot(drill) ? ' each foot' : '';
  if (drill.duration.reps) return drill.duration.reps + ' reps' + each;
  return drill.duration.seconds + ' sec' + each;
}
