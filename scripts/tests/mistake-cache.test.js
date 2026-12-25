"use strict";

// The mistake search over the person's own games (app.js): the verdicts it reaches are kept per game, ply and
// detection settings, next to the downloaded games in IndexedDB, so a later session over the same games does not
// search them again; a change of settings starts from nothing; "Clear saved game data" forgets them. Games the
// server analysed ([%eval] comments, Lichess evals=true) pick their candidates from those evals; games without
// evals keep the engine screening.
//
// The engine is a stub of analyzePosition that knows which positions hold a mistake and counts every search; the
// IndexedDB is the in-memory one of ./_fakeidb.js, shared between two loads of the app (a reload of the page).
//
//   node scripts/tests/mistake-cache.test.js

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { load, localScripts } = require("./_load.js");
const { createFakeDom } = require("./_fakedom.js");
const { createFakeIndexedDB } = require("./_fakeidb.js");

const DB = "ludus.remotePgnCache.v1";

// Ana (White) blunders on 4.Ng5 (ply 6) and, worse, on 8.Nxf7 (ply 14); every other move of hers is fine.
const MOVES = "1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5 6. d4 exd4 7. O-O Be7 8. Nxf7 Kxf7";
const SAN = MOVES.replace(/\d+\.\s*/g, "").split(/\s+/);
const BLUNDER_PLIES = [6, 14];
// What Lichess writes after each move with evals=true (White's point of view).
const EVALS = ["0.3", "0.3", "0.3", "0.3", "0.25", "0.3", "-1.2", "-1.2", "-1.3", "-1.3", "-1.4", "-1.4", "-1.5", "-1.5", "#-5", "#-4"];

function pgn({ date = "2024.01.01", site = "https://lichess.org/abcd1234", evals = false } = {}) {
  const tokens = [];
  SAN.forEach((san, ply) => {
    if (ply % 2 === 0) tokens.push(`${ply / 2 + 1}.`);
    else if (evals) tokens.push(`${(ply - 1) / 2 + 1}...`);
    tokens.push(san);
    if (evals) tokens.push(`{ [%eval ${EVALS[ply]}] [%clk 0:03:00] }`);
  });
  return [
    "[Event \"Rated blitz game\"]",
    `[Site "${site}"]`,
    `[Date "${date}"]`,
    "[White \"Ana\"]",
    "[Black \"Rival\"]",
    "[Result \"*\"]",
    "",
    `${tokens.join(" ")} *`,
    "",
  ].join("\n");
}

function loadApp(indexedDB, dom = createFakeDom({ languages: ["en"] })) {
  const uiScripts = localScripts().filter((script) => script.startsWith("js/ui/"));
  const env = load({
    dom,
    console: { log() {}, info() {}, debug() {}, warn() {}, error: console.error },
    app: false,
    skip: uiScripts,
    globals: { requestAnimationFrame: (fn) => setTimeout(fn, 0), indexedDB },
  });
  const Ludus = env.context.Ludus;
  Ludus.ui = {};
  Ludus.Screens = {};
  Ludus.shell = { mount() {} };
  ["home", "classics", "notebook", "progress", "museum", "settings", "account"].forEach((name) => {
    Ludus.Screens[name] = { mount(container) { container.appendChild(dom.document.createElement("div")); }, show() {}, hide() {} };
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "..", "app.js"), "utf8"), env.context, { filename: "app.js" });
  return env;
}

// The positions before each of Ana's moves and the move she played there.
function plyInfo(env) {
  const { Chess, sanToMove, moveToUci } = env.context.Ludus.chess;
  const chess = new Chess();
  const out = [];
  SAN.forEach((san) => {
    const move = sanToMove(san, chess);
    out.push({ fen: chess.fen(), uci: moveToUci(move), legal: chess.generateMoves().map(moveToUci) });
    chess.makeMove(move);
  });
  return out;
}

// The stub engine: in a blunder position the best move is +300 and the played one -200; anywhere else the played
// move is 10 cp behind the best. Counts the screening searches (noCache) and the confirming ones.
function installEngine(env) {
  const plies = plyInfo(env);
  const blunders = new Map(BLUNDER_PLIES.map((ply) => [plies[ply].fen, plies[ply]]));
  const calls = { screening: 0, confirming: 0, fens: [] };
  const line = (uci, value, depth, multipv = 1) => ({ multipv, depth, score: { type: "cp", value }, pv: [uci] });
  env.context.engineSourceName = () => "stockfish";
  env.context.analyzePosition = async (fen, options = {}) => {
    if (options.noCache) calls.screening += 1;
    else calls.confirming += 1;
    calls.fens.push(fen);
    const info = plies.find((entry) => entry.fen === fen);
    const blunder = blunders.get(fen);
    const best = blunder ? blunder.legal.find((uci) => uci !== blunder.uci) : info.legal.find((uci) => uci !== info.uci);
    const depth = options.noCache ? 8 : 14;
    if (options.searchMoves && options.searchMoves.length) {
      return { lines: [line(options.searchMoves[0], blunder ? -200 : 20, depth)], source: "stockfish", depth, aborted: false };
    }
    return { lines: [line(best, blunder ? 300 : 30, depth)], source: "stockfish", depth, aborted: false };
  };
  return calls;
}

// A whole session's search, as the pipeline runs it: the context, then searches until nothing is left.
async function runSession(env, text, config = { moveTimeMs: 250, thresholdCp: 80 }) {
  env.context.getActivePgnTextSources = async () => [{ name: "games.pgn", text, username: "Ana" }];
  const ctx = await env.context.loadCandidateAnalysisContext(config);
  assert.ok(ctx, "a search context");
  const found = [];
  let firstAfterCalls = null;
  const calls = env.calls;
  for (let guard = 0; guard < 50; guard += 1) {
    const mistake = await env.context.searchNextMistake(ctx);
    if (!mistake) break;
    if (firstAfterCalls === null) firstAfterCalls = calls.screening + calls.confirming;
    found.push(mistake);
  }
  await env.context.flushMistakeVerdicts();
  return { ctx, found, firstAfterCalls };
}

// storageMap: the browser's localStorage, shared between loads to keep the profile (its rounds and notebook).
function freshApp(indexedDB, storageMap) {
  const env = loadApp(indexedDB, createFakeDom({ languages: ["en"], storageMap }));
  env.calls = installEngine(env);
  return env;
}

const tests = [];
function test(name, fn) {
  tests.push({ name, fn });
}

test("a known mistake the person already played waits at the end of the queue: a new one comes first, the played one only when nothing else is left", async () => {
  const idb = createFakeIndexedDB();
  const storageMap = new Map();
  const first = freshApp(idb, storageMap);
  const one = await runSession(first, pgn());
  const played = one.found.find((m) => m.gameMoveSan === "Ng5");
  // Session 1: the person played the Ng5 position (a round of it is in the profile).
  const Profile = first.context.Ludus.Profile;
  Profile.ensureActive();
  assert.ok(Profile.recordRound({ fen: played.fen, positionId: played.id, source: "own", sessionKind: "own", points: 4, userUci: "d2d4", bestUci: played.bestMoveUci }), "the round is recorded");

  for (let run = 0; run < 5; run += 1) {
    const second = freshApp(idb, storageMap);
    const two = await runSession(second, pgn());
    assert.strictEqual(second.calls.screening + second.calls.confirming, 0, "still no engine search");
    assert.strictEqual(two.ctx.queueStats.knownPlayed, 1);
    assert.strictEqual(two.ctx.candidates[0].ply, 14, "the unplayed confirmed mistake comes first");
    assert.strictEqual(two.ctx.candidates[two.ctx.candidates.length - 1].ply, 6, "the played one is last");
    assert.deepStrictEqual(Array.from(two.found, (m) => m.gameMoveSan), ["Nxf7", "Ng5"], "and is still served when nothing new is left");
  }

  // A position kept in the notebook counts as played too (by the board, whatever its id).
  const notebookOnly = new Map();
  const a = freshApp(idb, notebookOnly);
  a.context.Ludus.Profile.ensureActive();
  const nxf7 = one.found.find((m) => m.gameMoveSan === "Nxf7");
  assert.ok(a.context.Ludus.Profile.notebook.add({ fen: nxf7.fen, source: "own", bestUci: nxf7.bestMoveUci }), "a notebook card");
  const three = await runSession(a, pgn());
  assert.strictEqual(three.ctx.candidates[0].ply, 6);
  assert.strictEqual(three.ctx.candidates[three.ctx.candidates.length - 1].ply, 14);
});

test("a mistake found afresh (no saved verdict) that the person already played is kept aside and served only when nothing new is left", async () => {
  // The positions, found once with another storage, to know their FENs.
  const probe = await runSession(freshApp(createFakeIndexedDB()), pgn());
  const ng5 = probe.found.find((m) => m.gameMoveSan === "Ng5");
  const nxf7 = probe.found.find((m) => m.gameMoveSan === "Nxf7");
  const record = (env, m) => assert.ok(env.context.Ludus.Profile.recordRound({ fen: m.fen, positionId: m.id, source: "own", sessionKind: "own", points: 4, userUci: "d2d4", bestUci: m.bestMoveUci }));

  for (let run = 0; run < 5; run += 1) {
    // Ng5 was played with the old code: a round in the profile, no verdict anywhere (a fresh IndexedDB).
    const storageMap = new Map();
    const before = freshApp(createFakeIndexedDB(), storageMap);
    before.context.Ludus.Profile.ensureActive();
    record(before, ng5);
    const env = freshApp(createFakeIndexedDB(), storageMap);
    const { ctx, found } = await runSession(env, pgn());
    assert.ok(env.calls.screening >= 8, "found by the screening, not from a saved verdict");
    assert.deepStrictEqual(Array.from(found, (m) => m.gameMoveSan), ["Nxf7", "Ng5"], "the new mistake first, the played one only at the end");
    assert.strictEqual(ctx.playedMistakes.length, 0, "the fallback was used up");
  }

  // Both played: nothing new exists, so the played ones are still served (the session is not left empty).
  const storageMap = new Map();
  const both = freshApp(createFakeIndexedDB(), storageMap);
  both.context.Ludus.Profile.ensureActive();
  record(both, ng5);
  record(both, nxf7);
  const again = freshApp(createFakeIndexedDB(), storageMap);
  const { found } = await runSession(again, pgn());
  assert.deepStrictEqual(Array.from(found, (m) => m.gameMoveSan).sort(), ["Ng5", "Nxf7"]);
});

test("the wizard's wait line speaks of the download while it lasts, and of the analysis once the games are here", async () => {
  for (const language of ["en", "es"]) {
    const env = loadApp(createFakeIndexedDB(), createFakeDom({ languages: [language] }));
    const line = (secondsAgo) => env.run(`wizardBusyStartedAt = Date.now() - ${secondsAgo * 1000}; renderWizardBusyText(); analysisElapsedEl.textContent`);
    env.run("STATE.sourceMode = \"chesscom\"; startWizardBusyTicker()");
    const slow = line(34);
    assert.ok(/Chess\.com/.test(slow), `the download line names the provider: ${slow}`);
    env.run("markWizardBusyAnalysis()");
    assert.strictEqual(line(3), "", "a short analysis says nothing");
    const analysing = line(34);
    assert.ok(/34/.test(analysing) && !/Chess\.com/.test(analysing), `no slow-provider line during the analysis: ${analysing}`);
    assert.ok(language === "en" ? /engine/.test(analysing) : /motor/.test(analysing), analysing);
    // A new session starts with the download again.
    env.run("startWizardBusyTicker()");
    assert.ok(/Chess\.com/.test(line(34)));
    env.run("stopWizardBusyTicker()");
  }
});

test("a second session over the same games searches nothing: confirmed mistakes come back with their analysis, cleared moves are skipped", async () => {
  const idb = createFakeIndexedDB();
  const first = freshApp(idb);
  const one = await runSession(first, pgn());
  assert.deepStrictEqual(one.found.map((m) => m.gameMoveSan).sort(), ["Ng5", "Nxf7"], "the two mistakes are found");
  assert.ok(first.calls.screening >= 8, `every move of Ana's is screened (${first.calls.screening} searches)`);
  assert.strictEqual(first.calls.confirming, 4, "each mistake is confirmed (root + the played move)");
  const stored = idb.dump(DB, "verdicts");
  assert.strictEqual(stored.length, 8, "a verdict for each of Ana's 8 moves");
  assert.strictEqual(stored.filter((entry) => entry.verdict === "mistake").length, 2);
  assert.ok(stored.every((entry) => entry.verdict === "mistake" || !entry.data), "a cleared move keeps no numbers, only its verdict");
  assert.ok(stored.filter((entry) => entry.verdict === "mistake").every((entry) => entry.data.lines.length && entry.data.depth === 14), "a mistake keeps the confirming analysis, not the screening");

  // The page is loaded again (a new session another day): the verdicts come from IndexedDB.
  const second = freshApp(idb);
  const two = await runSession(second, pgn());
  assert.strictEqual(second.calls.screening + second.calls.confirming, 0, "no engine search at all");
  assert.strictEqual(two.ctx.candidates.length, 2, "only the known mistakes are left to serve");
  assert.strictEqual(two.ctx.queueStats.knownClean, 6);
  assert.deepStrictEqual(two.found.map((m) => m.gameMoveSan).sort(), ["Ng5", "Nxf7"]);
  const byMove = (list) => Object.fromEntries(list.map((m) => [m.gameMoveSan, m]));
  const a = byMove(one.found);
  const b = byMove(two.found);
  for (const san of ["Ng5", "Nxf7"]) {
    assert.strictEqual(b[san].fen, a[san].fen);
    assert.strictEqual(b[san].bestMoveUci, a[san].bestMoveUci);
    assert.strictEqual(b[san].lossPct, a[san].lossPct);
    assert.deepStrictEqual(JSON.parse(JSON.stringify(b[san].reference)), JSON.parse(JSON.stringify(a[san].reference)), "the same reference analysis");
  }
});

test("a change of the detection settings starts from nothing", async () => {
  const idb = createFakeIndexedDB();
  await runSession(freshApp(idb), pgn());
  const threshold = freshApp(idb);
  await runSession(threshold, pgn(), { moveTimeMs: 250, thresholdCp: 150 });
  assert.ok(threshold.calls.screening >= 8, "another sensitivity screens again");
  const time = freshApp(idb);
  await runSession(time, pgn(), { moveTimeMs: 600, thresholdCp: 80 });
  assert.ok(time.calls.screening >= 8, "another screening time screens again");
  const budget = freshApp(idb);
  budget.context.Ludus.Settings.set("engine.multiPv", 5);
  await runSession(budget, pgn());
  assert.ok(budget.calls.screening >= 8, "another budget of the confirming analysis screens again");
  // ...and the original settings still find theirs.
  const same = freshApp(idb);
  await runSession(same, pgn());
  assert.strictEqual(same.calls.screening + same.calls.confirming, 0);
  // Another game (same moves, another day) is another game.
  const other = freshApp(idb);
  await runSession(other, pgn({ date: "2024.02.02", site: "https://lichess.org/zzzz9999" }));
  assert.ok(other.calls.screening >= 8);
});

test("\"Clear saved game data\" forgets the verdicts, in IndexedDB and in the tab; not keeping downloads keeps them only in the tab", async () => {
  const idb = createFakeIndexedDB();
  const env = freshApp(idb);
  await runSession(env, pgn());
  idb.seed(DB, 2, "pgn", [{ key: "lichess|ana|x", fetchedAt: Date.now(), source: { text: "x" } }]);
  assert.ok(idb.dump(DB, "verdicts").length > 0);
  await env.context.Ludus.game.savedDownloads.clear();
  assert.strictEqual(idb.dump(DB, "verdicts").length, 0, "nothing left in IndexedDB");
  assert.strictEqual(idb.dump(DB, "pgn").length, 0, "with the games");
  env.calls.screening = 0;
  await runSession(env, pgn());
  assert.ok(env.calls.screening >= 8, "the same tab searches again");

  const idb2 = createFakeIndexedDB();
  const keepNothing = freshApp(idb2);
  keepNothing.context.Ludus.game.savedDownloads.setKeep(false);
  await runSession(keepNothing, pgn());
  assert.strictEqual(idb2.dump(DB, "verdicts").length, 0, "not written when downloads are not kept");
  keepNothing.calls.screening = 0;
  keepNothing.calls.confirming = 0;
  await runSession(keepNothing, pgn());
  assert.strictEqual(keepNothing.calls.screening + keepNothing.calls.confirming, 0, "but this tab still remembers them");
});

test("a game with the server's evals: only the moves the evals flag are confirmed, biggest loss first, no screening", async () => {
  const env = freshApp(createFakeIndexedDB());
  const { ctx, found, firstAfterCalls } = await runSession(env, pgn({ evals: true }));
  const game = ctx.games[0];
  assert.strictEqual(game.evals.length, SAN.length, "one eval per ply");
  // Ply 0 has no eval before it: that one move falls back to the engine screening.
  assert.strictEqual(ctx.queueStats.evalCandidates, 2);
  assert.strictEqual(ctx.queueStats.evalCleared, 5);
  assert.deepStrictEqual(Array.from(ctx.candidates.slice(0, 2), (c) => c.ply), [14, 6], "the bigger loss first");
  assert.ok(ctx.candidates[0].evalLossPct > ctx.candidates[1].evalLossPct);
  assert.strictEqual(ctx.candidates[2].ply, 0);
  assert.strictEqual(ctx.candidates[2].evalLossPct, undefined);
  assert.strictEqual(firstAfterCalls, 2, "the first position costs one confirmation (root + played move), no screening");
  assert.deepStrictEqual(Array.from(found, (m) => m.gameMoveSan), ["Nxf7", "Ng5"]);
  assert.ok(found.every((m) => m.reference && m.reference.depth === 14), "scored against our own analysis");
  assert.strictEqual(env.calls.screening, 2, "only 1.e4 is screened (best + played)");
  assert.strictEqual(env.calls.confirming, 4);
});

test("an eval the engine does not confirm is dropped; a game without evals keeps today's screening", async () => {
  // The evals say 3.Bc4 lost a lot; the engine disagrees.
  const misleading = pgn({ evals: true }).replace("Bc4 { [%eval 0.25]", "Bc4 { [%eval -2.5]").replace("Nf6 { [%eval 0.3]", "Nf6 { [%eval -2.5]");
  const env = freshApp(createFakeIndexedDB());
  const { ctx, found } = await runSession(env, misleading);
  assert.ok(ctx.candidates.some((c) => c.ply === 4 && Number.isFinite(c.evalLossPct)), "3.Bc4 is an eval candidate");
  assert.ok(!found.some((m) => m.gameMoveSan === "Bc4"), "and is not served");

  const plain = freshApp(createFakeIndexedDB());
  const run = await runSession(plain, pgn());
  assert.strictEqual(run.ctx.games[0].evals, undefined, "no evals in the game");
  assert.ok(run.ctx.candidates.every((c) => c.evalLossPct === undefined));
  assert.strictEqual(run.ctx.candidates.length, 8, "every move of Ana's is a candidate");
  assert.ok(plain.calls.screening >= 8);
});

test("chess-3: a game set up from a position with Black to move gives its player's mistakes, with the position's move numbers", async () => {
  const START = "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 20";
  const moves = ["Qh4", "Nxh4", "Nf6", "Nf5"];
  const setUp = (white, black, evals) => ["[Event \"From position\"]", `[White "${white}"]`, `[Black "${black}"]`, "[Result \"*\"]", "[SetUp \"1\"]", `[FEN "${START}"]`, "",
    `${moves.map((san, i) => `${i === 0 ? "20... " : i % 2 ? `${20 + (i + 1) / 2}. ` : ""}${san}${evals ? ` { [%eval ${evals[i]}] }` : ""}`).join(" ")} *`, ""].join("\n");
  const env = freshApp(createFakeIndexedDB());
  const { sanToMove, moveToUci, Chess } = env.context.Ludus.chess;
  const line = (uci, value) => ({ multipv: 1, depth: 14, score: { type: "cp", value }, pv: [uci] });
  env.context.analyzePosition = async (fen, options = {}) => {
    const board = new Chess(fen);
    const blunder = moveToUci(sanToMove("Qh4", new Chess(START)));
    const uci = options.searchMoves ? options.searchMoves[0] : board.generateMoves().map(moveToUci).find((move) => move !== blunder);
    const bad = fen === START && uci === blunder;
    return { lines: [line(uci, bad ? -600 : 20)], source: "stockfish", depth: 14, aborted: false };
  };
  const asBlack = await runSession(env, setUp("Rival", "Ana"));
  assert.deepStrictEqual(Array.from(asBlack.ctx.candidates, (c) => c.ply).sort(), [0, 2], "Black's moves are the first and the third");
  assert.deepStrictEqual(Array.from(asBlack.found, (m) => `${m.gameMoveSan}@${m.meta.moveNumber}`), ["Qh4@20"]);
  const asWhite = await runSession(env, setUp("Ana", "Rival"));
  assert.deepStrictEqual(Array.from(asWhite.ctx.candidates, (c) => c.ply).sort(), [1, 3]);
  // The server's evals are read from the side that moves: 21...Nf6 takes White from +9 to +12, Black's loss.
  const game = { startFen: START, evals: [9, 9, 1200, 1200].map((value) => ({ type: "cp", value })) };
  env.context.setUpGame = game;
  assert.ok(env.run("evalLossPctForPly(setUpGame, 2)") > 20, "Black's loss");
});

(async () => {
  let failed = 0;
  for (const { name, fn } of tests) {
    try {
      await fn();
      console.log(`  ok  ${name}`);
    } catch (error) {
      failed += 1;
      console.error(`  FAIL ${name}\n${error && error.stack ? error.stack : error}`);
    }
  }
  if (failed) {
    console.error(`mistake-cache.test.js: ${failed} failed`);
    process.exit(1);
  }
  console.log(`mistake-cache.test.js passed (${tests.length} tests)`);
  process.exit(0);
})();
