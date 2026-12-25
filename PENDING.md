# Pendientes

- [ ] Hallazgos conocidos sin corregir: ver `docs/KNOWN_ISSUES.md`.
- [ ] App Store (la ficha está en `docs/APP_STORE.md`): leer las condiciones generales de Lichess (https://lichess.org/terms-of-service, esa página no acepta lectura automática) y publicar. Apple puede rechazar apps que parecen una web empaquetada (regla 4.2): las notas del revisor ya explican que todo corre en el teléfono.
- [ ] Nombre «Black Pawn»: en Estados Unidos hay una marca registrada «Black Pawn Game» (n.º 6890837, 2022), solo para ropa. No se encontró ninguna para ajedrez o software, pero no se revisaron todos los nombres parecidos. No vender ropa con el nombre sin consultarlo.
- [ ] El proyecto de Google Cloud, la dirección web y el identificador de la app de iPhone siguen con el nombre anterior; el identificador ya no se puede cambiar después de publicar.
- [ ] iCloud en la app: el contenedor `iCloud.io.github.jpripamonti.ludusscaccorum` ya existe (creado el 25/12/2026). Falta probar en un iPhone real que guarde, que otro dispositivo lo reciba y que vuelva tras reinstalar. Se enciende con `LUDUS_ICLOUD=YES` (`docs/IOS_APP.md`).
- [ ] Google Drive en la app: falta crear el cliente de iOS en Google Cloud y poner su id en `googleIosClientId` (`docs/GOOGLE_SIGNIN.md`, paso 7).
- [ ] Un perfil vinculado a una cuenta de Google no se puede pasar a otra cuenta sin entrar antes en la primera: decidir si se agrega «pasarlo a esta cuenta».
- [ ] Con la pregunta de salir de una partida abierta, un segundo Atrás no la cancela (`showConfirmModal` en `app.js`).
- [ ] App Store, acuerdo de licencia: aprobar o cambiar el borrador de `docs/APP_STORE.md` («Licence agreement») y completar nombre, dirección y teléfono, que quedan a la vista de cualquiera. Sin un acuerdo propio rige el de Apple, que prohíbe copiar y redistribuir.
- [ ] App Store, Unión Europea: decidir si la cuenta se declara «trader» (comerciante); los criterios están en `docs/APP_STORE.md`. Si es que sí, se publican dirección, teléfono y correo.
- [ ] App Store, antes de enviar: grabar la pantalla del iPhone usando la app; elegir un usuario público de Lichess para las notas del revisor y probarlo en el iPhone; confirmar las respuestas de edad (dan 9+ por las menciones a la guerra en el museo); poner la etiqueta `ios-1.0` al commit exacto que se envía.
