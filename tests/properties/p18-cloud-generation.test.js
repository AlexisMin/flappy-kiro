"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const clouds = require("../../src/clouds.js");

// Feature: flappy-kiro, Property 18: Cloud generation invariants
// **Validates: Requirements 9.2, 9.11, 9.12, 9.13**
test("Feature: flappy-kiro, Property 18: Cloud generation invariants", () => {
  const rngArb = fc.array(fc.double({ min: 0, max: 0.9999999, noNaN: true }), { minLength: 1, maxLength: 64 });

  fc.assert(
    fc.property(rngArb, fc.boolean(), (values, twice) => {
      let k = 0;
      const rng = () => values[k++ % values.length];
      const set = clouds.createCloudSet(cfg);
      clouds.resetClouds(cfg, set, rng);
      if (twice) clouds.resetClouds(cfg, set, rng);

      const c = cfg.clouds;
      assert.ok(set.count >= 3 && set.count <= 6, "count in [3,6]: " + set.count);
      const live = set.items.slice(0, set.count);
      for (const cl of live) {
        assert.ok(cl.opacity >= 0.4 && cl.opacity <= 0.8, "opacity " + cl.opacity);
        assert.ok(cl.speed >= c.speedMin && cl.speed <= c.speedMax, "speed " + cl.speed);
        assert.ok(cl.speed >= 10 && cl.speed <= 60 && cl.speed < cfg.pipes.speed);
        assert.ok(cl.y >= 0, "top inside canvas");
        assert.ok(cl.y + cl.h <= cfg.canvas.groundTop + 1e-9, "bottom above ground bar");
      }
      assert.ok(new Set(live.map((cl) => cl.speed)).size >= 2, "at least two distinct speeds");
      for (const a of live) {
        for (const b of live) {
          if (a.w > b.w) assert.ok(a.speed <= b.speed, "wider cloud must not be faster");
        }
      }
    }),
    { numRuns: 200 }
  );
});
