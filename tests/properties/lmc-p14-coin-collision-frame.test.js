"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { createConfig } = require("../../src/config.js");
const world = require("../../src/world.js");
const coinsApi = require("../../src/coins.js");
const pool = require("../../src/pool.js");

function seededRng(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const cfg = createConfig({ coins: { spawnChance: 1 } });
const DT = 1 / 60;
const HALF = cfg.ghost.height / 2;

// Feature: language-menu-coins, Property 14: Coins are collected on the collision frame
// **Validates: Requirements 7.4**
test("Feature: language-menu-coins, Property 14: Coins are collected on the collision frame", () => {
  const maxGapTop = cfg.canvas.groundTop - cfg.pipes.gapMargin - cfg.pipes.gapHeight;
  fc.assert(
    fc.property(
      fc.constantFrom("pipe", "ground", "ceiling"),
      fc.integer({ min: 1, max: 3 }),
      fc.integer({ min: 0, max: 1000 }),
      fc.integer({ min: 0, max: 50 }),
      fc.integer({ min: cfg.pipes.gapMargin, max: maxGapTop }),
      fc.double({ min: 1, max: 5, noNaN: true }),
      fc.array(
        fc.record({
          ox: fc.double({ min: -5, max: 5, noNaN: true }),
          oy: fc.double({ min: -5, max: 5, noNaN: true })
        }),
        { minLength: 3, maxLength: 3 }
      ),
      fc.integer({ min: 1, max: 1e6 }),
      (kind, k, startTotal, startCount, gapTop, depth, offs, seed) => {
        const rng = seededRng(seed);
        const coinRng = seededRng(seed + 1);
        const w = world.createWorld(cfg, rng, 0, startTotal);
        world.handleInput(cfg, w, 0, rng, coinRng);
        coinsApi.resetCoins(w.coins);
        w.coinCount = startCount;
        w.ghost.vy = 0;
        if (kind === "pipe") {
          const p = pool.at(w.pipes, 0);
          p.x = w.ghost.x - 10;
          p.gapTop = gapTop;
          w.ghost.y = gapTop - depth; // box bottom is inside the top pipe
        } else if (kind === "ground") {
          w.ghost.y = cfg.canvas.groundTop - HALF + depth;
        } else {
          w.ghost.y = HALF - depth;
        }
        const placed = [];
        for (let i = 0; i < k; i++) {
          const c = w.coins.items[i];
          c.live = true;
          c.x = w.ghost.x + cfg.pipes.speed * DT + offs[i].ox;
          c.y = w.ghost.y + offs[i].oy;
          placed.push(c);
        }
        w.coins.active = k;

        const events = world.step(cfg, w, DT, 1000, rng, coinRng);

        assert.strictEqual(w.state, "GameOver");
        assert.strictEqual(events.count, 1);
        assert.strictEqual(events.items[0], "gameOver");
        assert.ok(placed.every((c) => c.live === false), "all overlapped coins collected");
        assert.strictEqual(w.coinCount, startCount + k);
        assert.strictEqual(w.coinTotal, startTotal + k);
      }
    ),
    { numRuns: 200 }
  );
});
