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

// Say a short cue. Finishes when the speech ends, or after 5 seconds,
// because iOS doesn't always report the end.
function speak(text) {
  return new Promise((resolve, reject) => {
    if (!('speechSynthesis' in window)) return reject(new Error('Speech is not available on this device.'));
    usePlaybackAudio();
    const say = new SpeechSynthesisUtterance(text);
    say.lang = 'en-US';
    const voice = pickVoice();
    if (voice) say.voice = voice;
    const fallback = setTimeout(resolve, 5000);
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

// The whistle is loaded once when the page opens, and played from memory.
// (Loading it as a blob avoids a Safari problem with audio from the offline cache.)
let whistleUrl = null;
const whistle = new Audio();

function preloadWhistle() {
  return fetch('audio/whistle.wav')
    .then((res) => { if (!res.ok) throw new Error('Could not load the clip (' + res.status + ')'); return res.blob(); })
    .then((blob) => { whistleUrl = URL.createObjectURL(blob); whistle.src = whistleUrl; })
    .catch((e) => console.warn(e));
}

async function playWhistle() {
  usePlaybackAudio();
  if (!whistleUrl) await preloadWhistle();
  if (!whistleUrl) throw new Error('The whistle clip is missing.');
  whistle.currentTime = 0;
  await whistle.play();
  await new Promise((resolve) => {
    whistle.onended = resolve;
    setTimeout(resolve, 3000);
  });
}

// iPadOS only lets a page make sound after a tap. Call this from a tap
// (e.g. the Start button) so later cues, played by a timer, are allowed.
function unlockSound() {
  usePlaybackAudio();
  if (whistleUrl) {
    whistle.muted = true;
    whistle.play().then(() => {
      whistle.pause();
      whistle.currentTime = 0;
      whistle.muted = false;
    }).catch(() => { whistle.muted = false; });
  }
}
