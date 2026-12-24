// The page's side of the iPhone app. Only the app loads it (scripts/build-ios.js adds it right after config.js); the
// website never does. The native side is ios/App/App/TrainerViewController.swift.
(function (root) {
  "use strict";

  const MARKER_KEY = "ludus.native.v1"; // present = web storage was not cleared since the last run
  const CHECKED_KEY = "ludus.native.checked";
  const SAVE_DELAY_MS = 800;

  function post(message) {
    try {
      root.webkit.messageHandlers.ludus.postMessage(message);
      return true;
    } catch (error) {
      return false;
    }
  }

  // Google refuses its sign-in inside an app's web view, so the app has none; shared links must point to the website.
  root.LUDUS_CONFIG = Object.assign({}, root.LUDUS_CONFIG, {
    googleClientId: "",
    platform: "ios",
    publicUrl: "https://jpripamonti.github.io/ludus_scaccorum/",
    texts: root.LUDUS_IOS_TEXTS || {},
  });

  // ---------- Progress backup ----------

  const storage = root.localStorage;
  let timer = null;
  let lastSaved = null;

  function snapshot() {
    const all = {};
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      all[key] = storage.getItem(key);
    }
    return JSON.stringify(all);
  }

  function saveNow() {
    root.clearTimeout(timer);
    timer = null;
    const text = snapshot();
    if (text !== lastSaved && post({ type: "backup", text })) lastSaved = text;
  }

  function saveSoon() {
    if (timer === null) timer = root.setTimeout(saveNow, SAVE_DELAY_MS);
  }

  ["setItem", "removeItem", "clear"].forEach((name) => {
    const original = root.Storage.prototype[name];
    root.Storage.prototype[name] = function (...args) {
      const result = original.apply(this, args);
      if (this === storage) saveSoon();
      return result;
    };
  });

  try {
    root.sessionStorage.setItem(CHECKED_KEY, "1");
    storage.setItem(MARKER_KEY, "1");
  } catch (error) {
    // Storage blocked or full: the page itself tells the person.
  }

  root.document.addEventListener("visibilitychange", () => {
    if (root.document.visibilityState === "hidden") saveNow();
  });
  root.addEventListener("pagehide", saveNow);

  // ---------- Vibration: WebKit has no navigator.vibrate ----------

  root.navigator.vibrate = (pattern) => post({ type: "haptic", pattern: [].concat(pattern) });

  // ---------- Files: a web view cannot download, so the system share sheet saves them ----------

  root.LudusNative = {
    // Resolves true when the file was handed over, false when the person closed the sheet; rejects on failure.
    shareFile(fileName, text) {
      const file = new root.File([text], fileName, { type: "application/json" });
      return root.navigator.share({ files: [file] }).then(() => true, (error) => {
        if (error && error.name === "AbortError") return false;
        throw error;
      });
    },
  };
})(window);
