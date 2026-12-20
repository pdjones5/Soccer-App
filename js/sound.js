/*
  Sound: the coach's voice and the whistle.
  Used by the drill screen and by the iPad checklist.

  The coach's voice is recorded clips (a British voice, "Daniel"), listed in
  audio/voice/clips.json and made by tools/make_voice_clips.py. Clips play
  even when the iPad is on silent. If a line has no clip, the iPad's built-in
  voice says it instead (that one needs Silent Mode off).
*/

/* ---------- Recorded clips ---------- */

const MISSING_CLIPS_KEY = 'footwork.missingClips';
let clipFiles = {};        // line -> file name, from clips.json
const clipUrls = {};       // line -> ready-to-play copy in memory
// Three players take turns. A new line always starts on a player that isn't
// busy; stopping one player and starting a new clip on the same player at the
// same moment can make iOS drop the new clip.
const clipPlayers = [new Audio(), new Audio(), new Audio()];
let playerTurn = 0;
let clipQueue = [];        // lines waiting to be said, in order
let clipNow = null;        // { item, player }: the line being said right now

// Load the clip list and every clip into memory, so cues play instantly
// (and work offline). Loading as blobs avoids a Safari problem with audio
// coming from the offline cache.
async function loadVoiceClips() {
  try {
    const res = await fetch('audio/voice/clips.json');
    if (!res.ok) throw new Error('clips.json ' + res.status);
    clipFiles = (await res.json()).clips || {};
  } catch (e) {
    console.warn('No voice clips:', e);
    return;
  }
  await Promise.all(Object.entries(clipFiles).map(async ([line, file]) => {
    try {
      const res = await fetch('audio/voice/' + file);
      if (res.ok) clipUrls[line] = URL.createObjectURL(await res.blob());
    } catch (e) { /* offline and not saved yet: falls back to the built-in voice */ }
  }));
}

function clipCount() { return Object.keys(clipUrls).length; }

function nextPlayer() {
  playerTurn = (playerTurn + 1) % clipPlayers.length;
  return clipPlayers[playerTurn];
}

// Start one line on the next player.
function startClip(item) {
  const player = nextPlayer();
  const playing = { item, player };
  clipNow = playing;
  const finish = (error) => {
    if (item.done) return;
    item.done = true;
    clearTimeout(item.timer);
    player.onended = null;
    player.onplaying = null;
    player.onpause = null;
    if (clipNow === playing) clipNow = null;
    if (error) item.reject(error); else item.resolve();
    playNextClip();
  };
  item.finish = finish;
  item.timer = setTimeout(() => finish(), 20000);   // safety net
  player.onended = () => finish();
  // Something else took the sound (Siri, a call): move on, don't wait.
  player.onpause = () => { if (!player.ended) finish(); };
  const askedAt = performance.now();
  player.onplaying = () => noteVoiceDelay(performance.now() - askedAt);
  player.muted = false;
  player.src = item.url;
  player.play().catch((e) => finish(e));
}

// Play the next waiting line, if nothing is playing. Called straight away (not
// later), so a line started by a tap counts as "started by a tap" on iOS.
function playNextClip() {
  if (clipNow || !clipQueue.length) return;
  startClip(clipQueue.shift());
}

// iOS lets each player make sound only after it has been started by a tap.
// Call this from a tap (Start, Resume, a test button): it starts all three
// players silently for a moment.
function unlockVoice() {
  usePlaybackAudio();
  const anyClip = Object.values(clipUrls)[0];
  if (!anyClip) return;
  clipPlayers.forEach((player) => {
    if (clipNow && clipNow.player === player) return;
    player.muted = true;
    player.src = anyClip;
    player.play().then(() => {
      if (player.src === anyClip && player.muted) { player.pause(); player.muted = false; }
    }).catch(() => { player.muted = false; });
  });
}

/* ---------- How long this device takes to start a clip ---------- */

// Measured every time a clip starts, and remembered on this device. The drill
// timer starts cues this much early so they're heard on the beat.
const VOICE_DELAY_KEY = 'footwork.voiceDelayMs';
let voiceDelay = Number(localStorage.getItem(VOICE_DELAY_KEY)) || 250;   // a guess until measured

function noteVoiceDelay(ms) {
  if (!(ms > 0 && ms < 1500)) return;                // ignore odd readings
  voiceDelay = Math.round(voiceDelay * 0.7 + ms * 0.3);   // smooth it out
  try { localStorage.setItem(VOICE_DELAY_KEY, String(voiceDelay)); } catch (e) { /* ignore */ }
}

function voiceDelayMs() { return voiceDelay; }

/* ---------- Built-in voice (fallback only) ---------- */

// Apple's joke and novelty voices. Never use these.
const NOVELTY_VOICES = ['Albert', 'Bad News', 'Bahh', 'Bells', 'Boing', 'Bubbles', 'Cellos',
  'Good News', 'Jester', 'Organ', 'Superstar', 'Trinoids', 'Whisper', 'Wobble', 'Zarvox',
  'Fred', 'Junior', 'Ralph', 'Kathy', 'Grandma', 'Grandpa', 'Eddy', 'Flo', 'Reed', 'Rocko',
  'Sandy', 'Shelley', 'Deranged', 'Hysterical', 'Pipe Organ'];

// Best built-in English voice: British first, then the more natural versions.
// Only voices that run on the device itself: some browsers (Chrome on Android
// or a computer) offer online voices that send the text, his name included,
// to a server. On the iPad every voice is on the device.
function pickVoice() {
  if (!('speechSynthesis' in window)) return null;
  const score = (v) => (v.lang.replace('_', '-') === 'en-GB' ? 100 : 10) +
    (/premium/i.test(v.name) ? 30 : /enhanced/i.test(v.name) ? 20 : 0) +
    (/^Daniel\b/.test(v.name) ? 5 : 0);
  return speechSynthesis.getVoices()
    .filter((v) => v.localService !== false && v.lang && v.lang.replace('_', '-').startsWith('en') &&
                   !NOVELTY_VOICES.includes(v.name.replace(/\s*\(.*\)\s*$/, '')))
    .sort((a, b) => score(b) - score(a))[0] || null;
}

// Ask for the voice list as soon as the page loads: some browsers fill it a
// moment later, and it must be ready before the first tap (iOS only allows
// speech that starts during a tap).
if ('speechSynthesis' in window) {
  speechSynthesis.getVoices();
  speechSynthesis.addEventListener('voiceschanged', () => speechSynthesis.getVoices());
}

// Is there an on-device English voice? (For the iPad checklist.)
function hasLocalVoice() { return !!pickVoice(); }

function speakBuiltIn(text) {
  if (!('speechSynthesis' in window)) return Promise.reject(new Error('Speech is not available on this device.'));
  return speakWithLocalVoice(text);
}

// Never lets the browser pick the voice, so nothing can go to an online one.
function speakWithLocalVoice(text) {
  return new Promise((resolve, reject) => {
    const voice = pickVoice();
    if (!voice) return reject(new Error('No on-device English voice: not speaking, so nothing is sent online.'));
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    if (speechSynthesis.paused) speechSynthesis.resume();
    const fallback = setTimeout(resolve, Math.max(5000, text.length * 90));   // iOS doesn't always report the end
    utterance.onend = () => { clearTimeout(fallback); resolve(); };
    utterance.onerror = (e) => { clearTimeout(fallback); reject(new Error('Speech error: ' + (e.error || 'unknown'))); };
    speechSynthesis.speak(utterance);
  });
}

// Note lines that had no clip, so the checklist page can list them.
function noteMissingClip(text) {
  try {
    const missing = JSON.parse(localStorage.getItem(MISSING_CLIPS_KEY)) || [];
    if (!missing.includes(text)) {
      missing.push(text);
      localStorage.setItem(MISSING_CLIPS_KEY, JSON.stringify(missing.slice(-30)));
    }
  } catch (e) { /* ignore */ }
}

/* ---------- What the rest of the app uses ---------- */

// Say a line. Lines are said one after another, never on top of each other.
// Finishes when the line has been said.
function speak(text) {
  usePlaybackAudio();
  const url = clipUrls[text];
  if (!url) {
    noteMissingClip(text);
    return speakBuiltIn(text);
  }
  return new Promise((resolve, reject) => {
    clipQueue.push({ text, url, resolve, reject });
    playNextClip();
  });
}

// Say something and don't wait or care if it fails (for drill cues).
function say(text) {
  speak(text).catch(() => {});
}

// Say something right now, cutting off anything still being said. For cues
// that must land on the beat: 3-2-1, "Go!", rep counts. The new line starts
// on a fresh player first; then the old one is stopped.
function sayNow(text) {
  const url = clipUrls[text];
  if (!url) { stopSpeaking(); say(text); return; }
  usePlaybackAudio();
  const waiting = clipQueue;
  clipQueue = [];
  waiting.forEach((item) => item.resolve());
  const old = clipNow;
  startClip({ text, url, resolve() {}, reject() {} });
  if (old) { old.player.pause(); old.item.finish(); }
}

// Stop talking now and forget anything waiting to be said.
function stopSpeaking() {
  const waiting = clipQueue;
  clipQueue = [];
  waiting.forEach((item) => item.resolve());
  if (clipNow) { const now = clipNow; now.player.pause(); now.item.finish(); }
  if ('speechSynthesis' in window && speechSynthesis.speaking) speechSynthesis.cancel();
}

loadVoiceClips();

// The whistle plays through Web Audio (not an <audio> element). On iPad, an
// <audio> element playing can silence the spoken cues that follow it.
let audioCtx = null;
let whistleBytes = null;    // the downloaded file
let whistleBuffer = null;   // the file, decoded and ready to play

function getAudioContext() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
  }
  return audioCtx;
}

function preloadWhistle() {
  return fetch('audio/whistle.wav')
    .then((res) => { if (!res.ok) throw new Error('Could not load the clip (' + res.status + ')'); return res.arrayBuffer(); })
    .then((bytes) => { whistleBytes = bytes; })
    .catch((e) => console.warn(e));
}

async function getWhistleBuffer() {
  const ctx = getAudioContext();
  if (!ctx) throw new Error('This device cannot play sound clips.');
  if (!whistleBuffer) {
    if (!whistleBytes) await preloadWhistle();
    if (!whistleBytes) throw new Error('The whistle clip is missing.');
    whistleBuffer = await ctx.decodeAudioData(whistleBytes.slice(0));
  }
  return whistleBuffer;
}

async function playWhistle() {
  usePlaybackAudio();
  const ctx = getAudioContext();
  if (!ctx) throw new Error('This device cannot play sound clips.');
  if (ctx.state !== 'running') await ctx.resume().catch(() => {});
  const source = ctx.createBufferSource();
  source.buffer = await getWhistleBuffer();
  source.connect(ctx.destination);
  source.start();
  await new Promise((resolve) => {
    source.onended = resolve;
    setTimeout(resolve, 3000);
  });
}

// iPadOS only lets a page make sound after a tap. Call this from a tap
// (e.g. the Start button) so later cues, played by a timer, are allowed.
function unlockSound() {
  usePlaybackAudio();
  const ctx = getAudioContext();
  if (!ctx) return;
  ctx.resume().catch(() => {});
  // Start one silent sample during the tap: that's what unlocks it on iOS.
  const silent = ctx.createBufferSource();
  silent.buffer = ctx.createBuffer(1, 1, 22050);
  silent.connect(ctx.destination);
  silent.start();
  getWhistleBuffer().catch(() => {});
}
