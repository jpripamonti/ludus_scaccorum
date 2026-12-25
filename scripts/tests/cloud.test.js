// Tests of where the iPhone app keeps the progress: iCloud and Google Drive through the native side (js/auth.js with the
// real js/profile.js). The iPhones, iCloud and Google are faked; the real native side is ios/App/App/ICloudFile.swift and
// GoogleSignIn.swift.
"use strict";

const assert = require("assert");
const path = require("path");

const jsDir = path.resolve(__dirname, "..", "..", "js");
require(path.join(jsDir, "ludus.js"));
const Profile = require(path.join(jsDir, "profile.js"));
const Auth = require(path.join(jsDir, "auth.js"));

const KEY = Auth.constants.STORAGE_KEY;
const settle = async (n = 30) => { for (let i = 0; i < n; i += 1) await new Promise((resolve) => setImmediate(resolve)); };

const clock = { now: Date.UTC(2026, 11, 20, 12), timers: new Map(), seq: 0 };
const setT = (fn, ms) => { clock.seq += 1; clock.timers.set(clock.seq, { at: clock.now + ms, fn }); return clock.seq; };
const clearT = (id) => clock.timers.delete(id);
async function advance(ms) {
  const end = clock.now + ms;
  for (;;) {
    const due = [...clock.timers].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
    if (!due) break;
    clock.timers.delete(due[0]);
    clock.now = Math.max(clock.now, due[1].at);
    due[1].fn();
    await settle();
  }
  clock.now = end;
  await settle();
}

// What Apple holds: the main file, the versions in conflict and the phones that look at it.
function makeICloud() {
  return { text: null, conflicts: [], phones: [], account: "A" };
}

function makeBus() {
  const handlers = {};
  return {
    seen: [],
    on(name, fn) { (handlers[name] = handlers[name] || []).push(fn); return () => { handlers[name] = handlers[name].filter((item) => item !== fn); }; },
    emit(name, payload) { this.seen.push(name); (handlers[name] || []).slice().forEach((fn) => fn(payload)); },
  };
}

function makeStorage(map) {
  return {
    available: true,
    get: (key, fallback) => (map.has(key) ? JSON.parse(map.get(key)) : fallback),
    set: (key, value) => { map.set(key, JSON.stringify(value)); return true; },
    remove: (key) => map.delete(key),
    keys: (prefix) => [...map.keys()].filter((key) => key.startsWith(prefix || "")),
  };
}

// Google Drive's hidden folder, as far as js/auth.js uses it.
function makeDrive() {
  const drive = { text: null, online: true };
  drive.fetch = async (url, init) => {
    if (!drive.online) throw new TypeError("offline");
    const answer = (body) => ({ ok: true, status: 200, headers: { get: () => null }, text: async () => (typeof body === "string" ? body : JSON.stringify(body)) });
    if (url.includes("userinfo")) return answer({ sub: "1001", name: "Ana", email: "ana@example.com" });
    if (init.method === "POST") { drive.text = init.body.split("\r\n\r\n")[2].split("\r\n--")[0]; return answer({ id: "f1" }); }
    if (init.method === "PATCH") { drive.text = init.body; return answer({ id: "f1" }); }
    if (url.includes("alt=media")) return answer(drive.text);
    return answer({ files: drive.text === null ? [] : [{ id: "f1", name: "x" }] });
  };
  return drive;
}

// One iPhone with the app. `online` false: it works on its own copy of the file until it is back.
function makePhone(cloud, options = {}) {
  const phone = { map: options.map || new Map(), online: true, on: true, quota: false, calls: [], own: undefined, google: { session: null, next: null, signOuts: [] } };
  let tell = () => {};
  const read = () => (phone.online ? cloud.text : phone.own);
  const icloud = {
    onEvent(fn) { tell = fn; },
    status: async () => (phone.on ? { ok: true, exists: read() !== null } : { ok: false, error: "icloud-off" }),
    connect: async () => { if (!phone.on) return { ok: false, error: "icloud-off" }; phone.account = cloud.account; return { ok: true }; },
    read: async () => {
      phone.calls.push("read");
      if (phone.hold) await phone.hold;
      if (phone.beforeRead) phone.beforeRead();
      if (!phone.on) return { ok: false, error: "icloud-off" };
      if (phone.account !== cloud.account) return { ok: false, error: "icloud-changed" };
      if (phone.waiting) return { ok: false, error: "icloud-waiting" };
      const text = read();
      const extras = phone.online ? cloud.conflicts.map((item, i) => ({ id: `version-${i}`, text: item })) : [];
      return { ok: true, primary: text === null ? null : { id: text, text }, extras, upload: phone.quota ? "quota" : "done" };
    },
    write: async (text, id) => {
      phone.calls.push("write");
      if (phone.beforeWrite) { const run = phone.beforeWrite; phone.beforeWrite = null; run(); }
      if ((read() || "") !== id) return { ok: false, error: "changed" };
      if (phone.online) { cloud.text = text; cloud.phones.filter((other) => other !== phone && other.online).forEach((other) => other.tell({ type: "changed" })); }
      else { phone.own = text; phone.unsent = true; }
      return { ok: true };
    },
    resolve: async (id) => { phone.calls.push(id); cloud.conflicts.splice(Number(id.split("-")[1]), 1); return { ok: true }; },
    remove: async () => { if (!phone.on) return { ok: false, error: "icloud-off" }; cloud.text = null; cloud.conflicts = []; return { ok: true }; },
  };
  const token = () => ({ access_token: "tok", expires_in: 3600, scope: Auth.constants.SIGN_IN_SCOPE });
  const google = {
    signIn: async () => { if (phone.google.next) return { error: phone.google.next }; phone.google.session = "refresh"; return token(); },
    refresh: async () => { if (options.drive && !options.drive.online) return { error: "network" }; return phone.google.session ? token() : { error: "reconnect-required" }; },
    signOut: async (revoke) => { phone.google.session = null; phone.google.signOuts.push(revoke); return { ok: true }; },
  };
  phone.icloud = icloud;
  phone.tell = (event) => tell(event);
  phone.goOffline = () => { phone.own = cloud.text; phone.online = false; };
  // iCloud's own behaviour: with two versions written apart, one stays as the file and the other as a conflict.
  phone.goOnline = () => {
    phone.online = true;
    if (phone.unsent && phone.own !== cloud.text) cloud.conflicts.push(phone.own);
    phone.unsent = false;
    phone.tell({ type: "changed" });
  };
  phone.open = () => {
    const bus = phone.bus = makeBus();
    const storage = phone.storage = makeStorage(phone.map);
    phone.profile = Profile.createInstance({ storage, bus, now: () => clock.now, listenStorage: false });
    if (!phone.profile.list().length) phone.profile.ensureActive();
    phone.doc = { visibilityState: "visible", addEventListener(type, fn) { this.fire = fn; } };
    phone.auth = Auth.createInstance({
      config: { googleClientId: options.drive ? "1-a.apps.googleusercontent.com" : "" },
      native: Object.assign({}, options.noICloud ? {} : { icloud }, { google }),
      fetch: options.drive && options.drive.fetch,
      storage, bus, profile: phone.profile, document: phone.doc, now: () => clock.now, setTimeout: setT, clearTimeout: clearT,
      addEventListener: (type, fn) => { phone[type] = fn; },
    });
    phone.auth.start();
    return settle();
  };
  phone.play = (n, accuracy = 90, tag = "") => phone.profile.recordRound({
    id: `round-${n}${tag}`, at: clock.now, fen: accuracy < 70 ? `8/8/8/4k3/8/4K3/${n}P${7 - n}/8 w - - 0 1` : `8/8/8/4k3/8/4K3/8/8 w - - 0 ${n}`,
    accuracy, points: accuracy / 10, qualityCode: "best", source: "lichess", isBest: true,
  });
  phone.rounds = (id) => JSON.parse(phone.profile.exportJSON(id || phone.profile.active().id)).profiles[0].data.rounds.length;
  if (cloud) cloud.phones.push(phone);
  return phone;
}

const roundsIn = (text) => (text ? JSON.parse(text).profiles.reduce((n, entry) => n + entry.data.rounds.length, 0) : 0);

const tests = {
  async "the website offers Google only and never starts by itself"() {
    const auth = Auth.createInstance({ config: { googleClientId: "1-a.apps.googleusercontent.com" }, storage: makeStorage(new Map()), bus: makeBus(), fetch: () => assert.fail("network") });
    assert.deepStrictEqual(auth.clouds(), ["google"]);
    auth.start();
    assert.strictEqual((await auth.useICloud()).error, "not-configured");
  },

  async "a build without the permission or a client id offers nothing"() {
    const phone = makePhone(null, { noICloud: true });
    await phone.open();
    assert.deepStrictEqual(phone.auth.clouds(), []);
    assert.strictEqual(phone.auth.isConfigured(), false);
  },

  async "nothing leaves the phone before choosing; choosing iCloud saves the only profile, and later rounds follow soon"() {
    const cloud = makeICloud();
    const phone = makePhone(cloud);
    await phone.open();
    phone.play(1);
    await advance(60000);
    assert.strictEqual(cloud.text, null);
    const result = await phone.auth.useICloud();
    assert.ok(result.ok && result.uploaded, JSON.stringify(result));
    assert.strictEqual(roundsIn(cloud.text), 1);
    const state = phone.auth.state();
    assert.deepStrictEqual([state.status, state.cloud, state.uploadPending, state.lastSyncAt], ["signed_in", "icloud", true, clock.now]);
    phone.tell({ type: "upload", state: "done" });
    assert.strictEqual(phone.auth.state().uploadPending, false);
    phone.play(2);
    await advance(6000);
    assert.strictEqual(roundsIn(cloud.text), 2);
    phone.play(3);
    phone.doc.visibilityState = "hidden";
    phone.doc.fire();
    await settle();
    assert.strictEqual(roundsIn(cloud.text), 3, "leaving the app does not wait for the timer");
  },

  async "with several profiles the person picks one, and only that one goes"() {
    const cloud = makeICloud();
    const phone = makePhone(cloud);
    await phone.open();
    phone.play(1);
    const bruno = phone.profile.create({ name: "Bruno" });
    const result = await phone.auth.useICloud();
    assert.strictEqual(result.linkRequired, true);
    assert.strictEqual(cloud.text, null);
    await phone.auth.linkProfile(bruno.id);
    assert.deepStrictEqual(JSON.parse(cloud.text).profiles.map((entry) => entry.name), ["Bruno"]);
  },

  async "two phones: the second one is asked, combines, and changes arrive while it is open"() {
    const cloud = makeICloud();
    const a = makePhone(cloud);
    const b = makePhone(cloud);
    await a.open();
    a.play(1);
    await a.auth.useICloud();
    await b.open();
    b.play(2);
    const asked = await b.auth.useICloud();
    assert.strictEqual(asked.linkRequired, true, "two histories: nobody joins them without asking");
    assert.strictEqual(roundsIn(cloud.text), 1);
    await b.auth.linkProfile(b.profile.active().id);
    await settle();
    assert.deepStrictEqual([roundsIn(cloud.text), a.rounds(), b.rounds()], [2, 2, 2]);
    a.play(3);
    await advance(6000);
    assert.strictEqual(b.rounds(), 3, "b got it without doing anything");
    const writes = b.calls.length;
    await advance(120000);
    assert.strictEqual(b.calls.length, writes, "and the two do not write to each other for ever");
  },

  async "offline on both sides: the conflict is merged and dropped, and nobody loses a round"() {
    const cloud = makeICloud();
    const a = makePhone(cloud);
    const b = makePhone(cloud);
    await a.open();
    a.play(1);
    await a.auth.useICloud();
    await b.open();
    await b.auth.useICloud();
    assert.strictEqual(b.rounds(), 1);
    b.goOffline();
    b.play(2);
    await advance(6000);
    a.play(3);
    await advance(6000);
    assert.strictEqual(roundsIn(cloud.text), 2);
    b.goOnline();
    await settle();
    await advance(6000);
    assert.strictEqual(cloud.conflicts.length, 0);
    assert.ok(b.calls.includes("version-0"));
    assert.deepStrictEqual([roundsIn(cloud.text), a.rounds(), b.rounds()], [3, 3, 3]);
  },

  async "another device writes between our read and our write: read again, overwrite nothing"() {
    const cloud = makeICloud();
    const a = makePhone(cloud);
    const b = makePhone(cloud);
    await a.open();
    a.play(1);
    await a.auth.useICloud();
    await b.open();
    await b.auth.useICloud();
    const other = JSON.parse(cloud.text);
    other.profiles[0].data.rounds.push(Object.assign({}, other.profiles[0].data.rounds[0], { id: "round-9" }));
    b.beforeWrite = () => { cloud.text = JSON.stringify(other); };
    b.play(2);
    await advance(6000);
    assert.deepStrictEqual([roundsIn(cloud.text), b.rounds()], [3, 3]);
  },

  async "a new install is offered the copy, brings it back in place of the empty profile, and is asked only once"() {
    const cloud = makeICloud();
    const old = makePhone(cloud);
    await old.open();
    old.profile.rename(old.profile.active().id, "Ana");
    old.play(1);
    old.play(2);
    await old.auth.useICloud();
    cloud.phones = [];
    const fresh = makePhone(cloud);
    await fresh.open();
    assert.ok(fresh.bus.seen.includes("auth:restore"));
    assert.strictEqual(fresh.rounds(), 0, "only an offer");
    const result = await fresh.auth.useICloud();
    assert.ok(result.ok && !result.linkRequired);
    assert.deepStrictEqual(fresh.profile.list().map((entry) => [entry.name, entry.active]), [["Ana", true]]);
    assert.strictEqual(fresh.rounds(), 2);
    fresh.play(3);
    await advance(6000);
    assert.strictEqual(roundsIn(cloud.text), 3);

    const no = makePhone(cloud);
    await no.open();
    await no.auth.turnOff();
    await no.open();
    assert.ok(!no.bus.seen.includes("auth:restore"), "the answer is remembered");
    assert.strictEqual(roundsIn(cloud.text), 3, "and the copy stays");
  },

  async "the copy is still coming down: it waits, also across a restart, and finishes by itself"() {
    const cloud = makeICloud();
    const old = makePhone(cloud);
    await old.open();
    old.play(1);
    await old.auth.useICloud();
    const fresh = makePhone(cloud);
    fresh.waiting = true;
    await fresh.open();
    assert.strictEqual((await fresh.auth.useICloud()).error, "icloud-waiting");
    assert.ok(!fresh.calls.includes("write"), "an unseen copy is never written over");
    await fresh.open();
    assert.strictEqual(fresh.auth.state().error, "icloud-waiting");
    fresh.waiting = false;
    fresh.tell({ type: "changed" });
    await settle();
    assert.strictEqual(fresh.rounds(), 1);
    assert.strictEqual(fresh.auth.state().status, "signed_in");
  },

  async "iCloud off: said when choosing and while in use; it catches up once it is on"() {
    const cloud = makeICloud();
    const phone = makePhone(cloud);
    await phone.open();
    phone.play(1);
    phone.on = false;
    assert.strictEqual((await phone.auth.useICloud()).error, "icloud-off");
    assert.strictEqual(phone.auth.user(), null);
    phone.on = true;
    await phone.auth.useICloud();
    phone.on = false;
    phone.play(2);
    await advance(6000);
    assert.deepStrictEqual([phone.auth.state().status, phone.auth.state().error], ["error", "icloud-off"]);
    phone.on = true;
    phone.tell({ type: "account" });
    await settle();
    assert.deepStrictEqual([phone.auth.state().status, roundsIn(cloud.text)], ["signed_in", 2]);
  },

  async "no space: said, the phone keeps everything, and it clears when there is room"() {
    const cloud = makeICloud();
    const phone = makePhone(cloud);
    await phone.open();
    phone.play(1);
    await phone.auth.useICloud();
    phone.tell({ type: "upload", state: "quota" });
    assert.strictEqual(phone.auth.state().error, "icloud-quota");
    phone.quota = true;
    assert.strictEqual((await phone.auth.syncNow()).error, "icloud-quota");
    assert.strictEqual(phone.rounds(), 1);
    phone.quota = false;
    phone.tell({ type: "upload", state: "done" });
    assert.deepStrictEqual([phone.auth.state().status, phone.auth.state().error], ["signed_in", ""]);
  },

  async "another iCloud account on the phone: nothing goes there until the person says so"() {
    const cloud = makeICloud();
    const phone = makePhone(cloud);
    await phone.open();
    phone.play(1);
    await phone.auth.useICloud();
    cloud.account = "B";
    cloud.text = null;
    phone.tell({ type: "account" });
    await settle();
    assert.strictEqual(phone.auth.state().error, "icloud-changed");
    phone.play(2);
    await advance(60000);
    assert.strictEqual(cloud.text, null);
    await phone.auth.useICloud();
    assert.strictEqual(roundsIn(cloud.text), 2);
  },

  async "turning it off keeps or deletes the copy, never the progress on the phone"() {
    const cloud = makeICloud();
    const phone = makePhone(cloud);
    await phone.open();
    phone.play(1);
    await phone.auth.useICloud();
    await phone.auth.turnOff();
    phone.play(2);
    await advance(60000);
    assert.deepStrictEqual([roundsIn(cloud.text), phone.rounds()], [1, 2], "kept, and no longer updated");
    await phone.auth.useICloud();
    assert.strictEqual(roundsIn(cloud.text), 2, "back on: the same profile goes on without asking");
    assert.deepStrictEqual(await phone.auth.turnOff({ removeCopy: true }), { ok: true });
    await advance(60000);
    assert.deepStrictEqual([cloud.text, phone.rounds()], [null, 2]);
  },

  async "a deleted profile does not come back from iCloud"() {
    const cloud = makeICloud();
    const phone = makePhone(cloud);
    await phone.open();
    phone.play(1);
    await phone.auth.useICloud();
    phone.profile.remove(phone.profile.active().id);
    phone.profile.ensureActive();
    await advance(60000);
    await phone.open();
    phone.tell({ type: "changed" });
    await advance(60000);
    assert.strictEqual(phone.rounds(), 0);
    assert.strictEqual(phone.auth.state().linkRequired, true);
  },

  async "from iCloud to Google Drive and back: one at a time, nothing lost; a cancelled sign-in leaves iCloud working"() {
    const cloud = makeICloud();
    const drive = makeDrive();
    const phone = makePhone(cloud, { drive });
    await phone.open();
    assert.deepStrictEqual(phone.auth.clouds(), ["icloud", "google"]);
    phone.play(1);
    await phone.auth.useICloud();
    phone.google.next = "cancelled";
    assert.strictEqual((await phone.auth.signIn()).error, "cancelled");
    assert.deepStrictEqual([phone.auth.state().status, phone.auth.state().cloud], ["signed_in", "icloud"]);
    phone.play(2);
    await advance(6000);
    assert.strictEqual(roundsIn(cloud.text), 2);

    phone.google.next = null;
    assert.strictEqual((await phone.auth.signIn()).linkRequired, true);
    await phone.auth.linkProfile(phone.profile.active().id);
    phone.play(3);
    await advance(60000);
    assert.deepStrictEqual([roundsIn(cloud.text), roundsIn(drive.text)], [2, 3]);
    assert.deepStrictEqual(JSON.parse(drive.text).profiles.map((entry) => entry.googleSub), ["1001"], "the same file the website reads");

    const back = await phone.auth.useICloud();
    assert.ok(back.ok, JSON.stringify(back));
    assert.deepStrictEqual(phone.google.signOuts, [false], "the saved Google session is forgotten");
    phone.play(4);
    await advance(60000);
    assert.deepStrictEqual([roundsIn(cloud.text), roundsIn(drive.text), phone.rounds()], [4, 3, 4]);
  },

  async "Google Drive in the app: goes on after a restart, offline and back; signing out forgets the session"() {
    const drive = makeDrive();
    const phone = makePhone(null, { drive, noICloud: true });
    await phone.open();
    phone.play(1);
    await phone.auth.signIn();
    await phone.auth.linkProfile(phone.profile.active().id);
    drive.online = false;
    await phone.open();
    assert.deepStrictEqual([phone.auth.state().error, phone.auth.state().needsReconnect], ["network", false]);
    phone.play(2);
    drive.online = true;
    phone.online();
    await settle();
    assert.strictEqual(roundsIn(drive.text), 2);
    await phone.auth.signOut();
    assert.deepStrictEqual(phone.google.signOuts, [false]);
    assert.strictEqual(phone.rounds(), 2);
  },

  async "choosing another profile for the same cloud: the first one is neither mixed in nor linked again"() {
    const cloud = makeICloud();
    const phone = makePhone(cloud);
    await phone.open();
    const ana = phone.profile.active().id;
    phone.play(1);
    await phone.auth.useICloud();
    const bruno = phone.profile.create({ name: "Bruno" }).id;
    phone.profile.setActive(bruno);
    phone.play(2);
    phone.auth.unlinkProfile(ana);
    await phone.auth.linkProfile(bruno);
    phone.play(3);
    await advance(60000);
    const linked = () => phone.profile.list().filter((entry) => entry.googleSub).map((entry) => entry.id);
    assert.deepStrictEqual([linked(), phone.rounds(ana), phone.rounds(bruno), roundsIn(cloud.text)], [[bruno], 1, 3, 3]);
    await phone.auth.turnOff();
    await phone.auth.useICloud();
    assert.deepStrictEqual([linked(), phone.rounds(ana)], [[bruno], 1], "turning it on again goes on with the same one");
  },

  async "a profile deleted or unlinked while a sync is reading does not come back"() {
    for (const act of ["remove", "unlink"]) {
      const cloud = makeICloud();
      const a = makePhone(cloud);
      await a.open();
      a.play(1);
      await a.auth.useICloud();
      const b = makePhone(cloud);
      await b.open();
      await b.auth.useICloud();
      const id = b.profile.active().id;
      b.goOffline();
      a.play(2);
      await advance(6000);
      b.beforeRead = () => {
        b.online = true;
        if (act === "remove") b.profile.remove(id);
        else assert.ok(b.auth.unlinkProfile(id).ok);
      };
      assert.strictEqual((await b.auth.syncNow()).error, "link-required", act);
      assert.ok(!b.profile.list().some((entry) => entry.googleSub), act);
      assert.deepStrictEqual([b.auth.state().status, b.auth.state().linkRequired], ["signed_in", true], act);
    }
  },

  async "what is played while the copy comes down is not deleted with the empty profile"() {
    const cloud = makeICloud();
    const old = makePhone(cloud);
    await old.open();
    old.play(1);
    await old.auth.useICloud();
    const fresh = makePhone(cloud);
    await fresh.open();
    const id = fresh.profile.active().id;
    let reads = 0;
    fresh.beforeRead = () => { reads += 1; if (reads === 2) fresh.play(2); };
    await fresh.auth.useICloud();
    assert.strictEqual(fresh.rounds(id), 1);
    assert.strictEqual(fresh.profile.list().length, 2);
  },

  async "another iCloud account that already has someone's copy: asked, never mixed"() {
    const cloud = makeICloud();
    const phone = makePhone(cloud);
    await phone.open();
    phone.play(1);
    await phone.auth.useICloud();
    const theirs = makeICloud();
    const other = makePhone(theirs);
    await other.open();
    other.play(2);
    await other.auth.useICloud();
    cloud.account = "B";
    cloud.text = theirs.text;
    phone.tell({ type: "account" });
    await settle();
    assert.strictEqual(phone.auth.state().error, "icloud-changed");
    assert.strictEqual((await phone.auth.useICloud()).linkRequired, true);
    await advance(60000);
    assert.deepStrictEqual([phone.rounds(), roundsIn(cloud.text)], [1, 1]);
  },

  async "another iCloud account, and confirming it fails or the app closes halfway: it still asks, never mixes"() {
    for (const accident of ["off", "closed", "late"]) {
      const cloud = makeICloud();
      const phone = makePhone(cloud);
      await phone.open();
      phone.play(1);
      await phone.auth.useICloud();
      const theirs = makeICloud();
      const other = makePhone(theirs);
      await other.open();
      other.play(2);
      await other.auth.useICloud();
      cloud.account = "B";
      cloud.text = theirs.text;
      phone.tell({ type: "account" });
      await settle();
      if (accident === "off") {
        phone.on = false;
        assert.strictEqual((await phone.auth.useICloud()).error, "icloud-off");
        phone.on = true;
        phone.tell({ type: "account" });
        await advance(60000);
        assert.strictEqual(phone.auth.state().needsReconnect, true, "the button to confirm stays");
        assert.strictEqual((await phone.auth.useICloud()).linkRequired, true, accident);
      } else {
        const connect = phone.icloud.connect;
        phone.icloud.connect = () => { connect(); return new Promise(() => {}); }; // iOS accepted it, the page never knew
        const waiting = phone.auth.useICloud();
        await settle();
        phone.icloud.connect = connect;
        if (accident === "late") {
          await advance(31000);
          assert.strictEqual((await waiting).error, "icloud-error");
        }
        await phone.open();
        assert.strictEqual(phone.auth.state().linkRequired, true, accident);
      }
      await advance(60000);
      assert.deepStrictEqual([phone.rounds(), roundsIn(cloud.text)], [1, 1], accident);
    }
  },

  async "a backup that replaces a synced profile stays: the cloud does not bring back what was replaced"() {
    const cloud = makeICloud();
    const phone = makePhone(cloud);
    await phone.open();
    phone.play(1);
    const backup = phone.profile.exportJSON("all");
    await phone.auth.useICloud();
    phone.play(2);
    phone.play(3);
    await advance(6000);
    const id = phone.profile.active().id;
    const result = phone.profile.importJSON(backup, { mode: "replace", open: true });
    assert.deepStrictEqual(result.unlinked, [id]);
    await advance(60000);
    await phone.open();
    await advance(60000);
    assert.deepStrictEqual([phone.rounds(), roundsIn(cloud.text)], [1, 3], "and the copy in the cloud is untouched");
    assert.deepStrictEqual([phone.auth.state().linkRequired, phone.auth.state().error], [true, ""]);
  },

  async "bringing the copy fails: it is tried again, and the choice comes back"() {
    const cloud = makeICloud();
    const old = makePhone(cloud);
    await old.open();
    old.play(1);
    await old.auth.useICloud();
    const fresh = makePhone(cloud);
    await fresh.open();
    let reads = 0;
    fresh.beforeRead = () => { reads += 1; fresh.waiting = reads === 2; };
    assert.strictEqual((await fresh.auth.useICloud()).error, "icloud-waiting");
    fresh.tell({ type: "changed" });
    await settle();
    assert.deepStrictEqual([fresh.auth.state().status, fresh.rounds()], ["signed_in", 1]);

    const full = makePhone(cloud);
    await full.open();
    full.play(5);
    ["B", "C", "D"].forEach((name) => full.profile.create({ name }));
    await full.auth.useICloud();
    assert.strictEqual((await full.auth.importFromDrive()).error, "import-failed");
    await full.auth.syncNow();
    assert.deepStrictEqual([full.auth.state().status, full.auth.state().linkRequired], ["signed_in", true], "the choice is offered again");
  },

  async "iCloud, Google and iCloud again while the first look is still running: it does not get stuck"() {
    const cloud = makeICloud();
    const drive = makeDrive();
    const phone = makePhone(cloud, { drive });
    await phone.open();
    phone.play(1);
    phone.waiting = true;
    await phone.auth.useICloud();
    let free = null;
    phone.hold = new Promise((resolve) => { free = resolve; });
    await phone.open(); // the first look goes on by itself after a restart
    phone.hold = null;
    phone.waiting = false;
    await phone.auth.signIn();
    const back = phone.auth.useICloud();
    await settle();
    free();
    const result = await back;
    assert.ok(result.ok, JSON.stringify(result));
    assert.strictEqual(phone.auth.state().status, "signed_in");
  },

  async "a Google sign-in that does not finish leaves no session saved on the phone"() {
    const drive = makeDrive();
    const phone = makePhone(null, { drive, noICloud: true });
    await phone.open();
    drive.online = false;
    assert.strictEqual((await phone.auth.signIn()).error, "network");
    await settle();
    assert.strictEqual(phone.google.session, null);
  },

  async "deleting all data stops the sync and leaves the choice made"() {
    const cloud = makeICloud();
    const phone = makePhone(cloud);
    await phone.open();
    phone.play(1);
    await phone.auth.useICloud();
    phone.profile.wipe("all");
    phone.map.clear();
    await phone.auth.signOut();
    phone.profile.ensureActive();
    await advance(60000);
    await phone.open();
    assert.ok(phone.map.has(KEY) && !phone.bus.seen.includes("auth:restore"));
    assert.deepStrictEqual([phone.rounds(), roundsIn(cloud.text)], [0, 1]);
  },

  async "a card taken out of the notebook stays out, on this phone and on the other; a new mistake brings it back"() {
    for (const kind of ["icloud", "google"]) {
      const cloud = makeICloud();
      const drive = kind === "google" ? makeDrive() : null;
      const options = drive ? { noICloud: true, drive } : {};
      const a = makePhone(cloud, options);
      const b = makePhone(cloud, options);
      const cards = (phone) => phone.profile.notebook.list().length;
      const join = async (phone) => {
        if (!drive) return phone.auth.useICloud();
        await phone.auth.signIn();
        return cards(phone) ? phone.auth.linkProfile(phone.profile.active().id) : phone.auth.importFromDrive();
      };
      await a.open();
      a.play(1, 20);
      a.play(2, 20);
      await join(a);
      await b.open();
      await join(b);
      assert.deepStrictEqual([cards(a), cards(b)], [2, 2], kind);
      a.profile.notebook.remove(a.profile.notebook.list()[0].id);
      await advance(120000);
      await b.auth.syncNow();
      await a.auth.syncNow();
      assert.deepStrictEqual([cards(a), cards(b)], [1, 1], kind);
      a.play(1, 20, "again");
      a.play(2, 20, "again");
      await advance(120000);
      await b.auth.syncNow();
      assert.deepStrictEqual([cards(a), cards(b)], [2, 2], kind);
    }
  },

  async "a clock that was ahead: once corrected, everything is saved, and the next change does not wait for days"() {
    for (const whileAhead of [false, true]) {
      const cloud = makeICloud();
      const phone = makePhone(cloud);
      await phone.open();
      phone.play(1);
      await phone.auth.useICloud();
      clock.now += 5 * 86400000;
      for (let n = 2; n < 7; n += 1) phone.play(n);
      if (whileAhead) await advance(60000);
      clock.now -= 5 * 86400000;
      phone.play(7);
      await advance(120000);
      assert.deepStrictEqual([phone.rounds(), roundsIn(cloud.text), phone.auth.state().status], [7, 7, "signed_in"]);
      const now = clock.now;
      assert.ok(JSON.parse(cloud.text).profiles[0].data.rounds.every((round) => round.ts <= now));
      const other = makePhone(cloud);
      await other.open();
      await other.auth.useICloud();
      assert.strictEqual(other.rounds(), 7);
    }
  },

  async "a clock that is behind: it says so and leaves the cloud as it is, until the date is right"() {
    const cloud = makeICloud();
    const a = makePhone(cloud);
    const b = makePhone(cloud);
    await a.open();
    a.play(1);
    await a.auth.useICloud();
    await b.open();
    await b.auth.useICloud();
    b.goOffline();
    clock.now += 5 * 86400000;
    for (let n = 2; n < 6; n += 1) a.play(n);
    await advance(6000);
    const good = cloud.text;
    clock.now -= 5 * 86400000;
    b.goOnline();
    b.play(9);
    await advance(6000);
    assert.deepStrictEqual([b.auth.state().status, b.auth.state().error, b.rounds()], ["error", "clock", 2]);
    assert.strictEqual(cloud.text, good, "nothing was written");
    clock.now += 5 * 86400000;
    assert.ok((await b.auth.syncNow()).ok);
    assert.deepStrictEqual([b.rounds(), roundsIn(cloud.text)], [6, 6]);
  },
};

(async () => {
  for (const [name, run] of Object.entries(tests)) {
    clock.timers.clear();
    try {
      await run();
    } catch (error) {
      console.error(`FAIL  ${name}`);
      throw error;
    }
  }
  console.log(`cloud.test.js: ${Object.keys(tests).length} tests passed`);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
