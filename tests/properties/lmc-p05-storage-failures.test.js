"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const { CoinStore, LanguageStore, ScoreStore } = require("../../src/storage.js");
const { chooseLanguage } = require("../../src/i18n.js");

function boom() {
  throw new Error("storage blocked");
}
const failing = [
  () => boom(), // provider access throws
  () => ({ getItem: boom, setItem: boom }), // reads and writes throw
  () => ({ getItem: () => null, setItem: boom }), // only writes throw
  () => ({ getItem: boom, setItem() {} }), // only reads throw
];
const providerArb = fc.constantFrom(...failing.keys());
const browserArb = fc.array(fc.constantFrom("en-US", "my", "zh-CN", "th", "hi-IN", "fr", "", "XX"), { maxLength: 4 });
const langArb = fc.constantFrom(...cfg.i18n.languages);
const coinArb = fc.integer({ min: 0, max: cfg.coins.totalMax });
const invalidNumArb = fc.constantFrom("abc", "-5", "1.5", "1e3", "", " ", "NaN", "999999999999", "0x10", "--1");
const invalidLangArb = fc.constantFrom("xx", "EN", "en ", "", "english", "null", "0");

function spyProvider(value) {
  const calls = { set: 0 };
  return {
    calls,
    provider: () => ({
      getItem: () => value,
      setItem: () => {
        calls.set += 1;
      },
    }),
  };
}

// Feature: language-menu-coins, Property 5: Storage failures never lose in-memory state or raise errors
// **Validates: Requirements 2.7, 2.8, 8.2, 8.7, 11.7**
test("Feature: language-menu-coins, Property 5: Storage failures never lose in-memory state or raise errors", () => {
  fc.assert(
    fc.property(providerArb, langArb, coinArb, browserArb, (pi, lang, coins, browser) => {
      const provider = failing[pi];
      const ls = new LanguageStore(cfg, provider);
      const cs = new CoinStore(cfg, provider);
      const ss = new ScoreStore(cfg, provider);

      // load on a throwing read: Property 3 result with no stored value, or 0
      const reads = pi === 0 || pi === 1 || pi === 3;
      if (reads) {
        assert.strictEqual(ls.load(browser), chooseLanguage(cfg, null, browser));
        assert.strictEqual(cs.load(), 0);
        assert.strictEqual(ss.load(), 0);
      }

      // select/save keep the value in memory without throwing
      ls.select(lang);
      cs.save(coins);
      ss.save(coins);
      assert.strictEqual(ls.get(), lang);
      assert.strictEqual(cs.get(), coins);
      assert.strictEqual(ss.get(), coins);

      // a later failing load never discards the in-memory value (coins/score)
      if (reads) {
        assert.strictEqual(cs.load(), coins);
        assert.strictEqual(ss.load(), coins);
      }
    }),
    { numRuns: 200 }
  );
});

test("Feature: language-menu-coins, Property 5: Storage failures never lose in-memory state or raise errors (invalid stored values are never rewritten at load)", () => {
  fc.assert(
    fc.property(fc.oneof(invalidNumArb, invalidLangArb), browserArb, (bad, browser) => {
      const a = spyProvider(bad);
      new LanguageStore(cfg, a.provider).load(browser);
      new CoinStore(cfg, a.provider).load();
      new ScoreStore(cfg, a.provider).load();
      assert.strictEqual(a.calls.set, 0);
      const b = spyProvider(null);
      const c = new CoinStore(cfg, b.provider);
      assert.strictEqual(c.load(), 0);
      assert.strictEqual(b.calls.set, 0);
    }),
    { numRuns: 200 }
  );
});
