/*
  Parent tools for the data kept on this iPad: backup (export and import)
  and clear-all-data.

  The backup file holds the event log, his counts and the parent settings.
  It does NOT hold his name: the name never leaves this iPad.
*/

const BACKUP_APP = 'footwork-mat';

// Everything the app keeps starts with "footwork." in local storage.
function appStorageKeys() {
  const keys = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith('footwork.')) keys.push(key);
  }
  return keys;
}

function makeBackup() {
  const profile = getProfile();
  return {
    app: BACKUP_APP,
    backupVersion: 1,
    exportedAt: new Date().toISOString(),
    events: getEvents(),
    counts: getCounts(),
    settings: { weakerFoot: profile.weakerFoot, routineLevel: profile.routineLevel }
  };
}

// Saves the backup file: the iPad's share sheet ("Save to Files"), or a download.
async function exportBackup() {
  const text = JSON.stringify(makeBackup(), null, 1);
  const name = 'footwork-backup-' + new Date().toISOString().slice(0, 10) + '.json';
  const file = new File([text], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return 'shared';
    } catch (e) {
      if (e.name === 'AbortError') return 'cancelled';
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  document.body.appendChild(link);
  link.click();
  setTimeout(() => { URL.revokeObjectURL(link.href); link.remove(); }, 1000);
  return 'downloaded';
}

// Adds a backup's events and counts to what's on this iPad (nothing is
// lost or doubled: items already here are skipped). Returns a summary.
function importBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch (e) { throw new Error('That file is not a backup from this app.'); }
  if (!data || data.app !== BACKUP_APP || !Array.isArray(data.events)) throw new Error('That file is not a backup from this app.');

  const events = getEvents();
  const haveIds = new Set(events.map((e) => e.id));
  let newEvents = 0;
  data.events.forEach((e) => {
    if (!e || !e.id || haveIds.has(e.id) || !EVENT_TYPES.includes(e.type) || typeof e.ts !== 'number') return;
    const clean = { id: String(e.id), ts: e.ts, type: e.type };
    ALLOWED_FIELDS.forEach((key) => { if (e[key] !== undefined && e[key] !== null) clean[key] = e[key]; });
    events.push(clean);
    haveIds.add(clean.id);
    newEvents += 1;
  });
  events.sort((a, b) => a.ts - b.ts);
  localStorage.setItem(EVENTS_KEY, JSON.stringify(events));

  const counts = getCounts();
  const countKey = (c) => c.ts + '|' + c.drillId + '|' + c.side;
  const haveCounts = new Set(counts.map(countKey));
  let newCounts = 0;
  (data.counts || []).forEach((c) => {
    if (!c || typeof c.ts !== 'number' || typeof c.count !== 'number' || haveCounts.has(countKey(c))) return;
    counts.push({ ts: c.ts, drillId: String(c.drillId), side: String(c.side), count: c.count });
    haveCounts.add(countKey(c));
    newCounts += 1;
  });
  counts.sort((a, b) => a.ts - b.ts);
  localStorage.setItem(COUNTS_KEY, JSON.stringify(counts));

  if (data.settings) saveProfile(Object.assign(getProfile(), data.settings));
  if (typeof resendEverything === 'function') resendEverything();   // the lists were re-sorted
  return { newEvents, newCounts };
}

// Start fresh (e.g. before the first real use): clears the event log, his
// counts, any open session or drill and test leftovers. Keeps his name,
// settings, the passcode and phone sync.
function startFresh() {
  [EVENTS_KEY, COUNTS_KEY, 'footwork.session', 'footwork.activeDrill', 'footwork.lastError',
    'footwork.missingClips', 'footwork.checks.v1'].forEach((key) => localStorage.removeItem(key));
  if (typeof resendEverything === 'function') resendEverything();   // sync starts from the new, empty log
}

// Deletes everything the app keeps on this iPad: event log, counts, his name,
// settings, the parent passcode and test results. The app's offline files stay.
function clearAllData() {
  appStorageKeys().forEach((key) => localStorage.removeItem(key));
  try { sessionStorage.clear(); } catch (e) { /* ignore */ }
}
