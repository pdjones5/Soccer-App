<!-- The product requirements. Source of truth for what to build. Plain text from the owner's original draft. -->

Soccer Mat Companion App – PRD v1.0
Draft for planning · December 2026 · Working title: TBD
1. Overview
A companion app that turns the ECENUR soccer training mat (35 x 24 in, non-slip, with guide, storage bag and return net) into a guided footwork training program. It provides drills, timers and quiet progress tracking so every session has a purpose, so the child keeps falling in love with soccer and gets lasting enjoyment from the mat.

* Primary user: the child (age 10, medium-to-advanced level). The app addresses him by name and is tailored to him.
* Secondary user: the parent, who sees a private summary behind a parent-only gate.
* Device: iPad on an angled stand (Osmo-style), landscape, screen on.

2. Problem and opportunity
A mat plus a printed guide works for the first few days. After that, practice tends to repeat the same drills or lose direction. The app adds:

* Structure: what to practice today, and in what order
* Pacing: timers, rep prompts and rest intervals, so he can focus on the ball and not on counting
* Quiet progress: a simple personal-bests log tied to real skills, available if he wants to look but never prompting him to come back
* Variety: a growing set of drills so the mat stays interesting
* Joy in the movement: playful drill names and short challenges, with no points, rewards or competition mechanics
* Enjoyment of the mat itself: the app makes the toy more exciting to pick up, then gets out of the way

The central goal is that he gets better at his footwork and decision making. Adjacent we want him to enjoy the mat. The app cannot measure that directly, so enjoyment is a design principle for every feature decision, not a metric.
3. Design principles
The screen serves the ball. The app is a launchpad, not a destination. His joy should come from what he does physically, and nothing in the app should compete with the ball for his attention.
Firm rules for everything child-facing:

* No streaks, badges, points, levels, unlockable rewards or variable rewards
* No push notifications or reminders that pull him back
* No leaderboards, social features or sharing
* No autoplay, endless feeds or "next up" prompts. Sessions end at a natural stopping point.
* No feature may use engagement data to change what he sees or is prompted to do

Coach voice. A motivational coach and supportive friend that uses his name. It is warm, brief and specific (for example, "Nice, those inside touches were quick"). Guardrails:

* It never claims feelings, friendship or a relationship, and never acts like it misses him
* It nudges toward real people ("Show someone at home," "Try this with a teammate")
* No guilt or pressure when he skips a day, and no praise loops
* The tone respects his level and is never babyish

4. Goals and non-goals
Goals (v1)

* Skill growth first: he gets better at his footwork and decision making
* Enjoyment: he likes playing with the mat and wants to pick it up
* Easy to start: he can begin a session in under 10 seconds, with no help
* Right-sized sessions: 10 to 15 minutes
* Visible progress through a quiet personal-bests log
* Practice supports his love of the game and never feels like homework
* Healthy screen use: the app gets him onto the mat, then fades into the background
* Parent insight: you can follow usage, progress and enjoyment signals from your phone

Fast follow (shortly after v1)

* Camera-based analysis (see section 8)

Non-goals (v1)

* Social or leaderboard features
* Child accounts, ads or in-app purchases
* Child-facing streaks, badges, levels, points or rewards
* Push notifications or reminders
* Replacing coaching. This is practice support, not instruction.

5. User needs
The child

* Get better at soccer footwork
* Clear drill demos (short animations or illustrations)
* Big, simple controls that work while standing and moving
* A quick start, so the screen is a launchpad and not a destination
* Real accomplishment that comes from the ball ("I can do 20 touches now")
* Kid-appropriate language, without being babyish
* Joy in the movement itself

The parent

* Safety: no strangers, no unsafe content, reminders to clear the practice space
* Privacy: no child accounts, no personal data collected, and only minimal session summaries leaving the iPad, to a private parent-only account
* No surprise costs
* Visibility into what he practices
* Low effort: quick setup and nothing to maintain

6. Core features
MVP (v1)

* Drill library: a short demo per drill, playful names, clear cues (see section 7)
* Session builder: pick a drill or take a suggested routine, with a built-in timer, rep prompts and rest prompts. Every routine includes at least one right-foot, one left-foot and one both-feet drill.
* Hands-free mode: large on-screen controls plus audio cues ("switch feet," "10 seconds left") so he can put the iPad down and play
* Coach voice and personalization: uses his name, set once during parent setup
* Clean session endings: a brief wrap-up, then it stops
* Parent analytics on your phone: usage, progress and enjoyment signals for the parent. Events log on the iPad from day one and sync to a private parent-only account, which opens in the same app on your phone (see sections 8 and 9).
* Personal-bests log: a quiet record of real skills (for example, most touches in 30 seconds). He can open it if he wants; it never reminds, celebrates with animations or pushes him to beat it.
* Parent view: metrics and settings behind a parent-only gate (see section 8)

Fast follow

* Camera-based analysis (see section 8)
* Custom drills
* Mat patterns: the 17 printed patterns in section 7 (confirmed for v1)

Later ideas

* Return-net drills
* Printable drill cards that mirror the app

7. Drill library (22 technique drills and 17 mat patterns)
Every drill has a foot mode: one foot (right), one foot (left), both feet alternating or both feet combined. One-foot drills run a right set and then a left set, with the coach voice calling the switch. Each drill has a progression ladder: slow and controlled, then tempo target, then eyes up, then reaction cue. The default routine starts at Core level, with an optional skippable warm-up (basic toe taps are warm-up only, since they are too easy for him).
One foot (Core)

* Speed toe taps (20s per side): toe taps on a tempo target
* Moving toe taps (30s per side): taps while the ball travels slowly sideways across the mat
* Sole roll with quick direction change (30s per side): roll side to side, then switch to forward and back on the coach's call
* Inside-outside chain (30s per side): steady inside-outside touches while the ball travels in a small circle

One foot (Challenge)

* L-drag (8 reps per side): drag back with the sole, then push square with the inside of the same foot
* Pull-push (8 reps per side): roll back with the sole, then push forward with the laces
* V-pull (8 reps per side): pull back at an angle, then return, tracing a V
* One-foot combo chain (8 reps per side): link three moves with one foot without the ball leaving the mat
* Reaction one-foot (30s per side): the app calls a random move by voice and he switches instantly

Both feet, alternating (Core)

* Speed alternating taps (20s): alternating toe taps on a tempo target
* Moving alternating taps (30s): alternating taps while the ball travels slowly around the mat
* Inside-inside, quick (30s): pass the ball between the insides of both feet in a tight space
* Foundation touches, eyes up (40s): quick alternating touches while the app calls out something to look at (a number or a color)

Both feet, alternating (Challenge)

* Pull-back switch (30s): pull back with one sole, then switch feet for the next pull, building speed
* Reaction alternating (30s): random voice calls with instant switches between feet

Both feet, combined (Core)

* Figure eight (40s): curl the ball around a path with the inside of one foot, then the other

Both feet, combined (Challenge)

* Kick-over and pull-back (8 reps): knock the ball across with the inside of one foot, pull back with the sole of the same foot, then the other side
* Linked combo (L-drag into pull-push) (8 reps): chain two moves using a different foot for each
* Three-move chain (8 reps): link three moves across both feet without the ball leaving the mat, then reverse the order
* Mat footprint pattern (varies): replaced by the 17 printed patterns below, now that the mat guide is known.

Printed mat patterns (from the mat's guide sheet, added Dec 25)
The mat has six numbered zones in two rows, with arrows along every route:

    3  4  5
    2  1  6

Zone 1 (the ball) is the start spot. The guide sheet shows 17 patterns. Each is a route through the zones, mostly starting and ending at 1. Left-foot patterns use the left side of the mat (2 and 3) and right-foot patterns the right side (5 and 6).

* Left-foot dribble: 1 > 2 > 1
* Right-foot dribble: 1 > 6 > 1
* Left-foot diagonal: 1 > 3 > 1
* Right-foot diagonal: 1 > 5 > 1
* Left-foot L-shape: 1 > 4 > 1 > 2 > 1
* Right-foot L-shape: 1 > 4 > 1 > 6 > 1
* Double-foot lateral dribble: 2 > 1 > 6 > 1 > 2, then 3 > 4 > 5 > 4 > 3
* Single-foot vertical pull: 2 > 3 > 2, 1 > 4 > 1, 6 > 5 > 6
* Left-foot square, clockwise: 1 > 2 > 3 > 4 > 1
* Right-foot square, clockwise: 1 > 4 > 5 > 6 > 1
* Left-foot square, anticlockwise: 1 > 4 > 3 > 2 > 1
* Right-foot square, anticlockwise: 1 > 6 > 5 > 4 > 1
* Left/right-foot V-shape: 1 > 3 > 1 > 5 > 1
* Left-foot triangle, clockwise: 1 > 2 > 3 > 1
* Left-foot triangle, anticlockwise: 1 > 3 > 2 > 1
* Right-foot triangle, clockwise: 1 > 5 > 6 > 1
* Right-foot triangle, anticlockwise: 1 > 6 > 5 > 1

Proposed levels (confirmed by the owner on Dec 25 as a starting point, to be reviewed as he plays; he is 10 and has played for years):

* Core: dribbles, diagonals, L-shapes, V-shape, triangles (all four), single-foot vertical pull
* Challenge: squares (all four) and the double-foot lateral dribble

How the app uses the mat patterns:

* Pattern plus technique: the routes are simple, so the challenge comes in layers. Each pattern runs first with a plain touch, then with a technique from the library (sole roll, inside-outside, L-drag, pull-push), then at a tempo target, eyes up, and finally with a reaction cue. These layers are each drill's "progression" list.
* Foot rule: one-foot patterns come in left and right versions. Each left and right pair is one one-foot drill: one set on each side ("switch feet" between), with the right foot on the right side of the mat (5 and 6) and the left foot on the left side (2 and 3). The session builder runs both sides and keeps the foot-mix rule.
* Voice and display: the screen shows the route on the zone map, and the coach voice calls the zones ("two, three, back to one") so he can keep his eyes on the ball.
* Camera (fast follow): with six fixed zones, zone coverage and pattern completion become concrete checks.

In the drill data file the 17 patterns are 10 drills. Three existing drills were reused rather than duplicated: L-Pulls (now the one-foot L-shape), V-Runs (the V-shape) and Line Insides (now the full double-foot lateral dribble, both lines). Seven are new: Side Dribble, Diagonals, Vertical Pulls, Clockwise Triangles, Anticlockwise Triangles, Clockwise Squares and Anticlockwise Squares. The patterns' wording and demos in the app are written originally for this app.

The library is a simple editable data file (name, level, foot mode, duration, cues, metric, and an optional route as a list of mat zones) so new drills can be added without changing code. Drill descriptions and demos are written originally for this app.
8. Measurement
Visible to the child: only his personal-bests log and the current drill's timer and cues.
Parent-only (hidden from him, never used to trigger anything):

* Time in app, per session and per week
* Frequency (sessions per week)
* Return rate (how often he comes back after a gap)
* Streaks (consecutive days or weeks)
* Engagement: drills chosen, completed versus abandoned, drills he repeats
* Skill data: personal bests over time, plus camera data once it ships

These numbers are easy to misread. More time in the app is not success, and a streak ending is not failure. For a screen-light design, a short session followed by plenty of time on the mat is the best outcome. The data is most useful for spotting a drill he often abandons (too hard or too boring) or a drop in use that might mean the mat has lost its spark.
Where the data goes. Session summaries sync from the iPad to a private, free backend that only the parent account can read. The iPad can write data but never read it back, and the parent dashboard opens in the same app on your phone after sign-in.
Measuring enjoyment. The app cannot observe enjoyment directly, so the parent view shows signals instead: drills he starts by choice, drills he repeats, drills he abandons, and session length against the 10 to 15 minute target. These are clues for you, not scores, and they never change what he sees.
Camera analysis (fast follow). The camera watches the mat from the stand. Everything is processed on the device, and no video is saved or uploaded. Feedback is neutral and informational ("14 touches left foot, 18 right foot"), with no scores, praise loops or rewards. Proposed priority order:

1. Auto start and stop: detects when he is in position and starts or ends the timer
2. Touch counting during timed drills
3. Rep counting for patterned drills
4. Left versus right balance
5. Tempo and rhythm consistency
6. Ball staying on the mat
7. Mat zone coverage
8. Drill completion detection
9. Body posture and balance (pose tracking)
10. Head position (looking down at the ball versus up)
11. Footwork form checks for specific moves

Honest caveat: tracking a small ball and fast feet from one tablet camera is the hardest technical part of the project. Body pose is well supported, but ball tracking and form checks need prototyping with the real mat, which is why camera work is a fast follow and not a v1 promise.
9. Technical approach and constraints

* Platform: web app (PWA) installed to the iPad home screen via Safari's Add to Home Screen. Free hosting on a static host such as GitHub Pages, Cloudflare Pages or Netlify. No Xcode, signing, weekly re-installs or paid developer program needed. A native iPad app remains an option if camera features later need it.
* Offline: works offline once loaded, using a service worker
* Screen on: use the screen wake lock so the iPad does not sleep mid-session
* Audio cues: browser speech synthesis or short pre-recorded clips (to be tested on the iPad)
* Layout: landscape-first, readable from a few feet away, large tap targets
* Data: logged on the iPad first. Only minimal session summaries sync to a private, free backend (for example Firebase) that only the parent account can read; the iPad can write but never read. No child accounts, third-party analytics, ads or trackers. His name, video, images and audio never leave the iPad. The hosted app files are static.
* Backup: an export option in the parent view, since browser storage can be cleared
* Parent gate: a passcode or simple challenge the child will not guess. A weak gate would expose the parent-only metrics.
* Child privacy: COPPA applies to under-13s. Local-only storage with no personal data collection is the simplest compliant design.
* Physical safety: a brief reminder to clear the space, a reminder to stop if anything hurts, and guidance on stand placement away from moving feet
* Things to test early on the real iPad: screen wake lock, audio during sessions, whether camera permission re-prompts each launch, and saved data surviving

10. Success criteria
Success is judged mostly in person, not by the app.

* He gets better at his footwork and decision making, shown by rising personal bests and, later, camera data
* He picks up the mat on his own, and it does not end up in a closet after the first week
* He is smiling, experimenting and showing you a move he learned
* He can name a skill he has improved
* He puts the iPad down and plays, and stops when he is done without wanting "one more"
* Setup and upkeep are easy for you (under 5 minutes, nothing to manage)

The parent-only metrics in section 8 are a supporting signal, not the goal.
11. Build plan
The build uses Claude Code, with about three weeks until Christmas. The plan puts the core loop first, keeps camera work out of v1, and leaves buffer before the gift is wrapped up. Dates are approximate.
Stage 0: Setup and risk check (days 1 to 2)

* Create the repository and free hosting, and deploy a bare PWA shell
* Install it on the iPad and test the risky basics: screen wake lock, audio and speech, landscape layout on the stand, and a camera permission check for later
* Outcome: confirm the web-app route works on the real iPad before building on it

Stage 1: Core loop (days 3 to 7)

* Drill data file and drill list
* Drill screen with timer, rep prompts, rest prompts and audio cues
* Right set, then left set flow for one-foot drills
* Clean session ending
* Outcome: he can pick a drill, play it hands-free and finish

Stage 2: Sessions, coach voice and progress (days 8 to 11)

* Session builder and suggested routines, with the foot-mix rule
* Coach voice using his name, set during parent setup
* Personal-bests log
* Outcome: a full 10 to 15 minute routine feels like coaching

Stage 3: Parent view and phone sync (days 12 to 17)

* Parent gate, parent-only metrics, settings (name, default level) and clear-all-data
* Data export for backup, plus free backend setup, sync and the phone dashboard behind parent sign-in (about 3 to 4 extra days)
* Outcome: you can see how it is going without it ever showing up on his side

Stage 4: Polish (days 18 to 20)

* Simple drill demos or illustrations
* Layout and readability checks on the stand, offline behavior, and edge cases (interrupted sessions, app switching)
* Outcome: it feels good to use on the real iPad

Stage 5: Hardening and buffer (days 21 to 23)

* Full dry run on the iPad, fixes, and a clean install the day before Christmas
* Outcome: reliable on the day, with room for surprises

After Christmas

* Add any further guide drills to the data file (the 17 printed patterns are already in section 7)
* Camera work in small steps: camera preview and permissions, then pose-tracking prototype, then touch counting, then balance and tempo, then the rest of the list in section 8
* Optional: custom drills, return-net drills

If time runs short, cut in this order: drill demo polish, suggested routines (keep manual pick), then phone sync and dashboard (events keep logging on the iPad and sync after Christmas), then the parent metrics (keep only the basics).
12. Open items and proposed defaults
These are proposals, not decisions. Confirm or change each one.

* Working title: deferred
* His name and how he is addressed: set during parent setup. Confirm full name or nickname.
* Parent view contents: proposed to include the metrics in section 8, with a data export and a clear-all-data option
* Privacy of his log: proposed that his personal-bests log is visible to both of you, with no hidden areas
* Camera priorities: proposed order in section 8. Confirm or reorder.
* Weaker foot: is one foot noticeably weaker? If so, the default routines could weight that side.
* Starting level: proposed to start at Core with an optional warm-up. Adjustable by you in the parent view.
* Mat guide: now known: 17 patterns on a six-zone grid (section 7). The zone layout and printed lines match the real mat, and every route follows them. The proposed levels are confirmed as a starting point and will be reviewed as he plays. The 17 patterns are confirmed for v1.

13. Risks

* Camera tracking accuracy on a small ball and fast feet. Mitigation: fast follow, prototype early with the real mat.
* Web-app limits on iPad (wake lock, audio, camera permission behavior). Mitigation: Stage 0 testing, with native as the fallback.
* Browser storage being cleared. Mitigation: export option, installed home-screen app.
* Three-week timeline. Mitigation: core loop first, cut order defined, buffer in Stage 5.
* Drift into engagement features. Mitigation: the firm rules in section 3, reviewed before each stage.
* Data leaving the iPad. Mitigation: summaries only, with no name, video, images or audio; write-only from the iPad; parent-only read access; a delete-all option.