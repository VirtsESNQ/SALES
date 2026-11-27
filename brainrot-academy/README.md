# Brainrot Academy

Flashcards that feel like a game. Duolingo-style path on top, Anki-style spaced repetition underneath.
Courses: Russian, Chinese, Brain Reboot (general knowledge), plus your own decks. Static PWA, works offline, no AI.

## Deploy to Netlify
Drop the folder (or the zip) on https://app.netlify.com/drop. No build step.

## Add your background images
Put them in `assets/bg/` as `scene01.jpg` to `scene20.jpg` (see `assets/bg/README.txt` for which is which), then redeploy.

## Turn on accounts (cloud save, about 5 minutes, free)
1. Create a project at https://supabase.com.
2. SQL Editor: paste `supabase.sql`, run it.
3. Project Settings > API: copy the Project URL and the `anon` public key into `js/config.js`.
4. Optional: Authentication > Providers > Email: switch off "Confirm email" if you want instant sign up.
5. Redeploy. The Me tab and onboarding now show sign up / log in. Progress syncs across devices and still works offline.

Without step 3 everything runs local only (progress lives in the browser; Export backup still works).

## Daily habit mechanics
Daily XP goal (30/60/120), streak grows only on goal days, streak freezes are earned every 7 days (max 2),
milestone celebrations, evening nudges, and a calendar reminder (.ics) from the Me tab.

## Run locally
`python3 -m http.server 8000` → http://localhost:8000
