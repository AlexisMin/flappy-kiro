"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const { createPipePool, acquire, releaseOldest, resetPool, at } = require("../../src/pool.js");
const { spawnPipe } = require("../../src/pipes.js");

// Feature: flappy-kiro, Property 22: Released pipes are fully reset
// **Validates: Requirements 4.2, 6.2**
test("Feature: flappy-kiro, Property 22: Released pipes are fully reset", () => {
  const valArb = fc.double({ min: -1e6, max: 1e6, noNaN: true });

  fc.assert(
    fc.property(
      fc.array(fc.tuple(valArb, valArb, fc.boolean()), { minLength: 1, maxLength: cfg.perf.pipePool.capacity }),
      fc.integer({ min: 0, max: cfg.perf.pipePool.capacity * 2 }),
      fc.double({ min: 0, max: 1, noNaN: true, maxExcluded: true }),
      (pipes, preAdvance, r) => {
        const pool = createPipePool(cfg);
        // Rotate the ring so slots are reused from different positions.
        for (let i = 0; i < preAdvance; i++) {
          assert.ok(acquire(pool));
          releaseOldest(pool);
        }
        const used = [];
        for (const [x, gapTop, passed] of pipes) {
          const slot = acquire(pool);
          slot.x = x;
          slot.gapTop = gapTop;
          slot.passed = passed;
          used.push(slot);
        }
        for (const slot of used) {
          assert.strictEqual(slot.live, true);
          releaseOldest(pool);
          assert.strictEqual(slot.x, 0);
          assert.strictEqual(slot.gapTop, 0);
          assert.strictEqual(slot.passed, false);
          assert.strictEqual(slot.live, false);
        }
        assert.strictEqual(pool.count, 0);

        // Re-acquired slots are spawned fresh regardless of earlier use.
        for (const [x, gapTop, passed] of pipes) {
          const slot = acquire(pool);
          slot.x = x;
          slot.gapTop = gapTop;
          slot.passed = passed;
        }
        resetPool(pool);
        for (const slot of pool.items) {
          assert.deepStrictEqual(
            { x: slot.x, gapTop: slot.gapTop, passed: slot.passed, live: slot.live },
            { x: 0, gapTop: 0, passed: false, live: false }
          );
        }
        for (let i = 0; i < pipes.length; i++) {
          assert.strictEqual(spawnPipe(cfg, pool, () => r), true);
        }
        for (let i = 0; i < pool.count; i++) {
          const p = at(pool, i);
          assert.strictEqual(p.x, cfg.canvas.width);
          assert.strictEqual(p.passed, false);
          assert.strictEqual(p.live, true);
        }
      }
    ),
    { numRuns: 200 }
  );
});
