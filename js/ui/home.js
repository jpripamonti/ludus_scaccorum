// Landing page and home hub (Ludus.Screens.landing, Ludus.Screens.home).
// Contract: docs/ARCHITECTURE.md sections 15 and 20; styles in css/home.css
// (prefixes .ld- for the landing, .home- for the hub, .duel- for the duel setup).
//
//   Ludus.Screens.landing.mount(el)   el = #landing-screen. index.html already holds
//                                     the hero (with #landing-start-btn, which app.js
//                                     binds to go home; the first position opens right
//                                     after); mount localises it and renders the
//                                     sections below it (steps, start, privacy,
//                                     footer). Re-renders on language:changed.
//   Ludus.Screens.home.mount(el)      el = #screen-home. Renders the hub from the
//                                     active profile, keeps itself fresh on
//                                     language:changed / profile:changed /
//                                     notebook:changed / session:completed.
//   Ludus.Screens.home.show()         (router onShow) refreshes and loads the daily
//                                     challenge; hide() is a no-op.
//   Ludus.Screens.home.startDaily()   starts today's daily challenge (also what the
//                                     "#/daily" hash and the PWA shortcut call).
//   Ludus.Screens.home.startHero()    starts what the red button offers (first position,
//                                     daily challenge, review or the classics screen).
//   Ludus.Screens.home.openDuelSetup() opens the duel setup dialog.
//
// Everything is built with Ludus.util.h (text is never parsed as HTML). Data
// comes from Ludus.Profile, Ludus.Classics and Ludus.Facts; sessions are started
// only through Ludus.game.startSession / openOwnGamesSetup (owned by app.js).
(function (root, factory) {
  const api = factory(root);
  root.Ludus = root.Ludus || {};
  root.Ludus.Screens = root.Ludus.Screens || {};
  root.Ludus.Screens.home = api.home;
  root.Ludus.Screens.landing = api.landing;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";

  const L = () => root.Ludus || {};
  const getDoc = () => {
    try {
      return root.document || null;
    } catch (error) {
      return null;
    }
  };

  function h(tag, attrs, ...children) {
    return L().util.h(tag, attrs, ...children);
  }

  function t(key, params) {
    const i18n = L().i18n;
    return i18n && typeof i18n.t === "function" ? i18n.t(key, params) : String(key);
  }

  function lang() {
    const i18n = L().i18n;
    return i18n && typeof i18n.lang === "function" ? i18n.lang() : "es";
  }

  function icon(name, options) {
    const ui = L().ui;
    return ui && typeof ui.icon === "function" ? ui.icon(name, options) : null;
  }

  // Moves quoted in a fact ("1.e4 e5 2.Cf3 Cc6") are re-spelled by the data module for the notation setting like every move on screen
  // (Ludus.Classics.localizeQuotedMoves); the text is unchanged without it.
  function quotedText(text, language) {
    const Classics = L().Classics;
    if (!text || !Classics || typeof Classics.localizeQuotedMoves !== "function") return text;
    try {
      return Classics.localizeQuotedMoves(text, language === "en" ? "en" : "es");
    } catch (error) {
      return text;
    }
  }

  // A stored move (English letters) as the notation setting writes it.
  function shownSan(san) {
    const chess = L().chess;
    return chess && typeof chess.localizeSan === "function" ? chess.localizeSan(san, lang()) : san;
  }

  // A count in words: the singular form lives under "<key>.one" (both languages use one rule: exactly 1 is singular, 0 and the rest are plural).
  function tCount(key, n, params) {
    const i18n = L().i18n;
    const singular = Number(n) === 1 && i18n && typeof i18n.has === "function" && i18n.has(`${key}.one`);
    return t(singular ? `${key}.one` : key, Object.assign({ n }, params || {}));
  }

  function logError(...args) {
    if (root.console && typeof root.console.error === "function") root.console.error(...args);
  }

  // ---------- Text ----------

  const TEXT = {
    es: {
      "home.title": "Inicio",
      "home.greet.morning": "Buen día, {name}",
      "home.greet.afternoon": "Buenas tardes, {name}",
      "home.greet.evening": "Buenas noches, {name}",
      "home.greet.anon": "¡Hola! ¿Empezamos?",
      "home.sub.risk": "Tu racha de {n} días depende de que entrenes hoy.",
      "home.sub.risk.one": "Tu racha de 1 día depende de que entrenes hoy.",
      "home.level.label": "Nivel",
      "home.level.progress": "{xp} XP · faltan {n} para {next}",
      "home.level.progress.one": "{xp} XP · falta 1 para {next}",
      "home.level.max": "{xp} XP · nivel máximo",
      "home.level.first": "Cada posición suma hasta 100 XP. Jugá una para empezar a subir de nivel.",
      "home.stat.streak": "Racha",
      "home.stat.streak.hint": "días seguidos",
      "home.stat.streak.hint.one": "día seguido",
      "home.stat.positions": "Posiciones jugadas",
      "home.stat.accuracy": "Precisión media",
      "home.stat.accuracy.hint": "de 100",
      "home.section.modes": "Elegí cómo entrenar",
      "home.offline.title": "Jugá sin conexión",
      "home.offline.lead": "Bajá hasta 300 partidas tuyas de Lichess o Chess.com, poné el teléfono en modo avión y seguí mejorando.",
      "home.offline.prepare": "Preparar para jugar sin conexión",
      "home.offline.ready": "Tenés {n} posiciones listas: {sessions} sin conexión.",
      "home.offline.ready.one": "Tenés 1 posición lista para jugar sin conexión.",
      "home.offline.few": "Te quedan {n} posiciones listas. Cuando te conectes, prepará más.",
      "home.offline.few.one": "Te queda 1 posición lista. Cuando te conectes, prepará más.",
      "home.offline.few.now": "Te quedan {n} posiciones listas. Prepará más antes de quedarte sin conexión.",
      "home.offline.few.now.one": "Te queda 1 posición lista. Prepará más antes de quedarte sin conexión.",
      "home.offline.none": "No te quedan posiciones listas. Tus partidas siguen acá: la app puede buscar más errores en ellas, incluso sin conexión.",
      "home.offline.used": "No te quedan posiciones listas y ya revisamos todas las jugadas de tus partidas guardadas. Cuando juegues más partidas, conectate y prepará de nuevo.",
      "home.offline.stopped": "Paramos la búsqueda. Lo que ya encontramos queda guardado.",
      "home.offline.searchStarts": "Buscando tus errores.",
      "home.offline.always": "Las partidas clásicas y tu cuaderno siempre funcionan sin conexión.",
      "home.offline.games": "{provider} · {user} · {games} · {when}",
      "home.offline.sessions": "unas {n} sesiones",
      "home.offline.sessions.one": "una sesión",
      "home.offline.count": "{n} partidas",
      "home.offline.count.one": "1 partida",
      "home.offline.now": "Ahora no tenés conexión. Podés seguir jugando.",
      "home.offline.nowEmpty": "Ahora no tenés conexión. Las partidas clásicas y tu cuaderno funcionan igual; para las tuyas hace falta conectarse una vez.",
      "home.offline.play": "Entrenar",
      "home.offline.more": "Preparar más",
      "home.offline.cancel": "Detener",
      "home.offline.downloading": "Bajando tus partidas de {provider}…",
      "home.offline.engine": "Preparando el motor…",
      "home.offline.searching": "Buscando tus errores: {ready} de {target} posiciones listas",
      "home.offline.searched": "{checked} de {total} jugadas revisadas",
      "home.offline.progress": "Posiciones listas",
      "home.offline.wait": "Puede tardar varios minutos. Dejá esta página abierta. Si empezás una sesión, lo que ya encontramos queda guardado.",
      "home.offline.modal.title": "Jugar sin conexión",
      "home.offline.modal.body": "Bajamos tus partidas y buscamos tus errores ahora, para que después juegues sin internet. Quedan hasta que las borres en Ajustes, aunque el navegador puede borrarlas si pasa mucho tiempo sin que entres.",
      "home.offline.modal.site": "¿De qué sitio?",
      "home.offline.modal.user": "Tu usuario",
      "home.offline.modal.count": "¿Cuántas posiciones querés tener listas?",
      "home.offline.modal.count.hint": "Una sesión común usa {n}. Más posiciones llevan más tiempo y batería.",
      "home.offline.modal.start": "Preparar",
      "home.offline.done": "Listo: {n} posiciones para jugar sin conexión.",
      "home.offline.done.one": "Listo: 1 posición para jugar sin conexión.",
      "home.offline.exhausted": "Revisamos todas las jugadas de tus partidas guardadas y hay {n} posiciones listas. Cuando juegues más partidas, prepará de nuevo.",
      "home.offline.exhausted.one": "Revisamos todas las jugadas de tus partidas guardadas y hay 1 posición lista. Cuando juegues más partidas, prepará de nuevo.",
      "home.offline.saved": "No pudimos bajar partidas nuevas, así que usamos las que ya tenías.",
      "home.section.more": "Más para explorar",
      "home.mode.own.title": "Tus partidas",
      "home.mode.own.body": "Traemos tus partidas de Lichess o Chess.com y encontramos dónde te equivocaste.",
      "home.mode.openings.title": "Tus aperturas",
      "home.mode.openings.body": "Qué aperturas jugás, cómo te va con cada una y dónde salís del libro. Entrená tus errores de las primeras jugadas.",
      "home.mode.classics.title": "Partidas clásicas",
      "home.mode.classics.body": "Posiciones clave de las grandes partidas de la historia, con la jugada del maestro.",
      "home.mode.review.title": "Repasar tus errores",
      "home.mode.review.due.one": "1 posición te espera. Repasarla hoy es lo que más rinde.",
      "home.mode.review.due": "{n} posiciones te esperan. Repasarlas hoy es lo que más rinde.",
      "home.mode.review.today": "{n} posiciones para hoy.",
      "home.mode.review.today.one": "1 posición para hoy.",
      "home.mode.review.clear": "Estás al día. Tu cuaderno guarda {n} posiciones para más adelante.",
      "home.mode.review.clear.one": "Estás al día. Tu cuaderno guarda 1 posición para más adelante.",
      "home.mode.review.empty": "Todavía no hay errores para repasar. Jugá unas posiciones y los vamos guardando acá para que vuelvas a ellos.",
      "home.mode.review.badge": "Para repasar",
      "home.mode.duel.title": "Duelo",
      "home.mode.duel.body": "Dos personas, un dispositivo: se turnan y comparan quién jugó más cerca de la mejor jugada.",
      "home.tile.progress.title": "Progreso",
      "home.tile.progress.body": "Tus números, tendencias y logros.",
      "home.tile.museum.title": "Historia y curiosidades",
      "home.tile.museum.body": "Escuela de ajedrez, hitos y anécdotas.",
      "home.tile.settings.title": "Ajustes",
      "home.tile.settings.body": "Tablero, sonido, reloj y accesibilidad.",
      "home.daily.title.pending": "La posición de hoy",
      "home.daily.title.done": "¡Desafío de hoy completado!",
      "home.daily.body.done": "Tu precisión fue {accuracy}%. Volvé mañana: te espera otra posición.",
      "home.daily.ask": "Juegan {side}. ¿Qué harías?",
      "home.daily.source": "{game}. Jugada {n}. Dificultad: {difficulty}.",
      "home.daily.streak": "Racha del desafío: {n} días",
      "home.daily.streak.one": "Racha del desafío: 1 día",
      "home.daily.risk": "Completalo hoy para no perder tu racha de {n} días.",
      "home.daily.risk.one": "Completalo hoy para no perder tu racha de 1 día.",
      "home.daily.more": "Seguir con clásicos",
      "home.first.play": "Jugar la posición de hoy",
      "home.first.start": "Jugar tu primera posición",
      "home.first.title": "Tu primera posición",
      "home.daily.already": "Ya hiciste el desafío de hoy. Mañana te espera otra posición; mientras tanto, practicá con las partidas clásicas.",
      "home.daily.line": "Desafío de hoy: {accuracy}% de precisión",
      "home.daily.line.noAccuracy": "Desafío de hoy completado",
      "home.daily.line.streak": "racha de {n} días",
      "home.daily.line.streak.one": "racha de 1 día",
      "home.review.title": "Tenés {n} posiciones para repasar",
      "home.review.title.one": "Tenés 1 posición para repasar",
      "home.review.first": "Empezás por esta: juegan {side}.",
      "home.review.start": "Repasar {n} ahora",
      "home.review.start.one": "Repasarla ahora",
      "home.review.board": "Primera posición para repasar",
      "home.daily.board": "Posición del desafío diario",
      "home.daily.loading": "Cargando el desafío de hoy",
      "home.daily.error": "No pudimos cargar el desafío de hoy. Revisá tu conexión e intentá de nuevo.",
      "home.daily.sessionTitle": "Desafío diario",
      "home.daily.noGame": "El juego todavía no está listo. Probá de nuevo en un instante.",
      "home.fact.title": "¿Sabías que…?",
      "home.fact.next": "Otro dato",
      "home.fact.more": "Explorar Historia y curiosidades",
      "home.fact.empty": "Todavía no hay datos para mostrar.",
      "home.retry": "Reintentar",
      "home.error.start": "No se pudo abrir esa opción.",
      "duel.title": "Duelo en un dispositivo",
      "duel.intro": "Se turnan en este mismo dispositivo. Gana quien juegue más cerca de la mejor jugada.",
      "duel.who": "Participante {n}",
      "duel.guest": "Sin perfil",
      "duel.guestName": "Nombre de participante {n}",
      "duel.guestDefault": "Participante {n}",
      "duel.source": "Posiciones",
      "duel.source.mix": "Mezcla de clásicos",
      "duel.source.mix.hint": "Posiciones al azar de varias partidas de la historia.",
      "duel.source.game": "Una partida clásica",
      "duel.source.game.hint": "Las posiciones clave de una sola partida, en orden.",
      "duel.source.own": "Tus partidas",
      "duel.source.own.hint": "Descargamos partidas de Lichess o Chess.com, solo con tu permiso.",
      "duel.game": "Partida",
      "duel.count": "Cantidad de posiciones",
      "duel.count.option": "{n} posiciones",
      "duel.start": "Empezar duelo",
      "duel.start.count": "Empezar duelo de {n} posiciones",
      "duel.start.count.one": "Empezar duelo de 1 posición",
      "duel.preparing": "Preparando posiciones…",
      "duel.error.same": "Elegí dos participantes diferentes.",
      "duel.error.load": "No pudimos cargar las partidas clásicas. Revisá tu conexión e intentá de nuevo.",
      "duel.error.empty": "No encontramos posiciones para armar el duelo.",
      "duel.error.game": "Elegí una partida.",
      "duel.title.mix": "Duelo: mezcla de clásicos",
      "duel.title.game": "Duelo: {game}",
      "ld.eyebrow": "Entrenador de ajedrez",
      "ld.title": "Encontrá la mejor jugada",
      "ld.lead": "Aprendé ajedrez de tus errores y de partidas clásicas. Cuanto más cerca de la mejor jugada, más puntos.",
      "ld.cta": "Empezar a entrenar",
      "ld.how": "Cómo funciona",
      "ld.assure": "Gratis y sin registro. Tu progreso queda en tu dispositivo.",
      "ld.board": "Paul Morphy, París 1858: entregó la dama y dio mate en la jugada siguiente.",
      "ld.steps.title": "Tres pasos para aprender de cada posición",
      "ld.step": "Paso {n}",
      "ld.step1.title": "Mirá la posición",
      "ld.step1.body": "Es de una partida real. Pensá qué jugarías.",
      "ld.step2.title": "Jugá y mirá qué tan cerca estuviste",
      "ld.step2.body": "El motor Stockfish compara tu jugada con la mejor y te da de 0 a 10 puntos.",
      "ld.step3.title": "Entendé el porqué y volvé más tarde",
      "ld.step3.body": "Cada error queda en tu cuaderno y reaparece cada vez más espaciado, hasta que lo dominás.",
      "ld.step.example": "Ejemplo ilustrativo",
      "ld.step2.yours": "Tu jugada",
      "ld.step2.best": "La mejor",
      "ld.step2.points": "Puntos",
      "ld.step3.days": "{n} d",
      "ld.step3.label": "Volvés a verla",
      "ld.step3.today": "Hoy",
      "ld.sources": "Las posiciones salen de partidas clásicas y, si querés, de tus partidas públicas de Lichess o Chess.com.",
      "ld.private.title": "Tu ajedrez es tuyo",
      "ld.private.body": "Tu progreso se guarda en tu navegador: esta app no tiene servidor y no recibe tus datos. Solo descarga partidas de Lichess o Chess.com cuando se lo pedís.",
      "ld.private.sync": "Si querés, iniciá sesión con Google para llevarlo a otros dispositivos a través de tu propio Google Drive.",
      "ld.private.link": "Leer la política de privacidad",
      "ld.final.title": "Tu primera posición te espera",
      "ld.footer.tagline": "Entrená tu ajedrez con posiciones reales.",
      "ld.footer.version": "Versión {version}",
      "ld.footer.license": "Licencia GPL-3.0-or-later",
      "ld.footer.engine": "Motor de ajedrez: Stockfish (GPL-3.0)",
      "ld.footer.notices": "Avisos de terceros",
      "ld.footer.privacy": "Privacidad",
      "ld.footer.independent": "Proyecto independiente, sin afiliación con Chess.com ni Lichess",
      "ld.footer.newTab": "(se abre en otra pestaña)",
      "ld.footer.language": "Idioma",
      "ld.footer.top": "Volver arriba",
    },
    en: {
      "home.title": "Home",
      "home.greet.morning": "Good morning, {name}",
      "home.greet.afternoon": "Good afternoon, {name}",
      "home.greet.evening": "Good evening, {name}",
      "home.greet.anon": "Hello! Shall we start?",
      "home.sub.risk": "Your {n}-day streak depends on training today.",
      "home.sub.risk.one": "Your 1-day streak depends on training today.",
      "home.level.label": "Level",
      "home.level.progress": "{xp} XP · {n} to {next}",
      "home.level.progress.one": "{xp} XP · 1 to {next}",
      "home.level.max": "{xp} XP · top level",
      "home.level.first": "Each position is worth up to 100 XP. Play one to start leveling up.",
      "home.stat.streak": "Streak",
      "home.stat.streak.hint": "days in a row",
      "home.stat.streak.hint.one": "day in a row",
      "home.stat.positions": "Positions played",
      "home.stat.accuracy": "Average accuracy",
      "home.stat.accuracy.hint": "out of 100",
      "home.section.modes": "Choose how to train",
      "home.offline.title": "Play without a connection",
      "home.offline.lead": "Download up to 300 of your Lichess or Chess.com games, switch to airplane mode and keep improving.",
      "home.offline.prepare": "Prepare to play offline",
      "home.offline.ready": "You have {n} positions ready: {sessions} without a connection.",
      "home.offline.ready.one": "You have 1 position ready to play without a connection.",
      "home.offline.few": "You have {n} positions left. When you are back online, prepare more.",
      "home.offline.few.one": "You have 1 position left. When you are back online, prepare more.",
      "home.offline.few.now": "You have {n} positions left. Prepare more before you go offline.",
      "home.offline.few.now.one": "You have 1 position left. Prepare more before you go offline.",
      "home.offline.none": "You have no positions left. Your games are still here: the app can look for more mistakes in them, even without a connection.",
      "home.offline.used": "You have no positions left, and we have checked all the moves of your saved games. After you play more games, connect and prepare again.",
      "home.offline.stopped": "We stopped looking. What we have found so far stays saved.",
      "home.offline.searchStarts": "Looking for your mistakes.",
      "home.offline.always": "The classic games and your notebook always work without a connection.",
      "home.offline.games": "{provider} · {user} · {games} · {when}",
      "home.offline.sessions": "about {n} sessions",
      "home.offline.sessions.one": "one session",
      "home.offline.count": "{n} games",
      "home.offline.count.one": "1 game",
      "home.offline.now": "You are offline right now. You can keep playing.",
      "home.offline.nowEmpty": "You are offline right now. The classic games and your notebook still work; your own games need a connection once.",
      "home.offline.play": "Train",
      "home.offline.more": "Prepare more",
      "home.offline.cancel": "Stop",
      "home.offline.downloading": "Downloading your games from {provider}…",
      "home.offline.engine": "Getting the engine ready…",
      "home.offline.searching": "Looking for your mistakes: {ready} of {target} positions ready",
      "home.offline.searched": "{checked} of {total} moves checked",
      "home.offline.progress": "Positions ready",
      "home.offline.wait": "This can take several minutes. Leave this page open. If you start a session, what we have found so far stays saved.",
      "home.offline.modal.title": "Play without a connection",
      "home.offline.modal.body": "We download your games and look for your mistakes now, so that you can play later without internet. They stay until you delete them in Settings, although the browser may delete them if you do not come back for a long time.",
      "home.offline.modal.site": "Which site?",
      "home.offline.modal.user": "Your username",
      "home.offline.modal.count": "How many positions do you want ready?",
      "home.offline.modal.count.hint": "A normal session uses {n}. More positions take more time and battery.",
      "home.offline.modal.start": "Prepare",
      "home.offline.done": "Done: {n} positions to play without a connection.",
      "home.offline.done.one": "Done: 1 position to play without a connection.",
      "home.offline.exhausted": "We checked all the moves of your saved games and {n} positions are ready. After you play more games, prepare again.",
      "home.offline.exhausted.one": "We checked all the moves of your saved games and 1 position is ready. After you play more games, prepare again.",
      "home.offline.saved": "We could not download new games, so we used the ones you already had.",
      "home.section.more": "More to explore",
      "home.mode.own.title": "Your games",
      "home.mode.own.body": "We fetch your Lichess or Chess.com games and find where you went wrong.",
      "home.mode.openings.title": "Your openings",
      "home.mode.openings.body": "Which openings you play, how each one goes for you and where you leave the book. Train your mistakes of the first moves.",
      "home.mode.classics.title": "Classic games",
      "home.mode.classics.body": "Key positions from the great games of history, with the master's move.",
      "home.mode.review.title": "Review your mistakes",
      "home.mode.review.due.one": "1 position is waiting. Reviewing it today pays off the most.",
      "home.mode.review.due": "{n} positions are waiting. Reviewing them today pays off the most.",
      "home.mode.review.today": "{n} positions for today.",
      "home.mode.review.today.one": "1 position for today.",
      "home.mode.review.clear": "You are up to date. Your notebook keeps {n} positions for later.",
      "home.mode.review.clear.one": "You are up to date. Your notebook keeps 1 position for later.",
      "home.mode.review.empty": "No mistakes to review yet. Play a few positions and we will save them here so you can come back to them.",
      "home.mode.review.badge": "To review",
      "home.mode.duel.title": "Duel",
      "home.mode.duel.body": "Two people, one device: take turns and see who played closer to the best move.",
      "home.tile.progress.title": "Progress",
      "home.tile.progress.body": "Your numbers, trends and achievements.",
      "home.tile.museum.title": "History and curiosities",
      "home.tile.museum.body": "Chess school, milestones and stories.",
      "home.tile.settings.title": "Settings",
      "home.tile.settings.body": "Board, sound, clock and accessibility.",
      "home.daily.title.pending": "Today's position",
      "home.daily.title.done": "Today's challenge is complete!",
      "home.daily.body.done": "Your accuracy was {accuracy}%. Come back tomorrow: another position is waiting.",
      "home.daily.ask": "{side} to move. What would you play?",
      "home.daily.source": "{game}. Move {n}. Difficulty: {difficulty}.",
      "home.daily.streak": "Challenge streak: {n} days",
      "home.daily.streak.one": "Challenge streak: 1 day",
      "home.daily.risk": "Complete it today to keep your {n}-day streak.",
      "home.daily.risk.one": "Complete it today to keep your 1-day streak.",
      "home.daily.more": "Keep going with classics",
      "home.first.play": "Play today's position",
      "home.first.start": "Play your first position",
      "home.first.title": "Your first position",
      "home.daily.already": "You already played today's challenge. Another position is waiting tomorrow; meanwhile, practice with the classic games.",
      "home.daily.line": "Today's challenge: {accuracy}% accuracy",
      "home.daily.line.noAccuracy": "Today's challenge completed",
      "home.daily.line.streak": "{n}-day streak",
      "home.daily.line.streak.one": "1-day streak",
      "home.review.title": "You have {n} positions to review",
      "home.review.title.one": "You have 1 position to review",
      "home.review.first": "You start with this one: {side} to move.",
      "home.review.start": "Review {n} now",
      "home.review.start.one": "Review it now",
      "home.review.board": "First position to review",
      "home.daily.board": "Daily challenge position",
      "home.daily.loading": "Loading today's challenge",
      "home.daily.error": "We could not load today's challenge. Check your connection and try again.",
      "home.daily.sessionTitle": "Daily challenge",
      "home.daily.noGame": "The game is not ready yet. Try again in a moment.",
      "home.fact.title": "Did you know?",
      "home.fact.next": "Next fact",
      "home.fact.more": "Explore History and curiosities",
      "home.fact.empty": "There are no facts to show yet.",
      "home.retry": "Try again",
      "home.error.start": "That option could not be opened.",
      "duel.title": "Duel on one device",
      "duel.intro": "You take turns on this device. Whoever plays closer to the best move wins.",
      "duel.who": "Player {n}",
      "duel.guest": "Guest",
      "duel.guestName": "Name of player {n}",
      "duel.guestDefault": "Guest {n}",
      "duel.source": "Positions",
      "duel.source.mix": "Classic mix",
      "duel.source.mix.hint": "Random positions from several games in history.",
      "duel.source.game": "One classic game",
      "duel.source.game.hint": "The key positions of a single game, in order.",
      "duel.source.own": "Your games",
      "duel.source.own.hint": "We download games from Lichess or Chess.com, only with your permission.",
      "duel.game": "Game",
      "duel.count": "Number of positions",
      "duel.count.option": "{n} positions",
      "duel.start": "Start duel",
      "duel.start.count": "Start duel of {n} positions",
      "duel.start.count.one": "Start duel of 1 position",
      "duel.preparing": "Preparing positions…",
      "duel.error.same": "Pick two different players.",
      "duel.error.load": "We could not load the classic games. Check your connection and try again.",
      "duel.error.empty": "We could not find positions for the duel.",
      "duel.error.game": "Pick a game.",
      "duel.title.mix": "Duel: classic mix",
      "duel.title.game": "Duel: {game}",
      "ld.eyebrow": "Chess trainer",
      "ld.title": "Find the best move",
      "ld.lead": "Learn chess from your own mistakes and from classic games. The closer to the best move, the more points.",
      "ld.cta": "Start training",
      "ld.how": "How it works",
      "ld.assure": "Free, no sign-up. Your progress stays on your device.",
      "ld.board": "Paul Morphy, Paris 1858: he gave up his queen and mated on the next move.",
      "ld.steps.title": "Three steps to learn from every position",
      "ld.step": "Step {n}",
      "ld.step1.title": "See the position",
      "ld.step1.body": "It comes from a real game. Think about what you would play.",
      "ld.step2.title": "Play your move and see how close you were",
      "ld.step2.body": "The Stockfish engine compares your move with the best one and gives you 0 to 10 points.",
      "ld.step3.title": "Understand why and come back later",
      "ld.step3.body": "Every mistake goes into your notebook and comes back at growing intervals until you have mastered it.",
      "ld.step.example": "Illustrative example",
      "ld.step2.yours": "Your move",
      "ld.step2.best": "Best move",
      "ld.step2.points": "Points",
      "ld.step3.days": "{n} d",
      "ld.step3.label": "You see it again",
      "ld.step3.today": "Today",
      "ld.sources": "The positions come from classic games and, if you like, from your public Lichess or Chess.com games.",
      "ld.private.title": "Your chess is yours",
      "ld.private.body": "Your progress is saved in your browser: this app has no server and never receives your data. It only downloads games from Lichess or Chess.com when you ask it to.",
      "ld.private.sync": "If you like, sign in with Google to carry it to other devices through your own Google Drive.",
      "ld.private.link": "Read the privacy policy",
      "ld.final.title": "Your first position is waiting",
      "ld.footer.tagline": "Train your chess with real positions.",
      "ld.footer.version": "Version {version}",
      "ld.footer.license": "License GPL-3.0-or-later",
      "ld.footer.engine": "Chess engine: Stockfish (GPL-3.0)",
      "ld.footer.notices": "Third-party notices",
      "ld.footer.privacy": "Privacy",
      "ld.footer.independent": "Independent project, not affiliated with Chess.com or Lichess",
      "ld.footer.newTab": "(opens in a new tab)",
      "ld.footer.language": "Language",
      "ld.footer.top": "Back to top",
    },
  };

  function registerText() {
    const i18n = L().i18n;
    if (i18n && typeof i18n.register === "function") i18n.register(TEXT);
  }
  registerText();

  // ---------- Small helpers (pure, exported for tests) ----------

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  // "YYYY-MM-DD" in the LOCAL time zone (the same rule as Ludus.Profile).
  function localDateKey(date) {
    const d = date instanceof Date ? date : new Date(date === undefined ? Date.now() : date);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function greetingPart(hour) {
    const n = Number(hour);
    if (n >= 6 && n < 12) return "morning";
    if (n >= 12 && n < 20) return "afternoon";
    return "evening";
  }

  // "martes, 30 de septiembre" / "Tuesday, September 30" (upper-cased by the eyebrow style).
  function todayLabel() {
    try {
      return new Intl.DateTimeFormat(lang() === "en" ? "en-US" : "es-AR", { weekday: "long", day: "numeric", month: "long" }).format(new Date());
    } catch (error) {
      return "";
    }
  }

  function formatNumber(value) {
    try {
      return new Intl.NumberFormat(lang() === "en" ? "en-US" : "es-AR").format(value);
    } catch (error) {
      return String(value);
    }
  }

  function sideOfFen(fen) {
    return String(fen || "").split(" ")[1] === "b" ? "b" : "w";
  }

  const DUEL_COUNTS = [5, 10, 20];

  // A duel player may have a name as long as a profile's (Profile.constants.NAME_MAX; 24 is the same number for a page without
  // the profile module), so the name of a profile that plays is never cut in silence (RC-2).
  function duelNameMax() {
    const profile = L().Profile;
    const max = profile && profile.constants ? Number(profile.constants.NAME_MAX) : NaN;
    return Number.isFinite(max) && max >= 1 ? Math.floor(max) : 24;
  }

  function cleanName(value) {
    return String(value === undefined || value === null ? "" : value).replace(/\s+/g, " ").trim().slice(0, duelNameMax());
  }

  // rows: [{ kind: "profile" | "guest", profileId, guestName }, x2]
  // profiles: Profile.list(). Returns { ok, error?, names, profileIds }.
  function resolveDuelPlayers(rows, profiles) {
    const known = new Map((Array.isArray(profiles) ? profiles : []).map((profile) => [profile.id, profile]));
    const names = [];
    const profileIds = [];
    (Array.isArray(rows) ? rows : []).slice(0, 2).forEach((row, index) => {
      const profile = row && row.kind === "profile" ? known.get(row.profileId) : null;
      if (profile) {
        names.push(cleanName(profile.name) || t("duel.guestDefault", { n: index + 1 }));
        profileIds.push(profile.id);
      } else {
        names.push(cleanName(row && row.guestName) || t("duel.guestDefault", { n: index + 1 }));
        profileIds.push(null);
      }
    });
    if (names.length !== 2) return { ok: false, error: "same", names, profileIds };
    const sameProfile = profileIds[0] && profileIds[0] === profileIds[1];
    const sameName = names[0].toLowerCase() === names[1].toLowerCase();
    if (sameProfile || sameName) return { ok: false, error: "same", names, profileIds };
    return { ok: true, names, profileIds };
  }

  function normalizeCount(value) {
    const n = Number(value);
    return DUEL_COUNTS.includes(n) ? n : 10;
  }

  // Positions for a duel from the classics library (must be loaded).
  function buildDuelPositions(source, count, gameId) {
    const Classics = L().Classics;
    if (!Classics) return [];
    const wanted = normalizeCount(count);
    if (source === "game") return gameId ? Classics.positions(gameId, { count: wanted }) : [];
    return Classics.random(wanted);
  }

  // ---------- Game / router bridges ----------

  function go(id, params) {
    const router = L().router;
    if (!router || typeof router.show !== "function") return false;
    return router.show(id, params) !== false;
  }

  function gameApi() {
    const game = L().game;
    return game && typeof game === "object" ? game : null;
  }

  function toast(message, kind) {
    const ui = L().ui;
    if (ui && typeof ui.toast === "function") ui.toast(message, { kind: kind || "info" });
  }

  function openOwnGames(options) {
    const game = gameApi();
    if (game && typeof game.openOwnGamesSetup === "function") {
      try {
        game.openOwnGamesSetup(options);
        return true;
      } catch (error) {
        logError("[Ludus.home] openOwnGamesSetup failed", error);
        toast(t("home.error.start"), "error");
        return false;
      }
    }
    return go("setup");
  }

  async function startSession(spec) {
    const game = gameApi();
    if (!game || typeof game.startSession !== "function") {
      toast(t("home.daily.noGame"), "warn");
      return false;
    }
    try {
      await game.startSession(spec);
      return true;
    } catch (error) {
      logError("[Ludus.home] startSession failed", error);
      toast(t("home.error.start"), "error");
      return false;
    }
  }

  // ---------- Profile data ----------

  function readProfileData() {
    const Profile = L().Profile;
    const data = { profile: null, profiles: [], stats: null, counts: { total: 0, due: 0, cleared: 0 }, dailyStatus: null };
    if (!Profile) return data;
    try {
      data.profile = typeof Profile.ensureActive === "function" ? Profile.ensureActive() : Profile.active();
      data.profiles = Profile.list();
      data.stats = Profile.stats();
      if (Profile.notebook && Profile.notebook.counts) data.counts = Profile.notebook.counts();
      if (Profile.daily && Profile.daily.status) data.dailyStatus = Profile.daily.status(localDateKey());
    } catch (error) {
      logError("[Ludus.home] reading the profile failed", error);
    }
    return data;
  }

  // ---------- Shared render helpers ----------

  function clear(node) {
    while (node && node.firstChild) node.removeChild(node.firstChild);
  }

  function on(evt, fn, store) {
    const bus = L().bus;
    if (bus && typeof bus.on === "function") store.push(bus.on(evt, fn));
  }

  function coalesced(fn) {
    let queued = false;
    return () => {
      if (queued) return;
      queued = true;
      const run = () => {
        queued = false;
        fn();
      };
      if (typeof root.setTimeout === "function") root.setTimeout(run, 0);
      else run();
    };
  }

  function modeCardBody(iconName, title, body, extra) {
    return [
      h("span", { class: "home-mode-icon", "aria-hidden": "true" }, icon(iconName, { size: 26 })),
      h("span", { class: "home-mode-text" },
        h("span", { class: "home-mode-title" }, title),
        h("span", { class: "home-mode-body" }, body)),
      extra || null,
    ];
  }

  // ==========================================================================
  // Landing
  // ==========================================================================

  // The example of the steps: a stored position of the classics (Kasparov - Topalov, 1999, move 44) and two of its engine
  // lines. The score shown is the one the app's own scorer gives; home-ui.test.js checks these numbers against the data.
  const EXAMPLE = {
    gameId: "kasparov-topalov-1999",
    ply: 86,
    fen: "8/7p/6p1/5p2/Q4P2/2p3P1/3r3P/2K1k3 w - - 2 44",
    lines: [{ uci: "a4a7", san: "Qa7", score: 373 }, { uci: "h2h3", san: "h3", score: 331 }],
    userUci: "h2h3",
  };

  function exampleScore() {
    return L().Scoring.assess({ lines: EXAMPLE.lines, userUci: EXAMPLE.userUci });
  }

  const landingState = { mounted: false, container: null, offs: [], body: null, refs: {} };

  function ldStep(n, visual, title, body) {
    return h("li", { class: "ld-step card" },
      h("div", { class: "ld-step-visual", "aria-hidden": "true" }, visual),
      h("p", { class: "ld-step-num" }, t("ld.step", { n })),
      h("h3", { class: "ld-step-title" }, title),
      h("p", { class: "ld-step-body" }, body));
  }

  function ldStepVisuals() {
    const ui = L().ui;
    const board1 = ui.miniBoard(EXAMPLE.fen, { size: 168, label: t("ld.step.example") });
    const [best, user] = EXAMPLE.lines;
    const arrow = (line, color) => ({ from: line.uci.slice(0, 2), to: line.uci.slice(2, 4), color });
    const board2 = ui.miniBoard(EXAMPLE.fen, { size: 168, arrows: [arrow(best, "best"), arrow(user, "user")], label: t("ld.step.example") });
    const score = L().Scoring ? exampleScore() : null;
    const swatch = (kind, label, san) => h("span", { class: `ld-swatch ld-swatch-${kind}` }, `${label}: ${shownSan(san)}`);
    const visual2 = h("div", { class: "ld-step2-visual" },
      board2,
      h("div", { class: "ld-step2-legend" },
        score ? ui.gauge({ value: score.points, max: 10, size: 96, label: t("ld.step2.points") }) : null,
        swatch("user", t("ld.step2.yours"), user.san),
        swatch("best", t("ld.step2.best"), best.san)));
    const days = [0, 1, 3, 7, 14];
    const visual3 = h("div", { class: "ld-step3-visual" },
      h("p", { class: "ld-step3-label" }, t("ld.step3.label")),
      h("ol", { class: "ld-intervals" }, days.map((d, i) => h("li", { class: `ld-interval${i === 0 ? " is-now" : ""}` },
        h("span", { class: "ld-interval-dot" }, i === 0 ? icon("check", { size: 14 }) : null),
        h("span", { class: "ld-interval-text" }, i === 0 ? t("ld.step3.today") : t("ld.step3.days", { n: d }))))));
    return [board1, visual2, visual3];
  }

  function googleSyncConfigured() {
    const Ludus = L();
    try {
      if (Ludus.Auth && typeof Ludus.Auth.isConfigured === "function") return Boolean(Ludus.Auth.isConfigured());
      return Boolean(Ludus.config && Ludus.config.googleClientId);
    } catch (error) {
      return false;
    }
  }

  function clickStart() {
    const btn = landingState.container && typeof landingState.container.querySelector === "function"
      ? landingState.container.querySelector("#landing-start-btn")
      : null;
    if (btn && typeof btn.click === "function") btn.click();
  }

  function footerLanguageSwitch() {
    const current = lang();
    const buttons = ["es", "en"].map((code) => h("button", {
      type: "button",
      class: "ld-lang-btn",
      role: "radio",
      "aria-checked": current === code ? "true" : "false",
      tabindex: current === code ? "0" : "-1",
      "data-lang": code,
      // polish-corecopy: named in its own language, like the header buttons in index.html ("ES" alone is spelled out letter by letter).
      lang: code,
      "aria-label": code === "es" ? "Español" : "English",
      onclick: () => setLanguageFromFooter(code),
      onkeydown: (event) => {
        if (!event) return;
        const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
        if (!(event.key in keys)) return;
        if (typeof event.preventDefault === "function") event.preventDefault();
        setLanguageFromFooter(code === "es" ? "en" : "es", true);
      },
    }, code.toUpperCase()));
    return h("div", { class: "ld-lang", role: "radiogroup", "aria-label": t("ld.footer.language") }, buttons);
  }

  // Goes through the header buttons app.js binds, so app.js's own language
  // handling (persisting, re-translating the legacy screens) runs exactly once.
  function setLanguageFromFooter(code, focusNew) {
    const doc = getDoc();
    const headerBtn = doc && typeof doc.getElementById === "function" ? doc.getElementById(`language-btn-${code}`) : null;
    if (headerBtn && typeof headerBtn.click === "function") headerBtn.click();
    else if (L().i18n) L().i18n.setLanguage(code);
    if (focusNew && landingState.container && typeof landingState.container.querySelector === "function") {
      const next = landingState.container.querySelector(`.ld-lang-btn[data-lang="${code}"]`);
      if (next && typeof next.focus === "function") next.focus();
    }
  }

  function scrollToHow(event) {
    if (event && typeof event.preventDefault === "function") event.preventDefault();
    const doc = getDoc();
    const target = doc && typeof doc.getElementById === "function" ? doc.getElementById("ld-how") : null;
    if (!target) return;
    const reduce = L().ui && L().ui.reducedMotion ? L().ui.reducedMotion() : false;
    try {
      target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    } catch (error) {
      target.scrollIntoView();
    }
    const heading = typeof target.querySelector === "function" ? target.querySelector("h2") : null;
    if (heading) {
      heading.setAttribute("tabindex", "-1");
      try {
        heading.focus({ preventScroll: true });
      } catch (error) {
        // focus is best effort
      }
    }
  }

  function localizeHero(container) {
    const setText = (selector, text) => {
      const el = container.querySelector(selector);
      if (el) el.textContent = text;
    };
    setText(".ld-eyebrow", t("ld.eyebrow"));
    setText(".ld-title", t("ld.title"));
    setText(".ld-lead", t("ld.lead"));
    setText(".ld-assure", t("ld.assure"));
    setText(".ld-how-link", t("ld.how"));
    setText(".ld-hero-caption", t("ld.board"));
    const cta = container.querySelector("#landing-start-btn");
    if (cta) {
      clear(cta);
      cta.appendChild(h("span", { class: "btn-label" }, t("ld.cta")));
      cta.appendChild(icon("arrow-right", { size: 22 }));
    }
  }

  function renderLandingBody() {
    const ui = L().ui;
    const body = landingState.body;
    if (!body || !ui) return;
    clear(body);
    // Whoever installed the iPhone app needs no presentation: the hero (language, one sentence, start) is the whole welcome.
    // The policy, the licence and the notices are in Profiles and data. scripts/build-ios.js drops the "How it works" link.
    if (L().config && L().config.platform === "ios") return;
    const version = L().version || "dev";
    const [visual1, visual2, visual3] = ldStepVisuals();

    const steps = h("section", { class: "ld-section ld-steps", id: "ld-how", "aria-labelledby": "ld-steps-title" },
      h("div", { class: "ld-section-head" },
        h("h2", { class: "ld-h2", id: "ld-steps-title" }, t("ld.steps.title"))),
      h("ol", { class: "ld-step-list" },
        ldStep(1, visual1, t("ld.step1.title"), t("ld.step1.body")),
        ldStep(2, visual2, t("ld.step2.title"), t("ld.step2.body")),
        ldStep(3, visual3, t("ld.step3.title"), t("ld.step3.body"))),
      h("p", { class: "ld-sources" }, t("ld.sources")));

    const siteUrl = (L().config && L().config.publicUrl) || "";
    const newTabLink = (file, label) => h("a", { href: `${siteUrl}${file}`, target: "_blank", rel: "noopener" }, label, h("span", { class: "sr-only" }, ` ${t("ld.footer.newTab")}`));
    const privacy = h("section", { class: "ld-section ld-private", "aria-labelledby": "ld-private-title" },
      h("h2", { class: "ld-h2", id: "ld-private-title" }, t("ld.private.title")),
      h("p", { class: "ld-private-body" }, googleSyncConfigured() ? `${t("ld.private.body")} ${t("ld.private.sync")}` : t("ld.private.body")),
      h("p", { class: "ld-private-link" }, newTabLink("privacy.html", t("ld.private.link"))));

    const finalCta = h("section", { class: "ld-section ld-final", "aria-labelledby": "ld-final-title" },
      h("h2", { class: "ld-h2", id: "ld-final-title" }, t("ld.final.title")),
      h("button", { type: "button", class: "btn btn-primary btn-lg ld-cta", onclick: clickStart }, h("span", { class: "btn-label" }, t("ld.cta")), icon("arrow-right", { size: 22 })));

    const footer = h("footer", { class: "ld-footer" },
      h("div", { class: "ld-footer-inner" },
        h("div", { class: "ld-footer-brand" },
          h("img", { class: "ld-footer-mark", src: "assets/brand/logo.svg", alt: "", width: 40, height: 40, loading: "lazy", decoding: "async" }),
          h("div", null, h("p", { class: "ld-footer-name" }, "Black Pawn"), h("p", { class: "ld-footer-tag" }, t("ld.footer.tagline")))),
        h("ul", { class: "ld-footer-links" },
          h("li", null, t("ld.footer.version", { version })),
          h("li", null, t("ld.footer.license")),
          h("li", null, t("ld.footer.engine")),
          h("li", null, t("ld.footer.independent")),
          [["privacy.html", "ld.footer.privacy"], ["THIRD_PARTY_NOTICES.md", "ld.footer.notices"]].map(([file, key]) => h("li", null, newTabLink(file, t(key))))),
        h("div", { class: "ld-footer-lang" }, h("span", { class: "ld-footer-lang-label" }, t("ld.footer.language")), footerLanguageSwitch())));

    [steps, finalCta, privacy, footer].forEach((node) => body.appendChild(node));
  }

  function startFromLanding() {
    const game = gameApi();
    const router = L().router;
    if (router && router.current() === "home" && !(game && game.isActive())) startHero();
  }

  function renderLanding() {
    if (!landingState.mounted) return;
    localizeHero(landingState.container);
    renderLandingBody();
  }

  const landing = {
    mount(container) {
      const doc = getDoc();
      if (!doc || !container || !L().util || !L().ui) return;
      if (landingState.mounted && landingState.container === container) {
        renderLanding();
        return;
      }
      landingState.container = container;
      landingState.mounted = true;
      let body = typeof container.querySelector === "function" ? container.querySelector(".ld-body") : null;
      if (!body) {
        body = h("div", { class: "ld-body" });
        container.appendChild(body);
      }
      landingState.body = body;
      const howLink = container.querySelector(".ld-how-link");
      if (howLink) howLink.addEventListener("click", scrollToHow);
      // app.js marks the landing as seen and goes home on this same click; the first position opens right after. When it
      // cannot be loaded, home stays and says so.
      const startBtn = container.querySelector("#landing-start-btn");
      if (startBtn) startBtn.addEventListener("click", () => root.setTimeout(startFromLanding, 0));
      renderLanding();
      on("language:changed", renderLanding, landingState.offs);
    },
    show() {},
    hide() {},
    render: renderLanding,
    destroy() {
      landingState.offs.forEach((off) => off());
      landingState.offs = [];
      landingState.mounted = false;
    },
  };

  // ==========================================================================
  // Home hub
  // ==========================================================================

  const homeState = {
    mounted: false,
    container: null,
    offs: [],
    visible: false,
    daily: { status: "idle", position: null, first: null, key: null, promise: null },
    factId: null,
    factSeen: [],
    duelOpen: false,
    offline: { status: null, job: null, token: 0, open: false, refs: null, stopped: false },
  };

  function focusKeyOf(el) {
    return el && el.getAttribute ? el.getAttribute("data-fkey") : null;
  }

  // ----- Hero -----

  function riskLine(data) {
    const streak = data.stats && data.stats.streak ? data.stats.streak : null;
    return streak && streak.atRisk && streak.current > 0 ? tCount("home.sub.risk", streak.current) : "";
  }

  function levelLine(data) {
    const level = data.stats && data.stats.level ? data.stats.level : null;
    if (!level) return { title: "", text: "", progress: 0 };
    const Profile = L().Profile;
    let text;
    if (!data.stats.totalPositions && !level.xp) {
      text = t("home.level.first");
    } else if (level.max) {
      text = t("home.level.max", { xp: formatNumber(level.xp) });
    } else {
      let nextTitle = "";
      try {
        nextTitle = Profile.levelFor(level.nextXp).title;
      } catch (error) {
        nextTitle = "";
      }
      // The number is shown formatted ("1.250"), the singular is chosen by its value ("falta 1").
      text = tCount("home.level.progress", level.xpToNext, { xp: formatNumber(level.xp), n: formatNumber(level.xpToNext), next: nextTitle });
    }
    return { title: level.title || "", text, progress: Math.max(0, Math.min(1, level.progress || 0)) };
  }

  // The strip over the question: who is playing and at what level.
  function renderHero(data) {
    const profile = data.profile;
    const total = data.stats ? data.stats.totalPositions : 0;
    // Someone who never renamed the default profile and has not played yet is
    // greeted without a name ("Hola, Jugador" would read as a placeholder).
    const anonymous = !profile || !profile.name || (total === 0 && profile.name === t("profile.defaultName"));
    const greeting = anonymous
      ? t("home.greet.anon")
      : t(`home.greet.${greetingPart(new Date().getHours())}`, { name: profile.name });
    const level = levelLine(data);
    return h("section", { class: "home-hero", "aria-labelledby": "home-greeting" },
      h("div", { class: "home-hero-main" },
        h("h1", { class: "home-greeting", id: "home-greeting", "data-screen-title": "" }, greeting)),
      total && level.title ? h("p", { class: "home-hero-level" }, level.title) : null);
  }

  // Level, streak and totals. A profile that has not played yet has none of it: the block comes with the first round.
  function renderStatus(data) {
    const ui = L().ui;
    const stats = data.stats;
    const total = stats ? stats.totalPositions : 0;
    if (!total) return null;
    const level = levelLine(data);
    const streak = stats.streak ? stats.streak.current : 0;
    const risk = riskLine(data);
    const accuracy = stats.overallAccuracy !== null && stats.overallAccuracy !== undefined ? Math.round(stats.overallAccuracy) : null;
    return h("section", { class: "home-status", "aria-labelledby": "home-status-title" },
      h("h2", { class: "home-h2", id: "home-status-title" }, t("home.tile.progress.title")),
      h("div", { class: "home-level" },
        h("div", { class: "home-level-head" },
          data.profile ? ui.avatar(data.profile, { size: 32 }) : null,
          level.title ? ui.levelBadge(stats.level) : null),
        ui.progress(level.progress, { size: "lg" }),
        h("p", { class: "home-level-text" }, level.text),
        risk ? h("p", { class: "home-level-text" }, risk) : null),
      h("div", { class: "home-stats" },
        ui.stat({
          label: t("home.stat.streak"),
          value: formatNumber(streak),
          hint: streak === 1 ? t("home.stat.streak.hint.one") : t("home.stat.streak.hint"),
          icon: "flame",
          tone: streak > 0 ? "gold" : null,
        }),
        ui.stat({ label: t("home.stat.positions"), value: formatNumber(total), icon: "target" }),
        accuracy !== null ? ui.stat({ label: t("home.stat.accuracy"), value: `${accuracy}%`, hint: t("home.stat.accuracy.hint"), icon: "chart" }) : null));
  }

  // ----- The main action: the first position, today's challenge, the review or the classics -----

  // Easy positions with one clear idea (take the piece that was left there), for someone who has not played yet.
  const FIRST_POSITIONS = [["kasparov-topalov-1999", 74], ["lasker-bauer-1889", 66], ["tal-larsen-1965", 50]];

  // How many positions today's review has: the number the notebook opens with.
  function todayCount(due) {
    const notebook = L().Screens && L().Screens.notebook;
    return notebook && typeof notebook.todayCount === "function" ? notebook.todayCount(due) : due;
  }

  function firstPosition(dateKey) {
    const [gameId, ply] = FIRST_POSITIONS[Number(dateKey.slice(-2)) % FIRST_POSITIONS.length];
    return L().Classics.positions(gameId).find((position) => position.classic.ply === ply) || null;
  }

  function heroKind(data) {
    if (data.dailyStatus && data.dailyStatus.done) return data.counts.due > 0 ? "review" : "done";
    return data.stats && data.stats.totalPositions > 0 ? "daily" : "first";
  }

  async function startFirst() {
    await loadDaily(false);
    const position = homeState.daily.first;
    if (!position) {
      toast(t("home.daily.error"), "error");
      return false;
    }
    return startSession({ kind: "classic", title: t("home.first.title"), positions: [position] });
  }

  // The most overdue positions first, as the notebook does. The notebook builds the positions; without it, its screen opens.
  function startReview() {
    const Profile = L().Profile;
    const notebook = L().Screens && L().Screens.notebook;
    const build = notebook && notebook.helpers && notebook.helpers.positionFromCard;
    if (!build) return go("notebook");
    const cards = Profile.notebook.due(undefined, todayCount(Profile.notebook.counts().due));
    if (!cards.length) return go("notebook");
    return startSession({ kind: "review", title: t("notebook.session.review"), mode: "solo", positions: cards.map((card) => build(card, { chess: L().chess })) });
  }

  function startHero() {
    const kind = heroKind(readProfileData());
    if (kind === "review") return startReview();
    if (kind === "done") return go("classics");
    return kind === "first" ? startFirst() : startDaily();
  }

  function dailyKeyNow() {
    return localDateKey();
  }

  function loadDaily(force) {
    const Classics = L().Classics;
    const state = homeState.daily;
    if (!Classics) {
      state.status = "error";
      renderDailySlot();
      return Promise.resolve();
    }
    const key = dailyKeyNow();
    if (!force && state.status === "ready" && state.key === key) return Promise.resolve();
    // One load at a time: show() can be called by the router and by the screen:changed hook.
    if (state.status === "loading" && state.key === key && state.promise) return state.promise;
    state.status = "loading";
    state.key = key;
    renderDailySlot();
    state.promise = (async () => {
      try {
        await Classics.load();
        const position = Classics.daily(key);
        if (!position) throw new Error("no daily position");
        state.position = position;
        state.first = firstPosition(key) || position;
        state.status = "ready";
      } catch (error) {
        logError("[Ludus.home] the daily challenge could not be loaded", error);
        state.status = "error";
        state.position = null;
        state.first = null;
      }
      state.promise = null;
      renderDailySlot();
    })();
    return state.promise;
  }

  function startDaily() {
    const run = async () => {
      // Today's challenge is done: "#/daily" (a link, the PWA shortcut) must not start a second, timed round that pays
      // XP again. Home shows the completed card; a short message says why nothing started.
      const status = readProfileData().dailyStatus;
      if (status && status.done) {
        go("home");
        toast(t("home.daily.already"), "info");
        return false;
      }
      if (homeState.daily.status !== "ready" || homeState.daily.key !== dailyKeyNow()) await loadDaily(true);
      const position = homeState.daily.position;
      if (!position) {
        toast(t("home.daily.error"), "error");
        return false;
      }
      const key = homeState.daily.key;
      return startSession({
        kind: "daily",
        title: `${t("home.daily.sessionTitle")} · ${L().util.formatDate(Date.now(), lang())}`,
        positions: [Object.assign({}, position, { dailyKey: key })],
      });
    };
    return run();
  }

  // Title, board, text and the one red button. The board starts the same thing as the button; it is a shortcut for the
  // finger and the mouse, so the keyboard and the screen reader meet the action once.
  function heroSection({ kind, title, board, body, notes, button }) {
    return h("section", { class: `home-daily is-${kind}`, "aria-labelledby": "home-daily-title" },
      h("h2", { class: "home-daily-title", id: "home-daily-title" }, title),
      board ? h("div", { class: "home-daily-visual", onclick: () => { startHero(); } }, board) : null,
      h("div", { class: "home-daily-main" },
        h("p", { class: "home-daily-body" }, body),
        notes.length ? h("ul", { class: "home-daily-notes" }, notes.map(([iconName, line, tone]) => h("li", { class: `home-daily-note${tone ? ` is-${tone}` : ""}` }, icon(iconName, { size: 16 }), line))) : null,
        h("div", { class: "home-daily-actions" },
          h("button", { type: "button", class: "btn btn-primary btn-lg", "data-fkey": button.key, onclick: () => { startHero(); } }, icon(button.icon, { size: 20 }), h("span", { class: "btn-label" }, button.label)))));
  }

  function heroBoard(fen, label) {
    return L().ui.miniBoard(fen, { size: 200, orientation: sideOfFen(fen), label });
  }

  function renderDaily(data) {
    const ui = L().ui;
    const state = homeState.daily;
    const status = data.dailyStatus;
    const kind = heroKind(data);
    const streakN = status ? status.streak : 0;
    const known = Boolean(status) && status.accuracy !== null && status.accuracy !== undefined;

    if (kind === "review") {
      const due = data.counts.due;
      const size = todayCount(due);
      const [card] = L().Profile.notebook.due(undefined, 1);
      const line = known ? t("home.daily.line", { accuracy: Math.round(status.accuracy) }) : t("home.daily.line.noAccuracy");
      return heroSection({
        kind,
        title: tCount("home.review.title", size),
        board: card ? heroBoard(card.fen, t("home.review.board")) : null,
        body: card ? t("home.review.first", { side: t(`ui.side.${sideOfFen(card.fen)}`) }) : "",
        notes: [["check", streakN > 0 ? `${line} · ${tCount("home.daily.line.streak", streakN)}` : line]]
          .concat(due > size ? [["book", t("notebook.due.session", { due: formatNumber(due) })]] : []),
        button: { key: "review-start", icon: "play", label: tCount("home.review.start", size) },
      });
    }
    if (kind === "done") {
      return heroSection({
        kind,
        title: t("home.daily.title.done"),
        board: null,
        body: t("home.daily.body.done", { accuracy: known ? Math.round(status.accuracy) : "—" }),
        notes: streakN > 0 ? [["flame", tCount("home.daily.streak", streakN)]] : [],
        button: { key: "daily-more", icon: "columns", label: t("home.daily.more") },
      });
    }

    if (state.status === "loading" || state.status === "idle") {
      return h("section", { class: "home-daily", "aria-busy": "true", "aria-label": t("home.daily.loading") },
        h("div", { class: "home-daily-skel" }, ui.skeleton({ kind: "card" }), ui.skeleton({ kind: "title" }), ui.skeleton({ lines: 3 })));
    }
    if (state.status === "error") {
      return h("section", { class: "home-daily is-error", "aria-labelledby": "home-daily-title" },
        h("h2", { class: "home-daily-title", id: "home-daily-title" }, t("home.daily.title.pending")),
        h("div", { class: "home-daily-main" },
          h("p", { class: "home-daily-body" }, t("home.daily.error")),
          h("button", { type: "button", class: "btn btn-secondary", "data-fkey": "daily-retry", onclick: () => loadDaily(true) }, icon("refresh", { size: 18 }), h("span", { class: "btn-label" }, t("home.retry")))));
    }

    const first = kind === "first";
    const position = first ? state.first : state.position;
    const meta = position.meta || {};
    const Classics = L().Classics;
    const players = String(meta.players || "").split(" vs ").map((name) => Classics.displayName(name.trim(), lang())).join(" – ");
    const notes = [];
    if (streakN > 0) notes.push(status.atRisk ? ["alert", tCount("home.daily.risk", streakN), "risk"] : ["flame", tCount("home.daily.streak", streakN)]);
    return heroSection({
      kind,
      title: t("home.daily.ask", { side: t(`ui.side.${sideOfFen(position.fen)}`) }),
      board: heroBoard(position.fen, t(first ? "home.first.title" : "home.daily.board")),
      body: t("home.daily.source", {
        game: [players, meta.year].filter(Boolean).join(", "),
        n: meta.moveNumber,
        difficulty: Classics.difficultyLabel(position.classic.difficulty, lang()).toLowerCase(),
      }),
      notes,
      button: { key: "daily-play", icon: "play", label: t(first ? "home.first.start" : "home.first.play") },
    });
  }

  function renderDailySlot() {
    if (!homeState.mounted || !homeState.slots || !homeState.slots.daily) return;
    const data = readProfileData();
    const slot = homeState.slots.daily;
    const hadFocus = focusKeyOf(getDoc() && getDoc().activeElement);
    clear(slot);
    slot.appendChild(renderDaily(data));
    if (hadFocus) restoreFocus(hadFocus);
  }

  // ----- Mode cards -----

  function modeCard(options) {
    const { key, iconName, title, body, onClick, extra, tone, disabled } = options;
    if (disabled) {
      return h("div", { class: "home-mode is-disabled", "data-mode": key },
        ...modeCardBody(iconName, title, body, null));
    }
    return h("button", { type: "button", class: `home-mode${tone ? ` home-mode-${tone}` : ""}`, "data-mode": key, "data-fkey": `mode-${key}`, onclick: onClick },
      ...modeCardBody(iconName, title, body, extra || h("span", { class: "home-mode-go", "aria-hidden": "true" }, icon("arrow-right", { size: 20 }))));
  }

  function renderModes(data) {
    const ui = L().ui;
    const due = data.counts.due;
    const total = data.counts.total;
    const today = todayCount(due);
    const reviewBody = due > today
      ? `${tCount("home.mode.review.today", today)} ${t("notebook.due.session", { due: formatNumber(due) })}`
      : due > 0
        ? (due === 1 ? t("home.mode.review.due.one") : t("home.mode.review.due", { n: due }))
      : total > 0
        ? (total === 1 ? t("home.mode.review.clear.one") : t("home.mode.review.clear", { n: total }))
        : t("home.mode.review.empty");

    const cards = [
      modeCard({
        key: "own",
        iconName: "download",
        title: t("home.mode.own.title"),
        body: t("home.mode.own.body"),
        onClick: () => openOwnGames({ mode: "solo" }),
      }),
      modeCard({
        key: "openings",
        iconName: "rook",
        title: t("home.mode.openings.title"),
        body: t("home.mode.openings.body"),
        onClick: () => go("openings"),
      }),
      modeCard({
        key: "classics",
        iconName: "columns",
        title: t("home.mode.classics.title"),
        body: t("home.mode.classics.body"),
        onClick: () => go("classics"),
      }),
      modeCard({
        key: "review",
        iconName: "book",
        title: t("home.mode.review.title"),
        body: reviewBody,
        tone: due > 0 ? "due" : null,
        disabled: total === 0,
        onClick: () => go("notebook"),
        extra: due > 0
          ? h("span", { class: "home-mode-count" }, h("span", { class: "badge badge-count", "aria-hidden": "true" }, today > 99 ? "99+" : String(today)), h("span", { class: "sr-only" }, t("home.mode.review.badge")))
          : null,
      }),
      modeCard({
        key: "duel",
        iconName: "swords",
        title: t("home.mode.duel.title"),
        body: t("home.mode.duel.body"),
        onClick: () => openDuelSetup(),
      }),
    ];
    // What helps most goes first: the review while something is due; for someone new, what needs nothing from them.
    const played = data.stats && data.stats.totalPositions > 0;
    const order = due > 0
      ? ["review", "own", "openings", "classics", "duel"]
      : played ? ["own", "openings", "classics", "review", "duel"] : ["classics", "own", "openings", "duel", "review"];
    cards.sort((a, b) => order.indexOf(a.getAttribute("data-mode")) - order.indexOf(b.getAttribute("data-mode")));
    return h("section", { class: "home-section", "aria-labelledby": "home-modes-title" },
      h("h2", { class: "home-h2", id: "home-modes-title" }, t("home.section.modes")),
      h("div", { class: "home-modes" }, cards));
  }

  // ----- Without a connection -----
  // What Ludus.game.offline knows, said in positions: how many are ready, how many sessions that is, and when to connect
  // again. It never blocks anything.

  const OFFLINE_COUNTS = [30, 60, 100];

  function offlineApi() {
    const game = gameApi();
    return game && game.offline && typeof game.offline.status === "function" ? game.offline : null;
  }

  function isOffline() {
    return Boolean(root.navigator && root.navigator.onLine === false);
  }

  function providerName(provider) {
    return provider === "chesscom" ? "Chess.com" : "Lichess";
  }

  async function loadOffline() {
    const api = offlineApi();
    if (!api) return;
    const token = (homeState.offline.token += 1);
    try {
      const status = await api.status();
      if (token !== homeState.offline.token) return;
      homeState.offline.status = status;
    } catch (error) {
      logError("[Ludus.home] the games kept for playing offline could not be read", error);
    }
    updateOfflineSlot();
  }

  function offlineProgressTexts(job) {
    return job.phase === "search"
      ? { line: t("home.offline.searching", { ready: job.ready, target: job.target }), checked: t("home.offline.searched", { checked: formatNumber(job.checked), total: formatNumber(job.total) }) }
      : { line: t(job.phase === "engine" ? "home.offline.engine" : "home.offline.downloading", { provider: providerName(job.provider) }), checked: "" };
  }

  // Built once per phase; the reports in between only change its texts and its bar, so "Stop" stays the same button.
  function offlineProgress(job) {
    const texts = offlineProgressTexts(job);
    const refs = {
      phase: job.phase,
      line: h("p", { class: "home-offline-state" }, texts.line),
      bar: job.phase === "search" ? L().ui.progress(job.ready, { max: job.target, label: t("home.offline.progress") }) : null,
      checked: job.phase === "search" ? h("p", { class: "home-offline-games" }, texts.checked) : null,
    };
    homeState.offline.refs = refs;
    return [refs.line, refs.bar, refs.checked,
      h("p", { class: "home-offline-note" }, t("home.offline.wait")),
      h("div", { class: "home-offline-actions" },
        h("button", {
          type: "button", class: "btn btn-secondary", "data-fkey": "offline-cancel",
          onclick: (event) => {
            homeState.offline.stopped = true;
            event.currentTarget.setAttribute("aria-busy", "true");
            offlineApi().cancel();
          },
        }, h("span", { class: "btn-label" }, t("home.offline.cancel")))),
    ];
  }

  function updateOfflineProgress(job) {
    const refs = homeState.offline.refs;
    if (!refs || refs.phase !== job.phase) {
      updateOfflineSlot();
      const live = homeState.slots && homeState.slots.offlineLive;
      if (live) live.textContent = job.phase === "search" ? t("home.offline.searchStarts") : offlineProgressTexts(job).line;
      return;
    }
    const texts = offlineProgressTexts(job);
    refs.line.textContent = texts.line;
    if (!refs.bar) return;
    refs.checked.textContent = texts.checked;
    const pct = Math.min(100, Math.round((job.ready / job.target) * 100));
    refs.bar.setAttribute("aria-valuenow", String(pct));
    const fill = refs.bar.querySelector(".progress-bar");
    if (fill) fill.style.width = `${pct}%`;
  }

  // The sentence about one account: enough, few (less than one session) or none.
  function offlineLine(account, sessionSize) {
    const size = Math.max(1, Number(sessionSize) || 10);
    if (account.ready <= 0) return { text: t(account.searched ? "home.offline.used" : "home.offline.none"), few: true };
    if (account.ready < size) return { text: tCount(isOffline() ? "home.offline.few" : "home.offline.few.now", account.ready), few: true };
    return { text: tCount("home.offline.ready", account.ready, { sessions: tCount("home.offline.sessions", Math.floor(account.ready / size)) }), few: false };
  }

  function renderOffline() {
    const api = offlineApi();
    if (!api) return null;
    const { status, job } = homeState.offline;
    if (!status && !job) return null; // still reading what is kept
    const accounts = status ? status.accounts : [];
    const away = isOffline();
    let content;
    if (job) {
      content = offlineProgress(job);
    } else if (!accounts.length) {
      content = [
        h("p", null, away ? t("home.offline.nowEmpty") : t("home.offline.lead")),
        away ? null : h("p", { class: "home-offline-note" }, t("home.offline.always")),
        away ? null : h("div", { class: "home-offline-actions" }, offlineButton("prepare", "btn-secondary")),
      ];
    } else {
      content = [
        away ? h("p", null, t("home.offline.now")) : null,
        ...accounts.map((account) => {
          const line = offlineLine(account, status.sessionSize);
          return h("div", { class: "home-offline", "data-offline-account": `${account.provider}|${account.username}` },
            h("p", { class: `home-offline-state${line.few ? " is-few" : ""}` }, line.text),
            h("p", { class: "home-offline-games" }, t("home.offline.games", {
              provider: providerName(account.provider), user: account.username, games: tCount("home.offline.count", account.games), when: L().util.formatRelativeDays(account.fetchedAt, lang()),
            })),
            h("div", { class: "home-offline-actions" },
              h("button", {
                type: "button", class: "btn btn-secondary", "data-fkey": `offline-play-${account.provider}-${account.username}`,
                onclick: () => openOwnGames({ mode: "solo", provider: account.provider, username: account.username, prepared: true }),
              }, icon("play", { size: 18 }), h("span", { class: "btn-label" }, t("home.offline.play"))),
              offlineButton("more", "btn-ghost", account)));
        }),
        h("p", { class: "home-offline-note" }, t("home.offline.always")),
      ];
    }
    return h("section", { class: "home-section", "aria-labelledby": "home-offline-title" },
      h("h2", { class: "home-h2", id: "home-offline-title", tabindex: "-1" }, t("home.offline.title")),
      h("div", { class: "home-offline" }, content));
  }

  function offlineButton(key, kind, account) {
    return h("button", { type: "button", class: `btn ${kind}`, "data-fkey": `offline-${key}${account ? `-${account.provider}-${account.username}` : ""}`, onclick: () => openOfflineSetup(account) },
      icon("download", { size: 18 }), h("span", { class: "btn-label" }, t(`home.offline.${key}`)));
  }

  function updateOfflineSlot() {
    const slot = homeState.slots && homeState.slots.offline;
    if (!homeState.mounted || !slot) return;
    const active = getDoc() && getDoc().activeElement;
    const hadFocus = focusKeyOf(active);
    const inside = Boolean(active && typeof slot.contains === "function" && slot.contains(active));
    if (!homeState.offline.job) homeState.offline.refs = null;
    clear(slot);
    const section = renderOffline();
    if (section) slot.appendChild(section);
    if (hadFocus) restoreFocus(hadFocus);
    // The button that had the focus is gone (the preparation began or ended): on to "Stop", or to the heading.
    if (inside && !slot.contains(getDoc().activeElement)) {
      const next = slot.querySelector('[data-fkey="offline-cancel"]') || slot.querySelector("h2");
      if (next && typeof next.focus === "function") next.focus({ preventScroll: true });
    }
  }

  async function prepareOffline(options) {
    homeState.offline.stopped = false;
    const result = await offlineApi().prepare(options);
    if (result.status === "stopped" && homeState.offline.stopped) toast(t("home.offline.stopped"), "info");
    if (result.status === "failed") {
      toast(result.message, "error");
    } else if (result.status === "ready") {
      if (result.note) toast(t("home.offline.saved"), "info");
      toast(tCount(result.exhausted ? "home.offline.exhausted" : "home.offline.done", result.ready), "success");
    }
    return result;
  }

  // Which site, whose games and how many positions. The preparation itself runs in the section of the home screen.
  function openOfflineSetup(account) {
    const ui = L().ui;
    const api = offlineApi();
    if (!api || !ui || typeof ui.modal !== "function" || homeState.offline.open) return null;
    const last = api.lastUser();
    const status = homeState.offline.status;
    // What the chosen account has ready already: "+60" is on top of that.
    const readyNow = () => {
      const name = String(user.value || "").trim().toLowerCase();
      const found = status && status.accounts.find((entry) => entry.provider === form.provider && entry.username.toLowerCase() === name);
      return found ? found.ready : 0;
    };
    const countLabels = OFFLINE_COUNTS.map(() => h("span"));
    const paintCounts = () => countLabels.forEach((label, index) => {
      label.textContent = `${readyNow() ? "+" : ""}${OFFLINE_COUNTS[index]}`;
    });
    const form = { provider: account ? account.provider : last.provider, count: OFFLINE_COUNTS[1] };
    const uid = `offline-${Math.floor(Math.random() * 1e6)}`;
    const user = h("input", {
      id: `${uid}-user`, class: "input", type: "text", value: account ? account.username : last.username, maxlength: "120",
      autocomplete: "off", autocapitalize: "none", autocorrect: "off", spellcheck: "false", "aria-describedby": `${uid}-error`,
    });
    const error = h("p", { class: "field-error", id: `${uid}-error`, role: "alert", hidden: true });
    let handle = null;
    function start() {
      const username = String(user.value || "").trim();
      const problem = api.check(form.provider, username);
      if (problem) {
        error.textContent = problem;
        error.hidden = false;
        error.removeAttribute("hidden");
        user.setAttribute("aria-invalid", "true");
        user.focus();
        return;
      }
      handle.close("start");
      prepareOffline({ provider: form.provider, username, target: readyNow() + form.count });
    }
    user.addEventListener("input", () => {
      error.hidden = true;
      error.setAttribute("hidden", "");
      user.removeAttribute("aria-invalid");
      paintCounts();
    });
    paintCounts();
    user.addEventListener("keydown", (event) => {
      if (event.key === "Enter") start();
    });
    const body = h("div", { class: "duel-form" },
      h("p", { class: "modal-text" }, t("home.offline.modal.body")),
      h("fieldset", { class: "duel-fieldset" },
        h("legend", { class: "duel-legend" }, t("home.offline.modal.site")),
        h("div", { class: "duel-sources" }, ["lichess", "chesscom"].map((provider) =>
          radioOption(`${uid}-site`, provider, providerName(provider), "", provider === form.provider, (value) => {
            const typed = String(user.value || "").trim();
            if (!typed || typed === last.users[form.provider]) user.value = last.users[value] || "";
            form.provider = value;
            paintCounts();
          })))),
      h("div", { class: "field" }, h("label", { for: `${uid}-user` }, t("home.offline.modal.user")), user, error),
      h("fieldset", { class: "duel-fieldset" },
        h("legend", { class: "duel-legend" }, t("home.offline.modal.count")),
        h("div", { class: "duel-counts segmented", role: "presentation" }, OFFLINE_COUNTS.map((n, index) => h("label", { class: `duel-count${n === form.count ? " is-selected" : ""}` },
          h("input", {
            type: "radio", name: `${uid}-count`, value: String(n), checked: n === form.count || null, class: "duel-count-input",
            onchange: (event) => {
              form.count = n;
              Array.from(event.target.parentNode.parentNode.children).forEach((label) => label.classList.toggle("is-selected", label === event.target.parentNode));
            },
          }),
          countLabels[index]))),
        h("p", { class: "field-hint" }, t("home.offline.modal.count.hint", { n: (status && status.sessionSize) || 10 }))));
    homeState.offline.open = true;
    handle = ui.modal({
      title: t("home.offline.modal.title"),
      size: "md",
      body,
      actions: [
        { label: t("home.offline.modal.start"), kind: "primary", icon: "download", onClick: () => { start(); return false; } },
        { label: L().i18n.t("ui.cancel"), kind: "ghost", value: "cancel" },
      ],
      onClose: () => {
        homeState.offline.open = false;
      },
    });
    return handle;
  }

  function tile(id, iconName, title, body) {
    return h("button", { type: "button", class: "home-tile", "data-fkey": `tile-${id}`, onclick: () => go(id) },
      h("span", { class: "home-tile-icon", "aria-hidden": "true" }, icon(iconName, { size: 22 })),
      h("span", { class: "home-tile-title" }, title),
      h("span", { class: "home-tile-body" }, body));
  }

  // Progress has its own tab: the row is for someone who already has numbers to see.
  function renderTiles(data) {
    return h("section", { class: "home-section", "aria-labelledby": "home-more-title" },
      h("h2", { class: "home-h2", id: "home-more-title" }, t("home.section.more")),
      h("div", { class: "home-tiles" },
        data.stats && data.stats.totalPositions ? tile("progress", "chart", t("home.tile.progress.title"), t("home.tile.progress.body")) : null,
        tile("museum", "history", t("home.tile.museum.title"), t("home.tile.museum.body")),
        tile("settings", "settings", t("home.tile.settings.title"), t("home.tile.settings.body"))));
  }

  // ----- Did you know? -----

  function pickFact(advance) {
    const Facts = L().Facts;
    if (!Facts || typeof Facts.pick !== "function") return null;
    if (!advance && homeState.factId && typeof Facts.get === "function") {
      const same = Facts.get(homeState.factId);
      if (same) return same;
    }
    const fact = Facts.pick({ exclude: homeState.factSeen });
    if (fact) {
      homeState.factId = fact.id;
      homeState.factSeen.push(fact.id);
      if (homeState.factSeen.length > 40) homeState.factSeen.shift();
    }
    return fact;
  }

  function renderFact() {
    const Facts = L().Facts;
    const fact = pickFact(false);
    const currentLang = lang();
    const factText = fact && Facts && typeof Facts.text === "function" ? quotedText(Facts.text(fact, currentLang), currentLang) : "";
    const category = fact && Facts && typeof Facts.categoryLabel === "function" ? Facts.categoryLabel(fact.cat, currentLang) : "";
    const year = fact && Facts && typeof Facts.formatYear === "function" ? Facts.formatYear(fact, currentLang) : "";
    const box = h("section", { class: "home-fact", "aria-labelledby": "home-fact-title" },
      h("div", { class: "home-fact-head" },
        h("span", { class: "home-fact-icon", "aria-hidden": "true" }, icon("lightbulb", { size: 22 })),
        h("h2", { class: "home-fact-title", id: "home-fact-title" }, t("home.fact.title"))),
      fact
        ? h("div", { class: "home-fact-body", "aria-live": "polite", "aria-atomic": "true" },
          h("p", { class: "home-fact-meta" }, category ? h("span", { class: "chip" }, category) : null, year ? h("span", { class: "home-fact-year" }, year) : null),
          h("p", { class: "home-fact-text" }, factText))
        : h("p", { class: "home-fact-text t-muted" }, t("home.fact.empty")),
      h("div", { class: "home-fact-actions" },
        fact ? h("button", {
          type: "button",
          class: "btn btn-secondary",
          "data-fkey": "fact-next",
          onclick: () => {
            pickFact(true);
            updateFactSlot();
          },
        }, icon("refresh", { size: 18 }), h("span", { class: "btn-label" }, t("home.fact.next"))) : null,
        h("button", { type: "button", class: "btn btn-ghost", "data-fkey": "fact-more", onclick: () => go("museum") }, h("span", { class: "btn-label" }, t("home.fact.more")), icon("arrow-right", { size: 18 }))));
    return box;
  }

  // Only the fact card changes on "Next fact": the rest of the page (and the
  // focus on the button that was just pressed) stays where it is.
  function updateFactSlot() {
    const slot = homeState.slots && homeState.slots.fact;
    if (!slot) return;
    const hadFocus = focusKeyOf(getDoc() && getDoc().activeElement);
    clear(slot);
    slot.appendChild(renderFact());
    if (hadFocus) restoreFocus(hadFocus);
  }

  function restoreFocus(key) {
    const container = homeState.container;
    if (!container || typeof container.querySelector !== "function") return;
    const target = container.querySelector(`[data-fkey="${key}"]`);
    if (target && typeof target.focus === "function") target.focus({ preventScroll: true });
  }

  // ----- Whole page -----

  function render() {
    if (!homeState.mounted) return;
    const container = homeState.container;
    const doc = getDoc();
    const hadFocus = focusKeyOf(doc && doc.activeElement);
    const data = readProfileData();
    clear(container);

    const slots = {
      hero: h("div", { class: "home-slot-hero" }, renderHero(data)),
      status: h("div", { class: "home-slot-status" }, renderStatus(data)),
      daily: h("div", { class: "home-slot-daily" }, renderDaily(data)),
      modes: h("div", { class: "home-slot-modes" }, renderModes(data)),
      offline: h("div", { class: "home-slot-offline" }, renderOffline()),
      offlineLive: h("p", { class: "sr-only", role: "status" }),
      tiles: h("div", { class: "home-slot-tiles" }, renderTiles(data)),
      fact: h("div", { class: "home-slot-fact" }, renderFact()),
    };
    homeState.slots = slots;
    container.appendChild(h("div", { class: "home" },
      h("div", { class: "home-top" }, slots.hero, slots.daily),
      slots.modes,
      h("div", null, slots.offline, slots.offlineLive),
      data.stats && data.stats.totalPositions ? slots.status : null,
      slots.tiles,
      slots.fact));
    if (hadFocus) restoreFocus(hadFocus);
  }

  // ==========================================================================
  // Duel setup
  // ==========================================================================

  function duelPlayerRow(index, profiles, initial, refs) {
    const selectId = `duel-who-${index}`;
    const guestId = `duel-guest-${index}`;
    const options = profiles.map((profile) => h("option", { value: `p:${profile.id}` }, profile.name));
    options.push(h("option", { value: "guest" }, t("duel.guest")));
    const select = h("select", { id: selectId, class: "select" }, options);
    select.value = initial.kind === "profile" ? `p:${initial.profileId}` : "guest";
    const guest = h("input", {
      id: guestId,
      class: "input",
      type: "text",
      maxlength: duelNameMax(),
      autocomplete: "off",
      spellcheck: "false",
      value: initial.guestName || "",
      placeholder: t("duel.guestDefault", { n: index + 1 }),
      "aria-label": t("duel.guestName", { n: index + 1 }),
    });
    const guestField = h("div", { class: "duel-guest", hidden: select.value !== "guest" }, guest);
    select.addEventListener("change", () => {
      guestField.hidden = select.value !== "guest";
      if (select.value === "guest") {
        guestField.removeAttribute("hidden");
        if (typeof guest.focus === "function") guest.focus();
      }
    });
    refs.rows[index] = { select, guest };
    return h("div", { class: "duel-player field" },
      h("label", { for: selectId }, t("duel.who", { n: index + 1 })),
      select,
      guestField);
  }

  function readDuelRow(row) {
    const value = row.select.value;
    if (typeof value === "string" && value.startsWith("p:")) return { kind: "profile", profileId: value.slice(2) };
    return { kind: "guest", guestName: row.guest.value };
  }

  function radioOption(name, value, label, hint, checked, onChange) {
    const input = h("input", { type: "radio", name, value, checked: checked || null, onchange: () => onChange(value) });
    return h("label", { class: "check duel-source-option" },
      input,
      h("span", { class: "check-box", "aria-hidden": "true" }),
      h("span", { class: "check-text" }, h("span", { class: "duel-source-title" }, label), hint ? h("span", { class: "duel-source-hint" }, hint) : null));
  }

  function openDuelSetup() {
    const ui = L().ui;
    const Profile = L().Profile;
    const Classics = L().Classics;
    if (!ui || typeof ui.modal !== "function") return null;
    if (homeState.duelOpen) return null;

    const profiles = (() => {
      try {
        return Profile ? Profile.list() : [];
      } catch (error) {
        return [];
      }
    })();
    const active = profiles.find((profile) => profile.active) || profiles[0] || null;
    const second = profiles.find((profile) => active && profile.id !== active.id) || null;
    const refs = { rows: [] };
    const form = { source: "mix", count: 10, gameId: "" };
    const uid = `duel-${Math.floor(Math.random() * 1e6)}`;

    const rows = [
      duelPlayerRow(0, profiles, active ? { kind: "profile", profileId: active.id } : { kind: "guest", guestName: "" }, refs),
      duelPlayerRow(1, profiles, second ? { kind: "profile", profileId: second.id } : { kind: "guest", guestName: "" }, refs),
    ];

    // Source: three radio options; the game picker only shows for "one classic game".
    const gameSelect = h("select", { id: `${uid}-game`, class: "select", disabled: true }, h("option", { value: "" }, t("duel.preparing")));
    // The button says how long the duel is, when that is known: a game may hold fewer positions than were asked for,
    // and the person's own games are counted by the wizard that opens next.
    let startLabelEl = null;
    function startLabel() {
      if (form.source === "own" || (form.source === "game" && !form.gameId)) return t("duel.start");
      const n = form.source === "game" ? buildDuelPositions("game", form.count, form.gameId).length : form.count;
      return n ? tCount("duel.start.count", n) : t("duel.start");
    }
    function syncStartLabel() {
      if (startLabelEl) startLabelEl.textContent = startLabel();
    }

    const gameField = h("div", { class: "field duel-game", hidden: true }, h("label", { for: `${uid}-game` }, t("duel.game")), gameSelect);
    const error = h("p", { class: "field-error", role: "alert", hidden: true });
    let gamesLoaded = false;

    function showError(text) {
      error.textContent = text;
      error.hidden = false;
      error.removeAttribute("hidden");
    }

    function hideError() {
      error.hidden = true;
      error.setAttribute("hidden", "");
    }

    async function ensureGames() {
      if (gamesLoaded || !Classics) return;
      try {
        await Classics.load();
        const games = Classics.list();
        clear(gameSelect);
        gameSelect.appendChild(h("option", { value: "" }, "—"));
        games.forEach((game) => gameSelect.appendChild(h("option", { value: game.id }, game.title || `${game.white} - ${game.black}`)));
        gameSelect.disabled = false;
        gamesLoaded = true;
        if (form.gameId) gameSelect.value = form.gameId;
      } catch (error2) {
        logError("[Ludus.home] classics could not be loaded for the duel setup", error2);
        clear(gameSelect);
        gameSelect.appendChild(h("option", { value: "" }, "—"));
        showError(t("duel.error.load"));
      }
    }

    gameSelect.addEventListener("change", () => {
      form.gameId = gameSelect.value;
      hideError();
      syncStartLabel();
    });

    const sourceName = `${uid}-source`;
    function setSource(value) {
      form.source = value;
      hideError();
      syncStartLabel();
      const showGame = value === "game";
      gameField.hidden = !showGame;
      if (showGame) {
        gameField.removeAttribute("hidden");
        ensureGames();
      } else {
        gameField.setAttribute("hidden", "");
      }
    }
    const sourceGroup = h("fieldset", { class: "duel-fieldset" },
      h("legend", { class: "duel-legend" }, t("duel.source")),
      h("div", { class: "duel-sources" },
        radioOption(sourceName, "mix", t("duel.source.mix"), t("duel.source.mix.hint"), true, setSource),
        radioOption(sourceName, "game", t("duel.source.game"), t("duel.source.game.hint"), false, setSource),
        radioOption(sourceName, "own", t("duel.source.own"), t("duel.source.own.hint"), false, setSource)),
      gameField);

    // Count: a segmented group of native radios.
    const countName = `${uid}-count`;
    const countGroup = h("fieldset", { class: "duel-fieldset" },
      h("legend", { class: "duel-legend" }, t("duel.count")),
      h("div", { class: "duel-counts segmented", role: "presentation" }, DUEL_COUNTS.map((n) => h("label", { class: `duel-count${n === form.count ? " is-selected" : ""}` },
        h("input", {
          type: "radio",
          name: countName,
          value: String(n),
          checked: n === form.count || null,
          class: "duel-count-input",
          onchange: (event) => {
            form.count = n;
            syncStartLabel();
            const parent = event && event.target && event.target.parentNode && event.target.parentNode.parentNode;
            if (parent && parent.children) Array.from(parent.children).forEach((label) => label.classList.toggle("is-selected", label === event.target.parentNode));
          },
        }),
        h("span", null, t("duel.count.option", { n }))))));

    const players = h("div", { class: "duel-players" }, rows);
    const body = h("div", { class: "duel-form" }, h("p", { class: "modal-text" }, t("duel.intro")), players, sourceGroup, countGroup, error);

    let handle = null;
    let starting = false;

    async function start() {
      if (starting) return;
      hideError();
      const plan = resolveDuelPlayers(rows.map((_, i) => readDuelRow(refs.rows[i])), profiles);
      if (!plan.ok) {
        showError(t("duel.error.same"));
        return;
      }
      const source = form.source;
      const count = normalizeCount(form.count);
      if (source === "own") {
        if (handle) handle.close("own");
        openOwnGames({ mode: "duel", names: plan.names, profileIds: plan.profileIds, count });
        return;
      }
      if (source === "game" && !form.gameId) {
        showError(t("duel.error.game"));
        return;
      }
      starting = true;
      setBusy(true);
      try {
        await Classics.load();
      } catch (loadError) {
        logError("[Ludus.home] classics could not be loaded", loadError);
        showError(t("duel.error.load"));
        starting = false;
        setBusy(false);
        return;
      }
      const positions = buildDuelPositions(source, count, form.gameId);
      if (!positions.length) {
        showError(t("duel.error.empty"));
        starting = false;
        setBusy(false);
        return;
      }
      let title = t("duel.title.mix");
      if (source === "game") {
        const meta = Classics.get(form.gameId);
        title = t("duel.title.game", { game: meta && meta.title ? meta.title : form.gameId });
      }
      if (handle) handle.close("start");
      await startSession({ kind: "classic", mode: "duel", title, names: plan.names, profileIds: plan.profileIds, positions });
    }

    let startButtonEl = null;
    function setBusy(busy) {
      if (!startButtonEl) return;
      if (busy) startButtonEl.setAttribute("aria-busy", "true");
      else startButtonEl.removeAttribute("aria-busy");
      startButtonEl.disabled = busy;
    }

    homeState.duelOpen = true;
    handle = ui.modal({
      title: t("duel.title"),
      size: "md",
      body,
      actions: [
        { label: startLabel(), kind: "primary", icon: "swords", onClick: () => { start(); return false; } },
        { label: L().i18n.t("ui.cancel"), kind: "ghost", value: "cancel" },
      ],
      onClose: () => {
        homeState.duelOpen = false;
      },
    });
    if (handle.el && typeof handle.el.querySelector === "function") {
      const buttons = handle.el.querySelectorAll(".modal-actions .btn");
      startButtonEl = buttons && buttons[0] ? buttons[0] : null;
      startLabelEl = startButtonEl ? startButtonEl.querySelector(".btn-label") : null;
    }
    return handle;
  }

  const home = {
    // Router title (an i18n key): "Inicio - Black Pawn".
    title: "home.title",
    mount(container) {
      const doc = getDoc();
      if (!doc || !container || !L().util || !L().ui) return;
      if (homeState.mounted && homeState.container === container) {
        render();
        return;
      }
      homeState.container = container;
      homeState.mounted = true;
      render();
      const refresh = coalesced(() => {
        if (!homeState.mounted) return;
        render();
        if (homeState.visible) loadOffline();
      });
      on("language:changed", () => {
        render();
      }, homeState.offs);
      on("profile:changed", refresh, homeState.offs);
      on("notebook:changed", refresh, homeState.offs);
      on("session:completed", refresh, homeState.offs);
      on("offline:changed", (payload) => {
        const job = payload && payload.job;
        homeState.offline.job = job || null;
        if (job) updateOfflineProgress(job);
        else loadOffline();
      }, homeState.offs);
      if (typeof root.addEventListener === "function") {
        ["online", "offline"].forEach((name) => {
          root.addEventListener(name, updateOfflineSlot);
          homeState.offs.push(() => root.removeEventListener(name, updateOfflineSlot));
        });
      }
      // Works whether or not the router was told to call show()/hide().
      on("screen:changed", (payload) => {
        if (payload && payload.id === "home") home.show();
        else if (payload && payload.prev === "home") home.hide();
      }, homeState.offs);
      const router = L().router;
      if (router && typeof router.current === "function" && router.current() === "home") home.show();
    },
    show() {
      homeState.visible = true;
      if (!homeState.mounted) return;
      render();
      loadDaily(false);
      loadOffline();
    },
    hide() {
      homeState.visible = false;
    },
    render,
    startDaily,
    startHero,
    openDuelSetup,
    // Pure helpers (also used by the tests).
    helpers: { localDateKey, greetingPart, resolveDuelPlayers, buildDuelPositions, normalizeCount, DUEL_COUNTS, tCount, quotedText },
    TEXT,
    destroy() {
      homeState.offs.forEach((off) => off());
      homeState.offs = [];
      homeState.mounted = false;
    },
  };

  return {
    landing,
    home,
    // Pure helpers, exported for the tests.
    localDateKey,
    greetingPart,
    resolveDuelPlayers,
    buildDuelPositions,
    normalizeCount,
    DUEL_COUNTS: DUEL_COUNTS.slice(),
    EXAMPLE,
    FIRST_POSITIONS,
    exampleScore,
    TEXT,
    _state: { home: homeState, landing: landingState },
  };
});
