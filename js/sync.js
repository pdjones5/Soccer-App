/*
  Phone sync, using Firebase (a free Google service) through its plain web
  API, so no Firebase code library is needed.

  The iPad:
    - signs in to Firebase as an anonymous device (no name, no email)
    - sends new events and counts: ADD ONLY. The security rules stop it
      from reading anything back.
    - sends after "Done for today", when the app opens, and on "Send now"
    - never sends his name, video, images or audio. Events only hold
      drill ids, times and counts (see js/events.js).

  The parent's phone:
    - signs in with the parent email and password
    - reads the events and counts, and shows the same parent view
    - can delete everything that was synced

  Firebase project settings: js/firebase-config.js.
  Security rules: firebase/firestore.rules.
*/

const SYNC_KEY = 'footwork.sync';          // iPad: { on, device: {refreshToken}, sentEvents, sentCounts, lastSentAt, lastError }
const PARENT_AUTH_KEY = 'footwork.parentAuth';   // phone: { email, refreshToken }
const SYNC_BATCH = 200;

/* ---------- Addresses ---------- */

function syncConfigured() {
  return typeof FIREBASE_CONFIG !== 'undefined' && !!FIREBASE_CONFIG.apiKey && !!FIREBASE_CONFIG.projectId;
}

function firebaseUrls() {
  const emu = FIREBASE_CONFIG.emulatorHost;   // only used for testing
  return {
    auth: emu ? 'http://' + emu.auth + '/identitytoolkit.googleapis.com/v1' : 'https://identitytoolkit.googleapis.com/v1',
    token: emu ? 'http://' + emu.auth + '/securetoken.googleapis.com/v1' : 'https://securetoken.googleapis.com/v1',
    docs: (emu ? 'http://' + emu.firestore : 'https://firestore.googleapis.com') +
      '/v1/projects/' + FIREBASE_CONFIG.projectId + '/databases/(default)/documents'
  };
}

function docName(path) {
  return 'projects/' + FIREBASE_CONFIG.projectId + '/databases/(default)/documents/' + path;
}

/* ---------- Saved state ---------- */

function readStore(key) {
  try { return JSON.parse(localStorage.getItem(key)) || {}; } catch (e) { return {}; }
}
function writeStore(key, value) { localStorage.setItem(key, JSON.stringify(value)); }

function getSyncState() {
  return Object.assign({ on: false, sentEvents: 0, sentCounts: 0 }, readStore(SYNC_KEY));
}
function saveSyncState(patch) { writeStore(SYNC_KEY, Object.assign(getSyncState(), patch)); }

/* ---------- Talking to Firebase ---------- */

async function firebaseFetch(url, options) {
  const res = await fetch(url, options);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = (body.error && (body.error.message || body.error.status)) || ('HTTP ' + res.status);
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }
  return body;
}

function postJson(url, data, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  return firebaseFetch(url, { method: 'POST', headers, body: JSON.stringify(data) });
}

// Short-lived sign-in tokens, kept in memory.
const idTokens = {};

async function tokenFromRefresh(kind, refreshToken) {
  const cached = idTokens[kind];
  if (cached && cached.refreshToken === refreshToken && cached.expiresAt > Date.now() + 60000) return cached.idToken;
  const res = await firebaseFetch(firebaseUrls().token + '/token?key=' + FIREBASE_CONFIG.apiKey, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(refreshToken)
  });
  idTokens[kind] = { idToken: res.id_token, refreshToken: res.refresh_token, expiresAt: Date.now() + Number(res.expires_in) * 1000 };
  return res.id_token;
}

function rememberToken(kind, res) {
  idTokens[kind] = { idToken: res.idToken, refreshToken: res.refreshToken, expiresAt: Date.now() + Number(res.expiresIn) * 1000 };
}

// The iPad's anonymous sign-in (made once, then kept).
async function deviceToken() {
  const state = getSyncState();
  if (state.device && state.device.refreshToken) {
    try { return await tokenFromRefresh('device', state.device.refreshToken); } catch (e) {
      if (e.status !== 400) throw e;   // 400 = the sign-in was removed: make a new one below
    }
  }
  const res = await postJson(firebaseUrls().auth + '/accounts:signUp?key=' + FIREBASE_CONFIG.apiKey, { returnSecureToken: true });
  rememberToken('device', res);
  saveSyncState({ device: { refreshToken: res.refreshToken } });
  return res.idToken;
}

/* ---------- Turning data into Firestore documents and back ---------- */

function toFields(obj) {
  const fields = {};
  Object.keys(obj).forEach((key) => {
    const v = obj[key];
    if (typeof v === 'boolean') fields[key] = { booleanValue: v };
    else if (typeof v === 'number') fields[key] = Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    else if (v !== undefined && v !== null) fields[key] = { stringValue: String(v) };
  });
  return { fields };
}

function fromFields(doc) {
  const out = {};
  Object.entries(doc.fields || {}).forEach(([key, v]) => {
    if ('integerValue' in v) out[key] = Number(v.integerValue);
    else if ('doubleValue' in v) out[key] = v.doubleValue;
    else if ('booleanValue' in v) out[key] = v.booleanValue;
    else if ('stringValue' in v) out[key] = v.stringValue;
  });
  return out;
}

function countDocId(c) { return c.ts + '-' + c.drillId + '-' + c.side; }

async function commitWrites(writes, token) {
  for (let i = 0; i < writes.length; i += SYNC_BATCH) {
    await postJson(firebaseUrls().docs + ':commit', { writes: writes.slice(i, i + SYNC_BATCH) }, token);
  }
}

/* ---------- iPad: send ---------- */

let syncRunning = null;

// Sends anything not sent yet. Quietly does nothing if sync is off or not
// set up. Returns { events, counts } sent, or throws (offline, etc.).
function syncNow() {
  if (!syncConfigured() || !getSyncState().on) return Promise.resolve({ events: 0, counts: 0, skipped: true });
  if (!syncRunning) syncRunning = sendUnsent().finally(() => { syncRunning = null; });
  return syncRunning;
}

async function sendUnsent() {
  const state = getSyncState();
  const events = getEvents();
  const counts = getCounts();
  // Events are only ever added at the end, so "sent so far" is a position in
  // the list. If the list got shorter (history cleared), start again from 0.
  const fromE = state.sentEvents > events.length ? 0 : state.sentEvents;
  const fromC = state.sentCounts > counts.length ? 0 : state.sentCounts;
  const newEvents = events.slice(fromE);
  const newCounts = counts.slice(fromC);
  if (!newEvents.length && !newCounts.length) return { events: 0, counts: 0 };
  try {
    const token = await deviceToken();
    const writes = newEvents.map((e) => ({ update: Object.assign({ name: docName('events/' + e.id) }, toFields(e)) }))
      .concat(newCounts.map((c) => ({ update: Object.assign({ name: docName('counts/' + countDocId(c)) }, toFields(c)) })));
    await commitWrites(writes, token);
    saveSyncState({ sentEvents: events.length, sentCounts: counts.length, lastSentAt: Date.now(), lastError: null });
    return { events: newEvents.length, counts: newCounts.length };
  } catch (e) {
    saveSyncState({ lastError: e.message, lastErrorAt: Date.now() });
    throw e;
  }
}

// After a backup is restored the lists are re-sorted, so send everything
// again. Sending something twice is harmless: it's the same document.
function resendEverything() { saveSyncState({ sentEvents: 0, sentCounts: 0 }); }

function unsentCount() {
  const state = getSyncState();
  return Math.max(0, getEvents().length - state.sentEvents) + Math.max(0, getCounts().length - state.sentCounts);
}

/* ---------- Phone: parent sign-in, read, delete ---------- */

function parentSignedIn() { return !!readStore(PARENT_AUTH_KEY).refreshToken; }
function parentEmail() { return readStore(PARENT_AUTH_KEY).email || ''; }

async function parentSignIn(email, password) {
  const res = await postJson(firebaseUrls().auth + '/accounts:signInWithPassword?key=' + FIREBASE_CONFIG.apiKey,
    { email, password, returnSecureToken: true });
  rememberToken('parent', res);
  writeStore(PARENT_AUTH_KEY, { email, refreshToken: res.refreshToken });
}

function parentSignOut() {
  localStorage.removeItem(PARENT_AUTH_KEY);
  delete idTokens.parent;
}

function parentToken() {
  const saved = readStore(PARENT_AUTH_KEY);
  if (!saved.refreshToken) return Promise.reject(new Error('Not signed in.'));
  return tokenFromRefresh('parent', saved.refreshToken);
}

async function listDocs(collection, token) {
  const docs = [];
  let pageToken = '';
  do {
    const url = firebaseUrls().docs + '/' + collection + '?pageSize=300' + (pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : '');
    const res = await firebaseFetch(url, { headers: { Authorization: 'Bearer ' + token } });
    (res.documents || []).forEach((d) => docs.push(d));
    pageToken = res.nextPageToken || '';
  } while (pageToken);
  return docs;
}

// Everything the iPad has sent: { events, counts }.
async function loadSyncedData() {
  const token = await parentToken();
  const events = (await listDocs('events', token)).map(fromFields).sort((a, b) => a.ts - b.ts);
  const counts = (await listDocs('counts', token)).map(fromFields).sort((a, b) => a.ts - b.ts);
  return { events, counts };
}

// Deletes everything the iPad has sent. Returns how many items were deleted.
async function deleteSyncedData() {
  const token = await parentToken();
  const docs = (await listDocs('events', token)).concat(await listDocs('counts', token));
  await commitWrites(docs.map((d) => ({ delete: d.name })), token);
  return docs.length;
}
