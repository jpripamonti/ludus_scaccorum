// The iPhone app's web side: what scripts/build-ios.js changes, and the bridge in ios/native.js.
"use strict";

const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const { build } = require("../build-ios.js");

const ROOT = path.resolve(__dirname, "..", "..");

(async () => {
  // ---------- build ----------
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "ludus-ios-"));
  try {
    build(out);
    const html = fs.readFileSync(path.join(out, "index.html"), "utf8");
    assert.ok(html.includes("viewport-fit=cover"), "the app reads the home indicator's inset");
    assert.ok(!html.includes("manifest.json"), "nothing to install inside the app");
    const order = ["config.js", "native.js", "js/ludus.js"].map((name) => html.indexOf(`src="${name}`));
    assert.ok(order[0] > 0 && order[0] < order[1] && order[1] < order[2], "native.js runs after config.js and before the app reads it");
    ["LICENSE", "THIRD_PARTY_NOTICES.md", "native.js", "app.js", "vendor/stockfish-18-lite-single.wasm"].forEach((name) => {
      assert.ok(fs.existsSync(path.join(out, name)), `${name} ships in the app`);
    });
    assert.ok(!fs.existsSync(path.join(out, "sw.js")), "no service worker in the app");
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
  }
  assert.ok(!fs.readFileSync(path.join(ROOT, "index.html"), "utf8").includes("native.js"), "the website never loads native.js");

  // ---------- bridge ----------
  class Storage {
    constructor() { this.map = new Map(); }
    get length() { return this.map.size; }
    key(i) { return [...this.map.keys()][i]; }
    getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
    setItem(k, v) { this.map.set(k, String(v)); }
    removeItem(k) { this.map.delete(k); }
    clear() { this.map.clear(); }
  }
  const posted = [];
  const timers = [];
  const listeners = {};
  let shareResult = () => Promise.resolve();
  const win = {
    Storage, localStorage: new Storage(), sessionStorage: new Storage(), Object, JSON, Promise,
    LUDUS_CONFIG: { googleClientId: "x.apps.googleusercontent.com", features: { daily: true } },
    webkit: { messageHandlers: { ludus: { postMessage: (message) => posted.push(message) } } },
    navigator: { share: (data) => shareResult(data) },
    File: class { constructor(parts, name) { this.text = parts.join(""); this.name = name; } },
    setTimeout: (fn) => timers.push(fn),
    clearTimeout() {},
    addEventListener: (type, fn) => { listeners[type] = fn; },
    document: { visibilityState: "visible", addEventListener: (type, fn) => { listeners[type] = fn; } },
  };
  win.window = win;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, "ios", "native.js"), "utf8"), win);

  assert.strictEqual(win.LUDUS_CONFIG.googleClientId, "", "no Google sign-in in the app");
  assert.strictEqual(win.LUDUS_CONFIG.features.daily, true, "the rest of config.js is kept");
  assert.ok(/^https:\/\//.test(win.LUDUS_CONFIG.publicUrl));

  win.localStorage.setItem("ludus.a", "1");
  win.localStorage.setItem("ludus.b", "2");
  assert.strictEqual(timers.length, 1, "a burst of writes makes one backup");
  timers.shift()();
  assert.deepStrictEqual(JSON.parse(posted.pop().text), { "ludus.native.v1": "1", "ludus.a": "1", "ludus.b": "2" });

  win.localStorage.removeItem("ludus.a");
  win.document.visibilityState = "hidden";
  listeners.visibilitychange();
  assert.ok(!("ludus.a" in JSON.parse(posted.pop().text)), "leaving the app saves at once, deletions included");
  listeners.pagehide();
  assert.strictEqual(posted.length, 0, "an unchanged state is not sent again");

  win.sessionStorage.setItem("x", "1");
  assert.strictEqual(timers.length, 1, "session storage is not backed up (the one timer is the removal's)");

  assert.strictEqual(win.navigator.vibrate(10), true);
  assert.strictEqual(JSON.stringify(posted.pop()), JSON.stringify({ type: "haptic", pattern: [10] }));

  let shared = null;
  shareResult = (data) => { shared = data; return Promise.resolve(); };
  assert.strictEqual(await win.LudusNative.shareFile("p.json", "{}"), true);
  assert.strictEqual(shared.files[0].name, "p.json");
  shareResult = () => Promise.reject(Object.assign(new Error("closed"), { name: "AbortError" }));
  assert.strictEqual(await win.LudusNative.shareFile("p.json", "{}"), false, "closing the sheet is not an error");
  shareResult = () => Promise.reject(new Error("broken"));
  await assert.rejects(win.LudusNative.shareFile("p.json", "{}"), /broken/);

  console.log("ios-app tests passed");
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
