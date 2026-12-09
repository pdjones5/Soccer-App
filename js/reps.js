/*
  Rep counting for patterned drills (used by the Camera lab only, for now).

  Two small parts:

  1. Spot tracker: which mat spot he's on, from where his feet are.
     The spots' places in the picture come from "Mark spots" in the lab
     (he stands on each spot and the parent taps its button).
     He's "on" a spot when his feet are within ENTER leg lengths of it, and
     stays on it until they're more than LEAVE away (so wobbling at the edge
     doesn't flicker between on and off).

  2. Rep counter: a drill's routes come from drills.json, e.g. [1, 4, 1].
     Each new spot he reaches is added to his trail. When the end of the
     trail matches a route exactly, that's one rep. Back-to-back reps can
     share the spot where one ends and the next begins (1-4-1-4-1 = 2 reps).
     If a spot is missed, that rep isn't counted; the trail shows what was seen.
*/

const SPOT_TRACK = { ENTER: 0.6, LEAVE: 0.9 };

function makeSpotTracker() {
  let spots = {};      // { '1': { x, y }, ... } in pixels
  let current = null;  // spot number he's on, or null

  return {
    setSpots(s) { spots = s || {}; if (current !== null && !spots[current]) current = null; },
    // feet: { x, y } in pixels or null; leg: leg length in pixels.
    // Returns the spot number when he arrives on a new spot, otherwise null.
    update(feet, leg) {
      if (!feet || !(leg > 0)) return null;
      const dist = (n) => Math.hypot(feet.x - spots[n].x, feet.y - spots[n].y) / leg;
      if (current !== null && dist(current) <= SPOT_TRACK.LEAVE) return null;   // still on it
      current = null;
      let best = null;
      Object.keys(spots).forEach((n) => {
        if (dist(n) <= SPOT_TRACK.ENTER && (best === null || dist(n) < dist(best))) best = n;
      });
      if (best === null) return null;
      current = best;
      return Number(best);
    },
    get current() { return current === null ? null : Number(current); },
    reset() { current = null; }
  };
}

function makeRepCounter(routes) {
  let trail = [];       // spots reached, in order (no repeats in a row)
  let lastEnd = -1;     // trail index where the last counted rep ended
  let reps = 0;

  return {
    // He reached a spot. Returns true if that finished a rep.
    visit(spot) {
      if (trail[trail.length - 1] === spot) return false;
      trail.push(spot);
      const end = trail.length - 1;
      const done = routes.some((route) => {
        const start = end - route.length + 1;
        if (start < 0 || start < lastEnd) return false;   // may share only the last rep's final spot
        return route.every((s, i) => trail[start + i] === s);
      });
      if (done) { reps += 1; lastEnd = end; }
      return done;
    },
    get reps() { return reps; },
    get trail() { return trail.slice(); },
    reset() { trail = []; lastEnd = -1; reps = 0; }
  };
}

// Drills whose diagram is a route he actually travels (not the dashed "look at" ones).
function countableRoutes(drill) {
  const d = drill && drill.diagram;
  return d && d.routes && !d.dashed ? d.routes : null;
}
