"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const { rotationDeg } = require("../../src/physics.js");

const up = cfg.ghost.tiltUpMaxDeg;
const down = cfg.ghost.tiltDownMaxDeg;

// Feature: flappy-kiro, Property 4: Rotation mapping
// **Validates: Requirements 3.6**
test("Feature: flappy-kiro, Property 4: Rotation mapping", () => {
  const vyArb = fc.double({ min: -5000, max: 5000, noNaN: true });

  fc.assert(
    fc.property(vyArb, vyArb, (a, b) => {
      const ra = rotationDeg(cfg, a);
      assert.ok(ra >= -up && ra <= down, `range: ${ra}`);
      if (a < 0) assert.ok(ra < 0 || Math.abs(a) < 1e-12, `negative: ${ra}`);
      if (a > 0) assert.ok(ra > 0 || a < 1e-12, `positive: ${ra}`);

      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      assert.ok(rotationDeg(cfg, lo) <= rotationDeg(cfg, hi), "monotonic");
    }),
    { numRuns: 200 }
  );

  assert.strictEqual(rotationDeg(cfg, 0), 0);
  assert.strictEqual(rotationDeg(cfg, -1e6), -up);
  assert.strictEqual(rotationDeg(cfg, 1e6), down);
});
