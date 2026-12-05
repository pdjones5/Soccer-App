/*
  Sound: the spoken coach cues and the whistle.
  Used by the drill screen and by the iPad checklist.
  (Sound plays on silent because js/app.js asks iOS for a "playback" audio session.)
*/

/* ---------- Choosing the coach's voice ---------- */

// The voice a parent picked on the checklist page (saved on this device).
const VOICE_KEY = 'footwork.voiceName';

// Apple's joke and novelty voices. Never use these for the coach.
const NOVELTY_VOICES = ['Albert', 'Bad News', 'Bahh', 'Bells', 'Boing', 'Bubbles', 'Cellos',
  'Good News', 'Jester', 'Organ', 'Superstar', 'Trinoids', 'Whisper', 'Wobble', 'Zarvox',
  'Fred', 'Junior', 'Ralph', 'Kathy', 'Grandma', 'Grandpa', 'Eddy', 'Flo', 'Reed', 'Rocko',
  'Sandy', 'Shelley', 'Deranged', 'Hysterical', 'Pipe Organ'];

function isNovelty(voice) {
  const base = voice.name.replace(/\s*\(.*\)\s*$/, '');   // "Eddy (English (UK))" -> "Eddy"
  return NOVELTY_VOICES.includes(base);
}

// Higher score = better coach voice. British first, then the most natural-sounding.
function voiceScore(voice) {
  let score = 0;
  if (voice.lang === 'en-GB' || voice.lang === 'en_GB') score += 100;
  else if (voice.lang && voice.lang.startsWith('en')) score += 10;
  if (/premium/i.test(voice.name)) score += 30;
  else if (/enhanced/i.test(voice.name)) score += 20;
  if (/^(Daniel|Arthur|Serena|Kate|Martha|Oliver|Stephanie|Samantha)\b/.test(voice.name)) score += 5;
  return score;
}

// English voices that suit a coach, best first.
function coachVoices() {
  if (!('speechSynthesis' in window)) return [];
  return speechSynthesis.getVoices()
    .filter((v) => v.lang && v.lang.replace('_', '-').startsWith('en') && !isNovelty(v))
    .sort((a, b) => voiceScore(b) - voiceScore(a) || a.name.localeCompare(b.name));
}

function pickVoice() {
  const voices = coachVoices();
  const chosen = localStorage.getItem(VOICE_KEY);
  return voices.find((v) => v.name === chosen) || voices[0] || null;
}

// iOS sometimes loads its voice list a moment after the page opens.
if ('speechSynthesis' in window) speechSynthesis.getVoices();

// Say something. Finishes when the speech ends, or after a time based on
// its length, because iOS doesn't always report the end.
function speak(text) {
  return new Promise((resolve, reject) => {
    if (!('speechSynthesis' in window)) return reject(new Error('Speech is not available on this device.'));
    usePlaybackAudio();
    const say = new SpeechSynthesisUtterance(text);
    const voice = pickVoice();
    if (voice) { say.voice = voice; say.lang = voice.lang; } else { say.lang = 'en-GB'; }
    // iOS sometimes leaves speech stuck in "paused" after other sound plays.
    if (speechSynthesis.paused) speechSynthesis.resume();
    const fallback = setTimeout(resolve, Math.max(5000, text.length * 90));   // longer text, longer wait
    say.onend = () => { clearTimeout(fallback); resolve(); };
    say.onerror = (e) => { clearTimeout(fallback); reject(new Error('Speech error: ' + (e.error || 'unknown'))); };
    speechSynthesis.speak(say);
  });
}

// Say something and don't wait or care if it fails (for drill cues).
function say(text) {
  speak(text).catch(() => {});
}

function stopSpeaking() {
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}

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
