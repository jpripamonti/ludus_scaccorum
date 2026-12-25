// Screen "museum" (History): the story of chess and a small school of concepts, in four tabs.
//   Timeline       the milestones of Ludus.Facts.timeline() grouped by era, each one expandable to the
//                  curiosities of its time and its source; jump to an era or to a year
//   Curiosities    the facts of Ludus.Facts by category, with search, "show more" and "surprise me"
//   Chess school   the lessons of Ludus.Concepts as an index of titles: one opens at a time, with its example on
//                  a board, exercises to play (the best move is only told on request or once they were
//                  started) and more practice (the cards of that theme in the notebook, or
//                  the classic games of that theme)
//   Reading room   Ludus.Reader.createCarousel in a calm, full-width view: it never advances before
//                  the reading time, with previous / next / pause
// Contract: docs/ARCHITECTURE.md sections 12, 15 and 20; styles in css/museum.css (prefix .museum-).
//
//   Ludus.Screens.museum.mount(el)    el = #screen-museum. Idempotent and cheap (the data is local).
//   Ludus.Screens.museum.show(params) params.tab = timeline | curiosities | school | room. The hash
//                                     "#/museum/<tab>" does the same (cold start and hashchange).
//   Ludus.Screens.museum.onSub(sub)   Back / Forward landed on an entry of this screen: sub = { tab } or null (the timeline). Every tab a
//                                     person moves to is an entry (Ludus.router.pushSub); app.js passes the router's onSub on.
//   Ludus.Screens.museum.hide()       stops the reading room (its timers) and the observers.
//   Ludus.Screens.museum.render()     repaints from the current state (also on language:changed).
//   Ludus.Screens.museum.titleKey     "museum.title", the i18n key of document.title.
//
// Nothing is stored (no "seen" state, no bookmarks): everything on this screen is reading. Built with
// Ludus.util.h only; a missing module (Facts, Concepts, Insights, Reader, the kit) removes the part that
// needs it and never breaks the rest. Pure helpers are exported under `helpers` for
// scripts/tests/museum-ui.test.js.
(function (root, factory) {
  const api = factory(root);
  root.Ludus = root.Ludus || {};
  root.Ludus.Screens = root.Ludus.Screens || {};
  root.Ludus.Screens.museum = api;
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
    try {
      return i18n && typeof i18n.lang === "function" && i18n.lang() === "en" ? "en" : "es";
    } catch (error) {
      return "es";
    }
  }

  function icon(name, options) {
    const ui = L().ui;
    return ui && typeof ui.icon === "function" ? ui.icon(name, options) : null;
  }

  function logError(...args) {
    if (root.console && typeof root.console.error === "function") root.console.error(...args);
  }

  // The singular form lives under "<key>.one" (both languages use one rule: exactly 1 is singular, 0 and the rest are plural).
  function tCount(key, n, params) {
    const i18n = L().i18n;
    const singular = n === 1 && i18n && typeof i18n.has === "function" && i18n.has(`${key}.one`);
    return t(singular ? `${key}.one` : key, Object.assign({ n }, params || {}));
  }

  // ---------- Text ----------

  const TEXT = {
    es: {
      "museum.title": "Historia",
      "museum.heading": "Historia y curiosidades",
      "museum.tabs": "Secciones de Historia",
      "museum.tab.timeline": "Línea de tiempo",
      "museum.tab.curiosities": "Curiosidades",
      "museum.tab.school": "Escuela de ajedrez",
      "museum.tab.room": "Sala de lectura",
      "museum.unavailable": "Esta sección no está disponible en este momento.",

      "museum.timeline.lead": "Los hitos del ajedrez, del chaturanga a los campeones de hoy.",
      "museum.timeline.eras": "Épocas",
      "museum.timeline.year": "Ir al año",
      "museum.timeline.year.hint": "Entre {from} y {to}",
      "museum.timeline.year.go": "Ir",
      "museum.timeline.year.invalid": "Escribí un año entre {from} y {to}.",
      "museum.timeline.year.found": "Año {year}: te llevamos a «{title}» ({at}).",
      "museum.timeline.milestones": "{n} hitos",
      "museum.timeline.milestones.one": "1 hito",
      "museum.timeline.more": "Más de esta época",
      "museum.timeline.more.n": "Más de esta época ({n})",
      "museum.timeline.less": "Ocultar",
      "museum.timeline.related": "Curiosidades de esta época",
      "museum.timeline.source": "Fuente",
      "museum.era.e0": "Orígenes",
      "museum.era.e1": "Edad Media",
      "museum.era.e2": "Nace el ajedrez moderno",
      "museum.era.e3": "La era romántica",
      "museum.era.e4": "Los primeros campeones del mundo",
      "museum.era.e5": "La FIDE y la Guerra Fría",
      "museum.era.e6": "Humanos contra máquinas",
      "museum.era.e7": "La era digital",
      "museum.era.range": "{from}–{to}",
      "museum.era.before": "Antes de {to}",
      "museum.era.from": "Desde {from}",

      "museum.facts.lead": "Datos del juego y de su historia, cada uno con su fuente.",
      "museum.facts.search": "Buscar curiosidades",
      "museum.facts.search.placeholder": "Por ejemplo: Fischer, reloj, dama",
      "museum.facts.search.clear": "Borrar la búsqueda",
      "museum.facts.categories": "Categorías",
      "museum.facts.all": "Todas",
      "museum.facts.surprise": "Sorprendeme",
      "museum.facts.another": "Otra sorpresa",
      "museum.facts.surprise.title": "Una curiosidad para vos",
      "museum.facts.surprise.close": "Cerrar",
      "museum.facts.count": "{shown} de {total} curiosidades",
      "museum.facts.count.one": "1 curiosidad",
      "museum.facts.more": "Mostrar más",
      "museum.facts.more.n": "Mostrar más ({n} restantes)",
      "museum.facts.more.n.one": "Mostrar más (1 restante)",
      "museum.facts.empty.title": "No encontramos curiosidades",
      "museum.facts.empty.body": "Probá con otra palabra o elegí otra categoría.",
      "museum.facts.empty.clear": "Ver todas",
      "museum.facts.list": "Curiosidades",

      "museum.school.lead": "Lecciones cortas con ejercicios en el tablero. Abrí la que quieras.",
      "museum.school.find.w": "Juegan las blancas: ¿qué jugada muestra la idea?",
      "museum.school.find.b": "Juegan las negras: ¿qué jugada muestra la idea?",
      "museum.school.solve": "Resolver {n} ejercicios",
      "museum.school.reveal": "Ver la jugada",
      "museum.school.lesson": "Lección: {name}",
      "museum.school.group.tactics": "Táctica",
      "museum.school.group.endgames": "Finales",
      "museum.school.group.strategy": "Estrategia",
      "museum.school.related": "Temas relacionados: {names}",
      "museum.school.yours": "En tu cuaderno hay {n} posiciones con el tema «{name}».",
      "museum.school.yours.one": "En tu cuaderno hay 1 posición con el tema «{name}».",
      "museum.school.practice": "Practicar {n} posiciones tuyas",
      "museum.school.practice.one": "Practicar 1 posición tuya",
      "museum.school.session": "Práctica: {name}",
      "museum.school.startError": "No se pudo empezar la práctica. Probá de nuevo.",
      "museum.school.games": "Partidas clásicas con el tema «{name}»",
      "museum.school.best": "Jugada de ejemplo: {san}",
      "museum.school.board": "Ejemplo de {title}",
      "museum.school.count": "{n} lecciones",
      "museum.school.count.one": "1 lección",

      "museum.room.lead": "Un lugar tranquilo donde podés leer a tu ritmo.",
      "museum.room.topic": "Tema de lectura",
      "museum.room.counter": "Dato {n} de {total}",
      "museum.room.hint": "El dato cambia solo cuando pasó el tiempo de leerlo. Si lo tocás o le pasás el cursor, espera.",
      "museum.room.empty": "No hay datos para leer en esta categoría.",
    },
    en: {
      "museum.title": "History",
      "museum.heading": "History and curiosities",
      "museum.tabs": "History sections",
      "museum.tab.timeline": "Timeline",
      "museum.tab.curiosities": "Curiosities",
      "museum.tab.school": "Chess school",
      "museum.tab.room": "Reading room",
      "museum.unavailable": "This section is not available right now.",

      "museum.timeline.lead": "The milestones of chess, from chaturanga to today's champions.",
      "museum.timeline.eras": "Eras",
      "museum.timeline.year": "Go to year",
      "museum.timeline.year.hint": "Between {from} and {to}",
      "museum.timeline.year.go": "Go",
      "museum.timeline.year.invalid": "Type a year between {from} and {to}.",
      "museum.timeline.year.found": "Year {year}: taking you to “{title}” ({at}).",
      "museum.timeline.milestones": "{n} milestones",
      "museum.timeline.milestones.one": "1 milestone",
      "museum.timeline.more": "More from this era",
      "museum.timeline.more.n": "More from this era ({n})",
      "museum.timeline.less": "Hide",
      "museum.timeline.related": "Curiosities from this era",
      "museum.timeline.source": "Source",
      "museum.era.e0": "Origins",
      "museum.era.e1": "The Middle Ages",
      "museum.era.e2": "Modern chess takes shape",
      "museum.era.e3": "The romantic era",
      "museum.era.e4": "The first world champions",
      "museum.era.e5": "FIDE and the Cold War",
      "museum.era.e6": "Humans against machines",
      "museum.era.e7": "The digital age",
      "museum.era.range": "{from}–{to}",
      "museum.era.before": "Before {to}",
      "museum.era.from": "From {from}",

      "museum.facts.lead": "Facts about the game and its history, each one with its source.",
      "museum.facts.search": "Search curiosities",
      "museum.facts.search.placeholder": "For example: Fischer, clock, queen",
      "museum.facts.search.clear": "Clear the search",
      "museum.facts.categories": "Categories",
      "museum.facts.all": "All",
      "museum.facts.surprise": "Surprise me",
      "museum.facts.another": "Another surprise",
      "museum.facts.surprise.title": "A curiosity for you",
      "museum.facts.surprise.close": "Close",
      "museum.facts.count": "{shown} of {total} curiosities",
      "museum.facts.count.one": "1 curiosity",
      "museum.facts.more": "Show more",
      "museum.facts.more.n": "Show more ({n} left)",
      "museum.facts.more.n.one": "Show more (1 left)",
      "museum.facts.empty.title": "No curiosities found",
      "museum.facts.empty.body": "Try another word or pick another category.",
      "museum.facts.empty.clear": "Show all",
      "museum.facts.list": "Curiosities",

      "museum.school.lead": "Short lessons with exercises on the board. Open any of them.",
      "museum.school.find.w": "White to move: which move shows the idea?",
      "museum.school.find.b": "Black to move: which move shows the idea?",
      "museum.school.solve": "Solve {n} exercises",
      "museum.school.reveal": "Show the move",
      "museum.school.lesson": "Lesson: {name}",
      "museum.school.group.tactics": "Tactics",
      "museum.school.group.endgames": "Endgames",
      "museum.school.group.strategy": "Strategy",
      "museum.school.related": "Related themes: {names}",
      "museum.school.yours": "Your notebook has {n} positions with the theme “{name}”.",
      "museum.school.yours.one": "Your notebook has 1 position with the theme “{name}”.",
      "museum.school.practice": "Practice {n} positions of yours",
      "museum.school.practice.one": "Practice 1 position of yours",
      "museum.school.session": "Practice: {name}",
      "museum.school.startError": "The practice could not start. Try again.",
      "museum.school.games": "Classic games with the theme “{name}”",
      "museum.school.best": "Example move: {san}",
      "museum.school.board": "Example of {title}",
      "museum.school.count": "{n} lessons",
      "museum.school.count.one": "1 lesson",

      "museum.room.lead": "A quiet place to read at your own pace.",
      "museum.room.topic": "Reading topic",
      "museum.room.counter": "Fact {n} of {total}",
      "museum.room.hint": "The fact changes by itself once there was time to read it. Touch it or hover over it and it waits.",
      "museum.room.empty": "There are no facts to read in this category.",
    },
  };

  function registerText() {
    const i18n = L().i18n;
    if (i18n && typeof i18n.register === "function") i18n.register(TEXT);
  }
  registerText();

  // ---------- Pure helpers ----------

  const TABS = ["timeline", "curiosities", "school", "room"];
  const TAB_ICONS = { timeline: "history", curiosities: "lightbulb", school: "columns", room: "book" };
  const PAGE_SIZE = 24;
  const SEEN_LIMIT = 24;

  function cleanTab(value) {
    return TABS.includes(value) ? value : "timeline";
  }

  // "#/museum/school" -> "school"; "#/museum" and anything else -> null.
  function parseMuseumHash(hash) {
    const match = /^#\/museum\/([a-z]+)\/?$/.exec(String(hash || ""));
    return match && TABS.includes(match[1]) ? match[1] : null;
  }

  function isMuseumHash(hash) {
    return /^#\/museum\/?$/.test(String(hash || ""));
  }

  function buildMuseumHash(tab) {
    return TABS.includes(tab) && tab !== "timeline" ? `#/museum/${tab}` : "#/museum";
  }

  // The eras of the timeline: [from, to] inclusive, `to` null = open ended.
  const ERAS = [
    { id: "e0", from: null, to: 999 },
    { id: "e1", from: 1000, to: 1474 },
    { id: "e2", from: 1475, to: 1799 },
    { id: "e3", from: 1800, to: 1885 },
    { id: "e4", from: 1886, to: 1947 },
    { id: "e5", from: 1948, to: 1989 },
    { id: "e6", from: 1990, to: 2005 },
    { id: "e7", from: 2006, to: null },
  ];

  function eraOfYear(year) {
    const y = Number(year);
    if (!Number.isFinite(y)) return ERAS[0].id;
    const era = ERAS.find((entry) => (entry.from === null || y >= entry.from) && (entry.to === null || y <= entry.to));
    return era ? era.id : ERAS[ERAS.length - 1].id;
  }

  // Timeline items grouped by era, in order; an era without milestones is left out.
  // -> [{ id, from, to, items: [item] }] with from / to the years of its first and last milestone.
  function groupTimeline(items) {
    const list = Array.isArray(items) ? items.filter((item) => item && Number.isFinite(Number(item.year))) : [];
    const groups = [];
    ERAS.forEach((era) => {
      const inEra = list.filter((item) => eraOfYear(item.year) === era.id);
      if (!inEra.length) return;
      groups.push({ id: era.id, from: era.from, to: era.to, first: inEra[0].year, last: inEra[inEra.length - 1].year, items: inEra });
    });
    return groups;
  }

  // The facts dated inside [from, to) (to = null: no upper limit), oldest first. Undated facts never match.
  function factsBetween(facts, from, to) {
    return (Array.isArray(facts) ? facts : [])
      .filter((fact) => typeof fact.year === "number" && fact.year >= from && (to === null || to === undefined || fact.year < to))
      .sort((a, b) => a.year - b.year || String(a.id).localeCompare(String(b.id)));
  }

  // Map of timeline item id -> the facts of its time (up to the next milestone).
  function relatedByItem(items, facts) {
    const map = new Map();
    const list = Array.isArray(items) ? items : [];
    list.forEach((item, index) => {
      const next = list[index + 1];
      map.set(item.id, factsBetween(facts, item.year, next ? next.year : null));
    });
    return map;
  }

  // The milestone a typed year leads to: the first one at or after it, or the last one when it is later
  // than every milestone. null for something that is not a year.
  function findYearTarget(items, value) {
    const list = Array.isArray(items) ? items : [];
    if (!list.length) return null;
    const text = String(value === undefined || value === null ? "" : value).trim();
    if (!/^-?\d{1,4}$/.test(text)) return null;
    const year = Number(text);
    const index = list.findIndex((item) => item.year >= year);
    return index < 0 ? list.length - 1 : index;
  }

  function normalizeText(value) {
    let text = value === undefined || value === null ? "" : String(value);
    try {
      text = text.normalize("NFD");
    } catch (error) {
      // compare as it is
    }
    return text.replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }

  // What a person reads of a move: the SAN through the notation setting (Ludus.chess.localizeSan) and the moves quoted in a fact or a
  // milestone re-spelled by the data module (Ludus.Classics.localizeQuotedMoves); both unchanged without their helper (QA CNT-006).
  function shownSan(san) {
    const chess = L().chess;
    if (!san || !chess || typeof chess.localizeSan !== "function") return san;
    try {
      return chess.localizeSan(san, lang());
    } catch (error) {
      return san;
    }
  }

  // The same move for a screen reader ("caballo a c7, jaque"): "Cc7+" would be read letter by letter (QA A11Y-016).
  function spokenMove(san) {
    const chess = L().chess;
    if (!san || !chess || typeof chess.spokenSan !== "function") return san;
    try {
      return chess.spokenSan(san, lang());
    } catch (error) {
      return san;
    }
  }

  function quotedText(text, language) {
    const Classics = L().Classics;
    if (!text || !Classics || typeof Classics.localizeQuotedMoves !== "function") return text;
    try {
      return Classics.localizeQuotedMoves(text, language === "en" ? "en" : "es");
    } catch (error) {
      return text;
    }
  }

  function factText(fact, language) {
    if (!fact || !fact.text) return "";
    return fact.text[language === "en" ? "en" : "es"] || fact.text.es || "";
  }

  // Facts of a category (or "all") whose text, year or category label contain every word of the query.
  function filterFacts(facts, options, language) {
    const opts = options && typeof options === "object" ? options : {};
    const category = opts.category && opts.category !== "all" ? opts.category : null;
    const words = normalizeText(opts.query).split(" ").filter(Boolean);
    const labelOf = typeof opts.categoryLabel === "function" ? opts.categoryLabel : () => "";
    return (Array.isArray(facts) ? facts : []).filter((fact) => {
      if (category && fact.cat !== category) return false;
      if (!words.length) return true;
      const hay = normalizeText(`${factText(fact, language)} ${fact.year === undefined ? "" : fact.year} ${labelOf(fact.cat)}`);
      return words.every((word) => hay.includes(word));
    });
  }

  // A random fact that has not been shown lately; when everything has, the oldest seen one comes back
  // (never the very last one, so the same fact does not show twice in a row).
  function pickSurprise(facts, seenIds, random) {
    const list = Array.isArray(facts) ? facts : [];
    if (!list.length) return null;
    const seen = Array.isArray(seenIds) ? seenIds : [];
    const rnd = typeof random === "function" ? random : Math.random;
    let pool = list.filter((fact) => !seen.includes(fact.id));
    if (!pool.length) {
      const last = seen[seen.length - 1];
      pool = list.length > 1 ? list.filter((fact) => fact.id !== last) : list;
    }
    const value = Number(rnd());
    const index = Number.isFinite(value) ? Math.max(0, Math.min(pool.length - 1, Math.floor(value * pool.length))) : 0;
    return pool[index];
  }

  function rememberSeen(seenIds, id) {
    const seen = (Array.isArray(seenIds) ? seenIds : []).filter((entry) => entry !== id);
    seen.push(id);
    return seen.slice(-SEEN_LIMIT);
  }

  // The groups of the school's index, and the theme of the classic games (Ludus.Classics.THEMES) nearest to each lesson.
  const SCHOOL_GROUPS = ["tactics", "endgames", "strategy"];
  const LESSONS = {
    fork: { group: "tactics", theme: "tactics" },
    pin: { group: "tactics", theme: "tactics" },
    skewer: { group: "tactics", theme: "tactics" },
    discovered_attack: { group: "tactics", theme: "tactics" },
    back_rank_mate: { group: "tactics", theme: "mating-net" },
    hanging_piece: { group: "tactics", theme: "tactics" },
    remove_defender: { group: "tactics", theme: "tactics" },
    queen_mate: { group: "endgames", theme: "endgame-technique" },
    rook_mate: { group: "endgames", theme: "endgame-technique" },
    zugzwang: { group: "endgames", theme: "zugzwang" },
    opposition: { group: "endgames", theme: "endgame-technique" },
    passed_pawn: { group: "endgames", theme: "endgame-technique" },
    open_file: { group: "strategy", theme: "positional" },
    outpost: { group: "strategy", theme: "positional" },
    development_center: { group: "strategy", theme: "development" },
    king_safety: { group: "strategy", theme: "attack" },
    trade_when_ahead: { group: "strategy", theme: "endgame-technique" },
  };

  // The lessons by group, in teaching order; one nobody placed goes with the last group, so none is lost.
  function groupConcepts(list) {
    const groupOf = (concept) => (LESSONS[concept.id] ? LESSONS[concept.id].group : "strategy");
    return SCHOOL_GROUPS
      .map((id) => ({ id, concepts: (Array.isArray(list) ? list : []).filter((concept) => groupOf(concept) === id) }))
      .filter((group) => group.concepts.length > 0);
  }

  // "b5c7" -> { from: "b5", to: "c7" }; anything else -> null.
  function uciSquares(uci) {
    const match = /^([a-h][1-8])([a-h][1-8])[qrbn]?$/.exec(String(uci || ""));
    return match ? { from: match[1], to: match[2] } : null;
  }

  // The example move of a lesson in SAN ("Nc7+"), or null when the position or move do not replay.
  function conceptMoveSan(concept, chessApi) {
    const api = chessApi || L().chess;
    if (!concept || !api || !api.Chess || typeof api.uciToMove !== "function" || typeof api.moveToSan !== "function") return null;
    try {
      const chess = new api.Chess(concept.fen);
      const move = api.uciToMove(concept.bestUci, chess);
      return move ? api.moveToSan(chess, move) : null;
    } catch (error) {
      return null;
    }
  }

  function sideOfFen(fen) {
    return String(fen || "").split(" ")[1] === "b" ? "b" : "w";
  }

  function pickLocalized(value, language) {
    if (!value || typeof value !== "object") return typeof value === "string" ? value : "";
    return value[language === "en" ? "en" : "es"] || value.es || "";
  }

  // ---------- Private icons (the kit has none for "search") ----------

  function searchGlyph() {
    return h("svg:svg", {
      class: "ui-icon ui-icon-search",
      width: 18,
      height: 18,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": 1.75,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      focusable: "false",
      "aria-hidden": "true",
    }, h("svg:circle", { cx: 11, cy: 11, r: 6.5 }), h("svg:path", { d: "M16.5 16.5 21 21" }));
  }

  // ---------- State ----------

  const state = {
    mounted: false,
    container: null,
    visible: false,
    tab: "timeline",
    built: {},
    refs: {},
    panels: {},
    tabButtons: {},
    facts: { category: "all", query: "", shown: PAGE_SIZE },
    surprise: { id: null, seen: [] },
    school: { open: null, shown: new Set() },
    room: { category: "all", controller: null, counter: null },
    timeline: { open: new Set(), observer: null, activeEra: null },
    searchTimer: null,
    offs: [],
    domOffs: [],
    hashOnMount: "",
  };

  // The hidden property and the hidden attribute together (a builder may have written the attribute, and the
  // property alone would not clear it in every DOM).
  function setHidden(el, on) {
    if (!el) return;
    el.hidden = Boolean(on);
    if (on) el.setAttribute("hidden", "");
    else el.removeAttribute("hidden");
  }

  function clear(node) {
    while (node && node.firstChild) node.removeChild(node.firstChild);
  }

  function reducedMotion() {
    const ui = L().ui;
    try {
      return Boolean(ui && typeof ui.reducedMotion === "function" && ui.reducedMotion());
    } catch (error) {
      return false;
    }
  }

  function factsApi() {
    const api = L().Facts;
    return api && typeof api.all === "function" ? api : null;
  }

  function categoryLabel(cat) {
    const Facts = factsApi();
    return Facts && typeof Facts.categoryLabel === "function" ? Facts.categoryLabel(cat, lang()) : String(cat);
  }

  function yearLabel(item) {
    const Facts = factsApi();
    if (Facts && typeof Facts.formatYear === "function") return Facts.formatYear(item, lang());
    return item && typeof item.year === "number" ? String(item.year) : "";
  }

  function unavailable() {
    return h("p", { class: "museum-unavailable" }, icon("info", { size: 16 }), t("museum.unavailable"));
  }

  function scrollTo(el) {
    if (!el || typeof el.scrollIntoView !== "function") return;
    try {
      el.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
    } catch (error) {
      el.scrollIntoView();
    }
  }

  function focusNode(el) {
    if (!el || typeof el.focus !== "function") return;
    if (typeof el.setAttribute === "function" && !el.hasAttribute("tabindex")) el.setAttribute("tabindex", "-1");
    try {
      el.focus({ preventScroll: true });
    } catch (error) {
      // focus is best effort
    }
  }

  // ---------- Small shared builders ----------

  function categoryChip(cat) {
    return h("span", { class: `rd-chip rd-chip--${cat} museum-cat` }, categoryLabel(cat));
  }

  // The tab on show already names the section on screen: its heading is for a screen reader, the eye gets one sentence.
  function panelHead(tab, leadKey) {
    return h("header", { class: "museum-panel-head" },
      h("h2", { class: "sr-only" }, t(`museum.tab.${tab}`)),
      h("p", { class: "museum-lead" }, t(leadKey)));
  }

  // ==========================================================================
  // Timeline
  // ==========================================================================

  function eraTitle(group) {
    return t(`museum.era.${group.id}`);
  }

  function eraRange(group) {
    if (group.from === null) return t("museum.era.before", { to: group.to + 1 });
    if (group.to === null) return t("museum.era.from", { from: group.from });
    return t("museum.era.range", { from: group.from, to: group.to });
  }

  function timelineEvent(item, related, onToggle) {
    const language = lang();
    const id = `museum-ev-${item.id}`;
    const panelId = `${id}-more`;
    const open = state.timeline.open.has(item.id);
    const sourceText = typeof item.source === "string" ? item.source : "";
    const hasMore = related.length > 0 || Boolean(sourceText);
    const panel = hasMore
      ? h("div", { class: "museum-more-panel", id: panelId, hidden: !open },
        related.length
          ? h("div", { class: "museum-related" },
            h("h5", { class: "museum-related-title" }, t("museum.timeline.related")),
            h("ul", { class: "museum-related-list" }, related.map((fact) => h("li", null,
              h("span", { class: "museum-related-year" }, yearLabel(fact)),
              h("span", { class: "museum-related-text" }, quotedText(factText(fact, language), language))))))
          : null,
        sourceText ? h("p", { class: "museum-source" }, h("span", { class: "museum-source-label" }, t("museum.timeline.source")), ` ${sourceText}`) : null)
      : null;
    const button = hasMore
      ? h("button", {
        type: "button",
        class: "btn btn-ghost btn-sm museum-more",
        "aria-expanded": String(open),
        "aria-controls": panelId,
        onclick: () => onToggle(item, button, panel),
      }, h("span", { class: "btn-label" }, open ? t("museum.timeline.less") : (related.length ? t("museum.timeline.more.n", { n: related.length }) : t("museum.timeline.more"))), icon("chevron-down", { size: 16 }))
      : null;
    return h("li", { class: "museum-event", id, "data-year": String(item.year), "data-item": item.id },
      h("span", { class: "museum-node", "aria-hidden": "true" }),
      h("div", { class: "museum-event-year" }, h("span", { class: "museum-year" }, yearLabel(item))),
      h("article", { class: "museum-event-card card", "aria-labelledby": `${id}-title` },
        h("h4", { class: "museum-event-title", id: `${id}-title`, tabindex: "-1" }, pickLocalized(item.title, language)),
        h("p", { class: "museum-event-text" }, quotedText(pickLocalized(item.text, language), language)),
        button,
        panel));
  }

  function toggleEvent(item, button, panel) {
    const open = button.getAttribute("aria-expanded") !== "true";
    if (open) state.timeline.open.add(item.id);
    else state.timeline.open.delete(item.id);
    button.setAttribute("aria-expanded", String(open));
    setHidden(panel, !open);
    const related = panel ? panel.querySelectorAll(".museum-related-list li").length : 0;
    const label = button.querySelector(".btn-label");
    if (label) label.textContent = open ? t("museum.timeline.less") : (related ? t("museum.timeline.more.n", { n: related }) : t("museum.timeline.more"));
    button.classList.toggle("is-open", open);
  }

  function disconnectObserver() {
    const observer = state.timeline.observer;
    if (observer && typeof observer.disconnect === "function") observer.disconnect();
    state.timeline.observer = null;
  }

  function markActiveEra(id) {
    state.timeline.activeEra = id;
    const nav = state.refs.eraNav;
    if (!nav || typeof nav.querySelectorAll !== "function") return;
    Array.from(nav.querySelectorAll("button[data-era]")).forEach((button) => {
      if (button.getAttribute("data-era") === id) button.setAttribute("aria-current", "location");
      else button.removeAttribute("aria-current");
    });
  }

  function observeEras(panel) {
    disconnectObserver();
    const Observer = root.IntersectionObserver;
    if (typeof Observer !== "function" || !panel || typeof panel.querySelectorAll !== "function") return;
    const visible = new Set();
    const order = Array.from(panel.querySelectorAll(".museum-era")).map((el) => el.getAttribute("data-era"));
    try {
      const observer = new Observer((entries) => {
        entries.forEach((entry) => {
          const id = entry.target.getAttribute("data-era");
          if (entry.isIntersecting) visible.add(id);
          else visible.delete(id);
        });
        const first = order.find((id) => visible.has(id));
        if (first) markActiveEra(first);
      }, { rootMargin: "-20% 0px -60% 0px" });
      panel.querySelectorAll(".museum-era").forEach((el) => observer.observe(el));
      state.timeline.observer = observer;
    } catch (error) {
      state.timeline.observer = null;
    }
  }

  function jumpToEra(id) {
    const panel = state.panels.timeline;
    const target = panel && typeof panel.querySelector === "function" ? panel.querySelector(`.museum-era[data-era="${id}"]`) : null;
    if (!target) return;
    scrollTo(target);
    focusNode(target.querySelector(".museum-era-title"));
    markActiveEra(id);
  }

  function jumpToYear(items, value) {
    const status = state.refs.yearStatus;
    const first = items[0] ? items[0].year : 0;
    const last = items.length ? items[items.length - 1].year : 0;
    const index = findYearTarget(items, value);
    if (index === null) {
      if (status) {
        status.textContent = t("museum.timeline.year.invalid", { from: first, to: last });
        status.classList.add("is-error");
      }
      return false;
    }
    const item = items[index];
    const panel = state.panels.timeline;
    const target = panel && typeof panel.querySelector === "function" ? panel.querySelector(`[data-item="${item.id}"]`) : null;
    if (status) {
      status.classList.remove("is-error");
      status.textContent = t("museum.timeline.year.found", { year: String(value).trim(), title: pickLocalized(item.title, lang()), at: yearLabel(item) });
    }
    if (target) {
      scrollTo(target);
      focusNode(target.querySelector(".museum-event-title"));
      target.classList.remove("is-target");
      // Restart the highlight animation (there is none under reduced motion: the system rule stops it).
      void target.offsetWidth;
      target.classList.add("is-target");
    }
    return true;
  }

  function buildTimeline(panel) {
    const Facts = factsApi();
    clear(panel);
    if (!Facts || typeof Facts.timeline !== "function") {
      panel.appendChild(unavailable());
      return;
    }
    const items = Facts.timeline();
    const groups = groupTimeline(items);
    const related = relatedByItem(items, Facts.all());
    const first = items.length ? items[0].year : 0;
    const last = items.length ? items[items.length - 1].year : 0;

    state.refs.eraNav = h("nav", { class: "museum-era-nav", "aria-label": t("museum.timeline.eras") },
      groups.map((group) => h("button", {
        type: "button",
        class: "museum-era-link",
        "data-era": group.id,
        onclick: () => jumpToEra(group.id),
      }, h("span", { class: "museum-era-link-name" }, eraTitle(group)), h("span", { class: "museum-era-link-range" }, eraRange(group)))));

    const yearInput = h("input", {
      type: "text",
      inputmode: "numeric",
      pattern: "[0-9]*",
      id: "museum-year",
      class: "input museum-year-input",
      autocomplete: "off",
      maxlength: 4,
      "aria-describedby": "museum-year-hint museum-year-status",
      placeholder: String(first + Math.round((last - first) / 2)),
    });
    state.refs.yearStatus = h("p", { class: "museum-year-status", id: "museum-year-status", role: "status", "aria-live": "polite" });
    const yearForm = h("form", {
      class: "museum-year-form",
      novalidate: "",
      onsubmit: (event) => {
        if (event && typeof event.preventDefault === "function") event.preventDefault();
        jumpToYear(items, yearInput.value);
      },
    },
    h("div", { class: "field" },
      h("label", { for: "museum-year" }, t("museum.timeline.year")),
      h("div", { class: "museum-year-row" }, yearInput, h("button", { type: "submit", class: "btn btn-secondary" }, h("span", { class: "btn-label" }, t("museum.timeline.year.go")))),
      h("p", { class: "field-hint", id: "museum-year-hint" }, t("museum.timeline.year.hint", { from: first, to: last }))),
    state.refs.yearStatus);

    const side = h("aside", { class: "museum-timeline-side" },
      state.refs.eraNav,
      yearForm);

    const list = h("div", { class: "museum-timeline" },
      groups.map((group) => h("section", { class: "museum-era", "data-era": group.id, "aria-labelledby": `museum-era-${group.id}` },
        h("header", { class: "museum-era-head" },
          h("span", { class: "museum-era-mark", "aria-hidden": "true" }),
          h("p", { class: "museum-era-range" }, eraRange(group)),
          h("h3", { class: "museum-era-title", id: `museum-era-${group.id}`, tabindex: "-1" }, eraTitle(group)),
          h("p", { class: "museum-era-count" }, tCount("museum.timeline.milestones", group.items.length))),
        h("ol", { class: "museum-events" }, group.items.map((item) => timelineEvent(item, related.get(item.id) || [], toggleEvent))))));

    panel.appendChild(panelHead("timeline", "museum.timeline.lead"));
    panel.appendChild(h("div", { class: "museum-timeline-layout" }, side, list));
    observeEras(panel);
    if (groups.length) markActiveEra(state.timeline.activeEra || groups[0].id);
  }

  // ==========================================================================
  // Curiosities
  // ==========================================================================

  function currentFacts() {
    const Facts = factsApi();
    if (!Facts) return [];
    return filterFacts(Facts.all(), { category: state.facts.category, query: state.facts.query, categoryLabel }, lang());
  }

  // The inside of a fact: its category, its year, the text and the source.
  function factParts(fact) {
    const year = yearLabel(fact);
    const source = typeof fact.source === "string" ? fact.source : "";
    return [
      h("div", { class: "museum-fact-meta" }, categoryChip(fact.cat), year ? h("span", { class: "museum-fact-year" }, year) : null),
      h("p", { class: "museum-fact-text", tabindex: "-1" }, quotedText(factText(fact, lang()), lang())),
      source ? h("p", { class: "museum-source" }, h("span", { class: "museum-source-label" }, t("museum.timeline.source")), ` ${source}`) : null,
    ];
  }

  function factCard(fact) {
    return h("li", { class: "museum-fact-item" }, h("article", { class: "museum-fact card" }, ...factParts(fact)));
  }

  function renderFactsList() {
    const refs = state.refs;
    if (!refs.factGrid) return;
    const list = currentFacts();
    const shown = Math.min(state.facts.shown, list.length);
    clear(refs.factGrid);
    list.slice(0, shown).forEach((fact) => refs.factGrid.appendChild(factCard(fact)));
    setHidden(refs.factGrid, list.length === 0);
    // The noun agrees with the total ("1 curiosidad" when a search leaves one, "5 de 5 curiosidades" otherwise).
    refs.factCount.textContent = tCount("museum.facts.count", list.length, { shown, total: list.length });
    setHidden(refs.factEmpty, list.length !== 0);
    const remaining = list.length - shown;
    setHidden(refs.factMore, remaining <= 0);
    if (remaining > 0) {
      refs.factMore.querySelector(".btn-label").textContent = tCount("museum.facts.more.n", remaining);
    }
    Array.from(refs.factCats.querySelectorAll("button")).forEach((button) => {
      button.setAttribute("aria-pressed", String(button.getAttribute("data-cat") === state.facts.category));
    });
    setHidden(refs.factClear, !state.facts.query);
  }

  function showSurprise() {
    const Facts = factsApi();
    const refs = state.refs;
    if (!Facts || !refs.surprise) return;
    const pool = filterFacts(Facts.all(), { category: state.facts.category, query: "", categoryLabel }, lang());
    const fact = pickSurprise(pool.length ? pool : Facts.all(), state.surprise.seen);
    if (!fact) return;
    state.surprise.id = fact.id;
    state.surprise.seen = rememberSeen(state.surprise.seen, fact.id);
    paintSurprise();
    refs.surpriseButton.querySelector(".btn-label").textContent = t("museum.facts.another");
    const box = refs.surprise;
    if (!reducedMotion() && typeof box.scrollIntoView === "function") {
      try {
        const rect = box.getBoundingClientRect();
        const outside = rect.top < 72 || rect.bottom > (root.innerHeight || 800);
        if (outside) box.scrollIntoView({ behavior: "smooth", block: "center" });
      } catch (error) {
        // the card is shown anyway
      }
    }
  }

  function paintSurprise() {
    const Facts = factsApi();
    const box = state.refs.surprise;
    if (!box) return;
    clear(box);
    const fact = state.surprise.id && Facts ? Facts.get(state.surprise.id) : null;
    setHidden(box, !fact);
    if (!fact) return;
    box.appendChild(h("div", { class: "museum-surprise-inner card card-accent" },
      h("div", { class: "museum-surprise-head" },
        h("p", { class: "t-eyebrow" }, icon("sparkles", { size: 14 }), t("museum.facts.surprise.title")),
        h("button", {
          type: "button",
          class: "btn btn-ghost btn-sm",
          onclick: () => {
            state.surprise.id = null;
            paintSurprise();
            state.refs.surpriseButton.querySelector(".btn-label").textContent = t("museum.facts.surprise");
            focusNode(state.refs.surpriseButton);
          },
        }, icon("x", { size: 14 }), h("span", { class: "btn-label" }, t("museum.facts.surprise.close")))),
      h("div", { class: "museum-fact is-featured" }, ...factParts(fact))));
  }

  function buildCuriosities(panel) {
    const Facts = factsApi();
    clear(panel);
    if (!Facts) {
      panel.appendChild(unavailable());
      return;
    }
    const refs = state.refs;
    const scheduleSearch = (flush) => {
      if (state.searchTimer && typeof root.clearTimeout === "function") root.clearTimeout(state.searchTimer);
      state.searchTimer = null;
      const run = () => {
        state.searchTimer = null;
        state.facts.shown = PAGE_SIZE;
        renderFactsList();
      };
      if (flush || typeof root.setTimeout !== "function") run();
      else state.searchTimer = root.setTimeout(run, 110);
    };

    refs.factSearch = h("input", {
      id: "museum-search",
      class: "input museum-search-input",
      type: "search",
      autocomplete: "off",
      spellcheck: "false",
      maxlength: 60,
      placeholder: t("museum.facts.search.placeholder"),
      oninput: (event) => {
        state.facts.query = event.target.value;
        if (refs.factClear) setHidden(refs.factClear, !state.facts.query);
        scheduleSearch(false);
      },
    });
    refs.factSearch.value = state.facts.query;
    refs.factClear = h("button", {
      type: "button",
      class: "museum-search-clear",
      "aria-label": t("museum.facts.search.clear"),
      hidden: !state.facts.query,
      onclick: () => {
        state.facts.query = "";
        refs.factSearch.value = "";
        scheduleSearch(true);
        refs.factSearch.focus();
      },
    }, icon("x", { size: 16 }));

    const total = Facts.all().length;
    const chips = [{ id: "all", label: t("museum.facts.all"), count: total }].concat(Facts.categories().map((entry) => ({ id: entry.id, label: pickLocalized(entry.label, lang()), count: entry.count })));
    refs.factCats = h("div", { class: "museum-pills museum-pills-row", role: "group", "aria-label": t("museum.facts.categories") },
      chips.map((entry) => h("button", {
        type: "button",
        class: "chip museum-pill",
        "data-cat": entry.id,
        "aria-pressed": String(entry.id === state.facts.category),
        onclick: () => {
          state.facts.category = entry.id;
          state.facts.shown = PAGE_SIZE;
          renderFactsList();
        },
      }, entry.label, h("span", { class: "museum-pill-count" }, String(entry.count)))));

    refs.surpriseButton = h("button", {
      type: "button",
      class: "btn btn-secondary museum-surprise-btn",
      "data-fkey": "surprise",
      onclick: showSurprise,
    }, icon("sparkles", { size: 18 }), h("span", { class: "btn-label" }, state.surprise.id ? t("museum.facts.another") : t("museum.facts.surprise")));
    refs.surprise = h("div", { class: "museum-surprise", role: "region", "aria-live": "polite", "aria-label": t("museum.facts.surprise.title"), hidden: true });
    refs.factCount = h("p", { class: "museum-count", role: "status", "aria-live": "polite" });
    refs.factGrid = h("ul", { class: "museum-facts", role: "list", "aria-label": t("museum.facts.list") });
    refs.factMore = h("button", {
      type: "button",
      class: "btn btn-secondary museum-more-facts",
      onclick: () => {
        const before = state.facts.shown;
        state.facts.shown += PAGE_SIZE;
        renderFactsList();
        const cards = refs.factGrid.querySelectorAll(".museum-fact-item");
        const firstNew = cards[before];
        if (firstNew) focusNode(firstNew.querySelector(".museum-fact-text"));
      },
    }, h("span", { class: "btn-label" }));
    refs.factEmpty = h("div", { class: "museum-empty", hidden: true },
      L().ui && L().ui.emptyState
        ? L().ui.emptyState({
          icon: "lightbulb",
          title: t("museum.facts.empty.title"),
          body: t("museum.facts.empty.body"),
          action: {
            label: t("museum.facts.empty.clear"),
            kind: "secondary",
            onClick: () => {
              state.facts.query = "";
              state.facts.category = "all";
              refs.factSearch.value = "";
              state.facts.shown = PAGE_SIZE;
              renderFactsList();
            },
          },
        })
        : h("p", null, t("museum.facts.empty.title")));

    panel.appendChild(panelHead("curiosities", "museum.facts.lead"));
    panel.appendChild(h("div", { class: "museum-toolbar" },
      h("div", { class: "field museum-field-search" },
        h("label", { for: "museum-search" }, t("museum.facts.search")),
        h("div", { class: "museum-search" }, searchGlyph(), refs.factSearch, refs.factClear)),
      refs.surpriseButton));
    panel.appendChild(refs.factCats);
    panel.appendChild(refs.surprise);
    panel.appendChild(refs.factCount);
    panel.appendChild(refs.factGrid);
    panel.appendChild(refs.factEmpty);
    panel.appendChild(h("div", { class: "museum-more-row" }, refs.factMore));
    paintSurprise();
    renderFactsList();
  }

  // ==========================================================================
  // Chess school
  // ==========================================================================

  function tagName(tag) {
    const Insights = L().Insights;
    return Insights && typeof Insights.tagLabelKey === "function" ? t(Insights.tagLabelKey(tag)) : String(tag);
  }

  // "Jugada de ejemplo: Cc7+" ("Example move: Nc7+") with the move in nodes of its own: what is drawn goes through the notation setting (localizeSan), what a
  // screen reader says through the spoken form (spokenSan), and the drawn one is hidden from the reader so it is not said twice.
  function moveLine(key, san) {
    const mark = "\u0001";
    const parts = t(key, { san: mark }).split(mark);
    return h("span", { class: "museum-concept-move-text" },
      parts[0],
      h("span", { "aria-hidden": "true" }, shownSan(san)),
      // A space before the spoken form keeps copied text readable ("Cc7+ caballo a c7, jaque").
      " ",
      h("span", { class: "sr-only" }, spokenMove(san)),
      parts[1] || "");
  }

  // ----- solving a lesson: the example first, then its exercises -----

  function lessonPositions(concept) {
    return [concept].concat(concept.exercises || []).map((item, i) => ({
      id: `school:${concept.id}:${i}`,
      fen: item.fen,
      source: "notebook", // a missed one goes to the notebook, like a missed review
      lesson: concept.id,
      meta: { sideToMove: sideOfFen(item.fen) },
    }));
  }

  function canSolve() {
    return Boolean(L().game && typeof L().game.startSession === "function");
  }

  // The move is told when the person asks for it or once they have started the exercises (or when there is nothing to play them with).
  function isShown(concept) {
    return state.school.shown.has(concept.id) || !canSolve();
  }

  async function startLesson(concept, button) {
    if (button.getAttribute("aria-busy") === "true") return;
    button.setAttribute("aria-busy", "true");
    try {
      await L().game.startSession({ kind: "review", title: t("museum.school.lesson", { name: pickLocalized(concept.title, lang()) }), mode: "solo", positions: lessonPositions(concept) });
      state.school.shown.add(concept.id);
      paintLesson(concept);
    } catch (error) {
      logError("[Ludus.museum] the lesson could not start", error);
      if (L().ui && typeof L().ui.toast === "function") L().ui.toast(t("museum.school.startError"), { kind: "error" });
    } finally {
      button.removeAttribute("aria-busy");
    }
  }

  // What changes in an open lesson when its move is told: the arrow, the move, the sentence that explains it and the buttons.
  function paintLesson(concept) {
    const refs = state.refs.lessons && state.refs.lessons.get(concept.id);
    if (!refs) return;
    const ui = L().ui;
    const language = lang();
    const shown = isShown(concept);
    const side = sideOfFen(concept.fen);
    const squares = shown ? uciSquares(concept.bestUci) : null;
    const san = shown ? conceptMoveSan(concept) : null;
    clear(refs.board);
    if (ui && ui.miniBoard) {
      refs.board.appendChild(ui.miniBoard(concept.fen, {
        size: 280,
        orientation: side,
        coords: true,
        label: t("museum.school.board", { title: pickLocalized(concept.title, language) }),
        highlight: squares ? [{ square: squares.from, kind: "best" }] : [],
        arrows: squares ? [{ from: squares.from, to: squares.to, color: "best" }] : [],
      }));
    }
    if (san) refs.board.appendChild(h("p", { class: "museum-concept-move", tabindex: "-1" }, icon("target", { size: 14 }), moveLine("museum.school.best", san)));
    const parts = L().Concepts.parts(concept.id, language);
    refs.text.textContent = shown ? pickLocalized(concept.body, language) : parts.idea;
    clear(refs.solve);
    if (!shown) refs.solve.appendChild(h("p", { class: "museum-concept-find" }, t(`museum.school.find.${side}`)));
    if (canSolve()) {
      const button = h("button", { type: "button", class: "btn btn-primary museum-solve", onclick: () => startLesson(concept, button) },
        icon("play", { size: 18 }), h("span", { class: "btn-label" }, t("museum.school.solve", { n: lessonPositions(concept).length })));
      refs.solve.appendChild(button);
    }
    if (!shown) {
      refs.solve.appendChild(h("button", {
        type: "button",
        class: "btn btn-ghost museum-reveal",
        onclick: () => {
          state.school.shown.add(concept.id);
          paintLesson(concept);
          // The button that had the focus is gone: the move it told takes it.
          const move = refs.board.querySelector(".museum-concept-move");
          if (move && typeof move.focus === "function") move.focus({ preventScroll: true });
        },
      }, icon("eye", { size: 18 }), h("span", { class: "btn-label" }, t("museum.school.reveal"))));
    }
  }

  // ----- practicing a lesson -----

  // The person's cards with the theme of the lesson (its first tag). Empty without a notebook.
  function cardsOf(tag) {
    const Profile = L().Profile;
    try {
      return Profile.notebook.list().filter((card) => Array.isArray(card.tags) && card.tags.includes(tag));
    } catch (error) {
      return [];
    }
  }

  function notebookHelpers() {
    const notebook = (L().Screens || {}).notebook;
    const helpers = notebook && notebook.helpers;
    return helpers && typeof helpers.pickReviewCards === "function" && typeof helpers.positionFromCard === "function" ? helpers : null;
  }

  async function startPractice(cards, tag, button) {
    if (button.getAttribute("aria-busy") === "true") return;
    button.setAttribute("aria-busy", "true");
    try {
      const helpers = notebookHelpers();
      const positions = cards.map((card) => helpers.positionFromCard(card, { chess: L().chess }));
      await L().game.startSession({ kind: "review", title: t("museum.school.session", { name: tagName(tag) }), mode: "solo", positions });
    } catch (error) {
      logError("[Ludus.museum] the practice could not start", error);
      if (L().ui && typeof L().ui.toast === "function") L().ui.toast(t("museum.school.startError"), { kind: "error" });
    } finally {
      button.removeAttribute("aria-busy");
    }
  }

  // The end of the open lesson: a session with the person's own positions of that theme, or the classic games of the theme.
  function practiceParts(concept) {
    const tag = Array.isArray(concept.tags) ? concept.tags[0] : null;
    const helpers = notebookHelpers();
    const mine = tag && helpers ? cardsOf(tag) : [];
    const picked = mine.length ? helpers.pickReviewCards(mine, { mode: "tag", tag, size: 10 }) : [];
    if (picked.length) {
      const button = h("button", { type: "button", class: "btn btn-secondary museum-practice", onclick: () => startPractice(picked, tag, button) },
        icon("play", { size: 18 }), h("span", { class: "btn-label" }, tCount("museum.school.practice", picked.length)));
      return [h("p", { class: "museum-concept-note" }, tCount("museum.school.yours", mine.length, { name: tagName(tag) })), button];
    }
    const Classics = L().Classics;
    const theme = LESSONS[concept.id] && LESSONS[concept.id].theme;
    if (!theme || !Classics || typeof Classics.themeLabel !== "function") return [];
    return [h("button", {
      type: "button",
      class: "btn btn-secondary museum-practice-games",
      onclick: () => {
        const router = L().router;
        if (router && typeof router.show === "function") router.show("classics", { theme });
      },
    }, icon("columns", { size: 18 }), h("span", { class: "btn-label" }, t("museum.school.games", { name: Classics.themeLabel(theme) })))];
  }

  function paintPractice() {
    const Concepts = L().Concepts;
    const lesson = state.refs.lessons && state.refs.lessons.get(state.school.open);
    if (!lesson || !Concepts) return;
    clear(lesson.practice);
    practiceParts(Concepts.get(state.school.open)).forEach((node) => lesson.practice.appendChild(node));
  }

  // ----- the index: one lesson open at a time -----

  function toggleLesson(id) {
    const before = state.school.open;
    state.school.open = before === id ? null : id;
    state.refs.lessons.forEach((lesson, key) => {
      const open = key === state.school.open;
      lesson.button.setAttribute("aria-expanded", String(open));
      setHidden(lesson.panel, !open);
    });
    paintPractice();
    // The lesson that closed above took its height with it: the one that opened comes back into view.
    const item = state.refs.lessons.get(id).item;
    if (before && state.school.open && typeof item.getBoundingClientRect === "function" && item.getBoundingClientRect().top < 72) scrollTo(item);
  }

  function conceptCard(concept) {
    const ui = L().ui;
    const language = lang();
    const title = pickLocalized(concept.title, language);
    const side = sideOfFen(concept.fen);
    const canDraw = Boolean(ui && ui.miniBoard);
    const board = h("div", { class: "museum-concept-board" });
    const text = h("p", { class: "museum-concept-text" });
    const solve = h("div", { class: "museum-concept-practice" });
    const related = (Array.isArray(concept.tags) ? concept.tags : []).slice(1);
    const id = `museum-concept-${concept.id}`;
    const open = state.school.open === concept.id;
    const practice = h("div", { class: "museum-concept-practice" });
    const button = h("button", {
      type: "button",
      class: "museum-concept-toggle",
      "aria-expanded": String(open),
      "aria-controls": `${id}-panel`,
      onclick: () => toggleLesson(concept.id),
    },
    canDraw ? h("span", { class: "museum-concept-thumb", "aria-hidden": "true" }, ui.miniBoard(concept.fen, { size: 56, orientation: side })) : null,
    h("span", { class: "museum-concept-title" }, title),
    icon("chevron-down", { size: 20 }));
    const panel = h("div", { class: "museum-concept-panel", id: `${id}-panel`, hidden: !open },
      board,
      h("div", { class: "museum-concept-body" },
        text,
        solve,
        related.length ? h("p", { class: "museum-concept-note" }, t("museum.school.related", { names: related.map(tagName).join(", ") })) : null,
        practice));
    const item = h("li", { class: "museum-concept", "data-concept": concept.id },
      h("h4", { class: "museum-concept-heading" }, button), panel);
    state.refs.lessons.set(concept.id, { item, button, panel, practice, board, text, solve });
    paintLesson(concept);
    return item;
  }

  function buildSchool(panel) {
    const Concepts = L().Concepts;
    clear(panel);
    if (!Concepts || typeof Concepts.list !== "function") {
      panel.appendChild(unavailable());
      return;
    }
    state.refs.lessons = new Map();
    panel.appendChild(panelHead("school", "museum.school.lead"));
    panel.appendChild(h("div", { class: "museum-school" }, groupConcepts(Concepts.list()).map((group) => h("section", { class: "museum-school-group", "aria-labelledby": `museum-school-${group.id}` },
      h("div", { class: "museum-school-head" },
        h("h3", { class: "museum-school-title", id: `museum-school-${group.id}` }, t(`museum.school.group.${group.id}`)),
        h("p", { class: "museum-count" }, tCount("museum.school.count", group.concepts.length))),
      h("ul", { class: "museum-concepts", role: "list" }, group.concepts.map(conceptCard))))));
  }

  // ==========================================================================
  // Reading room
  // ==========================================================================

  function destroyRoom() {
    const r = state.room;
    if (r.controller && typeof r.controller.destroy === "function") {
      try {
        r.controller.destroy();
      } catch (error) {
        // already gone
      }
    }
    r.controller = null;
  }

  function updateRoomCounter() {
    const r = state.room;
    if (!r.counter) return;
    const info = r.controller && typeof r.controller.state === "function" ? r.controller.state() : null;
    r.counter.textContent = info && info.count ? t("museum.room.counter", { n: info.index + 1, total: info.count }) : "";
  }

  function startRoom() {
    const Reader = L().Reader;
    const Facts = factsApi();
    const host = state.refs.roomHost;
    destroyRoom();
    // Nothing runs behind a hidden screen (a language switch redraws even then): show() starts it.
    if (!state.visible || !host || !Reader || typeof Reader.createCarousel !== "function" || !Facts) return;
    clear(host);
    const category = state.room.category === "all" ? undefined : state.room.category;
    if (Facts.byCategory(category || "all").length === 0) {
      host.appendChild(h("p", { class: "museum-unavailable" }, icon("info", { size: 16 }), t("museum.room.empty")));
      return;
    }
    try {
      state.room.controller = Reader.createCarousel(host, {
        category,
        // The reading only advances while this tab is the one being read.
        onlyWhile: () => state.visible && state.tab === "room",
        // Moves quoted in a fact are drawn (and announced) in the person's notation, like everywhere else on this screen.
        formatText: (text, language) => quotedText(text, language),
        onChange: () => updateRoomCounter(),
      });
      state.room.controller.start();
      updateRoomCounter();
    } catch (error) {
      logError("[Ludus.museum] the reading room could not start", error);
      state.room.controller = null;
      host.appendChild(unavailable());
    }
  }

  function buildRoom(panel) {
    const Facts = factsApi();
    clear(panel);
    destroyRoom();
    if (!Facts || !L().Reader) {
      panel.appendChild(unavailable());
      return;
    }
    const refs = state.refs;
    const chips = [{ id: "all", label: t("museum.facts.all") }].concat(Facts.categories().map((entry) => ({ id: entry.id, label: pickLocalized(entry.label, lang()) })));
    refs.roomCats = h("div", { class: "museum-pills museum-pills-row", role: "group", "aria-label": t("museum.room.topic") },
      chips.map((entry) => h("button", {
        type: "button",
        class: "chip museum-pill",
        "data-cat": entry.id,
        "aria-pressed": String(entry.id === state.room.category),
        onclick: () => {
          state.room.category = entry.id;
          Array.from(refs.roomCats.querySelectorAll("button")).forEach((button) => button.setAttribute("aria-pressed", String(button.getAttribute("data-cat") === entry.id)));
          startRoom();
        },
      }, entry.label)));
    refs.roomHost = h("div", { class: "museum-room-host" });
    state.room.counter = h("p", { class: "museum-room-counter", "aria-hidden": "true" });
    panel.appendChild(h("div", { class: "museum-room" },
      panelHead("room", "museum.room.lead"),
      h("div", { class: "museum-room-stage card" }, refs.roomHost, state.room.counter),
      h("p", { class: "museum-room-hint" }, icon("info", { size: 14 }), t("museum.room.hint")),
      refs.roomCats));
    startRoom();
  }

  // ==========================================================================
  // Tabs and the whole screen
  // ==========================================================================

  const BUILDERS = { timeline: buildTimeline, curiosities: buildCuriosities, school: buildSchool, room: buildRoom };

  function paintTabs() {
    TABS.forEach((tab) => {
      const button = state.tabButtons[tab];
      const panel = state.panels[tab];
      const selected = tab === state.tab;
      if (button) {
        button.setAttribute("aria-selected", String(selected));
        button.setAttribute("tabindex", selected ? "0" : "-1");
      }
      setHidden(panel, !selected);
    });
  }

  // The tab title names the section the person is reading ("Escuela de ajedrez - Historia - Black Pawn"); the router only knows the screen
  // (QA A11Y-024, WCAG 2.4.2). Only while the screen is showing, so a hidden museum never rewrites another screen's title.
  function docTitleFor(tab, label, screenTitle) {
    return [label, screenTitle, "Black Pawn"].filter(Boolean).join(" - ");
  }

  function syncDocTitle() {
    const doc = getDoc();
    if (!doc || !state.visible) return;
    try {
      doc.title = docTitleFor(state.tab, t(`museum.tab.${state.tab}`), t("museum.title"));
    } catch (error) {
      // cosmetic only
    }
  }

  // ---------- Browser history: the tabs are sub-states of the screen (QA PD-4) ----------
  //
  // Every tab a person moves to is one entry of the browser's history (Ludus.router.pushSub), so Back and Forward (a phone's Back gesture
  // too) walk through the tabs before they leave the screen; when one of those entries comes back the router calls onSub(sub) (app.js passes
  // it on). The timeline is the base state (no sub), the other tabs are { tab }. A change that is not a step of the person (a route's tab,
  // a typed hash, the tab the screen is shown on) only rewrites the entry on show (replaceSub) and adds none. Filters, search and the
  // "more" toggles are not places and write nothing. Without a history (Node, a sandboxed frame) every call is a no-op.

  function tabSub(tab) {
    return tab === "timeline" ? null : { tab };
  }

  // The router's entry on show ({ id, sub?, depth?, seq }), or null when the entry is not one of its (an address typed by hand made it) or
  // there is no history.
  function historyEntry() {
    try {
      const entry = root.history && root.history.state && root.history.state.ludus;
      return entry && typeof entry === "object" ? entry : null;
    } catch (error) {
      return null;
    }
  }

  // The tab an entry of this screen says it was left on ("timeline" for the base state), null for anything else.
  function tabOfEntry(entry) {
    if (!entry || entry.id !== "museum") return null;
    return entry.sub && TABS.includes(entry.sub.tab) ? entry.sub.tab : "timeline";
  }

  // push: the person moved to `tab` (a new entry); replace: the entry on show is made to say `tab` (an entry that a typed address made is
  // adopted, so a later push does not overwrite it). A popped entry answers for itself: show() runs before its onSub does.
  function recordTab(tab, push) {
    const router = L().router;
    if (!router || typeof router.pushSub !== "function" || typeof router.replaceSub !== "function") return;
    try {
      if (typeof router.current === "function" && router.current() !== "museum") return;
      if (push) {
        router.pushSub(tabSub(tab));
        return;
      }
      const entry = historyEntry();
      if (entry && entry.id !== "museum") return;
      if (tabOfEntry(entry) !== tab) router.replaceSub(tabSub(tab));
    } catch (error) {
      // The history is a convenience: the tab is shown either way.
    }
  }

  // The address says the tab on show. `immediate`: the person just moved to it, so the entry that was written for it gets its address
  // now (two quick changes must not leave the earlier entry with the address of the one before it); otherwise it waits until the shell
  // has mirrored the screen id into the hash (it does so on screen:changed) and says whatever tab is on show by then.
  function mirrorHash(tab, immediate) {
    const run = () => {
      try {
        if (!state.visible || !root.history || typeof root.history.replaceState !== "function" || !root.location) return;
        const wanted = buildMuseumHash(immediate ? tab : state.tab);
        if (root.location.hash === wanted) return;
        root.history.replaceState(root.history.state, "", `${root.location.pathname}${root.location.search}${wanted}`);
      } catch (error) {
        // sandboxed frames and file:// can refuse; the hash is only a convenience
      }
    };
    if (immediate || typeof root.setTimeout !== "function") run();
    else root.setTimeout(run, 0);
  }

  function showTab(tab, options) {
    const opts = options || {};
    const next = cleanTab(tab);
    const previous = state.tab;
    state.tab = next;
    if (previous === "room" && next !== "room") destroyRoom();
    if (previous === "timeline" && next !== "timeline") disconnectObserver();
    const panel = state.panels[next];
    if (panel && !state.built[next]) {
      try {
        BUILDERS[next](panel);
        state.built[next] = true;
      } catch (error) {
        logError(`[Ludus.museum] the "${next}" tab could not be drawn`, error);
        clear(panel);
        panel.appendChild(unavailable());
        state.built[next] = true;
      }
    }
    // Coming back to a tab that was already drawn: its timers and observers are started again.
    if (next === "room" && !state.room.controller) startRoom();
    if (next === "timeline" && !state.timeline.observer && panel) observeEras(panel);
    // The notebook may have changed since the lesson was opened.
    if (next === "school") paintPractice();
    paintTabs();
    syncDocTitle();
    if (opts.focus && state.tabButtons[next] && typeof state.tabButtons[next].focus === "function") state.tabButtons[next].focus();
    // opts.record: "push" = the person moved here (one more entry of the history), "replace" = the entry on show must say so.
    if (opts.record === "push") {
      if (next !== previous) recordTab(next, true);
    } else if (opts.record === "replace") {
      recordTab(next, false);
    }
    if (opts.mirror !== false) mirrorHash(next, opts.record === "push" && next !== previous);
  }

  function onTabKey(event) {
    const keys = { ArrowRight: 1, ArrowLeft: -1 };
    let next = null;
    const at = TABS.indexOf(state.tab);
    if (event.key in keys) next = TABS[(at + keys[event.key] + TABS.length) % TABS.length];
    else if (event.key === "Home") next = TABS[0];
    else if (event.key === "End") next = TABS[TABS.length - 1];
    if (!next) return;
    if (typeof event.preventDefault === "function") event.preventDefault();
    showTab(next, { focus: true, record: "push" });
  }

  function render() {
    if (!state.mounted || !state.container || !getDoc() || !L().util) return;
    disconnectObserver();
    destroyRoom();
    const container = state.container;
    clear(container);
    state.built = {};
    state.refs = {};
    state.panels = {};
    state.tabButtons = {};
    const tabs = h("div", { class: "museum-tabs tabs", role: "tablist", "aria-label": t("museum.tabs"), onkeydown: onTabKey },
      TABS.map((tab) => {
        const button = h("button", {
          type: "button",
          class: "museum-tab",
          role: "tab",
          id: `museum-tab-${tab}`,
          "aria-controls": `museum-panel-${tab}`,
          "aria-selected": "false",
          tabindex: "-1",
          "data-tab": tab,
          onclick: () => showTab(tab, { record: "push" }),
        }, icon(TAB_ICONS[tab], { size: 20 }), h("span", { class: "museum-tab-label" }, t(`museum.tab.${tab}`)));
        state.tabButtons[tab] = button;
        return button;
      }));
    const panels = TABS.map((tab) => {
      const panel = h("section", {
        class: `museum-panel museum-panel-${tab}`,
        role: "tabpanel",
        id: `museum-panel-${tab}`,
        "aria-labelledby": `museum-tab-${tab}`,
        tabindex: "0",
        hidden: true,
      });
      state.panels[tab] = panel;
      return panel;
    });
    container.appendChild(h("div", { class: "museum" },
      h("header", { class: "museum-head" },
        h("h1", { class: "screen-title is-tab museum-title", "data-screen-title": "", tabindex: "-1" }, t("museum.heading"))),
      tabs,
      panels));
    showTab(state.tab, { mirror: false });
  }

  function tabFromParams(params) {
    const p = params && typeof params === "object" ? params : {};
    return TABS.includes(p.tab) ? p.tab : null;
  }

  function goToHash(hash) {
    const tab = parseMuseumHash(hash);
    if (!tab) return false;
    const game = L().game;
    try {
      if (game && typeof game.isActive === "function" && game.isActive()) return false;
    } catch (error) {
      return false;
    }
    const router = L().router;
    if (router && typeof router.show === "function") return router.show("museum", { tab }) !== false;
    return false;
  }

  function onHashChange(event) {
    let hash = root.location ? root.location.hash : "";
    // The address the event is about, not the one in the bar by now: while Back is being handled the shell has already rewritten the bar
    // to the plain screen id ("#/museum"), which would read as a person asking for the timeline and drop the tab Back just restored.
    if (event && typeof event.newURL === "string") {
      const at = event.newURL.indexOf("#");
      hash = at < 0 ? "" : event.newURL.slice(at);
    }
    const tab = parseMuseumHash(hash);
    if (tab) {
      if (state.visible && state.tab === tab) return;
      goToHash(hash);
    } else if (isMuseumHash(hash) && state.visible && state.tab !== "timeline") {
      showTab("timeline", { mirror: false, record: "replace" });
    }
  }

  function on(evt, fn) {
    const bus = L().bus;
    if (bus && typeof bus.on === "function") state.offs.push(bus.on(evt, fn));
  }

  const screen = {
    // Router title (an i18n key): "Historia - Black Pawn".
    titleKey: "museum.title",
    title: "museum.title",
    mount(container) {
      const doc = getDoc();
      if (!doc || !container || !L().util) return;
      if (state.mounted && state.container === container) {
        render();
        return;
      }
      state.container = container;
      state.mounted = true;
      state.hashOnMount = root.location ? String(root.location.hash || "") : "";
      render();
      on("language:changed", () => render());
      if (typeof root.addEventListener === "function") {
        root.addEventListener("hashchange", onHashChange);
        state.domOffs.push(() => root.removeEventListener("hashchange", onHashChange));
      }
      // A page opened straight on "#/museum/<tab>": the shell only knows the plain screen ids.
      if (parseMuseumHash(state.hashOnMount) && typeof root.setTimeout === "function") {
        const wanted = state.hashOnMount;
        root.setTimeout(() => { goToHash(wanted); }, 0);
      }
      const router = L().router;
      if (router && typeof router.current === "function" && router.current() === "museum") screen.show({});
    },
    show(params) {
      state.visible = true;
      if (!state.mounted) return;
      // A popped entry says which tab it was left on (its onSub comes right after and says the same); a new one says nothing and gets
      // the tab this screen was last on (or the one the route asks for), which it then records.
      const recorded = tabOfEntry(historyEntry());
      const wanted = tabFromParams(params) || (recorded && recorded !== "timeline" ? recorded : null);
      showTab(wanted || state.tab, { record: "replace" });
    },
    // Back or Forward landed on one of this screen's entries (Ludus.router calls this with the entry's sub-state: null = the timeline).
    onSub(sub) {
      if (!state.mounted || !state.visible) return;
      const doc = getDoc();
      const container = state.container;
      const had = Boolean(doc && container && typeof container.contains === "function" && doc.activeElement && container.contains(doc.activeElement));
      showTab(sub && TABS.includes(sub.tab) ? sub.tab : "timeline", { mirror: false });
      // The focus was on a tab or inside a tab that is hidden now (a browser drops it on the page only at its next repaint, so the
      // check is not "is it on the body"): it goes to the tab that is open. A focus anywhere else on the screen stays where it is.
      const button = state.tabButtons[state.tab];
      const at = doc ? doc.activeElement : null;
      const holds = (node, target) => Boolean(node && target && typeof node.contains === "function" && node.contains(target));
      const open = state.panels[state.tab];
      const inHiddenPanel = TABS.some((tab) => tab !== state.tab && holds(state.panels[tab], at));
      const onTab = Boolean(at && typeof at.getAttribute === "function" && at.getAttribute("role") === "tab");
      const lost = !at || at === doc.body;
      if (had && !holds(open, at) && (lost || onTab || inHiddenPanel) && button && typeof button.focus === "function") {
        try {
          button.focus({ preventScroll: true });
        } catch (error) {
          // focus is best effort
        }
      }
    },
    hide() {
      state.visible = false;
      destroyRoom();
      disconnectObserver();
      if (state.searchTimer && typeof root.clearTimeout === "function") root.clearTimeout(state.searchTimer);
      state.searchTimer = null;
    },
    render,
    destroy() {
      screen.hide();
      state.offs.splice(0).forEach((off) => off());
      state.domOffs.splice(0).forEach((off) => off());
      state.mounted = false;
    },
    // Pure helpers (also used by scripts/tests/museum-ui.test.js).
    helpers: {
      TABS,
      ERAS,
      PAGE_SIZE,
      cleanTab,
      docTitleFor,
      parseMuseumHash,
      isMuseumHash,
      buildMuseumHash,
      eraOfYear,
      groupTimeline,
      factsBetween,
      relatedByItem,
      findYearTarget,
      normalizeText,
      filterFacts,
      pickSurprise,
      rememberSeen,
      LESSONS,
      groupConcepts,
      uciSquares,
      conceptMoveSan,
      shownSan,
      spokenMove,
      quotedText,
      tabSub,
      tCount,
    },
    TEXT,
    _state: state,
  };

  return screen;
});
