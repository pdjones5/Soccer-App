/*
  Today's routine: an optional warm-up, then 4 one-foot drills and
  4 both-feet drills, taking turns, with a short rest between drills.

  - Core drills only, or Core and Challenge if the parent picks that level.
  - A different mix each day. The day's date picks the mix, so the routine
    is the same all day (if he opens it twice, it doesn't change).
  - It never looks at what he did before. No data about him changes it.
  - One-foot drills start with his weaker foot (set on the checklist page).
*/

const ROUTINE_ONE_FOOT = 4;
const ROUTINE_BOTH_FEET = 4;
const BRIEFING_SECONDS = 10;   // rough time the coach takes to read out a drill

// Simple repeatable random numbers from a seed (the date).
function seededRandom(seed) {
  let a = seed;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function todaySeed(date) {
  const d = date || new Date();
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

function shuffled(list, random) {
  const copy = list.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// Returns { warmUp: drill or null, drills: [drill, ...] }.
// level: 'core' (Core drills only) or 'mixed' (Core and Challenge).
function buildRoutine(drills, settings, date, level) {
  const random = seededRandom(todaySeed(date));
  const warmUp = drills.find((d) => d.id === settings.warmUpDrillId) || null;
  const core = drills.filter((d) => (level === 'mixed' || d.level === 'core') && d !== warmUp);
  const oneFoot = shuffled(core.filter(isOneFoot), random).slice(0, ROUTINE_ONE_FOOT);
  // Both feet: at least one alternating and one combined drill, if there are any.
  const alternating = shuffled(core.filter((d) => d.footMode === 'alternating'), random);
  const combined = shuffled(core.filter((d) => d.footMode === 'combined'), random);
  const bothFeet = [];
  if (alternating.length) bothFeet.push(alternating.shift());
  if (combined.length) bothFeet.push(combined.shift());
  shuffled(alternating.concat(combined), random).forEach((d) => {
    if (bothFeet.length < ROUTINE_BOTH_FEET) bothFeet.push(d);
  });
  const ordered = [];
  const both = shuffled(bothFeet, random);
  for (let i = 0; i < Math.max(oneFoot.length, both.length); i++) {
    if (oneFoot[i]) ordered.push(oneFoot[i]);
    if (both[i]) ordered.push(both[i]);
  }
  return { warmUp, drills: ordered };
}

// Seconds one drill takes, roughly.
function drillSeconds(drill, settings) {
  const sets = isOneFoot(drill) ? 2 : 1;
  const set = drill.duration.reps ? drill.duration.reps * settings.repSeconds : drill.duration.seconds;
  return BRIEFING_SECONDS + settings.getReadySeconds + sets * set + (sets - 1) * settings.switchSeconds;
}

// Minutes the whole routine takes, roughly (rounded).
function routineMinutes(list, settings) {
  const seconds = list.reduce((sum, d) => sum + drillSeconds(d, settings), 0) +
    Math.max(0, list.length - 1) * settings.restSeconds;
  return Math.max(1, Math.round(seconds / 60));
}
