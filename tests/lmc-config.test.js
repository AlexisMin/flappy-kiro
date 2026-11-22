"use strict";

const test = require("node:test");
const assert = require("node:assert");
const { createConfig, CONFIG } = require("../src/config.js");

const KEYS = [
  "readyPrompt", "gameOverTitle", "restartPrompt", "scoreLabel", "highLabel",
  "coinLabel", "coinTotalLabel", "menuPlay", "menuInstructions", "menuQuit", "goodbye",
  "instructionsTitle", "instructionsBack",
  "instrFlap", "instrScore", "instrCrash", "instrCoins", "instrMenu"
];

function assertDeepFrozen(obj, path) {
  assert.ok(Object.isFrozen(obj), path + " must be frozen");
  for (const k of Object.keys(obj)) {
    const v = obj[k];
    if (v !== null && typeof v === "object") {
      assertDeepFrozen(v, path + "." + k);
    }
  }
}

test("default config is valid and frozen at every depth", () => {
  const cfg = createConfig();
  assertDeepFrozen(cfg, "config");
  assertDeepFrozen(CONFIG, "CONFIG");
  assert.ok(Object.isFrozen(cfg.i18n.table.my));
  assert.ok(Object.isFrozen(cfg.ui.layout.rects.play));
  assert.ok(Object.isFrozen(cfg.ui.layout.order.Menu));
  assert.ok(Object.isFrozen(cfg.ui.layout.listOrder));
  assert.throws(() => {
    cfg.i18n.table.en.menuPlay = "x";
  }, TypeError);
});

test("five languages with complete translation tables", () => {
  const { i18n } = createConfig();
  assert.deepStrictEqual([...i18n.languages].sort(), ["en", "hi", "my", "th", "zh"]);
  for (const code of i18n.languages) {
    for (const k of KEYS) {
      const v = i18n.table[code][k];
      assert.ok(typeof v === "string" && v.length > 0, code + "." + k + " missing");
    }
    assert.ok(i18n.nativeNames[code].length > 0);
    assert.ok(i18n.families[code].length > 0);
  }
  assert.ok(i18n.languages.includes(i18n.fallback));
});

test("Burmese table keeps the legacy cfg.texts values", () => {
  const cfg = createConfig();
  for (const k of Object.keys(cfg.texts)) {
    assert.strictEqual(cfg.i18n.table.my[k], cfg.texts[k], k);
  }
});

test("font family stacks name Myanmar, CJK, Thai and Devanagari fonts", () => {
  const { families } = createConfig().i18n;
  assert.match(families.my, /Myanmar/);
  assert.match(families.zh, /CJK|YaHei|PingFang/);
  assert.match(families.zh, /CJK/);
  assert.match(families.th, /Thai/);
  assert.match(families.hi, /Devanagari/);
});

test("storage keys are distinct and the high-score key is unchanged", () => {
  const cfg = createConfig();
  const keys = [cfg.score.storageKey, cfg.coins.storageKey, cfg.i18n.storageKey];
  assert.strictEqual(new Set(keys).size, 3);
  assert.strictEqual(cfg.score.storageKey, "flappyKiro.high");
});

test("invalid overrides throw and name the constant", () => {
  const cases = [
    [{ coins: { radius: "10" } }, /coins\.radius/],
    [{ coins: { spawnChance: NaN } }, /coins\.spawnChance/],
    [{ coins: { spawnChance: 1.5 } }, /coins\.spawnChance/],
    [{ coins: { storageKey: "" } }, /coins\.storageKey/],
    [{ i18n: { storageKey: "" } }, /i18n\.storageKey/],
    [{ score: { storageKey: "flappyKiro.coins" } }, /storageKey/],
    [{ i18n: { translations: { en: { menuPlay: "" } } } }, /i18n\.table\.en\.menuPlay/],
    [{ ui: { button: { width: 500 } } }, /ui\.layout\.rects\.play/]
  ];
  for (const [overrides, re] of cases) {
    assert.throws(() => createConfig(overrides), re, JSON.stringify(overrides));
  }
});
