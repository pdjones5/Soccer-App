/*
  Test list (parent-only): everything built but not yet tried on the real
  iPad, with a place to note each result.

  - Open it on your phone (Parent → Test list) while the iPad does the test.
  - Answers are kept on this device only (local storage). Nothing is sent.
  - "Copy results" makes one block of text to paste into the chat with Claude.

  To add a test: add an item to a section in TESTS below. Keep its id the
  same afterwards, so saved answers stay attached to it.
    id      – short key for its saved answer (never change it)
    title   – what it tests
    steps   – what to do, in order (optional)
    fields  – numbers or words to write down: [id, label] pairs (optional)
*/

const TEST_ANSWERS_KEY = 'footwork.testResults.v1';

const TESTS = [
  {
    id: 'camera',
    title: 'Camera lab',
    intro: 'On the iPad: Parent → Camera lab (test). Do these in order, in one sitting, about 20 minutes. The first time needs Wi-Fi (it downloads about 17 MB). If you don\'t see a Camera choice at the top of the lab, close the app fully and reopen it.',
    items: [
      {
        id: 'cam-angle',
        title: 'Find the stand angle',
        steps: [
          'Camera → Front, tap Start, allow the camera.',
          'Turn the iPad so the screen faces the mat. Adjust the stand until his whole body and all six spots are in the picture, with a little room around them.',
          'Turn it back (screen away from the mat), Camera → Back. Check the same again and adjust if needed.',
          'Don\'t move the stand after this.'
        ]
      },
      {
        id: 'cam-track',
        title: 'Tracking',
        steps: ['He stands on 1 and does toe taps, then a lap of the mat.', 'Watch the dots stay on his feet, including at spots 3 and 5.'],
        fields: [['person', 'Person seen %'], ['left', 'Left foot %'], ['right', 'Right foot %'], ['fps', 'Checks per second']]
      },
      {
        id: 'cam-touch3',
        title: 'Touch count, again after the Dec 16 fix (Sensitivity: Normal)',
        steps: [
          'Check Sensitivity says Normal.',
          'Start count, wait for "Go", 20 natural toe taps (no extra lift) while you count, then Stop count.',
          'Three normal runs, then one fast run.'
        ],
        fields: [['run1', 'Run 1: camera total'], ['run2', 'Run 2: camera total'], ['run3', 'Run 3: camera total'], ['fast', 'Fast run: camera total'], ['mine', 'Your count each time (if not 20)']]
      },
      {
        id: 'cam-tempo',
        title: 'Balance and tempo',
        steps: ['After one normal run and the fast run, read the Balance and tempo box.', 'Do the numbers look believable? (A screenshot helps.)'],
        fields: [['normal', 'Normal run: Balance / Pace / Rhythm'], ['fast', 'Fast run: Balance / Pace / Rhythm']]
      },
      {
        id: 'cam-spots',
        title: 'Mark the mat spots',
        steps: ['He stands on each spot 1 to 6 in turn; tap its number in Mat spots.', 'Six white rings should sit on the six spots. (A screenshot helps.)']
      },
      {
        id: 'cam-auto',
        title: 'Auto start and stop',
        steps: [
          'He steps off, comes back, stands still on 1 → "Started" within about 2 seconds.',
          'He does a lap → it keeps running.',
          'He walks off the mat but stays in view → it ends about 3 seconds later.',
          'You walk past the side of the mat → it doesn\'t start.',
          'He fidgets on 1 → it doesn\'t start until he\'s still.'
        ],
        fields: [['wrong', 'Anything that started or stopped when it shouldn\'t']]
      },
      {
        id: 'cam-reps',
        title: 'Rep count',
        steps: [
          'Rep count → One-Foot Out and Back, Start reps, he does 5 out-and-backs (1 → 4 → 1).',
          'Then One-Foot Lap, Start reps, he does 3 laps.',
          'If a rep is missed, copy the Trail line: it shows which spot wasn\'t seen.'
        ],
        fields: [['outback', 'Out and back: reps counted (of 5)'], ['laps', 'Laps: reps counted (of 3)'], ['trail', 'Trail when one was missed']]
      },
      {
        id: 'cam-record',
        title: 'Record numbers for Claude (touch and rep counting)',
        steps: [
          'Touch recording: Start recording, he does 6 natural toe taps each foot (count them), Stop recording. Write "6 toe taps each foot" (or what he really did), then Save as file… → AirDrop to your phone or Save to Files.',
          'Rep recording: mark all six spots first. Rep count → One-Foot Out and Back → Start reps. Then Start recording, he does 3 out-and-backs, Stop recording. Write "3 out-and-backs", then Save as file….',
          'Keep each recording short (10–20 seconds). Attach the files in the chat with Claude (better than pasting).'
        ],
        fields: [['touch', 'Touch recording: lab counted (left / right)'], ['reps', 'Rep recording: lab reps / trail']]
      },
      {
        id: 'cam-setup',
        title: 'Setup check: the stand goes back where it was (setup-check-1 or later)',
        steps: [
          'Set the stand up right (back camera, real spot). Camera lab → Start. He stands on the start spot facing the iPad. Tap Save setup.',
          'Tap Check setup without moving anything: it should say "Setup\'s good." within a few seconds.',
          'Move the stand about a step back. Check setup: it should say "Move the stand a little closer." Move it back until it says "Setup\'s good."',
          'Turn the iPad clearly to one side. Check setup: it should say which way to turn it (from behind the iPad). Follow it: does the direction it says actually fix it?',
          'Fold or move the stand as if putting it away, then set it up again using your marks. Check setup: how many fixes did it ask for before "Setup\'s good."?',
          'Silent Mode on: the fixes should still be heard (they\'re recorded clips).'
        ],
        fields: [['turn', 'Turn direction right? (yes / no, which way it said)'], ['fixes', 'After a real put-away and set-up: fixes asked for']]
      },
      {
        id: 'cam-angle-rec',
        title: 'Touch recording at the real stand angle (touch-fix-3 or later)',
        steps: [
          'Put the iPad where the stand will really sit (the "in between" angle). Sensitivity: Normal.',
          'Start count, wait for "Go". Then Start recording.',
          'He pauses 2 seconds, does 4 slow taps with the LEFT foot only, pauses 3 seconds, then 4 slow taps with the RIGHT foot only, then pauses.',
          'Stop recording and Stop count. Write "4 slow left, pause, 4 slow right", then Save as file… and attach it in the chat with Claude.'
        ],
        fields: [['lab', 'Lab counted (left / right)']]
      },
      {
        id: 'cam-review',
        title: 'After-the-drill count (touch-review-1 or later)',
        steps: [
          'Check the version is touch-review-1 or later (close and reopen the app to update).',
          'Before starting: his whole body, feet included, in the picture, with a little floor below. Left and right foot % near 100 while he stands still.',
          'Start count, wait for "Go". He does 6 toe taps each foot, alternating, while you count. Stop count.',
          'Note the live count and the "After the drill" count under it. Do 3 runs: two at the real stand angle, one somewhere else (front-on, or angled the other way).',
          'For at least one run, also Start recording right after "Go" and Stop recording before Stop count. Write what he did, Save as file…, and attach it in the chat with Claude.'
        ],
        fields: [['run1', 'Run 1: live / after the drill (left / right)'], ['run2', 'Run 2: live / after the drill'], ['run3', 'Run 3 (other spot): live / after the drill'], ['mine', 'What he really did, if not 6 each']]
      }
    ]
  },
  {
    id: 'mat',
    title: 'Mat patterns (the guide sheet\'s 17 patterns)',
    intro: 'With the mat out. Open each drill from the drill list (Challenge ones are marked). For one-foot drills: right foot on the right side of the mat, left foot on the left side.',
    items: [
      { id: 'mat-side', title: 'Side Dribble (1→6→1 right foot, 1→2→1 left)', steps: ['The picture matches the guide sheet, the voice intro is clear, and he can follow it from the mat.'] },
      { id: 'mat-diag', title: 'Diagonals (1→5→1 right foot, 1→3→1 left)', steps: ['The picture matches the guide sheet, the voice intro is clear, and he can follow it from the mat.'] },
      { id: 'mat-lpulls', title: 'L-Pulls, now one foot (1→4→1→6→1 right, 1→4→1→2→1 left)', steps: ['The picture matches the guide sheet, the voice intro is clear, and he can follow it from the mat.'] },
      { id: 'mat-vruns', title: 'V-Runs, now Core (left foot to 3, right foot to 5)', steps: ['The picture matches the guide sheet, the voice intro is clear, and he can follow it from the mat.'] },
      { id: 'mat-vert', title: 'Vertical Pulls (2→3, 1→4, 6→5 with the sole)', steps: ['The picture matches the guide sheet, the voice intro is clear, and he can follow it from the mat.'] },
      { id: 'mat-tri-cw', title: 'Clockwise Triangles (1→5→6→1 right, 1→2→3→1 left)', steps: ['The picture matches the guide sheet, the voice intro is clear, and he can follow it from the mat.'] },
      { id: 'mat-tri-acw', title: 'Anticlockwise Triangles (1→6→5→1 right, 1→3→2→1 left)', steps: ['The picture matches the guide sheet, the voice intro is clear, and he can follow it from the mat.'] },
      { id: 'mat-sq-cw', title: 'Clockwise Squares, Challenge (1→4→5→6→1 right, 1→2→3→4→1 left)', steps: ['The picture matches the guide sheet, the voice intro is clear, and he can follow it from the mat.'] },
      { id: 'mat-sq-acw', title: 'Anticlockwise Squares, Challenge (1→6→5→4→1 right, 1→4→3→2→1 left)', steps: ['The picture matches the guide sheet, the voice intro is clear, and he can follow it from the mat.'] },
      { id: 'mat-lateral', title: 'Line Insides, now Challenge (bottom line 2→6→2, then top line 3→5→3)', steps: ['The picture matches the guide sheet, the voice intro is clear, and he can follow it from the mat.'] },
      { id: 'mat-routine', title: 'Today\'s routine includes some mat patterns, and still has one-foot and both-feet drills', steps: ['One-foot pattern drills start with his weaker foot: at "Switch feet" he moves to the other side of the mat.'] },
      { id: 'mat-levels', title: 'Do the levels feel right for him?', steps: ['Core: dribbles, diagonals, L-shapes, V-shape, triangles, vertical pulls. Challenge: squares and Line Insides. Note any that feel too easy or too hard.'], fields: [['easy', 'Too easy'], ['hard', 'Too hard']] }
    ]
  },
  {
    id: 'dry',
    title: 'Dry run (before Christmas Eve)',
    intro: 'On the iPad, on the stand, with the mat, opened from the Home Screen icon. About 30 minutes. First open the app twice so it updates.',
    items: [
      { id: 'dry-passcode', title: 'Parent passcode works, and a wrong code is refused' },
      { id: 'dry-settings', title: 'Settings show his name, Left as weaker foot, and the routine level you want' },
      { id: 'dry-name', title: '"Hear name" says his name (Silent mode off)' },
      { id: 'dry-sync', title: 'Phone sync says "Sync is on"' },
      { id: 'dry-preview', title: 'Today\'s routine: preview lists 8 drills, about 12 minutes', steps: ['From here on: Silent mode on, volume up, screen facing away from the mat.'] },
      { id: 'dry-heard', title: 'Every instruction is heard from the mat without looking at the screen' },
      { id: 'dry-left', title: 'One-foot drills start with "Left foot. Get ready."' },
      { id: 'dry-rest', title: 'Rests say "Rest. Next up." then read out the next drill' },
      { id: 'dry-timing', title: 'Counting, "Ten seconds left", calls and "Switch feet" are all on time' },
      { id: 'dry-screen', title: 'The screen stays on for the whole routine' },
      { id: 'dry-readable', title: 'Side label and timer are readable from where he stands' },
      { id: 'dry-end', title: 'End: "Done." then "That\'s the routine."', steps: ['His name is silent in Silent mode: that\'s expected.'] },
      { id: 'dry-count', title: 'Add my count → type a count → Saved, and My bests shows it' },
      { id: 'dry-done', title: 'Done for today → Session done screen, and nothing else plays or appears' },
      { id: 'dry-picture', title: 'A single drill: the picture plays once, and "Show again" replays it' },
      { id: 'dry-pause', title: 'Mid-drill: Pause → Resume gives "Ready", then 3-2-1-Go' },
      { id: 'dry-home', title: 'Mid-drill: go to the Home Screen for a minute, come back → paused on the same drill' },
      { id: 'dry-close', title: 'Mid-drill: swipe the app closed, reopen → back on the same drill, paused' },
      { id: 'dry-siri', title: 'Mid-drill: Siri or a notification sound → the voice carries on afterwards' },
      { id: 'dry-offline', title: 'Offline: Airplane Mode on and Wi-Fi off, open from the icon → drill list, a drill with voice, and the parent view all work' },
      { id: 'dry-resync', title: 'Internet back on, open the app → Parent → Phone sync says "Everything is sent" (after a moment)' },
      { id: 'dry-numbers', title: 'Parent view numbers include today\'s session' },
      { id: 'dry-phone', title: 'On your phone: Parent shows the same session' },
      { id: 'dry-backup', title: 'Save a backup → it lands in Files' }
    ]
  },
  {
    id: 'xmas',
    title: 'Christmas Eve: clean install',
    intro: 'Do these in order on Christmas Eve, after the dry run.',
    items: [
      { id: 'xmas-backup', title: 'iPad: Parent → Save a backup (keeps the test history, just in case)' },
      { id: 'xmas-fresh', title: 'iPad: Parent → Start fresh', steps: ['History and counts are cleared; his name, settings, passcode and sync stay.'] },
      { id: 'xmas-synced', title: 'Phone: Parent → Delete all synced data (clears the test history there too)' },
      { id: 'xmas-check', title: 'Open the app twice; check the version, his name, weaker foot and routine level' },
      { id: 'xmas-offline', title: 'Airplane Mode on, open the app, start a drill for a few seconds: works offline. Then Airplane Mode off.' },
      { id: 'xmas-ready', title: 'iPad volume up, charged, and the stand well clear of the mat' },
      { id: 'xmas-key', title: '(Optional) Restrict the Firebase key', steps: ['Google Cloud → Credentials → the API key → Websites: https://pdjones5.github.io/*'] }
    ]
  }
];

/* ---------- Saved answers ---------- */
// { 'cam-track': { status: 'works' | 'problem' | '', note: '', fields: { left: '100' } }, ... }

function loadAnswers() {
  try { return JSON.parse(localStorage.getItem(TEST_ANSWERS_KEY)) || {}; } catch (e) { return {}; }
}
function saveAnswers(answers) { localStorage.setItem(TEST_ANSWERS_KEY, JSON.stringify(answers)); }
function answerFor(answers, id) { return answers[id] || (answers[id] = { status: '', note: '', fields: {} }); }

/* ---------- Drawing the page ---------- */

const STATUS_LABELS = { works: 'Works', problem: 'Problem', '': 'Not yet' };

function el(tag, attrs, text) {
  const e = document.createElement(tag);
  Object.entries(attrs || {}).forEach(([k, v]) => e.setAttribute(k, v));
  if (text !== undefined) e.textContent = text;
  return e;
}

function drawTests() {
  const answers = loadAnswers();
  const root = document.getElementById('tests');
  root.innerHTML = '';
  TESTS.forEach((section) => {
    const sec = el('section', { class: 'test-section' });
    const head = el('h2', {}, section.title);
    const progress = el('span', { class: 'test-progress' });
    head.appendChild(progress);
    sec.appendChild(head);
    if (section.intro) sec.appendChild(el('p', { class: 'panel-hint' }, section.intro));
    const showProgress = () => {
      const a = loadAnswers();
      const done = section.items.filter((it) => a[it.id] && a[it.id].status).length;
      progress.textContent = ' · ' + done + ' of ' + section.items.length + ' done';
    };
    section.items.forEach((item) => sec.appendChild(drawItem(item, answers, showProgress)));
    showProgress();
    root.appendChild(sec);
  });
}

function drawItem(item, answers, onChange) {
  const ans = answerFor(answers, item.id);
  const card = el('article', { class: 'test-item' });
  card.dataset.status = ans.status;
  card.appendChild(el('h3', {}, item.title));
  if (item.steps) {
    const list = el(item.steps.length > 1 ? 'ol' : 'ul', { class: 'test-steps' });
    item.steps.forEach((s) => list.appendChild(el('li', {}, s)));
    card.appendChild(list);
  }

  const save = (change) => {
    const all = loadAnswers();
    change(answerFor(all, item.id));
    saveAnswers(all);
    onChange();
  };

  (item.fields || []).forEach(([id, label]) => {
    const row = el('label', { class: 'test-field' });
    row.appendChild(el('span', {}, label));
    const input = el('input', { type: 'text', autocomplete: 'off' });
    input.value = ans.fields[id] || '';
    input.addEventListener('input', () => save((a) => { a.fields[id] = input.value.trim(); }));
    row.appendChild(input);
    card.appendChild(row);
  });

  const buttons = el('div', { class: 'test-status' });
  ['works', 'problem', ''].forEach((status) => {
    const b = el('button', { class: 'small', type: 'button', 'aria-pressed': String(ans.status === status) }, STATUS_LABELS[status]);
    b.dataset.status = status;
    b.addEventListener('click', () => {
      save((a) => { a.status = status; });
      card.dataset.status = status;
      buttons.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    });
    buttons.appendChild(b);
  });
  card.appendChild(buttons);

  const note = el('textarea', { rows: '2', placeholder: 'Notes (what happened, if anything was odd)' });
  note.value = ans.note || '';
  note.addEventListener('input', () => save((a) => { a.note = note.value.trim(); }));
  card.appendChild(note);
  return card;
}

/* ---------- Copy / share results ---------- */

async function appVersion() {
  try {
    const keys = await caches.keys();
    const k = keys.find((x) => x.startsWith('footwork-'));
    return k ? k.replace('footwork-', '') : 'unknown';
  } catch (e) { return 'unknown'; }
}

async function resultsText() {
  const answers = loadAnswers();
  const today = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  const lines = ['Footwork test results · ' + today + ' · version ' + await appVersion()];
  TESTS.forEach((section) => {
    const touched = section.items.filter((it) => {
      const a = answers[it.id];
      return a && (a.status || a.note || Object.values(a.fields || {}).some(Boolean));
    });
    if (!touched.length) return;
    lines.push('', '== ' + section.title + ' (' + section.items.filter((it) => answers[it.id] && answers[it.id].status).length + ' of ' + section.items.length + ' done) ==');
    touched.forEach((it) => {
      const a = answers[it.id];
      const mark = a.status === 'works' ? '[OK]' : a.status === 'problem' ? '[PROBLEM]' : '[not yet]';
      lines.push(mark + ' ' + it.title);
      (it.fields || []).forEach(([id, label]) => { if (a.fields && a.fields[id]) lines.push('    ' + label + ': ' + a.fields[id]); });
      if (a.note) lines.push('    Note: ' + a.note);
    });
  });
  if (lines.length === 1) lines.push('', '(Nothing filled in yet.)');
  return lines.join('\n');
}

async function copyResults() {
  const text = await resultsText();
  const msg = document.getElementById('tests-message');
  try {
    await navigator.clipboard.writeText(text);
    msg.textContent = 'Copied. Paste it into the chat with Claude.';
  } catch (e) {
    // Clipboard blocked: show the text so it can be selected and copied by hand.
    const box = document.getElementById('tests-text');
    box.hidden = false;
    box.value = text;
    box.select();
    msg.textContent = 'Couldn\'t copy automatically. Select the text below and copy it.';
  }
}

async function shareResults() {
  try { await navigator.share({ text: await resultsText() }); } catch (e) { /* cancelled */ }
}

function clearAnswers() {
  if (!confirm('Clear every answer and note on this list? (Copy your results first if you need them.)')) return;
  localStorage.removeItem(TEST_ANSWERS_KEY);
  drawTests();
  document.getElementById('tests-message').textContent = 'Cleared.';
}

/* ---------- Start ---------- */

parentGate(() => {
  document.getElementById('tests-page').hidden = false;
  drawTests();
  document.getElementById('tests-copy').addEventListener('click', copyResults);
  const share = document.getElementById('tests-share');
  if (navigator.share) share.addEventListener('click', shareResults); else share.hidden = true;
  document.getElementById('tests-clear').addEventListener('click', clearAnswers);
});
