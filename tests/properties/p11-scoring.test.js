"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const { createWorld, handleInput, step } = require("../../src/world.js");
const { at } = require("../../src/pool.js");

// Small deterministic PRNG (mulberry32) so each case is reproducible from its seed.
function makeRng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Feature: flappy-kiro, Property 11: Scoring counts each passed pipe once
// **Validates: Requirements 6.1, 6.2, 6.5**
test("Feature: flappy-kiro, Property 11: Scoring counts each passed pipe once", () => {
  const stepArb = fc.record({
    dt: fc.double({ min: 0.001, max: 0.12, noNaN: true }),
    noise: fc.double({ min: 0, max: 1, noNaN: true, maxExcluded: true })
  });

  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 0xffffffff }),
      fc.array(stepArb, { minLength: 1, maxLength: 800 }),
      fc.double({ min: 0, max: 0.3, noNaN: true }),
      (seed, steps, noiseRate) => {
        const rng = makeRng(seed);
        const world = createWorld(cfg, rng, 0);
        handleInput(cfg, world, 0, rng); // Ready -> Playing, spawns first pipe

        const counted = new Map(); // slot -> already counted by the reference model
        let expectedScore = 0;
        let now = 0;
        let overScore = null;

        for (const { dt, noise } of steps) {
          // Autopilot aims at the next unpassed pipe's gap centre; noise adds random flaps/skips.
          let target = cfg.canvas.groundTop / 2;
          for (let i = 0; i < world.pipes.count; i++) {
            const p = at(world.pipes, i);
            if (p.x + cfg.pipes.width >= world.ghost.x) {
              target = p.gapTop + cfg.pipes.gapHeight / 2;
              break;
            }
          }
          const wantsFlap = world.ghost.y > target + 10;
          if (noise < noiseRate ? noise < noiseRate / 2 : wantsFlap) {
            handleInput(cfg, world, now, rng);
          }

          const before = world.score;
          now += dt * 1000;
          step(cfg, world, dt, now, rng);

          if (overScore !== null) {
            // Never scores after the round ended.
            assert.strictEqual(world.score, overScore);
            continue;
          }

          // Reference model: +1 the first time a live pipe's right edge is behind the ghost.
          const live = new Set();
          let delta = 0;
          for (let i = 0; i < world.pipes.count; i++) {
            const p = at(world.pipes, i);
            live.add(p);
            if (p.x === cfg.canvas.width) counted.set(p, false); // freshly spawned instance
            if (p.x + cfg.pipes.width < world.ghost.x && !counted.get(p)) {
              counted.set(p, true);
              delta += 1;
            }
          }
          for (const slot of Array.from(counted.keys())) {
            if (!live.has(slot)) counted.delete(slot);
          }
          expectedScore += delta;

          assert.ok(delta <= world.pipes.count);
          assert.strictEqual(world.score - before, delta);
          assert.strictEqual(world.score, expectedScore);
          if (world.state === "GameOver") overScore = world.score;
        }
      }
    ),
    { numRuns: 200 }
  );
});
