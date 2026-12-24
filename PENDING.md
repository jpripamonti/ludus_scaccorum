# Pendientes

- [ ] Hallazgos conocidos sin corregir: ver `docs/KNOWN_ISSUES.md`.
- [ ] El chequeo de navegador `scripts/e2e/settings.js` falla en esta Mac y pasa en CI (escenario keyboard: "the section is in view (542)", la sección Sonido no queda a la vista).
- [ ] App de iPhone (gratuita, con Stockfish): probarla en un iPhone real (velocidad del motor, vibración, sonido).
- [ ] App de iPhone, para la App Store: cuenta paga de Apple, política de privacidad (en la web y dentro de la app), ficha y capturas, y revisar las condiciones de Chess.com y Lichess.
- [ ] App de iPhone: hay textos que todavía hablan del "navegador" y de Google (Cuenta y el aviso de borrar todo).
- [ ] Nombre «Black Pawn»: antes de publicar en la App Store, revisar marcas parecidas (la búsqueda exacta en WIPO del 2026-12-24 no dio resultados; en la tienda iría como «Black Pawn Chess»). El proyecto de Google Cloud, la dirección web y el identificador de la app de iPhone siguen con el nombre anterior; el identificador ya no se puede cambiar después de publicar.
- [ ] Chequeos de navegador que ya fallaban antes del rediseño: `scripts/e2e/account.js` (escenarios nogoogle y google suponen que no hay Google configurado; keyboard: "the name field has focus") y `scripts/e2e/coach.js` (duel-ready: el foco no llega a la pantalla de pasar el dispositivo).
