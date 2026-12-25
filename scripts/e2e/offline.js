// Browser end-to-end check of playing the person's own games without a connection (Ludus.game.offline, the section of
// js/ui/home.js), in Chromium with the real Stockfish Worker, the service worker and the Lichess request intercepted.
//
// Playwright is NOT a project dependency and this script is not part of `npm test`. Run it by hand:
//
//   node scripts/dev/serve.js 5010 &
//   NODE_PATH=$(npm root -g) node scripts/e2e/offline.js
//
// Environment (all optional): LUDUS_URL, LUDUS_CHROMIUM, LUDUS_E2E_SHOTS (see scripts/e2e/openings.js).
//
// The journey: home -> "Prepare to play offline" -> username and consent -> the games download and the search finds
// positions -> the connection goes away and the page is loaded again -> home counts what is ready -> a session over those
// positions starts and scores a move, with no request to Lichess. Fails on any page error.

"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");

let chromium;
try {
  ({ chromium } = require("playwright"));
} catch (error) {
  console.error("Playwright is not installed. Run with NODE_PATH=$(npm root -g) (see the header of this file).");
  process.exit(2);
}

const BASE_URL = process.env.LUDUS_URL || "http://127.0.0.1:5010/";
const SHOT_DIR = process.env.LUDUS_E2E_SHOTS || "";

async function launchBrowser() {
  const args = ["--no-sandbox"];
  try {
    return await chromium.launch({ args });
  } catch (firstError) {
    const explicit = process.env.LUDUS_CHROMIUM;
    if (!explicit || !fs.existsSync(explicit)) throw firstError;
    return chromium.launch({ executablePath: explicit, args });
  }
}

function step(message) {
  console.log(`  - ${message}`);
}

async function shot(page, name, options) {
  if (!SHOT_DIR) return;
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  await page.screenshot(Object.assign({ path: path.join(SHOT_DIR, `${name}.png`) }, options || {}));
}

function buildPgn() {
  const bodies = [
    ["Rival", "TestUser", "1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0"],
    ["TestUser", "Rival", "1. f3 e5 2. g4 Qh4# 0-1"],
    ["TestUser", "Rival", "1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3# 0-1"],
    ["Rival", "TestUser", "1. e4 e5 2. Nf3 d6 3. Bc4 Bg4 4. Nc3 g6 5. Nxe5 Bxd1 6. Bxf7+ Ke7 7. Nd5# 1-0"],
    ["Rival", "TestUser", "1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. Bg5 e6 7. f4 Qb6 8. Qd2 Qxb2 9. Rb1 Qa3 1/2-1/2"],
  ];
  const games = [];
  for (let copy = 0; copy < 4; copy += 1) {
    bodies.forEach(([white, black, moves], index) => {
      const result = moves.slice(moves.lastIndexOf(" ") + 1);
      games.push([
        `[Event "E2E ${copy * bodies.length + index + 1}"]`, '[Site "https://lichess.org/e2e"]', `[Date "2026.10.${String(index + 1).padStart(2, "0")}"]`, '[Round "-"]',
        `[White "${white}"]`, `[Black "${black}"]`, `[Result "${result}"]`, '[TimeControl "600+0"]', "", moves, "",
      ].join("\n"));
    });
  }
  return `${games.join("\n")}\n`;
}


async function main() {
  const browser = await launchBrowser();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "es-AR" });
  await context.addInitScript(() => {
    window.localStorage.setItem("ludus.firstRun.v1", "1");
    window.localStorage.setItem("ludus.seen.v1", "1");
  });
  let requests = 0;
  await context.route("https://lichess.org/**", async (route) => {
    requests += 1;
    await route.fulfill({ status: 200, contentType: "application/x-chess-pgn", body: /perfType=classical/.test(route.request().url()) ? buildPgn() : "" });
  });
  const page = await context.newPage();
  const problems = [];
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  const section = page.locator("#screen-home .home-slot-offline");
  try {
    console.log("scenario: play without a connection");
    await page.goto(BASE_URL);
    await section.getByRole("button", { name: "Preparar para jugar sin conexión" }).waitFor();
    // The whole app and the engine have to be on the device: the service worker finishes first.
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));

    step("prepare: site, username, how many");
    await section.scrollIntoViewIfNeeded();
    await shot(page, "offline-01-home");
    await section.getByRole("button", { name: "Preparar para jugar sin conexión" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Preparar" }).click();
    await dialog.getByRole("alert").waitFor();
    await dialog.getByLabel("Tu usuario").fill("TestUser");
    await shot(page, "offline-02-dialog");
    await dialog.getByRole("button", { name: "Preparar" }).click();
    await page.locator("#consent-overlay-accept").waitFor({ state: "visible" });
    assert.match(await page.locator("#consent-overlay").innerText(), /hasta que las borres/);
    await page.locator("#consent-overlay-accept").click();
    await section.getByText(/Buscando tus errores/).waitFor({ timeout: 60000 });
    await shot(page, "offline-03-progress");
    await section.getByText(/listas? para|listas\.|posiciones listas:/).first().waitFor({ timeout: 120000 });
    const ready = await page.evaluate(() => Ludus.game.offline.status().then((status) => status.accounts[0]));
    assert.ok(ready.ready >= 3 && ready.games === 20, JSON.stringify(ready));
    await shot(page, "offline-04-ready");

    step("no connection: the page loads again and says so");
    const before = requests;
    await context.setOffline(true);
    await page.reload();
    await section.getByText(/Ahora no tenés conexión/).waitFor({ timeout: 30000 });
    const again = await page.evaluate(() => Ludus.game.offline.status().then((status) => status.accounts[0].ready));
    assert.strictEqual(again, ready.ready);
    await section.scrollIntoViewIfNeeded();
    await shot(page, "offline-05-away");

    step("a session over the ready positions, scored by the strong engine");
    await section.getByRole("button", { name: "Entrenar" }).click();
    await page.locator("#analyze-btn").waitFor({ state: "visible" }); // straight to the last step
    const startedAt = Date.now();
    await page.locator("#analyze-btn").click();
    await page.waitForFunction(() => Ludus.router.current() === "game", null, { timeout: 60000 });
    console.log(`    first position after ${Date.now() - startedAt} ms`);
    const best = await page.evaluate(() => STATE.positions[0].bestMoveUci);
    await page.locator(`#board .square[data-square="${best.slice(0, 2)}"]`).click();
    await page.locator(`#board .square[data-square="${best.slice(2, 4)}"]`).click();
    await page.waitForFunction(() => STATE.sessionPlayed >= 1 || (STATE.session && STATE.roundSubmitted && !STATE.isResolvingRound), null, { timeout: 60000 });
    assert.strictEqual(await page.evaluate(() => Ludus.game.isUsingFallbackEngine()), false);
    assert.strictEqual(requests, before, "nothing was asked of Lichess");
    const left = await page.evaluate(() => Ludus.game.offline.status().then((status) => status.accounts[0].ready));
    assert.strictEqual(left, ready.ready - 1, "the position just played is no longer counted");

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(overflow <= 1, `the page scrolls sideways by ${overflow}px`);
    if (problems.length) throw new Error(`problems:\n${problems.join("\n")}`);
    console.log("offline: ok");
  } finally {
    await context.close();
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
