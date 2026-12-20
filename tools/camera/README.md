# Camera lab tools

Small Node scripts for tuning the Camera lab's counters on real movement.
They load the app's own counter files from `js/`, so they test exactly the
code the iPad runs. No packages to install: plain `node` is enough.

## The loop

1. On the iPad: Parent → Camera lab → **Record numbers**, do a known sequence
   (for example "6 toe taps each foot"), then **Save as file…** and attach
   the file in the chat with Claude.
2. Claude saves it in `recordings/` at the top of the repo. That folder
   is ignored by git: **recordings are pose data of a child and never go in the repo.**
3. Replay it, change `js/touch-counter.js`, and replay again until the counts match.
4. Run the simulated tests, so the change didn't break anything else.

## The scripts

| Script | What it does |
| --- | --- |
| `replay.js <file>` | Counts the recording at Low / Normal / High, like the Camera lab would |
| `trace.js <file>` | Foot heights frame by frame, with each counted touch marked |
| `check-sides.js <file>...` | How often the camera mixed up his left and right (should be near 0) |
| `check-walking.js <file>...` | Hip movement before each touch (the walking check) |
| `test-touch-counter.js` | Simulated tests for the touch counter, with PASS/FAIL for each |
| `test-touch-review.js` | Simulated tests for the after-the-drill count (`js/touch-review.js`) |
| `score.js` | Scores both counters against every recording with a known count (see below) |
| `test-setup-check.js` | Simulated tests for the setup check: small differences pass, big ones give the right fix |

Example:

```bash
node tools/camera/replay.js recordings/taps-dec16.txt
node tools/camera/test-touch-counter.js
node tools/camera/test-touch-review.js
node tools/camera/score.js
```

## Scoring against every recording

`score.js` reads the real counts from `recordings/expected.json` (outside the
repo, like the recordings), one entry per file:

```json
{ "footwork-rec 2026-12-20 0807.txt": { "left": 6, "right": 6, "from": 2500, "note": "alternate, angled" } }
```

`from` / `to` (ms, optional) are when he was in position, like Go and Stop
count in the lab. A change to either counter should lower the total
"off by", not just fix one recording.

## Recordings so far (kept outside the repo)

| Recording | Setup | Done | Counted |
| --- | --- | --- | --- |
| Dec 15 | front camera, front-on | 6 toe taps each foot | 6 / 6 |
| Dec 16 | front camera, front-on, walks in and out | 6 each | 7 / 6 (extra is him walking in before the countdown) |
| Dec 16 (2) | front camera, angled ("in between", where the stand will likely sit) | 8 taps | 2 / 7 (unreliable: 189 left/right swaps) |
| Dec 20 0807 | front camera, angled | 6 each, alternating | live 7 / 4; after the drill 6 / 6 |
| Dec 20 (2), (3) | front camera, slightly different angle | 6 each, alternating | pasted, not files: read by eye only. (2) feet unseen for the first 10 s; (3) live 9 / 5 |
