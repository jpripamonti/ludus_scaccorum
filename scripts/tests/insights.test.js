// Unit tests for js/insights.js: position features, static exchange based
// "hanging" detection, and the tags / messages analyzeChoice produces. Every
// position is hand-built so the truth is known; the engine is not involved
// (the assessment the app would supply is injected). Plain assert, no network,
// deterministic.

"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");

const jsDir = path.resolve(__dirname, "..", "..", "js");
require(path.join(jsDir, "ludus.js"));
const { Chess } = require(path.join(jsDir, "chess.js"));
const Insights = require(path.join(jsDir, "insights.js"));
const Concepts = require(path.join(jsDir, "concepts.js"));
const Scoring = require(path.join(jsDir, "scoring.js"));

const { positionFeatures, analyzeChoice, moveFeatures, tagLabelKey, renderMessage, renderMessages, TAGS } = Insights;
const { i18n } = globalThis.Ludus;

// What the scoring layer would say about a clearly worse move.
const WORSE = Object.freeze({ isBest: false, winLossPct: 25 });

function analyze(fen, userUci, bestUci, extra) {
  const result = analyzeChoice(Object.assign({ fen, userUci, bestUci, assessment: WORSE }, extra));
  assert.ok(!result.error, `analyzeChoice must not fail: ${result.error}`);
  return result;
}

// The engine's line for a move: what the coach has in `lines` (compact form, UCI moves).
function line(...pv) {
  return { uci: pv[0], score: 300, pv };
}

// analyze() with the engine's principal variation of the best move.
function analyzeLine(fen, userUci, pv, extra) {
  return analyze(fen, userUci, pv[0], Object.assign({ lines: [line(...pv)] }, extra));
}

function message(result, tag) {
  return result.messages.find((entry) => entry.tag === tag);
}

function text(result, tag, lang) {
  return renderMessage(message(result, tag), lang || "en");
}

// ---------- API surface, catalog, strings ----------

assert.strictEqual(globalThis.Ludus.Insights, Insights, "js/insights.js registers itself as Ludus.Insights");
["positionFeatures", "analyzeChoice", "moveFeatures", "tagLabelKey", "renderMessage", "renderMessages"].forEach((name) => {
  assert.strictEqual(typeof Insights[name], "function", `Insights.${name}`);
});

const REQUIRED_TAGS = ["hangs_piece", "missed_capture", "missed_mate", "allows_mate", "missed_check", "quiet_best",
  "sacrifice_best", "back_rank", "fork_available", "pin_or_skewer", "development", "king_safety", "endgame_technique",
  "time_trouble", "solid"];
REQUIRED_TAGS.forEach((tag) => assert.ok(TAGS.includes(tag), `catalog has ${tag}`));
assert.ok(Object.isFrozen(TAGS), "the tag catalog is frozen");

TAGS.forEach((tag) => {
  const key = tagLabelKey(tag);
  assert.ok(key.startsWith("insight."), `label key of ${tag} uses the insight. prefix`);
  ["es", "en"].forEach((lang) => assert.notStrictEqual(i18n.t(key, null, lang), key, `${tag} has a ${lang} label`));
});
assert.strictEqual(tagLabelKey("no_such_tag"), "insight.tag.other", "unknown tags get the generic label");

// Every string is registered in both languages under the insight. prefix, and
// every message template fits in 140 characters even with worst-case values.
{
  const { STRINGS, localizeParams } = Insights.internals;
  assert.deepStrictEqual(Object.keys(STRINGS.es).sort(), Object.keys(STRINGS.en).sort(), "es and en define the same keys");
  Object.keys(STRINGS.es).forEach((key) => assert.ok(key.startsWith("insight."), `${key} has the insight. prefix`));

  const worst = {
    san: "Qa1xb2#", best: "Qa1xb2#", reply: "Qa1xb2#", piece: "N", target: "N", slider: "B", pinned: "N", front: "Q",
    behind: "R", by: "N", next: "Qa1xb2#", sq: "h8", sq2: "h8", file: "h", n: 12, why: "outnumbered",
    targets: [{ p: "R", sq: "a8" }, { p: "K", sq: "e8" }, { p: "Q", sq: "d8" }],
  };
  const notMessages = /^insight\.(piece|pieceDef|fmt|why|tag)\./;
  const HEDGES = /(?<!\p{L})(looks?|looked|parecía|may|might|probably|seems?|usually|would|can|could|parece|puede|probablemente|quizá|suelen?|podría|conviene|atacaría)(?!\p{L})/iu;
  // Messages that state something the board (or an exact search) proves; the
  // rest interpret ("looks like", "may", ...) and must be hedged.
  const FACTS = new Set(["insight.allows_mate.san", "insight.missed_mate.san", "insight.missed_mate.forced",
    "insight.missed_check", "insight.missed_check.after", "insight.missed_promotion", "insight.time_trouble", "insight.time_trouble.out",
    "insight.pin", "insight.discovered", "insight.outpost", "insight.open_file", "insight.open_file.seventh",
    // what the engine's own line shows (the wording already says "line"), and what the tool could not find
    "insight.stalemate", "insight.slower_mate", "insight.no_clear_reason", "insight.no_clear_reason.big"]);
  // Praise is only given for what the board or the engine's line shows, so it is stated plainly.
  const isFact = (key) => FACTS.has(key) || key.startsWith("insight.good.");
  let rendered = 0;
  ["es", "en"].forEach((lang) => {
    Object.keys(STRINGS[lang]).filter((key) => !notMessages.test(key)).forEach((key) => {
      const out = i18n.t(key, localizeParams(worst, lang), lang);
      rendered += 1;
      assert.ok(out.length <= 140, `${lang} ${key} is ${out.length} chars: ${out}`);
      assert.ok(!/[{}]/.test(out), `${lang} ${key} has an unfilled placeholder: ${out}`);
      if (!isFact(key)) assert.ok(HEDGES.test(STRINGS[lang][key]), `${lang} ${key} should be hedged: ${STRINGS[lang][key]}`);
    });
  });
  assert.ok(rendered >= 80, "both languages were rendered for every message key");
}

// ---------- positionFeatures ----------

{
  const start = positionFeatures(Chess.START_FEN);
  assert.strictEqual(start.phase, "opening");
  assert.deepStrictEqual(start.material, { w: 39, b: 39, diff: 0 });
  assert.strictEqual(start.legalCount, 20);
  assert.strictEqual(start.inCheck, false);
  assert.deepStrictEqual(start.hanging, { w: [], b: [] });
  assert.deepStrictEqual(start.passedPawns, { w: [], b: [] });
  assert.deepStrictEqual(start.backRankWeak, { w: false, b: false }, "a king walled in by its own pieces is not a back-rank target");
  assert.deepStrictEqual(start.kings, {
    w: { sq: "e1", shield: 3, openFiles: 0, halfOpenFiles: 0 },
    b: { sq: "e8", shield: 3, openFiles: 0, halfOpenFiles: 0 },
  });
  const thin = positionFeatures("6k1/5ppp/8/8/8/8/6P1/6K1 w - - 0 1").kings.w;
  assert.deepStrictEqual(thin, { sq: "g1", shield: 1, openFiles: 0, halfOpenFiles: 2 }, "f and h are half open: only Black has pawns there");
  assert.strictEqual(positionFeatures("not a fen"), null, "bad FEN -> null");
  assert.strictEqual(positionFeatures(null), null);
}

assert.strictEqual(positionFeatures("8/5k2/8/3P4/8/8/8/6K1 w - - 0 1").phase, "endgame");
assert.strictEqual(positionFeatures("3q2k1/5ppp/8/8/8/8/5PPP/R2Q2K1 w - - 0 1").phase, "endgame", "queen and rook against a queen: three pieces left");
assert.deepStrictEqual(positionFeatures("4k3/8/8/8/8/8/8/R3K3 w - - 0 1").material, { w: 5, b: 0, diff: 5 });

// ---------- gamePhase: the one classifier of the app (COR-001) ----------

{
  const { gamePhase } = Insights;
  assert.strictEqual(typeof gamePhase, "function");
  const phaseOf = (fen) => gamePhase(fen);
  assert.strictEqual(phaseOf(Chess.START_FEN), "opening", "the start position");
  assert.strictEqual(phaseOf("r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4"), "opening", "Ruy Lopez, move 4");
  assert.strictEqual(phaseOf("r1bq1rk1/pp2bppp/2n1pn2/2pp4/3P1B2/2PBPN2/PP1N1PPP/R2QK2R w KQ - 0 9"), "opening", "every piece still at home-ish, move 9");
  assert.strictEqual(phaseOf("r1bq1rk1/pp2bppp/2n1pn2/2pp4/3P1B2/2PBPN2/PP1N1PPP/R2QK2R w KQ - 0 14"), "middlegame", "the same pieces at move 14 are a middlegame");
  assert.strictEqual(phaseOf("rnb1kbnr/ppp2ppp/8/3pp3/8/2N2N2/PPPPPPPP/R1BQKB1R w KQkq - 0 4".replace("PPPPPPPP", "PPPP1PPP")), "opening");
  assert.strictEqual(phaseOf("r1b1kb1r/ppp2ppp/2n2n2/8/3P4/2N2N2/PP3PPP/R1B1KB1R w KQkq - 0 8"), "middlegame", "queens traded on move 7: 44 points, still plenty of pieces");
  // Endgames: bare kings and pawns, rook endings, queen endings, minor-piece endings.
  ["8/8/8/8/8/5k2/8/5K2 w - - 0 60", "4k3/8/4K3/4P3/8/8/8/8 w - - 0 50", "1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 70",
    "8/8/1k6/8/8/2K5/8/7Q w - - 0 70", "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 40", "8/5pk1/6p1/3bn3/8/6P1/5PK1/3B1N2 w - - 0 50",
    "r3r1k1/5ppp/8/8/8/8/5PPP/R3R1K1 w - - 0 30", "3q2k1/5ppp/8/8/8/8/5PPP/R2Q2K1 w - - 0 30"].forEach((fen) => {
    assert.strictEqual(phaseOf(fen), "endgame", fen);
  });
  // Middlegames that used to be called "opening" or "endgame" (COR-001): heavy pieces, move 20+.
  assert.strictEqual(phaseOf("r2q1rk1/1b1nbppp/p2ppn2/1p6/3NP3/1BN1BP2/PPPQ2PP/2KR3R w - - 0 15"), "middlegame");
  assert.strictEqual(phaseOf("2rq1rk1/pp2bppp/2n1pn2/3p4/3P4/2NBPN2/PP2QPPP/2R2RK1 w - - 0 14"), "middlegame");
  assert.strictEqual(phaseOf("r4rk1/1bq2ppp/p2bpn2/1p6/3NP3/1BN1B3/PPP1QPPP/R4RK1 w - - 0 16"), "middlegame", "queens and rooks on, 22 moves in");
  // Inputs: FEN, Chess, the 64 cells (with and without a move number), garbage.
  assert.strictEqual(gamePhase(new Chess()), "opening");
  assert.strictEqual(gamePhase(new Chess().board), "opening", "a board with no move number: material alone");
  assert.strictEqual(gamePhase(new Chess().board, 25), "middlegame", "...and the move number when it is given");
  assert.strictEqual(gamePhase("not a fen"), "middlegame", "unusable input is the neutral phase");
  assert.strictEqual(gamePhase(null), "middlegame");
  assert.strictEqual(gamePhase({}), "middlegame");
  assert.strictEqual(positionFeatures(Chess.START_FEN).phase, gamePhase(Chess.START_FEN), "positionFeatures uses the same function");

  // The classics data's training positions: a real spread, and the data's own `phase` field IS this classifier's answer
  // (the build asks Insights.gamePhase, PX-1), so the agreement is exact, not "about 95 %". The counts are read from the
  // data (it grows with every game added), never hard-coded.
  try {
    delete require.cache[require.resolve(path.join(jsDir, "data", "classics.data.js"))];
    require(path.join(jsDir, "data", "classics.data.js"));
    const games = globalThis.Ludus.ClassicsData.games;
    const counts = { opening: 0, middlegame: 0, endgame: 0 };
    let agree = 0;
    let total = 0;
    games.forEach((game) => game.positions.forEach((position) => {
      const phase = gamePhase(position.fen);
      counts[phase] += 1;
      total += 1;
      if (phase === position.phase) agree += 1;
    }));
    assert.ok(total >= 240, `the classics have ${total} positions`);
    assert.ok(counts.opening >= 20 && counts.middlegame >= 100 && counts.endgame >= 8, `a spread of phases: ${JSON.stringify(counts)}`);
    assert.strictEqual(agree, total, `the classics data phase field must equal Insights.gamePhase on every position (${agree}/${total}; rebuild the data after changing the classifier)`);
    console.log(`  (gamePhase on the classics: ${JSON.stringify(counts)}, agreement with the data field ${agree}/${total})`);
  } catch (error) {
    if (error && error.code !== "MODULE_NOT_FOUND") throw error;
  }
}

{
  // Hanging: the rook is attacked by the queen and only the king's distance matters.
  assert.deepStrictEqual(positionFeatures("4k3/8/8/8/3q4/8/8/3RK3 w - - 0 1").hanging.w, [], "rook defended by the king is not hanging (Qxd1+ Kxd1)");
  const loose = positionFeatures("4k3/8/8/8/3q4/8/8/3R2K1 w - - 0 1");
  assert.deepStrictEqual(loose.hanging.w, ["d1"], "attacked and undefended");
  assert.strictEqual(loose.hangingDetail.w[0].why, "free");
  assert.strictEqual(loose.hangingDetail.w[0].loss, 5);
  // Attacked by a cheaper piece although defended.
  const cheaper = positionFeatures("4k3/8/8/2p5/3N4/8/8/3RK3 w - - 0 1");
  assert.deepStrictEqual(cheaper.hanging.w, ["d4"]);
  assert.strictEqual(cheaper.hangingDetail.w[0].why, "cheaper");
  // An even trade offer, and a defended piece, are not hanging; the loose enemy knight is.
  const trade = positionFeatures("4k3/8/8/5n2/3N4/4P3/4K3/8 w - - 0 1");
  assert.deepStrictEqual(trade.hanging.w, [], "knight defended by a pawn, attacked by a knight");
  assert.deepStrictEqual(trade.hanging.b, ["f5"], "the black knight is attacked by Nd4 and has no defender");
  // A pinned attacker cannot capture, so it does not make anything hang.
  assert.deepStrictEqual(positionFeatures("4k3/4n3/8/5B2/8/8/8/4R1K1 w - - 0 1").hanging.w, [], "Ne7 is pinned to the king by Re1");
}

{
  assert.deepStrictEqual(positionFeatures("8/5k2/8/3P4/8/8/8/6K1 w - - 0 1").passedPawns, { w: ["d5"], b: [] });
  assert.deepStrictEqual(positionFeatures("8/5k2/4p3/3P4/8/8/8/6K1 w - - 0 1").passedPawns, { w: [], b: [] }, "opposed by a pawn on a neighbouring file");
  assert.deepStrictEqual(positionFeatures("6k1/5ppp/8/8/8/8/5PPP/6K1 w - - 0 1").backRankWeak, { w: true, b: true });
  assert.deepStrictEqual(positionFeatures("6k1/5pp1/7p/8/8/8/5PPP/6K1 w - - 0 1").backRankWeak, { w: true, b: false }, "h6 gives Black luft");
  const stalemate = positionFeatures("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1");
  assert.strictEqual(stalemate.isStalemate, true);
  assert.strictEqual(stalemate.isCheckmate, false);
  const mated = positionFeatures("7k/6Q1/6K1/8/8/8/8/8 b - - 0 1");
  assert.strictEqual(mated.isCheckmate, true);
  assert.strictEqual(mated.inCheck, true);
  assert.strictEqual(mated.legalCount, 0);
}

// ---------- analyzeChoice: what went wrong ----------

// Hanging a piece.
{
  const free = analyze("4k3/8/p7/8/8/2N5/8/4K3 w - - 0 1", "c3b5", "e1d2");
  assert.ok(free.tags.includes("hangs_piece"), "Nb5 walks into the a6 pawn");
  assert.strictEqual(free.messages[0].key, "insight.hangs_piece.moved");
  assert.deepStrictEqual({ piece: free.messages[0].raw.piece, sq: free.messages[0].raw.sq, why: free.messages[0].raw.why },
    { piece: "N", sq: "b5", why: "free" });
  assert.ok(free.conceptIds.includes("hanging_piece"));
  assert.ok(/Nb5/.test(text(free, "hangs_piece", "en")) && /b5/.test(text(free, "hangs_piece", "en")), "the message names the move and the square");

  const bishop = analyze("4k3/8/p7/8/8/8/4B3/4K3 w - - 0 1", "e2b5", "e1d2");
  assert.strictEqual(bishop.messages[0].key, "insight.hangs_piece.moved", "a bishop walking into a pawn capture");
  assert.deepStrictEqual({ piece: bishop.messages[0].raw.piece, sq: bishop.messages[0].raw.sq }, { piece: "B", sq: "b5" });
  assert.strictEqual(text(bishop, "hangs_piece", "es"), "Después de Ab5+, tu alfil en b5 parece quedar sin protección, así que probablemente perdés material.");

  const cheaper = analyze("4k3/8/p7/8/8/2NB4/8/4K3 w - - 0 1", "c3b5", "e1d2");
  assert.strictEqual(cheaper.messages[0].raw.why, "cheaper", "defended by the bishop, but a pawn wins the exchange");

  // Not hanging: defended by a pawn against an equal trade, or against a rook.
  assert.ok(!analyze("4k3/8/5n2/8/2P5/2N5/8/4K3 w - - 0 1", "c3d5", "e1d2").tags.includes("hangs_piece"), "Nd5 is defended by c4 (a knight trade is fine)");
  assert.ok(!analyze("3rk3/8/8/8/2P5/2N5/8/4K3 w - - 0 1", "c3d5", "e1d2").tags.includes("hangs_piece"), "a rook does not take a pawn-protected knight");
  assert.ok(!analyze("4k3/4n3/8/8/8/8/2B5/4R1K1 w - - 0 1", "c2f5", "g1f1").tags.includes("hangs_piece"), "the only attacker of f5 is pinned");

  // The move takes away a defender: the piece that hangs is not the one that moved.
  const exposed = analyze("4k3/8/5n2/8/4P3/2N5/8/4K3 w - - 0 1", "c3d5", "e1d2");
  assert.strictEqual(exposed.messages[0].key, "insight.hangs_piece.exposed");
  assert.deepStrictEqual({ piece: exposed.messages[0].raw.piece, sq: exposed.messages[0].raw.sq, why: exposed.messages[0].raw.why },
    { piece: "P", sq: "e4", why: "free" });
  assert.ok(/opened a line or removed a defender/.test(text(exposed, "hangs_piece", "en")));

  // Already in danger and not addressed vs. best saving it.
  const left = analyze("4k3/8/8/8/8/1n6/8/R3K3 w - - 0 1", "e1e2", "a1a3");
  assert.strictEqual(message(left, "hangs_piece").key, "insight.hangs_piece.left");
  assert.ok(left.tags.includes("quiet_best"));
  assert.strictEqual(message(left, "quiet_best").key, "insight.quiet_best.saves", "Ra3 rescues the rook");

  // The best move gives up the same material: not blamed on the user's move.
  const bothHang = analyze("4k3/8/p7/8/8/2N5/8/4K3 w - - 0 1", "c3b5", "c3b5");
  assert.deepStrictEqual(bothHang.tags, [], "user played the best move");
}

// Missed captures.
{
  const free = analyze("4k3/8/8/3b4/8/8/8/3RK3 w - - 0 1", "e1e2", "d1d5");
  assert.deepStrictEqual(free.tags, ["missed_capture"]);
  assert.strictEqual(free.messages[0].key, "insight.missed_capture.free");
  assert.deepStrictEqual({ target: free.messages[0].raw.target, sq: free.messages[0].raw.sq }, { target: "B", sq: "d5" });
  assert.deepStrictEqual(free.conceptIds, ["hanging_piece"]);
  assert.ok(/Rxd5/.test(text(free, "missed_capture", "en")));

  const cheap = analyze("3qk3/8/8/3n4/4P3/8/8/4K3 w - - 0 1", "e1e2", "e4d5");
  assert.strictEqual(message(cheap, "missed_capture").key, "insight.missed_capture.cheaper", "a pawn takes a defended knight");

  // En passant: the message names the pawn that is taken, not the landing square.
  const enPassant = analyze("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1", "e1e2", "e5d6");
  assert.strictEqual(enPassant.messages[0].key, "insight.missed_capture.free");
  assert.deepStrictEqual({ target: enPassant.messages[0].raw.target, sq: enPassant.messages[0].raw.sq }, { target: "P", sq: "d5" });

  // An even trade is not a missed capture.
  assert.ok(!analyze("3rk3/8/8/8/8/8/8/3RK3 w - - 0 1", "e1e2", "d1d8").tags.includes("missed_capture"));
}

// Mates.
{
  const missed = analyze("6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1", "a1a7", "a1a8");
  assert.deepStrictEqual(missed.tags, ["missed_mate", "back_rank"]);
  assert.strictEqual(missed.messages[0].key, "insight.missed_mate.san");
  assert.ok(text(missed, "missed_mate").startsWith("Ra8#"));
  assert.ok(missed.conceptIds.includes("back_rank_mate"));
  assert.ok(!missed.tags.includes("missed_check") && !missed.tags.includes("quiet_best"), "mate in one silences the weaker tags");

  const allowed = analyze("3r2k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1", "a1a4", "h2h3");
  assert.ok(allowed.tags.includes("allows_mate") && allowed.tags.includes("back_rank"));
  assert.strictEqual(allowed.messages[0].key, "insight.allows_mate.san");
  assert.strictEqual(allowed.messages[0].raw.reply, "Rd1#");
  assert.ok(allowed.conceptIds.includes("back_rank_mate"));
  assert.ok(!analyze("3r2k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1", "a1c1", "h2h3").tags.includes("allows_mate"), "Rc1 keeps the back rank covered");

  // A forced mate deeper than one move comes from the engine assessment.
  const deep = analyzeChoice({
    fen: "5r1k/6pp/7N/8/8/8/Q7/K7 w - - 0 1", userUci: "a1b1", bestUci: "a2g8",
    assessment: { isBest: false, winLossPct: 60, reason: "missed_mate", bestScore: 98000, userScore: 300 },
  });
  assert.ok(deep.tags.includes("missed_mate") && !deep.tags.includes("sacrifice_best"), "the mate says it all: the queen sacrifice is a step of the same line");
  assert.strictEqual(message(deep, "missed_mate").key, "insight.missed_mate.forced");
  assert.strictEqual(message(deep, "missed_mate").raw.n, 2);
  assert.ok(/mate in 2 moves or fewer/.test(text(deep, "missed_mate")), "a mate length is an upper bound");
  assert.ok(!deep.tags.includes("quiet_best") && !deep.tags.includes("endgame_technique"), "a forced mate silences the strategic remarks");

  const hint = analyzeChoice({
    fen: "3r2k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1", userUci: "a1c1", bestUci: "h2h3",
    assessment: { isBest: false, winLossPct: 90, reason: "allows_mate", userScore: -98000, bestScore: 0 },
  });
  assert.strictEqual(message(hint, "allows_mate").key, "insight.allows_mate.forced", "a mate in 2 is not visible to a mate-in-one search: the engine assessment supplies it");
  assert.strictEqual(message(hint, "allows_mate").raw.n, 2);
}

// Tactical patterns in the best move.
{
  const FORK = "r3k3/8/8/1N6/8/8/P7/4K3 w - - 0 1";
  const fork = analyzeLine(FORK, "e1e2", ["b5c7", "e8d7", "c7a8"]);
  assert.ok(fork.tags.includes("fork_available"));
  // The geometry alone is not enough: without an engine line that wins something, nothing is said.
  assert.ok(!analyze(FORK, "e1e2", "b5c7").tags.includes("fork_available"), "no engine line, no fork claim");
  assert.ok(!analyzeLine(FORK, "e1e2", ["b5c7", "e8d7", "c7b5"]).tags.includes("fork_available"), "a line that gives the knight back does not win the rook");
  assert.ok(!analyzeLine(FORK, "e1e2", ["b5c7", "e8d7"]).tags.includes("fork_available"), "two plies cannot show the win of the forked piece");
  assert.ok(!fork.tags.includes("missed_check"), "the fork explains the check");
  assert.ok(fork.conceptIds.includes("fork"));
  assert.deepStrictEqual(message(fork, "fork_available").raw.targets, [{ p: "K", sq: "e8" }, { p: "R", sq: "a8" }]);
  assert.ok(/fork/.test(text(fork, "fork_available")) && /rook on a8/.test(text(fork, "fork_available")));
  assert.ok(/doble ataque/.test(text(fork, "fork_available", "es")) && /torre en a8/.test(text(fork, "fork_available", "es")));

  const queenFork = analyzeLine("4k3/8/q7/1N6/8/8/P7/4K3 w - - 0 1", "e1e2", ["b5c7", "e8d7", "c7a6"]);
  assert.ok(queenFork.tags.includes("fork_available"));

  // A "fork" whose forking piece can just be taken is not a fork.
  const unsafe = analyzeLine("r2qk3/8/8/1N6/8/8/P7/4K3 w - - 0 1", "e1e2", ["b5c7", "d8c7", "e1d1"]);
  assert.ok(!unsafe.tags.includes("fork_available"), "the queen on d8 simply takes the knight on c7");
  assert.ok(analyzeLine("r3k3/1p6/8/1N6/8/8/P7/4K3 w - - 0 1", "e1e2", ["b5c7", "e8d7", "c7a8"]).tags.includes("fork_available"), "a pawn on b7 does not cover c7");

  const skewer = analyzeLine("3k3q/8/8/8/8/8/8/R3K3 w - - 0 1", "e1e2", ["a1a8", "d8d7", "a8h8"]);
  assert.ok(skewer.tags.includes("pin_or_skewer"));
  assert.strictEqual(message(skewer, "pin_or_skewer").key, "insight.skewer");
  assert.strictEqual(message(skewer, "pin_or_skewer").raw.behind, "Q");
  assert.ok(skewer.conceptIds.includes("skewer"));

  const pin = analyzeLine("4k3/8/2n5/8/8/8/4B3/4K3 w - - 0 1", "e1d1", ["e2b5", "e8d8", "b5c6"]);
  assert.strictEqual(message(pin, "pin_or_skewer").key, "insight.pin");
  assert.deepStrictEqual({ p: message(pin, "pin_or_skewer").raw.pinned, sq: message(pin, "pin_or_skewer").raw.sq }, { p: "N", sq: "c6" });
  assert.ok(pin.conceptIds.includes("pin"));

  // The knight takes the queen with a discovered check: one explanation of what wins is enough, and the pattern says why.
  const capture = analyzeLine("4k3/5q2/8/4N3/8/8/8/4R1K1 w - - 0 1", "g1g2", ["e5f7", "e8f7", "g1f1"]);
  assert.deepStrictEqual(capture.tags, ["discovered_attack"], "the discovered check explains why the capture wins");
  // The same capture without the pattern is just a capture.
  const plainCapture = analyzeLine("4k3/8/8/3b4/8/8/8/3RK3 w - - 0 1", "e1e2", ["d1d5", "e8e7", "e1f2"]);
  assert.deepStrictEqual(plainCapture.tags, ["missed_capture"]);
  const DISCOVERED = "4k3/8/3q4/4N3/8/8/8/4R1K1 w - - 0 1";
  const discovered = analyzeLine(DISCOVERED, "g1g2", ["e5c4", "e8f7", "c4d6"]);
  assert.ok(discovered.tags.includes("discovered_attack"), "Nc4+ uncovers the rook's check and attacks the queen");
  assert.ok(discovered.conceptIds.includes("discovered_attack"));
  assert.ok(!analyze(DISCOVERED, "g1g2", "e5c4").tags.includes("discovered_attack"), "no engine line, no claim");
  assert.ok(!analyzeLine(DISCOVERED, "g1g2", ["e5c4", "e8f7", "g1f1"]).tags.includes("discovered_attack"), "the line does not win the queen");
}

// Sacrifices, quiet moves, checks, promotions.
{
  const sacrifice = analyze("5r1k/6pp/7N/8/8/8/Q7/K7 w - - 0 1", "a1b1", "a2g8");
  assert.ok(sacrifice.tags.includes("sacrifice_best"));
  assert.ok(!sacrifice.tags.includes("quiet_best"));
  assert.strictEqual(moveFeatures("5r1k/6pp/7N/8/8/8/Q7/K7 w - - 0 1", "a2g8").sacrifice, true, "a queen for nothing");
  assert.strictEqual(moveFeatures("6k1/pp3ppp/2n5/8/4B3/8/PPP2PPP/R3K3 w - - 0 1", "e4c6").sacrifice, false, "an even bishop-for-knight trade");
  assert.strictEqual(moveFeatures("6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1", "a1a8").sacrifice, false, "mate is never a sacrifice");
  assert.strictEqual(moveFeatures("6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1", "a1a8").mate, true);
  assert.strictEqual(moveFeatures("6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1", "a1a9"), null, "illegal move -> null");

  // Quiet best move only when the user went for a forcing move, or there is a reason.
  const forcing = analyze("4k3/p7/8/8/8/8/8/R3K3 w - - 0 1", "a1a7", "e1f1");
  assert.ok(forcing.tags.includes("quiet_best"));
  assert.strictEqual(message(forcing, "quiet_best").key, "insight.quiet_best.generic");
  const plain = analyze("4k3/p7/8/8/8/8/8/R3K3 w - - 0 1", "e1d1", "e1f1", { assessment: { isBest: false, winLossPct: 5 } });
  assert.deepStrictEqual(plain.tags, [], "two quiet moves: nothing to teach");
  assert.strictEqual(plain.messages[0].key, "insight.no_clear_reason", "we say so instead of inventing a reason");
  // When the move was clearly worse we do not reassure: no "it may only be positional".
  const clearlyWorse = analyze("4k3/p7/8/8/8/8/8/R3K3 w - - 0 1", "e1d1", "e1f1");
  assert.strictEqual(clearlyWorse.messages[0].key, "insight.no_clear_reason.big");
  assert.ok(!/positional/i.test(renderMessage(clearlyWorse.messages[0], "en")) && !/posicional/i.test(renderMessage(clearlyWorse.messages[0], "es")));
  assert.ok(/clearly better/.test(renderMessage(clearlyWorse.messages[0], "en")));

  // A check that leads nowhere is not worth a habit tip (CNT-009): the tag needs an engine line that wins or mates.
  const check = analyze("4k3/8/8/8/8/8/8/4KB2 w - - 0 1", "e1d2", "f1b5");
  assert.deepStrictEqual(check.tags, [], "Bb5+ wins nothing");
  assert.strictEqual(check.messages[0].key, "insight.no_clear_reason.big");
  const harmless = analyzeLine("4k3/8/8/8/8/8/8/4KB2 w - - 0 1", "e1d2", ["f1b5", "e8e7", "e1d2"]);
  assert.deepStrictEqual(harmless.tags, [], "a line that wins nothing does not make the check matter");

  const promotion = analyze("8/4P1k1/8/8/8/8/8/4K3 w - - 0 1", "e1d2", "e7e8q");
  assert.deepStrictEqual(promotion.tags, ["missed_promotion"]);
}

// Strategic themes.
{
  const dev = analyze("r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4", "f3g5", "e1g1");
  assert.deepStrictEqual(dev.tags, ["development"]);
  assert.strictEqual(dev.messages[0].key, "insight.development.twice");
  assert.ok(dev.conceptIds.includes("development_center"));
  // A central pawn move or a developing move is not blamed.
  assert.ok(!analyze("r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4", "d2d3", "e1g1").tags.includes("development"));
  assert.ok(!analyze("r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4", "b1c3", "e1g1").tags.includes("development"));

  const shelter = analyze("r4rk1/pp3ppp/2p1p3/q7/8/2N1PN2/PP3PPP/R2Q1RK1 w - - 0 1", "g2g4", "a2a3");
  assert.ok(shelter.tags.includes("king_safety"));
  assert.strictEqual(message(shelter, "king_safety").raw.sq, "g2");
  assert.ok(!analyze("r4rk1/pp3ppp/2p1p3/q7/8/2N1PN2/PP3PPP/R2Q1RK1 w - - 0 1", "a2a3", "g2g4").tags.includes("king_safety"));

  const king = analyze("8/pp3k2/2p5/8/8/2P5/PP3K2/8 w - - 0 1", "b2b3", "f2e3");
  assert.deepStrictEqual(king.tags, ["endgame_technique"]);
  assert.strictEqual(king.messages[0].key, "insight.endgame.king");
  const passed = analyze("8/5k2/8/3P4/8/8/8/6K1 w - - 0 1", "g1f2", "d5d6");
  assert.strictEqual(passed.messages[0].key, "insight.endgame.passed");
  assert.ok(passed.conceptIds.includes("passed_pawn"));

  const seventh = analyze("r5k1/pp3ppp/5n2/8/8/3B4/PP3PPP/2R3K1 w - - 0 1", "g1f1", "c1c7");
  assert.deepStrictEqual(seventh.tags, ["open_file"]);
  assert.strictEqual(seventh.messages[0].key, "insight.open_file.seventh");
  const onto = analyze("4k3/pp3ppp/8/8/8/8/PP3PPP/1R2K3 w - - 0 1", "a2a3", "b1d1");
  assert.strictEqual(onto.messages[0].key, "insight.open_file");
  assert.strictEqual(onto.messages[0].raw.file, "d");

  const outpost = analyze("4k3/ppp3pp/8/8/3P4/5N2/PPP2PPP/4K3 w - - 0 1", "a2a3", "f3e5");
  assert.deepStrictEqual(outpost.tags, ["outpost"]);
  assert.ok(outpost.conceptIds.includes("outpost"));
  // Not an outpost when an enemy pawn can still challenge the square.
  assert.ok(!analyze("4k3/ppp2pp1/8/8/3P4/5N2/PPP2PPP/4K3 w - - 0 1", "a2a3", "f3e5").tags.includes("outpost"), "the f7 pawn can play f6");

  const trade = analyze("6k1/pp3ppp/2n5/8/4B3/8/PPP2PPP/R3K3 w - - 0 1", "e1d2", "e4c6");
  assert.deepStrictEqual(trade.tags, ["trade_when_ahead"]);
  assert.ok(trade.conceptIds.includes("trade_when_ahead"));
}

// ---------- analyzeChoice: why a good move is good ----------

{
  const { GOOD_TAGS } = Insights;
  GOOD_TAGS.forEach((tag) => {
    assert.ok(!TAGS.includes(tag), `${tag} labels a reason, it is not a mistake theme`);
    ["es", "en"].forEach((lang) => assert.notStrictEqual(i18n.t(tagLabelKey(tag), null, lang), i18n.t("insight.tag.other", null, lang), `${tag} has a ${lang} label`));
  });

  // The person played the first move of the engine's line, which is the best one.
  const praise = (fen, pv, score) => {
    const result = analyzeChoice({ fen, userUci: pv[0], bestUci: pv[0], assessment: { isBest: true }, lines: [{ uci: pv[0], score, pv }] });
    assert.ok(!result.error, result.error);
    assert.strictEqual(result.verdict, "same");
    assert.deepStrictEqual([result.tags, result.conceptIds], [[], []], "a good move never counts as a weak theme");
    assert.ok(result.messages.length <= 2, "two reasons at most");
    return result;
  };
  const keys = (result) => result.messages.map((entry) => entry.key.replace("insight.good.", ""));
  const read = (result, lang) => renderMessages(result.messages, lang);

  // Morphy's queen sacrifice against Paulsen: which piece, who can take it and what comes next.
  const queen = praise("4r1k1/p1pb1ppp/Qbp1r3/8/1P6/2Pq1B2/R2P1PPP/2B2RK1 b - - 0 17", ["d3f3", "g2f3", "e6g6", "g1h1", "d7h3"], 240);
  assert.strictEqual(read(queen, "es")[0], "Entregás la dama de f3: el peón de g2 puede capturar. Si gxf3, el motor sigue con Tg6+.");
  assert.strictEqual(read(queen, "en")[0], "You give up the queen on f3: the pawn on g2 can take it. After gxf3, the engine continues Rg6+.");

  // Fischer's 17...Be6: the queen was already attacked and stays there; the engine declines it.
  const left = praise("r3r1k1/pp3pbp/1qp3p1/2B5/2BP2b1/Q1n2N2/P4PPP/3R1K1R b - - 3 17", ["g4e6", "a3c3", "b6c5", "d4c5", "g7c3", "c4e6"], 183);
  assert.deepStrictEqual(keys(left), ["left.declined", "threat"]);
  assert.strictEqual(read(left, "en")[0], "You leave the queen on b6, where the bishop on c5 can take it, but the engine prefers Qxc3.");

  // A piece given away in a lost position is not an offer.
  const HANGS = "4k3/8/p7/8/8/2N5/8/4K3 w - - 0 1";
  assert.deepStrictEqual(keys(praise(HANGS, ["c3b5", "a6b5"], -400)), []);

  // Mates: the engine's score gives the length.
  assert.deepStrictEqual(keys(praise("5r1k/6pp/7N/8/8/8/Q7/K7 w - - 0 1", ["a2g8", "f8g8", "h6f7"], 98000)), ["mate.forced", "offer.taken"]);

  // Threats: mate next move, or a piece that was not in danger before.
  const mateNext = praise("6k1/5ppp/8/8/8/8/5PPP/1R4K1 b - - 0 1", ["h7h6"], 0);
  assert.deepStrictEqual(keys(mateNext), ["defense.mate"], "the pawn move stops the mate on b8");
  assert.ok(/Rb8#/.test(read(mateNext, "en")[0]) && /Tb8#/.test(read(mateNext, "es")[0]));
  const threat = praise("6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1", ["a1b1"], 300);
  assert.ok(keys(threat).includes("threat.mate"), "Rb1 threatens Rb8#");
  assert.deepStrictEqual(keys(praise("4k3/8/8/3n4/8/8/8/R3K3 w - - 0 1", ["a1a5"], 200)), ["threat"]);

  // Captures, defences, checks, promotions, the only move.
  assert.deepStrictEqual(keys(praise("4k3/8/8/3b4/8/8/8/3RK3 w - - 0 1", ["d1d5", "e8e7", "e1f2"], 500)), ["capture.free"]);
  assert.deepStrictEqual(keys(praise("4k3/8/8/8/8/1n6/8/R3K3 w - - 0 1", ["a1a8"], 300)), ["check.few"], "nothing is said about the rook while the check hides the attack");
  assert.ok(keys(praise("4k3/8/8/8/8/1n6/8/R3K3 w - - 0 1", ["a1a7"], 300)).includes("defense.moved"));
  // "Protects" is said of a defender only: a knight that steps in front of the rook blocks it (Karpov-Kasparov 1985, game 16).
  const defense = (fen, pv, score) => {
    const found = praise(fen, pv, score).messages.find((entry) => /^insight\.good\.defense/.test(entry.key));
    return [renderMessage(found, "es"), renderMessage(found, "en")];
  };
  assert.deepStrictEqual(defense("2r1r3/5pk1/5nbp/8/Np1q1RP1/1P1n2P1/3Q2BP/1N1R3K b - - 4 33", ["f6e4", "h2h3", "e4g3", "h1h2"], 491), [
    "Ce4 tapa el ataque a tu dama de d4, que se podía perder.", "Ne4 blocks the attack on your queen on d4, which could be lost.",
  ]);
  assert.deepStrictEqual(defense("r1b2rk1/1pp2pbp/1n2p1p1/p3P3/PqB1Q3/5N1P/1PP2PP1/R1B1R1K1 w - - 8 18", ["b2b3", "b6c4", "b3c4", "f8e8"], 101), [
    "b3 protege tu alfil de c4, que se podía perder.", "b3 protects your bishop on c4, which could be lost.",
  ]);
  assert.deepStrictEqual(defense("r3kb2/ppp3pr/2p5/4pP2/5B2/6K1/PPPR1P2/R7 w - - 0 26", ["a1e1", "f8d6", "f4e5", "d6e5"], 171), [
    "Con Te1, tu alfil de f4 ya no se pierde.", "After Re1, your bishop on f4 can no longer be lost.",
  ]);
  assert.ok(keys(praise("8/P6k/8/8/8/8/8/K7 w - - 0 1", ["a7a8q"], 900)).includes("promotion"));
  assert.deepStrictEqual(keys(praise("k7/8/8/8/8/8/1r6/K7 w - - 0 1", ["a1b2"], 0)), ["only"]);

  // Nothing to verify, nothing said.
  assert.deepStrictEqual(praise("4k3/7p/8/8/8/8/7P/4K3 w - - 0 1", ["h2h3"], 0).messages, []);

  // The seventh rank only "attacks pawns" when there is one to attack.
  assert.ok(!praise("8/b4k2/8/1R5p/5P2/3qP1P1/4NK2/8 w - - 0 1", ["b5b7", "f7g8", "b7a7"], 20).messages.some((entry) => entry.key === "insight.open_file.seventh"));

  // A move as good as the best: "solid" first, then one reason from its own line.
  const FREE = "4k3/8/8/3b4/8/8/8/3RK3 w - - 0 1";
  const solid = analyzeChoice({ fen: FREE, userUci: "d1d5", bestUci: "e1e2", assessment: { isBest: true }, lines: [line("d1d5", "e8e7", "e1f2")] });
  assert.deepStrictEqual(solid.messages.map((entry) => entry.key), ["insight.solid", "insight.good.capture.free"]);
  assert.deepStrictEqual(solid.tags, ["solid"]);

  // Quieter reasons. Each one next to a twin position where its fact is false and it has to stay silent.
  const has = (key, fen, pv, score) => keys(praise(fen, pv, score === undefined ? 20 : score)).includes(key);
  const says = (key, fen, pv) => {
    const result = praise(fen, pv, 20);
    const found = result.messages.find((entry) => entry.key === `insight.good.${key}`);
    assert.ok(found, `${key} is said of ${pv[0]} in ${fen}: ${keys(result)}`);
    return [renderMessage(found, "es"), renderMessage(found, "en")];
  };

  // Trades, told by the recapture of the line.
  assert.deepStrictEqual(says("trade.defender", "r2q1rk1/pp2ppbp/2p2np1/6B1/n2PP1b1/Q1N2N2/PP3PPP/3RKB1R b K - 8 12", ["a4c3", "b2c3", "f6e4", "g5e7"]), [
    "Cxc3 captura el caballo de c3, que defendía el peón de e4: el motor sigue con Cxe4.",
    "Nxc3 captures the knight on c3, which defended the pawn on e4: the engine continues Nxe4.",
  ]);
  const MARSHALL = "5k2/p1p4R/1pr3p1/3p1nP1/P2P1P2/2PB1K2/8/8 w - - 3 34";
  assert.deepStrictEqual(says("trade.passed", MARSHALL, ["d3f5", "g6f5", "f3g3"]), [
    "Si el rival recaptura con gxf5, te queda un peón pasado en g5.", "If your opponent recaptures with gxf5, you get a passed pawn on g5.",
  ]);
  assert.ok(!has("trade.passed", MARSHALL, ["d3f5"]), "no recapture in the line, no claim about it");
  assert.ok(!has("trade.passed", MARSHALL.replace("5k2/p1p4R", "5k2/p1p3pR"), ["d3f5", "g6f5", "f3g3"]), "a pawn on g7 still stops the g-pawn");
  const PINS = "r3k2r/ppp1bppp/2n5/3q2B1/3P4/5N2/PP3PPP/R2Q1RK1 w kq - 0 13";
  assert.ok(/Te1 clava el caballo de e7 contra el rey/.test(says("trade.pin", PINS, ["g5e7", "c6e7", "f1e1", "f7f6"])[0]));
  assert.ok(!has("trade.pin", PINS, ["g5e7", "c6e7", "a1c1", "f7f6"]), "a rook on c1 pins nothing");
  const TEMPO = "rnbqkb1r/ppp2ppp/3p1n2/4p3/2PPP3/2N5/PP3PPP/R1BQKBNR b KQkq e3 0 4";
  assert.ok(has("trade.tempo", TEMPO, ["e5d4", "d1d4", "b8c6", "d4d1"]));
  assert.ok(!has("trade.tempo", TEMPO, ["e5d4", "d1d4", "f8e7", "g1f3"]), "the bishop on e7 does not attack the queen");
  assert.ok(has("trade.rim", "rn1q1rk1/p4ppp/bp3n2/2pp4/3P4/P1PBP3/4NPPP/R1BQ1RK1 w - - 2 11", ["d3a6", "b8a6", "d1d3"]));
  const TWO_ROOKS = "2rr4/5pkp/4pp2/pp6/3bq3/PP1N2P1/2QRPP1P/2R3K1 w - - 4 26";
  assert.deepStrictEqual(says("trade.queen", TWO_ROOKS, ["c2c8", "d8c8", "c1c8"])[1], "Qxc8 trades the queen for both rooks: Rxc8 and Rxc8.");
  assert.ok(!has("trade.queen", TWO_ROOKS, ["c2c8", "d8c8", "g1f1"]), "one rook is not both");
  // An even trade is not an offer: the cheaper capture the engine passes over is.
  assert.ok(!has("offer.taken", "5rk1/pp4pp/4p3/2R3Q1/3n4/2q4r/P1P2PPP/5RK1 b - - 1 23", ["c3e3", "g5e3", "h3e3", "c5c7"], 459));

  // Pawns that could be won or lost.
  assert.deepStrictEqual(says("threat", "4k3/8/8/8/4p3/8/4P3/3RK3 w - - 0 1", ["d1d4", "e8e7"]), ["Td4 amenaza el peón de e4.", "Rd4 threatens the pawn on e4."]);
  assert.ok(!has("threat", "4k3/8/8/3p4/4p3/8/4P3/3RK3 w - - 0 1", ["d1d4", "e8e7"]), "a defended pawn is not threatened by a rook");
  assert.deepStrictEqual(says("threat.several", "rn1qkb1r/ppp2ppp/5n2/4p3/2B1P3/5Q2/PPP2PPP/RNB1K2R w KQkq - 2 7", ["f3b3", "f8c5"]), [
    "Db3 amenaza a la vez el peón en b7 y el peón en f7.", "Qb3 threatens the pawn on b7 and the pawn on f7 at once.",
  ]);
  const EPAWN = "4k3/8/8/4r3/4P3/8/8/3BK3 w - - 0 1";
  assert.ok(has("defense", EPAWN, ["d1c2", "e8e7"]), "Bc2 defends the pawn on e4");
  assert.ok(!has("defense", EPAWN, ["d1g4", "e8e7"]), "Bg4 does not");
  assert.ok(!has("defense", "4k3/8/3r4/8/4P3/8/8/3BK3 w - - 0 1", ["d1c2", "e8e7"]), "nobody attacked it");
  assert.ok(has("defense.capture", "rnbqkbnr/ppp2ppp/8/3p4/4Pp2/5N2/PPPP2PP/RNBQKB1R w KQkq d6 0 4", ["e4d5", "f8e7"]));
  assert.ok(has("defense.attacker", "r1bq1rk1/1pp1ppbp/1n4p1/p3P3/P2n4/1B3N1P/1PP1QPP1/RNB2RK1 w - - 0 12", ["f3d4", "d8d4", "f1e1"]));

  // Passed pawns.
  const PASSER = "4rrk1/5ppp/R7/1P1B4/1b4P1/2N2Q2/2KB2P1/6q1 w - - 1 33";
  assert.deepStrictEqual(says("passed", PASSER, ["b5b6", "g8h8"])[0], "b6 avanza el peón pasado: queda a 2 pasos de coronar.");
  assert.ok(!has("passed", PASSER.replace("5ppp", "p4ppp"), ["b5b6", "g8h8"]), "a pawn on a7 can stop it");
  assert.ok(has("passed.last", "4rrk1/5pp1/RP5p/3B4/6P1/2B2Q2/2K3P1/6q1 w - - 0 35", ["b6b7", "g1e3"]));
  const BLOCK = "r2qr1k1/5ppp/p4n2/1pbP1bB1/1n6/N1N2B2/PP1Q1PPP/3R1RK1 b - - 1 16";
  assert.ok(/peón pasado de d5/.test(says("blockade", BLOCK, ["d8d6", "g5f4"])[0]));
  assert.ok(!has("blockade", BLOCK.replace("5ppp", "4pppp"), ["d8d6", "g5f4"]), "with a black pawn on e7 the d-pawn is not passed");
  const MARCH = "5k2/p1p4R/1pr5/3p1pP1/P2P1P2/2P2K2/8/8 w - - 0 35";
  assert.ok(/llega a g6/.test(says("king.passed", MARCH, ["f3g3", "c6c3", "g3h4", "a7a6", "h4h5", "b6b5", "h5g6"])[0]));
  assert.ok(!has("king.passed", MARCH, ["f3g3", "c6c3", "g3f2", "a7a6"]), "the line does not take the king there");

  // Files, rooks and the plan of the line.
  const FILE = "r1b2rk1/1p2qppp/p1nbpn2/3p4/1PP5/P1NBPN2/1B1Q1PPP/R3K2R b KQ - 6 11";
  assert.deepStrictEqual(says("file.next", FILE, ["d5c4", "d3c4", "f8d8"])[1], "dxc4 opens the d-file, and the engine's line occupies it with Rd8.");
  assert.ok(has("rooks.seventh", "1k3r2/p2R2p1/1pR5/2p2P2/2P5/4K3/PP3P1r/8 w - - 6 39", ["c6c7", "f8f5"]));
  const CONNECT = "r2q1rk1/4bppp/p1b1pn2/1p1p4/3P1B2/1QN3PP/PP2PPB1/2R2RK1 b - - 0 14";
  assert.ok(has("rooks.connected", CONNECT, ["d8d7", "c3b1"]));
  assert.ok(!has("rooks.connected", CONNECT.replace("r2q1rk1", "rn1q1rk1"), ["d8d7", "c3b1"]), "a knight on b8 is still between them");
  const BREAK = "4rrk1/2p2ppp/p7/1p6/3P2P1/1BP4Q/PPKB1bP1/RN3q2 w - - 8 25";
  assert.ok(/prepara axb5, que deja la columna a sin peones propios para tu torre de a1/.test(says("break.file", BREAK, ["a2a4", "c7c5", "d4c5", "f2c5", "a4b5"])[0]));
  assert.ok(!has("break.file", BREAK, ["a2a4", "c7c5", "d4c5", "f2c5", "b3d5"]), "the line never plays the capture");
  const CLEAR = "r3k2r/pp1qn1pp/2p2p2/8/3P4/5N2/PP2QPPP/2R1R1K1 w kq - 0 17";
  assert.deepStrictEqual(says("clears", CLEAR, ["d4d5", "c6d5", "f3d4"]), [
    "d5 deja libre la casilla d4 para el caballo: la línea del motor sigue con Cd4.", "d5 frees the d4 square for the knight: the engine's line continues Nd4.",
  ]);
  assert.ok(!has("clears", CLEAR, ["d4d5", "c6d5", "f3h4"]), "the knight goes somewhere else");
  assert.ok(!has("clears", CLEAR, ["d4d5"]), "no line, no plan");
  const OPENS = "2kr3r/ppp1qppp/2p2n2/2b2b2/2P1pP2/1P2P3/PBQPB1PP/RN2K2R b KQ f3 0 10";
  assert.ok(/dama de e7: la línea del motor sigue con Dh4\+/.test(says("opens", OPENS, ["f6g4", "e2g4", "e7h4", "e1f1"])[0]));
  assert.ok(!has("opens", OPENS, ["f6g4", "e2g4", "f5g4", "b1c3"]), "the recapture on g4 was not prepared by leaving f6");
  const PUSH = "r3r1k1/p2q1ppp/1p3n2/n2p4/P1pP4/2P1P1N1/1BQ2PPP/4RRK1 w - - 6 18";
  assert.ok(has("support", PUSH, ["f2f3", "a5b3", "e3e4"]));
  assert.ok(!has("support", PUSH, ["f2f3", "a5b3", "h2h4"]), "h4 has nothing to do with f3");
  const KNIGHT = "r4rk1/1b2bppp/ppq1pn2/2ppB3/5P2/1P1BP1N1/P1PPQ1PP/R4RK1 w - - 0 14";
  assert.ok(has("prepares", KNIGHT, ["g3h5", "f8d8", "h5f6"]));
  assert.ok(!has("prepares", KNIGHT, ["g3h5", "f6h5", "e2h5"]), "a recapture is not a plan");
  assert.ok(has("march", "rqb2rk1/pp2bppp/2nppn2/1N6/4PP2/2N1BQ2/PPP3PP/2KR1B1R w - - 7 11", ["g2g4", "a7a6", "b5d4", "c6d4", "e3d4", "b7b5", "g4g5"]));

  // The king, squares and pins.
  const SHIELD = "r3r1k1/p6p/1p3np1/3p4/q1pP1P2/1nP3N1/1B3QPP/4RRK1 w - - 0 24";
  assert.ok(has("shield", SHIELD, ["f4f5", "e8e1"]));
  assert.ok(!has("shield", SHIELD.replace("r3r1k1", "rk2r3"), ["f4f5", "e8e1"]), "a king on b8 is not behind the g-pawn");
  assert.ok(has("kingside.bishop", "r1b1r1k1/2p2pbp/1pq1p1p1/p3P3/P1P4Q/4BN1P/2P2PP1/R2R2K1 w - - 2 23", ["e3h6", "g7h8", "d1d8"]));
  const B4 = "rnbqkb1r/pppp2pp/4pn2/5p2/3P4/2N2N2/PPP1PPPP/R1BQKB1R w KQkq - 2 4";
  assert.deepStrictEqual(says("prevent.pin", B4, ["a2a3", "f8e7"])[1], "a3 takes the b4 square away from the enemy bishop, which could have pinned your knight on c3 from there.");
  assert.ok(!has("prevent.pin", B4, ["h2h3", "f8e7"]), "h3 does not cover b4");
  assert.ok(!has("prevent.pin", B4.replace("rnbqkb1r/pppp2pp", "rnbqkb1r/ppppp1pp"), ["a2a3", "g7g6"]), "with the bishop shut in there is no pin to prevent");
  assert.ok(has("prevent.check", "2rq1Nk1/pb3pp1/4p3/1p6/3b1Pn1/P1N5/1PQ3PP/R1B2R1K b - - 0 19", ["f7f5", "f8g6"]));
  const PINNED = "k3r3/7p/8/8/8/4N3/5P1P/4K3 w - - 0 1";
  assert.ok(has("unpin", PINNED, ["e1f1", "a8b8"]));
  assert.ok(!has("unpin", PINNED, ["h2h3", "a8b8"]), "the king is still behind the knight");
  assert.ok(!has("unpin", "k3r3/8/8/8/8/4P3/7P/4K3 w - - 0 1", ["e1f1", "a8b8"]), "a pawn pinned along its file could move");
  const POST = "3Q1bk1/1p3p1p/2p3p1/8/2b5/7P/r4nPK/4N3 b - - 0 30";
  assert.ok(has("outpost", POST, ["c4d5", "h2g1"]));
  assert.ok(!has("outpost", POST.replace("r4nPK", "r1P2nPK"), ["c4d5", "h2g1"]), "a white pawn on c2 can still come to c4");
  const CENTER = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  assert.deepStrictEqual(keys(praise(CENTER, ["e2e4", "e7e5"], 30)), ["center"]);
  assert.deepStrictEqual(praise(CENTER, ["h2h4", "e7e5"], 30).messages, []);
  assert.ok(has("center.pair", CENTER.replace("8/8/8/8/PPPPPPPP", "8/8/4P3/8/PPPP1PPP"), ["d2d4", "d7d5"]));
  assert.ok(has("center.attack", "rnbqk2r/pppp2pp/4pb2/5p2/3P4/2N2N2/PPP1PPPP/R2QKB1R w KQkq - 0 6", ["e2e4", "f5e4", "c3e4"]));
  assert.ok(has("undouble", "4k3/p2p3p/4p3/3p4/2P5/2P5/7P/4K3 w - - 0 1", ["c4d5", "e6d5"]));
  assert.ok(!has("undouble", "4k3/p2p3p/4p3/3p4/2PP4/2P5/7P/4K3 w - - 0 1", ["c4d5", "e6d5"]), "the pawns are doubled again, on the d-file");
  assert.ok(has("mobility", "r3k2r/pp1qn1pp/2p2p2/8/3P4/5N2/PP2QPPP/2R1R1K1 w kq - 0 17", ["f3d2", "e8f7"]));
  assert.ok(!has("mobility", "4k3/8/8/8/8/8/7P/4KN2 w - - 0 1", ["f1g3"]), "from 4 squares to 6 is not worth saying");
  // Being mated: nothing to praise.
  assert.deepStrictEqual(praise(CENTER, ["e2e4", "e7e5"], -97000).messages, []);

  // Every classic position: never an error, and most best moves get a reason.
  const positions = globalThis.Ludus.ClassicsData.games.flatMap((game) => game.positions);
  const explained = positions.filter((position) => {
    const best = position.lines[0];
    return praise(position.fen, best.pv, best.score).messages.length > 0;
  }).length;
  assert.ok(explained >= 239, `${explained} of ${positions.length} best moves get a reason`);
  console.log(`  (a reason for ${explained} of the ${positions.length} best moves of the classics)`);
}

// ---------- analyzeChoice: verdicts ----------

{
  // A perfect answer: no tags (nothing went wrong), only the reason why it is good.
  const perfect = analyzeChoice({ fen: "6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1", userUci: "a1a8", bestUci: "a1a8", assessment: { isBest: true } });
  assert.deepStrictEqual(perfect.tags, []);
  assert.deepStrictEqual(perfect.messages.map((entry) => entry.key), ["insight.good.mate"]);
  assert.deepStrictEqual(perfect.conceptIds, []);
  assert.strictEqual(perfect.verdict, "same");
  assert.strictEqual(perfect.features.best.mate, true, "the caller can still read the features of the best move");

  // An equivalent move is "solid" and nothing else.
  const solid = analyzeChoice({ fen: "4k3/8/8/8/8/8/8/R3K3 w - - 0 1", userUci: "a1a2", bestUci: "a1a3", assessment: { isBest: true } });
  assert.deepStrictEqual(solid.tags, ["solid"]);
  assert.strictEqual(solid.messages[0].key, "insight.solid");
  const close = analyzeChoice({ fen: "4k3/8/8/8/8/8/8/R3K3 w - - 0 1", userUci: "a1a2", bestUci: "a1a3", assessment: { isBest: false, winLossPct: 2 } });
  assert.deepStrictEqual(close.tags, ["solid"], "a 2% loss is close enough");
  const byLines = analyzeChoice({
    fen: "4k3/8/8/8/8/8/8/R3K3 w - - 0 1", userUci: "a1a2", bestUci: "a1a3",
    lines: [{ score: 30, pv: ["a1a3"] }, { score: 27, pv: ["a1a2"] }],
  });
  assert.deepStrictEqual(byLines.tags, ["solid"], "no assessment: the engine lines decide");
  const notByLines = analyzeChoice({
    fen: "3r2k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1", userUci: "a1a4", bestUci: "h2h3",
    lines: [{ score: { type: "cp", value: 30 }, pv: ["h2h3"] }, { score: { type: "mate", value: -1 }, pv: ["a1a4"] }],
  });
  assert.ok(notByLines.tags.includes("allows_mate"), "engine-style score objects are understood");

  // Time.
  const timedOut = analyzeChoice({ fen: "6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1", userUci: null, bestUci: "a1a8", assessment: { reason: "timeout" } });
  assert.ok(timedOut.tags.includes("time_trouble"));
  assert.strictEqual(message(timedOut, "time_trouble").key, "insight.time_trouble.out");
  assert.strictEqual(timedOut.verdict, "nomove");
  const slow = analyze("4k3/8/8/3b4/8/8/8/3RK3 w - - 0 1", "e1e2", "d1d5", { timing: { timeSpentMs: 9000, limitMs: 10000 } });
  assert.deepStrictEqual(slow.tags, ["missed_capture", "time_trouble"]);
  assert.ok(!analyze("4k3/8/8/3b4/8/8/8/3RK3 w - - 0 1", "e1e2", "d1d5", { timing: { timeSpentMs: 2000, limitMs: 10000 } }).tags.includes("time_trouble"));
  const skipped = analyzeChoice({ fen: "4k3/8/8/3b4/8/8/8/3RK3 w - - 0 1", userUci: null, bestUci: "d1d5", assessment: { reason: "skip" } });
  assert.deepStrictEqual(skipped.tags, ["missed_capture"], "skipping is not time trouble");
}

// ---------- analyzeChoice: shape, limits, robustness ----------

{
  const rich = analyzeLine("r3k3/8/8/1N6/8/8/P7/4K3 w - - 0 1", "e1e2", ["b5c7", "e8d7", "c7a8"]);
  assert.ok(rich.messages.length >= 1 && rich.messages.length <= 3, "at most three messages");
  assert.strictEqual(rich.phase, "endgame");
  rich.messages.forEach((entry) => {
    assert.strictEqual(typeof entry.key, "string");
    assert.ok(entry.key.startsWith("insight."));
    assert.strictEqual(typeof entry.params, "object");
    ["es", "en"].forEach((lang) => {
      const out = renderMessage(entry, lang);
      assert.ok(out.length > 0 && out.length <= 140 && !/[{}]/.test(out), `${lang}: ${out}`);
    });
  });
  assert.deepStrictEqual(rich.tags, ["fork_available"], "the a2 pawn was already attacked before Ke2: too minor to blame on the move");

  // At most 3 messages even when many tags fire; the strongest come first.
  const many = analyze("r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4", "f3g5", "e1g1", { timing: { timedOut: true } });
  assert.ok(many.messages.length <= 3);
  assert.strictEqual(many.tags[0], "development");
  assert.strictEqual(many.tags[many.tags.length - 1], "time_trouble", "time comes last");

  // Every concept id points at a real lesson.
  const conceptIds = new Set();
  [rich, many].forEach((result) => result.conceptIds.forEach((id) => conceptIds.add(id)));
  conceptIds.forEach((id) => assert.ok(Concepts.get(id), `concept ${id} exists`));

  // Language handling: messages carry language-neutral raw params.
  i18n.setLanguage("es", { persist: false });
  const inSpanish = analyze("4k3/8/8/3b4/8/8/8/3RK3 w - - 0 1", "e1e2", "d1d5");
  assert.strictEqual(i18n.t(inSpanish.messages[0].key, inSpanish.messages[0].params), "Txd5 parece ganar el alfil en d5, que está sin protección.", "Spanish notation: T is the rook");
  assert.strictEqual(renderMessage(inSpanish.messages[0], "en"), "Rxd5 looks like it wins the bishop on d5, which has no protection.");
  assert.deepStrictEqual(renderMessages(inSpanish.messages, "es"), ["Txd5 parece ganar el alfil en d5, que está sin protección."]);
  i18n.setLanguage("en", { persist: false });
  assert.strictEqual(renderMessage(inSpanish.messages[0]), "Rxd5 looks like it wins the bishop on d5, which has no protection.", "defaults to the current language");

  // Determinism and no mutation of the input.
  const input = Object.freeze({
    fen: "r3k3/8/8/1N6/8/8/P7/4K3 w - - 0 1", userUci: "e1e2", bestUci: "b5c7",
    assessment: Object.freeze({ isBest: false, winLossPct: 25 }), timing: Object.freeze({ timeSpentMs: 100, limitMs: 90000 }),
  });
  assert.deepStrictEqual(analyzeChoice(input), analyzeChoice(input), "same input, same output");
}

{
  // Bad input never throws.
  const bad = analyzeChoice({ fen: "garbage", userUci: "e2e4", bestUci: "e2e4" });
  assert.deepStrictEqual(bad.tags, []);
  assert.deepStrictEqual(bad.messages, []);
  assert.strictEqual(typeof bad.error, "string");
  assert.deepStrictEqual(analyzeChoice(undefined).tags, []);
  assert.deepStrictEqual(analyzeChoice(null).messages, []);
  const illegal = analyzeChoice({ fen: Chess.START_FEN, userUci: "e2e5", bestUci: "e2e4", assessment: WORSE });
  assert.ok(!illegal.error, "an illegal user move is treated as no move");
  assert.strictEqual(illegal.verdict, "nomove");
  const noBest = analyzeChoice({ fen: "4k3/8/p7/8/8/2N5/8/4K3 w - - 0 1", userUci: "c3b5", bestUci: null, assessment: WORSE });
  assert.ok(!noBest.error && noBest.tags.includes("hangs_piece"), "without a best move we can still see a hanging piece");
}

// ---------- Regression corpus: what the QA content audit found false (CNT-001, 003, 005, 009, 010, 015) ----------

{
  // Real positions of the classic games with Stockfish's lines (scripts/tests/_insights_corpus.json, a fixed
  // fixture from the QA audit): each one was a false or contradictory sentence before.
  const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, "_insights_corpus.json"), "utf8"));
  const byId = {};
  fixture.cases.forEach((entry) => { byId[entry.id] = entry; });
  const settings = Scoring.normalizeSettings({});
  const run = (entry) => {
    const lines = entry.lines;
    if (!entry.user) {
      const assessment = Scoring.assess({ lines, userUci: null, reason: "skip", settings }, {});
      return { assessment, result: analyzeChoice({ fen: entry.fen, userUci: null, bestUci: entry.best, assessment, lines }) };
    }
    const input = { lines, userUci: entry.user.uci, settings };
    let assessment = Scoring.assess(input, {});
    if (assessment.needsEvaluation && entry.user.searched) assessment = Scoring.assess({ ...input, userScore: Scoring.encodeScore(entry.user.searched.score) }, {});
    const result = analyzeChoice({
      fen: entry.fen, userUci: entry.user.uci, bestUci: assessment.bestUci, assessment, lines,
      userPv: entry.user.searched ? entry.user.searched.pv : undefined,
    });
    return { assessment, result };
  };
  const keys = (result) => result.messages.map((entry) => entry.key);
  const sacrifice = (entry) => moveFeatures(entry.fen, entry.best, { lines: entry.lines }).sacrifice;

  // CNT-001 / CNT-007: a missed forced mate that keeps +15 is never "a solid alternative, nearly as good".
  {
    const { assessment, result } = run(byId["mate-kept-win"]);
    assert.strictEqual(assessment.reason, "missed_mate");
    assert.ok(assessment.winLossPct < 3, `the win% says almost nothing was lost (${assessment.winLossPct})`);
    assert.strictEqual(assessment.keptWin, true);
    assert.strictEqual(result.verdict, "worse", "a missed mate is never equivalent or close");
    assert.ok(!keys(result).includes("insight.solid") && !keys(result).includes("insight.close"), keys(result).join());
    assert.ok(result.tags.includes("missed_mate") && /forced mate in \d+ moves or fewer/.test(renderMessage(result.messages[0], "en")), renderMessage(result.messages[0], "en"));
    assert.ok(result.messages.length <= 2, "two messages at most when a mate explains the answer");
    assert.ok(assessment.points > 3 && assessment.points < 7, `a clean miss that keeps the win: ${assessment.points}`);
    assert.strictEqual(assessment.qualityCode, "interesting");
  }

  // CNT-005 / CNT-015: no "sacrifice" where nothing is given up; queen sacrifices for a mate are found.
  ["sac-false-bxf7", "sac-false-rg7", "sac-false-nd4", "sac-false-rd7"].forEach((id) => {
    assert.strictEqual(sacrifice(byId[id]), false, `${id}: ${byId[id].note}`);
    const { result } = run(byId[id]);
    assert.ok(!result.tags.includes("sacrifice_best"), `${id}: ${keys(result).join()}`);
  });
  ["queen-sac-mate", "queen-sac-mate-2"].forEach((id) => {
    assert.strictEqual(sacrifice(byId[id]), true, `${id}: ${byId[id].note}`);
    assert.ok(run(byId[id]).result.features.best.sacrifice, `${id}: the analysis says it too`);
  });
  assert.strictEqual(sacrifice(byId["queen-offer-declined"]), false, "an offer the engine's best defence declines is no sacrifice along its line");
  // Without a line only the settled reply can be looked at: a queen given away for nothing is still one.
  assert.strictEqual(moveFeatures("5r1k/6pp/7N/8/8/8/Q7/K7 w - - 0 1", "a2g8").sacrifice, true);

  // CNT-010: "wins the rook" for queen-for-two-rooks, "wins the pawn" in a lost position, a fork that wins nothing.
  assert.ok(!run(byId["cap-false-qxc8"]).result.tags.includes("missed_capture"), "Qxc8 is queen for two rooks");
  assert.ok(!run(byId["cap-false-qxd5"]).result.tags.includes("missed_capture"), "Qxd5 loses material along the line");
  ["fork-false-qa2", "fork-false-qa4"].forEach((id) => assert.ok(!run(byId[id]).result.tags.includes("fork_available"), `${id}: ${byId[id].note}`));
  // CNT-009: a check that is not the point is not advised; one that is says "before you play X" after a capture.
  assert.ok(!run(byId["check-false-re7"]).result.tags.includes("missed_check"));
  {
    const { result } = run(byId["check-after-capture"]);
    assert.strictEqual(message(result, "missed_check").key, "insight.missed_check.after");
    assert.strictEqual(renderMessage(message(result, "missed_check"), "en"), "Before you play Nxd1, it is worth looking at every check: Ne2+ gives check.");
    assert.strictEqual(renderMessage(message(result, "missed_check"), "es"), "Antes de jugar Cxd1, conviene mirar todos los jaques: Ce2+ da jaque.", "Spanish letters: C is the knight");
    assert.ok(!/quiet|tranquil/.test(renderMessage(message(result, "missed_check"), "en")), "a capture is not a quiet move");
  }

  // CNT-003: a move that loses ten points by force is not "no simple tactic": the engine's line says what it costs.
  {
    const { result } = run(byId["tactic-bf1"]);
    assert.ok(result.tags.includes("loses_material"), keys(result).join());
    assert.ok(!keys(result).some((key) => key.startsWith("insight.no_clear_reason")));
    assert.ok(/costs you material: about \d+ points/.test(renderMessage(result.messages[0], "en")), renderMessage(result.messages[0], "en"));
  }

  // Every case: at most three messages, nothing contradictory next to a mistake, every sentence renders in both languages.
  fixture.cases.forEach((entry) => {
    const { result, assessment } = run(entry);
    assert.ok(!result.error, `${entry.id}: ${result.error}`);
    assert.ok(result.messages.length <= 3, `${entry.id}: ${keys(result).join()}`);
    if (result.verdict === "worse" || result.verdict === "nomove") assert.ok(!result.tags.includes("solid"), `${entry.id}: no "solid" next to a mistake`);
    renderMessages(result.messages, "es").concat(renderMessages(result.messages, "en")).forEach((out) => assert.ok(out && !/[{}]/.test(out), `${entry.id}: ${out}`));
    assert.ok(Number.isFinite(assessment.points));
  });
}

// ---------- Stalemate, a mate allowed sooner, and the reason of the best move on a miss ----------

{
  // A stalemate that throws the win away says so first, and nothing about winning material or looking at checks (chess-2).
  const keysOf = (result) => result.messages.map((entry) => entry.key);
  const pawn = analyzeChoice({
    fen: "k7/P7/8/1K6/8/8/7P/8 w - - 0 1", userUci: "b5b6", bestUci: "h2h4",
    assessment: { isBest: false, winLossPct: 48, reason: "ok", bestScore: 900, userScore: 0 },
    lines: [{ uci: "h2h4", score: 900, pv: ["h2h4", "a8a7", "h4h5", "a7b7", "h5h6", "b7c7", "h6h7", "c7d7"] }], userPv: ["b5b6"],
  });
  assert.deepStrictEqual(pawn.tags, ["stalemate"]);
  assert.deepStrictEqual(keysOf(pawn), ["insight.stalemate"]);
  assert.ok(/ahogado/.test(renderMessage(pawn.messages[0], "es")) && /stalemate, a draw/.test(renderMessage(pawn.messages[0], "en")));
  const queen = analyzeChoice({
    fen: "7k/8/5K2/8/8/8/P7/6Q1 w - - 0 1", userUci: "g1g6", bestUci: "g1g7",
    assessment: { isBest: false, winLossPct: 50, reason: "missed_mate", bestScore: Scoring.encodeScore({ type: "mate", value: 1 }), userScore: 0 },
    lines: [line("g1g7")], userPv: ["g1g6"],
  });
  assert.deepStrictEqual(keysOf(queen), ["insight.stalemate", "insight.good.mate"], "the mate is named, without the advice to look at checks");
  assert.deepStrictEqual(queen.tags, ["stalemate", "missed_mate"]);
  // The same draw found by the losing side is the best move, and its reason.
  const saved = analyzeChoice({ fen: "k7/P7/8/1K6/8/8/7P/8 w - - 0 1", userUci: "b5b6", bestUci: "b5b6", assessment: { isBest: true, winLossPct: 0, reason: "ok" } });
  assert.deepStrictEqual([keysOf(saved), saved.tags], [["insight.good.stalemate"], []]);

  // The learner is the one being mated: the mate allowed at once is named, never "your move also leads to a forced mate" (chess-4).
  const lost = (userUci, n) => analyzeChoice({
    fen: "6k1/5ppp/8/8/8/2q5/r4PPP/6K1 w - - 0 1", userUci, bestUci: "g2g3",
    assessment: {
      isBest: false, winLossPct: 0, reason: "ok", mateExtraMoves: 4 - n,
      bestScore: Scoring.encodeScore({ type: "mate", value: -4 }), userScore: Scoring.encodeScore({ type: "mate", value: -n }),
    },
  });
  const atOnce = lost("f2f4", 1);
  assert.deepStrictEqual([keysOf(atOnce), atOnce.tags], [["insight.allows_mate.san"], ["allows_mate"]]);
  assert.ok(/^After f4, the opponent has Q[a-h]1#/.test(renderMessage(atOnce.messages[0], "en")), renderMessage(atOnce.messages[0], "en"));
  assert.deepStrictEqual(keysOf(lost("h2h3", 3)).filter((key) => key === "insight.slower_mate"), []);
}

{
  // A miss gets the reason the best move would have got, not the stock sentence (learning-3).
  require(path.join(jsDir, "classics.js"));
  const miss = (id, ply, san) => {
    const position = globalThis.Ludus.Classics.positions(id).find((entry) => entry.classic.ply === ply);
    const { lines } = position.reference;
    const user = lines.find((entry) => entry.san === san);
    const assessment = Scoring.assess({ lines, userUci: user.uci, hintsUsed: 0 }, {});
    return analyzeChoice({ fen: position.fen, userUci: user.uci, bestUci: lines[0].uci, lines, assessment, userPv: user.pv });
  };
  const says = (result, lang) => renderMessages(result.messages, lang || "en");
  const short = miss("short-timman-1991", 44, "Rd4");
  assert.deepStrictEqual(says(short), ["Bh6 attacks the bishop on g7, which stands next to the enemy king and shelters it."]);
  assert.deepStrictEqual(short.tags, [], "the reason of the best move is not a theme that went wrong");
  assert.deepStrictEqual(says(miss("evergreen-1852", 14, "Re1"), "es"), ["Db3 amenaza el peón de f7."]);
  // A sacrifice is told as one, about the move and not about "you", and never as a quiet move.
  const offer = miss("botvinnik-capablanca-1938", 58, "h3");
  assert.strictEqual(says(offer)[0], "Ba3 offers the bishop on a3: the queen on e7 can take it, but the engine prefers Qe8.");
  assert.strictEqual(says(offer, "es")[0], "Aa3 ofrece el alfil de a3: la dama de e7 puede capturar, pero para el motor es mejor De8.");
  assert.deepStrictEqual(says(miss("rotlewi-rubinstein-1907", 39, "Nd5")), ["Ng4 gives up the knight on g4: the queen on e2 can take it. After Qxg4, the engine continues Rxd3."]);
  const both = miss("byrne-fischer-1956", 33, "Nb5");
  assert.deepStrictEqual(both.messages.map((entry) => entry.key), ["insight.loses_material", "insight.good.left.declined.miss"], "next to what the move itself lost");
  [offer, both, short].forEach((result) => assert.ok(!/quiet move|clearly better/.test(says(result).join(" ")), says(result).join(" ")));
  // Every wording for a miss names the best move and does not say that "you" played it.
  const { STRINGS } = Insights.internals;
  Object.keys(STRINGS.es).filter((key) => key.endsWith(".miss")).forEach((key) => {
    assert.ok(STRINGS.es[key.slice(0, -5)], `${key} rewords an existing reason`);
    ["es", "en"].forEach((lang) => assert.ok(/\{best\}/.test(STRINGS[lang][key]) && !/^(You|Ofrecés|Entregás|Dejás)\b/.test(STRINGS[lang][key]), `${lang} ${key}`));
  });
}

// ---------- Claims are checked against the engine's line (CNT-003, 009, 010, 011, 013, 016) ----------

{
  // A missed mate is never "solid", and a slower mate says so.
  const fen = "4k3/8/8/8/8/8/8/R3K3 w - - 0 1";
  const missed = analyzeChoice({ fen, userUci: "a1a2", bestUci: "a1a3", assessment: { isBest: false, winLossPct: 0.4, reason: "missed_mate", bestScore: 97000, userScore: 1900 } });
  assert.strictEqual(missed.verdict, "worse");
  assert.ok(missed.tags.includes("missed_mate") && !missed.tags.includes("solid"));
  const slower = analyzeChoice({ fen, userUci: "a1a2", bestUci: "a1a3", assessment: { isBest: false, winLossPct: 0.2, reason: "ok", mateExtraMoves: 2, bestScore: 97000, userScore: 95000 } });
  assert.deepStrictEqual(slower.tags, ["solid"]);
  assert.strictEqual(slower.messages[0].key, "insight.slower_mate");
  assert.ok(/gets there sooner/.test(renderMessage(slower.messages[0], "en")) && /llega antes/.test(renderMessage(slower.messages[0], "es")));

  // The noise margin: solid below 1.5 win%, close up to 3, explained from 3.
  const verdictAt = (loss) => analyzeChoice({ fen, userUci: "a1a2", bestUci: "a1a3", assessment: { isBest: false, winLossPct: loss, reason: "ok" } });
  assert.strictEqual(verdictAt(1.49).verdict, "equivalent");
  assert.strictEqual(verdictAt(1.5).verdict, "close");
  assert.strictEqual(verdictAt(2.99).verdict, "close");
  assert.strictEqual(verdictAt(3).verdict, "worse");
  assert.strictEqual(verdictAt(2).messages[0].key, "insight.close");
  assert.strictEqual(verdictAt(2.4).messages[0].key, "insight.close");
  assert.deepStrictEqual(verdictAt(2.6).messages, [], "from 2.5 win% 'the gap is small' is no longer said (a second search put such moves clearly further behind)");
  assert.strictEqual(verdictAt(1).messages[0].key, "insight.solid");

  // Mate lengths are upper bounds and only claimed where reliable.
  const posFen = "5r1k/6pp/7N/8/8/8/Q7/K7 w - - 0 1";
  const claim = (n) => analyzeChoice({ fen: posFen, userUci: "a1b1", bestUci: "a2g8", assessment: { isBest: false, winLossPct: 60, reason: "missed_mate", bestScore: Scoring.encodeScore({ type: "mate", value: n }), userScore: 300 } });
  assert.strictEqual(message(claim(8), "missed_mate").key, "insight.missed_mate.forced");
  assert.strictEqual(message(claim(9), "missed_mate").key, "insight.missed_mate.generic", "no length is claimed beyond 8");
  const allows = (n) => analyzeChoice({
    fen: "3r2k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1", userUci: "a1c1", bestUci: "h2h3",
    assessment: { isBest: false, winLossPct: 90, reason: "allows_mate", userScore: Scoring.encodeScore({ type: "mate", value: -n }), bestScore: 0 },
  });
  assert.strictEqual(message(allows(6), "allows_mate").key, "insight.allows_mate.forced");
  assert.strictEqual(message(allows(7), "allows_mate").key, "insight.allows_mate.generic", "a long mate against the user is not reproducible: no number");
  assert.ok(!/\b7\b/.test(renderMessage(message(allows(7), "allows_mate"), "en")));

  // The engine's line decides what is worth saying.
  const fork = "r3k3/8/8/1N6/8/8/P7/4K3 w - - 0 1";
  assert.ok(!analyzeLine(fork, "e1e2", ["b5c7", "e8d7", "c7b5"]).tags.includes("fork_available"), "a line that gives the knight back");
  const tactic = analyzeLine("4k3/8/8/3b4/8/8/8/3RK3 w - - 0 1", "e1e2", ["d1d5", "e8e7", "e1f2"]);
  assert.deepStrictEqual(tactic.tags, ["missed_capture"]);

  // A big loss with nothing found does not reassure; the plain variant keeps the hedge.
  assert.strictEqual(analyze("4k3/p7/8/8/8/8/8/R3K3 w - - 0 1", "e1d1", "e1f1", { assessment: { isBest: false, winLossPct: 7.9 } }).messages[0].key, "insight.no_clear_reason");
  assert.strictEqual(analyze("4k3/p7/8/8/8/8/8/R3K3 w - - 0 1", "e1d1", "e1f1", { assessment: { isBest: false, winLossPct: 8 } }).messages[0].key, "insight.no_clear_reason.big");

  // The user's own line decides "loses material": a counter-capture the exchange count cannot see is not blamed.
  const loses = analyzeChoice({
    fen: "4k3/8/p7/8/8/2N5/8/4K3 w - - 0 1", userUci: "c3b5", bestUci: "e1d2", assessment: WORSE,
    userPv: ["c3b5", "a6b5", "e1d2", "e8d7"],
  });
  assert.ok(loses.tags.includes("hangs_piece"), "the knight really is lost: the line agrees");
  const refuted = analyzeChoice({
    fen: "4k3/8/p7/8/8/2N5/8/4K3 w - - 0 1", userUci: "c3b5", bestUci: "e1d2", assessment: WORSE,
    userPv: ["c3b5", "e8d7", "b5a7", "d7e6"],
  });
  assert.ok(!refuted.tags.includes("hangs_piece"), "a line that keeps the material contradicts the exchange count: nothing is said");

  // At most one tactical explanation and, with a mate, at most two messages.
  const busy = analyzeLine("r3k3/8/8/1N6/8/8/P7/4K3 w - - 0 1", "e1e2", ["b5c7", "e8d7", "c7a8"], { timing: { timeSpentMs: 9500, limitMs: 10000 } });
  assert.ok(busy.messages.length <= 3);
  assert.strictEqual(busy.tags.filter((tag) => ["missed_capture", "fork_available", "pin_or_skewer", "discovered_attack", "tactic_available"].includes(tag)).length, 1);
  assert.strictEqual(message(busy, "time_trouble").key, "insight.time_trouble");
  assert.ok(/You used almost all of the clock/.test(renderMessage(message(busy, "time_trouble"), "en")), "CNT-036: the wording no longer claims the learner was short of time");
  assert.ok(/Usaste casi todo el tiempo/.test(renderMessage(message(busy, "time_trouble"), "es")));

  // A check that the other messages already explain (the back rank, the sacrifice) is not advised again.
  const mateLine = analyzeLine("5r1k/6pp/7N/8/8/8/Q7/K7 w - - 0 1", "a2a3", ["a2g8", "f8g8", "h6f7"]);
  assert.ok(!mateLine.tags.includes("missed_check"), "the back-rank / sacrifice messages already say it");
}

// ---------- Notation: the coach writes the moves the way the person reads them (CNT-006, A11Y-016) ----------

{
  const saved = globalThis.Ludus.Settings;
  try {
    const fen = "4k3/8/8/3b4/8/8/8/3RK3 w - - 0 1";
    const result = analyze(fen, "e1e2", "d1d5");
    assert.strictEqual(result.messages[0].raw.best, "Rxd5", "raw stays English SAN");
    assert.strictEqual(renderMessage(result.messages[0], "en"), "Rxd5 looks like it wins the bishop on d5, which has no protection.");
    assert.strictEqual(renderMessage(result.messages[0], "es"), "Txd5 parece ganar el alfil en d5, que está sin protección.", "R is the king in Spanish notation: the rook is T");
    // The setting wins over the language.
    globalThis.Ludus.Settings = { get: (key) => (key === "notation.style" ? "english" : undefined) };
    assert.strictEqual(renderMessage(result.messages[0], "es"), "Rxd5 parece ganar el alfil en d5, que está sin protección.");
    globalThis.Ludus.Settings = { get: (key) => (key === "notation.style" ? "spanish" : undefined) };
    assert.strictEqual(renderMessage(result.messages[0], "en"), "Txd5 looks like it wins the bishop on d5, which has no protection.");
    // The king, promotions and castling.
    const promo = renderMessage({ key: "insight.missed_promotion", raw: { best: "e8=Q+" } }, "es");
    assert.ok(/e8=D\+/.test(promo), promo);
    assert.ok(/O-O/.test(renderMessage({ key: "insight.king_safety.castle", raw: { best: "O-O" } }, "es")));
    // The moves inside a mate message too ("reply" is the opponent's mate).
    const allowed = analyze("3r2k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1", "a1a4", "h2h3");
    assert.strictEqual(allowed.messages[0].raw.reply, "Rd1#");
    assert.ok(/Td1#/.test(renderMessage(allowed.messages[0], "es")), renderMessage(allowed.messages[0], "es"));
  } finally {
    if (saved === undefined) delete globalThis.Ludus.Settings;
    else globalThis.Ludus.Settings = saved;
  }
}

// ---------- Performance ----------

{
  // A busy middlegame: the whole analysis has to stay far below a frame budget.
  const fen = "r1bq1rk1/pp2bppp/2n1pn2/2pp4/3P1B2/2PBPN2/PP1N1PPP/R2QK2R w KQ - 0 9";
  const runOnce = () => analyzeChoice({ fen, userUci: "f4g5", bestUci: "e1g1", assessment: WORSE });
  assert.ok(!runOnce().error);
  const samples = [];
  for (let i = 0; i < 30; i += 1) {
    const start = process.hrtime.bigint();
    runOnce();
    samples.push(Number(process.hrtime.bigint() - start) / 1e6);
  }
  samples.sort((a, b) => a - b);
  const median = samples[samples.length >> 1];
  assert.ok(median < 15, `analyzeChoice median ${median.toFixed(2)} ms must be < 15 ms`);
  console.log(`  (analyzeChoice on a middlegame: median ${median.toFixed(2)} ms, max ${samples[samples.length - 1].toFixed(2)} ms)`);
}

{
  // With the engine's lines every claim replays the line on the board (8 plies, captures settled): it has to stay
  // a fraction of a frame budget in a crowded position, and a runaway capture tree must not freeze the page.
  const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, "_insights_corpus.json"), "utf8"));
  const samples = [];
  fixture.cases.forEach((entry) => {
    const user = entry.user ? entry.user.uci : null;
    const assessment = entry.user ? Scoring.assess({ lines: entry.lines, userUci: user, settings: Scoring.normalizeSettings({}) }, {}) : { isBest: false, winLossPct: 25 };
    const start = process.hrtime.bigint();
    const result = analyzeChoice({ fen: entry.fen, userUci: user, bestUci: entry.best, assessment, lines: entry.lines });
    if (result.features.best) void result.features.best.sacrifice;
    samples.push(Number(process.hrtime.bigint() - start) / 1e6);
    assert.ok(!result.error);
  });
  samples.sort((a, b) => a - b);
  const median = samples[samples.length >> 1];
  assert.ok(median < 60 && samples[samples.length - 1] < 400, `analysis with engine lines: median ${median.toFixed(1)} ms, max ${samples[samples.length - 1].toFixed(1)} ms`);
  console.log(`  (analyzeChoice with engine lines on ${samples.length} classic positions: median ${median.toFixed(1)} ms, max ${samples[samples.length - 1].toFixed(1)} ms)`);
}

{
  // The English of the app is American (scripts/tests/ui-screens-spelling.test.js has the full list for the screens; these
  // tables are registered by this module, so they are checked here): "center", "favor", "toward".
  const BRITISH = /\b(?:centre|centres|defence|defences|offence|neighbour\w*|colour\w*|favour\w*|towards|analys(?:e|ed|ing)|practis(?:e|ed|ing)|recognis\w*|organis\w*|grey|whilst|learnt|judgement|behaviour\w*)\b/i;
  const table = Insights.internals.STRINGS.en;
  assert.ok(Object.keys(table).length > 80, "the English table is read in full");
  Object.keys(table).forEach((key) => assert.ok(!BRITISH.test(table[key]), `${key}: British spelling "${(table[key].match(BRITISH) || [])[0]}"`));
}

console.log("insights.test.js: all assertions passed");
