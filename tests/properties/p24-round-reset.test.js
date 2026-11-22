"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const { createWorld, handleInput, step } = require("../../src/world.js");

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

function snapshot(world) {
  return {
    state: world.state,
    ghost: { ...world.ghost },
    pipes: {
      head: world.pipes.head,
      count: world.pipes.count,
      capacity: world.pipes.capacity,
      exhausted: world.pipes.exhausted,
      items: world.pipes.items.map((s) => ({ ...s }))
    },
    clouds: { count: world.clouds.count, items: world.clouds.items.slice(0, world.clouds.count).map((c) => ({ ...c })) },
    // box is collision scratch space, rewritten on every check; not round state.
    coins: {
      capacity: world.coins.capacity,
      active: world.coins.active,
      items: world.coins.items.map((c) => ({ ...c }))
    },
    coinCount: world.coinCount,
    coinTotal: world.coinTotal,
    score: world.score,
    high: world.high,
    gameOverAt: world.gameOverAt
  };
}

// Feature: flappy-kiro, Property 24: Round reset restores a fresh pooled world
// **Validates: Requirements 2.3, 6.3, 9.17**
test("Feature: flappy-kiro, Property 24: Round reset restores a fresh pooled world", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 0xffffffff }),
      fc.integer({ min: 0, max: 0xffffffff }),
      fc.integer({ min: 0, max: cfg.score.highMax }),
      fc.array(fc.tuple(fc.double({ min: 0, max: 0.2, noNaN: true }), fc.boolean()), { maxLength: 300 }),
      fc.double({ min: 0, max: 5000, noNaN: true }),
      (worldSeed, resetSeed, high, steps, extraWait) => {
        const world = createWorld(cfg, seeded(worldSeed), high);
        const cloudObjs = world.clouds.items.slice();
        const slotObjs = world.pipes.items.slice();
        const runRng = seeded(worldSeed ^ 0x9e3779b9);
        let now = 1000;

        handleInput(cfg, world, now, runRng); // Ready -> Playing
        for (const [dt, flap] of steps) {
          now += dt * 1000;
          if (flap) handleInput(cfg, world, now, runRng);
          step(cfg, world, dt, now, runRng);
        }
        for (let i = 0; i < 20000 && world.state !== "GameOver"; i++) {
          now += 1000 / 60;
          step(cfg, world, 1 / 60, now, runRng);
        }
        assert.strictEqual(world.state, "GameOver");

        const finalHigh = world.high;
        handleInput(cfg, world, world.gameOverAt + cfg.round.restartLockMs + 1 + extraWait, seeded(resetSeed));

        const fresh = createWorld(cfg, seeded(resetSeed), finalHigh);
        assert.deepStrictEqual(snapshot(world), snapshot(fresh));

        assert.strictEqual(world.pipes.count, 0);
        for (const slot of world.pipes.items) {
          assert.deepStrictEqual(slot, { x: 0, gapTop: 0, passed: false, live: false });
        }
        // Same pooled objects, no new allocation.
        assert.strictEqual(world.pipes.items.length, slotObjs.length);
        world.pipes.items.forEach((s, i) => assert.strictEqual(s, slotObjs[i]));
        world.clouds.items.forEach((c, i) => assert.strictEqual(c, cloudObjs[i]));

        const c = cfg.clouds;
        assert.ok(world.clouds.count >= 3 && world.clouds.count <= 6);
        for (let i = 0; i < world.clouds.count; i++) {
          const cloud = world.clouds.items[i];
          assert.ok(cloud.speed >= 10 && cloud.speed <= 60);
          assert.ok(cloud.opacity >= 0.4 && cloud.opacity <= 0.8);
          assert.ok(cloud.speed >= c.speedMin && cloud.speed <= c.speedMax);
        }
      }
    ),
    { numRuns: 100 }
  );
});
