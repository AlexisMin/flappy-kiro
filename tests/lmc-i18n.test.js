"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { CONFIG: cfg } = require("../src/config.js");
const i18n = require("../src/i18n.js");

test("fontFor(my, score) equals the legacy cfg.fonts.score (Req 11.8)", () => {
  assert.equal(i18n.fontFor(cfg, "my", "score"), cfg.fonts.score);
});

test("fontFor omits empty weight and honours explicit size; unknown lang uses fallback family", () => {
  assert.equal(i18n.fontFor(cfg, "en", "body"), "16px " + cfg.i18n.families.en);
  assert.equal(i18n.fontFor(cfg, "th", "heading", 30), "bold 30px " + cfg.i18n.families.th);
  assert.equal(i18n.fontFor(cfg, "xx", "body"), "16px " + cfg.i18n.families.en);
});

test("nativeName returns each script's own name (Req 1.8)", () => {
  assert.equal(i18n.nativeName(cfg, "my"), "မြန်မာ");
  assert.equal(i18n.nativeName(cfg, "en"), "English");
  assert.equal(i18n.nativeName(cfg, "zh"), "中文");
  assert.equal(i18n.nativeName(cfg, "th"), "ไทย");
  assert.equal(i18n.nativeName(cfg, "hi"), "हिन्दी");
});

test("chooseLanguage examples (Req 2.4, 2.5)", () => {
  assert.equal(i18n.chooseLanguage(cfg, null, ["zh-CN"]), "zh");
  assert.equal(i18n.chooseLanguage(cfg, null, ["th-TH"]), "th");
  assert.equal(i18n.chooseLanguage(cfg, null, ["fr", "hi-IN"]), "hi");
  assert.equal(i18n.chooseLanguage(cfg, null, ["fr"]), cfg.i18n.fallback);
  assert.equal(i18n.chooseLanguage(cfg, null, []), cfg.i18n.fallback);
  assert.equal(i18n.chooseLanguage(cfg, null, null), cfg.i18n.fallback);
  assert.equal(i18n.chooseLanguage(cfg, "my", ["th-TH"]), "my");
  assert.equal(i18n.chooseLanguage(cfg, "bogus", ["th-TH"]), "th");
});

test("isLanguage is exact and case-sensitive", () => {
  assert.equal(i18n.isLanguage(cfg, "zh"), true);
  assert.equal(i18n.isLanguage(cfg, "ZH"), false);
  assert.equal(i18n.isLanguage(cfg, null), false);
});
