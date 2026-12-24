# Pendientes

- [ ] Hallazgos conocidos sin corregir: ver `docs/KNOWN_ISSUES.md`.
- [ ] App Store (la ficha está en `docs/APP_STORE.md`): leer las condiciones generales de Lichess (https://lichess.org/terms-of-service, no aceptan lectura automática) y publicar.
- [ ] Chess.com: su página para desarrolladores permite usar las partidas, pero su acuerdo general de uso es más estricto. Antes de publicar en la App Store, escribirles a legal@chess.com.
- [ ] Nombre «Black Pawn»: en Estados Unidos hay una marca registrada «Black Pawn Game» (n.º 6890837, 2022), solo para ropa. No se encontró ninguna para ajedrez o software, pero no se revisaron todos los nombres parecidos. No vender ropa con el nombre sin consultarlo.
- [ ] El proyecto de Google Cloud, la dirección web y el identificador de la app de iPhone siguen con el nombre anterior; el identificador ya no se puede cambiar después de publicar.
- [ ] iCloud en la app: falta que el dueño apruebe crear el contenedor `iCloud.io.github.jpripamonti.ludusscaccorum` (es permanente) y probarlo en un iPhone real. Se enciende con `LUDUS_ICLOUD=YES` (`docs/IOS_APP.md`); hasta entonces la app no lo muestra.
- [ ] Google Drive en la app: falta crear el cliente de iOS en Google Cloud y poner su id en `googleIosClientId` (`docs/GOOGLE_SIGNIN.md`, paso 7).
- [ ] Un perfil vinculado a una cuenta de Google no se puede pasar a otra cuenta sin entrar antes en la primera: decidir si se agrega «pasarlo a esta cuenta».
- [ ] Con la pregunta de salir de una partida abierta, un segundo Atrás no la cancela (`showConfirmModal` en `app.js`).
