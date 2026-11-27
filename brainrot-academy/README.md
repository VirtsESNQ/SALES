# Brainrot Academy

Flashcards that feel like a game: Duolingo-style path and vibe on top, Anki-style spaced repetition underneath.
Choices only on the very first encounter; after that you type it or say it out loud and rate yourself (Again / Hard / Good / Easy).

Courses: Russian and Chinese (hand-made conversation units, then level packs A1 to C1), Brain Reboot (general knowledge),
plus your own decks. Static PWA, works offline, no AI.

## Deploy on Netlify (with accounts)
Accounts run on a Netlify Function and are stored in Netlify Blobs. No other service, no keys.
Functions need a Git-connected deploy (drag-and-drop sites don't run functions):
1. Netlify → Add new site → Import an existing project → GitHub → pick the `SALES` repo.
2. Branch: the branch with this code. Base directory: `brainrot-academy`. Leave the rest; `netlify.toml` sets it up.
3. Deploy. Every push redeploys automatically.

Drag-and-drop (zip) still works for a local-only version: everything except accounts.

## Background images
Put them in `assets/bg/` as `scene01.jpg` to `scene20.jpg` (see `assets/bg/README.txt`). Missing files fall back to gradients.

## How learning works
- New word: intro card, then one multiple-choice round (recognition).
- After that: no options. Type the meaning (forgiving: accents, articles, small typos) or produce the word yourself and rate honestly.
- Every lesson starts with a warm-up of due reviews; with 10+ due, the path suggests reviewing first.
- Daily goal (30/60/120 XP), streaks only grow on goal days, earned streak freezes, calendar reminder in the Me tab.

## Data sources
- Russian level packs: OpenRussian.org dictionary data, CC BY-SA 4.0 (`assets/packs/ru.json` is a derived work under the same license).
- Chinese level packs: Complete HSK Vocabulary by Yanis Zafirópulos, MIT (HSK 1 to 6; HSK 6 labeled C2 bonus). English meanings only.
- Hand-written units and Brain Reboot facts: this project.

## Run locally
`python3 -m http.server 8000` → http://localhost:8000 (accounts need `netlify dev`).
