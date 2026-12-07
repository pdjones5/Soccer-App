/*
  Event log, kept on this iPad only (for now).

  Every event has the same shape, so it can be synced later without changes:
    { id, ts, type, drillId?, durationMs?, reps?, footMode?, inRoutine? }

  inRoutine: true on drill_start when the drill was part of today's routine
  (so the parent view can tell drills he picked himself from routine ones).

  Types: session_start, drill_start, drill_complete, drill_abandon,
         session_end, personal_best

  No name and nothing personal is ever stored in an event. logEvent() only
  keeps the fields listed in ALLOWED_FIELDS, so nothing else can slip in.
*/

const EVENTS_KEY = 'footwork.events.v1';
const EVENT_TYPES = ['session_start', 'drill_start', 'drill_complete', 'drill_abandon', 'session_end', 'personal_best'];
const ALLOWED_FIELDS = ['drillId', 'durationMs', 'reps', 'footMode', 'inRoutine'];

function newId() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

function getEvents() {
  try { return JSON.parse(localStorage.getItem(EVENTS_KEY)) || []; } catch (e) { return []; }
}

// fields: any of drillId, durationMs, reps, footMode, inRoutine. ts: optional time (defaults to now).
function logEvent(type, fields, ts) {
  if (!EVENT_TYPES.includes(type)) throw new Error('Unknown event type: ' + type);
  const event = { id: newId(), ts: ts || Date.now(), type };
  ALLOWED_FIELDS.forEach((key) => {
    if (fields && fields[key] !== undefined && fields[key] !== null) event[key] = fields[key];
  });
  const events = getEvents();
  events.push(event);
  try { localStorage.setItem(EVENTS_KEY, JSON.stringify(events)); } catch (e) { console.warn('Could not save event', e); }
  return event;
}
