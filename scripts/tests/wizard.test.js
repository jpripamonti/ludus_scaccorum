// The last step of the own-games wizard: how many positions and how much time, as one row of options each, with the
// number field folded behind "Other".
"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { repoRoot } = require("./_load.js");

const source = fs.readFileSync(path.join(repoRoot, "app.js"), "utf8");
const html = fs.readFileSync(path.join(repoRoot, "index.html"), "utf8");

// The functions under test, taken from app.js by name.
function pick(name) {
  const start = source.indexOf(`\nfunction ${name}(`);
  assert.ok(start >= 0, `app.js has ${name}`);
  return source.slice(start, source.indexOf("\n}\n", start) + 3);
}

function fakeEl(attributes = {}) {
  const classes = new Set();
  return {
    getAttribute: (key) => (key in attributes ? attributes[key] : null),
    setAttribute: (key, value) => { attributes[key] = String(value); },
    classList: { toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)), contains: (name) => classes.has(name) },
  };
}

const context = vm.createContext({});
vm.runInContext(["setRadioGroupTabIndex", "selectWizardChoice", "formatTurnTime"].map(pick).join("\n"), context);

// ---------- One option is marked, and the field shows only with "Other" ----------
{
  const group = ["5", "10", "20", "custom"].map((size) => fakeEl({ "data-size": size }));
  const field = fakeEl();
  const marked = () => group.filter((el) => el.getAttribute("aria-checked") === "true").map((el) => el.getAttribute("data-size"));
  const choose = (value, custom) => context.selectWizardChoice(group, "data-size", value, custom, field);

  choose(10, false);
  assert.deepStrictEqual(marked(), ["10"]);
  assert.strictEqual(field.classList.contains("hidden"), true, "a usual number needs no field");
  assert.deepStrictEqual(group.map((el) => el.getAttribute("tabindex")), ["-1", "0", "-1", "-1"], "one Tab stop, on the marked option");

  choose(10, true);
  assert.deepStrictEqual(marked(), ["custom"], "'Other' stays marked while its field holds a usual number");
  assert.strictEqual(field.classList.contains("hidden"), false);

  choose(37, false);
  assert.deepStrictEqual(marked(), ["custom"], "a number with no option of its own is 'Other'");
  assert.strictEqual(field.classList.contains("hidden"), false, "and it can be read in the field");
}

// ---------- Times are written the way Settings writes them ----------
assert.strictEqual(context.formatTurnTime(90), "1:30");
assert.strictEqual(context.formatTurnTime(180), "3\u00a0min");
assert.strictEqual(context.formatTurnTime(45), "0:45");

// ---------- The markup ----------
assert.deepStrictEqual([...html.matchAll(/data-size="(\w+)"/g)].map((m) => m[1]), ["5", "10", "20", "custom"]);
assert.deepStrictEqual([...html.matchAll(/data-seconds="(\w+)"/g)].map((m) => m[1]), ["90", "180", "360", "0", "custom"]);
for (const [text, key] of [["Tiempo por posición", "es"], ["Time per position", "en"]]) {
  assert.ok(source.includes(`"game.summaryRoundTime": "${text}"`), `${key}: one name for the time`);
}

console.log("wizard.test.js: ok");
