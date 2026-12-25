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
- Licence agreement: do not leave Apple's standard one; see "Licence agreement" below.
- EU trader status: App Store Connect asks for it; see "Trader status in the European Union" below.
- Encryption: only the system's HTTPS (already declared in `Info.plist`).

- Pictures: `docs/app-store/es` and `docs/app-store/en`, in order, 1320x2868 (the 6.9" size). Made on 2026-12-25 with demo data
  from the real app in the simulator; take them again if the screens change much.

## Description (Spanish)

Black Pawn te muestra posiciones de partidas reales y te pide una jugada. Cuanto más cerca estés de la mejor, más puntos ganás. Después te explica por qué.

- Entrená con posiciones de partidas clásicas, o con los errores de tus propias partidas públicas de Lichess o Chess.com.
- Las posiciones que fallaste vuelven más tarde, hasta que las sepas.
- Seguí tus puntos, niveles y puntos débiles.
- Jugá un duelo con otra persona en el mismo iPhone.
- Recorré la historia del ajedrez en el museo.

El motor Stockfish analiza en tu iPhone. No hay cuentas, publicidad ni seguimiento. Tu progreso queda en tu teléfono y, si querés, también en tu iCloud, para recuperarlo cuando cambies de iPhone.

(Sin iCloud: "No hay cuentas, publicidad ni seguimiento, y tu progreso queda en tu teléfono.")

Black Pawn es software libre (GPL-3.0). Es un proyecto independiente, sin afiliación con Chess.com ni Lichess.

## Description (English)

Black Pawn shows you positions from real games and asks for a move. The closer you get to the best one, the more points you earn. Then it explains why.

- Train with positions from classic games, or with the mistakes in your own public games from Lichess or Chess.com.
- The positions you missed come back later, until you know them.
- Follow your points, levels and weak spots.
- Play a duel with another person on the same iPhone.
- Walk through the history of chess in the museum.

The Stockfish engine runs on your iPhone. There are no accounts, no ads and no tracking. Your progress stays on your phone and, if you like, in your iCloud too, so you get it back when you change iPhone.

(Without iCloud: "There are no accounts, no ads and no tracking, and your progress stays on your phone.")

Black Pawn is free software (GPL-3.0). It is an independent project, not affiliated with Chess.com or Lichess.

## Notes for the reviewer (English)

Paste the text between the lines. Before sending it, replace `<username>` with a public Lichess account that has rapid or
classical games from the last year, and do steps 4 to 6 with it on the iPhone. The names in quotes are the ones on screen
(`scripts/tests/app-store.test.js` checks them). Also attach a short screen recording made on a real iPhone, from opening the app
to the explanation of a move: Apple often asks for one with a first version.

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

"Your games" and "Your openings" need the internet. Everything else works offline: the chess engine, "Classic games",
"Notebook", "Progress", "Duel" and "History and curiosities".

External services: the public game downloads of Lichess and Chess.com, used only when the person asks for their own games, and the person's own iCloud, if they choose it. There is no server of ours, no analytics, no ads and no AI service. There are no purchases. The app works the same in every region, in Spanish and English.

The engine is Stockfish 18 (GPL-3.0). The full source code of the app is at https://github.com/jpripamonti/ludus_scaccorum

---

## Licence agreement

**Draft: the owner has to approve it, and it is not legal advice.** When no agreement is given,
[Apple's standard one](https://www.apple.com/legal/internet-services/itunes/dev/stdeula/) applies. It forbids copying,
redistributing and modifying the app, with an exception for open-source components that does not mention redistribution. The
app is GPL-3.0-or-later and contains Stockfish, whose authors grant those rights to everyone.

Where: App Information > General Information > License Agreement > Edit > "Apply a custom EULA to all chosen countries or
regions", then choose every country. It takes plain text only. The points follow
[Apple's minimum terms](https://www.apple.com/legal/internet-services/itunes/dev/minterms/) (read on 2026-12-25). Point 8 of
those terms asks for the developer's name, address, telephone and email; whatever is written there can be read by anyone from
the app's page.

```text
BLACK PAWN CHESS - LICENCE AGREEMENT

1. Parties. This agreement is between you and <developer name> ("the developer"), not with Apple. The developer, not Apple, is solely responsible for the app and its content.

2. Free software. The app is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version ("the GPL"). It contains Stockfish, also under the GPL. The text of the GPL is at https://www.gnu.org/licenses/gpl-3.0.html. The complete source code, with the build instructions, is at https://github.com/jpripamonti/ludus_scaccorum; the tag "ios-" followed by the version number marks the code of each App Store version. Other components keep their own licences, listed in THIRD_PARTY_NOTICES.md in that repository.

3. The copy from the App Store. You receive a non-transferable licence to use this copy on any Apple-branded product that you own or control, as permitted by the Usage Rules in the Apple Media Services Terms and Conditions; it may also be used by other accounts associated with you through Family Sharing or volume purchasing.

4. The GPL prevails. Nothing in this agreement limits the rights that the GPL gives you over the app and its source code, or adds conditions to them. If a point of this agreement conflicts with the GPL, the GPL applies as far as the developer can grant it.

5. Support. The developer is solely responsible for maintenance and support: https://github.com/jpripamonti/ludus_scaccorum/issues. Apple has no obligation to provide any.

6. Warranty. The app is provided without warranty, as sections 15 and 16 of the GPL say, to the extent permitted by applicable law. If the app fails to conform to a warranty that applies, you may notify Apple, and Apple will refund the purchase price, if any. To the maximum extent permitted by applicable law, Apple has no other warranty obligation; any other claim, loss, liability, damage, cost or expense from a failure to conform to a warranty is the developer's responsibility.

7. Claims. The developer, not Apple, is responsible for addressing any claim by you or a third party about the app or your possession or use of it, including product liability, failure to conform to a legal or regulatory requirement, and claims under consumer protection, privacy or similar law. This agreement does not limit the developer's liability to you beyond what applicable law permits.

8. Intellectual property. If a third party claims that the app, or your possession and use of it, infringes its rights, the developer, not Apple, is solely responsible for the investigation, defence, settlement and discharge of that claim.

9. Legal compliance. You represent and warrant that you are not located in a country subject to a U.S. Government embargo or designated by the U.S. Government as a "terrorist supporting" country, and that you are not on any U.S. Government list of prohibited or restricted parties.

10. Third-party terms. You must comply with the third-party terms that apply when you use the app, for example those of Lichess or Chess.com when you download games.

11. Apple as beneficiary. Apple and its subsidiaries are third-party beneficiaries of this agreement. Once you accept it, Apple has the right to enforce it against you as a third-party beneficiary.

12. Contact. <developer name>, <postal address>, <telephone>, jpripamonti+blackpawn@hotmail.com.
```

- Open question that this text cannot settle: Apple's minimum terms (points 3 and 9 to 11) and the App Store's own rules may count as
  added restrictions that the GPL does not allow. The owner can accept that for their own code, not for Stockfish, whose
  authors could object and ask Apple to remove the app. The owner accepted that risk on 2026-12-25.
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
