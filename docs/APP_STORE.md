# App Store listing

What to paste in App Store Connect. The app is free, with no purchases and no ads.

| Field | Spanish | English |
| --- | --- | --- |
| Name (30) | Black Pawn Chess | Black Pawn Chess |
| Subtitle (30) | Aprendé de tus errores | Learn from your mistakes |
| Keywords (100) | ajedrez,entrenador,táctica,errores,partidas,maestros,análisis,aperturas,stockfish | trainer,tactics,mistakes,puzzles,analysis,openings,grandmaster,classic games,stockfish |

- Category: Games > Board. Secondary: Education.
- Privacy policy: https://jpripamonti.github.io/ludus_scaccorum/privacy.html
- Support: https://github.com/jpripamonti/ludus_scaccorum/issues
- App privacy form: "Data Not Collected". The developer receives nothing; the request for a person's public games goes
  straight from the phone to Lichess or Chess.com. Checked on 2026-12-24 against
  [Apple's definition](https://developer.apple.com/app-store/app-privacy-details/): data is "collected" when it leaves the
  device in a way that lets the developer or its partners read it beyond the request, and what Apple itself collects need not
  be declared. A copy in the person's own iCloud or Google Drive cannot be read by the developer, so the answer stays the
  same. That is our reading: Apple's page does not name the case of a person's own cloud.
- Cloud wording: the descriptions below are for a version without a cloud. If the published version includes iCloud
  (`docs/IOS_APP.md`), replace the sentence about where the progress stays with the one under each description.
- Age rating: no violence, no gambling, no chat, no web browsing inside the app.
- Encryption: only the system's HTTPS (already declared in `Info.plist`).

- Pictures: `docs/app-store/es` and `docs/app-store/en`, in order, 1320x2868 (the 6.9" size). Made on 2026-12-24 with demo data
  from the real app in the simulator; take them again if the screens change much.

## Description (Spanish)

Black Pawn te muestra posiciones de partidas reales y te pide una jugada. Cuanto más cerca estés de la mejor, más puntos ganás. Después te explica por qué.

- Entrená con posiciones de partidas clásicas, o con los errores de tus propias partidas públicas de Lichess o Chess.com.
- Las posiciones que fallaste vuelven más tarde, hasta que las sepas.
- Seguí tus puntos, niveles y puntos débiles.
- Jugá un duelo con otra persona en el mismo iPhone.
- Recorré la historia del ajedrez en el museo.

El motor Stockfish analiza en tu iPhone. No hay cuentas, publicidad ni seguimiento, y tu progreso queda en tu teléfono.

(Con iCloud: "No hay cuentas, publicidad ni seguimiento. Tu progreso queda en tu teléfono y, si querés, también en tu iCloud, para recuperarlo cuando cambies de iPhone.")

Black Pawn es software libre (GPL-3.0). Es un proyecto independiente, sin afiliación con Chess.com ni Lichess.

## Description (English)

Black Pawn shows you positions from real games and asks for a move. The closer you get to the best one, the more points you earn. Then it explains why.

- Train with positions from classic games, or with the mistakes in your own public games from Lichess or Chess.com.
- The positions you missed come back later, until you know them.
- Follow your points, levels and weak spots.
- Play a duel with another person on the same iPhone.
- Walk through the history of chess in the museum.

The Stockfish engine runs on your iPhone. There are no accounts, no ads and no tracking, and your progress stays on your phone.

(With iCloud: "There are no accounts, no ads and no tracking. Your progress stays on your phone and, if you like, in your iCloud too, so you get it back when you change iPhone.")

Black Pawn is free software (GPL-3.0). It is an independent project, not affiliated with Chess.com or Lichess.

## Notes for the reviewer (English)

No sign-in is needed. Choose any training mode on the home screen to start. To try the download of a person's games, open
"Your games", pick Lichess and type any public username. The engine is Stockfish 18 (GPL-3.0); the full source code
of the app is at https://github.com/jpripamonti/ludus_scaccorum.

## Terms of the services used (checked 2026-12-24)

- Chess.com: its [API page](https://support.chess.com/en/articles/9650547-published-data-api) allows apps, commercial ones
  included, that say they are not affiliated, ask for one thing at a time, and do not copy its boards, pieces, sounds or
  move symbols. Its [user agreement](https://www.chess.com/legal/user-agreement) is stricter about downloading games and
  automated access and does not mention the API; for doubtful cases the API page points to legal@chess.com.
- Lichess: its [API documentation](https://github.com/lichess-org/api/blob/master/doc/specs/lichess-api.yaml) is open to
  third-party apps and asks for three things: one request at a time, a pause of a minute after a "too many requests" answer,
  and a `User-Agent` that names the application (the iPhone app adds `BlackPawnChess/1.0`, set in
  `ios/App/App/capacitor.config.json`; a website cannot change the browser's). Its general terms of service refuse automated
  reading and were not checked: a person has to read them at https://lichess.org/terms-of-service.
