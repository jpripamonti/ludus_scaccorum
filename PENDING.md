# Pendientes

- [ ] Hallazgos conocidos sin corregir: ver `docs/KNOWN_ISSUES.md`.
- [ ] App Store (la ficha está en `docs/APP_STORE.md`): publicar. Apple puede rechazar apps que parecen una web empaquetada (regla 4.2): las notas del revisor ya explican que todo corre en el teléfono.
- [ ] Nombre «Black Pawn»: en Estados Unidos hay una marca registrada «Black Pawn Game» (n.º 6890837, 2022), solo para ropa. No se encontró ninguna para ajedrez o software, pero no se revisaron todos los nombres parecidos. No vender ropa con el nombre sin consultarlo.
- [ ] El proyecto de Google Cloud, la dirección web y el identificador de la app de iPhone siguen con el nombre anterior; el identificador ya no se puede cambiar después de publicar.
- [ ] iCloud en la app: el contenedor `iCloud.io.github.jpripamonti.ludusscaccorum` ya existe (creado el 25/12/2026). Falta probar en un iPhone real que guarde, que otro dispositivo lo reciba y que vuelva tras reinstalar. Se enciende con `LUDUS_ICLOUD=YES` (`docs/IOS_APP.md`).
- [ ] Google Drive en la app: falta crear el cliente de iOS en Google Cloud y poner su id en `googleIosClientId` (`docs/GOOGLE_SIGNIN.md`, paso 7).
- [ ] Un perfil vinculado a una cuenta de Google no se puede pasar a otra cuenta sin entrar antes en la primera: decidir si se agrega «pasarlo a esta cuenta».
- [ ] Con la pregunta de salir de una partida abierta, un segundo Atrás no la cancela (`showConfirmModal` en `app.js`).
- [ ] Unión Europea: la cuenta de Apple quedó declarada «no comerciante» el 25/12/2026. Antes de publicar una app paga en la misma cuenta: pasar la cuenta a comerciante (Business > Compliance > Digital Services Act) y dejar Black Pawn como no comerciante (App Compliance).
- [ ] Modo sin conexión: probarlo en un iPhone real con el modo avión puesto (en el simulador no se puede cortar la red).
- [ ] App Store, antes de enviar: falta el teléfono de contacto para el revisor (lo carga el dueño) y, con él, guardar las notas nuevas del revisor; poner una etiqueta a la compilación 2 (`bf4df2f`), confirmar que iCloud guarda en un iPhone real y el visto bueno del dueño para mandarla a revisión.
- [ ] Primera actualización de la app de iPhone: tabla de posiciones con Game Center (puntos, rachas y tabla semanal; aparecer es una elección de cada persona). Los perfiles públicos con la evolución de cada uno se evalúan después, si la gente usa la tabla.
