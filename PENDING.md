# Pendientes

- [ ] Hallazgos conocidos sin corregir: ver `docs/KNOWN_ISSUES.md`.
- [ ] App Store (la ficha está en `docs/APP_STORE.md`): publicar. Apple puede rechazar apps que parecen una web empaquetada (regla 4.2): las notas del revisor ya explican que todo corre en el teléfono.
- [ ] Nombre «Black Pawn»: en Estados Unidos hay una marca registrada «Black Pawn Game» (n.º 6890837, 2022), solo para ropa. No se encontró ninguna para ajedrez o software, pero no se revisaron todos los nombres parecidos. No vender ropa con el nombre sin consultarlo.
- [ ] El proyecto de Google Cloud, la dirección web y el identificador de la app de iPhone siguen con el nombre anterior; el identificador ya no se puede cambiar después de publicar.
- [ ] iCloud en la app: el contenedor `iCloud.io.github.jpripamonti.ludusscaccorum` ya existe (creado el 25/12/2026). Falta probar en un iPhone real que guarde, que otro dispositivo lo reciba y que vuelva tras reinstalar. Se enciende con `LUDUS_ICLOUD=YES` (`docs/IOS_APP.md`).
- [ ] Google Drive en la app: falta crear el cliente de iOS en Google Cloud y poner su id en `googleIosClientId` (`docs/GOOGLE_SIGNIN.md`, paso 7).
- [ ] Un perfil vinculado a una cuenta de Google no se puede pasar a otra cuenta sin entrar antes en la primera: decidir si se agrega «pasarlo a esta cuenta».
- [ ] Con la pregunta de salir de una partida abierta, un segundo Atrás no la cancela (`showConfirmModal` en `app.js`).
- [ ] App Store, Unión Europea: al enviar, declarar que Black Pawn no es de un «trader» (comerciante); se puede responder por app (`docs/APP_STORE.md`).
- [ ] App Store, antes de enviar: la ficha, los textos, las imágenes, las notas del revisor y la versión 1.0 ya están cargados. Faltan la dirección de la política de privacidad, el precio (gratis), los países, los derechos de contenido, la privacidad, la clasificación por edad y el contacto con teléfono (lo carga el dueño).
- [ ] Primera actualización de la app de iPhone: tabla de posiciones con Game Center (puntos, rachas y tabla semanal; aparecer es una elección de cada persona). Los perfiles públicos con la evolución de cada uno se evalúan después, si la gente usa la tabla.
