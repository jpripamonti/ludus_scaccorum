const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const root = path.resolve(__dirname, "..");

function fail(message) {
  console.error(`smoke-check failed: ${message}`);
  process.exitCode = 1;
}

function assertFile(file) {
  const abs = path.join(root, file);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
    fail(`missing required file: ${file}`);
  }
}

function assertDirectory(dir) {
  const abs = path.join(root, dir);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isDirectory()) {
    fail(`missing required directory: ${dir}`);
  }
}

function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(path.join(root, file))).digest("hex");
}

// Every file with the given extension under `dir` (posix paths, sorted).
function listFiles(dir, extension) {
  const abs = path.join(root, dir);
  if (!fs.existsSync(abs)) return [];
  const found = [];
  for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) found.push(...listFiles(rel, extension));
    else if (entry.isFile() && rel.endsWith(extension)) found.push(rel);
  }
  return found.sort();
}

const LOGIC_MODULES = [
  "js/boot.js",
  "js/ludus.js",
  "js/chess.js",
  "js/pgn.js",
  "js/engine.js",
  "js/scoring.js",
  "js/insights.js",
  "js/concepts.js",
  "js/settings.js",
  "js/profile.js",
  "js/facts.js",
  "js/reader.js",
  "js/audio.js",
  "js/auth.js",
  "js/classics.js",
  "js/openings.js",
];
const SCREEN_NAMES = ["home", "classics", "notebook", "progress", "museum", "settings", "account", "openings"];
const UI_SUPPORT_NAMES = ["kit", "shell", "board", "coach"];
const SCREEN_MODULES = [...UI_SUPPORT_NAMES, ...SCREEN_NAMES].map((name) => `js/ui/${name}.js`);
const CSS_FILES = ["css/system.css", "css/shell.css", "css/board.css", "css/coach.css", ...SCREEN_NAMES.map((name) => `css/${name}.css`)];

[
  "index.html",
  "privacy.html",
  "support.html",
  "styles.css",
  "app.js",
  "config.js",
  "sw.js",
  "manifest.json",
  "LICENSE",
  "THIRD_PARTY_NOTICES.md",
  "assets/icons/icon-192.png",
  "assets/icons/icon-512.png",
  "assets/landing/board.svg",
  "vendor/stockfish-18-lite-single.js",
  "vendor/stockfish-18-lite-single.wasm",
  "vendor/SHA256SUMS",
  ...LOGIC_MODULES,
  ...SCREEN_MODULES,
  ...CSS_FILES,
].forEach(assertFile);
assertDirectory("js/data");

[
  "bB.svg",
  "bK.svg",
  "bN.svg",
  "bP.svg",
  "bQ.svg",
  "bR.svg",
  "wB.svg",
  "wK.svg",
  "wN.svg",
  "wP.svg",
  "wQ.svg",
  "wR.svg",
].forEach((piece) => assertFile(`assets/pieces/cburnett/${piece}`));

// Every JavaScript file the site ships must at least parse.
const jsFiles = ["app.js", "sw.js", "config.js", ...listFiles("js", ".js")];
for (const file of jsFiles) {
  if (!fs.existsSync(path.join(root, file))) continue;
  try {
    execFileSync(process.execPath, ["--check", path.join(root, file)], { stdio: "pipe" });
  } catch (error) {
    fail(`${file} syntax check failed\n${error.stderr || error.message}`);
  }
}

const css = fs.readFileSync(path.join(root, "styles.css"), "utf8");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");

// url(...) references in every stylesheet resolve, relative to that stylesheet.
const cssFiles = ["styles.css", ...listFiles("css", ".css")];
let allCss = "";
for (const cssFile of cssFiles) {
  if (!fs.existsSync(path.join(root, cssFile))) continue;
  const source = fs.readFileSync(path.join(root, cssFile), "utf8");
  allCss += `\n${source}`;
  for (const match of source.matchAll(/url\(([^)]+)\)/g)) {
    const raw = match[1].trim().replace(/^['"]|['"]$/g, "");
    if (!raw || raw.startsWith("data:") || /^https?:\/\//.test(raw)) continue;
    const target = path.posix.normalize(path.posix.join(path.posix.dirname(cssFile), raw.split(/[?#]/)[0]));
    assertFile(target);
  }
}

if (/fonts\.(googleapis|gstatic)\.com/i.test(html + css + allCss)) {
  fail("external Google Fonts reference detected");
}

for (const match of sw.matchAll(/["']\.\/([^"']+)["']/g)) {
  const asset = match[1];
  if (!asset || asset === "") continue;
  if (asset === "index.html") {
    assertFile(asset);
    continue;
  }
  assertFile(asset.split(/[?#]/)[0]);
}

const sums = fs.readFileSync(path.join(root, "vendor/SHA256SUMS"), "utf8")
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter(Boolean);

for (const line of sums) {
  const match = line.match(/^([a-f0-9]{64})\s+(.+)$/i);
  if (!match) {
    fail(`invalid checksum line: ${line}`);
    continue;
  }
  const [, expected, file] = match;
  assertFile(file);
  const actual = sha256(file);
  if (actual !== expected.toLowerCase()) {
    fail(`checksum mismatch for ${file}: expected ${expected}, got ${actual}`);
  }
}

// ---------------------------------------------------------------------------
// index.html structure: everything it references exists, the script order is
// the one docs/ARCHITECTURE.md promises, and no module file is left unloaded.
// ---------------------------------------------------------------------------

const { localAssetTags } = require("./generate-version.js");

function checkIndexReferences() {
  // Every local src/href (scripts, stylesheets, icons, manifest, images).
  for (const match of html.matchAll(/\s(?:src|href)\s*=\s*"([^"]*)"/gi)) {
    const url = match[1];
    if (!url || url.startsWith("#") || /^([a-z][a-z0-9+.-]*:)?\/\//i.test(url) || /^[a-z][a-z0-9+.-]*:/i.test(url)) continue;
    const target = url.split(/[?#]/)[0].replace(/^\.\//, "");
    if (target) assertFile(target);
  }

  const allScripts = localAssetTags(html).filter((item) => item.attr === "src").map((item) => item.path);
  // js/boot.js is the one script in <head>: it must run first (before the first paint); the load-order rules below are
  // about the modules at the end of <body>.
  if (allScripts[0] !== "js/boot.js") fail(`index.html script #1 must be js/boot.js, the synchronous boot guard (found ${allScripts[0] || "nothing"})`);
  const scripts = allScripts.filter((file) => file !== "js/boot.js");
  const head = ["config.js", "js/ludus.js", "js/chess.js", "js/pgn.js"];
  head.forEach((file, i) => {
    if (scripts[i] !== file) fail(`index.html script #${i + 1} must be ${file} (found ${scripts[i] || "nothing"})`);
  });
  if (scripts[scripts.length - 1] !== "app.js") fail("index.html must load app.js last");
  const firstScreen = scripts.findIndex((file) => file.startsWith("js/ui/"));
  const lastLogic = Math.max(...scripts.map((file, i) => (file.startsWith("js/") && !file.startsWith("js/ui/") ? i : -1)));
  if (firstScreen !== -1 && lastLogic > firstScreen) fail("index.html must load js/ui/*.js after the logic modules in js/*.js");
  if (new Set(scripts).size !== scripts.length) fail("index.html loads the same script twice");

  // js/data/* is fetched lazily and js/support.js belongs to support.html; every other file under js/ must be loaded by index.html.
  for (const file of listFiles("js", ".js")) {
    if (file.startsWith("js/data/") || file === "js/support.js") continue;
    if (!allScripts.includes(file)) fail(`${file} exists but index.html has no <script> for it`);
  }
  // The same for stylesheets.
  const sheets = localAssetTags(html).filter((item) => item.attr === "href").map((item) => item.path);
  for (const file of listFiles("css", ".css")) {
    if (!sheets.includes(file)) fail(`${file} exists but index.html has no <link rel="stylesheet"> for it`);
  }
}

checkIndexReferences();

// ---------------------------------------------------------------------------
// Content Security Policy: it may allow Google Identity (sign-in is optional)
// and nothing else beyond what the app has always needed.
// ---------------------------------------------------------------------------

function checkContentSecurityPolicy() {
  const match = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]*)"/i);
  if (!match) {
    fail("index.html has no Content-Security-Policy meta tag");
    return;
  }
  const directives = {};
  for (const part of match[1].split(";")) {
    const [name, ...values] = part.trim().split(/\s+/);
    if (name) directives[name] = values;
  }
  const allowed = {
    "script-src": ["'self'", "'wasm-unsafe-eval'", "https://accounts.google.com/gsi/client"],
    "connect-src": [
      "'self'",
      "https://lichess.org",
      "https://api.chess.com",
      "https://accounts.google.com",
      "https://oauth2.googleapis.com",
      "https://www.googleapis.com",
    ],
    "frame-src": ["https://accounts.google.com"],
    "img-src": ["'self'", "data:", "https://*.googleusercontent.com"],
    "style-src": ["'self'", "'unsafe-inline'", "https://accounts.google.com/gsi/style"],
    "font-src": ["'self'"],
    "worker-src": ["'self'"],
    "default-src": ["'self'"],
    "object-src": ["'none'"],
    "base-uri": ["'none'"],
    "form-action": ["'none'"],
  };
  for (const [name, values] of Object.entries(directives)) {
    if (!allowed[name]) {
      fail(`CSP has an unexpected directive: ${name}`);
      continue;
    }
    for (const value of values) {
      if (!allowed[name].includes(value)) fail(`CSP ${name} allows an unexpected source: ${value}`);
    }
  }
  Object.keys(allowed).forEach((name) => {
    if (!directives[name]) fail(`CSP is missing the ${name} directive`);
  });
}

checkContentSecurityPolicy();

// Permissions-Policy, frame-ancestors and sandbox are header-only: as a <meta> they
// do nothing, and a tag that looks like a protection but is not one is worse than none.
if (/<meta\s[^>]*http-equiv="Permissions-Policy"/i.test(html.replace(/<!--[\s\S]*?-->/g, ""))) fail("index.html has a Permissions-Policy <meta>, which browsers ignore (header-only)");

// index.html's ?v= query strings, <meta name="ludus-version">, sw.js's
// CACHE_NAME and its CORE_ASSETS list must all agree with the current content
// hash (see scripts/generate-version.js). If someone edits any shipped file
// without re-running that script, this catches it instead of silently
// shipping a mismatched combination to installed clients.
function checkVersionCoherence() {
  const gv = require("./generate-version.js");
  let info;
  try {
    info = gv.computeVersionInfo();
  } catch (error) {
    fail(`version-coherence check could not run: ${error.message}`);
    return;
  }
  const rerun = "run node scripts/generate-version.js";

  const staleTags = gv.localAssetTags(html).filter((item) => {
    const found = (item.url.match(/\?v=([^&#]*)/) || [])[1];
    return found !== info.versionHash;
  });
  if (staleTags.length) {
    const shown = staleTags.slice(0, 3).map((item) => item.path).join(", ");
    fail(
      `index.html: ${staleTags.length} script/stylesheet tag(s) (${shown}${staleTags.length > 3 ? ", ..." : ""}) ` +
      `do not carry ?v=${info.versionHash}, the current content hash; ${rerun}`,
    );
  }

  const metaVersion = gv.ludusVersionMeta(html);
  if (metaVersion !== info.versionHash) {
    fail(
      `index.html <meta name="ludus-version"> (${metaVersion || "missing"}) does not match ` +
      `the current content hash (${info.versionHash}); ${rerun}`,
    );
  }

  const cacheNameMatch = sw.match(/const CACHE_NAME = "([^"]*)";/);
  if (!cacheNameMatch || cacheNameMatch[1] !== info.cacheName) {
    fail(
      `sw.js CACHE_NAME (${cacheNameMatch ? cacheNameMatch[1] : "missing"}) does not match ` +
      `the current content hash (${info.cacheName}); ${rerun}`,
    );
  }

  const raw = info.rawAssets;
  const expected = info.versionedAssets;
  for (const entry of expected) {
    if (!raw.includes(entry)) fail(`sw.js CORE_ASSETS is missing or has a stale entry for ${entry}; ${rerun}`);
  }
  for (const entry of raw) {
    if (!expected.includes(entry)) fail(`sw.js CORE_ASSETS has an unexpected entry ${entry}; ${rerun}`);
    // The engine (7.3 MB) is cached on first use in its own checksum-keyed cache, never precached.
    if (/^\.\/vendor\//.test(entry)) fail(`sw.js CORE_ASSETS must not precache ${entry} (the engine has its own cache, ENGINE_CACHE)`);
  }
  // The lazily loaded data scripts ARE precached: the Classics library must work offline from the first visit.
  for (const file of gv.lazyDataAssets()) {
    if (!raw.some((entry) => entry.split("?")[0] === file)) fail(`sw.js CORE_ASSETS does not precache ${file}; ${rerun}`);
  }

  const engineCacheMatch = sw.match(/const ENGINE_CACHE = "([^"]*)";/);
  if (!engineCacheMatch || engineCacheMatch[1] !== info.engineCacheName) {
    fail(
      `sw.js ENGINE_CACHE (${engineCacheMatch ? engineCacheMatch[1] : "missing"}) does not match ` +
      `the engine files in vendor/ (${info.engineCacheName}); ${rerun}`,
    );
  }
  const engineBlock = sw.match(/const ENGINE_FILES = \{([\s\S]*?)\};/);
  const listed = {};
  if (engineBlock) for (const m of engineBlock[1].matchAll(/"([^"]+)":\s*"([a-f0-9]{64})"/g)) listed[m[1]] = m[2];
  if (JSON.stringify(listed) !== JSON.stringify(info.engineFiles)) {
    fail(`sw.js ENGINE_FILES does not list exactly the SHA-256 of the engine files in vendor/; ${rerun}`);
  }
  // Budget: the precache is downloaded by every first visit, in the background. Raw bytes (about a
  // quarter of that goes over the wire, gzipped); growing past this should be a decision, not an accident.
  const PRECACHE_BUDGET_BYTES = 4 * 1024 * 1024;
  let precacheBytes = 0;
  for (const asset of info.canonicalAssets) {
    const rel = asset === "./" ? "index.html" : asset.replace(/^\.\//, "");
    const abs = path.join(root, rel);
    if (fs.existsSync(abs)) precacheBytes += fs.statSync(abs).size;
  }
  if (precacheBytes > PRECACHE_BUDGET_BYTES) {
    fail(`the service worker precache is ${(precacheBytes / 1048576).toFixed(2)} MiB raw, over the ${PRECACHE_BUDGET_BYTES / 1048576} MiB budget: precache less, or raise the budget in scripts/smoke-check.js on purpose`);
  }
  // vendor/SHA256SUMS (checked above against the files) must cover what the service worker pins.
  for (const [file, digest] of Object.entries(info.engineFiles)) {
    if (!sums.some((line) => line.toLowerCase().startsWith(digest) && line.endsWith(file))) {
      fail(`vendor/SHA256SUMS has no line for ${file} with the SHA-256 that sw.js pins`);
    }
  }
  if (raw.length === expected.length && raw.some((entry, i) => entry !== expected[i])) {
    fail(`sw.js CORE_ASSETS is in a different order than generate-version.js writes it; ${rerun}`);
  }
}

checkVersionCoherence();

// The service worker's safety rules are code-shaped, so they are checked on its
// source: it may only ever delete the caches this app owns (a GitHub Pages user
// site shares one Cache Storage between every project), and it must not take over
// a running page by itself (the page asks, see registerServiceWorker in app.js).
function checkServiceWorkerPolicy() {
  const prefix = (sw.match(/const CACHE_PREFIX = "([^"]*)";/) || [])[1];
  if (!prefix || !prefix.startsWith("ludus-scaccorum")) fail('sw.js CACHE_PREFIX must be "ludus-scaccorum-..." (the only caches it may delete)');
  for (const name of ["CACHE_NAME", "ENGINE_CACHE"]) {
    const value = (sw.match(new RegExp(`const ${name} = "([^"]*)";`)) || [])[1] || "";
    if (prefix && !value.startsWith(prefix)) fail(`sw.js ${name} (${value}) must start with CACHE_PREFIX (${prefix})`);
  }
  const activateStart = sw.indexOf('addEventListener("activate"');
  const activate = activateStart === -1 ? "" : sw.slice(activateStart, sw.indexOf("\n});", activateStart));
  if (!/caches\.delete/.test(activate) || !/startsWith\(STATIC_PREFIX\)/.test(activate) || !/startsWith\(ENGINE_PREFIX\)/.test(activate)) {
    fail("sw.js activate must delete only caches whose names start with the static/engine prefixes");
  }
  const skips = sw.match(/skipWaiting\(\)/g) || [];
  if (skips.length !== 1 || sw.indexOf("skipWaiting()") < sw.indexOf('addEventListener("message"')) {
    fail("sw.js may call skipWaiting() only from its message handler (the person agrees to the update), never at install");
  }
  if (/ignoreSearch\s*:\s*true/.test(sw)) fail("sw.js must not match cache entries with ignoreSearch (it mixes builds)");
}

checkServiceWorkerPolicy();

// Every literal getElementById("...") string in app.js and js/**/*.js should
// name an id that exists: in index.html, or declared by the code that builds
// the element (id: "x" / id="x" / setAttribute("id", "x")). That catches a
// renamed/removed id in the markup or a typo in the script, without forcing
// screens that render their own DOM to add placeholders to index.html.
// This is a static string check, not a DOM parse, so a computed id (a
// template literal, say) is skipped rather than flagged.
function checkIdContract() {
  const knownIds = new Set();
  for (const match of html.matchAll(/\bid=["']([^"']+)["']/g)) {
    knownIds.add(match[1]);
  }

  const sources = ["app.js", ...listFiles("js", ".js").filter((file) => !file.startsWith("js/data/"))];
  const contents = new Map(sources.map((file) => [file, fs.readFileSync(path.join(root, file), "utf8")]));

  for (const source of contents.values()) {
    for (const match of source.matchAll(/\bid\s*[:=]\s*\\?["']([A-Za-z][\w:.-]*)\\?["']/g)) knownIds.add(match[1]);
    for (const match of source.matchAll(/setAttribute\(\s*["']id["']\s*,\s*["']([^"']+)["']\s*\)/g)) knownIds.add(match[1]);
    for (const match of source.matchAll(/\bid=\\?["']([A-Za-z][\w:.-]*)\\?["']/g)) knownIds.add(match[1]);
  }

  for (const [file, source] of contents) {
    for (const match of source.matchAll(/getElementById\(\s*["']([^"']+)["']\s*\)/g)) {
      if (!knownIds.has(match[1])) {
        fail(`${file} calls getElementById("${match[1]}") but neither index.html nor any script declares an element with that id`);
      }
    }
  }
}

checkIdContract();

// The deploy workflow copies an explicit list of files into the Pages
// artifact. Anything index.html (or the service worker registration) needs
// but the workflow forgets to copy would 404 in production only, so check it
// here: every top-level file/directory referenced must appear in a cp/rsync.
function checkDeployWorkflow() {
  const workflowFile = ".github/workflows/deploy-pages.yml";
  if (!fs.existsSync(path.join(root, workflowFile))) {
    fail(`missing ${workflowFile}`);
    return;
  }
  const workflow = fs.readFileSync(path.join(root, workflowFile), "utf8");
  const copied = new Set();
  for (const line of workflow.split(/\r?\n/)) {
    if (!/^\s*(cp|rsync)\s/.test(line)) continue;
    for (const token of line.trim().split(/\s+/).slice(1)) {
      if (token.startsWith("-")) continue;
      copied.add(token.replace(/^\.\//, "").replace(/\/+$/, ""));
    }
  }

  // What the page (and app.js, for the service worker and the engine) needs.
  const needed = new Set(["index.html", "app.js", "styles.css", "config.js", "sw.js", "manifest.json", "assets", "vendor", "js", "css"]);
  for (const match of html.matchAll(/\s(?:src|href)\s*=\s*"([^"]*)"/gi)) {
    const url = match[1];
    if (!url || url.startsWith("#") || /^([a-z][a-z0-9+.-]*:)?\/\//i.test(url) || /^[a-z][a-z0-9+.-]*:/i.test(url)) continue;
    const top = url.split(/[?#]/)[0].replace(/^\.\//, "").split("/")[0];
    if (top) needed.add(top);
  }
  for (const name of needed) {
    if (!copied.has(name)) {
      fail(`${workflowFile} does not copy "${name}" into the Pages artifact (it is needed at runtime)`);
    }
  }
  // Everything the version hash covers must be deployed (otherwise a change that bumps
  // the version could never reach users), and so must every top level of the precache.
  const gv = require("./generate-version.js");
  for (const name of [...gv.HASHED_FILES, ...gv.HASHED_DIRS, "index.html", "sw.js"]) {
    if (!copied.has(name)) fail(`${workflowFile} does not copy "${name}", which generate-version.js hashes`);
  }
  for (const entry of gv.computeVersionInfo().rawAssets) {
    const top = entry.replace(/^\.\//, "").split(/[?#]/)[0].split("/")[0];
    if (top && !copied.has(top)) fail(`${workflowFile} does not copy "${top}", which sw.js precaches (${entry})`);
  }

  // Least privilege: the job that runs project code (generate-version, npm test) must not hold
  // the Pages deployment token. `pages: write` / `id-token: write` belong to the deploy job only.
  const topPermissions = (workflow.match(/^permissions:\s*\n((?:[ \t]+.*\n?)*)/m) || [, ""])[1];
  if (/\b(pages|id-token)\s*:\s*write/.test(topPermissions)) {
    fail(`${workflowFile}: the workflow-level permissions grant pages/id-token write to every job; grant it on the deploy job only`);
  }
  const runsProjectCode = /npm test|generate-version/.test(workflow);
  const deployJob = workflow.match(/^  deploy:\s*\n([\s\S]*)$/m);
  if (runsProjectCode && !deployJob) fail(`${workflowFile}: split the build (contents: read) from the deploy job (pages: write)`);
  if (deployJob && /actions\/checkout|actions\/setup-node|\bnpm\b|\bnode\s+scripts\//.test(deployJob[1])) {
    fail(`${workflowFile}: the deploy job (pages: write) must only deploy the artifact the build job made, not run project code`);
  }

  if (deployJob && /^ +(pages|id-token)\s*:\s*write/m.test(workflow.slice(0, deployJob.index))) {
    fail(`${workflowFile}: only the deploy job may hold pages/id-token write`);
  }

  // Nothing is published before the browser checks of real play pass (e2e.yml, called by the deploy workflow).
  const browserJob = (workflow.match(/^  ([\w-]+):[ \t]*\n(?:    .*\n)*?    uses: \.\/\.github\/workflows\/e2e\.yml[ \t]*$/m) || [])[1];
  const needs = deployJob ? (deployJob[1].match(/^    needs:[ \t]*\[?([^\]\n]*)/m) || [, ""])[1].split(",").map((name) => name.trim()) : [];
  if (!browserJob || !needs.includes(browserJob)) fail(`${workflowFile}: the deploy job must wait (needs) for a job that uses ./.github/workflows/e2e.yml`);
  const browserFile = ".github/workflows/e2e.yml";
  const browser = fs.existsSync(path.join(root, browserFile)) ? fs.readFileSync(path.join(root, browserFile), "utf8") : "";
  if (!/^  workflow_call:/m.test(browser)) fail(`${browserFile} must accept workflow_call: the deploy workflow calls it`);
  for (const name of ["sw", "csp", "gate", "play-session", "navigation"]) {
    if (!new RegExp(`^\\s*run: node scripts/e2e/${name}\\.js\\s*$`, "m").test(browser)) fail(`${browserFile} does not run scripts/e2e/${name}.js`);
  }
  if (/continue-on-error/.test(workflow + browser)) fail("a workflow the deploy waits for must not use continue-on-error");

  // Actions from outside the repository are pinned to a commit.
  for (const file of fs.readdirSync(path.join(root, ".github/workflows")).filter((name) => /\.ya?ml$/.test(name))) {
    for (const match of fs.readFileSync(path.join(root, ".github/workflows", file), "utf8").matchAll(/^\s*(?:-\s*)?uses:\s*(\S+)/gm)) {
      if (!match[1].startsWith("./") && !/@[0-9a-f]{40}$/.test(match[1])) fail(`.github/workflows/${file}: pin ${match[1]} to a commit`);
    }
  }
}

checkDeployWorkflow();

if (process.exitCode) process.exit(process.exitCode);
console.log("smoke-check passed");
