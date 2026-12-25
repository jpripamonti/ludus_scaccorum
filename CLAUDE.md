# Black Pawn — agent notes

Browser chess trainer (no server, Stockfish WebAssembly, GitHub Pages). Purpose: learn chess from your own
mistakes and from grandmaster positions, gamified (points, levels, spaced-repetition notebook).
README.md covers features and layout; this file only holds what the code does not tell you.

## Commands

- `npm start`: serves the deploy files on http://127.0.0.1:5010.
- `npm test`: smoke checks plus every unit/integration test; takes about 80 s.
- Browser checks: `NODE_PATH=$(npm root -g) node scripts/e2e/<script>.js` (Playwright is installed globally,
  not a dependency). Not part of `npm test`.
- After editing any deployed file (`js/`, `css/`, `assets/`, `vendor/`, `app.js`, `styles.css`, `config.js`,
  `manifest.json`, `sw.js`, `index.html`) run `node scripts/generate-version.js`, or CI fails on the stale hash.
- iPhone app: `node scripts/build-ios.js` after any web change, then build `ios/App/App.xcodeproj` (scheme `App`).

## Where things live

- Opening names: `data/openings/*.tsv` (Lichess chess-openings, CC0) -> `node scripts/build-openings.js` -> `js/data/openings.data.js`;
  `scripts/tests/openings.test.js` fails when the generated file is stale.

- Design and contracts: `docs/ARCHITECTURE.md`; scoring: `docs/SCORING.md`; classic games data:
  `docs/CLASSICS_DATA.md`; Google sign-in setup: `docs/GOOGLE_SIGNIN.md`; iPhone app: `docs/IOS_APP.md`; App Store text: `docs/APP_STORE.md`; privacy policy: `privacy.html`; help and contact: `support.html` (its address is `supportEmail` in `config.js`).
- App Store skills: `.claude/skills/capacitor-*` (Cap-go/capgo-skills, MIT, commit `1adb2f1`, read in full before installing; text only). They assume an
  npm Capacitor project: skip their `npx cap`/`npm` commands (this one uses Swift Package Manager). Pinch zoom stays on here, against their advice.
- Open work: `PENDING.md`. Known unfixed findings: `docs/KNOWN_ISSUES.md`. Old audit reports: `docs/reports/`.

## Rules

- The app is called Black Pawn (first name: Ludus Scaccorum). Internal ids keep `ludus` (the `Ludus` namespace, storage keys,
  caches, the `app` field of progress files, the repository): renaming them would lose people's progress.
- Solo project: commit straight to `main`. Pushing `main` deploys to GitHub Pages, so push only verified work.
- UI copy is bilingual (es/en): change both languages together.
- A text that mentions the browser, a tab, the page or Google needs its iPhone wording in `ios/texts.js` (a test checks it).
- In browser checks, wait for the focus or the scroll to arrive (`waitForFunction`); never read it right after the key press.
- Lichess answers 404 to game downloads that come from robots (`curl`, headless Chrome). That says nothing about the account or
  the app: check real downloads in the iPhone app or a normal browser.
- Learning from errors: when you find a bug, note it only in `PENDING.md`; then turn it into a test, a code
  validation, or a one-line rule in this file, and delete the note.
