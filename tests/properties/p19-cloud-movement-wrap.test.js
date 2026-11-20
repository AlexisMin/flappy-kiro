"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const { createCloudSet, resetClouds, updateClouds } = require("../../src/clouds.js");

// Feature: flappy-kiro, Property 19: Cloud movement and wrap
// **Validates: Requirements 9.14, 9.16**
test("Feature: flappy-kiro, Property 19: Cloud movement and wrap", () => {
  fc.assert(
    fc.property(
      fc.array(fc.double({ min: 0, max: 1, noNaN: true, maxExcluded: true }), { minLength: 200, maxLength: 200 }),
      fc.array(fc.double({ min: -300, max: 1300, noNaN: true }), { minLength: 20, maxLength: 20 }),
      fc.double({ min: 0, max: 0.05, noNaN: true }),
      (rolls, xs, dt) => {
        let k = 0;
        const rng = () => rolls[k++ % rolls.length];
        const set = createCloudSet(cfg);
        resetClouds(cfg, set, rng);
        for (let i = 0; i < set.count; i++) set.items[i].x = xs[i % xs.length];

        const before = [];
        for (let i = 0; i < set.count; i++) before.push({ ...set.items[i] });
        updateClouds(cfg, set, dt);

        for (let i = 0; i < set.count; i++) {
          const b = before[i];
          const a = set.items[i];
          const moved = b.x - b.speed * dt;
          if (moved + b.w < 0) {
            assert.strictEqual(a.x, cfg.canvas.width);
          } else {
            assert.strictEqual(a.x, moved);
          }
          assert.strictEqual(a.speed, b.speed);
          assert.strictEqual(a.w, b.w);
          assert.strictEqual(a.opacity, b.opacity);
          assert.strictEqual(a.y, b.y);
        }
      }
    ),
    { numRuns: 200 }
  );
});
