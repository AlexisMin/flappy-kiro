"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const { parseHighScore } = require("../../src/score.js");

// Feature: flappy-kiro, Property 13: High score parsing
// **Validates: Requirements 7.1**
test("Feature: flappy-kiro, Property 13: High score parsing", () => {
  const max = cfg.score.highMax;
  const opts = { numRuns: 200 };

  // Valid canonical integers in range parse to their value.
  fc.assert(
    fc.property(fc.integer({ min: 0, max }), (n) => {
      assert.strictEqual(parseHighScore(cfg, String(n)), n);
    }),
    opts
  );

  // Out of range (above max) returns 0.
  fc.assert(
    fc.property(fc.integer({ min: max + 1, max: Number.MAX_SAFE_INTEGER }), (n) => {
      assert.strictEqual(parseHighScore(cfg, String(n)), 0);
    }),
    opts
  );

  // Negative integers return 0.
  fc.assert(
    fc.property(fc.integer({ min: -Number.MAX_SAFE_INTEGER, max: -1 }), (n) => {
      assert.strictEqual(parseHighScore(cfg, String(n)), 0);
    }),
    opts
  );

  // Fractional strings return 0.
  fc.assert(
    fc.property(fc.nat({ max }), fc.nat({ max: 999 }), (a, b) => {
      assert.strictEqual(parseHighScore(cfg, a + "." + b), 0);
    }),
    opts
  );

  // Arbitrary strings: result equals the integer if it is a canonical in-range integer, else 0.
  fc.assert(
    fc.property(fc.oneof(fc.string(), fc.constant(null), fc.constant("")), (s) => {
      const isValid = typeof s === "string" && /^(0|[1-9][0-9]*)$/.test(s) && Number(s) <= max;
      assert.strictEqual(parseHighScore(cfg, s), isValid ? Number(s) : 0);
    }),
    opts
  );

  // Non-numeric text returns 0.
  fc.assert(
    fc.property(fc.string().filter((s) => !/[0-9]/.test(s)), (s) => {
      assert.strictEqual(parseHighScore(cfg, s), 0);
    }),
    opts
  );
  assert.strictEqual(parseHighScore(cfg, null), 0);
  assert.strictEqual(parseHighScore(cfg, ""), 0);
});
