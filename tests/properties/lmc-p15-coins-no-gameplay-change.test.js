"use strict";
// Feature: language-menu-coins, Property 15: Coins do not change gameplay
// **Validates: Requirements 7.5**
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { createConfig } = require("../../src/config.js");
const { createWorld, handleInput, step } = require("../../src/world.js");
const pool = require("../../src/pool.js");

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

function view(w) {
  const pipes = [];
  for (let i = 0; i < w.pipes.count; i++) {
    const p = pool.at(w.pipes, i);
    pipes.push([p.x, p.gapTop, p.passed]);
  }
  return {
    state: w.state,
    x: w.ghost.x,
    y: w.ghost.y,
    vy: w.ghost.vy,
    score: w.score,
    high: w.high,
    gameOverAt: w.gameOverAt,
    pipes
  };
}

// Decides whether to flap, from the coin-free world, so both worlds get identical inputs.
function autopilotFlap(w, aim, cw) {
  // A flap rises ~67 px, so the ghost's centre hovers about 30 px above the trigger line.
  let target = cfg.ghost.startY + 30;
  for (let i = 0; i < w.pipes.count; i++) {
    const p = pool.at(w.pipes, i);
    if (p.x + cfg.pipes.width >= w.ghost.x - cfg.ghost.width) {
      target = p.gapTop + cfg.pipes.gapHeight / 2 + 30 + aim;
      // Aim at this pipe's coin (read from the coin world; the input stays identical for both worlds).
      for (const c of cw.coins.items) {
        if (c.live && Math.abs(c.x - (p.x + cfg.pipes.width / 2)) < 1) {
          target = c.y + 30;
        }
      }
      target = Math.min(p.gapTop + cfg.pipes.gapHeight - 15, Math.max(p.gapTop + 70, target));
      break;
    }
  }
  return w.ghost.y > target && w.ghost.vy >= 0;
}

const frameArb = fc.record({
  dt: fc.double({ min: 0.008, max: 0.034, noNaN: true }),
  randomFlap: fc.boolean(),
  noise: fc.integer({ min: 0, max: 9 })
});

test("Feature: language-menu-coins, Property 15: Coins do not change gameplay", () => {
  let collectedRuns = 0;
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 0xffffffff }),
      fc.integer({ min: 0, max: 0xffffffff }),
      fc.boolean(),
      fc.double({ min: -30, max: 30, noNaN: true }),
      fc.array(frameArb, { minLength: 20, maxLength: 500, size: "max" }),
      fc.integer({ min: 0, max: 50 }),
      (seed, coinSeed, auto, aim, frames, high) => {
        const a = createWorld(cfg, seeded(seed), high, 0); // no coins
        const b = createWorld(cfg, seeded(seed), high, 0); // coins
        const rngA = seeded(seed + 1);
        const rngB = seeded(seed + 1);
        const coinRng = seeded(coinSeed);
        let now = 1000;
        let sawCoin = false;

        const compare = (label) => {
          assert.deepStrictEqual(view(b), view(a), label);
        };

        for (let i = 0; i < frames.length; i++) {
          const f = frames[i];
          now += f.dt * 1000;
          const wantInput = a.state === "Playing"
            ? auto
              ? autopilotFlap(a, aim, b) && f.noise !== 0
              : f.randomFlap
            : a.state === "Ready" || f.noise >= 5;
          if (wantInput) {
            handleInput(cfg, a, now, rngA);
            handleInput(cfg, b, now, rngB, coinRng);
            compare("after handleInput, frame " + i);
          }
          const evA = step(cfg, a, f.dt, now, rngA);
          const evB = step(cfg, b, f.dt, now, rngB, coinRng);
          assert.strictEqual(evB.count, evA.count, "event count, frame " + i);
          compare("after step, frame " + i);
          if (b.coinCount > 0) sawCoin = true;
        }
        if (sawCoin) collectedRuns++;
        assert.strictEqual(a.coinCount, 0);
      }
    ),
    { numRuns: 150 }
  );
  assert.ok(collectedRuns > 0, "autopilot should collect coins in at least one run");
});
