/*
  Personal bests. After a drill he can type in a count he made himself
  (touches, laps, clean reps...), one per foot for one-foot drills. It's
  optional. Nothing reminds him, and nothing changes because of it.

  Stored on this iPad only. Each count is kept; his best for a drill and
  foot is the highest one. A new best is logged as a personal_best event:
  { drillId, reps: the count, footMode: 'right' / 'left' for one-foot
  drills, or the drill's footMode for both-feet drills }.
*/

const COUNTS_KEY = 'footwork.counts.v1';

function getCounts() {
  try { return JSON.parse(localStorage.getItem(COUNTS_KEY)) || []; } catch (e) { return []; }
}

// His best count for a drill and side ('right', 'left' or 'both'), or null.
function bestCount(drillId, side) {
  const counts = getCounts().filter((c) => c.drillId === drillId && c.side === side);
  return counts.length ? Math.max(...counts.map((c) => c.count)) : null;
}

// Save one count. Returns true if it's a new best.
function addCount(drill, side, count) {
  const before = bestCount(drill.id, side);
  const counts = getCounts();
  counts.push({ ts: Date.now(), drillId: drill.id, side, count });
  localStorage.setItem(COUNTS_KEY, JSON.stringify(counts));
  const isBest = before === null || count > before;
  if (isBest) logEvent('personal_best', { drillId: drill.id, reps: count, footMode: side === 'both' ? drill.footMode : side });
  return isBest;
}

// The sides he can enter a count for.
function countSides(drill) {
  return isOneFoot(drill) ? ['right', 'left'] : ['both'];
}
