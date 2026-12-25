// Playing the person's own games without a connection (Ludus.game.offline, app.js): the prepared games and what the search
// learned about them do not expire, the count is of positions a session can really serve, and a failure says why.
// The network and the engine are stubs; the IndexedDB is the in-memory one, shared between two loads (a reload).
"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { load, localScripts } = require("./_load.js");
const { createFakeDom } = require("./_fakedom.js");
const { createFakeIndexedDB } = require("./_fakeidb.js");

const DAY = 24 * 60 * 60 * 1000;
// Ana blunders on 4.Ng5 and on 8.Nxf7.
const SAN = "e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 d4 exd4 O-O Be7 Nxf7 Kxf7".split(" ");
const BLUNDERS = [6, 14];
const games = (n) => Array.from({ length: n }, (_, i) => [
  '[Event "Rated"]', `[Site "https://lichess.org/g${i}"]`, '[White "Ana"]', '[Black "Rival"]', '[Result "*"]', "",
  `${SAN.map((san, ply) => (ply % 2 ? san : `${ply / 2 + 1}. ${san}`)).join(" ")} *`, "",
].join("\n")).join("\n");

function openPage({ idb = createFakeIndexedDB(), storageMap = new Map(), days = 0 } = {}) {
  const dom = createFakeDom({ languages: ["en"], storageMap });
  if (!dom.document.removeEventListener) dom.document.removeEventListener = () => {};
  storageMap.set("ludus.firstRun.v1", "1");
  storageMap.delete("ludus.remoteFetchThrottle.v1");
  const env = load({
    dom, app: false,
    console: { log() {}, info() {}, debug() {}, warn() {}, error: console.error },
    skip: localScripts().filter((script) => script.startsWith("js/ui/")),
    globals: { indexedDB: idb, requestAnimationFrame: (fn) => setTimeout(fn, 0) },
  });
  if (days) env.run(`{ const real = Date.now.bind(Date); Date.now = () => real() + ${days * DAY}; }`);
  const { Ludus } = env.context;
  Ludus.ui = { toast() {} };
  Ludus.Screens = {};
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "..", "app.js"), "utf8"), env.context, { filename: "app.js" });
  const page = { env, Ludus, idb, storageMap, urls: [], searches: 0, consents: [], count: 5, agree: true };
  env.context.confirmRemoteFetchConsent = async (provider, user, options) => { page.consents.push(Boolean(options && options.offline)); return page.agree; };
  env.context.sleepMs = () => new Promise((resolve) => setTimeout(resolve, 0));
  env.context.fetch = async (url) => {
    page.urls.push(String(url));
    if (page.noNetwork) throw new TypeError("Failed to fetch");
    return { ok: true, status: 200, headers: { get: () => null }, text: async () => (/perfType=classical/.test(url) ? games(page.count) : "") };
  };
  env.context.ensureEngineForSession = async () => {};
  env.context.engineSourceName = () => page.engine || "stockfish";
  const { Chess, sanToMove, moveToUci } = Ludus.chess;
  const chess = new Chess();
  const plies = SAN.map((san, ply) => {
    const move = sanToMove(san, chess);
    const info = { fen: chess.fen(), uci: moveToUci(move), blunder: BLUNDERS.includes(ply), other: chess.generateMoves().map(moveToUci).find((uci) => uci !== moveToUci(move)) };
    chess.makeMove(move);
    return info;
  });
  env.context.analyzePosition = async (fen, options = {}) => {
    page.searches += 1;
    if (page.onSearch) page.onSearch();
    const { blunder, other } = plies.find((entry) => entry.fen === fen);
    const line = (uci, value) => ({ lines: [{ multipv: 1, depth: 14, score: { type: "cp", value }, pv: [uci] }], source: "stockfish", depth: 14, aborted: false });
    return options.searchMoves && options.searchMoves.length ? line(options.searchMoves[0], blunder ? -200 : 20) : line(other, blunder ? 300 : 30);
  };
  page.offline = Ludus.game.offline;
  return page;
}

const prepare = (page, extra) => page.offline.prepare({ provider: "lichess", username: "Ana", target: 60, ...extra });
const tests = [];
const test = (name, fn) => tests.push({ name, fn });

test("prepared games ask for 300, say they are kept, and are still ready to play two months later, without the network or a search", async () => {
  const first = openPage();
  assert.strictEqual((await first.offline.status()).accounts.length, 0);
  const result = await prepare(first);
  assert.deepStrictEqual({ ...result }, { status: "ready", ready: 2, exhausted: true, note: "" });
  assert.match(first.urls[0], /max=300/);
  assert.deepStrictEqual(first.consents, [true], "the question says the games are kept");
  assert.strictEqual(first.offline.job(), null);

  const later = openPage({ idb: first.idb, storageMap: first.storageMap, days: 60 });
  later.noNetwork = true;
  await later.env.context.purgeExpiredRemotePgnCache();
  const { accounts, sessionSize } = await later.offline.status();
  assert.strictEqual(sessionSize, 10);
  assert.strictEqual(accounts.length, 1);
  assert.strictEqual(accounts[0].ready, 2);
  assert.strictEqual(accounts[0].games, 5);
  // A session over them: the wizard finds the saved copy and the search serves the ready positions at once.
  later.Ludus.game.openOwnGamesSetup({ mode: "solo", provider: "lichess", username: "Ana" });
  assert.strictEqual(await later.env.run("(async () => ensurePgnSourceAvailable(STATE.sessionToken))()"), true);
  const ctx = await later.env.run("(async () => loadCandidateAnalysisContext(getEffectiveAnalysisConfig()))()");
  assert.ok(await later.env.context.searchNextMistake(ctx));
  assert.strictEqual(later.searches, 0);
  assert.strictEqual(later.urls.length, 0);
});

test("an ordinary download still expires after 7 days", async () => {
  const first = openPage();
  first.Ludus.game.openOwnGamesSetup({ mode: "solo", provider: "lichess", username: "Ana" });
  await first.env.run("(async () => ensurePgnSourceAvailable(STATE.sessionToken))()");
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepStrictEqual(first.consents, [false]);
  assert.strictEqual((await first.env.context.readAllSaved("pgn")).length, 1);
  const later = openPage({ idb: first.idb, storageMap: first.storageMap, days: 8 });
  await later.env.context.purgeExpiredRemotePgnCache();
  assert.strictEqual((await later.env.context.readAllSaved("pgn")).length, 0);
});

test("a position the person played is no longer counted", async () => {
  const page = openPage();
  await prepare(page);
  const { Profile } = page.Ludus;
  Profile.ensureActive();
  const verdict = (await page.env.context.readAllSaved("verdicts")).find((entry) => entry.verdict === "mistake");
  Profile.recordRound({ fen: verdict.data.fen, positionId: `own:${page.Ludus.util.hashString(verdict.data.fen)}`, source: "own", sessionKind: "own", points: 4, userUci: "d2d4", bestUci: "d2d4" });
  assert.strictEqual((await page.offline.status()).accounts[0].ready, 1);
});

test("without a connection: nothing prepared is a clear failure; prepared games are used as they are", async () => {
  const page = openPage();
  page.noNetwork = true;
  const failed = await prepare(page);
  assert.strictEqual(failed.status, "failed");
  assert.ok(failed.message && !/Failed to fetch|download\./.test(failed.message), failed.message);
  assert.strictEqual((await page.offline.status()).accounts.length, 0);
  page.noNetwork = false;
  await prepare(page);
  const later = openPage({ idb: page.idb, storageMap: page.storageMap, days: 30 });
  later.noNetwork = true;
  const again = await prepare(later);
  assert.strictEqual(again.status, "ready");
  assert.strictEqual(again.ready, 2);
  assert.ok(again.note, "it says the games are the ones from before");
});

test("a later ordinary download of a prepared account is as big and stays kept", async () => {
  const page = openPage();
  await prepare(page);
  const later = openPage({ idb: page.idb, storageMap: page.storageMap, days: 20 });
  later.count = 7;
  later.Ludus.game.openOwnGamesSetup({ mode: "solo", provider: "lichess", username: "Ana" });
  later.env.run("STATE.setupWizard.freshGamesFor = consentKey('lichess', 'Ana')");
  await later.env.run("(async () => ensurePgnSourceAvailable(STATE.sessionToken))()");
  assert.match(later.urls[0], /max=300/);
  assert.strictEqual((await later.offline.status()).accounts[0].games, 7);
});

test("saying no, a session that starts and Stop end it, and what was found stays", async () => {
  const page = openPage();
  page.agree = false;
  assert.strictEqual((await prepare(page)).status, "stopped");
  assert.strictEqual(page.urls.length, 0);
  page.agree = true;
  page.onSearch = () => { if (page.searches === 12) page.env.run("beginSessionWork()"); };
  assert.strictEqual((await prepare(page)).status, "stopped");
  assert.strictEqual((await page.offline.status()).accounts.length, 1);
  page.onSearch = () => { if (page.searches === 20) page.offline.cancel(); };
  assert.strictEqual((await prepare(page)).status, "stopped");
  page.onSearch = null;
  assert.strictEqual((await prepare(page)).ready, 2);
  assert.strictEqual(page.urls.filter((url) => /perfType=classical/.test(url)).length, 1, "it goes on with the games it has");
});

test("the target stops the search; an impossible username, the backup engine and \"do not keep\" say why", async () => {
  const page = openPage();
  const one = await prepare(page, { target: 1 });
  assert.deepStrictEqual([one.ready, one.exhausted], [1, false]);
  assert.strictEqual((await prepare(page, { username: "a b" })).field, "username");
  assert.ok(page.offline.check("lichess", "a b") && page.offline.check("lichess", "Ana") === "");
  page.engine = "local";
  assert.match((await prepare(page)).message, /engine/);
  page.Ludus.game.savedDownloads.setKeep(false);
  assert.match((await prepare(page)).message, /Settings/);
  assert.strictEqual((await page.offline.status()).keep, false);
});

test("deleting the saved games deletes the prepared ones and what was learned about them", async () => {
  const page = openPage();
  await prepare(page);
  await page.Ludus.game.savedDownloads.clear();
  assert.strictEqual((await page.offline.status()).accounts.length, 0);
  assert.strictEqual((await page.env.context.readAllSaved("verdicts")).length, 0);
});

test("Stop during the download and deleting the games leave nothing behind", async () => {
  for (const action of ["cancel", "clear"]) {
    const page = openPage();
    page.env.context.fetch = async () => ({ ok: true, status: 200, headers: { get: () => null }, text: async () => {
      if (action === "cancel") page.offline.cancel();
      else await page.Ludus.game.savedDownloads.clear();
      return games(150);
    } });
    assert.strictEqual((await prepare(page)).status, "stopped");
    assert.strictEqual((await page.env.context.readAllSaved("pgn")).length, 0, action);
  }
  const page = openPage();
  let cleared = false;
  page.onSearch = () => { if (page.searches === 9 && !cleared) { cleared = true; void page.Ludus.game.savedDownloads.clear(); } };
  assert.strictEqual((await prepare(page)).status, "stopped");
  assert.strictEqual((await page.env.context.readAllSaved("verdicts")).length, 0, "nor a verdict");
});

test("a newer download keeps the older games that still have positions to play", async () => {
  const page = openPage();
  await prepare(page);
  const later = openPage({ idb: page.idb, storageMap: page.storageMap, days: 400 });
  later.env.context.fetch = async (url) => ({ ok: true, status: 200, headers: { get: () => null }, text: async () => (/classical/.test(url)
    ? '[Event "New"]\n[Site "https://lichess.org/new"]\n[White "Ana"]\n[Black "Rival"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 1-0\n' : "") });
  assert.strictEqual((await prepare(later)).ready, 2);
  assert.strictEqual((await later.offline.status()).accounts[0].games, 6);
});

test("a change of settings on the way starts the count again, and no verdict is saved under the wrong settings", async () => {
  const page = openPage();
  let changed = false;
  page.onSearch = () => { if (page.searches === 9 && !changed) { changed = true; page.Ludus.Settings.set("engine.strength", "fast"); } };
  const before = page.env.run("currentVerdictSignature()");
  const result = await prepare(page);
  assert.ok(changed && page.env.run("currentVerdictSignature()") !== before, "the settings did change");
  assert.strictEqual(result.ready, 2);
  const status = (await page.offline.status()).accounts[0];
  assert.deepStrictEqual([status.ready, status.searched], [2, true]);
});

test("a session that starts during the download does not have to wait or be asked again", async () => {
  const page = openPage();
  page.env.run("recordRemoteFetch(true)");
  assert.strictEqual(page.env.run("remoteFetchThrottleBlock('lichess')"), null);
  page.env.run("recordRemoteFetch()");
  assert.ok(page.env.run("remoteFetchThrottleBlock('lichess')"));
});

test("no room to save: it ends and says so", async () => {
  const page = openPage();
  await new Promise((resolve) => setTimeout(resolve, 20)); // the purge of the start is over
  const open = page.env.context.openRemotePgnCacheDb;
  page.env.context.openRemotePgnCacheDb = async () => {
    const db = await open();
    const transaction = db.transaction.bind(db);
    db.transaction = (names, mode) => {
      if (mode !== "readwrite") return transaction(names, mode);
      const tx = { objectStore: () => ({ put() {} }) };
      setTimeout(() => tx.onabort && tx.onabort(), 0);
      return tx;
    };
    return db;
  };
  const result = await prepare(page);
  assert.strictEqual(result.status, "failed");
  assert.match(result.message, /space/);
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
  if (failed) process.exit(1);
  console.log(`offline-games.test.js passed (${tests.length} tests)`);
  process.exit(0);
})();
