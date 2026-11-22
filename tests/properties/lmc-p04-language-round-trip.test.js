"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const { LanguageStore } = require("../../src/storage.js");

function fakeStorage() {
  const data = new Map();
  const writes = [];
  return {
    data,
    writes,
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { writes.push([k, v]); data.set(k, String(v)); },
  };
}

// Feature: language-menu-coins, Property 4: Language round trip
// **Validates: Requirements 2.1, 2.6**
test("Feature: language-menu-coins, Property 4: Language round trip", () => {
  fc.assert(
    fc.property(
      fc.constantFrom(...cfg.i18n.languages),
      fc.array(fc.oneof(fc.constantFrom(...cfg.i18n.languages), fc.string()), { maxLength: 4 }),
      (code, browserList) => {
        const storage = fakeStorage();
        const writer = new LanguageStore(cfg, () => storage);
        writer.select(code);
        assert.deepStrictEqual(storage.writes, [[cfg.i18n.storageKey, code]]);
        assert.strictEqual(storage.data.get("flappyKiro.language"), code);
        assert.strictEqual(writer.get(), code);

        const reader = new LanguageStore(cfg, () => storage);
        assert.strictEqual(reader.load(browserList), code);
        assert.strictEqual(reader.get(), code);
        assert.strictEqual(storage.writes.length, 1, "load must not write");
      }
    ),
    { numRuns: 200 }
  );
});
