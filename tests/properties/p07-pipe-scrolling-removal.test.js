"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const { createPipePool, acquire, at } = require("../../src/pool.js");
const { scroll, cull } = require("../../src/pipes.js");

// Feature: flappy-kiro, Property 7: Pipe scrolling and removal
// **Validates: Requirements 4.1, 4.6**
test("Feature: flappy-kiro, Property 7: Pipe scrolling and removal", () => {
  fc.assert(
    fc.property(
      // Pipes are kept ordered by x (oldest first), as spawning guarantees.
      fc
        .array(fc.double({ min: -200, max: 600, noNaN: true }), { maxLength: cfg.perf.pipePool.capacity })
        .map((xs) => xs.slice().sort((a, b) => a - b)),
      fc.integer({ min: 0, max: cfg.perf.pipePool.capacity * 2 }),
      fc.double({ min: 0, max: cfg.physics.maxDt, noNaN: true }),
      (xs, preAdvance, dt) => {
        const pool = createPipePool(cfg);
        pool.head = preAdvance % pool.capacity; // exercise ring wrap-around
        const slots = [];
        for (const x of xs) {
          const slot = acquire(pool);
          slot.x = x;
          slots.push(slot);
        }

        scroll(cfg, pool, dt);
        cull(cfg, pool);

        const expectedShift = cfg.pipes.speed * dt;
        const survivors = slots.filter((s, i) => xs[i] - expectedShift + cfg.pipes.width >= 0);
        assert.strictEqual(pool.count, survivors.length);

        for (let i = 0; i < pool.count; i++) {
          const p = at(pool, i);
          assert.strictEqual(p, survivors[i]);
          assert.ok(p.live);
          const orig = xs[slots.indexOf(p)];
          // Moved left by 120*dt, within a 1 px/s speed tolerance.
          assert.ok(Math.abs(orig - p.x - expectedShift) <= 1 * dt + 1e-9);
          assert.ok(p.x + cfg.pipes.width >= 0);
        }
      }
    ),
    { numRuns: 200 }
  );
});
