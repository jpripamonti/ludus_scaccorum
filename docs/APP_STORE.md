# App Store listing

What to paste in App Store Connect. The app is free, with no purchases and no ads.

| Field | Spanish | English |
| --- | --- | --- |
| Name (30) | Black Pawn Chess | Black Pawn Chess |
| Subtitle (30) | Aprendé de tus errores | Learn from your mistakes |
| Keywords (100) | ajedrez,entrenador,táctica,errores,partidas,maestros,análisis,aperturas,stockfish | trainer,tactics,mistakes,puzzles,analysis,openings,grandmaster,classic games,stockfish |

- Category: Games > Board. Secondary: Education.
- Privacy policy: https://jpripamonti.github.io/ludus_scaccorum/privacy.html
- Support: https://jpripamonti.github.io/ludus_scaccorum/support.html
- App privacy form: "Data Not Collected". The developer receives nothing; the request for a person's public games goes
  straight from the phone to Lichess or Chess.com. Checked on 2026-12-24 against
  [Apple's definition](https://developer.apple.com/app-store/app-privacy-details/): data is "collected" when it leaves the
  device in a way that lets the developer or its partners read it beyond the request, and what Apple itself collects need not
  be declared. A copy in the person's own iCloud or Google Drive cannot be read by the developer, so the answer stays the
  same. That is our reading: Apple's page does not name the case of a person's own cloud.
- Decided by the owner on 2026-12-25: publish with Stockfish, with Lichess and with Chess.com (relying on its page for
  developers, without writing to them first).
- Cloud wording: the descriptions below are for the version with iCloud (`docs/IOS_APP.md`), which still has to be tried on a real
  iPhone. For a version without it, use the sentence under each description.
- Age rating: answers in "Age rating questionnaire" below.
- Licence agreement: leave Apple's standard one; see "Licence agreement" below.
- EU trader status: App Store Connect asks for it; see "Trader status in the European Union" below.
- Encryption: only the system's HTTPS (already declared in `Info.plist`).

- App Store Connect: app 6852209738, SKU `blackpawn`, languages English (U.S.) and Spanish (Mexico). Version 1.0: build 1 (tag `ios-1.0`,
  2026-12-25) and build 2, with offline play (commit `bf4df2f`, uploaded on 2026-12-26, no tag yet). The reviewer notes cannot be saved while the contact (telephone included) is
  empty, and a failed save blocks the whole page: save the other changes first. The lists of its forms ignore values set by script: focus them and type the first letters.
- Loaded there on 2026-12-25: free; 173 countries (all but mainland China, which asks for a security assessment and a declaration
  about AI content, and Vietnam, which asks for a [game licence](https://developer.apple.com/news/?id=06h4gf33)); not offered on Macs or Apple Vision Pro (never tried there); "Data Not Collected"; third-party content, with the rights; not a trader (the whole account); age 9+
  (12+ in Korea, A12 in Brazil; Apple does not offer it in Afghanistan and Morocco with these answers).
- Pictures: `docs/app-store/es` and `docs/app-store/en`, in order, 1320x2868 (the 6.9" size, optional there). The required size is
  6.3": make copies with `sips -z 2622 1206 <picture> --out <copy>`. Made on 2026-12-25 with demo data
  from the real app in the simulator; take them again if the screens change much.

## Description (Spanish)

Entrená con tus propias partidas de Lichess y Chess.com. Después poné el teléfono en modo avión y seguí mejorando.

Black Pawn baja hasta 300 partidas públicas tuyas, busca dónde te equivocaste y te deja esas posiciones listas para jugar sin conexión. Te dice cuántas te quedan y cuándo conviene conectarte de nuevo. Mientras tanto, nada te interrumpe.

En cada posición te pide una jugada. Cuanto más cerca estés de la mejor, más puntos ganás. Después te explica por qué.

- Tus partidas, tu cuaderno y 29 partidas clásicas, siempre a mano y sin internet.
- Las posiciones que fallaste vuelven más tarde, hasta que las sepas.
- Seguí tus puntos, niveles y puntos débiles.
- Jugá un duelo con otra persona en el mismo iPhone.
- Recorré la historia del ajedrez en el museo.

El motor Stockfish analiza en tu iPhone. No hay cuentas, publicidad ni seguimiento. Tu progreso queda en tu teléfono y, si querés, también en tu iCloud, para recuperarlo cuando cambies de iPhone.

(Sin iCloud: "No hay cuentas, publicidad ni seguimiento, y tu progreso queda en tu teléfono.")

Black Pawn es software libre (GPL-3.0); su código está en https://github.com/jpripamonti/ludus_scaccorum. Es un proyecto independiente, sin afiliación con Chess.com ni Lichess.

## Description (English)

Train with your own games from Lichess and Chess.com. Then switch your phone to airplane mode and keep improving.

Black Pawn downloads up to 300 of your public games, finds where you went wrong and gets those positions ready to play without a connection. It tells you how many you have left and when it is time to connect again. Until then, nothing interrupts you.

In every position it asks for a move. The closer you get to the best one, the more points you earn. Then it explains why.

- Your games, your notebook and 29 classic games, always at hand and without internet.
- The positions you missed come back later, until you know them.
- Follow your points, levels and weak spots.
- Play a duel with another person on the same iPhone.
- Walk through the history of chess in the museum.

The Stockfish engine runs on your iPhone. There are no accounts, no ads and no tracking. Your progress stays on your phone and, if you like, in your iCloud too, so you get it back when you change iPhone.

(Without iCloud: "There are no accounts, no ads and no tracking, and your progress stays on your phone.")

Black Pawn is free software (GPL-3.0); its source code is at https://github.com/jpripamonti/ludus_scaccorum. It is an independent project, not affiliated with Chess.com or Lichess.

## Notes for the reviewer (English)

Paste the text between the lines. Before sending it, replace `<username>` with a public Lichess account that has rapid or
classical games from the last year, and do steps 4 to 6 with it on the iPhone. The names in quotes are the ones on screen
(`scripts/tests/app-store.test.js` checks them). No screen recording is attached (the
owner prefers not to, 2026-12-25): it is optional, and only needed if Apple asks for one.

---

Black Pawn is a chess trainer for people who already know the rules and want to improve. It shows a position from a real game, asks for a move, scores it and explains it. Positions that were missed come back on later days.

The whole app is on the device: it does not load a website. The chess engine runs on the iPhone and training works with no connection. Progress can be kept in the person's own iCloud.

No sign-in is needed. From a clean install:

1. Tap "Start training". A chess position opens.
2. Tap a piece and then its destination. The app scores the move and explains it.
3. Tap "See the summary" and then "Back to start". This is the home screen, with every training mode.
4. To train with a person's own games, tap "Your games", choose "Lichess", type <username> and tap "Next".
5. Tap "Start session". The app asks before downloading anything: tap "Download games".
6. The app downloads that account's public games and looks for mistakes in them, which can take a minute. Then it opens the first position.

To try it without a connection: on the home screen, under "Play without a connection", tap "Prepare to play offline", choose "Lichess", type <username>, choose 30 positions and tap "Prepare". Leave the app open while it looks for mistakes. Then turn on airplane mode and tap "Train".

Only downloading games needs the internet. Everything else works offline: the chess engine, "Classic games",
"Notebook", "Progress", "Duel" and "History and curiosities".

External services: the public game downloads of Lichess and Chess.com, used only when the person asks for their own games, and the person's own iCloud, if they choose it. There is no server of ours, no analytics, no ads and no AI service. There are no purchases. The app works the same in every region, in Spanish and English.

The engine is Stockfish 18 (GPL-3.0). The full source code of the app is at https://github.com/jpripamonti/ludus_scaccorum

---

## Licence agreement

Decided by the owner on 2026-12-25: [Apple's standard agreement](https://www.apple.com/legal/internet-services/itunes/dev/stdeula/),
so there is nothing to fill in. A custom one must show the developer's name, address and telephone to everyone (point 8 of
[Apple's minimum terms](https://www.apple.com/legal/internet-services/itunes/dev/minterms/)), and the owner does not want that.

- The standard text forbids copying and modifying the app, except as "permitted by the licensing terms governing use of any
  open-sourced components". The app is GPL-3.0-or-later and contains Stockfish, so the description says it is free software and links the source.
- Open question that no text here settles: the App Store's own rules may count as added restrictions that the GPL does not allow.
  Stockfish's authors could object and ask Apple to remove the app. The owner accepted that risk on 2026-12-25.
- The source of each published version: before sending a version, push the exact commit it was built from and tag it with the
  version number (`git tag ios-1.0 && git push origin ios-1.0`).

## Trader status in the European Union

The Digital Services Act makes App Store Connect ask whether the account is a "trader", even when the app is not offered in the
EU. Where: Business > Agreements > Compliance > Digital Services Act (Account Holder or Admin). **The answer is the owner's;
nothing here decides it.** From [Apple's page](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/), read on 2026-12-25:

| | "This is not a trader account" | "This is a trader account" |
| --- | --- | --- |
| Fits | A hobbyist who made the app with no intention of commercializing it, outside their trade or profession | Someone who earns from the app or promotes products with it, is registered for VAT, or made it as part of their business or profession |
| Asks for | Nothing more | Address or P.O. box, telephone and email, all verified with a document, plus payment account details |
| Shown in the EU | A notice that EU consumer rights do not apply to the contract | The address, telephone and email, on the app's page |

- What is known of the app: free, no purchases, no ads, no accounts, published as free software.
- What only the owner knows: whether it is connected with their work or business, or is meant to bring clients or income
  later; whether they are registered for VAT; whether the same account has other apps.
- The status is declared for the account and can then be turned off or set for each app: the app > General > App Compliance > Digital
  Services Act > Edit (same page, read again on 2026-12-25 through a summary: check the wording on screen).
- Answer for Black Pawn: not a trader. Reason: free, unrelated to the owner's profession, no plan to earn money with it. Date: 2026-12-25. If the
  account is ever declared a trader because of another app, turn the status off for this one.

## Age rating questionnaire

Apple replaced the questionnaire; the new one is mandatory since January 31, 2026. Where: App Information > Age Ratings > Set Up
Age Ratings. Answers prepared on 2026-12-25 from the content of the app and [Apple's definitions](https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions/):

| Question | Answer | Why |
| --- | --- | --- |
| Parental controls; age assurance | No | The app has neither |
| Unrestricted web access | No | Links open outside the app |
| User-generated content; social media | No | It downloads the chess games of one account to train with them; it does not publish or spread anything |
| Messaging and chat; shared location; advertising | No | |
| Profanity; horror; alcohol, tobacco or drugs; dating | None | |
| Medical or treatment information; health or wellness topics | None / No | |
| Mature or suggestive themes | Infrequent | The definition includes war: the chess history mentions the Second World War and the death of some players, in single sentences |
| Sexual content or nudity, graphic or not | None | |
| Violence of any kind; guns or other weapons | None | Capturing a piece on the board has no violent picture |
| Gambling; simulated gambling; loot boxes | None / No | |
| Contests | Infrequent | The duel between two people on the same iPhone. With no rankings or prizes, it does not raise the rating |
| Made for Kids; override to a higher rating | Not applicable | |

Expected result: 9+, only because of "Mature or suggestive themes". Answering "None" there would give 4+; the owner can decide that
such passing mentions do not count.

## Terms of the services used (checked 2026-12-24)

- Chess.com: its [API page](https://support.chess.com/en/articles/9650547-published-data-api) allows apps, commercial ones
  included, that say they are not affiliated, ask for one thing at a time, and do not copy its boards, pieces, sounds or
  move symbols. Its [user agreement](https://www.chess.com/legal/user-agreement) is stricter about downloading games and
  automated access and does not mention the API; for doubtful cases the API page points to legal@chess.com.
- Lichess: its [API documentation](https://github.com/lichess-org/api/blob/master/doc/specs/lichess-api.yaml) is open to
  third-party apps and asks for three things: one request at a time, a pause of a minute after a "too many requests" answer,
  and a `User-Agent` that names the application (the iPhone app adds `BlackPawnChess/1.0`, set in
  `ios/App/App/capacitor.config.json`; a website cannot change the browser's). Its [terms of service](https://lichess.org/terms-of-service)
  (version of 2026-08-01, text supplied by the owner and read on 2026-12-25) allow personal and commercial use of its services,
  API included, in one's own applications. Lichess may limit or withdraw that access at any time and forbids abuse of the API.
  It also forbids engine help in a game being played: the app only receives finished games (the API's `ongoing` parameter is off
  by default and `app.js` does not send it).
