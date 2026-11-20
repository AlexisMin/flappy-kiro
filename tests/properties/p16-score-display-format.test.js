"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const { formatScore } = require("../../src/score.js");

// Feature: flappy-kiro, Property 16: Score display format
// **Validates: Requirements 6.4, 9.7, 9.8**
test("Feature: flappy-kiro, Property 16: Score display format", () => {
  const max = Math.max(cfg.score.highMax, 1000000);
  const arb = fc.oneof(fc.nat(max), fc.integer({ min: 1000, max: 99999999 }));
  fc.assert(
    fc.property(arb, arb, (score, high) => {
      const out = formatScore(score, high);
      assert.strictEqual(out, "Score: " + String(score) + " | High: " + String(high));
      assert.match(out, /^Score: (0|[1-9]\d*) \| High: (0|[1-9]\d*)$/);
      assert.ok(!out.includes(","));
    }),
    { numRuns: 200 }
  );
});
