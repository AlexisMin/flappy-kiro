"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { createConfig } = require("../../src/config.js");
const { createWorld, resetWorld, handleInput, step } = require("../../src/world.js");

const cfg = createConfig({ coins: { spawnChance: 1 } });

function seeded(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function assertFresh(world, high, total) {
  assert.strictEqual(world.state, "Ready");
  assert.strictEqual(world.coins.active, 0);
  for (const c of world.coins.items) assert.strictEqual(c.live, false);
  assert.strictEqual(world.coinCount, 0);
  assert.strictEqual(world.score, 0);
  assert.strictEqual(world.pipes.count, 0);
  for (const p of world.pipes.items) assert.strictEqual(p.live, false);
  assert.strictEqual(world.ghost.x, cfg.ghost.startX);
  assert.strictEqual(world.ghost.y, cfg.ghost.startY);
  assert.strictEqual(world.ghost.vy, 0);
  assert.strictEqual(world.high, high);
  assert.strictEqual(world.coinTotal, total);
}

// Feature: language-menu-coins, Property 16: Resetting the world
// **Validates: Requirements 3.6, 6.8, 7.6**
test("Feature: language-menu-coins, Property 16: Resetting the world", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 0xffffffff }),
      fc.integer({ min: 0, max: 0xffffffff }),
      fc.integer({ min: 0, max: cfg.score.highMax }),
      fc.integer({ min: 0, max: cfg.coins.totalMax }),
      fc.array(fc.tuple(fc.double({ min: 0, max: 0.1, noNaN: true }), fc.boolean()), { maxLength: 300 }),
      (worldSeed, resetSeed, high, total, steps) => {
        const world = createWorld(cfg, seeded(worldSeed), high, total);
        const rng = seeded(worldSeed ^ 0x9e3779b9);
        const coinRng = seeded(worldSeed ^ 0x1234567);
        let now = 1000;
        handleInput(cfg, world, now, rng, coinRng);
        for (const [dt, flap] of steps) {
          now += dt * 1000;
          if (world.state === "Playing" && flap) handleInput(cfg, world, now, rng, coinRng);
          step(cfg, world, dt, now, rng, coinRng);
        }
        const highBefore = world.high;
        const totalBefore = world.coinTotal;

        resetWorld(cfg, world, seeded(resetSeed));
        assertFresh(world, highBefore, totalBefore);

        // Entering a Round with Play: a new world carrying High_Score and Coin_Total.
        const next = createWorld(cfg, seeded(resetSeed), highBefore, totalBefore);
        assertFresh(next, highBefore, totalBefore);
      }
    ),
    { numRuns: 100 }
  );
});
