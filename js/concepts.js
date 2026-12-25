// Short lessons (fork, pin, ...). Contract: docs/ARCHITECTURE.md section 8.
//
// Each concept is `{ id, title:{es,en}, body:{es,en}, fen, bestUci, tags, exercises }`:
// a title, a body of 2-4 sentences, one illustrative position (side to move
// can always win or improve something concrete) and the move that shows the
// idea in UCI. `tags` are the Insights tags this lesson explains. `exercises`
// are two more positions with the same idea, `[{ fen, bestUci }]`: the school
// plays the example and then these. They are graded, so their move has to be the
// clear first choice of the engine, not just a good one.
//
// The body has the idea first and then the example ("Acá ..." / "Here ...",
// or the starting position): parts() splits them, because the second half
// gives the move away.
//
// Every FEN is legal and every bestUci is a legal move in its FEN
// (scripts/tests/concepts.test.js), and Stockfish agrees that the move is the
// best one, or within the "same as best" band, or clearly winning
// (scripts/dev/verify-concepts.js; not part of `npm test`, it needs the engine).
//
// The moves in the texts are described with squares ("the knight jumps to c7")
// instead of SAN letters, so they read the same in Spanish and English. A pawn
// move ("e4", "d4") is the same SAN in every notation and may be quoted; a piece
// move ("Nf3" / "Cf3") may not: the museum and the coach print the body as it
// is, so a letter would ignore the notation setting (Settings -> Notation).
// scripts/tests/concepts.test.js fails on any piece-letter move in a lesson.
(function (root, factory) {
  const api = factory(root);
  root.Ludus = root.Ludus || {};
  root.Ludus.Concepts = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";

  const DATA = [
    {
      id: "fork",
      title: { es: "Doble ataque (horquilla)", en: "Fork" },
      body: {
        es: "Un doble ataque es una jugada que ataca dos o más objetivos a la vez, así que el rival solo puede salvar uno. Los caballos son los mejores para esto porque pocas piezas pueden espantarlos. Acá el caballo salta a c7 con jaque y ataca también a la dama: el rey tiene que moverse y el caballo se lleva la dama.",
        en: "A fork is one move that attacks two or more targets at once, so the opponent can only save one. Knights are the classic forkers because few pieces can chase them away. Here the knight jumps to c7 with check and also attacks the queen: the king has to move and the knight takes the queen.",
      },
      fen: "4k3/8/q7/1N6/8/8/P7/4K3 w - - 0 1",
      bestUci: "b5c7",
      tags: ["fork_available"],
      exercises: [
        { fen: "r3k3/8/8/3N4/8/8/5PPP/6K1 w - - 0 1", bestUci: "d5c7" },
        { fen: "6k1/pp3ppp/2n1n3/8/3P4/2P5/P4PPP/3R2K1 w - - 0 1", bestUci: "d4d5" },
      ],
    },
    {
      id: "pin",
      title: { es: "Clavada", en: "Pin" },
      body: {
        es: "Una clavada inmoviliza una pieza: si se mueve, queda expuesta otra más valiosa detrás (muchas veces el rey). Además, una pieza clavada es un blanco porque no puede escapar. Acá la torre de e1 clava el alfil de e6 contra el rey, así que el peón avanza a d5, lo ataca y lo gana por un peón.",
        en: "A pin freezes a piece: if it moves, a more valuable piece behind it (often the king) is exposed. A pinned piece is also a target, because it cannot run away. Here the rook on e1 pins the bishop on e6 to the king, so the pawn advances to d5, attacks it and wins it for a pawn.",
      },
      fen: "4k3/3p1ppp/4b3/8/3P4/8/5PPP/4R1K1 w - - 0 1",
      bestUci: "d4d5",
      tags: ["pin_or_skewer"],
      exercises: [
        { fen: "4k3/4q3/8/8/8/8/5PPP/R4K2 w - - 0 1", bestUci: "a1e1" },
        { fen: "2b1k3/pp4pp/3p4/4n3/8/8/PP3PPP/4R1K1 w - - 0 1", bestUci: "f2f4" },
      ],
    },
    {
      id: "skewer",
      title: { es: "Ensartada", en: "Skewer" },
      body: {
        es: "Una ensartada es una clavada al revés: atacás una pieza valiosa y, cuando se aparta, capturás la que estaba detrás. Alfiles, torres y damas la hacen por columnas, filas y diagonales. Acá la torre da jaque desde a8 por la octava fila; cuando el rey se aparta, se lleva la dama de h8.",
        en: "A skewer is a pin in reverse: you attack a valuable piece and, when it moves away, you capture the piece behind it. Bishops, rooks and queens make skewers along files, ranks and diagonals. Here the rook checks from a8 along the eighth rank; when the king steps aside, the rook takes the queen on h8.",
      },
      fen: "3k3q/8/8/8/8/8/8/R3K3 w - - 0 1",
      bestUci: "a1a8",
      tags: ["pin_or_skewer"],
      exercises: [
        { fen: "8/6pp/1q6/8/3k4/8/4K1PP/2B5 w - - 0 1", bestUci: "c1e3" },
        { fen: "4r3/pp4pp/8/4k3/8/8/PP4PP/R5K1 w - - 0 1", bestUci: "a1e1" },
      ],
    },
    {
      id: "discovered_attack",
      title: { es: "Ataque descubierto", en: "Discovered attack" },
      body: {
        es: "Un ataque descubierto ocurre cuando movés una pieza y dejás al descubierto el ataque de otra que estaba detrás. La pieza que se movió también puede hacer algo útil, así que el rival enfrenta dos amenazas. Acá el caballo captura la dama de f7 y abre el jaque de la torre por la columna e: las negras deben atender el jaque, y las blancas ganan la dama por un caballo.",
        en: "A discovered attack happens when you move one piece and uncover an attack by another piece behind it. The moved piece can do something useful too, so the opponent faces two threats. Here the knight takes the queen on f7 and opens the rook's check on the e-file: Black must deal with the check, and White wins the queen for a knight.",
      },
      fen: "4k3/5q2/8/4N3/8/8/8/4R1K1 w - - 0 1",
      bestUci: "e5f7",
      tags: ["discovered_attack"],
      exercises: [
        { fen: "3q2k1/5ppp/8/8/8/3B4/5PPP/3R2K1 w - - 0 1", bestUci: "d3h7" },
        { fen: "4k3/ppp5/8/3q4/8/3B4/5PPP/3R2K1 w - - 0 1", bestUci: "d3g6" },
      ],
    },
    {
      id: "back_rank_mate",
      title: { es: "Mate del pasillo", en: "Back-rank mate" },
      body: {
        es: "El mate del pasillo ocurre cuando el rey queda encerrado en su última fila por sus propios peones y una torre o dama da jaque por esa fila. Es una de las formas más comunes de perder una partida ganada. Acá la torre da mate en a8: los peones de f7, g7 y h7 le quitan todas las casillas de escape. Antes de mover, fijate si tu rey tiene una casilla de escape (una ventana).",
        en: "A back-rank mate happens when a king is trapped on its first rank by its own pawns and a rook or queen checks along that rank. It is one of the most common ways to lose a won game. Here the rook mates on a8: the pawns on f7, g7 and h7 take away every escape square. Before you move, check that your own king has a flight square (a luft).",
      },
      fen: "6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1",
      bestUci: "a1a8",
      tags: ["back_rank", "missed_mate", "allows_mate"],
      exercises: [
        { fen: "3r2k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1", bestUci: "d1d8" },
        { fen: "2r3k1/pq3ppp/8/8/8/8/PP2QPPP/4R1K1 w - - 0 1", bestUci: "e2e8" },
      ],
    },
    {
      id: "hanging_piece",
      title: { es: "Pieza colgada", en: "Hanging piece" },
      body: {
        es: "Una pieza colgada está atacada y no tiene defensa suficiente, así que se puede capturar gratis (o en un mal cambio). Antes de cada jugada, revisá qué está atacado de los dos lados: lo tuyo y lo del rival. Acá el alfil de d5 no tiene defensa, así que la torre simplemente lo captura.",
        en: "A hanging piece is attacked without enough defense, so it can be captured for free (or in a bad trade). Before every move, check what is attacked on both sides: yours and your opponent's. Here the bishop on d5 has no defender, so the rook simply takes it.",
      },
      fen: "4k3/8/8/3b4/8/8/8/3RK3 w - - 0 1",
      bestUci: "d1d5",
      tags: ["hangs_piece", "missed_capture"],
      exercises: [
        { fen: "r4rk1/pp3ppp/4p3/3n4/3Q3b/8/PP3PPP/5RK1 w - - 0 1", bestUci: "d4h4" },
        { fen: "3r2k1/pp3ppp/8/8/8/2B4P/PP3PP1/3N2K1 b - - 0 1", bestUci: "d8d1" },
      ],
    },
    {
      id: "remove_defender",
      title: { es: "Eliminar al defensor", en: "Removing the defender" },
      body: {
        es: "Una pieza defendida deja de estarlo si desaparece la que la cuida. Buscá qué pieza hace ese trabajo y fijate si podés capturarla, cambiarla o echarla. Acá el caballo de f6 es el único defensor del alfil de d5: el alfil blanco captura el caballo y, cuando las negras recapturan, la torre se lleva el alfil de d5.",
        en: "A defended piece stops being defended when the piece that guards it disappears. Look for the piece that does that job and see whether you can capture it, trade it or chase it away. Here the knight on f6 is the only defender of the bishop on d5: the white bishop takes the knight and, when Black recaptures, the rook takes the bishop on d5.",
      },
      fen: "1r4k1/pp3ppp/5n2/3b2B1/8/8/PP3PPP/3R2K1 w - - 0 1",
      bestUci: "g5f6",
      tags: ["missed_capture"],
      exercises: [
        { fen: "r5k1/pp3ppp/2n5/1B2b3/8/7P/PP3PP1/4R1K1 w - - 0 1", bestUci: "b5c6" },
        { fen: "3q1rk1/ppp2ppp/5n2/6B1/7Q/3B4/PPP2PPP/6K1 w - - 0 1", bestUci: "g5f6" },
      ],
    },
    {
      id: "queen_mate",
      title: { es: "Mate de rey y dama", en: "King and queen mate" },
      body: {
        es: "La dama sola no puede dar mate: encierra al rey rival contra un borde y tu rey se acerca a ayudarla. Cuidado con el ahogado: si el rival no está en jaque y no tiene ninguna jugada legal, la partida es tablas. Acá el rey negro ya está en la esquina: la dama da mate en g7, protegida por el rey de f6.",
        en: "The queen cannot give mate alone: she shuts the enemy king in against an edge and your king comes closer to help. Beware of stalemate: if your opponent is not in check and has no legal move, the game is a draw. Here the black king is already in the corner: the queen mates on g7, protected by the king on f6.",
      },
      fen: "7k/8/5K2/8/8/8/8/6Q1 w - - 0 1",
      bestUci: "g1g7",
      tags: ["endgame_technique", "missed_mate"],
      exercises: [
        { fen: "3k4/8/3K4/8/8/8/8/Q7 w - - 0 1", bestUci: "a1a8" },
        { fen: "k7/2Q5/8/2K5/8/8/8/8 w - - 0 1", bestUci: "c7d7" },
      ],
    },
    {
      id: "rook_mate",
      title: { es: "Mate de rey y torre", en: "King and rook mate" },
      body: {
        es: "Con rey y torre también se gana siempre que el rival solo tenga el rey: la torre le corta filas o columnas y tu rey lo empuja hasta un borde. El mate típico llega cuando los dos reyes quedan enfrentados y la torre da jaque por el borde. Acá el rey de b6 le quita al rey negro a7 y b7, y la torre da mate en h8.",
        en: "King and rook also win against a lone king: the rook cuts off ranks or files and your king pushes the enemy king to an edge. The typical mate comes when the two kings face each other and the rook checks along the edge. Here the king on b6 takes a7 and b7 away from the black king, and the rook mates on h8.",
      },
      fen: "k7/8/1K6/8/8/8/8/7R w - - 0 1",
      bestUci: "h1h8",
      tags: ["endgame_technique", "missed_mate"],
      exercises: [
        { fen: "8/8/8/8/5K1k/8/8/R7 w - - 0 1", bestUci: "a1h1" },
        { fen: "6k1/8/5K2/8/8/8/8/7R w - - 0 1", bestUci: "h1h5" },
      ],
    },
    {
      id: "zugzwang",
      title: { es: "Zugzwang", en: "Zugzwang" },
      body: {
        es: "El zugzwang es una posición en la que el bando que mueve preferiría pasar, porque cualquier jugada legal empeora su situación. Es típico de los finales de peones, donde los reyes tienen pocas casillas seguras. Acá el rey blanco va a a5: las negras tienen que mover su rey y dejan entrar al rey blanco a ganar el peón de e6, mientras que con las blancas a mover no se lograría nada.",
        en: "Zugzwang is a position where the side to move would love to pass, because every legal move makes things worse. It is typical of pawn endgames, where the kings have few safe squares. Here the white king goes to a5: Black has to move the king and lets White's king in to win the e6 pawn, while with White to move nothing would be gained.",
      },
      fen: "8/k7/4p3/4P3/K7/8/8/8 w - - 0 1",
      bestUci: "a4a5",
      tags: ["endgame_technique"],
      exercises: [
        { fen: "8/8/3K4/4p3/4Pk2/8/8/8 w - - 0 1", bestUci: "d6d5" },
        { fen: "8/8/8/7k/3p4/3P4/7K/8 b - - 0 1", bestUci: "h5h4" },
      ],
    },
    {
      id: "opposition",
      title: { es: "Oposición", en: "Opposition" },
      body: {
        es: "Los reyes nunca pueden quedar pegados, así que cuando se enfrentan con una casilla en medio, el bando que NO tiene que mover tiene la oposición. Ese bando puede obligar al otro rey a ceder el paso. Acá el rey blanco va a e6: con las negras a mover, el rey negro debe apartarse y el peón blanco llegará a coronar.",
        en: "Kings can never stand next to each other, so when they face each other with one square between them, the side that does NOT have to move holds the opposition. That side can force the other king to give way. Here the white king goes to e6: with Black to move, the black king must step aside and the white pawn will queen.",
      },
      fen: "4k3/8/3K4/4P3/8/8/8/8 w - - 0 1",
      bestUci: "d6e6",
      tags: ["endgame_technique"],
      exercises: [
        { fen: "8/8/2k5/8/1K6/2P5/8/8 w - - 0 1", bestUci: "b4c4" },
        { fen: "3k4/8/8/3K4/3P4/8/8/8 b - - 0 1", bestUci: "d8d7" },
      ],
    },
    {
      id: "passed_pawn",
      title: { es: "Peón pasado", en: "Passed pawn" },
      body: {
        es: "Un peón pasado no tiene peones rivales delante ni en las columnas vecinas, así que solo las piezas pueden detenerlo. Cuanto más cerca de coronar, más fuerte es, y fuera del alcance del rey rival puede decidir la partida. Acá el peón de a queda fuera del cuadrado que alcanza el rey negro: las blancas lo empujan y coronan; cualquier jugada más lenta deja que el rey lo alcance.",
        en: "A passed pawn has no enemy pawn in front of it or on the neighboring files, so only pieces can stop it. It gets stronger the closer it is to promotion, and out of reach of the enemy king it can decide the game. Here the a-pawn is outside the square the black king can reach: White pushes and queens, and any slower move lets the king catch up.",
      },
      fen: "8/8/8/P3k3/8/8/8/K7 w - - 0 1",
      bestUci: "a5a6",
      tags: ["endgame_technique"],
      exercises: [
        { fen: "k7/8/8/7p/2K5/8/8/8 b - - 0 1", bestUci: "h5h4" },
        { fen: "8/ppp5/8/PPP5/6k1/8/8/7K w - - 0 1", bestUci: "b5b6" },
      ],
    },
    {
      id: "open_file",
      title: { es: "Columna abierta", en: "Open file" },
      body: {
        es: "Una columna abierta no tiene peones. A las torres les encantan porque llegan al campo rival y atacan peones por detrás. Duplicar torres o invadir la séptima fila desde una columna abierta es un plan clásico. Acá la torre usa la columna c abierta para llegar a c7 y atacar el peón débil de b7.",
        en: "An open file has no pawns on it. Rooks love open files because they reach the enemy side of the board and attack pawns from behind. Doubling rooks or invading the seventh rank from an open file is a classic plan. Here the rook uses the open c-file to land on c7 and attack the weak b7 pawn.",
      },
      fen: "r5k1/pp3ppp/5n2/8/8/3B4/PP3PPP/2R3K1 w - - 0 1",
      bestUci: "c1c7",
      tags: ["open_file"],
      exercises: [
        { fen: "5rk1/pp3ppp/4p3/3p4/3P4/4P3/PP3PPP/5RK1 w - - 0 1", bestUci: "f1c1" },
        { fen: "2r3k1/pp3ppp/3b4/8/8/5N2/PP3PPP/R5K1 b - - 0 1", bestUci: "c8c2" },
      ],
    },
    {
      id: "outpost",
      title: { es: "Puesto avanzado", en: "Outpost" },
      body: {
        es: "Un puesto avanzado es una casilla adelantada, idealmente entre la cuarta y la sexta fila, protegida por un peón propio y que ningún peón rival puede atacar. Un caballo ahí es muy difícil de echar y controla muchas casillas del campo contrario. Acá el caballo va a e5: lo protege el peón de d4 y las negras ya no tienen peones en d ni en f para echarlo.",
        en: "An outpost is an advanced square, ideally on the fourth to sixth rank, protected by your own pawn and out of reach of enemy pawns. A knight there is very hard to dislodge and controls many squares in the enemy camp. Here the knight goes to e5: the d4 pawn protects it and Black has no d- or f-pawn left to chase it away.",
      },
      fen: "r4rk1/pp2b1pp/1nb5/8/3P4/2N1BN2/PP3PP1/R4RK1 w - - 0 1",
      bestUci: "f3e5",
      tags: ["outpost"],
      exercises: [
        { fen: "3r1rk1/ppq2ppp/3p1b2/2p1p3/2P1P3/2NP3P/PPQ2PP1/R4RK1 w - - 0 1", bestUci: "c3d5" },
        { fen: "r4rk1/ppq2ppp/2p2n2/3p4/3P1P1B/2P1P3/1PQ3PP/2R2RK1 b - - 0 1", bestUci: "f6e4" },
      ],
    },
    {
      id: "development_center",
      title: { es: "Desarrollo y centro", en: "Development and center" },
      body: {
        es: "En la apertura, peleá por el centro con peones, sacá los caballos y alfiles antes de mover dos veces la misma pieza, y enrocá temprano. Las piezas en el centro alcanzan más casillas, y un rey que se queda en el medio es fácil de atacar. Desde la posición inicial, e4 es una buena forma de reclamar el centro y abrir líneas para el alfil y la dama (d4, o sacar el caballo a f3, sirven casi igual: la idea importa más que la jugada exacta).",
        en: "In the opening, fight for the center with pawns, bring your knights and bishops out before moving the same piece twice, and castle early. Pieces in the center reach more squares, and a king that stays in the middle is easy to attack. From the starting position, e4 is a good way to claim the center and open lines for the bishop and the queen (d4, or bringing the knight out to f3, works almost as well: the idea matters more than the exact move).",
      },
      fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      bestUci: "e2e4",
      tags: ["development"],
      exercises: [
        { fen: "rnb1kbnr/ppp1pppp/8/3q4/8/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3", bestUci: "b1c3" },
        { fen: "rnbqkbnr/pp2pppp/3p4/2p5/4P3/2P2N2/PP1P1PPP/RNBQKB1R b KQkq - 0 3", bestUci: "g8f6" },
      ],
    },
    {
      id: "king_safety",
      title: { es: "Seguridad del rey", en: "King safety" },
      body: {
        es: "Poné tu rey a salvo antes de atacar: enrocá, mantené los peones delante de él y tené cuidado al abrir líneas hacia él. Un rey en el centro puede ser atacado por todas las piezas, así que un tiempo dedicado a enrocar casi siempre vale la pena. Acá las blancas ya sacaron un caballo y un alfil, así que enrocar es un paso natural (hay otras jugadas buenas, pero no conviene dejar el rey en el centro sin motivo).",
        en: "Put your king in safety before you attack: castle, keep the pawns in front of it, and be careful about opening lines toward it. A king in the center can be attacked by every piece, so a tempo spent castling is almost always worth it. Here White has already developed a knight and a bishop, so castling is a natural next step (other moves are fine too, but there is no reason to leave the king in the center).",
      },
      fen: "r1bqkb1r/pppp1ppp/2n2n2/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4",
      bestUci: "e1g1",
      tags: ["king_safety", "development"],
      exercises: [
        { fen: "rnbqk2r/ppp2ppp/3b4/3p4/3Pn3/3B1N2/PPP2PPP/RNBQK2R w KQkq - 2 7", bestUci: "e1g1" },
        { fen: "rnbqk2r/ppp1bppp/4p3/3pP3/3P2Q1/2N5/PPP2PPP/R3KBNR b KQkq - 2 7", bestUci: "e8g8" },
      ],
    },
    {
      id: "trade_when_ahead",
      title: { es: "Cambiar cuando vas ganando", en: "Trading when ahead" },
      body: {
        es: "Cuando vas ganando material, cambiar piezas hace que tu ventaja pese más: con menos piezas en el tablero, la pieza de más vale una parte mayor y el rival tiene menos contrajuego. Evitá los cambios cuando vas perdiendo, salvo que te ayuden. Acá las blancas tienen un caballo de más, así que cambiar un par de torres es una forma simple de ir hacia un final ganado (no es la única jugada que gana: es la más fácil de entender).",
        en: "When you are ahead in material, trading pieces makes your advantage count for more: with fewer pieces left, the extra piece is a bigger share of what remains and the opponent has less counterplay. Avoid trades when you are behind, unless they help you. Here White is a knight up, so trading a pair of rooks is a simple way to head for a winning endgame (it is not the only winning move: it is the easiest to understand).",
      },
      fen: "2r1r1k1/5ppp/8/8/8/2N5/5PPP/2R1R1K1 w - - 0 1",
      bestUci: "e1e8",
      tags: ["trade_when_ahead"],
      exercises: [
        { fen: "3q2k1/5pp1/7p/8/8/2N5/5PPP/3Q2K1 w - - 0 1", bestUci: "d1d8" },
        { fen: "3q2k1/5ppp/2n5/8/8/7P/5PP1/3Q2K1 b - - 0 1", bestUci: "d8d1" },
      ],
    },
  ];

  function deepFreeze(value) {
    if (value && typeof value === "object" && !Object.isFrozen(value)) {
      Object.freeze(value);
      Object.keys(value).forEach((key) => deepFreeze(value[key]));
    }
    return value;
  }

  const CONCEPTS = deepFreeze(DATA);
  const BY_ID = new Map(CONCEPTS.map((concept) => [concept.id, concept]));

  // Also register the texts with Ludus.i18n (concept.<id>.title / .body) so a
  // screen can use plain i18n keys and follow the language switch.
  function registerStrings() {
    const i18n = root.Ludus && root.Ludus.i18n;
    if (!i18n || typeof i18n.register !== "function") return;
    const bundle = { es: {}, en: {} };
    CONCEPTS.forEach((concept) => {
      ["es", "en"].forEach((lang) => {
        bundle[lang][`concept.${concept.id}.title`] = concept.title[lang];
        bundle[lang][`concept.${concept.id}.body`] = concept.body[lang];
      });
    });
    i18n.register(bundle);
  }
  registerStrings();

  // Every concept, in teaching order. The objects are frozen; the array is new.
  function list() {
    return CONCEPTS.slice();
  }

  function get(id) {
    return BY_ID.get(String(id)) || null;
  }

  // Concepts that explain an Insights tag.
  function byTag(tag) {
    return CONCEPTS.filter((concept) => concept.tags.includes(tag));
  }

  // { title, body } in one language ("es" when unknown), or null.
  function text(id, lang) {
    const concept = get(id);
    if (!concept) return null;
    const key = lang === "en" ? "en" : "es";
    return { title: concept.title[key], body: concept.body[key] };
  }

  // { idea, example } of a body: `example` starts at the sentence that tells the move.
  function parts(id, lang) {
    const copy = text(id, lang);
    if (!copy) return null;
    const at = copy.body.search(/(?:Acá|Here|Desde la posición inicial|From the starting position)[ ,]/);
    return at > 0 ? { idea: copy.body.slice(0, at).trim(), example: copy.body.slice(at) } : { idea: copy.body, example: "" };
  }

  return { list, get, byTag, text, parts };
});
