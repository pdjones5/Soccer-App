# Soccer-App (Footwork Mat companion)

An installable web app (PWA) for a soccer footwork training mat. It runs on an
iPad in landscape. **Current stage: 0.** This is a bare shell plus an iPad
checklist page that tests what the iPad can do. There are no real features yet.

Plain HTML, CSS and JavaScript. No build step, no dependencies, no analytics.

## Files

| File | What it does |
| --- | --- |
| `index.html` | Home shell (links to the checklist) |
| `checks.html`, `js/checks.js` | The iPad checklist: 10 tests with a pass/fail readout |
| `js/app.js` | Shared code: turns on offline support, detects Home Screen mode |
| `sw.js` | Service worker: keeps every file on the iPad so the app works offline |
| `manifest.webmanifest`, `icons/` | Makes it installable (name, icon, landscape) |
| `audio/whistle.wav` | Short sound clip for the audio test |
| `css/app.css` | Styles |

## Deploying (GitHub Pages, free)

One-time setup: **Settings → Pages → Build and deployment → Source: Deploy from
a branch → Branch: `main`, folder `/ (root)` → Save.**
The site appears at `https://pdjones5.github.io/Soccer-App/` a minute or two
after each push.

**Every time you change a file:** bump `VERSION` in `sw.js`, for example
`stage0-1` → `stage0-2`. Otherwise installed iPads keep the old cached copy.
The new version loads the next time the app is opened.

## Installing on the iPad

Open the site in Safari → Share → **Add to Home Screen**. Open it from the
icon (not from Safari) when running the checklist. Safari and the Home Screen
app keep separate data and behave slightly differently.

## Privacy

Everything stays on the iPad. The camera test shows a live preview only.
Nothing is recorded, saved or sent.
