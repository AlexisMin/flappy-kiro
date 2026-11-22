"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const { CoinStore } = require("../../src/storage.js");

function fakeStorage() {
  const data = new Map();
  return {
    data,
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { data.set(k, String(v)); },
  };
}

// Feature: language-menu-coins, Property 7: Coin total round trip
// **Validates: Requirements 8.3, 8.6**
test("Feature: language-menu-coins, Property 7: Coin total round trip", () => {
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 999999999 }), (total) => {
      const storage = fakeStorage();
      const writer = new CoinStore(cfg, () => storage);
      writer.save(total);
      assert.strictEqual(storage.data.get(cfg.coins.storageKey), String(total));
      const reader = new CoinStore(cfg, () => storage);
      assert.strictEqual(reader.load(), total);
      assert.strictEqual(reader.get(), total);
    }),
    { numRuns: 200 }
  );
});
