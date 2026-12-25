// Fills the iPhone app (ios/App) with the files the website publishes, plus ios/texts.js and ios/native.js.
//
// Usage: node scripts/build-ios.js     then build ios/App/App.xcodeproj in Xcode (scheme "App").
// The output, ios/App/App/public, is git-ignored: run this again after any change to the web files.

"use strict";

const fs = require("fs");
const path = require("path");
const { TOP_FILES, TOP_DIRS } = require("./dev/serve.js");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "ios", "App", "App", "public");
// The app's files are already on the device: no service worker, nothing to install.
const WEB_ONLY = new Set(["sw.js", "manifest.json"]);

function replaceOnce(text, pattern, replacement) {
  const count = (text.match(new RegExp(pattern.source, "g")) || []).length;
  if (count !== 1) throw new Error(`index.html: expected ${pattern} once, found ${count}`);
  return text.replace(pattern, replacement);
}

function appIndex(html) {
  let out = replaceOnce(html, /content="width=device-width, initial-scale=1"/, 'content="width=device-width, initial-scale=1, viewport-fit=cover"');
  out = replaceOnce(out, /\n *<link rel="manifest"[^>]*>/, "");
  // The app opens with a short welcome (js/ui/home.js): the steps this link scrolls to are only on the website.
  out = replaceOnce(out, /\n *<a class="[^"]*\bld-how-link"[^>]*>[^<]*<\/a>/, "");
  return replaceOnce(out, /( *)(<script src="config\.js[^"]*"><\/script>)/, '$1$2\n$1<script src="texts.js"></script>\n$1<script src="native.js"></script>');
}

function build(out) {
  const target = out || OUT;
  fs.rmSync(target, { recursive: true, force: true });
  fs.mkdirSync(target, { recursive: true });
  const filter = (source) => ![".DS_Store", ".gitkeep"].includes(path.basename(source));
  TOP_FILES.forEach((name) => {
    if (!WEB_ONLY.has(name)) fs.copyFileSync(path.join(ROOT, name), path.join(target, name));
  });
  TOP_DIRS.forEach((name) => fs.cpSync(path.join(ROOT, name), path.join(target, name), { recursive: true, filter }));
  ["texts.js", "native.js"].forEach((name) => fs.copyFileSync(path.join(ROOT, "ios", name), path.join(target, name)));
  fs.writeFileSync(path.join(target, "index.html"), appIndex(fs.readFileSync(path.join(ROOT, "index.html"), "utf8")));
  return target;
}

module.exports = { appIndex, build };

if (require.main === module) console.log(`iPhone app files written to ${path.relative(ROOT, build())}`);
