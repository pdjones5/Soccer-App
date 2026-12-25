# Soccer-App (Footwork Mat companion)

An installable web app (PWA) for a soccer footwork training mat. It runs on an
iPad in landscape. He picks a drill and plays
it hands-free with a timer and spoken cues, and the session ends cleanly.

Plain HTML, CSS and JavaScript. No build step, no analytics. One dependency: MediaPipe Pose, used only by the parent-only Camera lab (see below).

## Still to do before Christmas

- **Parent → Test list** (`tests.html`, `js/tests.js`) is the running list of
  everything built but not yet tested on the real iPad, with places to note
  results and a "Copy results" button. The on-iPad dry run in `DRY_RUN.md` has **not**
  been done (skipped on Dec 8, 2026). Do it, and the Christmas Eve clean
  install, before he gets it.

## Files

| File | What it does |
| --- | --- |
| `drills.json` | **All the drills.** Edit this to add or change drills (see below) |
| `index.html`, `js/main.js` | The app: drill list → intro → drill → wrap-up → session done |
| `js/diagram.js` | Draws the mat picture on a drill's intro |
| `js/runner.js` | Runs one drill: (rest), get ready, sets, switch feet, rep counts, calls |
| `js/routine.js` | Today's routine: picks the drills for the day |
| `js/bests.js` | Counts he types in himself, and his best for each drill |
| `js/profile.js` | His name and weaker foot, kept on the iPad only |
| `js/drills.js` | Loads `drills.json` and checks each drill for mistakes |
| `js/events.js` | Event log, saved on the iPad only |
| `js/sound.js` | Plays the coach's voice clips (and the optional whistle) |
| `parent.html`, `js/parent.js` | Parent view: numbers, settings, backup, delete all (behind the passcode) |
| `js/metrics.js` | Works out the parent-only numbers from the event log |
| `js/gate.js` | The parent passcode |
| `js/data.js` | Backup (save and restore) and delete-all |
| `tests.html`, `js/tests.js` | Test list: untested items, results kept on that device, copy to share |
| `camera.html`, `js/camera-lab.js`, `js/touch-counter.js`, `js/touch-review.js`, `js/touch-stats.js`, `js/presence.js`, `js/reps.js`, `js/recorder.js`, `vendor/mediapipe/` | Camera lab: body-tracking test (parent-only) |
| `js/sync.js`, `js/firebase-config.js`, `firebase/firestore.rules` | Phone sync through Firebase (see below) |
| `checks.html`, `js/checks.js` | Parent-only iPad checklist (Stage 0 tests, drill file status, event log), also behind the passcode |
| `js/app.js` | Shared: offline support, sound on silent, Home Screen detection |
| `sw.js` | Service worker: keeps every file on the iPad so the app works offline |
| `tools/camera/` | Scripts for tuning the Camera lab's counters on recordings (see its README) |
| `docs/PRD.md` | The product requirements (what to build, and the rules) |
| `CLAUDE.md` | Notes Claude reads at the start of every session: rules, how to deploy, current status |
| `manifest.webmanifest`, `icons/` | Makes it installable (name, icon, landscape) |
| `audio/whistle.wav` | Whistle for "go" and "done" |
| `audio/voice/` | The coach's voice: recorded clips (British voice "Daniel") and `clips.json` |
| `tools/make_voice_clips.py` | Makes the voice clips (developer tool, not part of the app) |
| `css/app.css` | Styles |

## Editing drills

Drills live in `drills.json`, not in code. Each drill looks like this:

```json
{
  "id": "speed-toe-taps",              // unique, no spaces
  "name": "Speed Toe Taps",            // shown on screen
  "level": "core",                     // "core" or "challenge"
  "footMode": "right",                 // see below
  "duration": { "seconds": 20 },       // or { "reps": 8 }
  "cues": ["First tip", "Second tip"], // shown before the drill starts
  "metric": "touches",                 // what he counts for "Add my count"
  "progression": ["Slow", "Faster"],   // harder versions (later stage)
  "calls": { "everySeconds": [2, 4], "say": ["Left", "Right"] }   // optional
}
```

(JSON doesn't allow comments: they're only here to explain.)

- **footMode**: `"right"` or `"left"` = a one-foot drill. It runs a set with
  that foot, then "switch feet", then a set with the other foot. Times and reps
  are per foot. `"alternating"` and `"combined"` = one set using both feet.
- **duration**: `seconds` counts down. `reps` are counted out loud, one every
  `repSeconds` (set at the top of the file).
- **calls** (optional): random calls during the set, every 2–4 seconds here.
  The first call comes 1 second after "Go!" unless `"firstAfterSeconds"`
  says otherwise.
  Use `"say"` for spoken calls (the screen faces away from him, so this is
  the normal choice). `"show"` puts big words on screen instead.
- **settings** at the top: `getReadySeconds`, `switchSeconds` (the break when
  switching feet), `repSeconds` (pace of rep counting), `restSeconds` (rest
  between drills in a routine), `warmUpDrillId` (the drill used as the
  routine's warm-up; it's left out of the drill list).
  `voiceLeadMs`: extra milliseconds to start counting cues early. The app
  already measures how long the iPad takes to start a clip and allows for
  that; raise this if the voice is still behind, use a negative number if
  it's ahead. Default 0.
  `whistle`: `false` (default) uses spoken "3, 2, 1, Go!" only. `true` adds
  the whistle, but on the iPad the voice went silent after the whistle played,
  so leave it off unless checklist test 3 passes.

After you push a change to `drills.json`, it shows up the second time the app
is opened (the first opening downloads it in the background). No version bump
needed. A drill with a mistake is skipped, and the iPad checklist page says
what's wrong.

## The coach's voice

Every line the coach says is a recorded clip in `audio/voice/`, made with
the free, open-source Kokoro voice generator using its British voice
"Daniel". Clips play even when the iPad is on silent, and work offline.

**After adding or changing drills** (names, cues or calls), make the new
clips. Until you do, those lines are said by the iPad's built-in voice,
which sounds robotic and needs Silent Mode off. The checklist page lists
any line that had no clip.

```bash
pip install kokoro-onnx soundfile        # once; also needs ffmpeg
python3 tools/make_voice_clips.py --model-dir /path/to/kokoro-files
```

The model files are listed at the top of the script. Or ask Claude to run
it. Commit the new files in `audio/voice/` and push.

## Deploying (GitHub Pages, free)

One-time setup: **Settings → Pages → Build and deployment → Source: Deploy from
a branch → Branch: `main`, folder `/ (root)` → Save.**
The site appears at `https://pdjones5.github.io/Soccer-App/` a minute or two
after each push.

**Every time you change a code file:** bump `VERSION` in `sw.js`, for example
`stage0-1` → `stage0-2`. Otherwise installed iPads keep the old cached copy.
The new version loads the next time the app is opened.

## Installing on the iPad

Open the site in Safari → Share → **Add to Home Screen**. Open it from the
icon (not from Safari) when running the checklist. Safari and the Home Screen
app keep separate data and behave slightly differently.

## Today's routine

The big button at the top of the drill list. About 12 minutes: an optional
warm-up, then 4 one-foot drills and 4 both-feet drills (Core only), taking
turns, with a rest between drills. During the rest the coach says
"Rest. Next up." and reads out the next drill.

- The mix changes each day and is the same all day. The date picks it.
  It never looks at what he has done before.
- One-foot drills start with his weaker foot. Set it on the checklist page.
- A new drill in `drills.json` with `"level": "core"` joins the routines
  automatically.

## Parent view

"Parent" at the bottom of the drill list. The first time, you pick a passcode
(4 to 8 digits). 5 wrong tries lock it for 5 minutes. If you forget it, the
only way in is to delete all the app's data on the iPad.

It shows, worked out on the iPad from the event log: sessions and time per
week, session length against the 10 to 15 minute target, days and weeks in a
row, coming back after breaks, and per drill: started (his pick or in the
routine), finished, stopped early, repeats. Plus his counts over time.
Settings: his name, weaker foot, routine level (Core only, or Core and
Challenge), passcode. Backup: save a file (share sheet → Save to Files),
restore from one (nothing is doubled), "Start fresh" (clears the history
and counts but keeps his name, settings, passcode and sync), and delete all
data. See `DRY_RUN.md` for the pre-Christmas checklist and clean install.

## Drill diagrams

Each drill's intro shows a small picture of the mat. Add `"diagram"` to a
drill in `drills.json` to draw its path:

- `{ "routes": [[1, 4, 1]] }`: arrows from spot to spot (1 → 4 → 1).
  Several routes are allowed: `[[1, 3, 1], [1, 5, 1]]`.
- `{ "routes": [[1, 2], [1, 3]], "dashed": true }`: dashed lines, for
  "go when that number is called".
- `{ "move": [[0.6, 0], [0.6, 1], [-0.9, 1]] }`: a move on the spot, seen
  close up from above with his feet at the bottom. Points are in
  ball-widths: x is right (+) or left (-), y is back towards him (+) or
  forward (-). Steps are numbered. One-foot drills show the right foot.
  Add `"curve": true` for circles and figure eights.
- `"caption": "..."` replaces the line under any picture.
- No `"diagram"`: the picture shows the ball on 1 ("on the spot").

Routes and moves play once as a moving ball when the intro opens; "Show
again" replays them.

Spots: 1 bottom middle, 2 bottom-left, 3 top-left, 4 top-middle,
5 top-right, 6 bottom-right.

## Mat patterns

The mat's guide sheet has 17 printed patterns (listed in `docs/PRD.md`,
section 7). In the app they're 10 drills, because each left-foot pattern
and its right-foot mirror are one one-foot drill: the right foot works the
right side of the mat (5 and 6), "Switch feet", then the left foot works
the left side (2 and 3). In a routine the weaker foot goes first.

| Drill | Level | Patterns |
|---|---|---|
| Side Dribble | Core | 1→6→1 and 1→2→1 |
| Diagonals | Core | 1→5→1 and 1→3→1 |
| L-Pulls | Core | the L-shapes, 1→4→1→6→1 and 1→4→1→2→1 |
| V-Runs | Core | V-shape 1→3→1→5→1 (left foot to 3, right foot to 5) |
| Vertical Pulls | Core | 2→3→2, 1→4→1, 6→5→6 (sole pulls) |
| Clockwise Triangles | Core | 1→5→6→1 and 1→2→3→1 |
| Anticlockwise Triangles | Core | 1→6→5→1 and 1→3→2→1 |
| Clockwise Squares | Challenge | 1→4→5→6→1 and 1→2→3→4→1 |
| Anticlockwise Squares | Challenge | 1→6→5→4→1 and 1→4→3→2→1 |
| Line Insides | Challenge | lateral dribble 2→1→6→1→2, then 3→4→5→4→3 |

L-Pulls, V-Runs and Line Insides were existing drills, changed to match
the guide. V-Runs kept its bests. L-Pulls (now one foot) and Line Insides
(now both lines) changed what a rep means, so they start with fresh bests. The levels are a
starting point: change `"level"` in `drills.json` if one feels too easy or
too hard. Each pattern drill's `"progression"` lists the next layers
(plain touches, then a technique, tempo, eyes up, reaction calls); the app
doesn't show these yet.

## Camera lab (test)

Parent view → "Camera lab (test)". A parent-only test page: the back camera's
live picture with a stick figure tracking his body, and how often each foot is
tracked. It's the first step of the camera work (pose tracking), to see whether
the stand's position lets the iPad see his feet well enough for touch counting.

- Runs entirely on the iPad. Nothing is recorded, saved or sent, and the page
  blocks connections to anywhere but this app.
- Uses **MediaPipe Pose 0.10.35** (Google, Apache 2.0), kept in
  `vendor/mediapipe/` (about 17 MB). It's the app's only outside code. See
  `vendor/mediapipe/README.md` for why it's this version (newer versions send
  usage metrics to Google).
- **Camera: Back / Front**: Back is the one drills use. Front is for setting
  up: turn the iPad round so the screen faces the mat and you can see yourself
  (shown like a mirror). It's a guide only, since the front camera sits
  elsewhere and sees a different view; finish with Back. Each camera keeps
  its own spot marks.
- **Setup check**: for a stand that moves. Set it up right once, have him
  stand on the start spot facing the iPad, and tap **Save setup** (numbers
  only, no picture; one per camera). After the stand has been moved, tap
  **Check setup** with him on the start spot: it says one fix at a time,
  out loud ("Move the stand a little closer", "From behind the iPad, turn
  it a little to the left", "Tilt the iPad down a little", "Move the stand
  round so it's straight in front of the mat") until "Setup's good." Small
  differences are fine: up to 12% nearer or further, about a third of a leg
  length across or up and down, and up to about 40° off straight on. A
  faint outline shows where his hips and feet should be. Once it's good,
  marked spots should line up again (if they look off, mark them again).
  One thing it can't tell: an angle to the left looks the same to it as the
  same angle to the right, so keep a floor mark for which side the stand
  goes. Lab only for now.
- **Mat spots**: have him stand on each spot in turn and tap its number
  (1–6). This tells the camera where the spots are in its picture; it's saved
  on the iPad only. Re-mark if the stand moves.
- **Auto start and stop**: shows "Started" (with a timer) once he stands
  still on spot 1 for 1.5 s, and ends when he's out of sight or well off the
  mat for 3 s. Without spot 1 marked it starts anywhere and only stops when
  he's out of sight. Lab only for now.
- **Rep count**: pick a drill that travels a route (10 drills; the route
  comes from its `diagram.routes` in drills.json, e.g. 1 → 4 → 1). It shows
  the spot he's on, his trail of spots, and reps. A rep counts only if every
  spot of the route was seen; the trail shows what was missed. Needs the
  spots marked. Lab only for now.
- **Record numbers (for Claude)**: records only the tracker's numbers (hip,
  knee and foot positions per frame; no picture or sound) for up to 30 s, plus
  what he actually did. **Save as file…** shares it as a .txt file named with
  the date and what he did (AirDrop or Save to Files), to attach in the chat
  with Claude; **Copy text** is the fallback. Used to tune the counters
  against real movement. Stays on the iPad unless the parent shares it.
- **Touch count**: counts toe taps per foot. A touch = the foot lifts onto the
  ball (above the floor and above his other foot, so little hops don't count)
  and comes back down to where it started. Stepping back from the ball isn't
  a second touch, which matters with the front camera. Steps while walking
  (his hips moving a lot just before the lift) aren't counted either, but
  swaying or leaning during a tap is fine. A foot held up on the ball for
  more than a second isn't counted (toe taps are quick). Tap Start count: after a 3-second countdown it counts
  until you tap Stop count, so stepping on and off isn't counted. Count 20 out
  loud and compare; change Sensitivity if it's off. Lab only for now.
- **After the drill** (being tested): a second touch count, worked out when you
  tap Stop count from the whole drill at once (`js/touch-review.js`). It
  measures each foot against where that foot usually rests, so it adjusts to
  the camera angle; it ignores both feet rising together (a bob or hop); and it
  counts a tap's "out and back" (two lifts of the same foot close together) as
  one tap. It also says if his feet couldn't be seen for part of the drill.
  The numbers are kept in memory between Go and Stop count only, then dropped.
  Known limits: one-foot taps quicker than 0.8 seconds apart, and alternating
  taps faster than about 4 a second, may be undercounted. A drill longer than
  10 minutes is only counted for its first 10 minutes (the lab says so).
- **Balance and tempo** (from the same count): left/right split, touches a
  second, how even the gaps between touches were, and whether he sped up or
  slowed down in the second half. Parent information only, never a score.
- The 17 MB loads the first time the lab is opened (with internet), then works
  offline. The drills never load it.

## Phone sync (Firebase)

So you can see the parent view on your phone. The iPad sends its event log
and his counts (never his name, video, images or audio) to a free Firebase
project that only your parent account can read. The iPad can add data but
can't read it back. No Firebase code library is used: `js/sync.js` talks to
Firebase's web API directly.

Setup (once):

1. https://console.firebase.google.com → Add project. Turn **off** Google
   Analytics.
2. Build → Authentication → Get started → Sign-in method: turn on
   **Email/Password** and **Anonymous**.
3. Authentication → Users → Add user: your email and a password. Copy the
   **User UID**.
4. Build → Firestore Database → Create database → production mode.
5. Firestore Database → Rules: paste `firebase/firestore.rules`, replace
   `PARENT_UID` with your User UID, Publish.
6. Project settings (gear) → General → Your apps → Web (`</>`) → register
   (no hosting). Copy `apiKey` and `projectId` into `js/firebase-config.js`
   and push. These two values are not secret; the rules protect the data.
7. On the iPad: Parent → Phone sync → Turn on sync for this iPad.
8. On your phone: open the app's address, Parent, set a passcode for the
   phone, then sign in with the email and password from step 3.

The iPad sends after "Done for today" and whenever the app opens (if it's
offline, it sends next time). "Delete all synced data" on the phone deletes
everything in Firebase; the iPad's own data stays.

## His name

A parent types it in the parent view (Settings). It is kept on that iPad
only: not in the code, not on GitHub, not in the event log, never synced.
The recorded coach voice can't say it, so the iPad's built-in voice says it
at the start and end of a routine. That voice is silent when the iPad is on
Silent.

## Personal bests

After a drill he can tap "Add my count (optional)" and type what he counted
(per foot for one-foot drills). "My bests" (bottom of the drill list) shows his
best for each drill. A new best is saved as a `personal_best` event: the count
is in `reps`, and the foot in `footMode`.

## Privacy

Everything stays on the iPad. The camera test shows a live preview only.
Nothing is recorded, saved or sent. The event log holds only drill ids, times
and counts, with no name or personal details. The backup file has no name
either. Only the parent view (behind the passcode) shows the numbers. Syncing to a parent-only account
is planned for Stage 3.
