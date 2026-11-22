"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { displayNumber } = require("../../src/score.js");

// Feature: language-menu-coins, Property 8: Displayed numbers are Western digit integers
// **Validates: Requirements 9.7, 9.8**
test("Feature: language-menu-coins, Property 8: Displayed numbers are Western digit integers", () => {
  const arb = fc.oneof(
    fc.integer(),
    fc.nat(),
    fc.maxSafeInteger(),
    fc.double({ noNaN: false }),
    fc.constantFrom(NaN, Infinity, -Infinity, -0, 0, Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER + 1, -1, 0.5),
    fc.string(),
    fc.constantFrom(null, undefined, true, {}, [], "12", "٣")
  );
  fc.assert(
    fc.property(arb, (v) => {
      const out = displayNumber(v);
      assert.match(out, /^[0-9]+$/);
      if (typeof v === "number" && Number.isSafeInteger(v) && v >= 0) {
        assert.strictEqual(out, String(v));
      } else {
        assert.strictEqual(out, "0");
      }
    }),
    { numRuns: 300 }
  );
});
