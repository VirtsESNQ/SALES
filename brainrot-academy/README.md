# Brainrot Academy

The flashcard game for people who hate studying but still want to learn.

Static, offline-first PWA: plain HTML/CSS/ES modules, no build step, no backend, no AI.

## Deploy to Netlify
- **Drag & drop:** unzip, then drop the folder at https://app.netlify.com/drop (or drop the zip itself).
- **Git:** point Netlify at this folder. `netlify.toml` sets `publish = "."`, no build command.

## Run locally
`python3 -m http.server 8000` in this folder → http://localhost:8000 (ES modules need http, not file://).

## What's inside
- `js/core.js`: state (localStorage), spaced repetition (1/3/7/14/30-day ladder scaled by difficulty), XP and anti-farming rules, flexible streaks, quests, achievements, collectible unlock rules
- `js/session.js`: learning loop (multiple choice, recall, swipe, speed) and boss battles
- `js/views.js`: home, study, deck manager, card editor, CSV/text import, collection, progress, profile, onboarding
- `js/art.js`: all artwork (brain mascot, bosses, icons), drawn as SVG in code
- `js/data.js`: subjects, brainrot feedback lines, cosmetics, achievements, quests, starter decks
- `sw.js`: service worker for offline use

Import format: `Question | Answer | hint | example | funny | tags`, one per line. CSV with `front,back,...` header also works.
