/*
  Parent gate: a passcode in front of the parent pages (parent view and
  iPad checklist), so he doesn't see the parent-only numbers.

  - The first time, the parent picks a passcode (4 to 8 digits).
  - Only a scrambled form of it (SHA-256 with a random salt) is stored.
  - 5 wrong tries lock the gate for 5 minutes.
  - Once open, it stays open for 10 minutes of use on this page visit.
  - Forgot it? The only way past is to clear all the app's data on this
    iPad, which a child is unlikely to do by accident.

  Include this script on a parent page, then call parentGate(onOpen).
*/

const PASSCODE_KEY = 'footwork.parentPasscode';
const GATE_TRIES_KEY = 'footwork.gateTries';
const GATE_OPEN_KEY = 'footwork.gateOpenUntil';   // in sessionStorage
const GATE_OPEN_MS = 10 * 60 * 1000;
const GATE_MAX_TRIES = 5;
const GATE_LOCK_MS = 5 * 60 * 1000;

async function hashPasscode(passcode, salt) {
  const bytes = new TextEncoder().encode(salt + ':' + passcode);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function readGateJson(storage, key) {
  try { return JSON.parse(storage.getItem(key)); } catch (e) { return null; }
}

async function setPasscode(passcode) {
  const salt = Array.from(crypto.getRandomValues(new Uint8Array(16))).map((b) => b.toString(16).padStart(2, '0')).join('');
  localStorage.setItem(PASSCODE_KEY, JSON.stringify({ salt, hash: await hashPasscode(passcode, salt) }));
}

async function checkPasscode(passcode) {
  const saved = readGateJson(localStorage, PASSCODE_KEY);
  return !!saved && (await hashPasscode(passcode, saved.salt)) === saved.hash;
}

function gateIsOpen() {
  return Number(sessionStorage.getItem(GATE_OPEN_KEY)) > Date.now();
}

function keepGateOpen() {
  sessionStorage.setItem(GATE_OPEN_KEY, String(Date.now() + GATE_OPEN_MS));
}

function closeGate() { sessionStorage.removeItem(GATE_OPEN_KEY); }

const GATE_HTML = `
  <div class="gate-box">
    <h1 id="gate-title">Parent area</h1>
    <p id="gate-text"></p>
    <input id="gate-code" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" autocomplete="off" aria-label="Passcode">
    <input id="gate-code2" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" autocomplete="off" aria-label="Passcode again" hidden>
    <p class="gate-message" id="gate-message"></p>
    <div class="gate-buttons">
      <button id="gate-ok">Open</button>
      <a class="gate-back" href="index.html">‹ Back to drills</a>
    </div>
    <button class="link-button" id="gate-forgot">Forgot the passcode?</button>
  </div>`;

// Shows the gate over the page, then calls onOpen() once the right passcode is in.
function parentGate(onOpen) {
  if (gateIsOpen()) { keepGateOpen(); onOpen(); return; }

  const gate = document.createElement('div');
  gate.className = 'gate';
  gate.innerHTML = GATE_HTML;
  document.body.appendChild(gate);
  document.body.classList.add('gate-up');
  const el = (id) => gate.querySelector('#' + id);
  const firstTime = !localStorage.getItem(PASSCODE_KEY);

  if (firstTime) {
    el('gate-title').textContent = 'Set a parent passcode';
    el('gate-text').textContent = 'Pick 4 to 8 digits he won\'t guess, and type it twice. Don\'t let him watch.';
    el('gate-code2').hidden = false;
    el('gate-ok').textContent = 'Save passcode';
    el('gate-forgot').hidden = true;
  } else {
    el('gate-text').textContent = 'Enter the parent passcode.';
  }

  function message(text) { el('gate-message').textContent = text; }

  function lockedFor() {
    const tries = readGateJson(localStorage, GATE_TRIES_KEY) || { count: 0, at: 0 };
    if (tries.count >= GATE_MAX_TRIES && Date.now() - tries.at < GATE_LOCK_MS) return GATE_LOCK_MS - (Date.now() - tries.at);
    return 0;
  }

  async function submit() {
    const code = el('gate-code').value.trim();
    if (!/^[0-9]{4,8}$/.test(code)) { message('Use 4 to 8 digits.'); return; }
    if (firstTime) {
      if (code !== el('gate-code2').value.trim()) { message('The two didn\'t match. Try again.'); return; }
      await setPasscode(code);
    } else {
      const wait = lockedFor();
      if (wait) { message('Too many tries. Try again in ' + Math.ceil(wait / 60000) + ' min.'); return; }
      if (!(await checkPasscode(code))) {
        const tries = readGateJson(localStorage, GATE_TRIES_KEY) || { count: 0, at: 0 };
        const count = (Date.now() - tries.at < GATE_LOCK_MS ? tries.count : 0) + 1;
        localStorage.setItem(GATE_TRIES_KEY, JSON.stringify({ count, at: Date.now() }));
        el('gate-code').value = '';
        message(count >= GATE_MAX_TRIES ? 'Too many tries. Try again in 5 min.' : 'That\'s not it.');
        return;
      }
    }
    localStorage.removeItem(GATE_TRIES_KEY);
    keepGateOpen();
    gate.remove();
    document.body.classList.remove('gate-up');
    onOpen();
  }

  el('gate-ok').addEventListener('click', submit);
  gate.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
  el('gate-forgot').addEventListener('click', () => {
    if (!confirm('The passcode can\'t be recovered. To set a new one, ALL of the app\'s data on this iPad is deleted: the log, counts, his name and settings. Delete everything?')) return;
    if (!confirm('Really delete everything?')) return;
    clearAllData();
    location.reload();
  });
  setTimeout(() => el('gate-code').focus(), 50);
}

// While a parent page is in use, keep the gate open. Going back to the
// drills (any link to index.html) closes it.
document.addEventListener('click', (e) => {
  const link = e.target.closest && e.target.closest('a[href="index.html"]');
  if (link) closeGate();
  else if (gateIsOpen()) keepGateOpen();
}, true);
