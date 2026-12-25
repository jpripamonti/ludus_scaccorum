// The iPhone app's web side: what scripts/build-ios.js changes, and the bridge in ios/native.js.
"use strict";

const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const { build } = require("../build-ios.js");
const { load, localScripts } = require("./_load.js");

const ROOT = path.resolve(__dirname, "..", "..");

(async () => {
  // ---------- build ----------
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "ludus-ios-"));
  try {
    build(out);
    const html = fs.readFileSync(path.join(out, "index.html"), "utf8");
    assert.ok(html.includes("viewport-fit=cover"), "the app reads the home indicator's inset");
    assert.ok(!html.includes("manifest.json"), "nothing to install inside the app");
    assert.ok(!html.includes("ld-how-link") && html.includes('id="landing-start-btn"'), "the welcome has its start button and no link to the website's steps");
    const order = ["config.js", "texts.js", "native.js", "js/ludus.js"].map((name) => html.indexOf(`src="${name}`));
    assert.ok(order.every((at, i) => at > (i ? order[i - 1] : 0)), "texts.js and native.js run after config.js and before the app reads it");
    ["LICENSE", "THIRD_PARTY_NOTICES.md", "texts.js", "native.js", "app.js", "vendor/stockfish-18-lite-single.wasm"].forEach((name) => {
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
  ["texts.js", "native.js"].forEach((name) => vm.runInNewContext(fs.readFileSync(path.join(ROOT, "ios", name), "utf8"), win));

  assert.strictEqual(JSON.stringify(posted.splice(0)), JSON.stringify([{ type: "awake", on: false }]), "a page that starts lets the phone lock again");
  win.LudusNative.keepAwake(true);
  assert.strictEqual(JSON.stringify(posted.splice(0)), JSON.stringify([{ type: "awake", on: true }]));

  assert.strictEqual(win.LUDUS_CONFIG.googleClientId, "", "the website's Google client id is not used in the app");
  assert.strictEqual(win.LudusNative.icloud, undefined, "a build without the iCloud permission does not offer it");
  assert.strictEqual(win.LUDUS_CONFIG.features.daily, true, "the rest of config.js is kept");
  assert.ok(/^https:\/\//.test(win.LUDUS_CONFIG.publicUrl));

  // ---------- wording ----------
  // Every website text about the browser, a tab, the page or Google has its own version in the app, with the same tokens.
  const texts = JSON.parse(JSON.stringify(win.LUDUS_CONFIG.texts));
  // Read from what the modules register when they run, not from the source: a text may be written in any shape.
  const web = { es: {}, en: {} };
  const page = load({ scripts: ["js/ludus.js"] });
  const register = page.Ludus.i18n.register;
  const collect = (bundle) => ["es", "en"].forEach((lang) => Object.assign(web[lang], bundle && bundle[lang]));
  page.Ludus.i18n.register = (bundle) => { collect(bundle); return register(bundle); };
  localScripts().filter((file) => !["config.js", "js/ludus.js"].includes(file)).forEach((file) => page.run(fs.readFileSync(path.join(ROOT, file), "utf8"), file));
  collect(page.run("TRANSLATIONS"));
  assert.ok(web.es["account.sub"] && web.es["profile.import.error.storage-failed"] && web.es["wizard.title"], "the texts of the screens, the modules and app.js are all here");
  assert.ok(/iPhone/.test(texts.es["settings.a11y.textScale.hint"]) && /iPhone/.test(texts.en["settings.a11y.textScale.hint"]), "the text size starts from the iPhone's");
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(ROOT, "ios/App/App/capacitor.config.json"), "utf8")).zoomEnabled, true, "the app can be pinched to zoom, like Safari");
  assert.ok(/window\.LUDUS_TEXT_SCALE = /.test(fs.readFileSync(path.join(ROOT, "ios/App/App/TrainerViewController.swift"), "utf8")), "the native side hands over the iPhone's text size");
  const WEB_WORDS = /navegador|browser|google|pestaña|\btab\b|la página|the page/i;
  // Never shown in the app: the install card, the website's own update notice, Google's browser window.
  const NOT_IN_APP = /^(account\.install|pwa\.|auth\.error\.(popup-blocked|gis-load-failed))/;
  // The choice of where progress is kept: these may name Google (the app offers Google Drive once it has a client id).
  const CLOUD = /^(account\.(sync|link|where|icloud|cloud|profile\.synced)|auth\.)/;
  const BROWSER_WORDS = /navegador|browser|pestaña|\btab\b|la página|the page/i;
  const words = (key) => (CLOUD.test(key) ? BROWSER_WORDS : WEB_WORDS);
  const tokens = (text) => (text.match(/\{\w+\}/g) || []).sort().join();
  ["es", "en"].forEach((lang) => {
    Object.keys(web[lang]).filter((key) => words(key).test(web[lang][key]) && !NOT_IN_APP.test(key)).forEach((key) => {
      assert.ok(texts[lang][key], `ios/texts.js (${lang}) needs its own "${key}": ${web[lang][key]}`);
    });
    Object.keys(texts[lang]).forEach((key) => {
      assert.ok(web[lang][key], `"${key}" (${lang}) is still a text of the website`);
      assert.strictEqual(tokens(texts[lang][key]), tokens(web[lang][key]), `"${key}" (${lang}) keeps its tokens`);
      assert.ok(!words(key).test(texts[lang][key]), `"${key}" (${lang}) does not talk about the browser`);
    });
  });
  // The iPhone is touched: these texts name the keyboard or the mouse on the website, and must not in the app.
  ["es", "en"].forEach((lang) => ["classics.replay.start.hint", "museum.room.hint"].forEach((key) => {
    assert.ok(texts[lang][key] && !/teclado|cursor|keyboard|hover/i.test(texts[lang][key]), `"${key}" (${lang}) has a touch wording`);
  }));
  // Sync is a choice, and not every build has it: no other text may promise it.
  ["es", "en"].forEach((lang) => {
    Object.keys(web[lang]).filter((key) => !NOT_IN_APP.test(key) && !CLOUD.test(key)).forEach((key) => {
      const shown = texts[lang][key] || web[lang][key];
      assert.ok(!/sincroniz|\bsync/i.test(shown), `"${key}" (${lang}) promises sync in the iPhone app: ${shown}`);
    });
  });
  const LUDUS_CONFIG = win.LUDUS_CONFIG;
  const core = require("../../js/ludus.js").createCore({ LUDUS_CONFIG });
  core.i18n.register({ es: { "account.privacy.1": "web" }, en: { "account.privacy.1": "web" } });
  assert.notStrictEqual(core.i18n.t("account.privacy.1"), "web", "the app's wording wins over the website's");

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

  // ---------- clouds ----------
  const asked = [];
  win.webkit.messageHandlers.ludusCloud = { postMessage: (message) => { asked.push(JSON.parse(JSON.stringify(message))); return Promise.resolve({ ok: true }); } };
  await win.LudusNative.google.signIn("id", "");
  await win.LudusNative.google.signOut(true);
  assert.deepStrictEqual(asked.splice(0), [{ type: "google", method: "signIn", clientId: "id", hint: "" }, { type: "google", method: "signOut", revoke: true }]);
  win.LUDUS_ICLOUD = true;
  win.LUDUS_CONFIG = { googleClientId: "web", googleIosClientId: "ios" };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, "ios", "native.js"), "utf8"), win);
  assert.strictEqual(win.LUDUS_CONFIG.googleClientId, "ios", "the app signs in with its own client id");
  await win.LudusNative.icloud.write("{}", "abc");
  assert.deepStrictEqual(asked, [{ type: "icloud", method: "write", text: "{}", id: "abc" }]);
  let event = null;
  win.LudusNative.icloud.emit({ type: "early" });
  win.LudusNative.icloud.onEvent((value) => { event = value; });
  win.LudusNative.icloud.emit({ type: "changed" });
  assert.strictEqual(event.type, "changed");
  // The entitlement and the choice hang from the same switch, off unless the build turns it on.
  const project = fs.readFileSync(path.join(ROOT, "ios/App/App.xcodeproj/project.pbxproj"), "utf8");
  assert.strictEqual(project.match(/CODE_SIGN_ENTITLEMENTS = "\$\(LUDUS_ENTITLEMENTS_\$\(LUDUS_ICLOUD\)\)";/g).length, 2);
  assert.ok(!/LUDUS_ICLOUD = /.test(project));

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
