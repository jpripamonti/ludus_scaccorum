// Coming back to the own-games wizard (which site, whose games, how old they are) and the first session with a clock.
"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { load, localScripts } = require("./_load.js");
const { createFakeDom } = require("./_fakedom.js");
const { createFakeIndexedDB } = require("./_fakeidb.js");

const DAY = 24 * 60 * 60 * 1000;
const tests = [];
const test = (name, fn) => tests.push({ name, fn });
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(condition, label) {
  for (let i = 0; i < 400; i += 1) {
    if (condition()) return;
    await delay(5);
  }
  throw new Error(`timed out waiting for ${label}`);
}

// A page of the app; the same idb and storageMap in a second one are the same browser after a reload.
function openPage({ idb = createFakeIndexedDB(), storageMap = new Map(), language = "en" } = {}) {
  const dom = createFakeDom({ languages: [language], storageMap });
  storageMap.set("ludus.firstRun.v1", "1");
  const env = load({
    dom,
    app: false,
    console: { log() {}, info() {}, debug() {}, warn() {}, error() {} },
    skip: localScripts().filter((script) => script.startsWith("js/ui/")),
    globals: { indexedDB: idb, requestAnimationFrame: (fn) => setTimeout(fn, 0) },
  });
  const { Ludus } = env.context;
  const toasts = [];
  Ludus.ui = { toast: (message) => toasts.push(message) };
  Ludus.Screens = {};
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "..", "app.js"), "utf8"), env.context, { filename: "app.js" });
  const el = (id) => dom.document.getElementById(id);
  const page = { env, dom, Ludus, toasts, el, idb, storageMap, requests: 0 };
  env.context.confirmRemoteFetchConsent = async () => true;
  env.context.fetch = async () => {
    page.requests += 1;
    if (page.offline) throw new TypeError("Failed to fetch");
    const body = Array.from({ length: 60 }, (_, i) => `[Event "E${i}"]\n[Site "https://lichess.org/x${i}"]\n[White "Ana"]\n[Black "Rival"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 1-0\n`).join("\n");
    return { ok: true, status: 200, headers: { get: () => null }, text: async () => body };
  };
  return page;
}

const status = (page) => page.el("analysis-status").textContent;
const freshButton = (page) => page.el("wizard-fresh-games-btn");
const toLastStep = (page) => { page.env.run("goToWizardStep(3); paintSavedGames()"); };
const download = (page) => page.env.run("(async () => ensurePgnSourceAvailable(STATE.sessionToken))()");
// The saved copy was downloaded that many days ago, and the courtesy wait between downloads is over.
function age(page, days) {
  page.storageMap.delete("ludus.remoteFetchThrottle.v1");
  page.env.run(`{ const real = Date.now.bind(Date); Date.now = () => real() + ${days * DAY}; }`);
}

async function returningPage(days, language) {
  const idb = createFakeIndexedDB();
  const storageMap = new Map();
  const first = openPage({ idb, storageMap, language });
  first.Ludus.game.openOwnGamesSetup({ mode: "solo" });
  first.el("online-user-input").value = "Ana";
  assert.strictEqual(await download(first), true);
  await waitFor(() => idb.dump("ludus.remotePgnCache.v1", "pgn").length === 1, "the saved copy");
  const later = openPage({ idb, storageMap, language });
  age(later, days);
  later.Ludus.game.openOwnGamesSetup({ mode: "solo" });
  return later;
}

test("the wizard says when it uses saved games, and 'get new games' really asks the site again", async () => {
  for (const language of ["en", "es"]) {
    const page = await returningPage(5, language);
    await waitFor(() => /5/.test(page.el("online-status").textContent), "the saved copy on step 2");
    toLastStep(page);
    assert.match(status(page), language === "en" ? /games you downloaded 5 days ago/ : /partidas que descargaste hace 5 días/);
    assert.strictEqual(freshButton(page).classList.contains("hidden"), false);

    // The choice can be made and undone; the text always says what will happen.
    freshButton(page).dispatch("click");
    assert.match(status(page), language === "en" ? /we download your games/ : /descargamos tus partidas/);
    freshButton(page).dispatch("click");
    assert.match(status(page), language === "en" ? /5 days ago/ : /hace 5 días/);

    freshButton(page).dispatch("click");
    assert.strictEqual(await download(page), true);
    assert.ok(page.requests > 0, "the saved copy was skipped");
    page.env.run("updatePgnSelectionUi()");
    assert.match(status(page), language === "en" ? /downloaded today/ : /descargaste hoy/);
  }
});

test("without the button the saved games serve the session with no request, and without a copy the wizard promises a download", async () => {
  const page = await returningPage(2);
  await waitFor(() => /2 days ago/.test(page.el("online-status").textContent), "the saved copy");
  assert.strictEqual(await download(page), true);
  assert.strictEqual(page.requests, 0);
  // Games of this page that are already here can be renewed too (an app left open for days).
  toLastStep(page);
  freshButton(page).dispatch("click");
  assert.strictEqual(await download(page), true);
  assert.ok(page.requests > 0);

  const fresh = openPage();
  fresh.Ludus.game.openOwnGamesSetup({ mode: "solo" });
  fresh.el("online-user-input").value = "Ana";
  fresh.env.run("updatePgnSelectionUi()");
  await delay(30);
  toLastStep(fresh);
  assert.match(status(fresh), /we download your games/);
  assert.strictEqual(freshButton(fresh).classList.contains("hidden"), true);
});

test("new games were asked for and could not be had: the session goes on with the saved ones and says so", async () => {
  const page = await returningPage(3);
  toLastStep(page);
  freshButton(page).dispatch("click");
  page.offline = true;
  assert.strictEqual(await download(page), true);
  assert.ok(page.toasts.some((text) => /could not get new games/i.test(text)), JSON.stringify(page.toasts));
  page.env.run("updatePgnSelectionUi()");
  assert.match(status(page), /3 days ago/, "their real age, not today");
});

test("the wizard opens on the site used last, with its username", async () => {
  const open = (users) => {
    const page = openPage();
    if (users) page.Ludus.storage.set("ludus.lastUser.v1", users);
    page.Ludus.game.openOwnGamesSetup({ mode: "solo" });
    return [page.el("online-provider-select").value, page.el("online-user-input").value, page.env.run("STATE.setupWizard.platform")];
  };
  assert.deepStrictEqual(open({ chesscom: "Ana" }), ["chesscom", "Ana", "chesscom"], "the only one remembered (stored by an earlier version)");
  assert.deepStrictEqual(open({ lichess: "AnaL", chesscom: "AnaC", last: "chesscom" }), ["chesscom", "AnaC", "chesscom"]);
  assert.deepStrictEqual(open({ lichess: "AnaL", chesscom: "AnaC", last: "lichess" }), ["lichess", "AnaL", "lichess"]);
  assert.strictEqual(open(null)[1], "");
  const page = openPage();
  page.env.run('rememberLastUsername("lichess", "AnaL"); rememberLastUsername("chesscom", "AnaC")');
  assert.strictEqual(page.Ludus.storage.get("ludus.lastUser.v1", {}).last, "chesscom");
});

test("the first session with a clock says so and can go on without one; the note is not repeated", async () => {
  const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  const positions = [{ fen: START, source: "classic", bestMoveUci: "e2e4", meta: { players: "A vs B" } }];
  const page = openPage();
  const { Ludus, env } = page;
  const offered = () => env.run("STATE.session.clockNote");
  // The note is drawn on top of the coach's panel.
  const textOf = (node) => (node.children && node.children.length ? node.children.map(textOf).join(" ") : node.textContent || "");
  const note = () => {
    const panel = page.el("coach-thinking");
    panel.children.slice().forEach((child) => panel.removeChild(child));
    panel.insertBefore = (child) => panel.appendChild(child); // the fake DOM has none
    env.run("prependClockNote()");
    return textOf(panel);
  };

  await Ludus.game.startSession({ kind: "daily", title: "Today", positions });
  assert.strictEqual(env.run("isUntimedSession()"), false);
  assert.strictEqual(offered(), "offer");
  assert.match(note(), /1:30.*Play without a clock/);
  env.run("playWithoutClock()");
  assert.strictEqual(env.run("isUntimedSession()"), true);
  assert.strictEqual(env.run("STATE.timer.running || STATE.timer.intervalId !== null"), false, "nothing counts down any more");
  assert.strictEqual(Ludus.Settings.get("clock.mode"), "untimed", "the next session has no clock either");
  assert.match(note(), /Settings/);
  await Ludus.game.abort();

  // Someone who wants the clock back is not asked again.
  Ludus.Settings.set("clock.mode", "timed");
  await Ludus.game.startSession({ kind: "daily", title: "Again", positions });
  assert.strictEqual(offered(), "");
  await Ludus.game.abort();

  // Playing on with the clock also ends the note; a clock the screen asked for, or a duel, has none.
  const other = openPage();
  await other.Ludus.game.startSession({ kind: "classic", title: "Asked", positions, options: { clock: { mode: "timed", seconds: 45 } } });
  assert.strictEqual(other.env.run("STATE.session.clockNote"), "");
  await other.Ludus.game.startSession({ kind: "classic", title: "Duel", mode: "duel", names: ["A", "B"], positions });
  assert.strictEqual(other.env.run("STATE.session.clockNote"), "");
  await other.Ludus.game.startSession({ kind: "classic", title: "Solo", positions });
  assert.strictEqual(other.env.run("STATE.session.clockNote"), "offer");
  other.env.run("afterRoundSettled()");
  await other.Ludus.game.startSession({ kind: "classic", title: "Solo 2", positions });
  assert.strictEqual(other.env.run("STATE.session.clockNote"), "");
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
  console.log(`own-games-setup.test.js passed (${tests.length} tests)`);
  process.exit(0);
})();
