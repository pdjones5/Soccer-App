/*
  Parent-only numbers, worked out from the event log (js/events.js) and his
  counts (js/bests.js). Only the parent view uses these. Nothing on his side
  of the app reads them, and they never change what he sees.

  These are clues, not scores: more time in the app is not success, and a
  streak ending is not failure.
*/

const DAY_MS = 24 * 60 * 60 * 1000;
const TARGET_MIN = 10;   // session length target: 10 to 15 minutes
const TARGET_MAX = 15;

function dayKey(ts) {
  const d = new Date(ts);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function startOfDay(ts) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

// Monday 00:00 of the week ts is in.
function startOfWeek(ts) {
  const d = new Date(startOfDay(ts));
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

// Whole days between two day starts (safe across clock changes).
function daysBetween(a, b) { return Math.round((startOfDay(b) - startOfDay(a)) / DAY_MS); }

// Sessions that ended: [{ start, end, durationMs, events: [...] }], oldest first.
function getSessions(events) {
  const sessions = [];
  let open = null;
  events.slice().sort((a, b) => a.ts - b.ts).forEach((e) => {
    if (e.type === 'session_start') {
      open = { start: e.ts, events: [] };
    } else if (e.type === 'session_end') {
      if (open) sessions.push({ start: open.start, end: e.ts, durationMs: e.durationMs || e.ts - open.start, events: open.events });
      open = null;
    } else if (open) {
      open.events.push(e);
    }
  });
  return sessions;
}

// Sessions and minutes for each of the last `weeks` weeks, newest first.
function weeklySummary(sessions, weeks, now) {
  const thisWeek = startOfWeek(now);
  const rows = [];
  for (let i = 0; i < weeks; i++) {
    const from = new Date(thisWeek);
    from.setDate(from.getDate() - 7 * i);
    const to = new Date(from);
    to.setDate(to.getDate() + 7);
    const inWeek = sessions.filter((s) => s.start >= from.getTime() && s.start < to.getTime());
    const ms = inWeek.reduce((sum, s) => sum + s.durationMs, 0);
    rows.push({ weekStart: from.getTime(), sessions: inWeek.length, minutes: ms / 60000, days: new Set(inWeek.map((s) => dayKey(s.start))).size });
  }
  return rows;
}

// Session length against the 10 to 15 minute target, over the last `days` days.
function sessionLengths(sessions, days, now) {
  const recent = sessions.filter((s) => s.start >= now - days * DAY_MS);
  const minutes = recent.map((s) => s.durationMs / 60000);
  return {
    count: recent.length,
    average: minutes.length ? minutes.reduce((a, b) => a + b, 0) / minutes.length : 0,
    under: minutes.filter((m) => m < TARGET_MIN).length,
    onTarget: minutes.filter((m) => m >= TARGET_MIN && m <= TARGET_MAX).length,
    over: minutes.filter((m) => m > TARGET_MAX).length
  };
}

// Coming back: days used, streaks and gaps.
function returnPattern(sessions, now) {
  const days = Array.from(new Set(sessions.map((s) => startOfDay(s.start)))).sort((a, b) => a - b);
  const result = { daysUsed: days.length, currentStreak: 0, longestStreak: 0, weeksInARow: 0, daysSinceLast: null, cameBackAfterGap: 0, longestGap: 0 };
  if (!days.length) return result;

  let run = 1;
  result.longestStreak = 1;
  for (let i = 1; i < days.length; i++) {
    const gap = daysBetween(days[i - 1], days[i]);
    run = gap === 1 ? run + 1 : 1;
    result.longestStreak = Math.max(result.longestStreak, run);
    if (gap >= 3) result.cameBackAfterGap += 1;          // back after 2+ days off
    result.longestGap = Math.max(result.longestGap, gap - 1);   // days off in between
  }
  result.daysSinceLast = daysBetween(days[days.length - 1], now);
  result.currentStreak = result.daysSinceLast <= 1 ? run : 0;

  // Weeks in a row with at least one session, counting back from this week (or last week).
  const weeks = new Set(days.map(startOfWeek));
  let week = startOfWeek(now);
  if (!weeks.has(week)) week = startOfWeek(week - DAY_MS);
  while (weeks.has(week)) {
    result.weeksInARow += 1;
    week = startOfWeek(week - DAY_MS);
  }
  return result;
}

// Per drill: how often started (by his choice or in a routine), finished,
// stopped early, and repeated in the same session.
function drillSummary(events, sessions) {
  const rows = {};
  const row = (id) => rows[id] || (rows[id] = { drillId: id, starts: 0, byChoice: 0, inRoutine: 0, completed: 0, abandoned: 0, repeats: 0, lastAt: 0 });
  events.forEach((e) => {
    if (!e.drillId) return;
    if (e.type === 'drill_start') {
      const r = row(e.drillId);
      r.starts += 1;
      if (e.inRoutine) r.inRoutine += 1; else r.byChoice += 1;
      r.lastAt = Math.max(r.lastAt, e.ts);
    }
    if (e.type === 'drill_complete') row(e.drillId).completed += 1;
    if (e.type === 'drill_abandon') row(e.drillId).abandoned += 1;
  });
  sessions.forEach((s) => {
    const seen = {};
    s.events.filter((e) => e.type === 'drill_start').forEach((e) => {
      if (seen[e.drillId]) row(e.drillId).repeats += 1;
      seen[e.drillId] = true;
    });
  });
  return Object.values(rows).sort((a, b) => b.starts - a.starts);
}

// His counts over time, per drill and foot: [{ drillId, side, entries: [{ts, count}], first, best, latest }].
function countsOverTime(counts) {
  const groups = {};
  counts.slice().sort((a, b) => a.ts - b.ts).forEach((c) => {
    const key = c.drillId + '|' + c.side;
    (groups[key] = groups[key] || { drillId: c.drillId, side: c.side, entries: [] }).entries.push({ ts: c.ts, count: c.count });
  });
  return Object.values(groups).map((g) => Object.assign(g, {
    first: g.entries[0],
    latest: g.entries[g.entries.length - 1],
    best: Math.max(...g.entries.map((e) => e.count))
  }));
}
