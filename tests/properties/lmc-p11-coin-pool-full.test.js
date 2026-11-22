"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { createConfig } = require("../../src/config.js");
const coins = require("../../src/coins.js");

const base = createConfig();

function makeRng(values) {
  let i = 0;
  return () => values[i++ % values.length];
}

// Feature: language-menu-coins, Property 11: Full coin pool skips spawning
// **Validates: Requirements 6.7**
test("Feature: language-menu-coins, Property 11: Full coin pool skips spawning", () => {
  const opArb = fc.oneof(
    fc.constant({ op: "spawn" }),
    fc.record({ op: fc.constant("scroll"), dt: fc.double({ min: 0, max: 0.05, noNaN: true }) }),
    fc.record({
      op: fc.constant("collect"),
      l: fc.integer({ min: 0, max: 400 }),
      t: fc.integer({ min: 0, max: 600 }),
      w: fc.integer({ min: 1, max: 200 }),
      h: fc.integer({ min: 1, max: 200 })
    }),
    fc.constant({ op: "cull" })
  );
  fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 8 }),
      fc.array(opArb, { maxLength: 80 }),
      fc.array(fc.double({ min: 0, max: 0.999, noNaN: true }), { minLength: 1, maxLength: 10 }),
      (capacity, ops, draws) => {
        const cfg = createConfig({ coins: { poolCapacity: capacity, spawnChance: 1 } });
        const pool = coins.createCoinPool(cfg);
        const rng = makeRng(draws);
        const pipe = { x: cfg.canvas ? cfg.canvas.width : 400, gapTop: 100 };
        for (const o of ops) {
          if (o.op === "spawn") {
            const full = pool.active === capacity;
            const snapshot = pool.items.map((c) => [c.x, c.y, c.live]);
            const exhaustedBefore = pool.exhausted;
            const res = coins.spawnForPipe(cfg, pool, pipe, rng);
            if (full) {
              assert.strictEqual(res, false);
              assert.strictEqual(pool.exhausted, exhaustedBefore + 1);
              assert.deepStrictEqual(pool.items.map((c) => [c.x, c.y, c.live]), snapshot);
            }
          } else if (o.op === "scroll") {
            coins.scroll(cfg, pool, o.dt);
          } else if (o.op === "cull") {
            coins.cull(cfg, pool);
          } else {
            coins.collect(cfg, pool, { l: o.l, t: o.t, r: o.l + o.w, b: o.t + o.h });
          }
          const live = pool.items.filter((c) => c.live).length;
          assert.ok(live <= capacity);
          assert.strictEqual(live, pool.active);
        }
      }
    ),
    { numRuns: 200 }
  );
});
