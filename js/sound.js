/*
  Sound: the spoken coach cues and the whistle.
  Used by the drill screen and by the iPad checklist.
  (Sound plays on silent because js/app.js asks iOS for a "playback" audio session.)
*/

function pickVoice() {
  if (!('speechSynthesis' in window)) return null;
  const voices = speechSynthesis.getVoices();
  return voices.find((v) => v.lang === 'en-US' && v.localService) ||
         voices.find((v) => v.lang && v.lang.startsWith('en')) || null;
}

// Say something. Finishes when the speech ends, or after a time based on
// its length, because iOS doesn't always report the end.
function speak(text) {
  return new Promise((resolve, reject) => {
    if (!('speechSynthesis' in window)) return reject(new Error('Speech is not available on this device.'));
    usePlaybackAudio();
    const say = new SpeechSynthesisUtterance(text);
    say.lang = 'en-US';
    const voice = pickVoice();
    if (voice) say.voice = voice;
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
