"use strict";

// Tests for the classic games library: the generated data (js/data/classics.data.js),
// the selector (js/classics.js) and the build tooling (scripts/build-classics.js).
// Plain node "assert"; no engine, no network, no clock: deterministic.
//
//   node scripts/tests/classics.test.js

const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..", "..");
require(path.join(ROOT, "js", "ludus.js"));
const chessApi = require(path.join(ROOT, "js", "chess.js"));
require(path.join(ROOT, "js", "pgn.js"));
const Insights = require(path.join(ROOT, "js", "insights.js"));
const Classics = require(path.join(ROOT, "js", "classics.js"));
const builder = require(path.join(ROOT, "scripts", "build-classics.js"));
const data = require(path.join(ROOT, "js", "data", "classics.data.js"));
const { Chess, uciToMove, moveToUci, moveToSan, sanToMove } = chessApi;

const DATA_FILE = path.join(ROOT, "js", "data", "classics.data.js");
const KINDS = ["only-move", "tactic", "forcing", "sacrifice", "quiet", "endgame", "opening"];
const PHASES = ["opening", "middlegame", "endgame"];
const RESULTS = ["1-0", "0-1", "1/2-1/2"];

const tests = [];
function test(name, fn) {
  tests.push({ name, fn });
}

function isText(obj, min, max) {
  return obj && ["es", "en"].every((l) => typeof obj[l] === "string" && obj[l].trim().length >= min && obj[l].length <= max && !/[<>]/.test(obj[l]));
}

// Replays a game; returns the FEN before every ply plus the final board.
function replay(game) {
  const chess = new Chess();
  const fens = [chess.fen()];
  const objs = [];
  game.moves.forEach((san, i) => {
    const move = sanToMove(san, chess);
    assert.ok(move, `${game.id}: illegal move ${san} at ply ${i}`);
    assert.strictEqual(moveToSan(chess, move), san, `${game.id}: ply ${i} SAN is not canonical`);
    objs.push(move);
    chess.makeMove(move);
    fens.push(chess.fen());
  });
  return { fens, chess, objs };
}

function playPv(fen, pv, where) {
  const chess = new Chess(fen);
  pv.forEach((uci, i) => {
    const move = uciToMove(uci, chess);
    assert.ok(move, `${where}: pv move ${i} (${uci}) is not legal`);
    chess.makeMove(move);
  });
}

function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------------ data

test("byFen finds the stored position of a FEN, with its note, and nothing else", () => {
  data.games.forEach((game) => game.positions.forEach((pos) => {
    const found = Classics.byFen(pos.fen);
    assert.ok(found && found.fen === pos.fen && found.gameMoveUci === pos.uci, `${game.id} ${pos.ply}`);
    assert.deepStrictEqual(found.classic.note, pos.note ? { es: pos.note.es, en: pos.note.en } : undefined);
  }));
  assert.strictEqual(Classics.byFen("8/8/8/8/8/8/8/8 w - - 0 1"), null);
  assert.strictEqual(Classics.byFen(undefined), null);
});

test("data: header, size budget and provenance", () => {
  assert.strictEqual(data.v, 1);
  assert.strictEqual(data.builder, builder.BUILDER_VERSION, "data was built by another builder version: rebuild");
  assert.strictEqual(data.engine, "Stockfish 18 lite (depth 18)");
  assert.strictEqual(data.depth, 18);
  assert.ok(!Number.isNaN(Date.parse(data.builtAt)), "builtAt must be an ISO date");
  assert.ok(data.inputs && typeof data.inputs.notes === "string" && /^[0-9a-f]{16}$/.test(data.inputs.notes));
  const size = fs.statSync(DATA_FILE).size;
  assert.ok(size < 700 * 1024, `data file is ${size} bytes (budget 700 KB)`);
  assert.ok(data.games.length >= 24 && data.games.length <= 30, `expected 24-30 games, got ${data.games.length}`);
});

test("data: unique ids, well-formed metadata and bilingual text", () => {
  const ids = new Set();
  data.games.forEach((g) => {
    assert.ok(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(g.id), `bad id ${g.id}`);
    assert.ok(!ids.has(g.id), `duplicate id ${g.id}`);
    ids.add(g.id);
    assert.ok(data.inputs.games[g.id] && /^[0-9a-f]{16}$/.test(data.inputs.games[g.id]), `${g.id}: missing input hash`);
    assert.ok(isText(g.title, 3, 60), `${g.id}: title`);
    assert.ok(isText(g.blurb, 80, 700), `${g.id}: blurb`);
    assert.ok(isText(g.opening, 3, 80), `${g.id}: opening`);
    assert.ok(g.blurb.es !== g.blurb.en && g.title.es.length > 0, `${g.id}: es/en must be written separately`);
    assert.ok(Array.isArray(g.themes) && g.themes.length >= 1 && g.themes.length <= 6, `${g.id}: themes`);
    g.themes.forEach((t) => assert.ok(Classics.THEMES.includes(t), `${g.id}: unknown theme ${t}`));
    assert.ok([1, 2, 3].includes(g.difficulty), `${g.id}: difficulty`);
    assert.ok(["w", "b"].includes(g.protagonist), `${g.id}: protagonist`);
    assert.ok(RESULTS.includes(g.result), `${g.id}: result`);
    assert.ok(Number.isInteger(g.year) && g.year >= 1800 && g.year <= 2100, `${g.id}: year`);
    assert.ok(/^\d{4}\.(\d\d|\?\?)\.(\d\d|\?\?)$/.test(g.date) && g.date.startsWith(String(g.year)), `${g.id}: date ${g.date}`);
    assert.ok(g.white && g.black && g.event && g.site, `${g.id}: players/event/site`);
    assert.ok(g.eco === "" || /^[A-E]\d\d$/.test(g.eco), `${g.id}: eco`);
    assert.ok(Array.isArray(g.sources) && g.sources.length >= 2, `${g.id}: needs at least two sources`);
    g.sources.forEach((s) => assert.ok(typeof s === "string" && s.length >= 8 && s.length <= 300, `${g.id}: source length`));
    assert.ok(g.sources.some((s) => /^Facts/.test(s)), `${g.id}: needs a "Facts" source (headline facts confirmed on the web)`);
    assert.ok(Array.isArray(g.moves) && g.moves.length >= 15 && g.moves.length <= 600, `${g.id}: moves`);
  });
  assert.ok(data.games.some((g) => g.protagonist === "b") && data.games.some((g) => g.protagonist === "w"));
  assert.ok(new Set(data.games.map((g) => g.year)).size >= 15, "games should span many years");
  assert.ok(data.games.some((g) => g.year < 1880) && data.games.some((g) => g.year > 2010), "both centuries and styles");
});

test("data: every game replays legally and ends consistently with its result", () => {
  data.games.forEach((g) => {
    const { chess } = replay(g);
    const legal = chess.generateMoves();
    if (legal.length === 0 && chess.inCheck(chess.turn)) {
      assert.strictEqual(g.result, chess.turn === "w" ? "0-1" : "1-0", `${g.id}: checkmate does not match the result`);
    } else {
      assert.ok(legal.length > 0, `${g.id}: ends in stalemate`);
      assert.ok(g.result !== "1/2-1/2" || g.moves.length > 20, `${g.id}: suspicious draw`);
    }
  });
});

test("data: verification.json agrees with the data (no corrupted scores, decided finals)", () => {
  const verification = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "classics", "verification.json"), "utf8"));
  assert.strictEqual(verification.v, 1);
  data.games.forEach((g) => {
    const v = verification.games[g.id];
    assert.ok(v, `${g.id}: not in verification.json`);
    assert.strictEqual(v.hash, data.inputs.games[g.id], `${g.id}: verification.json is stale`);
    assert.strictEqual(v.plies, g.moves.length);
    assert.strictEqual(v.positions, g.positions.length);
    assert.ok(v.final && v.final.decided === true, `${g.id}: final position is not clearly decided`);
    assert.ok(v.blunders.length <= 6, `${g.id}: ${v.blunders.length} engine blunders look like a corrupted score`);
  });
});

test("data: training positions match the replayed game and their reference lines are legal and sorted", () => {
  const allFens = new Set();
  data.games.forEach((g) => {
    const { fens, objs } = replay(g);
    assert.ok(g.positions.length >= 4 && g.positions.length <= 12, `${g.id}: ${g.positions.length} positions (expected 4-12)`);
    const plies = new Set();
    let last = -1;
    g.positions.forEach((p) => {
      const where = `${g.id} ply ${p.ply}`;
      assert.ok(Number.isInteger(p.ply) && p.ply >= 0 && p.ply < g.moves.length, `${where}: ply range`);
      assert.ok(p.ply > last, `${where}: positions must be in game order`);
      last = p.ply;
      assert.ok(!plies.has(p.ply));
      plies.add(p.ply);
      assert.strictEqual(p.ply % 2, g.protagonist === "w" ? 0 : 1, `${where}: not the protagonist's move`);
      assert.strictEqual(p.fen, fens[p.ply], `${where}: fen differs from the replayed position`);
      assert.ok(!allFens.has(p.fen), `${where}: FEN appears twice in the dataset`);
      allFens.add(p.fen);
      assert.strictEqual(g.moves[p.ply], p.san, `${where}: san differs from the game`);
      assert.strictEqual(p.uci, moveToUci(objs[p.ply]), `${where}: uci differs from the game`);
      assert.ok(KINDS.includes(p.kind), `${where}: kind ${p.kind}`);
      assert.ok(PHASES.includes(p.phase), `${where}: phase ${p.phase}`);
      // PX-1: the stored phase is the app's one classifier applied to this position, never a second rule.
      assert.strictEqual(p.phase, Insights.gamePhase(p.fen), `${where}: phase differs from Insights.gamePhase (rebuild the data)`);
      assert.ok([1, 2, 3].includes(p.difficulty), `${where}: difficulty`);
      if (p.note) assert.ok(isText(p.note, 10, 320), `${where}: note`);

      const board = new Chess(p.fen);
      assert.strictEqual(board.turn, g.protagonist, `${where}: side to move`);
      assert.ok(board.generateMoves().length >= 1);
      assert.ok(Array.isArray(p.lines) && p.lines.length >= 1 && p.lines.length <= 5, `${where}: lines`);
      const seen = new Set();
      p.lines.forEach((l, i) => {
        const lw = `${where} line ${i}`;
        const move = uciToMove(l.uci, board);
        assert.ok(move, `${lw}: ${l.uci} is not legal`);
        assert.strictEqual(moveToSan(board, move), l.san, `${lw}: san`);
        assert.ok(Number.isInteger(l.score), `${lw}: score must be an integer`);
        assert.ok(Array.isArray(l.pv) && l.pv.length >= 1 && l.pv.length <= 8 && l.pv[0] === l.uci, `${lw}: pv`);
        playPv(p.fen, l.pv, lw);
        assert.ok(!seen.has(l.uci), `${lw}: duplicate move`);
        seen.add(l.uci);
        if (i > 0) assert.ok(l.score <= p.lines[i - 1].score, `${lw}: lines must be sorted by score`);
      });
      assert.ok(Number.isInteger(p.ms), `${where}: master score`);
      assert.ok(Array.isArray(p.mpv) && p.mpv[0] === p.uci && p.mpv.length <= 8, `${where}: master pv`);
      playPv(p.fen, p.mpv, `${where} master pv`);
      const own = p.lines.find((l) => l.uci === p.uci);
      if (own) assert.strictEqual(own.score, p.ms, `${where}: master score differs from its line`);
      assert.ok(p.ms <= p.lines[0].score + 50, `${where}: master move cannot be far better than the engine best`);
      const loss = p.lines[0].score - p.ms;
      assert.ok(loss <= 30 || (Math.abs(p.lines[0].score) >= 50000 && Math.abs(p.ms) >= 50000), `${where}: master move loses ${loss} cp against the engine best`);
    });
    // Every hand-written moment must have made it to a training position.
    assert.ok(g.positions.every((p) => !p.note || p.note.es !== p.note.en));
  });
  assert.ok(allFens.size >= 150, `only ${allFens.size} training positions in total`);
});

test("data: positions are spread across the game and mix kinds", () => {
  const kinds = new Set();
  data.games.forEach((g) => {
    g.positions.forEach((p) => kinds.add(p.kind));
    if (g.positions.length >= 6 && g.moves.length >= 40) {
      const first = g.positions[0].ply;
      const lastPly = g.positions[g.positions.length - 1].ply;
      assert.ok(lastPly - first >= g.moves.length * 0.35, `${g.id}: positions are bunched together (${first}..${lastPly} of ${g.moves.length})`);
    }
  });
  assert.ok(kinds.size >= 5, `only ${kinds.size} kinds of positions: ${[...kinds].join(", ")}`);
  const total = data.games.reduce((s, g) => s + g.positions.length, 0);
  const notes = data.games.reduce((s, g) => s + g.positions.filter((p) => p.note).length, 0);
  assert.ok(notes >= 20 && notes < total, `moments: ${notes} of ${total}`);
});

// ------------------------------------------------------------ selector API

test("Classics.load is lazy and idempotent, and the static queries work", async () => {
  const first = Classics.load();
  const second = Classics.load();
  assert.ok(first instanceof Promise && second instanceof Promise);
  const [a, b] = await Promise.all([first, second]);
  assert.strictEqual(a, b);
  assert.strictEqual(a, data);
  assert.ok(Classics.isLoaded());

  const list = Classics.list();
  assert.strictEqual(list.length, data.games.length);
  list.forEach((m) => {
    assert.ok(m.id && m.title.es && m.title.en && m.blurb.es && m.plies > 0 && m.positionCount >= 4);
    assert.strictEqual(m.moves, undefined, "list() is metadata only");
    assert.strictEqual(m.positions, undefined, "list() is metadata only");
    assert.strictEqual(m.sources, undefined);
  });
  const g = Classics.get("opera-1858");
  assert.ok(g && g.moves.length === 33 && g.result === "1-0" && g.protagonist === "w");
  assert.ok(Object.isFrozen(g) && Object.isFrozen(g.positions[0]));
  assert.strictEqual(Classics.get("does-not-exist"), null);
  assert.strictEqual(Classics.get(undefined), null);
  assert.strictEqual(Classics.movesText("opera-1858", 4), "1. e4 e5 2. Nf3 d6");
  assert.ok(Classics.movesText("opera-1858").endsWith("17. Rd8#"));
  assert.strictEqual(Classics.movesText("nope"), "");
});

test("Classics.positions returns Position objects in the ARCHITECTURE shape", async () => {
  await Classics.load();
  const positions = Classics.positions("opera-1858");
  const game = Classics.get("opera-1858");
  assert.strictEqual(positions.length, game.positions.length);
  positions.forEach((p, i) => {
    const stored = game.positions[i];
    assert.ok(/^classic:[0-9a-f]{14}$/.test(p.id), p.id);
    assert.strictEqual(p.fen, stored.fen);
    assert.strictEqual(p.source, "classic");
    assert.deepStrictEqual(Object.keys(p.meta).sort(), ["eco", "event", "moveNumber", "players", "result", "sideToMove", "site", "year"]);
    assert.strictEqual(p.meta.players, `${game.white} vs ${game.black}`);
    assert.strictEqual(p.meta.result, "1-0");
    assert.strictEqual(p.meta.year, "1858");
    assert.strictEqual(p.meta.moveNumber, Math.floor(stored.ply / 2) + 1);
    assert.strictEqual(p.meta.sideToMove, "w");
    assert.strictEqual(p.gameMoveUci, stored.uci);
    assert.strictEqual(p.gameMoveSan, stored.san);
    assert.strictEqual(p.bestMoveUci, stored.lines[0].uci);
    assert.strictEqual(p.bestMoveSan, stored.lines[0].san);
    assert.ok(typeof p.gameEvalText === "string" && typeof p.bestEvalText === "string");
    assert.ok(p.lossCp >= 0 && p.lossCp <= 30);
    assert.ok(PHASES.includes(p.phase));
    assert.strictEqual(p.reference.origin, "precomputed");
    assert.strictEqual(p.reference.depth, 18);
    assert.deepStrictEqual(p.reference.lines, stored.lines);
    assert.notStrictEqual(p.reference.lines, stored.lines, "callers get their own copy");
    assert.strictEqual(p.classic.gameId, "opera-1858");
    assert.strictEqual(p.classic.ply, stored.ply);
    assert.strictEqual(p.classic.kind, stored.kind);
    assert.strictEqual(p.classic.difficulty, stored.difficulty);
    if (stored.note) assert.deepStrictEqual(p.classic.note, stored.note);
    p.reference.lines[0].score = 12345; // mutating the copy must not touch the data
    assert.notStrictEqual(stored.lines[0].score, 12345);
  });
  // ids are stable and unique
  assert.strictEqual(new Set(positions.map((p) => p.id)).size, positions.length);
  assert.deepStrictEqual(Classics.positions("opera-1858").map((p) => p.id), positions.map((p) => p.id));
  // mate encoding is formatted, not leaked
  const mate = positions.find((p) => /M\d/.test(p.bestEvalText));
  assert.ok(mate, "the Opera Game has a forced mate position");
});

test("Classics.positions filters: count, side, maxDifficulty, shuffle", async () => {
  await Classics.load();
  const id = data.games.find((g) => g.positions.length >= 8).id;
  const all = Classics.positions(id);
  const game = Classics.get(id);
  assert.strictEqual(all.length, game.positions.length);

  const three = Classics.positions(id, { count: 3 });
  assert.strictEqual(three.length, 3);
  const plies = three.map((p) => p.classic.ply);
  assert.deepStrictEqual(plies.slice().sort((a, b) => a - b), plies, "count keeps game order");
  assert.ok(plies[2] - plies[0] >= (all[all.length - 1].classic.ply - all[0].classic.ply) / 3, "count spreads the positions over the game");
  assert.strictEqual(Classics.positions(id, { count: 0 }).length, 0);
  assert.strictEqual(Classics.positions(id, { count: 999 }).length, all.length);
  assert.strictEqual(Classics.positions(id, { count: -4 }).length, all.length, "invalid counts fall back to all");

  const side = game.protagonist;
  assert.strictEqual(Classics.positions(id, { side }).length, all.length);
  assert.strictEqual(Classics.positions(id, { side: side === "w" ? "b" : "w" }).length, 0);

  const easy = Classics.positions(id, { maxDifficulty: 1 });
  easy.forEach((p) => assert.strictEqual(p.classic.difficulty, 1));
  assert.strictEqual(easy.length, game.positions.filter((p) => p.difficulty === 1).length);
  Classics.positions(id, { maxDifficulty: 2 }).forEach((p) => assert.ok(p.classic.difficulty <= 2));
  assert.strictEqual(Classics.positions(id, { maxDifficulty: 99 }).length, all.length);

  const a = Classics.positions(id, { shuffle: true, random: seededRandom(7) }).map((p) => p.id);
  const b = Classics.positions(id, { shuffle: true, random: seededRandom(7) }).map((p) => p.id);
  const c = Classics.positions(id, { shuffle: true, random: seededRandom(8) }).map((p) => p.id);
  assert.deepStrictEqual(a, b, "same random source, same order");
  assert.notDeepStrictEqual(a, c);
  assert.deepStrictEqual(a.slice().sort(), all.map((p) => p.id).sort(), "shuffle keeps the same set");
  assert.strictEqual(Classics.positions(id, { shuffle: true, count: 2, random: seededRandom(3) }).length, 2);

  assert.deepStrictEqual(Classics.positions("missing"), []);
  assert.deepStrictEqual(Classics.positions(null), []);
});

test("Classics.random mixes games, honours exclude and maxDifficulty, and is reproducible", async () => {
  await Classics.load();
  const n = data.games.length;
  const mix = Classics.random(n, { random: seededRandom(11) });
  assert.strictEqual(mix.length, n);
  assert.strictEqual(new Set(mix.map((p) => p.classic.gameId)).size, n, "one position per game before any game repeats");
  assert.strictEqual(new Set(mix.map((p) => p.id)).size, n);
  assert.deepStrictEqual(Classics.random(n, { random: seededRandom(11) }).map((p) => p.id), mix.map((p) => p.id));
  assert.notDeepStrictEqual(Classics.random(n, { random: seededRandom(12) }).map((p) => p.id), mix.map((p) => p.id));

  const ten = Classics.random(10, { random: seededRandom(1) });
  assert.strictEqual(ten.length, 10);
  const excludeIds = ten.slice(0, 4).map((p) => p.id);
  const again = Classics.random(30, { random: seededRandom(1), exclude: excludeIds });
  again.forEach((p) => assert.ok(!excludeIds.includes(p.id)));
  const skipGames = Classics.random(30, { random: seededRandom(2), exclude: ["opera-1858", "immortal-1851"] });
  skipGames.forEach((p) => assert.ok(!["opera-1858", "immortal-1851"].includes(p.classic.gameId)));
  Classics.random(40, { maxDifficulty: 1, random: seededRandom(5) }).forEach((p) => assert.strictEqual(p.classic.difficulty, 1));
  const subset = Classics.random(20, { gameIds: ["opera-1858", "reti-tartakower-1910"], random: seededRandom(6) });
  assert.ok(subset.length > 0 && subset.every((p) => ["opera-1858", "reti-tartakower-1910"].includes(p.classic.gameId)));
  const totalPositions = data.games.reduce((s, g) => s + g.positions.length, 0);
  const trivial = data.games.reduce((s, g) => s + g.positions.filter((p) => p.lines[0].score >= 99000).length, 0);
  assert.ok(trivial > 0, "the data has mate-in-one finishes");
  assert.strictEqual(Classics.random(100000, { random: seededRandom(4) }).length, Math.min(200, totalPositions - trivial));
  assert.strictEqual(Classics.random(100000, { random: seededRandom(4), includeTrivial: true }).length, Math.min(200, totalPositions));
  Classics.random(200, { random: seededRandom(9) }).forEach((p) => assert.ok(p.reference.lines[0].score < 99000, "no mate-in-one challenges by default"));
  assert.strictEqual(Classics.random(0).length, 0);
});

test("Classics.daily is deterministic, varies across days and validates its key", async () => {
  await Classics.load();
  const a = Classics.daily("2026-10-01");
  const b = Classics.daily("2026-10-01");
  assert.deepStrictEqual(a, b);
  assert.ok(a && a.source === "classic" && a.reference.lines.length >= 1 && a.bestMoveUci);
  const ids = new Set();
  for (let day = 1; day <= 30; day += 1) {
    ids.add(Classics.daily(`2026-11-${String(day).padStart(2, "0")}`).id);
  }
  assert.strictEqual(ids.size, 30, "30 consecutive days must give 30 different positions");
  assert.notStrictEqual(Classics.daily("2026-10-01").id, Classics.daily("2026-10-02").id);
  for (let day = 1; day <= 28; day += 1) {
    assert.ok(Classics.daily(`2027-02-${String(day).padStart(2, "0")}`).reference.lines[0].score < 99000, "the daily challenge is never a mate in one");
  }
  // crossing month/year boundaries keeps working
  assert.notStrictEqual(Classics.daily("2026-12-31").id, Classics.daily("2027-01-01").id);
  // non-date keys and junk do not throw
  assert.deepStrictEqual(Classics.daily("hello"), Classics.daily("hello"));
  assert.ok(Classics.daily(undefined) && Classics.daily(null) && Classics.daily(12345));
  Classics.daily("2026-10-05", { maxDifficulty: 1 }) && assert.strictEqual(Classics.daily("2026-10-05", { maxDifficulty: 1 }).classic.difficulty, 1);
});

test("Classics.story lists every ply with position flags", async () => {
  await Classics.load();
  const story = Classics.story("immortal-1851");
  const game = Classics.get("immortal-1851");
  assert.strictEqual(story.plies.length, game.moves.length);
  assert.strictEqual(story.startFen, Chess.START_FEN);
  const { fens } = replay(game);
  story.plies.forEach((e, i) => {
    assert.strictEqual(e.ply, i);
    assert.strictEqual(e.fenBefore, fens[i]);
    assert.strictEqual(e.fen, fens[i + 1]);
    assert.strictEqual(e.san, game.moves[i]);
    assert.strictEqual(e.color, i % 2 === 0 ? "w" : "b");
    assert.strictEqual(e.moveNumber, Math.floor(i / 2) + 1);
    assert.strictEqual(e.training, game.positions.some((p) => p.ply === i));
  });
  assert.strictEqual(Classics.story("immortal-1851"), story, "cached");
  assert.strictEqual(Classics.story("nope"), null);
  assert.ok(story.plies.some((e) => e.note), "the Immortal Game has hand-written moments");
});

test("kind hints: the 'only move' sentence says what Scoring means by it, in the coach's words; no hint claims what the data does not (PB-4, CNT-004)", () => {
  const Scoring = require(path.join(ROOT, "js", "scoring.js"));
  const gap = String(Scoring.CONSTANTS.ONLY_MOVE_GAP_PCT);
  assert.strictEqual(gap, "12");
  ["es", "en"].forEach((lang) => {
    const hint = Classics.kindHint("only-move", lang);
    assert.ok(hint.includes(gap), `${lang}: the sentence carries the threshold of Scoring (${gap}): ${hint}`);
    assert.ok(/percentage points|puntos porcentuales/.test(hint), `${lang}: the unit is the coach's (percentage points of win chance)`);
    assert.ok(lang === "en" ? /win chance/.test(hint) && !/winning chances|odds|probability/i.test(hint) : /chances de ganar/.test(hint), `${lang}: one name for win chance`);
    assert.ok(lang === "en" ? /every other move/i.test(hint) : /cualquier otra jugada/i.test(hint), `${lang}: EVERY other move, as onlyMove is defined`);
    assert.ok(!/only one move keeps|solo una jugada mantiene/i.test(hint), `${lang}: it does not say the move keeps the advantage (the runner-up may still be winning)`);
  });
  // The data and the scorer use the same threshold: a position of kind "only-move" has its best line at least that much better than the second.
  const WIN = Scoring.winPercent;
  data.games.forEach((game) => game.positions.filter((p) => p.kind === "only-move").forEach((p) => {
    if (p.lines.length < 2) return;
    const second = Math.max(...p.lines.slice(1).map((line) => line.score));
    assert.ok(WIN(p.lines[0].score) - WIN(second) >= Scoring.CONSTANTS.ONLY_MOVE_GAP_PCT - 1e-6, `${game.id}@${p.ply}: an only move beats every other line by ${gap} points`);
  }));
  // RD-3 (builder 5): a "quiet" position is never a capture, a check or a promotion any more (it used to be for 18 of 86: the label was
  // untrue), so its sentence may say "no captures or checks"; those moves have their own kind, "forcing", whose sentence says what they are.
  const kindOf = (kind) => data.games.flatMap((game) => game.positions.filter((p) => p.kind === kind).map((p) => ({ game, p })));
  kindOf("quiet").forEach(({ game, p }) => assert.ok(!/[x+#=]/.test(p.san), `${game.id}@${p.ply}: "${p.san}" is called quiet but is a capture, a check or a promotion`));
  const forcing = kindOf("forcing");
  assert.ok(forcing.length >= 10, `the data has forcing positions (${forcing.length})`);
  forcing.forEach(({ game, p }) => assert.ok(/[x+#=]/.test(p.san), `${game.id}@${p.ply}: "${p.san}" is called forcing but is none of capture, check, promotion`));
  assert.ok(kindOf("quiet").length >= 40, "and plenty of really quiet positions remain");
  ["es", "en"].forEach((lang) => {
    assert.ok(lang === "es" ? /Sin capturas ni jaques/.test(Classics.kindHint("quiet", lang)) : /No captures or checks/.test(Classics.kindHint("quiet", lang)), `${lang}: the quiet sentence says what is now true of every quiet position`);
    assert.ok(lang === "es" ? /captura|jaque/.test(Classics.kindHint("forcing", lang)) : /capture|check/.test(Classics.kindHint("forcing", lang)), `${lang}: the forcing sentence names its moves`);
    assert.notStrictEqual(Classics.kindLabel("forcing", lang), Classics.kindLabel("tactic", lang), `${lang}: forcing and tactic are told apart`);
    assert.notStrictEqual(Classics.kindLabel("forcing", lang), "forcing", `${lang}: the forcing label is translated`);
  });
  assert.strictEqual(Classics.kindLabel("forcing", "es"), "Jugada forzante");
  assert.strictEqual(Classics.kindLabel("forcing", "en"), "Forcing move");
  // American spelling in the English labels.
  assert.strictEqual(Classics.themeLabel("defence", "en"), "Defense");
  Classics.KINDS.forEach((k) => assert.ok(!/\b(practis|analys|defence|colour|centre)/i.test(Classics.kindHint(k, "en") + Classics.kindLabel(k, "en")), k));
});

test("Classics registers Spanish and English labels", () => {
  Classics.registerI18n();
  const i18n = global.Ludus.i18n;
  ["es", "en"].forEach((lang) => {
    Classics.KINDS.forEach((k) => {
      assert.notStrictEqual(i18n.t(`cdata.kind.${k}`, null, lang), `cdata.kind.${k}`);
      assert.notStrictEqual(i18n.t(`cdata.kindHint.${k}`, null, lang), `cdata.kindHint.${k}`);
    });
    Classics.THEMES.forEach((t) => assert.notStrictEqual(i18n.t(`cdata.theme.${t}`, null, lang), `cdata.theme.${t}`));
    [1, 2, 3].forEach((n) => assert.notStrictEqual(i18n.t(`cdata.difficulty.${n}`, null, lang), `cdata.difficulty.${n}`));
    ["w", "b"].forEach((s) => assert.notStrictEqual(i18n.t(`cdata.playing.${s}`, null, lang), `cdata.playing.${s}`));
  });
  assert.strictEqual(Classics.kindLabel("sacrifice", "es"), "Sacrificio");
  assert.strictEqual(Classics.kindLabel("sacrifice", "en"), "Sacrifice");
  assert.strictEqual(Classics.themeLabel("zugzwang", "en"), "Zugzwang");
  assert.strictEqual(Classics.difficultyLabel(3, "es"), "Difícil");
  assert.strictEqual(Classics.playingLabel("w", "es"), "Jugás con las blancas", "rioplatense voseo");
  assert.strictEqual(Classics.kindLabel("unknown-kind", "en"), "unknown-kind");
  assert.ok(Classics.THEMES.every((t) => Classics.themeLabel(t, "es") && Classics.themeLabel(t, "en")));
});

test("Classics returns nothing (and does not throw) while the data is missing", () => {
  const saved = global.Ludus.ClassicsData;
  delete global.Ludus.ClassicsData;
  try {
    assert.deepStrictEqual(Classics.list(), []);
    assert.strictEqual(Classics.get("opera-1858"), null);
    assert.deepStrictEqual(Classics.positions("opera-1858"), []);
    assert.deepStrictEqual(Classics.random(5), []);
    assert.strictEqual(Classics.daily("2026-01-01"), null);
    assert.strictEqual(Classics.story("opera-1858"), null);
    assert.strictEqual(Classics.isLoaded(), false);
  } finally {
    global.Ludus.ClassicsData = saved;
  }
  assert.strictEqual(Classics.isLoaded(), true);
  global.Ludus.ClassicsData = { v: 99, games: [] };
  try {
    assert.strictEqual(Classics.isLoaded(), false, "data from another version is ignored");
  } finally {
    global.Ludus.ClassicsData = saved;
  }
});

// ----------------------------------------------------------- build helpers

test("builder: score encoding and win percentage follow the ARCHITECTURE conventions", () => {
  assert.strictEqual(builder.encodeScore("cp", 35), 35);
  assert.strictEqual(builder.encodeScore("mate", 3), 97000);
  assert.strictEqual(builder.encodeScore("mate", -2), -98000);
  assert.strictEqual(builder.encodeScore("mate", 1), 99000);
  assert.strictEqual(builder.encodeScore("mate", 70), 50000, "mate distance is capped at 50");
  assert.ok(builder.isMate(97000) && !builder.isMate(4999) && builder.mateIn(97000) === 3);
  assert.strictEqual(builder.winPct(0), 50);
  assert.ok(builder.winPct(300) > 70 && builder.winPct(300) < 80);
  assert.strictEqual(builder.winPct(97000), 100);
  assert.strictEqual(builder.winPct(-97000), 0);
  assert.ok(Math.abs(builder.winPct(150) + builder.winPct(-150) - 100) < 1e-9);
  assert.deepStrictEqual(builder.parseInfo("info depth 12 seldepth 19 multipv 2 score cp -37 nodes 29760 nps 541090 time 55 pv e7e5 g1f3"), { depth: 12, mpv: 2, type: "cp", value: -37, pv: ["e7e5", "g1f3"] });
  assert.strictEqual(builder.parseInfo("info depth 5 score cp 10 lowerbound pv e2e4"), null);
  assert.strictEqual(builder.parseInfo("info string NNUE evaluation"), null);
  assert.strictEqual(builder.parseInfo("bestmove e2e4"), null);
  assert.strictEqual(builder.parseInfo("info depth 3 multipv 1 score mate 2 pv d1h5 g8f6").type, "mate");
});

test("builder: material, phase and sacrifice detection", () => {
  assert.strictEqual(builder.materialOf(new Chess()).balance, 0);
  assert.strictEqual(builder.phaseOf(new Chess()), "opening");
  assert.strictEqual(builder.phaseOf(new Chess("8/8/4k3/8/8/4K3/4P3/8 w - - 0 1")), "endgame");
  assert.strictEqual(builder.phaseOf(new Chess("r2q1rk1/pp2bppp/2n1pn2/3p4/3P4/2N1PN2/PP2BPPP/R2Q1RK1 w - - 0 12")), "middlegame");
  // PX-1: the builder asks Insights.gamePhase. Four pieces left (two queens and two knights) is an
  // endgame there although 24 points of non-pawn material is not by the material rule alone; the
  // builder's old private copy called this middlegame (Botvinnik-Capablanca 1938, 32.Qg5+).
  const fourPieces = new Chess("8/p5kp/1p2Pn2/3pQ2p/2pP4/qnP5/6PP/6K1 w - - 0 32");
  assert.strictEqual(Insights.gamePhase(fourPieces), "endgame");
  assert.strictEqual(builder.phaseOf(fourPieces), "endgame", "phaseOf follows Insights.gamePhase");
  [new Chess(), new Chess("8/8/4k3/8/8/4K3/4P3/8 w - - 0 1"), fourPieces,
    new Chess("r1bq1rk1/pp2bppp/2n1pn2/2pp4/3P1B2/2PBPN2/PP1N1PPP/R2QK2R w KQ - 0 14")].forEach((chess) => {
    assert.strictEqual(builder.phaseOf(chess), Insights.gamePhase(chess));
  });
  // Opera Game, move 16: Qb8+! Nxb8 Rd8# is a queen sacrifice ending in mate
  assert.ok(!builder.isSacrifice("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", ["e2e4", "e7e5", "g1f3", "b8c6"]));
  const opera = replayFromStart(["e4", "e5", "Nf3", "d6", "d4", "Bg4", "dxe5", "Bxf3", "Qxf3", "dxe5", "Bc4", "Nf6", "Qb3", "Qe7", "Nc3", "c6", "Bg5", "b5", "Nxb5", "cxb5", "Bxb5+", "Nbd7", "O-O-O", "Rd8", "Rxd7", "Rxd7", "Rd1", "Qe6", "Bxd7+", "Nxd7"]);
  assert.ok(builder.isSacrifice(opera, ["b3b8", "d7b8", "d1d8"]), "Qb8+ Nxb8 Rd8# is a sacrifice");
  assert.ok(!builder.isSacrifice(opera, ["b3b8"]), "a one-move PV cannot show a sacrifice");
  // a plain trade is not a sacrifice: 1.e4 d5 2.exd5 Qxd5 3.Nc3 Qa5
  assert.ok(!builder.isSacrifice("rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2", ["e4d5", "d8d5", "b1c3", "d5a5"]));
});

function replayFromStart(sans) {
  const chess = new Chess();
  sans.forEach((san) => {
    const move = sanToMove(san, chess);
    assert.ok(move, `helper: ${san}`);
    chess.makeMove(move);
  });
  return chess.fen();
}

test("builder: static exchange finds real sacrifices and ignores plain moves", () => {
  const bauer = builder.loadGame("lasker-bauer-1889");
  assert.strictEqual(bauer.moves[28].san, "Bxh7+");
  assert.strictEqual(builder.seeSacrifice(bauer.moves[28].fenBefore, bauer.moves[28].uci), true, "Bxh7+ Kxh7 gives a bishop for a pawn");
  const opera = builder.loadGame("opera-1858");
  assert.strictEqual(opera.moves[30].san, "Qb8+");
  assert.strictEqual(builder.seeSacrifice(opera.moves[30].fenBefore, opera.moves[30].uci), true, "Qb8+ Nxb8 gives the queen");
  [0, 4, 8, 16, 26, 32].forEach((ply) => {
    assert.strictEqual(builder.seeSacrifice(opera.moves[ply].fenBefore, opera.moves[ply].uci), false, `${opera.moves[ply].san} is not a sacrifice`);
  });
  const fischer = builder.loadGame("byrne-fischer-1956");
  assert.strictEqual(fischer.moves[33].san, "Be6");
  assert.strictEqual(builder.seeSacrifice(fischer.moves[33].fenBefore, fischer.moves[33].uci), false, "the destination square of 17...Be6 is safe: the queen was already attacked");
  assert.strictEqual(builder.isSacrifice(fischer.moves[33].fenBefore, fischer.moves.slice(33, 45).map((m) => m.uci)), true, "but the game continuation shows the queen going");
  assert.strictEqual(builder.seeSacrifice(fischer.moves[35].fenBefore, fischer.moves[35].uci), false, "18...Bxc4+ wins a piece");
  assert.strictEqual(builder.seeSacrifice("8/8/8/8/8/8/8/K6k w - - 0 1", "a1a2"), false);
  assert.strictEqual(builder.seeSacrifice("8/8/8/8/8/8/8/K6k w - - 0 1", "e2e4"), false, "illegal moves are not sacrifices");
});

test("difficulty: easy is only what a beginner can see; plain quiet, opening and endgame moves are at least medium (learning-5)", () => {
  const at = (id, ply) => data.games.find((g) => g.id === id).positions.find((p) => p.ply === ply);
  const all = data.games.flatMap((g) => g.positions);
  const easy = all.filter((p) => p.difficulty === 1);
  easy.forEach((p) => assert.ok(/[x+#]/.test(p.san), `${p.fen}: ${p.san} is easy but it is neither a capture nor a check`));
  assert.ok(easy.length >= 25, `${easy.length} easy positions: enough for a mix`);
  assert.ok(all.filter((p) => p.difficulty === 3).length >= 40, "a strong player has hard positions to choose from");
  // Kg3 giving up pawns, the zugzwang move, Tal's pawn storm and Short's quiet rook move were all "easy".
  [["capablanca-tartakower-1924", "Kg3"], ["saemisch-nimzowitsch-1923", "h6"], ["tal-larsen-1965", "g4"], ["short-timman-1991", "R1d4"]].forEach(([id, san]) => {
    const p = data.games.find((g) => g.id === id).positions.find((x) => x.san === san);
    assert.ok(p.difficulty >= 2, `${id} ${san}`);
  });
  assert.strictEqual(at("opera-1858", 32).difficulty, 1, "a mate in one is easy");
  assert.strictEqual(at("tal-larsen-1965", 50).difficulty, 1, "taking a loose rook is easy");
});

test("builder: pickPositions spreads the choice and always keeps forced ones", () => {
  const mk = (ply, score, extra) => ({ ply, score, best: 100, cls: { mateLine: false }, ...extra });
  const cands = [];
  for (let ply = 8; ply < 60; ply += 2) cands.push(mk(ply, 20 - Math.abs(ply - 34) / 4));
  const picked = builder.pickPositions(cands, 6, []);
  assert.strictEqual(picked.length, 6);
  const plies = picked.map((c) => c.ply);
  assert.deepStrictEqual(plies.slice().sort((a, b) => a - b), plies, "returned in game order");
  assert.ok(plies[plies.length - 1] - plies[0] >= 20, "spread over the game rather than clustered around the best score");
  const forced = builder.pickPositions(cands, 6, [8, 58]);
  assert.ok(forced.some((c) => c.ply === 8) && forced.some((c) => c.ply === 58));
  assert.strictEqual(builder.pickPositions(cands.slice(0, 3), 6, []).length, 3, "never invents positions");
  // at most two mate-in-one positions
  const mates = [];
  for (let ply = 10; ply < 30; ply += 2) mates.push({ ply, score: 50, best: 99000, cls: { mateLine: true } });
  assert.ok(builder.pickPositions(mates, 6, []).length <= 2);
});

test("builder: describeCandidate flags recaptures, checks and few legal moves", () => {
  const game = builder.loadGame("opera-1858");
  const lines = (uci) => [{ score: 100, pv: [uci], depth: 16 }];
  const recapture = builder.describeCandidate(game, 8, lines(game.moves[8].uci)); // 5.Qxf3 recaptures on f3
  assert.strictEqual(recapture.isRecapture, true);
  assert.strictEqual(recapture.isCapture, true);
  const check = builder.describeCandidate(game, 20, lines(game.moves[20].uci)); // 11.Bxb5+
  assert.strictEqual(check.isCheck, true);
  const first = builder.describeCandidate(game, 0, lines(game.moves[0].uci));
  assert.strictEqual(first.legalCount, 20);
  assert.strictEqual(first.rank, 0);
  assert.strictEqual(builder.acceptableMaster(first, 20), true);
  const off = builder.describeCandidate(game, 0, [{ score: 100, pv: ["d2d4"], depth: 16 }]);
  assert.strictEqual(builder.acceptableMaster(off, 20), false);
});

test("builder: a capture, check or promotion with no combination behind it is 'forcing', never 'quiet' (RD-3)", () => {
  const game = builder.loadGame("opera-1858");
  const lines = (uci) => [{ score: 100, pv: [uci], depth: 16 }];
  // The features of one candidate, set by hand where the test needs them: a middlegame position, nothing hanging, a small gap.
  const candidate = (ply, over) => Object.assign(builder.describeCandidate(game, ply, lines(game.moves[ply].uci)), { phase: "middlegame", fullmove: 20, gapPct: 3, seeSacrifice: false, best: 100, second: 90 }, over || {});
  const capture = candidate(20); // 11.Bxb5+: a capture with check
  assert.ok(capture.isCapture && capture.isCheck, "the sample move is a capture and a check");
  assert.strictEqual(builder.classify(capture).kind, "forcing", "a forcing move with the alternatives close behind");
  assert.strictEqual(builder.classify(Object.assign({}, capture, { gapPct: 9 })).kind, "tactic", "a forcing move that clearly beats the others stays a tactic");
  assert.strictEqual(builder.classify(Object.assign({}, capture, { fullmove: 8 })).kind, "opening", "an early forcing move is an opening decision");
  assert.strictEqual(builder.classify(Object.assign({}, capture, { phase: "endgame" })).kind, "endgame", "the phase still comes first");
  const quiet = candidate(0, { isCapture: false, isCheck: false, isPromotion: false }); // 1.e4
  assert.strictEqual(builder.classify(quiet).kind, "quiet", "a move that is none of capture, check, promotion is quiet");
  assert.strictEqual(builder.classify(Object.assign({}, quiet, { gapPct: 15 })).kind, "only-move", "an only move that is quiet stays an only move");
  assert.strictEqual(builder.classify(Object.assign({}, quiet, { isPromotion: true })).kind, "forcing", "a promotion is forcing too");
  assert.strictEqual(builder.classify(Object.assign({}, capture, { isCapture: false, isCheck: true })).kind, "forcing", "a check alone is forcing");
  assert.ok(builder.BUILDER_VERSION >= 5, "the classification changed: the builder version moved with it");
});

// ------------------------------------------------------------ --check mode

function run(cwd, args) {
  return spawnSync(process.execPath, [path.join(cwd, "scripts", "build-classics.js"), ...args], { cwd, encoding: "utf8" });
}

function copyTree(from, to, filter) {
  fs.mkdirSync(to, { recursive: true });
  fs.readdirSync(from, { withFileTypes: true }).forEach((entry) => {
    const source = path.join(from, entry.name);
    const target = path.join(to, entry.name);
    if (filter && !filter(source)) return;
    if (entry.isDirectory()) copyTree(source, target, filter);
    else fs.copyFileSync(source, target);
  });
}

test("build --check passes on the committed data", () => {
  const result = run(ROOT, ["--check"]);
  assert.strictEqual(result.status, 0, result.stderr || result.stdout);
  assert.ok(/classics check ok/.test(result.stdout));
});

test("build --check detects illegal moves and stale data (on a scratch copy)", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ludus-classics-"));
  try {
    fs.mkdirSync(path.join(tmp, "scripts"), { recursive: true });
    fs.copyFileSync(path.join(ROOT, "scripts", "build-classics.js"), path.join(tmp, "scripts", "build-classics.js"));
    ["ludus.js", "chess.js", "pgn.js", "insights.js"].forEach((f) => { // insights.js: the builder's phase classifier (PX-1)
      fs.mkdirSync(path.join(tmp, "js"), { recursive: true });
      fs.copyFileSync(path.join(ROOT, "js", f), path.join(tmp, "js", f));
    });
    fs.mkdirSync(path.join(tmp, "js", "data"), { recursive: true });
    fs.copyFileSync(DATA_FILE, path.join(tmp, "js", "data", "classics.data.js"));
    copyTree(path.join(ROOT, "data", "classics"), path.join(tmp, "data", "classics"), (p) => !p.includes(`${path.sep}.cache`));

    assert.strictEqual(run(tmp, ["--check"]).status, 0, "the scratch copy starts consistent");

    // 1. an illegal move in a PGN
    const pgnFile = path.join(tmp, "data", "classics", "games", "opera-1858.pgn");
    const original = fs.readFileSync(pgnFile, "utf8");
    fs.writeFileSync(pgnFile, original.replace("1. e4 e5 2. Nf3 d6", "1. e4 e5 2. Nf3 Nf3"));
    let result = run(tmp, ["--check"]);
    assert.notStrictEqual(result.status, 0);
    assert.ok(/illegal or unparsable move "Nf3"/.test(result.stderr), result.stderr);

    // 2. a legal but different score makes the data stale
    fs.writeFileSync(pgnFile, original.replace("[Site \"Paris FRA\"]", "[Site \"Paris\"]"));
    result = run(tmp, ["--check"]);
    assert.notStrictEqual(result.status, 0);
    assert.ok(/stale: opera-1858\.pgn changed/.test(result.stderr), result.stderr);
    fs.writeFileSync(pgnFile, original);
    assert.strictEqual(run(tmp, ["--check"]).status, 0);

    // 3. notes edits make the data stale too
    const notesFile = path.join(tmp, "data", "classics", "notes.json");
    const notes = fs.readFileSync(notesFile, "utf8");
    fs.writeFileSync(notesFile, notes.replace("The Opera Game", "The Opera Game!"));
    result = run(tmp, ["--check"]);
    assert.notStrictEqual(result.status, 0);
    assert.ok(/stale: data\/classics\/notes\.json changed/.test(result.stderr), result.stderr);
    fs.writeFileSync(notesFile, notes);

    // 4. a result that contradicts a checkmate
    fs.writeFileSync(pgnFile, original.replace('[Result "1-0"]', '[Result "0-1"]').replace(/1-0\s*$/, "0-1\n"));
    result = run(tmp, ["--check"]);
    assert.notStrictEqual(result.status, 0);
    assert.ok(/checkmate but Result is 0-1/.test(result.stderr), result.stderr);
    fs.writeFileSync(pgnFile, original);

    // 5. a PGN without notes
    fs.writeFileSync(path.join(tmp, "data", "classics", "games", "extra.pgn"), original);
    result = run(tmp, ["--check"]);
    assert.notStrictEqual(result.status, 0);
    assert.ok(/no entry for game "extra"/.test(result.stderr), result.stderr);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("source PGNs: every file has the standard tags and only movetext", () => {
  const dir = path.join(ROOT, "data", "classics", "games");
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".pgn"));
  assert.strictEqual(files.length, data.games.length);
  files.forEach((f) => {
    const text = fs.readFileSync(path.join(dir, f), "utf8");
    ["Event", "Site", "Date", "White", "Black", "Result"].forEach((tag) => assert.ok(new RegExp(`^\\[${tag} "`, "m").test(text), `${f}: missing ${tag}`));
    const body = text.split(/\n\n/).slice(1).join("\n");
    assert.ok(!/[{};$]/.test(body), `${f}: movetext must be plain (no comments or NAGs)`);
    assert.ok(/(1-0|0-1|1\/2-1\/2)\s*$/.test(body), `${f}: movetext must end with the result`);
  });
});

// ------------------------------------------------ hand-written texts (QA: CNT-006, CNT-017..020, CNT-028)

// Every text of a game: title, blurb and moment notes, in both languages.
function gameTexts(game) {
  const out = [];
  ["es", "en"].forEach((lang) => {
    out.push({ lang, where: `${game.id} title`, text: game.title[lang] });
    out.push({ lang, where: `${game.id} blurb`, text: game.blurb[lang] });
    game.positions.filter((p) => p.note).forEach((p) => out.push({ lang, where: `${game.id} note@${p.ply}`, text: p.note[lang] }));
  });
  return out;
}

const ES_TO_EN = { R: "K", D: "Q", T: "R", A: "B", C: "N" };

// Replays every quoted move of a text from the game's own position at that ply: the quote must be legal, its check
// and mate marks must be true, and the piece letters must be the ones of the text's language.
function checkQuotedMoves(game, { lang, where, text }) {
  const moves = [];
  Classics.quotedMoveRuns(text).forEach((run) => {
    assert.ok(run.ply <= game.moves.length, `${where}: move number beyond the game`);
    const chess = new Chess();
    for (let i = 0; i < run.ply; i += 1) chess.makeMove(sanToMove(game.moves[i], chess));
    run.words.forEach((word) => {
      const written = word.text.replace(/[!?]+$/, "");
      if (lang === "es") assert.ok(!/^[KQBN]/.test(written) && !/=[KQBN]/.test(written), `${where}: "${word.text}" uses English piece letters in a Spanish text (R D T A C)`);
      else assert.ok(!/^[DTAC]/.test(written) && !/=[DTAC]/.test(written), `${where}: "${word.text}" uses Spanish piece letters in an English text`);
      const english = lang === "es" ? written.replace(/^[RDTAC]/, (l) => ES_TO_EN[l]).replace(/=([RDTAC])/, (m, l) => `=${ES_TO_EN[l]}`) : written;
      const move = sanToMove(english, chess);
      assert.ok(move, `${where}: the quoted move "${word.text}" is not legal there (${chess.fen()})`);
      assert.strictEqual(moveToSan(chess, move).replace(/[+#]$/, ""), english.replace(/[+#]$/, ""), `${where}: "${word.text}" is not written the canonical way`);
      chess.makeMove(move);
      const check = chess.inCheck(chess.turn);
      const mate = check && chess.generateMoves().length === 0;
      if (/#$/.test(word.text.replace(/[!?]+$/, ""))) assert.ok(mate, `${where}: "${word.text}" is marked as mate but is not`);
      else if (/\+$/.test(written)) assert.ok(check && !mate, `${where}: "${word.text}" is marked as check but ${mate ? "it is mate" : "it is not check"}`);
      moves.push(english.replace(/[+#]$/, ""));
    });
  });
  return moves;
}

test("texts: every quoted move replays legally, with the piece letters of its language, and both languages quote the same moves", () => {
  let quoted = 0;
  data.games.forEach((g) => {
    const byWhere = {};
    gameTexts(g).forEach((item) => {
      const moves = checkQuotedMoves(g, item);
      quoted += moves.length;
      (byWhere[item.where] = byWhere[item.where] || {})[item.lang] = moves;
    });
    Object.keys(byWhere).forEach((where) => {
      assert.deepStrictEqual(byWhere[where].es, byWhere[where].en, `${where}: the Spanish and the English text quote different moves`);
    });
  });
  assert.ok(quoted > 150, `the texts quote many moves (found ${quoted})`);
  // Quotes without a move number ("...Ne2+, ...Nxd4+") are not replayed, but the letters of a whole text still have to match its language.
  const loose = (letters) => new RegExp(`(?<![A-Za-z0-9])[${letters}](?:[a-h][1-8]?|[1-8])?x?[a-h][1-8](?:=[QRBNDTAC])?[+#]?(?![A-Za-z0-9])`, "g");
  data.games.forEach((g) => {
    gameTexts(g).forEach(({ lang, where, text }) => {
      const wrong = text.match(lang === "es" ? loose("KQBN") : loose("DTAC"));
      assert.ok(!wrong, `${where}: ${lang === "es" ? "English" : "Spanish"} piece letters in a ${lang} text: ${wrong}`);
    });
  });
});

test("texts: Spanish notation is unambiguous and Classics.localizeQuotedMoves re-spells quotes for the notation setting", () => {
  const Chess2 = chessApi;
  assert.strictEqual(typeof Classics.localizeQuotedMoves, "function");
  const es = "Sacrificio de caballo: 10.Cxb5 cxb5 11.Axb5+ y luego 17...Dxf3! 18.gxf3 Tg6+; 25.Rd2 gxf1=D+ y 1.b3.";
  const en = "Knight sacrifice: 10.Nxb5 cxb5 11.Bxb5+ and then 17...Qxf3! 18.gxf3 Rg6+; 25.Kd2 gxf1=Q+ and 1.b3.";
  if (typeof Chess2.localizeSan === "function") {
    // auto follows the language of the page; the settings style overrides it
    assert.strictEqual(Classics.localizeQuotedMoves(es, "es", { lang: "es" }), es);
    assert.strictEqual(Classics.localizeQuotedMoves(en, "en", { lang: "en" }), en);
    const esWithEnglishLetters = "Sacrificio de caballo: 10.Nxb5 cxb5 11.Bxb5+ y luego 17...Qxf3! 18.gxf3 Rg6+; 25.Kd2 gxf1=Q+ y 1.b3.";
    const enWithSpanishLetters = "Knight sacrifice: 10.Cxb5 cxb5 11.Axb5+ and then 17...Dxf3! 18.gxf3 Tg6+; 25.Rd2 gxf1=D+ and 1.b3.";
    assert.strictEqual(Classics.localizeQuotedMoves(es, "es", { lang: "en" }), esWithEnglishLetters, "a Spanish text on an English page reads in English letters");
    assert.strictEqual(Classics.localizeQuotedMoves(en, "en", { lang: "es" }), enWithSpanishLetters, "an English text on a Spanish page reads in Spanish letters");
    assert.strictEqual(Classics.localizeQuotedMoves(es, "es", { lang: "es", style: "english" }), esWithEnglishLetters, "an explicit english style wins over the language");
    assert.strictEqual(Classics.localizeQuotedMoves(en, "en", { lang: "en", style: "spanish" }), enWithSpanishLetters, "an explicit spanish style wins over the language");
  }
  // prose that only looks like moves is left alone: results, dates, years, ordinals
  ["La partida quedó registrada 1-0 el 17 de agosto de 1895 (2½-2½).", "1.er Congreso y 18.º campeonato, 2021. Fue la 136."].forEach((text) => {
    assert.deepStrictEqual(Classics.quotedMoveRuns(text), [], text);
    assert.strictEqual(Classics.localizeQuotedMoves(text, "es", { lang: "en" }), text);
  });
  // PX-2: a run that ends on a numbered move followed by punctuation ("27.Axe5, y") is one run. It used to be found a
  // second time from its own move number, and the re-spelled text then carried the last move twice ("27.Bxe5Bxe5").
  const closing = "En la partida siguió 24...Axf5 25.gxf5 fxe5 26.Te1 Ad6 27.Axe5, y las blancas recuperaron el peón.";
  assert.deepStrictEqual(Classics.quotedMoveRuns(closing).map((run) => [run.ply, run.words.map((w) => w.text).join(" ")]), [[47, "Axf5 gxf5 fxe5 Te1 Ad6 Axe5"]]);
  if (typeof Chess2.localizeSan === "function") {
    assert.strictEqual(Classics.localizeQuotedMoves(closing, "es", { lang: "en" }), "En la partida siguió 24...Bxf5 25.gxf5 fxe5 26.Re1 Bd6 27.Bxe5, y las blancas recuperaron el peón.");
  }
  // ...and no text of the library has two runs that share a word
  data.games.forEach((g) => gameTexts(g).forEach((item) => {
    const starts = Classics.quotedMoveRuns(item.text).flatMap((run) => run.words.map((w) => w.start));
    assert.strictEqual(new Set(starts).size, starts.length, `${item.where}: a quoted move is listed twice`);
  }));
  // every Spanish letter maps to a different English one: the quote can always be read back
  assert.strictEqual(new Set(Object.values(ES_TO_EN)).size, 5);
});

test("texts: one Spanish spelling per person, and the display tables cover every White, Black and Event tag", () => {
  const banned = /\b(Kasparov|Karpov|Kramnik|Korchnoi|Saemisch|Jose Raul|Mikhail Kasparov)\b/;
  data.games.forEach((g) => {
    gameTexts(g).filter((item) => item.lang === "es").forEach((item) => assert.ok(!banned.test(item.text), `${item.where}: Spanish texts use Kaspárov, Kárpov, Kórchnoi, Sämisch, José Raúl: "${item.text.match(banned)}"`));
    [g.white, g.black].forEach((raw) => assert.ok(data.names[raw] && data.names[raw].es && data.names[raw].en, `${g.id}: no display name for "${raw}"`));
    assert.ok(data.events[g.event] && data.events[g.event].es && data.events[g.event].en, `${g.id}: no display form for the event "${g.event}"`);
  });
  const usedNames = new Set(data.games.flatMap((g) => [g.white, g.black]));
  const usedEvents = new Set(data.games.map((g) => g.event));
  assert.deepStrictEqual(Object.keys(data.names).sort(), [...usedNames].sort(), "names has no unused entries");
  assert.deepStrictEqual(Object.keys(data.events).sort(), [...usedEvents].sort(), "events has no unused entries");
  // the forms the Spanish UI shows
  assert.strictEqual(Classics.displayName("Garry Kasparov", "es"), "Garry Kaspárov");
  assert.strictEqual(Classics.displayName("Garry Kasparov", "en"), "Garry Kasparov");
  assert.strictEqual(Classics.displayName("Anatoly Karpov", "es"), "Anatoli Kárpov");
  assert.strictEqual(Classics.displayName("Jose Raul Capablanca", "es"), "José Raúl Capablanca");
  assert.strictEqual(Classics.displayName("Jose Raul Capablanca", "en"), "José Raúl Capablanca");
  assert.strictEqual(Classics.displayEvent("Tal Memorial", "es"), "Memorial Tal");
  assert.strictEqual(Classics.displayEvent("Casual game", "es"), "Partida amistosa");
  assert.strictEqual(Classics.displayEvent("Amsterdam", "es"), "Torneo de Ámsterdam");
  // a person's own games pass through unchanged, and so does prototype-ish input
  ["magnus_fan_77", "constructor", "__proto__", "", undefined, null].forEach((raw) => {
    assert.strictEqual(Classics.displayName(raw, "es"), raw === undefined || raw === null ? "" : raw);
    assert.strictEqual(Classics.displayEvent(raw, "en"), raw === undefined || raw === null ? "" : raw);
  });
  // the library list carries the display forms next to the raw tags
  const item = Classics.list().find((g) => g.id === "karpov-kasparov-1985-g16");
  assert.deepStrictEqual(item.display.white, { es: "Anatoli Kárpov", en: "Anatoly Karpov" });
  assert.deepStrictEqual(item.display.black, { es: "Garry Kaspárov", en: "Garry Kasparov" });
  assert.strictEqual(item.white, "Anatoly Karpov", "the raw tag stays the stable key");
  // a position's meta keeps the raw strings too (stored notebook cards carry them)
  const position = Classics.positions("karpov-kasparov-1985-g16", { count: 1, shuffle: false })[0];
  assert.strictEqual(position.meta.players, "Anatoly Karpov vs Garry Kasparov");
});

test("texts: the English strings are American English (polish RD-1), and the Spanish ones carry no English chess word (RD-2)", () => {
  const british = require("./_british.js");
  const entries = [];
  Object.keys(data.names).forEach((raw) => entries.push([`names "${raw}"`, data.names[raw].en]));
  Object.keys(data.events).forEach((raw) => entries.push([`events "${raw}"`, data.events[raw].en]));
  data.games.forEach((g) => {
    entries.push([`${g.id} title`, g.title.en], [`${g.id} blurb`, g.blurb.en], [`${g.id} opening`, g.opening.en]);
    g.positions.filter((p) => p.note).forEach((p) => entries.push([`${g.id} note@${p.ply}`, p.note.en]));
    // The sources are English whatever the page language says, and the screen shows them (lang="en").
    g.sources.forEach((source, i) => entries.push([`${g.id} source ${i}`, source]));
  });
  assert.ok(entries.length > 250, `a sizeable set of strings is scanned (${entries.length})`);
  british.assertAmerican(assert, entries, "data/classics/notes.json");
  // The labels this module registers (kinds, themes, difficulty, "You play ...").
  const labels = [];
  Classics.KINDS.forEach((k) => labels.push([`kind ${k}`, Classics.kindLabel(k, "en")], [`kindHint ${k}`, Classics.kindHint(k, "en")]));
  Classics.THEMES.forEach((id) => labels.push([`theme ${id}`, Classics.themeLabel(id, "en")]));
  [1, 2, 3].forEach((n) => labels.push([`difficulty ${n}`, Classics.difficultyLabel(n, "en")]));
  ["w", "b"].forEach((side) => labels.push([`playing ${side}`, Classics.playingLabel(side, "en")]));
  british.assertAmerican(assert, labels, "js/classics.js");
  // The opening names that read "Defence" in British books are "Defense" here, in every game.
  const openings = data.games.map((g) => g.opening.en).filter((name) => /\bDefen[cs]e\b/.test(name));
  assert.ok(openings.length >= 10 && openings.every((name) => /\bDefense\b/.test(name)), `opening names: ${openings.join(" | ")}`);
  // Spanish events: the English word "match" is not Spanish chess vocabulary (a "match" is an "encuentro" or a "duelo"; the title
  // contested is a "campeonato"), and one spelling per event: no two Spanish event names are equal.
  const esEvents = Object.keys(data.events).map((raw) => data.events[raw].es);
  esEvents.forEach((name) => assert.ok(!/\bmatch(es)?\b/i.test(name), `Spanish event "${name}" uses the English word "match"`));
  assert.strictEqual(new Set(esEvents).size, esEvents.length, "no two events share a Spanish name");
  data.games.forEach((g) => {
    ["title", "blurb"].forEach((field) => assert.ok(!/\bmatch(es)?\b/i.test(g[field].es), `${g.id} ${field}: the Spanish text uses the English word "match"`));
    g.positions.filter((p) => p.note).forEach((p) => assert.ok(!/\bmatch(es)?\b/i.test(p.note.es), `${g.id} note@${p.ply}: the Spanish text uses the English word "match"`));
  });
});

test("texts: dates are never finer than what was confirmed", () => {
  // day/month precision needs evidence (docs/CLASSICS_DATA.md "Fact-check pass"); everything else is year-only
  const CONFIRMED = {
    "immortal-1851": "1851.06.21", "lasker-bauer-1889": "1889.08.26", "steinitz-bardeleben-1895": "1895.08.17",
    "rotlewi-rubinstein-1907": "1907.12.26", "levitsky-marshall-1912": "1912.07.20", "saemisch-nimzowitsch-1923": "1923.03.??",
    "botvinnik-capablanca-1938": "1938.11.22", "byrne-fischer-1956": "1956.10.17", "spassky-bronstein-1960": "1960.02.??",
    "tal-larsen-1965": "1965.08.??", "larsen-spassky-1970": "1970.03.31", "fischer-spassky-1972-g6": "1972.07.23",
    "karpov-kasparov-1985-g16": "1985.10.15", "short-timman-1991": "1991.10.21", "deepblue-kasparov-1997-g6": "1997.05.11",
    "kasparov-topalov-1999": "1999.01.20", "polgar-kasparov-2002": "2002.09.09", "aronian-anand-2013": "2013.01.15",
    "carlsen-nepomniachtchi-2021-g6": "2021.12.03",
  };
  data.games.forEach((g) => {
    const yearOnly = `${g.year}.??.??`;
    assert.ok(g.date === yearOnly || g.date === CONFIRMED[g.id], `${g.id}: date ${g.date} has no confirmation (add the evidence to its sources and to this list, or make it year-only)`);
  });
});

test("texts: claims that were corrected stay corrected (Marshall attack, Kasparov-Topalov rooks, Deep Blue note, Evans and Carlsen hedges)", () => {
  const game = (id) => data.games.find((g) => g.id === id);
  // CNT-017: "kept for years" is unproven, so the blurb either says so or does not say it
  const cm = game("capablanca-marshall-1918");
  assert.ok(!/guardaba desde hacía años/.test(cm.blurb.es) && /no está probado/.test(cm.blurb.es), "es blurb hedges the 'saved for years' story");
  assert.ok(!/had kept his new|in reserve for years/.test(cm.blurb.en) && /unproven/.test(cm.blurb.en), "en blurb hedges the 'saved for years' story");
  // CNT-018: replay the game; only 24.Rxd4 (and later 37.Rd7) gives a rook away, 25.Re7+ and 30.Rxb7 do not
  const kt = game("kasparov-topalov-1999");
  const { fens } = replay(kt);
  const whiteRooksAfter = (ply) => (fens[ply + 1].split(" ")[0].match(/R/g) || []).length; // fens[i + 1] is the position after ply i
  assert.strictEqual(whiteRooksAfter(47) - whiteRooksAfter(46), -1, "24...cxd4 captures the rook of 24.Rxd4");
  assert.strictEqual(whiteRooksAfter(49), whiteRooksAfter(47), "25.Re7+ Kb6 does not lose a rook");
  assert.strictEqual(whiteRooksAfter(59), whiteRooksAfter(57), "30.Rxb7 Qc4 does not lose a rook");
  gameTexts(kt).forEach((item) => assert.ok(!/(segundo|tercer) sacrificio de torre|tres sacrificios de torre|(second|third) rook sacrifice|three rook sacrifices/i.test(item.text), `${item.where}: counts rook sacrifices the board does not show`));
  // CNT-020: the Deep Blue note says the same in both languages
  const db = game("deepblue-kasparov-1997-g6").positions.find((p) => p.note);
  assert.ok(/enrocar/.test(db.note.es) && /castle/.test(db.note.en), "both notes say Black can no longer castle");
  assert.ok(!/tears apart/.test(db.note.en), "the English note no longer says more than the Spanish one");
  // CNT-019: superlatives that can go stale or were unsourced
  assert.ok(/hasta ahora/.test(game("carlsen-nepomniachtchi-2021-g6").blurb.es) && /so far/.test(game("carlsen-nepomniachtchi-2021-g6").blurb.en), "the longest-game claim is hedged");
  assert.ok(!/casi ausente|almost absent/.test(game("kasparov-anand-1995-riga").blurb.es + game("kasparov-anand-1995-riga").blurb.en), "the 'absent for a century' claim is gone");
  assert.ok(!/antologad|anthologised/.test(game("polugaevsky-nezhmetdinov-1958").blurb.es + game("polugaevsky-nezhmetdinov-1958").blurb.en), "the unsourced 'most anthologised' claim is gone");
  // the Réti game is a casual game (Tartakower called it a Freipartie), not a tournament called "Vienna"
  assert.strictEqual(game("reti-tartakower-1910").event, "Casual game");
});

test("texts: the Polgar-Kasparov game (PX-2) is the library's game by a woman and keeps its claims to what was checked", () => {
  const pk = data.games.find((g) => g.id === "polgar-kasparov-2002");
  assert.ok(pk, "the library has Polgar-Kasparov, Moscow 2002");
  assert.strictEqual(pk.white, "Judit Polgar");
  assert.strictEqual(pk.black, "Garry Kasparov");
  assert.strictEqual(pk.result, "1-0");
  assert.strictEqual(pk.protagonist, "w", "the learner plays Polgar's side");
  assert.strictEqual(pk.moves.length, 84, "42 moves, ending 42.Rxg7 Kc8");
  assert.strictEqual(pk.moves[0], "e4");
  assert.strictEqual(pk.moves[83], "Kc8");
  // The score agrees with every public copy that was compared (docs/CLASSICS_DATA.md): spot-check the moves the notes quote.
  assert.deepStrictEqual(pk.moves.slice(14, 16), ["Qxd8+", "Kxd8"], "queens come off on move 8");
  assert.strictEqual(pk.moves[46], "Bf4");
  assert.strictEqual(pk.moves[76], "Rcc7");
  assert.strictEqual(pk.moves[82], "Rxg7");
  // A search summary said Kasparov resigned "two pawns down"; the board shows 4 pawns against 3 (and both rooks on the 7th),
  // so no text may say two pawns.
  const { chess } = replay(pk);
  const count = (piece) => chess.board.filter((p) => p === piece).length;
  assert.strictEqual(count("P"), 4);
  assert.strictEqual(count("p"), 3);
  gameTexts(pk).forEach((item) => assert.ok(!/dos peones|two pawns/i.test(item.text), `${item.where}: the board shows one pawn, not two`));
  // The "first woman to beat the world number one" claim comes from search summaries only: it must stay hedged.
  assert.ok(/suele presentarse/.test(pk.blurb.es) && /usually presented/.test(pk.blurb.en), "the 'first woman' claim is hedged in both languages");
  assert.deepStrictEqual(data.names["Judit Polgar"], { es: "Judit Polgár", en: "Judit Polgár" });
  assert.strictEqual(Classics.displayEvent("Russia vs Rest of the World", "es"), "Rusia contra el Resto del Mundo");
});

// ---------------------------------------------------------------- runner

(async () => {
  let failed = 0;
  for (const { name, fn } of tests) {
    try {
      await fn();
      console.log(`ok   ${name}`);
    } catch (error) {
      failed += 1;
      console.error(`FAIL ${name}\n${error && error.stack ? error.stack : error}`);
    }
  }
  if (failed) {
    console.error(`\n${failed} of ${tests.length} classics tests failed`);
    process.exit(1);
  }
  console.log(`\nclassics tests passed (${tests.length} tests, ${data.games.length} games, ${data.games.reduce((s, g) => s + g.positions.length, 0)} positions)`);
})();
