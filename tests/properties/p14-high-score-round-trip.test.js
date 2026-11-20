"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const { ScoreStore } = require("../../src/storage.js");

function fakeStorage() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { data.set(k, String(v)); },
  };
}

// Feature: flappy-kiro, Property 14: High score storage round trip
// **Validates: Requirements 7.4**
test("Feature: flappy-kiro, Property 14: High score storage round trip", () => {
  fc.assert(
    fc.property(fc.integer({ min: 0, max: cfg.score.highMax }), (h) => {
      const storage = fakeStorage();
      const writer = new ScoreStore(cfg, () => storage);
      writer.save(h);
      const reader = new ScoreStore(cfg, () => storage);
      assert.strictEqual(reader.load(), h);
      assert.strictEqual(reader.get(), h);
    }),
    { numRuns: 200 }
  );
});
