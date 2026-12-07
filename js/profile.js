/*
  His profile: his first name and his weaker foot. Set by a parent on the
  iPad checklist page.

  Stored on this iPad only (localStorage). It is never synced, never put in
  the event log, and never sent anywhere. It is not in the code or on GitHub.
*/

const PROFILE_KEY = 'footwork.profile';

function getProfile() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(PROFILE_KEY)); } catch (e) { saved = null; }
  return Object.assign({ name: '', weakerFoot: 'left' }, saved || {});
}

function saveProfile(profile) {
  const clean = {
    name: String(profile.name || '').trim().slice(0, 30),
    weakerFoot: profile.weakerFoot === 'right' ? 'right' : 'left'
  };
  localStorage.setItem(PROFILE_KEY, JSON.stringify(clean));
  return clean;
}

// Say his name with the iPad's built-in voice (the recorded coach voice
// can't know his name). Must first be called during a tap. Finishes when
// done, or after 3 seconds at most (iOS doesn't always report the end, and
// the built-in voice is silent when the iPad is on Silent).
function sayName() {
  const name = getProfile().name;
  if (!name) return Promise.resolve();
  return Promise.race([
    speakBuiltIn(name).catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, 3000))
  ]);
}
