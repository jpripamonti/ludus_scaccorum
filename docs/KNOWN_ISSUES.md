# Known issues and backlog

What the last review rounds found and this project has **not** fixed yet, so nobody has to rediscover it. Nothing here
blocks using the app. Items are grouped by what they need. "Reviewer" means an independent read-only audit of the
finished app (regression, visual, copy). Ids (V03, C-12, ...) are the reviewers' own.

## Needs a real device or browser (could not be verified here)

* Safari / iOS, Firefox and Android Chrome were never run: everything was measured in Chromium with touch emulation.
  Check the new landscape-phone layout, `100dvh`, container queries and `:has()` there first.
* No notched phone: `viewport-fit=cover` is deliberately off. Turn it on only with a device that reports safe-area insets.
* No real screen reader (NVDA, VoiceOver, TalkBack): live regions, `spokenSan` labels and focus moves were checked by
  reading the DOM only. Voice-control users may not match the visible move text to the spoken accessible name (WCAG 2.5.3).
* Chess.com was run for real on 2026-11-02 (download, mistake search, a scored round). Lichess, Google sign-in and Google
  Drive were never reached with a real account: their flows are covered by mocked tests only. Google sign-in needs the owner's own OAuth client id (`docs/GOOGLE_SIGNIN.md`).
* axe-core was not available offline: the axe scenarios of the e2e scripts are skipped unless `LUDUS_AXE=/path/to/axe.min.js`.
* Engine timing on a slow phone: the learner's move is now searched at the same depth as the best line (it costs up to about
  twice the time of one search). Measured on a desktop only.

## Play screen and layout

* The curiosities filters in History are 36 px high with a mouse (V21), kept for density. Coarse pointers are fine.
* The fade at the edge of the strips that scroll sideways needs scroll-driven animations; browsers without them show no fade.

## Engine and scoring

* About 30% of the classic best moves (quiet ones) get no written reason: the panel shows the master's note or the engine's line.
* Threat and defence reasons count exchanges on the square: a pinned defender deeper in the exchange could be missed.
* REG-FALLBACK-1 With the 3-ply backup engine (when WebAssembly SIMD is missing) a quiet bad move outside the stored lines gets
  the estimate of an unmeasured move (a bit below the weakest line), which is optimistic. It never counts as a hit and the result says it is an estimate.
* REG-PF1-1 (low confidence, n=30) a move that is also in the stored depth-18 lines can score slightly differently from the
  same move re-searched; see docs/SCORING.md section 13.
* REG-PROFILE-1 Stored profiles that already share a name can be kept but not "saved unchanged"; new duplicates are refused.

## Data and content

* Only one game played by a woman is in the classics (Judit Polgar - Kasparov, 2002). More would be welcome; each needs two
  independent sources for the score.
* The new Polgar game rests on five public PGN files of two lineages plus one search result; no source page could be opened
  from the sandbox. Re-verify against chessgames.com before trusting its annotations.
* Daily challenge: adding positions reshuffles which position is "today's"; use a stable per-position hash if that matters.

* XP totals that an app version before December 2026 already folded (more than 4000 XP events), or beyond about 12,000 events, have no detail: joining a
  never-synced device whose rounds are older than that total does not add their XP.
* Two devices whose clocks were both days ahead while offline, and were corrected before syncing, answer "check the date" to each other
  until those dates pass. Nothing is lost.
* If a device synced with its clock days ahead and is no longer around to be corrected, the other devices answer "check the date" and do not sync until
  those dates pass.

* About 4 in 10 opening lines mix Spanish and English in Spanish (`data/openings/es.json`): names without a Spanish form we were sure of stay in English.
* When every move already loses to mate, one that allows mate in one still scores about 8 ("Buena"): see docs/SCORING.md.

## Copy backlog (the reviewer's low-severity list, C-14 to C-43)

* The manifest is one static file, so the installed web app's name card is in Spanish only.

## Engineering

* PERF-012 No minification or bundling (no build step by design); the page loads about 40 small files.
* SEC-013 `style-src 'unsafe-inline'` can be removed once the remaining inline style attributes move to CSS.
* UX-023 Optional profile PIN and a "what's your name?" prompt on first run are not implemented.
* Synced identity is not verified by us (no server): the Drive file belongs to whoever signs in.
