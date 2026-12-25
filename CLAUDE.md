# Notes for Claude

A companion web app (PWA) for a soccer footwork training mat, for a 10-year-old.
It runs on an iPad in landscape, on a stand. The screen often faces away from
him, so everything he needs while playing must be **audible**.

- **Source of truth:** `docs/PRD.md`. Build in stages and stop for review after each.
- **Live site:** https://pdjones5.github.io/Soccer-App/ (GitHub Pages, deploys from `main`).
- **The owner is not a full-time developer.** Keep the code simple and readable,
  with plain-words comments. Explain any new dependency before adding it.

## Hard rules (never break, never bend)

- No streaks, badges, points, levels, rewards, leaderboards or sharing anywhere child-facing.
- No push notifications, reminders, autoplay, "next up" prompts or endless loops. Sessions end cleanly.
- No feature may use engagement data to change what he sees.
- Coach voice: warm, brief, uses his name, never claims feelings or friendship, no praise loops, never babyish.
- His name is stored on the iPad only. Never sync it. Never send video, images or audio anywhere.
- No third-party analytics, ads or trackers.
- **Never write the child's first name into any file in this repo** (code, docs, tests, commit messages).
  The app gets it from the parent at setup (`js/profile.js`).
- Camera feedback is neutral and informational ("14 left, 18 right"): no scores, praise or rewards.
  Parent-only numbers stay behind the passcode (`js/gate.js`).

## How the owner likes to work

- **Ask before adding anything not in the PRD.**
- After each stage, summarize: what works, what doesn't, and what to test.
- The owner usually works from a phone, so tests live **in the app**:
  Parent → Test list (`tests.html`, `js/tests.js`). Add each new step's tests there.
  Results come back via the "Copy results" button, pasted into chat.
- Keep `README.md` (the parent-facing guide) up to date when behavior changes.

## Making a change

1. Edit plain HTML/CSS/JS. There's no build step and no package.json.
2. **Bump `VERSION` in `sw.js`** on every code change (name it after the change,
   e.g. `'touch-fix-2'`). Add any new file to `ASSETS` in `sw.js`.
   (`drills.json` and `audio/voice/clips.json` refresh on their own, with no bump needed.)
3. Check it in a browser (below). **For any screen that changed, take an iPad-size screenshot
   (1180x820 landscape) and look at it** before asking the owner to test. The owner should only
   need the real iPad for what a browser can't show: camera, sound, the stand angle.
4. **Review before every commit. This is required, because a push goes live straight away.**
   - Run the `/code-review` skill on the uncommitted changes. Fix what it finds, or tell the owner
     why a finding is being left.
   - If the change made code harder to read, also run `/simplify`. Readable code is one of the owner's rules.
   - In the summary to the owner, say that the review ran and what it found.
   - Skip only for changes that are purely docs or text (no `.js`, `.html`, `.css` or `.json`).
5. Commit and push to `main`. Pushing publishes the live site.
   ```bash
   git -c user.name="pdjones5" -c user.email="pdjones5@users.noreply.github.com" commit -m "..."
   git -c push.negotiate=true push -q origin main
   ```
   A "repository moved" notice on push is harmless.
6. Tell the owner the new version name, so they can check it on the iPad
   (Copy results shows it; close and reopen the app to update).

## Checking in a browser

- Serve the folder: `python3 -m http.server 8138` (stop it afterwards).
- Use Playwright with the pre-installed Chromium, at iPad landscape size.
- Parent pages sit behind the passcode. For tests, set `sessionStorage['footwork.gateOpenUntil']`
  to a future timestamp to skip the gate.
- The Camera lab needs a fake camera: Chromium's `--use-fake-device-for-media-stream`
  with `--use-file-for-fake-video-capture=<file>.y4m`.
- Check that there are no console errors and no requests to anywhere except the site itself
  (plus Firebase for parent sync).

## Where things are

- `drills.json` holds all the drills. `js/main.js` runs the app flow and `js/runner.js` runs a single drill.
- `js/profile.js` stores his name and weaker foot on the iPad only. `js/events.js` is the on-iPad event log.
- `js/sync.js`, `js/firebase-config.js` and `firebase/firestore.rules` handle parent-only sync.
  The iPad can write but never read.
- Camera lab (parent-only test bench): `camera.html` and `js/camera-lab.js`, plus the counters
  `js/touch-counter.js`, `js/reps.js`, `js/presence.js`, `js/touch-stats.js`, `js/recorder.js` and `js/setup-check.js`.
  MediaPipe tasks-vision 0.10.35 is vendored in `vendor/mediapipe/`.
  - The counter files are plain scripts (globals, no `import`), so they can be loaded in Node with `vm`
    and replayed against recordings.
  - Landmark numbers: left side is odd, right side even. Hips 23/24, knees 25/26, ankles 27/28,
    heels 29/30, toes 31/32.
- Camera lab **recordings** ("Record numbers", format `FOOTWORK-REC 1`):
  - Line 1 is the format name and line 2 is a JSON header (camera, size, sensitivity, spots, lab counts).
  - Then one line per frame: `ms x,y,v` for each of the 10 points, with v from 0 to 9.
  - **These are pose data of a child: never commit them to this repo.**
    Keep them in `recordings/`, which is git-ignored.
- **Tuning tools:** `tools/camera/` (see its README). After any change to a counter, run
  `node tools/camera/test-touch-counter.js` (and `test-setup-check.js` for the setup check) and replay the recordings with `node tools/camera/replay.js <file>`.
  Recordings don't survive a new session: ask the owner to attach them as files, not paste them.

## Status (update this as things change)

- **Before Christmas Eve:** the Stage 5 dry run (`DRY_RUN.md`) and the clean install are NOT done.
  The optional Firebase key restriction is not done either. Remind the owner.
- **Camera, in PRD order:**
  - Auto start/stop works on the iPad.
  - Touch count was retuned on real recordings (version `touch-fix-3` or later; walking is judged before the lift since Dec 20).
    It's good front-on, but unreliable when the camera is at an angle, because MediaPipe swaps left and right.
    The owner says the real stand position is "in between". The next step is a slow, known recording
    at that angle: 4 left taps, a pause, then 4 right taps.
  - **After-the-drill count** (`js/touch-review.js`, version `touch-review-1`, Dec 20): counts the whole
    drill at Stop count, shown in the lab next to the live count. Built because angled recordings showed each
    tap as two lifts (out, then back) plus whole-body bobs. Dec 20 angled recording: live 7/4, after the drill 6/6.
    Next: owner's Test list runs (`cam-review`) and more recordings as FILES (pasted text can't be replayed),
    scored with `node tools/camera/score.js` (real counts in `recordings/expected.json`).
  - Rep count doesn't work yet. It needs the mat, which is boxed until Christmas,
    with all six spots marked.
- **Security review (Dec 20):** his name now only goes to on-device voices (`js/sound.js`).
  Decided, leave as is: Firestore rules let *any* signed-in device add events, so someone with the public
  config could add junk (they can't read anything). Low risk; the owner chose not to pin the iPad's device id.
  Keep the Firebase project on the free Spark plan (no billing), so abuse can't cost money. Don't raise it again
  unless something changes (for example billing is added or real junk shows up).
- **Setup check (Dec 20, version `setup-check-1`):** the music stand is shared and moves, so the Camera lab
  saves "the right setup" and talks him/the parent back to it (`js/setup-check.js`, tests in
  `tools/camera/test-setup-check.js`). Tolerances were checked on real recordings: two separate front-on days
  pass, the angled one fails (on distance, 24% further). The facing check only catches big angles (about 40°+):
  hip width is too jumpy to see smaller ones, and it can't tell left from right. Not yet tested on the iPad
  (Test list → cam-setup).
- **Mat guide (Dec 25, version `mat-patterns-1`):** the 17 printed patterns (PRD section 7) are in `drills.json`
  as 10 drills: left/right pairs are one one-foot drill (right foot on the 5/6 side, left on the 2/3 side).
  Reused: L-Pulls (now one-foot), V-Runs (now Core), Line Insides (now both lines, Challenge). New: Side Dribble,
  Diagonals, Vertical Pulls, Clockwise/Anticlockwise Triangles, Clockwise/Anticlockwise Squares. Levels are a
  starting point the owner will review (Test list → mat). Progression lists are filled in but not shown in the app.
  Voice zone calls ("two, three, back to one") are in the PRD but NOT built: proposal sent, waiting on the owner's OK.
  L-Pulls and Line Insides got new ids (`l-pulls-one-foot`, `line-insides-both-lines`) because a rep changed, so old
  bests aren't compared with a different drill. Known gap for rep counting: paired drills list both sides' routes in
  `diagram.routes`, so the Camera lab rep counter accepts either side, and multi-part drills (Line Insides,
  Vertical Pulls) count each part as a rep. Fix (routes per side / per full rep) when reps are tuned.
- **Later:** ball on mat and zone coverage (both need the mat).
  Moving lab counts into real drills waits on accuracy and the owner's go-ahead.
