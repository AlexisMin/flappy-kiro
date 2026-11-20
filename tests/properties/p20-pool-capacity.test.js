"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const pool = require("../../src/pool.js");
const pipes = require("../../src/pipes.js");

// Feature: flappy-kiro, Property 20: Pool capacity is never exceeded
// **Validates: Requirements 4.3, 4.6**
test("Feature: flappy-kiro, Property 20: Pool capacity is never exceeded", () => {
  // Part 1: raw pool operations on pools of any capacity.
  const opsArb = fc.array(fc.constantFrom("acquire", "release", "reset"), { maxLength: 100 });
  fc.assert(
    fc.property(fc.integer({ min: 1, max: 20 }), opsArb, (capacity, ops) => {
      const p = pool.createPipePool({ perf: { pipePool: { capacity: capacity } } });
      for (const op of ops) {
        if (op === "acquire") {
          const before = p.count;
          const slot = pool.acquire(p);
          if (before === capacity) {
            assert.strictEqual(slot, null);
            assert.strictEqual(p.count, before);
          } else {
            assert.notStrictEqual(slot, null);
            assert.strictEqual(p.count, before + 1);
          }
        } else if (op === "release") {
          pool.releaseOldest(p);
        } else {
          pool.resetPool(p);
          assert.strictEqual(p.count, 0);
        }
        assert.ok(p.count >= 0 && p.count <= capacity, `count ${p.count}`);
      }
    }),
    { numRuns: 200 }
  );

  // Part 2: Playing frames with the real config never exhaust the pool.
  const dtArb = fc.double({ min: 0, max: cfg.physics.maxDt, noNaN: true });
  fc.assert(
    fc.property(
      fc.array(dtArb, { minLength: 1, maxLength: 600 }),
      fc.integer({ min: 1, max: 2 ** 31 - 1 }),
      (dts, seed) => {
        const p = pool.createPipePool(cfg);
        let s = seed;
        const rng = () => {
          s = (s * 1664525 + 1013904223) % 4294967296;
          return s / 4294967296;
        };
        for (const dt of dts) {
          pipes.scroll(cfg, p, dt);
          pipes.cull(cfg, p);
          pipes.maybeSpawn(cfg, p, rng);
          assert.ok(p.count >= 0 && p.count <= cfg.perf.pipePool.capacity, `count ${p.count}`);
          assert.strictEqual(p.exhausted, 0);
        }
      }
    ),
    { numRuns: 200 }
  );
});
