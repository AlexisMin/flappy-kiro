"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const { createWorld, step } = require("../../src/world.js");

// Feature: language-menu-coins, Property 12: Counters and coins are frozen outside Playing
// **Validates: Requirements 6.4, 7.7**
test("Feature: language-menu-coins, Property 12: Counters and coins are frozen outside Playing", () => {
  const num = (min, max) => fc.double({ min, max, noNaN: true });
  const dtArb = fc.oneof(num(-10, 10), num(0, 0.05), fc.constantFrom(0, Infinity, -Infinity, NaN));
  // Coins may sit anywhere, including on top of the ghost, so a leak would collect them.
  const coinArb = fc.record({
    x: fc.oneof(num(-100, cfg.canvas.width + 100), fc.constant(cfg.ghost.startX)),
    y: fc.oneof(num(0, cfg.canvas.height), fc.constant(cfg.ghost.startY)),
    live: fc.boolean()
  });

  fc.assert(
    fc.property(
      fc.constantFrom("Ready", "GameOver"),
      fc.array(coinArb, { maxLength: cfg.coins.poolCapacity }),
      fc.integer({ min: 0, max: 1000 }),
      fc.integer({ min: 0, max: cfg.coins.totalMax }),
      dtArb,
      num(0, 1e7),
      fc.integer({ min: 1, max: 5 }),
      fc.double({ min: 0, max: 0.999999, noNaN: true }),
      (state, coinSpecs, coinCount, coinTotal, dt, nowMs, calls, rngVal) => {
        const world = createWorld(cfg, () => 0.5, 0, coinTotal);
        world.state = state;
        if (state === "GameOver") world.gameOverAt = nowMs;
        world.coinCount = coinCount;
        coinSpecs.forEach((c, i) => {
          const slot = world.coins.items[i];
          slot.x = c.x;
          slot.y = c.y;
          slot.live = c.live;
        });
        world.coins.active = world.coins.items.filter((c) => c.live).length;
        const snapshot = structuredClone(world);

        for (let i = 0; i < calls; i++) {
          const events = step(cfg, world, dt, nowMs + i, () => 0.5, () => rngVal);
          assert.strictEqual(events.count, 0);
        }

        assert.deepStrictEqual(world.coins, snapshot.coins);
        assert.strictEqual(world.coinCount, snapshot.coinCount);
        assert.strictEqual(world.coinTotal, snapshot.coinTotal);
        assert.strictEqual(world.coins.active, snapshot.coins.active);
        assert.strictEqual(world.state, state);
      }
    ),
    { numRuns: 200 }
  );
});
