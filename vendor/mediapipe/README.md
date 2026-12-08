# MediaPipe (vendored)

Body tracking for the parent-only Camera lab (`camera.html`). Runs entirely on
the iPad: no video, images or results leave it.

- `vision_bundle.mjs`, `vision_wasm_internal.js`, `vision_wasm_internal.wasm`:
  `@mediapipe/tasks-vision` **0.10.35** from npm, unchanged. Apache License 2.0,
  © Google LLC. https://github.com/google-ai-edge/mediapipe
- `pose_landmarker_lite.task`: the Pose Landmarker (lite) model from
  https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task
  (Apache License 2.0).

**Why 0.10.35 and not 1.x:** MediaPipe 1.x sends usage metrics to Google
(`odml.pa.googleapis.com`) every minute, with no way to turn it off. That breaks
this app's no-trackers rule. 0.10.35 has no such code (checked: no Google
addresses in the files). Don't upgrade without checking again.

As a second guard, `camera.html` sets a Content-Security-Policy that blocks any
connection to anywhere but this app's own address.
