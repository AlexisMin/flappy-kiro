"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const { clampDt } = require("../../src/physics.js");

const maxDt = cfg.physics.maxDt;

// Feature: flappy-kiro, Property 1: Frame time is capped
// **Validates: Requirements 3.7**
test("Feature: flappy-kiro, Property 1: Frame time is capped", () => {
  const dtArb = fc.oneof(
    fc.double({ min: 0, max: maxDt * 2, noNaN: true }),
    fc.double({ min: 0, max: Number.MAX_VALUE, noNaN: true }),
    fc.constantFrom(0, maxDt, Infinity, Number.MAX_VALUE, Number.MIN_VALUE)
  );
  fc.assert(
    fc.property(dtArb, (dt) => {
      const out = clampDt(cfg, dt);
      assert.ok(out <= maxDt, "result must not exceed maxDt");
      assert.ok(out >= 0, "result must not be negative");
      if (dt <= maxDt) {
        assert.strictEqual(out, dt);
      }
    }),
    { numRuns: 200 }
  );
});
