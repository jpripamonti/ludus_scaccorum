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
  straight from the phone to Lichess or Chess.com.
- Age rating: no violence, no gambling, no chat, no web browsing inside the app.
- Encryption: only the system's HTTPS (already declared in `Info.plist`).

## Description (Spanish)

Black Pawn te muestra posiciones de partidas reales y te pide una jugada. Cuanto más cerca estés de la mejor, más puntos ganás. Después te explica por qué.

- Entrená con posiciones de partidas clásicas, o con los errores de tus propias partidas públicas de Lichess o Chess.com.
- Las posiciones que fallaste vuelven más tarde, hasta que las sepas.
- Seguí tus puntos, niveles y puntos débiles.
- Jugá un duelo con otra persona en el mismo iPhone.
- Recorré la historia del ajedrez en el museo.

El motor Stockfish analiza en tu iPhone. No hay cuentas, publicidad ni seguimiento, y tu progreso queda en tu teléfono.

Black Pawn es software libre (GPL-3.0). Es un proyecto independiente, sin afiliación con Chess.com ni Lichess.

## Description (English)

Black Pawn shows you positions from real games and asks for a move. The closer you get to the best one, the more points you earn. Then it explains why.

- Train with positions from classic games, or with the mistakes in your own public games from Lichess or Chess.com.
- The positions you missed come back later, until you know them.
- Follow your points, levels and weak spots.
- Play a duel with another person on the same iPhone.
- Walk through the history of chess in the museum.

The Stockfish engine runs on your iPhone. There are no accounts, no ads and no tracking, and your progress stays on your phone.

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
- Lichess: its [API tips](https://lichess.org/page/api-tips) ask for one request at a time. Its terms of service refuse
  automated reading and were not checked: read them before publishing.
