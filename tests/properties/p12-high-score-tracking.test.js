"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const { updateHigh } = require("../../src/score.js");

// Feature: flappy-kiro, Property 12: High score tracks the maximum
// **Validates: Requirements 7.2**
test("Feature: flappy-kiro, Property 12: High score tracks the maximum", () => {
  const max = cfg.score.highMax;
  const valArb = fc.integer({ min: 0, max });

  fc.assert(
    fc.property(valArb, valArb, (score, high) => {
      const result = updateHigh(cfg, score, high);
      assert.strictEqual(result, Math.max(score, high));
      assert.ok(result >= score);
      assert.ok(result >= high);
    }),
    { numRuns: 200 }
  );

  // Sequence of steps: high never decreases and always >= current score.
  fc.assert(
    fc.property(fc.array(valArb, { minLength: 1, maxLength: 50 }), (scores) => {
      let high = 0;
      let best = 0;
      for (const s of scores) {
        const prev = high;
        high = updateHigh(cfg, s, high);
        best = Math.max(best, s);
        assert.ok(high >= s);
        assert.ok(high >= prev);
        assert.strictEqual(high, best);
      }
    }),
    { numRuns: 200 }
  );

  // Values above the cap are clamped to highMax.
  fc.assert(
    fc.property(fc.integer({ min: max, max: max * 10 }), valArb, (score, high) => {
      assert.strictEqual(updateHigh(cfg, score, high), max);
    }),
    { numRuns: 100 }
  );
});
