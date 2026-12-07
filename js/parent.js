/*
  Parent view: parent-only numbers, settings, backup and delete-all.
  Everything here is behind the passcode (js/gate.js).
*/

function $(id) { return document.getElementById(id); }

let drillNames = {};

function drillName(id) { return drillNames[id] || id; }

function shortDate(ts) {
  return new Date(ts).toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function minutesText(m) {
  if (m < 1 && m > 0) return '<1 min';
  return Math.round(m) + ' min';
}

function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }

// Fills a <table> from a header row and data rows (all text, never HTML).
function fillTable(table, head, rows, emptyText) {
  table.innerHTML = '';
  if (!rows.length) {
    const tr = table.insertRow();
    const td = tr.insertCell();
    td.colSpan = head.length;
    td.className = 'empty';
    td.textContent = emptyText;
    return;
  }
  const thead = table.createTHead().insertRow();
  head.forEach((h) => { const th = document.createElement('th'); th.textContent = h; thead.appendChild(th); });
  const body = table.createTBody();
  rows.forEach((cells) => {
    const tr = body.insertRow();
    cells.forEach((c) => {
      const td = tr.insertCell();
      if (c && typeof c === 'object') { td.textContent = c.text; if (c.flag) td.className = 'flag'; }
      else td.textContent = c;
    });
  });
}

function addLines(container, lines) {
  container.innerHTML = '';
  lines.forEach((text) => {
    const p = document.createElement('p');
    p.textContent = text;
    container.appendChild(p);
  });
}

/* ---------- The numbers ---------- */

// source: { events, counts, label } — this device's data, or data synced from the iPad.
function drawMetrics(source) {
  if (source) shown = source;
  const now = Date.now();
  const events = shown ? shown.events : getEvents();
  const counts = shown ? shown.counts : getCounts();
  $('showing').textContent = 'Showing: ' + (shown ? shown.label : 'the data on this device') + '.';
  const sessions = getSessions(events);

  // Weeks
  const weeks = weeklySummary(sessions, 8, now);
  fillTable($('weeks-table'), ['Week of', 'Sessions', 'Days', 'Time in app'],
    weeks.map((w, i) => [i === 0 ? 'This week' : shortDate(w.weekStart), String(w.sessions), String(w.days), w.sessions ? minutesText(w.minutes) : '–']),
    'No sessions yet.');

  // Session length
  const len = sessionLengths(sessions, 28, now);
  addLines($('lengths'), len.count ? [
    plural(len.count, 'session') + ', ' + minutesText(len.average) + ' on average.',
    'Target 10 to 15 min: ' + len.onTarget + ' on target, ' + len.under + ' shorter, ' + len.over + ' longer.'
  ] : ['No finished sessions in the last 4 weeks.']);

  // Coming back
  const r = returnPattern(sessions, now);
  addLines($('returns'), r.daysUsed ? [
    'Last used: ' + (r.daysSinceLast === 0 ? 'today' : r.daysSinceLast === 1 ? 'yesterday' : r.daysSinceLast + ' days ago') + '. Used on ' + plural(r.daysUsed, 'day') + ' in all.',
    'Days in a row: ' + r.currentStreak + ' now, ' + r.longestStreak + ' at most. Weeks in a row: ' + r.weeksInARow + '.',
    'Came back after 2+ days off: ' + plural(r.cameBackAfterGap, 'time') + '. Longest break: ' + plural(r.longestGap, 'day') + '.'
  ] : ['Nothing yet. A session counts once he taps "Done for today" (or 30 minutes after his last drill).']);

  // Drills
  const drillRows = drillSummary(events, sessions);
  fillTable($('drills-table'), ['Drill', 'Started', 'His pick', 'In routine', 'Finished', 'Stopped early', 'Repeats', 'Last'],
    drillRows.map((d) => {
      const oftenStopped = d.starts >= 2 && d.abandoned / d.starts >= 0.5;
      return [drillName(d.drillId), String(d.starts), String(d.byChoice), String(d.inRoutine), String(d.completed),
        { text: String(d.abandoned) + (oftenStopped ? ' (often)' : ''), flag: oftenStopped }, String(d.repeats), shortDate(d.lastAt)];
    }),
    'No drills yet.');

  // Counts
  const groups = countsOverTime(counts);
  fillTable($('counts-table'), ['Drill', 'Foot', 'First', 'Best', 'Latest', 'Entries'],
    groups.map((g) => {
      const metric = (drillById[g.drillId] && drillById[g.drillId].metric) || '';
      return [drillName(g.drillId), g.side === 'both' ? 'Both' : g.side === 'left' ? 'Left' : 'Right',
        g.first.count + ' (' + shortDate(g.first.ts) + ')', g.best + ' ' + metric,
        g.latest.count + ' (' + shortDate(g.latest.ts) + ')', String(g.entries.length)];
    }),
    'No counts yet.');

  const bytes = appStorageKeys().reduce((sum, k) => sum + (localStorage.getItem(k) || '').length, 0);
  $('data-size').textContent = plural(getEvents().length, 'event') + ' saved on this device (' + Math.ceil(bytes / 1024) + ' KB).';
}

let shown = null;   // null = this device's own data

/* ---------- Phone sync ---------- */

function agoText(ts) {
  return new Date(ts).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function drawSync() {
  const ready = syncConfigured();
  $('sync-not-set-up').hidden = ready;
  $('sync-ready').hidden = !ready;
  if (!ready) return;
  const state = getSyncState();
  const waiting = unsentCount();
  $('sync-status').textContent = !state.on ? 'Sync is off on this device.'
    : 'Sync is on. ' + (state.lastSentAt ? 'Last sent ' + agoText(state.lastSentAt) + '. ' : 'Nothing sent yet. ') +
      (waiting ? waiting + ' waiting to send.' : 'Everything is sent.') +
      (state.lastError && (!state.lastSentAt || state.lastErrorAt > state.lastSentAt) ? ' Last try failed: ' + state.lastError : '');
  $('sync-on').hidden = state.on;
  $('sync-now').hidden = !state.on;
  $('sync-off').hidden = !state.on;
  const signedIn = parentSignedIn();
  $('signin-form').hidden = signedIn;
  $('signed-in').hidden = !signedIn;
  if (signedIn) $('signed-in-as').textContent = 'Signed in as ' + parentEmail() + '.';
}

function syncNote(text) { $('sync-note').textContent = text; }

async function sendNow() {
  syncNote('Sending…');
  try {
    const sent = await syncNow();
    syncNote('Sent ' + plural(sent.events, 'event') + ' and ' + plural(sent.counts, 'count') + '.');
  } catch (e) {
    syncNote('Could not send (' + e.message + '). It will try again next time the app opens.');
  }
  drawSync();
}

async function showSynced() {
  syncNote('Loading…');
  try {
    const data = await loadSyncedData();
    drawMetrics({ events: data.events, counts: data.counts, label: 'data synced from the iPad, loaded ' + agoText(Date.now()) });
    syncNote('Loaded ' + plural(data.events.length, 'event') + '.');
    window.scrollTo(0, 0);
  } catch (e) {
    syncNote('Could not load (' + e.message + ').');
  }
}

$('sync-on').addEventListener('click', () => { saveSyncState({ on: true }); sendNow(); });
$('sync-now').addEventListener('click', sendNow);
$('sync-off').addEventListener('click', () => { saveSyncState({ on: false }); syncNote('Sync turned off. Nothing more will be sent from this device.'); drawSync(); });
$('signin-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  syncNote('Signing in…');
  try {
    await parentSignIn($('signin-email').value.trim(), $('signin-password').value);
    $('signin-password').value = '';
    drawSync();
    await showSynced();
  } catch (err) {
    syncNote('Could not sign in (' + err.message + ').');
  }
});
$('show-synced').addEventListener('click', showSynced);
$('show-local').addEventListener('click', () => { shown = null; drawMetrics(); syncNote(''); });
$('sign-out').addEventListener('click', () => { parentSignOut(); shown = null; drawMetrics(); drawSync(); syncNote('Signed out.'); });
$('delete-synced').addEventListener('click', async () => {
  if (!confirm('Delete everything the iPad has sent to your Firebase account? The data on the iPad itself stays.')) return;
  syncNote('Deleting…');
  try {
    const n = await deleteSyncedData();
    if (shown) await showSynced();
    syncNote('Deleted ' + plural(n, 'item') + ' from your Firebase account.');
  } catch (e) {
    syncNote('Could not delete (' + e.message + ').');
  }
});

/* ---------- Settings ---------- */

function drawSettings() {
  const p = getProfile();
  $('set-name').value = p.name;
  $('set-foot').value = p.weakerFoot;
  $('set-level').value = p.routineLevel;
}

function readSettings() {
  return { name: $('set-name').value, weakerFoot: $('set-foot').value, routineLevel: $('set-level').value };
}

$('settings-form').addEventListener('submit', (e) => {
  e.preventDefault();
  saveProfile(readSettings());
  drawSettings();
  $('set-saved').textContent = 'Saved.';
});

$('set-hear').addEventListener('click', () => {
  saveProfile(Object.assign(getProfile(), { name: $('set-name').value }));
  unlockVoice();
  sayName();
});

$('passcode-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const a = $('new-pass').value.trim();
  const b = $('new-pass2').value.trim();
  if (!/^[0-9]{4,8}$/.test(a)) { $('pass-saved').textContent = 'Use 4 to 8 digits.'; return; }
  if (a !== b) { $('pass-saved').textContent = 'The two didn\'t match.'; return; }
  await setPasscode(a);
  $('new-pass').value = '';
  $('new-pass2').value = '';
  $('pass-saved').textContent = 'Passcode changed.';
});

/* ---------- Backup and delete ---------- */

$('export').addEventListener('click', async () => {
  try {
    const how = await exportBackup();
    $('data-note').textContent = how === 'cancelled' ? 'Backup not saved.' : 'Backup ready. Keep it somewhere safe, such as Files or iCloud Drive.';
  } catch (e) {
    $('data-note').textContent = 'Could not make the backup: ' + e.message;
  }
});

$('import').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const result = importBackup(await file.text());
    $('data-note').textContent = 'Restored: ' + plural(result.newEvents, 'new event') + ', ' + plural(result.newCounts, 'new count') + '. Anything already here was kept.';
    drawSettings();
    drawMetrics();
  } catch (err) {
    $('data-note').textContent = err.message;
  }
});

$('start-fresh').addEventListener('click', () => {
  if (!confirm('Clear the drill history and his counts on this iPad? His name, settings, passcode and sync stay. Save a backup first if you might want the history.')) return;
  startFresh();
  shown = null;
  drawMetrics();
  drawSync();
  $('data-note').textContent = 'Fresh start: history and counts cleared.' +
    (syncConfigured() ? ' To clear what was already synced, use "Delete all synced data" on your phone.' : '');
});

$('clear-all').addEventListener('click', () => {
  if (!confirm('Delete ALL of the app\'s data on this iPad: the log, his counts, his name, settings and the passcode? Save a backup first if you might want it.')) return;
  if (!confirm('Really delete everything? This can\'t be undone.')) return;
  clearAllData();
  location.href = 'index.html';
});

$('lock').addEventListener('click', () => { closeGate(); location.href = 'index.html'; });

/* ---------- Start ---------- */

let drillById = {};

parentGate(async () => {
  $('parent-main').hidden = false;
  try {
    const loaded = await loadDrills();
    loaded.drills.forEach((d) => { drillNames[d.id] = d.name; drillById[d.id] = d; });
  } catch (e) { /* names fall back to ids */ }
  drawSettings();
  drawMetrics();
  drawSync();
  if (syncConfigured() && parentSignedIn()) showSynced();   // on the phone: show the synced data straight away
});
