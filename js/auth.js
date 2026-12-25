// Optional Google sign-in and cross-device sync through the user's own Drive.
// Contract: docs/ARCHITECTURE.md section 13; one-time owner setup: docs/GOOGLE_SIGNIN.md.
//
// Nothing here talks to Google until the user presses "Sign in with Google":
//   * the Google Identity Services script (https://accounts.google.com/gsi/client)
//     is injected on demand, never at page load;
//   * one OAuth *token client* popup asks for "openid email profile" (who you
//     are, for display) plus drive.appdata (one hidden file only this app can
//     see). That is a single consent step, not an ID-token + token-client pair,
//     because a second popup opened after an await is blocked by browsers. The
//     identity is read from the OpenID userinfo endpoint with that access token
//     and is used for display and to link the local profile to the account. We
//     never treat it as proof of identity: the Drive scope is what authorises
//     the data, and everything downloaded goes through Profile's strict
//     sanitizers before it touches local storage;
//   * access tokens live in memory only. The only thing persisted is a small,
//     non-secret hint under "ludus.auth.v1" ({ v, signedIn, sub, name, picture,
//     lastSyncAt }) so the account chip can be drawn after a reload. Getting a
//     token again after a reload needs an explicit click (signIn() acts as
//     "Reconnect"); there is never an automatic popup.
//
// Sync = download -> Profile.merge -> Profile.importJSON (only when the merge
// brought something new) -> upload (only when the file changed). Scope: profiles
// linked to the signed-in account (Profile.setGoogleSub), in BOTH directions:
// nothing is uploaded and nothing is imported for a profile that is not linked
// to the account (a downloaded entry with another or no googleSub is dropped).
// Signing in links nothing and uploads nothing: which local profile goes to
// this Drive is the person's explicit choice (linkProfile(id), or
// importFromDrive() to bring the account's profile to this device), so on a
// device shared by two people the wrong one can never be uploaded silently.
// Until a profile is linked, state().linkRequired is true and syncNow() answers
// "link-required". A profile linked by an earlier version keeps syncing.
// Merge is a union (see Profile.merge), so it is last-write-merge and best
// effort: a deletion made on one device does not propagate.
//
// The iPhone app has two clouds to choose from, one at a time (ios/native.js, LudusNative):
//   * iCloud: one file in the app's own iCloud container. The account is always the
//     phone's, so its "sub" is the constant "icloud" and a profile is linked to it like
//     to a Google account. Same sync; only reading and writing the file changes (store()).
//   * Google Drive: the same Drive file as the website. Only the way to get a token
//     changes (acquireToken): the system's sign-in sheet, with the refresh token in the Keychain.
// There the session survives a restart, so start() syncs on opening, on coming back and
// when another device changes the iCloud file. The website never calls Google by itself.
//
// Status machine: signed_out | signing_in | signed_in | syncing | error. The
// account is "remembered" (user() answers, needsReconnect() is true) while the
// status is signed_out and only the hint exists.
//
// Everything is injectable for Node tests through Auth.createInstance(env):
// { config, fetch, getGoogle, document, storage, bus, profile, now, setTimeout,
//   clearTimeout, i18n, AbortController, native, addEventListener }.
(function (root, factory) {
  const api = factory(root);
  root.Ludus = root.Ludus || {};
  root.Ludus.Auth = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";

  // ---------- Constants ----------

  const STORAGE_KEY = "ludus.auth.v1";
  const HINT_VERSION = 1;
  const ICLOUD = "icloud"; // the "account id" of the phone's iCloud (Google's are numbers)
  const GIS_URL = "https://accounts.google.com/gsi/client";
  const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.appdata";
  const SIGN_IN_SCOPE = `openid email profile ${DRIVE_SCOPE}`;
  const FILE_NAME = "ludus-progress-v1.json";
  const DRIVE_FILES = "https://www.googleapis.com/drive/v3/files";
  const DRIVE_UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
  const USERINFO_URL = "https://www.googleapis.com/oauth2/v3/userinfo";

  const STATUSES = ["signed_out", "signing_in", "signed_in", "syncing", "error"];

  const AUTO_DEBOUNCE_MS = 4000;
  const MIN_AUTO_INTERVAL_MS = 45000;
  const ICLOUD_DEBOUNCE_MS = 1500; // a local file: no quota of requests to look after
  const ICLOUD_MIN_INTERVAL_MS = 5000;
  const MAX_WRITE_RACES = 3;
  const MAX_BACKOFF_MS = 10 * 60 * 1000;
  const REQUEST_TIMEOUT_MS = 30000;
  const GIS_LOAD_TIMEOUT_MS = 15000;
  const TOKEN_REQUEST_TIMEOUT_MS = 3 * 60 * 1000;
  const REVOKE_TIMEOUT_MS = 5000;
  const TOKEN_SKEW_MS = 60 * 1000;
  const DEFAULT_TOKEN_LIFETIME_S = 3600;

  const FALLBACK_EXPORT_KIND = "ludus-progress";
  const FALLBACK_EXPORT_VERSION = 1;
  const FALLBACK_MAX_DOC_CHARS = 5 * 1024 * 1024;
  const MAX_REMOTE_FILES = 5;
  // A downloaded document may carry at most this many profile entries. The app
  // holds 4 profiles at most (Profile.constants.MAX_PROFILES) and only linked
  // ones are uploaded, so anything bigger is not something this app wrote.
  const MAX_REMOTE_PROFILES = 16;
  const SMALL_BODY_CHARS = 256 * 1024;

  const CLIENT_ID_RE = /^[A-Za-z0-9._-]{1,200}\.apps\.googleusercontent\.com$/;
  const SUB_RE = /^[A-Za-z0-9_.-]{1,64}$/;
  const FILE_ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
  const PICTURE_RE = /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.googleusercontent\.com(\/[^\s"'<>\\]*)?$/i;
  const EMAIL_RE = /^[^\s@<>"']{1,64}@[^\s@<>"'.]{1,63}(\.[^\s@<>"'.]{1,63}){1,8}$/;
  // Every code Auth can hand to the UI (results, state().error). Each one has
  // an "auth.error.<code>" string below.
  const ERROR_CODES = [
    "not-configured", "not-signed-in", "reconnect-required", "cancelled", "popup-blocked",
    "scope-denied", "gis-load-failed", "auth-failed", "identity", "busy",
    "network", "timeout", "unauthorized", "forbidden", "rate-limited", "quota-full", "server",
    "not-found", "bad-request", "http-error",
    "bad-remote", "remote-newer", "too-large", "import-failed", "profile-unavailable", "clock",
    "link-required", "linked-elsewhere", "already-linked", "link-failed", "profile-not-found",
    "signed-out", "unknown",
    "icloud-off", "icloud-changed", "icloud-waiting", "icloud-quota", "icloud-error",
  ];

  // Statuses that keep a session alive.
  const SESSION_STATUSES = ["signed_in", "syncing", "error"];

  const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
  const noop = () => {};

  // ---------- Pure helpers ----------

  class AuthError extends Error {
    constructor(code, extra) {
      super(code);
      this.name = "AuthError";
      this.code = code;
      if (extra) Object.assign(this, extra);
    }
  }

  function toAuthError(error, fallbackCode) {
    if (error instanceof AuthError) return error;
    return new AuthError(fallbackCode || "unknown");
  }

  // Control characters, line/paragraph separators and the bidi override/isolate
  // marks are turned into spaces (names are shown in the UI as text).
  function isUnsafeCode(code) {
    return code < 0x20
      || (code >= 0x7f && code <= 0x9f)
      || code === 0x2028 || code === 0x2029
      || code === 0x200e || code === 0x200f
      || (code >= 0x202a && code <= 0x202e)
      || (code >= 0x2066 && code <= 0x2069);
  }

  function cleanText(value, max) {
    if (typeof value !== "string") return "";
    let out = "";
    for (const char of value) out += isUnsafeCode(char.codePointAt(0)) ? " " : char;
    return out.replace(/\s+/g, " ").trim().slice(0, max);
  }

  function sanitizeSub(value) {
    return typeof value === "string" && SUB_RE.test(value) ? value : "";
  }

  // Only Google's image host is accepted (it is also the only one the CSP allows).
  function sanitizePicture(value) {
    return typeof value === "string" && value.length <= 512 && PICTURE_RE.test(value) ? value : "";
  }

  // The userinfo answer -> { sub, name, email, picture } or null. Defensive on
  // every field: this is display data, never trusted for anything else.
  function sanitizeIdentity(raw) {
    if (!isObject(raw)) return null;
    const sub = sanitizeSub(raw.sub);
    if (!sub) return null;
    const emailText = cleanText(raw.email, 254);
    const email = EMAIL_RE.test(emailText) ? emailText : "";
    const name = cleanText(raw.name, 80) || cleanText(raw.given_name, 80) || email.split("@")[0] || "";
    return { sub, name, email, picture: sanitizePicture(raw.picture) };
  }

  // The persisted hint -> { sub, name, picture, lastSyncAt } or null.
  function sanitizeHint(raw) {
    if (!isObject(raw) || raw.v !== HINT_VERSION || raw.signedIn !== true) return null;
    const sub = sanitizeSub(raw.sub);
    if (!sub) return null;
    const last = Number(raw.lastSyncAt);
    return {
      sub,
      name: cleanText(raw.name, 80),
      picture: sanitizePicture(raw.picture),
      lastSyncAt: Number.isFinite(last) && last > 0 && last < 8.64e15 ? Math.floor(last) : 0,
    };
  }

  function stableStringify(value) {
    if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
    if (value !== null && typeof value === "object") {
      return `{${Object.keys(value).sort()
        .filter((key) => value[key] !== undefined)
        .map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`)
        .join(",")}}`;
    }
    const text = JSON.stringify(value);
    return text === undefined ? "null" : text;
  }

  // What "the same progress" means when deciding whether to import or upload:
  // profile id, account link and data, without the bookkeeping that legitimately
  // differs between two devices holding identical content (updatedAt, createdAt,
  // exportedAt, the display name). Comparing those would make two devices
  // re-upload the same content back and forth forever.
  function docSignature(doc) {
    if (!isObject(doc) || !Array.isArray(doc.profiles) || doc.profiles.length === 0) return "";
    const items = doc.profiles.filter(isObject).map((entry) => {
      const data = Object.create(null);
      if (isObject(entry.data)) {
        Object.keys(entry.data).forEach((key) => {
          if (key !== "updatedAt") data[key] = entry.data[key];
        });
      }
      return { id: String(entry.id || ""), sub: String(entry.googleSub || ""), data };
    });
    items.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    return stableStringify(items);
  }

  // Two devices give the same account's profile different local ids. Rewrites
  // every entry linked to `sub` so they share one id, which is what
  // Profile.merge (it matches by id) needs to fold them into a single profile.
  function normalizeLinkedIds(doc, sub, canonicalId) {
    if (!isObject(doc) || !Array.isArray(doc.profiles) || !canonicalId) return doc;
    doc.profiles.forEach((entry) => {
      if (isObject(entry) && entry.googleSub === sub) entry.id = canonicalId;
    });
    return doc;
  }

  // A downloaded document reduced to the entries linked to this account, or null
  // when none is. An entry with another googleSub, or none, is not this account's
  // progress (this app only ever uploads linked profiles), so sync never imports
  // it (SEC-006).
  function restrictToAccount(doc, sub) {
    if (!isObject(doc) || !Array.isArray(doc.profiles)) return null;
    const mine = doc.profiles.filter((entry) => isObject(entry) && entry.googleSub === sub);
    return mine.length ? Object.assign({}, doc, { profiles: mine }) : null;
  }

  function firstLinkedId(doc, sub) {
    if (!isObject(doc) || !Array.isArray(doc.profiles)) return "";
    const entry = doc.profiles.find((item) => isObject(item) && item.googleSub === sub && typeof item.id === "string" && item.id);
    return entry ? entry.id : "";
  }

  // multipart/related body for the Drive "create file" upload: metadata part,
  // then the media part.
  function buildMultipart(metadata, content, boundary) {
    return `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`
      + `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${content}\r\n--${boundary}--`;
  }

  // A boundary that does not occur in the payload (the payload is arbitrary JSON).
  function pickBoundary(content, seed) {
    const base = `ludus_${seed || "b"}`;
    let candidate = base;
    let n = 0;
    while (content.includes(candidate)) {
      n += 1;
      candidate = `${base}_${n}`;
    }
    return candidate;
  }

  function googleErrorReason(bodyText) {
    try {
      const parsed = JSON.parse(bodyText);
      const error = parsed && parsed.error;
      if (isObject(error)) {
        const first = Array.isArray(error.errors) && isObject(error.errors[0]) ? error.errors[0].reason : "";
        return String(first || error.status || "");
      }
    } catch (error) {
      // Not JSON: the status code alone decides.
    }
    return "";
  }

  // HTTP status (+ Google's error reason) -> one of ERROR_CODES.
  function classifyHttpError(status, bodyText) {
    const reason = googleErrorReason(bodyText);
    if (status === 401) return "unauthorized";
    if (status === 403) {
      if (/storageQuotaExceeded/i.test(reason)) return "quota-full";
      if (/rateLimitExceeded|userRateLimitExceeded|dailyLimitExceeded|quotaExceeded|RESOURCE_EXHAUSTED/i.test(reason)) return "rate-limited";
      return "forbidden";
    }
    if (status === 404) return "not-found";
    if (status === 408) return "timeout";
    if (status === 429) return "rate-limited";
    if (status >= 500) return "server";
    if (status === 400) return "bad-request";
    return "http-error";
  }

  // "Retry-After" is seconds or an HTTP date; anything else is ignored.
  function parseRetryAfter(value, nowMs) {
    if (typeof value !== "string" || !value.trim()) return 0;
    const seconds = Number(value);
    if (Number.isFinite(seconds)) return Math.max(0, Math.min(seconds * 1000, MAX_BACKOFF_MS));
    const date = Date.parse(value);
    return Number.isFinite(date) ? Math.max(0, Math.min(date - nowMs, MAX_BACKOFF_MS)) : 0;
  }

  // ---------- UI text ----------

  const TEXT = {
    es: {
      "auth.status.signed_out": "Sin sesión",
      "auth.status.signing_in": "Conectando con Google…",
      "auth.status.signed_in": "Sesión iniciada",
      "auth.status.syncing": "Sincronizando…",
      "auth.status.error": "Error de sincronización",
      "auth.error.not-configured": "El inicio de sesión con Google no está configurado en este sitio.",
      "auth.error.not-signed-in": "Iniciá sesión con Google para sincronizar.",
      "auth.error.reconnect-required": "Tu conexión con Google venció. Tocá «Reconectar» para seguir sincronizando.",
      "auth.error.cancelled": "Cancelaste el inicio de sesión.",
      "auth.error.popup-blocked": "El navegador bloqueó la ventana de Google. Permití las ventanas emergentes y probá de nuevo.",
      "auth.error.scope-denied": "Para sincronizar hace falta el permiso de guardar tu progreso en tu Drive (una carpeta oculta de esta app). Volvé a intentarlo y dejá esa casilla tildada.",
      "auth.error.gis-load-failed": "No pudimos cargar el servicio de Google. Revisá tu conexión o el bloqueador de contenido.",
      "auth.error.auth-failed": "Google rechazó el inicio de sesión. Probá de nuevo.",
      "auth.error.identity": "No pudimos leer los datos de tu cuenta de Google.",
      "auth.error.busy": "Ya hay un pedido a Google en curso. Esperá un momento.",
      "auth.error.network": "No hay conexión con Google. Se reintenta más tarde.",
      "auth.error.timeout": "Google tardó demasiado en responder. Se reintenta más tarde.",
      "auth.error.unauthorized": "Google no aceptó la sesión. Reconectá tu cuenta.",
      "auth.error.forbidden": "Google negó el acceso a Drive. Reconectá y aceptá el permiso de Drive.",
      "auth.error.rate-limited": "Google pidió esperar un rato. Se reintenta más tarde.",
      "auth.error.quota-full": "Tu Google Drive está lleno, no hay lugar para guardar el progreso.",
      "auth.error.server": "Google tuvo un problema temporal. Se reintenta más tarde.",
      "auth.error.not-found": "El archivo de progreso no está en Drive. Se vuelve a crear en la próxima sincronización.",
      "auth.error.bad-request": "Google no entendió el pedido de sincronización.",
      "auth.error.http-error": "Google respondió con un error inesperado.",
      "auth.error.bad-remote": "El archivo de progreso en la nube no tiene un formato válido. No lo tocamos.",
      "auth.error.remote-newer": "El progreso en la nube viene de una versión más nueva de la app. Recargá la página para actualizar.",
      "auth.error.too-large": "El progreso es demasiado grande para sincronizarlo.",
      "auth.error.import-failed": "No pudimos guardar en este dispositivo el progreso descargado.",
      "auth.error.clock": "En la nube hay progreso con una fecha posterior a la de este dispositivo. Revisá la fecha y la hora acá y en tus otros dispositivos: hasta entonces no cambiamos nada en la nube.",
      "auth.error.profile-unavailable": "Los perfiles todavía no están disponibles.",
      "auth.error.link-required": "Elegí qué perfil guardar en la nube antes de sincronizar.",
      "auth.error.linked-elsewhere": "Ese perfil ya está vinculado a otra cuenta de Google. Desvinculalo primero si querés usarlo con esta.",
      "auth.error.already-linked": "Ya hay otro perfil vinculado a esta cuenta. Desvinculalo primero para elegir uno distinto.",
      "auth.error.link-failed": "No pudimos vincular el perfil en este dispositivo. Puede que el navegador no deje guardar datos.",
      "auth.error.profile-not-found": "Ese perfil ya no existe en este dispositivo.",
      "auth.error.signed-out": "Se cerró la sesión mientras se sincronizaba.",
      "auth.error.unknown": "Algo salió mal al sincronizar.",
      "auth.error.icloud-off": "iCloud está apagado en este iPhone. Abrí Ajustes, tocá tu nombre y entrá en iCloud: activá iCloud Drive y, en la lista de apps, Black Pawn. Después volvé acá.",
      "auth.error.icloud-changed": "Este iPhone ahora usa otra cuenta de iCloud. No guardamos nada en ella hasta que lo confirmes.",
      "auth.error.icloud-waiting": "Tu progreso todavía se está bajando de iCloud. Se completa solo cuando haya conexión.",
      "auth.error.icloud-quota": "No hay lugar en tu iCloud. Tu progreso sigue guardado en este iPhone; liberá espacio y probá de nuevo.",
      "auth.error.icloud-error": "No pudimos usar iCloud. Tu progreso sigue guardado en este iPhone.",
    },
    en: {
      "auth.status.signed_out": "Signed out",
      "auth.status.signing_in": "Connecting to Google…",
      "auth.status.signed_in": "Signed in",
      "auth.status.syncing": "Syncing…",
      "auth.status.error": "Sync error",
      "auth.error.not-configured": "Google sign-in is not configured on this site.",
      "auth.error.not-signed-in": "Sign in with Google to sync.",
      "auth.error.reconnect-required": "Your Google connection expired. Press “Reconnect” to keep syncing.",
      "auth.error.cancelled": "Sign-in was cancelled.",
      "auth.error.popup-blocked": "The browser blocked the Google window. Allow pop-ups and try again.",
      "auth.error.scope-denied": "Syncing needs permission to store your progress in your Drive (a hidden folder of this app). Try again and leave that box ticked.",
      "auth.error.gis-load-failed": "Could not load the Google service. Check your connection or content blocker.",
      "auth.error.auth-failed": "Google rejected the sign-in. Try again.",
      "auth.error.identity": "Could not read your Google account details.",
      "auth.error.busy": "A Google request is already in progress. Wait a moment.",
      "auth.error.network": "Cannot reach Google. Will retry later.",
      "auth.error.timeout": "Google took too long to respond. Will retry later.",
      "auth.error.unauthorized": "Google did not accept the session. Reconnect your account.",
      "auth.error.forbidden": "Google denied access to Drive. Reconnect and accept the Drive permission.",
      "auth.error.rate-limited": "Google asked us to slow down. Will retry later.",
      "auth.error.quota-full": "Your Google Drive is full, there is no room to store the progress.",
      "auth.error.server": "Google had a temporary problem. Will retry later.",
      "auth.error.not-found": "The progress file is not in Drive. It will be created again on the next sync.",
      "auth.error.bad-request": "Google did not understand the sync request.",
      "auth.error.http-error": "Google answered with an unexpected error.",
      "auth.error.bad-remote": "The progress file in the cloud has an invalid format. We leave it untouched.",
      "auth.error.remote-newer": "The progress in the cloud comes from a newer version of the app. Reload the page to update.",
      "auth.error.too-large": "The progress is too large to sync.",
      "auth.error.import-failed": "Could not save the downloaded progress on this device.",
      "auth.error.clock": "The cloud holds progress dated later than this device's date. Check the date and time here and on your other devices: until then nothing changes in the cloud.",
      "auth.error.profile-unavailable": "Profiles are not available yet.",
      "auth.error.link-required": "Choose which profile to save to the cloud before syncing.",
      "auth.error.linked-elsewhere": "That profile is already linked to another Google account. Unlink it first if you want to use it with this one.",
      "auth.error.already-linked": "Another profile is already linked to this account. Unlink it first to choose a different one.",
      "auth.error.link-failed": "Could not link the profile on this device. The browser may not be letting us store data.",
      "auth.error.profile-not-found": "That profile no longer exists on this device.",
      "auth.error.signed-out": "You were signed out while syncing.",
      "auth.error.unknown": "Something went wrong while syncing.",
      "auth.error.icloud-off": "iCloud is off on this iPhone. Open Settings, tap your name and go to iCloud: turn on iCloud Drive and, in the list of apps, Black Pawn. Then come back here.",
      "auth.error.icloud-changed": "This iPhone now uses a different iCloud account. Nothing is saved there until you confirm.",
      "auth.error.icloud-waiting": "Your progress is still coming down from iCloud. It finishes by itself once you are online.",
      "auth.error.icloud-quota": "Your iCloud is full. Your progress is still saved on this iPhone; free up some space and try again.",
      "auth.error.icloud-error": "We could not use iCloud. Your progress is still saved on this iPhone.",
    },
  };

  function registerText(i18n) {
    try {
      const target = i18n || (root.Ludus && root.Ludus.i18n);
      if (target && typeof target.register === "function") target.register(TEXT);
    } catch (error) {
      // Text is cosmetic: the app keeps working with raw keys.
    }
  }

  function errorKey(code) {
    return ERROR_CODES.includes(code) ? `auth.error.${code}` : "auth.error.unknown";
  }

  // ---------- Instance ----------

  function createInstance(env) {
    const options = env || {};

    // ----- environment (resolved at call time, never at load time) -----

    const getLudus = () => root.Ludus || {};
    const getConfig = () => options.config || getLudus().config || {};
    const getBus = () => options.bus || getLudus().bus || null;
    const getStorage = () => options.storage || getLudus().storage || null;
    const getProfile = () => options.profile || getLudus().Profile || null;
    const getDocument = () => options.document || root.document || null;
    const getNative = () => options.native || root.LudusNative || null; // only in the iPhone app
    const getGoogle = () => {
      try {
        return typeof options.getGoogle === "function" ? options.getGoogle() : root.google;
      } catch (error) {
        return undefined;
      }
    };
    const nowMs = () => {
      if (typeof options.now === "function") return options.now();
      const util = getLudus().util;
      return util && typeof util.now === "function" ? util.now() : Date.now();
    };
    const setT = (fn, ms) => {
      const impl = options.setTimeout || root.setTimeout;
      return typeof impl === "function" ? impl.call(root, fn, ms) : null;
    };
    const clearT = (id) => {
      const impl = options.clearTimeout || root.clearTimeout;
      if (id !== null && id !== undefined && typeof impl === "function") impl.call(root, id);
    };
    const logError = (...args) => {
      try {
        (root.console || console).error(...args);
      } catch (error) {
        // Nothing sensible left to do.
      }
    };

    function safeGet(key) {
      try {
        const storage = getStorage();
        return storage ? storage.get(key, null) : null;
      } catch (error) {
        return null;
      }
    }

    function safeSet(key, value) {
      try {
        const storage = getStorage();
        return storage ? Boolean(storage.set(key, value)) : false;
      } catch (error) {
        return false;
      }
    }

    function safeRemove(key) {
      try {
        const storage = getStorage();
        if (storage) storage.remove(key);
      } catch (error) {
        // Nothing stored, nothing to clean.
      }
    }

    const googleConfigured = () => {
      const id = getConfig().googleClientId;
      return typeof id === "string" && CLIENT_ID_RE.test(id.trim());
    };
    const icloudAvailable = () => {
      const native = getNative();
      return Boolean(native && native.icloud);
    };
    // The clouds this copy of the app can use: [] | ["icloud"] | ["google"] | both.
    const clouds = () => [icloudAvailable() && ICLOUD, googleConfigured() && "google"].filter(Boolean);
    const isConfigured = () => clouds().length > 0;
    const cloudOf = (sub) => (sub === ICLOUD ? ICLOUD : "google");
    const clientId = () => String(getConfig().googleClientId || "").trim();

    // ----- state -----

    let loaded = false;
    let status = "signed_out";
    let user = null;            // { sub, name, email, picture }; email is "" when restored from the hint
    let token = null;           // { value, expiresAt } (memory only, never persisted)
    let lastError = "";
    let lastSyncAt = 0;
    let session = 0;            // bumped by signOut(): work started before it must stop
    let silentRefreshFailed = false;
    let inflightSync = null;
    let inflightSignIn = null;
    let dirty = false;          // the profile changed while a sync was running
    let applying = false;       // true while WE write to the profile (its events are not "user changes")
    let failures = 0;
    let backoffUntil = 0;
    let lastSyncStartedAt = 0;
    let autoTimer = null;
    let offBus = null;
    let lastPublished = "";
    let boundaryCounter = 0;
    let started = false;
    let firstPending = false;   // iCloud was just chosen and what it holds has not been seen yet
    let firstRun = null;
    let upload = "done";        // what iOS says of the iCloud file: "done" | "pending" | "quota"
    const listeners = [];

    let gisPromise = null;
    let tokenClient = null;
    let tokenClientFor = null;
    let tokenWaiter = null;

    function ensureLoaded() {
      if (loaded) return;
      loaded = true;
      const stored = safeGet(STORAGE_KEY);
      const hint = sanitizeHint(stored);
      if (!isConfigured()) {
        // A hint left by an earlier configuration is not kept around: with no
        // client id there is no sign-out that would ever remove it (SEC-016).
        safeRemove(STORAGE_KEY);
        return;
      }
      if (hint && clouds().includes(cloudOf(hint.sub))) {
        firstPending = stored.first === true;
        user = { sub: hint.sub, name: hint.name, email: "", picture: hint.picture };
        lastSyncAt = hint.lastSyncAt;
      }
    }

    const publicUser = () => (user ? { name: user.name, email: user.email, picture: user.picture, sub: user.sub } : null);
    const onICloud = () => Boolean(user) && user.sub === ICLOUD;
    // The website needs a token in memory; the iPhone app can get one by itself.
    const hasSession = () => Boolean(token) || (Boolean(user) && Boolean(getNative()) && !silentRefreshFailed);
    const needsReconnectNow = () => Boolean(user) && !hasSession();

    // The local profiles linked to the signed-in account: [{ id, name }]. Normally
    // zero or one (an account has one cloud profile).
    function linkedProfiles() {
      if (!user) return [];
      const profile = getProfile();
      if (!profile || typeof profile.list !== "function") return [];
      try {
        return (profile.list() || [])
          .filter((entry) => isObject(entry) && entry.googleSub === user.sub && typeof entry.id === "string")
          .map((entry) => ({ id: entry.id, name: cleanText(entry.name, 80) }));
      } catch (error) {
        return [];
      }
    }

    function snapshot() {
      const linked = linkedProfiles();
      return {
        status,
        user: publicUser(),
        error: lastError,
        needsReconnect: needsReconnectNow(),
        lastSyncAt,
        linkedProfiles: linked,
        linkRequired: Boolean(user) && linked.length === 0,
        cloud: user ? cloudOf(user.sub) : "",
        uploadPending: onICloud() && upload === "pending",
      };
    }

    // Notifies Auth.onChange listeners and the bus once per distinct state.
    function publish() {
      const snap = snapshot();
      const key = JSON.stringify(snap);
      if (key === lastPublished) return;
      lastPublished = key;
      listeners.slice().forEach((fn) => {
        try {
          fn(snap);
        } catch (error) {
          logError("[Ludus.Auth] listener threw", error);
        }
      });
      const bus = getBus();
      if (bus && typeof bus.emit === "function") {
        try {
          bus.emit("auth:changed", snap);
        } catch (error) {
          logError("[Ludus.Auth] bus handler threw", error);
        }
      }
    }

    function setStatus(next, errorCode) {
      status = next;
      lastError = errorCode || "";
      publish();
    }

    function persistHint() {
      if (!user) return;
      const hint = { v: HINT_VERSION, signedIn: true, sub: user.sub, name: user.name, picture: user.picture, lastSyncAt };
      if (firstPending) hint.first = true;
      safeSet(STORAGE_KEY, hint);
    }

    const failure = (code, extra) => Object.assign({ ok: false, error: code }, extra);

    // ----- Google Identity Services -----

    function getOauth2() {
      const google = getGoogle();
      const oauth2 = google && google.accounts && google.accounts.oauth2;
      return oauth2 && typeof oauth2.initTokenClient === "function" ? oauth2 : null;
    }

    // Dedicated injector: the script is an external URL, so it must not get
    // Ludus.util.loadScript's "?v=" and is not versioned or cached by us.
    function loadGis() {
      if (getOauth2()) return Promise.resolve();
      if (gisPromise) return gisPromise;
      const attempt = new Promise((resolve, reject) => {
        const doc = getDocument();
        if (!doc || typeof doc.createElement !== "function") {
          reject(new AuthError("gis-load-failed"));
          return;
        }
        const script = doc.createElement("script");
        let timer = null;
        let settled = false;
        const finish = (ok) => {
          if (settled) return;
          settled = true;
          clearT(timer);
          if (ok && getOauth2()) {
            resolve();
            return;
          }
          try {
            if (typeof script.remove === "function") script.remove();
          } catch (error) {
            // Leaving a dead script tag behind is harmless.
          }
          reject(new AuthError("gis-load-failed"));
        };
        script.src = GIS_URL;
        script.async = true;
        script.defer = true;
        script.onload = () => finish(true);
        script.onerror = () => finish(false);
        timer = setT(() => finish(false), GIS_LOAD_TIMEOUT_MS);
        const parent = doc.head || doc.documentElement || doc.body;
        if (!parent || typeof parent.appendChild !== "function") {
          finish(false);
          return;
        }
        parent.appendChild(script);
      });
      gisPromise = attempt;
      attempt.catch(() => {
        if (gisPromise === attempt) gisPromise = null; // a later click may retry
      });
      return attempt;
    }

    // ----- OAuth token client (promise wrapper) -----

    function settleToken(waiter, grant, error) {
      if (!waiter) return;
      clearT(waiter.timer);
      if (tokenWaiter === waiter) tokenWaiter = null;
      if (error) waiter.reject(error);
      else waiter.resolve(grant);
    }

    // Google's token answer (the browser popup's or the app's) -> { value, expiresAt }; throws an AuthError.
    function readGrant(response) {
      if (!isObject(response)) throw new AuthError("auth-failed");
      if (response.error) {
        const reason = String(response.error);
        throw new AuthError(reason === "access_denied" ? "cancelled" : "auth-failed", { reason });
      }
      const value = typeof response.access_token === "string" ? response.access_token : "";
      if (!value || value.length > 4096 || /\s/.test(value)) throw new AuthError("auth-failed");
      // Granular consent lets the user untick the Drive box: without that scope
      // there is nothing to sync, so say so instead of failing later with a 403.
      if (typeof response.scope === "string" && !response.scope.split(/\s+/).includes(DRIVE_SCOPE)) throw new AuthError("scope-denied");
      const seconds = Number(response.expires_in);
      const lifetime = Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 24 * 3600) : DEFAULT_TOKEN_LIFETIME_S;
      return { value, expiresAt: nowMs() + lifetime * 1000 };
    }

    function onTokenResponse(response) {
      const waiter = tokenWaiter;
      if (!waiter) return;
      let grant;
      try {
        grant = readGrant(response);
      } catch (error) {
        settleToken(waiter, null, error);
        return;
      }
      settleToken(waiter, grant, null);
    }

    function onTokenError(error) {
      const waiter = tokenWaiter;
      if (!waiter) return;
      const type = isObject(error) ? String(error.type || "") : "";
      const code = type === "popup_failed_to_open" ? "popup-blocked" : type === "popup_closed" ? "cancelled" : "auth-failed";
      settleToken(waiter, null, new AuthError(code, { reason: type }));
    }

    function getTokenClient(oauth2) {
      if (tokenClient && tokenClientFor === oauth2) return tokenClient;
      tokenClient = oauth2.initTokenClient({
        client_id: clientId(),
        scope: SIGN_IN_SCOPE,
        callback: onTokenResponse,
        error_callback: onTokenError,
      });
      tokenClientFor = oauth2;
      return tokenClient;
    }

    function requestToken(oauth2, prompt, hint) {
      return new Promise((resolve, reject) => {
        if (tokenWaiter) {
          reject(new AuthError("busy"));
          return;
        }
        const waiter = { resolve, reject, timer: null };
        try {
          const client = getTokenClient(oauth2);
          tokenWaiter = waiter;
          waiter.timer = setT(() => settleToken(waiter, null, new AuthError("timeout")), TOKEN_REQUEST_TIMEOUT_MS);
          const overrides = { prompt };
          if (hint) overrides.hint = hint;
          client.requestAccessToken(overrides);
        } catch (error) {
          settleToken(waiter, null, new AuthError("auth-failed"));
        }
      });
    }

    // Always returns a promise. When GIS is already loaded, requestAccessToken
    // runs synchronously inside the caller (the click handler), which is what
    // keeps the popup from being blocked.
    function acquireToken(prompt, hint) {
      const native = getNative();
      if (native && native.google) {
        const ask = prompt === "none" ? native.google.refresh(clientId()) : native.google.signIn(clientId(), hint);
        return Promise.resolve(ask).then((reply) => {
          if (isObject(reply) && ERROR_CODES.includes(reply.error)) throw new AuthError(reply.error);
          return readGrant(reply);
        });
      }
      try {
        const oauth2 = getOauth2();
        if (oauth2) return requestToken(oauth2, prompt, hint);
        return loadGis().then(() => {
          const loadedOauth2 = getOauth2();
          if (!loadedOauth2) throw new AuthError("gis-load-failed");
          return requestToken(loadedOauth2, prompt, hint);
        });
      } catch (error) {
        return Promise.reject(toAuthError(error, "auth-failed"));
      }
    }

    function tokenIsFresh() {
      return Boolean(token) && token.expiresAt - TOKEN_SKEW_MS > nowMs();
    }

    // The access token to use right now. An expired/rejected token is re-requested
    // silently ("prompt: none") at most once per session: when Google cannot do it
    // without the user, the account has to be reconnected with a click.
    async function ensureToken() {
      if (onICloud()) return ICLOUD; // no token: iOS knows whose iCloud it is
      if (tokenIsFresh()) return token.value;
      if (!user || silentRefreshFailed) throw new AuthError("reconnect-required");
      const runId = session;
      let grant;
      try {
        grant = await acquireToken("none", user.sub);
      } catch (error) {
        // Without connection the app's saved session is still good: try again later.
        if (getNative() && ["network", "timeout", "server"].includes(error && error.code)) throw error;
        silentRefreshFailed = true;
        throw new AuthError("reconnect-required");
      }
      if (runId !== session) throw new AuthError("signed-out");
      token = grant;
      return grant.value;
    }

    // ----- HTTP -----

    // One request, body fully read inside the timeout. Resolves { ok, status, text,
    // retryAfter } for any HTTP status; rejects with network / timeout / too-large.
    async function rawRequest(method, url, extra, bearer, maxChars) {
      const fetchImpl = options.fetch || root.fetch;
      if (typeof fetchImpl !== "function") throw new AuthError("network");
      const Controller = options.AbortController || root.AbortController;
      const controller = typeof Controller === "function" ? new Controller() : null;
      let timedOut = false;
      const timer = setT(() => {
        timedOut = true;
        if (controller) controller.abort();
      }, REQUEST_TIMEOUT_MS);
      try {
        const init = {
          method,
          headers: Object.assign({ Authorization: `Bearer ${bearer}` }, extra && extra.headers),
          cache: "no-store",
          credentials: "omit",
        };
        if (extra && extra.body !== undefined) init.body = extra.body;
        if (controller) init.signal = controller.signal;
        const response = await fetchImpl.call(root, url, init);
        const header = (name) => (response.headers && typeof response.headers.get === "function" ? response.headers.get(name) : null);
        const declared = Number(header("content-length"));
        if (Number.isFinite(declared) && declared > maxChars) {
          if (controller) controller.abort();
          throw new AuthError("too-large");
        }
        const text = typeof response.text === "function" ? String(await response.text()) : "";
        if (text.length > maxChars) throw new AuthError("too-large");
        return { ok: Boolean(response.ok), status: Number(response.status) || 0, text, retryAfter: header("retry-after") };
      } catch (error) {
        if (error instanceof AuthError) throw error;
        throw new AuthError(timedOut || (error && error.name === "AbortError") ? "timeout" : "network");
      } finally {
        clearT(timer);
      }
    }

    function httpError(res) {
      return new AuthError(classifyHttpError(res.status, res.text), {
        status: res.status,
        retryAfterMs: parseRetryAfter(res.retryAfter, nowMs()),
      });
    }

    // An authorized Drive call. A 401 drops the token and retries once with a
    // silently re-requested one.
    async function driveRequest(ctx, method, url, extra, maxChars) {
      let refreshed = false;
      for (;;) {
        const bearer = await ensureToken();
        ctx.check();
        const res = await rawRequest(method, url, extra, bearer, maxChars || SMALL_BODY_CHARS);
        ctx.check();
        if (res.status === 401 && !refreshed) {
          refreshed = true;
          token = null;
          continue;
        }
        if (!res.ok) throw httpError(res);
        return res;
      }
    }

    async function fetchIdentity(accessToken) {
      let res;
      try {
        res = await rawRequest("GET", USERINFO_URL, null, accessToken, SMALL_BODY_CHARS);
      } catch (error) {
        throw error.code === "network" || error.code === "timeout" ? error : new AuthError("identity");
      }
      if (!res.ok) throw new AuthError("identity");
      let parsed = null;
      try {
        parsed = JSON.parse(res.text);
      } catch (error) {
        parsed = null;
      }
      const identity = sanitizeIdentity(parsed);
      if (!identity) throw new AuthError("identity");
      return identity;
    }

    // ----- Profile glue -----

    const maxDocChars = () => {
      const profile = getProfile();
      const value = profile && profile.constants && profile.constants.MAX_IMPORT_CHARS;
      return Number.isFinite(value) && value > 0 ? value : FALLBACK_MAX_DOC_CHARS;
    };

    function exportKind() {
      const profile = getProfile();
      return (profile && profile.constants && profile.constants.EXPORT_KIND) || FALLBACK_EXPORT_KIND;
    }

    function exportVersion() {
      const profile = getProfile();
      const value = profile && profile.constants && profile.constants.EXPORT_VERSION;
      return Number.isInteger(value) ? value : FALLBACK_EXPORT_VERSION;
    }

    // The local document restricted to profiles linked to this account, or null.
    function readLocalDoc(profile, sub) {
      let text = "";
      try {
        text = profile.exportJSON("all", { sync: true });
      } catch (error) {
        text = "";
      }
      if (typeof text !== "string" || !text) return null;
      let doc = null;
      try {
        doc = JSON.parse(text);
      } catch (error) {
        return null;
      }
      if (!isObject(doc) || !Array.isArray(doc.profiles)) return null;
      doc.profiles = doc.profiles.filter((entry) => isObject(entry) && entry.googleSub === sub);
      return doc.profiles.length ? doc : null;
    }

    // Downloaded text -> { doc } | { empty } | { error }. Only shape checks here;
    // Profile.merge / importJSON do the strict validation.
    function parseDocumentText(text) {
      let doc = null;
      try {
        doc = JSON.parse(text);
      } catch (error) {
        return { error: "bad-remote" };
      }
      if (!isObject(doc) || doc.kind !== exportKind() || !Array.isArray(doc.profiles)) return { error: "bad-remote" };
      if (doc.profiles.length > MAX_REMOTE_PROFILES) return { error: "bad-remote" };
      if (Number.isInteger(doc.v) && doc.v > exportVersion()) return { error: "remote-newer" };
      if (!Number.isInteger(doc.v) || doc.v < 1) return { error: "bad-remote" };
      if (doc.profiles.length === 0) return { empty: true };
      return { doc };
    }

    // ----- Drive file -----

    async function fetchRemote(ctx) {
      const query = `name='${FILE_NAME}' and trashed=false`;
      const listUrl = `${DRIVE_FILES}?spaces=appDataFolder&q=${encodeURIComponent(query)}`
        + `&orderBy=createdTime&pageSize=${MAX_REMOTE_FILES}&fields=${encodeURIComponent("files(id,name,createdTime)")}`;
      const listRes = await driveRequest(ctx, "GET", listUrl);
      let listBody = null;
      try {
        listBody = JSON.parse(listRes.text);
      } catch (error) {
        throw new AuthError("bad-request");
      }
      const files = (isObject(listBody) && Array.isArray(listBody.files) ? listBody.files : [])
        .filter((file) => isObject(file) && typeof file.id === "string" && FILE_ID_RE.test(file.id))
        .slice(0, MAX_REMOTE_FILES);

      // The oldest file is the source of truth (every device picks the same one).
      const remote = { primaryId: files.length ? files[0].id : "", primaryDoc: null, extraDocs: [], extraIds: [] };
      const skippable = ["bad-remote", "remote-newer", "too-large", "not-found"];
      for (let i = 0; i < files.length; i += 1) {
        try {
          const res = await driveRequest(ctx, "GET", `${DRIVE_FILES}/${encodeURIComponent(files[i].id)}?alt=media`, null, maxDocChars());
          const parsed = parseDocumentText(res.text);
          if (parsed.error) throw new AuthError(parsed.error);
          if (i === 0) {
            remote.primaryDoc = parsed.doc || null;
          } else {
            remote.extraIds.push(files[i].id);
            if (parsed.doc) remote.extraDocs.push(parsed.doc);
          }
        } catch (error) {
          // A problem with the oldest file stops the sync (never overwrite what we
          // cannot read). A broken duplicate is simply left alone.
          if (i === 0 || !(error instanceof AuthError) || !skippable.includes(error.code)) throw error;
        }
      }
      return remote;
    }

    async function uploadDocument(ctx, primaryId, text) {
      if (primaryId) {
        const url = `${DRIVE_UPLOAD}/${encodeURIComponent(primaryId)}?uploadType=media&fields=id`;
        await driveRequest(ctx, "PATCH", url, { headers: { "Content-Type": "application/json" }, body: text });
        return { created: false };
      }
      boundaryCounter += 1;
      const boundary = pickBoundary(text, `${nowMs().toString(36)}_${boundaryCounter}`);
      const metadata = { name: FILE_NAME, parents: ["appDataFolder"], mimeType: "application/json" };
      await driveRequest(ctx, "POST", `${DRIVE_UPLOAD}?uploadType=multipart&fields=id`, {
        headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
        body: buildMultipart(metadata, text, boundary),
      });
      return { created: true };
    }

    async function deleteRemoteFile(ctx, id) {
      await driveRequest(ctx, "DELETE", `${DRIVE_FILES}/${encodeURIComponent(id)}`);
    }

    // ----- iCloud file (the same three operations, done by the iPhone) -----

    // One request to the native side. It answers { ok: true, ... } or { ok: false, error }.
    function icloudCall(method, ...args) {
      return new Promise((resolve, reject) => {
        const timer = setT(() => reject(new AuthError("icloud-error")), REQUEST_TIMEOUT_MS);
        Promise.resolve().then(() => getNative().icloud[method](...args)).then((reply) => {
          clearT(timer);
          if (isObject(reply) && reply.ok === true) resolve(reply);
          else reject(new AuthError(isObject(reply) && (reply.error === "changed" || ERROR_CODES.includes(reply.error)) ? reply.error : "icloud-error"));
        }, () => {
          clearT(timer);
          reject(new AuthError("icloud-error"));
        });
      });
    }

    const readUpload = (value) => (["pending", "quota"].includes(value) ? value : "done");

    // extras: older versions that iCloud kept when two devices wrote at once, and duplicate files.
    async function fetchICloud(ctx) {
      const reply = await icloudCall("read");
      ctx.check();
      upload = readUpload(reply.upload);
      const parse = (item) => {
        const text = String(item.text || "");
        return text.length > maxDocChars() ? { error: "too-large" } : parseDocumentText(text);
      };
      const remote = { primaryId: "", primaryDoc: null, extraDocs: [], extraIds: [] };
      if (isObject(reply.primary)) {
        const parsed = parse(reply.primary);
        if (parsed.error) throw new AuthError(parsed.error); // never overwrite what we cannot read
        remote.primaryId = String(reply.primary.id || "");
        remote.primaryDoc = parsed.doc || null;
      }
      (Array.isArray(reply.extras) ? reply.extras : []).filter(isObject).forEach((item) => {
        const parsed = parse(item);
        if (parsed.error) return; // left alone
        remote.extraIds.push(String(item.id || ""));
        if (parsed.doc) remote.extraDocs.push(parsed.doc);
      });
      return remote;
    }

    // `primaryId` names the content that was read: iOS answers "changed" when the file is no longer that one.
    async function writeICloud(ctx, primaryId, text) {
      await icloudCall("write", text, primaryId);
      upload = "pending";
      ctx.check();
      return { created: !primaryId };
    }

    const driveStore = { read: fetchRemote, write: uploadDocument, remove: deleteRemoteFile };
    const icloudStore = { read: fetchICloud, write: writeICloud, remove: (ctx, id) => icloudCall("resolve", id) };
    const store = () => (onICloud() ? icloudStore : driveStore);

    // ----- Sync -----

    // Another device can write between our read and our write: read and merge again.
    async function performSync(runId, mode) {
      for (let attempt = 1; ; attempt += 1) {
        try {
          return await syncOnce(runId, mode);
        } catch (error) {
          if (!(error instanceof AuthError) || error.code !== "changed") throw error;
          if (attempt >= MAX_WRITE_RACES) throw new AuthError("icloud-error");
        }
      }
    }

    // mode "import": the explicit "bring my Drive progress to this device" choice;
    // it downloads and imports but never uploads (the next sync does).
    async function syncOnce(runId, mode) {
      const profile = getProfile();
      if (!profile || typeof profile.exportJSON !== "function" || typeof profile.importJSON !== "function" || typeof profile.merge !== "function") {
        throw new AuthError("profile-unavailable");
      }
      const ctx = {
        check() {
          if (runId !== session) throw new AuthError("signed-out");
        },
      };
      const sub = user.sub;
      const files = store();
      await ensureToken();
      ctx.check();

      const importOnly = mode === "import";
      let localDoc = readLocalDoc(profile, sub);
      const linkedIds = () => linkedProfiles().map((entry) => entry.id).join();
      const linkedBefore = linkedIds();
      // Nothing is linked: there is nothing to sync until the person chooses.
      if (!importOnly && !linkedProfiles().length) throw new AuthError("link-required");
      const remote = await files.read(ctx);
      // The profile was unlinked, deleted or changed for another one meanwhile: what was read is not for it. Start again.
      if (linkedIds() !== linkedBefore) throw new AuthError("changed");
      // Only this account's entries are ever imported (SEC-006).
      remote.primaryDoc = restrictToAccount(remote.primaryDoc, sub);
      remote.extraDocs = remote.extraDocs.map((doc) => restrictToAccount(doc, sub)).filter(Boolean);

      // A clock that is behind would take the newest progress for a mistake: nothing is written then. (Bringing the copy to
      // this device writes nothing in the cloud.)
      if (!importOnly && typeof profile.datedAhead === "function" && [remote.primaryDoc].concat(remote.extraDocs).some((doc) => doc && profile.datedAhead(doc, localDoc) > 0)) throw new AuthError("clock");
      // This device's own progress from when its clock was ahead gets today's date and is saved like the rest.
      applying = true;
      try {
        if (typeof profile.fixDates === "function" && linkedProfiles().filter((entry) => profile.fixDates(entry.id)).length) localDoc = readLocalDoc(profile, sub);
      } finally {
        applying = false;
      }

      // One shared id per account, then let Profile.merge (which sanitizes) do the folding.
      const remoteDocs = [remote.primaryDoc].concat(remote.extraDocs).filter(Boolean);
      // The file keeps its id, unless on this device that id is another profile's: importing would mix the two.
      const localId = firstLinkedId(localDoc, sub);
      const remoteId = firstLinkedId(remote.primaryDoc || remoteDocs[0], sub);
      const isOther = Boolean(localId) && remoteId !== localId && typeof profile.list === "function" && profile.list().some((entry) => entry.id === remoteId);
      const canonicalId = remoteId && !isOther ? remoteId : localId;
      remoteDocs.forEach((doc) => normalizeLinkedIds(doc, sub, canonicalId));
      normalizeLinkedIds(localDoc, sub, canonicalId);

      const merge = (a, b) => {
        const out = profile.merge(a, b);
        if (!isObject(out) || !Array.isArray(out.profiles)) throw new AuthError("bad-remote");
        return out;
      };
      const clean = (doc) => (doc ? merge(doc, doc) : null);
      const localClean = clean(localDoc);
      const primaryClean = clean(remote.primaryDoc);
      const remoteAll = remoteDocs.map(clean).reduce((a, b) => (a && b ? merge(a, b) : a || b), null);
      const merged = localClean && remoteAll ? merge(localClean, remoteAll) : localClean || remoteAll;

      if (!merged) return { ok: true, imported: false, uploaded: false, created: false, empty: true };

      // The upload is judged against the oldest file alone: it has to end up holding
      // everything, including what the duplicates held.
      const mergedSig = docSignature(merged);
      const importNeeded = mergedSig !== docSignature(localClean);
      const uploadNeeded = !importOnly && mergedSig !== docSignature(primaryClean);
      const mergedText = JSON.stringify(merged);
      if (mergedText.length > maxDocChars()) throw new AuthError("too-large");

      if (importNeeded) {
        let result = null;
        applying = true;
        try {
          result = profile.importJSON(mergedText, { mode: "merge" });
        } catch (error) {
          result = null;
        } finally {
          applying = false;
        }
        if (!result || result.ok !== true) throw new AuthError("import-failed", { detail: result && result.error ? String(result.error) : "" });
      }
      ctx.check();

      let created = false;
      if (uploadNeeded) {
        created = (await files.write(ctx, remote.primaryId, mergedText)).created;
      }
      // Two devices that first-synced at the same moment leave duplicate files. The
      // oldest one now holds everything, so the extra copies can go (best effort).
      for (const id of importOnly ? [] : remote.extraIds) {
        try {
          await files.remove(ctx, id);
        } catch (error) {
          if (error instanceof AuthError && error.code === "signed-out") throw error;
        }
      }
      if (files === icloudStore && upload === "quota") throw new AuthError("icloud-quota");
      return { ok: true, imported: importNeeded, uploaded: uploadNeeded, created };
    }

    function markNeedsReconnect(code) {
      token = null;
      silentRefreshFailed = true;
      detachAutoSync();
      setStatus("signed_out", code);
    }

    function onSyncFailure(error) {
      const err = toAuthError(error, "unknown");
      const code = err.code;
      if (code === "signed-out") return failure(code);
      if (["reconnect-required", "unauthorized", "icloud-changed"].includes(code)) {
        markNeedsReconnect(code);
        return failure(code);
      }
      if (code === "link-required") { // nothing broke: the person has to choose
        setStatus("signed_in");
        return failure(code);
      }
      failures += 1;
      const wait = Math.min(MIN_AUTO_INTERVAL_MS * Math.pow(2, failures - 1), MAX_BACKOFF_MS);
      backoffUntil = nowMs() + Math.max(wait, err.retryAfterMs || 0);
      setStatus("error", code);
      if (getNative()) scheduleAuto();
      const extra = {};
      if (err.status) extra.status = err.status;
      if (err.detail) extra.detail = err.detail;
      return failure(code, extra);
    }

    function onSyncSuccess(result) {
      failures = 0;
      backoffUntil = 0;
      lastSyncAt = nowMs();
      persistHint();
      setStatus("signed_in");
      return result;
    }

    // Never rejects. Concurrent callers share one run.
    function syncNow() {
      if (!isConfigured()) return Promise.resolve(failure("not-configured"));
      ensureLoaded();
      if (inflightSync) return inflightSync;
      if (!user) return Promise.resolve(failure("not-signed-in"));
      if (!hasSession()) return Promise.resolve(failure(status === "signing_in" ? "busy" : "reconnect-required"));
      if (onICloud() && firstPending) return firstLink();
      const profileApi = getProfile();
      if (profileApi && typeof profileApi.list === "function" && !linkedProfiles().length) {
        if (status === "error") setStatus("signed_in"); // trying again after a failed import: back to the choice
        return Promise.resolve(failure("link-required"));
      }

      const runId = session;
      lastSyncStartedAt = nowMs();
      clearAutoTimer();
      dirty = false;
      setStatus("syncing");
      const run = performSync(runId)
        .then(
          (result) => (runId === session ? onSyncSuccess(result) : failure("signed-out")),
          (error) => (runId === session ? onSyncFailure(error) : failure("signed-out")),
        )
        .then((result) => {
          if (inflightSync === run) inflightSync = null;
          if (runId === session && dirty && canSyncAuto()) scheduleAuto();
          return result;
        });
      inflightSync = run;
      return run;
    }

    // ----- Automatic sync -----

    const canSyncAuto = () => Boolean(user) && hasSession() && SESSION_STATUSES.includes(status) && linkedProfiles().length > 0;

    function clearAutoTimer() {
      if (autoTimer !== null) {
        clearT(autoTimer);
        autoTimer = null;
      }
    }

    // Debounced after the last change, never sooner than MIN_AUTO_INTERVAL_MS
    // after the previous sync started, and pushed back while failures back off.
    function scheduleAuto() {
      clearAutoTimer();
      const now = nowMs();
      const debounce = onICloud() ? ICLOUD_DEBOUNCE_MS : AUTO_DEBOUNCE_MS;
      const interval = onICloud() ? ICLOUD_MIN_INTERVAL_MS : MIN_AUTO_INTERVAL_MS;
      // Never further away than the waits themselves, also when the clock was moved back.
      const earliest = Math.max(now + debounce, Math.min(lastSyncStartedAt, now) + interval, Math.min(backoffUntil, now + MAX_BACKOFF_MS));
      autoTimer = setT(() => {
        autoTimer = null;
        if (canSyncAuto() && !inflightSync) syncNow();
        else if (firstPending) resume();
        else if (inflightSync) dirty = true;
      }, Math.max(0, earliest - now));
    }

    function onProfileChanged() {
      if (applying) return;
      if (user) publish(); // another tab may have linked or unlinked the profile
      if (!canSyncAuto()) return;
      if (inflightSync) {
        dirty = true;
        return;
      }
      scheduleAuto();
    }

    function attachAutoSync() {
      if (offBus) return;
      const bus = getBus();
      if (bus && typeof bus.on === "function") offBus = bus.on("profile:changed", onProfileChanged);
    }

    function detachAutoSync() {
      clearAutoTimer();
      if (typeof offBus === "function") {
        try {
          offBus();
        } catch (error) {
          // Already detached.
        }
      }
      offBus = null;
      dirty = false;
    }

    // ----- Sign in / out -----

    async function completeSignIn(grant, runId) {
      const identity = await fetchIdentity(grant.value);
      if (runId !== session) throw new AuthError("cancelled");
      enter(identity, grant);
      // Signing in never links or uploads anything by itself: a first sign-in
      // waits for linkProfile() / importFromDrive(). A profile that is already
      // linked to this account (an earlier session, another sign-in) syncs now.
      const linked = linkedProfiles().length > 0;
      if (linked) syncNow(); // never rejects, so it is fine not to await it
      return { ok: true, user: publicUser(), linkRequired: !linked };
    }

    // Makes this account the one in use. One cloud at a time: moving from iCloud to Google or back stops the other one's
    // sync and unlinks its profile (the progress on the phone and the copy in the other cloud stay as they are).
    function enter(identity, grant) {
      const sameAccount = Boolean(user) && user.sub === identity.sub;
      if (user && cloudOf(user.sub) !== cloudOf(identity.sub)) {
        session += 1;
        inflightSync = null;
        firstRun = null;
        detachAutoSync();
        const native = getNative();
        if (native && native.google && !onICloud()) Promise.resolve(native.google.signOut(false)).catch(noop);
      }
      if (identity.sub !== ICLOUD) firstPending = false;
      if (getNative()) unlinkWhere((sub) => cloudOf(sub) !== cloudOf(identity.sub));
      user = identity;
      token = grant;
      silentRefreshFailed = false;
      failures = 0;
      backoffUntil = 0;
      lastSyncAt = sameAccount ? lastSyncAt : 0;
      persistHint();
      attachAutoSync();
      if (!firstPending) setStatus("signed_in"); // else firstLink() goes on
    }

    function unlinkWhere(test) {
      const profile = getProfile();
      if (!profile || typeof profile.list !== "function" || typeof profile.setGoogleSub !== "function") return;
      applying = true;
      try {
        (profile.list() || []).filter((entry) => entry.googleSub && test(entry.googleSub)).forEach((entry) => profile.setGoogleSub(entry.id, ""));
      } catch (error) {
        logError("[Ludus.Auth] unlinking failed", error);
      } finally {
        applying = false;
      }
    }

    // Choosing another cloud did not work out: the one in use goes on. True when there is one.
    function keepCurrentCloud(wanted) {
      if (!user || cloudOf(user.sub) === wanted || !hasSession()) return false;
      setStatus("signed_in");
      if (dirty) scheduleAuto();
      return true;
    }

    function signIn() {
      if (!isConfigured()) return Promise.resolve(failure("not-configured"));
      ensureLoaded();
      if (!googleConfigured()) return Promise.resolve(failure("not-configured"));
      if (inflightSignIn) return inflightSignIn;
      if (user && !onICloud() && token && SESSION_STATUSES.includes(status)) {
        return Promise.resolve({ ok: true, already: true, user: publicUser(), linkRequired: linkedProfiles().length === 0 });
      }
      const runId = session;
      setStatus("signing_in");
      const run = acquireToken("", user && !onICloud() ? user.sub : "")
        .then((grant) => completeSignIn(grant, runId))
        .catch((error) => {
          const err = toAuthError(error, "auth-failed");
          const native = getNative(); // the app may have saved a session that nobody is going to use
          if (native && native.google && (!user || onICloud()) && (err.code !== "cancelled" || runId !== session)) Promise.resolve(native.google.signOut(false)).catch(noop);
          if (runId !== session) return failure("cancelled");
          if (keepCurrentCloud("google")) return failure(err.code);
          token = null;
          if (err.code === "cancelled") {
            setStatus("signed_out");
            return failure("cancelled");
          }
          setStatus("error", err.code);
          return failure(err.code);
        })
        .then((result) => {
          if (inflightSignIn === run) inflightSignIn = null;
          return result;
        });
      inflightSignIn = run;
      return run;
    }

    function revokeToken(value) {
      const native = getNative();
      if (native && native.google) return Promise.resolve(native.google.signOut(true)).then((reply) => Boolean(reply && reply.ok), () => false);
      return new Promise((resolve) => {
        const timer = setT(() => resolve(false), REVOKE_TIMEOUT_MS);
        try {
          const google = getGoogle();
          const oauth2 = google && google.accounts && google.accounts.oauth2;
          if (!value || !oauth2 || typeof oauth2.revoke !== "function") {
            clearT(timer);
            resolve(false);
            return;
          }
          oauth2.revoke(value, () => {
            clearT(timer);
            resolve(true);
          });
        } catch (error) {
          clearT(timer);
          resolve(false);
        }
      });
    }

    // Clears the session (memory + hint) immediately. { revoke: true } also asks
    // Google to revoke the access token, which removes the Drive permission so
    // the next sign-in shows the consent screen again.
    function signOut(opts) {
      const revoke = Boolean(opts && opts.revoke === true);
      const previousToken = token ? token.value : "";
      const native = getNative();
      const nativeGoogle = Boolean(native && native.google && user && !onICloud());
      session += 1;
      settleToken(tokenWaiter, null, new AuthError("cancelled"));
      detachAutoSync();
      user = null;
      token = null;
      silentRefreshFailed = false;
      lastSyncAt = 0;
      failures = 0;
      backoffUntil = 0;
      inflightSync = null;
      inflightSignIn = null;
      firstRun = null;
      firstPending = false;
      loaded = true;
      // In the app "only on this iPhone" is a choice too: with it made, a copy in iCloud is not offered again.
      if (native) safeSet(STORAGE_KEY, { v: HINT_VERSION, signedIn: false });
      else safeRemove(STORAGE_KEY);
      setStatus("signed_out");
      // The app's saved Google session goes away with the sign-out.
      if (nativeGoogle && !revoke) Promise.resolve(native.google.signOut(false)).catch(noop);
      return revoke ? revokeToken(previousToken).then((revoked) => ({ ok: true, revoked })) : Promise.resolve({ ok: true });
    }

    // ----- iCloud (iPhone app only) -----

    // The person's choice "iPhone + iCloud". Resolves like syncNow(), or { ok, linkRequired: true } when there is something
    // to ask: which profile, or whether the progress already in iCloud is the same person's.
    function useICloud() {
      if (!icloudAvailable()) return Promise.resolve(failure("not-configured"));
      ensureLoaded();
      if (inflightSignIn) return inflightSignIn;
      const runId = session;
      const fresh = !onICloud() || needsReconnectNow(); // another account may hold somebody else's copy
      if (fresh && onICloud()) { // saved before iOS accepts the account: if the app closes in between, it still has to ask
        firstPending = true;
        persistHint();
      }
      setStatus("signing_in");
      const run = icloudCall("connect").then(() => {
        if (runId !== session) return failure("cancelled");
        if (fresh) firstPending = true;
        enter({ sub: ICLOUD, name: "", email: "", picture: "" }, { value: ICLOUD, expiresAt: Infinity });
        return firstLink();
      }, (error) => {
        if (runId !== session) return failure("cancelled");
        if (!keepCurrentCloud(ICLOUD)) setStatus(user ? "signed_out" : "error", error.code);
        return failure(error.code);
      }).then((result) => {
        if (inflightSignIn === run) inflightSignIn = null;
        return result;
      });
      inflightSignIn = run;
      return run;
    }

    // Right after choosing iCloud: links and syncs when there is nothing to ask.
    function firstLink() {
      if (firstRun) return firstRun;
      const run = (async () => {
        if (!firstPending) return linkedProfiles().length ? syncNow() : { ok: true, linkRequired: true };
        const runId = session;
        setStatus("syncing");
        const summary = await remoteSummary();
        if (runId !== session) return failure("signed-out");
        if (!summary.ok) return needsReconnectNow() ? summary : onSyncFailure(new AuthError(summary.error));
        firstPending = false;
        persistHint();
        const copy = summary.profiles[0];
        const linked = linkedProfiles();
        if (linked.length) {
          if (!copy || linked.some((entry) => entry.id === copy.id)) return syncNow();
          unlinkWhere((sub) => sub === ICLOUD); // the link was with the previous account: ask before joining two histories
        }
        const all = getProfile().list() || [];
        const same = copy ? all.find((entry) => entry.id === copy.id) : all.length === 1 && all[0];
        if (same) return linkProfile(same.id);
        if (copy && onlyBlankProfile() !== null) {
          const result = await importFromDrive();
          if (!result.ok && runId === session) { // still to be brought: the next try starts here again
            firstPending = true;
            persistHint();
          }
          return result;
        }
        setStatus("signed_in");
        return { ok: true, linkRequired: true };
      })().then((result) => {
        if (firstRun === run) firstRun = null;
        return result;
      });
      firstRun = run;
      return run;
    }

    // The id of this device's only profile when nobody has played with it ("" when there is no profile at all), else null.
    function onlyBlankProfile() {
      const profile = getProfile();
      try {
        const all = profile.list() || [];
        if (!all.length) return "";
        return all.length === 1 && isBlank(all[0].id) ? all[0].id : null;
      } catch (error) {
        return null;
      }
    }

    function isBlank(id) {
      const data = JSON.parse(getProfile().exportJSON(id)).profiles[0].data;
      return !(data.rounds.length || data.sessions.length || data.notebook.length || data.xp);
    }

    // Back to "only on this device". The progress stays here; `removeCopy` also deletes the file in iCloud.
    async function turnOff(opts) {
      ensureLoaded();
      const wasICloud = onICloud();
      if (wasICloud) unlinkWhere((sub) => sub === ICLOUD);
      await signOut();
      return wasICloud && opts && opts.removeCopy === true ? removeICloudCopy() : { ok: true };
    }

    function removeICloudCopy() {
      if (!icloudAvailable()) return Promise.resolve(failure("not-configured"));
      return icloudCall("remove").then(() => ({ ok: true }), (error) => failure(error.code));
    }

    // A new phone or a reinstall: nothing chosen yet, nothing played here, and iCloud has a copy. The UI asks (auth:restore).
    async function lookForCopy() {
      const unchosen = () => !user && safeGet(STORAGE_KEY) === null && onlyBlankProfile() !== null;
      if (!icloudAvailable() || !unchosen()) return false;
      const reply = await icloudCall("status").catch(() => null);
      if (!reply || reply.exists !== true || !unchosen()) return false;
      const bus = getBus();
      if (bus && typeof bus.emit === "function") bus.emit("auth:restore", {});
      return true;
    }

    // ----- Keeping up without being asked (iPhone app only) -----

    function resume() {
      if (!user || !hasSession() || status === "signing_in") return;
      attachAutoSync();
      if (inflightSync) dirty = true;
      else if (onICloud() && firstPending) firstLink();
      else if (linkedProfiles().length) syncNow();
      else if (status === "signed_out") setStatus("signed_in");
    }

    function onICloudEvent(event) {
      const type = isObject(event) ? event.type : "";
      if (!onICloud()) {
        if (type === "changed" || type === "account") lookForCopy();
        return;
      }
      if (type === "changed" || type === "account") resume();
      if (type !== "upload") return;
      upload = readUpload(event.state);
      if (upload === "quota" && status === "signed_in") setStatus("error", "icloud-quota");
      else if (upload !== "quota" && lastError === "icloud-quota") setStatus("signed_in");
      else publish();
    }

    // app.js calls it once at start-up. On the website it does nothing: Google is only contacted when the person asks.
    function start() {
      const native = getNative();
      if (!native || started || !isConfigured()) return;
      started = true;
      ensureLoaded();
      const doc = getDocument();
      if (doc && typeof doc.addEventListener === "function") {
        doc.addEventListener("visibilitychange", () => {
          if (doc.visibilityState !== "hidden") {
            if (onICloud() || lastError || nowMs() - lastSyncStartedAt > MIN_AUTO_INTERVAL_MS) resume();
          } else if (autoTimer !== null && canSyncAuto()) {
            syncNow(); // do not leave what is waiting for the timer
          }
        });
      }
      const listen = options.addEventListener || root.addEventListener;
      if (typeof listen === "function") listen.call(root, "online", resume);
      if (native.icloud) native.icloud.onEvent(onICloudEvent);
      resume();
      lookForCopy();
    }

    // ----- Choosing what goes to the Drive (SEC-005) -----

    // The person's explicit "save THIS profile to my Drive". Links the local profile
    // to the signed-in account and runs the first sync (merge with what the Drive
    // holds, upload). One local profile per account: when another one is already
    // linked the answer is "already-linked" and the UI can offer unlinkProfile().
    // Resolves { ok, linked: true, profileId, ...sync result } or a failure; when
    // the link was made but the sync could not run (for example the session has to
    // be reconnected) the failure carries `linked: true` and the sync starts on the
    // next successful sign-in.
    async function linkProfile(profileId) {
      if (!isConfigured()) return failure("not-configured");
      ensureLoaded();
      if (!user) return failure("not-signed-in");
      const profile = getProfile();
      if (!profile || typeof profile.list !== "function" || typeof profile.setGoogleSub !== "function") return failure("profile-unavailable");
      const id = typeof profileId === "string" ? profileId : "";
      let all = [];
      try {
        all = profile.list() || [];
      } catch (error) {
        all = [];
      }
      const entry = all.find((item) => isObject(item) && item.id === id);
      if (!entry) return failure("profile-not-found");
      if (entry.googleSub && entry.googleSub !== user.sub) return failure("linked-elsewhere");
      if (entry.googleSub !== user.sub) {
        const other = linkedProfiles().find((item) => item.id !== id);
        if (other) return failure("already-linked", { profileId: other.id });
        let done = false;
        applying = true;
        try {
          done = profile.setGoogleSub(id, user.sub) !== false;
        } catch (error) {
          done = false;
        } finally {
          applying = false;
        }
        if (!done) return failure("link-failed");
      }
      // syncNow() switches to "syncing" synchronously (which publishes the new link
      // state with it) or answers with a failure; publish() then only matters in
      // the failure case and is otherwise a no-op.
      const run = syncNow();
      publish();
      return Object.assign({ linked: true, profileId: id }, await run);
    }

    // Stops syncing a profile with this account (the local profile and the copy in
    // the Drive both stay as they are; the next linkProfile() decides again).
    function unlinkProfile(profileId) {
      if (!isConfigured()) return failure("not-configured");
      ensureLoaded();
      if (!user) return failure("not-signed-in");
      const profile = getProfile();
      if (!profile || typeof profile.list !== "function" || typeof profile.setGoogleSub !== "function") return failure("profile-unavailable");
      const id = typeof profileId === "string" ? profileId : "";
      if (!linkedProfiles().some((item) => item.id === id)) return failure("profile-not-found");
      let done = false;
      applying = true;
      try {
        done = profile.setGoogleSub(id, "") !== false;
      } catch (error) {
        done = false;
      } finally {
        applying = false;
      }
      if (!done) return failure("link-failed");
      clearAutoTimer();
      publish();
      return { ok: true, profileId: id };
    }

    // The explicit "bring my Drive progress to this device" choice for a first
    // sign-in: downloads the account's profile and imports it (it arrives linked),
    // uploads nothing. Resolves { ok, imported, empty? } like syncNow(); when
    // nothing on this account's Drive exists, empty is true. A full device answers
    // "import-failed" with detail "limit". When a profile is already linked this
    // is just a sync.
    async function importFromDrive() {
      if (!isConfigured()) return failure("not-configured");
      ensureLoaded();
      if (!user) return failure("not-signed-in");
      if (!hasSession()) return failure(status === "signing_in" ? "busy" : "reconnect-required");
      if (inflightSync) return inflightSync;
      if (linkedProfiles().length) return syncNow();

      const runId = session;
      const blank = getNative() ? onlyBlankProfile() : null;
      lastSyncStartedAt = nowMs();
      clearAutoTimer();
      dirty = false;
      setStatus("syncing");
      const run = performSync(runId, "import")
        .then(
          (result) => (runId === session ? onSyncSuccess(result) : failure("signed-out")),
          (error) => (runId === session ? onSyncFailure(error) : failure("signed-out")),
        )
        .then((result) => {
          if (inflightSync === run) inflightSync = null;
          // In the app the progress that came back takes the place of the empty profile of a new install.
          const brought = result.ok && blank !== null ? linkedProfiles()[0] : null;
          if (brought && brought.id !== blank) {
            getProfile().setActive(brought.id);
            if (blank && isBlank(blank)) getProfile().remove(blank); // unless it was played with meanwhile
          }
          if (runId === session) publish();
          return result;
        });
      inflightSync = run;
      return run;
    }

    // Read-only look at what this account's Drive holds, so the UI can say "Drive
    // already has progress for 'Ana' (120 positions)" before the person chooses.
    // Resolves { ok: true, exists, profiles: [{ id, name, rounds, sessions, notebook, xp, updatedAt }] }
    // (only entries linked to this account, sanitized by Profile.merge) or a failure.
    async function remoteSummary() {
      if (!isConfigured()) return failure("not-configured");
      ensureLoaded();
      if (!user) return failure("not-signed-in");
      const profile = getProfile();
      if (!profile || typeof profile.merge !== "function") return failure("profile-unavailable");
      const runId = session;
      const ctx = {
        check() {
          if (runId !== session) throw new AuthError("signed-out");
        },
      };
      try {
        await ensureToken();
        ctx.check();
        const remote = await store().read(ctx);
        const doc = [remote.primaryDoc].concat(remote.extraDocs).map((item) => restrictToAccount(item, user.sub)).find(Boolean);
        if (!doc) return { ok: true, exists: false, profiles: [] };
        const clean = profile.merge(doc, doc);
        if (!isObject(clean) || !Array.isArray(clean.profiles)) throw new AuthError("bad-remote");
        const count = (value) => (Array.isArray(value) ? value.length : 0);
        return {
          ok: true,
          exists: clean.profiles.length > 0,
          profiles: clean.profiles.filter(isObject).map((entry) => {
            const data = isObject(entry.data) ? entry.data : {};
            return {
              id: String(entry.id || ""),
              name: cleanText(entry.name, 80),
              rounds: count(data.rounds),
              sessions: count(data.sessions),
              notebook: count(data.notebook),
              xp: Number.isFinite(data.xp) ? data.xp : 0,
              updatedAt: Number.isFinite(data.updatedAt) ? data.updatedAt : 0,
            };
          }),
        };
      } catch (error) {
        const err = toAuthError(error, "unknown");
        if (err.code === "signed-out") return failure(err.code);
        if (["reconnect-required", "unauthorized", "icloud-changed"].includes(err.code)) {
          if (runId === session) markNeedsReconnect(err.code);
          return failure(err.code);
        }
        return failure(err.code, err.status ? { status: err.status } : undefined);
      }
    }

    // Optional: lets the sign-in button pre-load the Google script when the user
    // is about to press it (hover/focus), so the popup opens inside the click.
    // Nothing calls this on its own.
    function preload() {
      if (!googleConfigured() || getNative()) return Promise.resolve(false);
      return loadGis().then(() => true, () => false);
    }

    function onChange(fn) {
      if (typeof fn !== "function") return noop;
      listeners.push(fn);
      return function off() {
        const index = listeners.indexOf(fn);
        if (index >= 0) listeners.splice(index, 1);
      };
    }

    registerText(options.i18n);

    return {
      isConfigured,
      clouds,
      start,
      useICloud,
      turnOff,
      removeICloudCopy,
      status() {
        ensureLoaded();
        return status;
      },
      user() {
        ensureLoaded();
        return publicUser();
      },
      state() {
        ensureLoaded();
        return snapshot();
      },
      needsReconnect() {
        ensureLoaded();
        return needsReconnectNow();
      },
      lastError() {
        return lastError;
      },
      signIn,
      signOut,
      syncNow,
      linkProfile,
      unlinkProfile,
      importFromDrive,
      remoteSummary,
      onChange,
      preload,
      errorKey,
      errorMessage(code, lang) {
        const i18n = options.i18n || getLudus().i18n;
        return i18n && typeof i18n.t === "function" ? i18n.t(errorKey(code), null, lang) : errorKey(code);
      },
    };
  }

  // The shared instance follows the real environment (Ludus.config / bus /
  // storage / Profile, window.google, fetch). Loading this file has no side
  // effect besides registering its UI text: no network, no script, no storage.
  const api = createInstance({});
  api.createInstance = createInstance;
  api.registerText = registerText;
  api.constants = Object.freeze({
    ICLOUD,
    STORAGE_KEY,
    GIS_URL,
    DRIVE_SCOPE,
    SIGN_IN_SCOPE,
    FILE_NAME,
    STATUSES: Object.freeze(STATUSES.slice()),
    ERROR_CODES: Object.freeze(ERROR_CODES.slice()),
    AUTO_DEBOUNCE_MS,
    MIN_AUTO_INTERVAL_MS,
    MAX_BACKOFF_MS,
    REQUEST_TIMEOUT_MS,
    MAX_REMOTE_PROFILES,
  });
  // Pure building blocks, exposed for tests.
  api.internals = Object.freeze({
    sanitizeIdentity,
    sanitizeHint,
    sanitizePicture,
    sanitizeSub,
    cleanText,
    stableStringify,
    docSignature,
    normalizeLinkedIds,
    restrictToAccount,
    firstLinkedId,
    buildMultipart,
    pickBoundary,
    classifyHttpError,
    parseRetryAfter,
    isValidClientId: (value) => typeof value === "string" && CLIENT_ID_RE.test(value.trim()),
  });
  return api;
});
