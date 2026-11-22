"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const { createWorld, step } = require("../../src/world.js");
const { acquire, clearEvents, at } = require("../../src/pool.js");

// Feature: flappy-kiro, Property 5: Non-playing worlds are frozen
// **Validates: Requirements 3.3, 4.7, 5.5, 9.15**
test("Feature: flappy-kiro, Property 5: Non-playing worlds are frozen", () => {
  const num = (min, max) => fc.double({ min, max, noNaN: true });
  const dtArb = fc.oneof(num(-10, 10), num(0, 0.05), fc.constantFrom(0, Infinity, -Infinity, NaN));

  fc.assert(
    fc.property(
      fc.constantFrom("Ready", "GameOver"),
      fc.array(fc.tuple(num(-100, cfg.canvas.width + 100), num(0, cfg.canvas.height), fc.boolean()), {
        maxLength: cfg.perf.pipePool.capacity
      }),
      num(0, cfg.canvas.height),
      num(-1000, 1000),
      num(0, 1e6),
      dtArb,
      num(0, 1e7),
      fc.integer({ min: 1, max: 5 }),
      (state, pipeSpecs, gy, gvy, score, dt, nowMs, calls) => {
        const world = createWorld(cfg, () => 0.5, 0);
        if (state === "GameOver") {
          world.state = "GameOver";
          world.ghost.y = gy;
          world.ghost.vy = gvy;
          world.score = Math.floor(score);
          world.high = Math.floor(score);
          world.gameOverAt = nowMs;
          for (const [x, gapTop, passed] of pipeSpecs) {
            const slot = acquire(world.pipes);
            slot.x = x;
            slot.gapTop = gapTop;
            slot.passed = passed;
          }
        }
        clearEvents(world.events);
        const snapshot = structuredClone(world);
        const pipesBefore = world.pipes.count;
        const ghostBefore = { x: world.ghost.x, y: world.ghost.y, vy: world.ghost.vy };
        const cloudsBefore = structuredClone(world.clouds);

        for (let i = 0; i < calls; i++) {
          const events = step(cfg, world, dt, nowMs + i, () => 0.5);
          assert.strictEqual(events.count, 0);
        }

        assert.deepStrictEqual(world, snapshot);
        assert.strictEqual(world.coinCount, snapshot.coinCount);
        assert.strictEqual(world.coinTotal, snapshot.coinTotal);
        assert.deepStrictEqual(world.coins, snapshot.coins);
        assert.strictEqual(world.pipes.count, pipesBefore);
        for (let i = 0; i < world.pipes.count; i++) assert.ok(at(world.pipes, i).live);
        assert.deepStrictEqual(world.ghost, ghostBefore);
        assert.deepStrictEqual(world.clouds, cloudsBefore);

        if (state === "Ready") {
          assert.ok(Math.abs(world.ghost.x - cfg.canvas.width * 0.25) <= 1);
          assert.ok(Math.abs(world.ghost.y - cfg.canvas.height * 0.5) <= 1);
        }
      }
    ),
    { numRuns: 200 }
  );
});
