"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const { createWorld, handleInput, step } = require("../../src/world.js");
const { createCloudSet, resetClouds } = require("../../src/clouds.js");

// Small seeded PRNG (mulberry32); each world gets its own copy of the same stream.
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

// Allocating reference model: pipes live in a plain array, created and discarded freely.
function createRef(config, rng, high) {
  const clouds = createCloudSet(config);
  resetClouds(config, clouds, rng); // consumes the rng exactly like createWorld
  return {
    state: "Ready",
    ghost: { x: config.ghost.startX, y: config.ghost.startY, vy: 0 },
    pipes: [],
    events: [],
    score: 0,
    high,
    gameOverAt: null,
    clouds
  };
}

function refSpawn(config, ref, rng) {
  const range = config.canvas.groundTop - 2 * config.pipes.gapMargin - config.pipes.gapHeight;
  ref.pipes.push({ x: config.canvas.width, gapTop: config.pipes.gapMargin + rng() * range, passed: false });
}

function refInput(config, ref, nowMs, rng) {
  ref.events = [];
  if (ref.state === "Ready") {
    ref.state = "Playing";
    refSpawn(config, ref, rng);
    ref.ghost.vy = config.physics.flapVelocity;
    ref.events.push("flap");
  } else if (ref.state === "Playing") {
    ref.ghost.vy = config.physics.flapVelocity;
    ref.events.push("flap");
  } else if (nowMs - ref.gameOverAt >= config.round.restartLockMs) {
    ref.state = "Ready";
    ref.score = 0;
    ref.gameOverAt = null;
    ref.ghost = { x: config.ghost.startX, y: config.ghost.startY, vy: 0 };
    ref.pipes = [];
    resetClouds(config, ref.clouds, rng);
    ref.events.push("reset");
  }
}

function refCollides(config, ref) {
  const g = ref.ghost;
  const l = g.x - config.ghost.width / 2;
  const r = g.x + config.ghost.width / 2;
  const t = g.y - config.ghost.height / 2;
  const b = g.y + config.ghost.height / 2;
  if (b >= config.canvas.groundTop || t < 0) return true;
  const inter = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);
  for (const p of ref.pipes) {
    if (inter(l, r, p.x, p.x + config.pipes.width) < 1) continue;
    if (inter(t, b, 0, p.gapTop) >= 1) return true;
    if (inter(t, b, p.gapTop + config.pipes.gapHeight, config.canvas.height) >= 1) return true;
  }
  return false;
}

function refStep(config, ref, dtSeconds, nowMs, rng) {
  ref.events = [];
  if (ref.state !== "Playing") return;
  const p = config.physics;
  const dt = Math.max(0, Math.min(dtSeconds, p.maxDt));
  const g = ref.ghost;
  const oldVy = g.vy;
  const newVy = Math.min(oldVy + p.gravity * dt, p.maxFallSpeed);
  g.y += ((oldVy + newVy) / 2) * dt;
  g.vy = newVy;
  for (const pipe of ref.pipes) pipe.x -= config.pipes.speed * dt;
  // Only a leading run of off-screen pipes is removed.
  let firstOnScreen = 0;
  while (firstOnScreen < ref.pipes.length && ref.pipes[firstOnScreen].x + config.pipes.width < 0) firstOnScreen++;
  ref.pipes = ref.pipes.slice(firstOnScreen);
  if (ref.pipes.length === 0 || ref.pipes[ref.pipes.length - 1].x <= config.canvas.width - config.pipes.spacing) {
    refSpawn(config, ref, rng);
  }
  // Clouds only affect the rng during reset, which the reference reproduces above.
  for (const pipe of ref.pipes) {
    if (!pipe.passed && pipe.x + config.pipes.width < g.x) {
      pipe.passed = true;
      ref.score += 1;
    }
  }
  ref.high = Math.min(Math.max(ref.score, ref.high), config.score.highMax);
  if (refCollides(config, ref)) {
    ref.state = "GameOver";
    ref.gameOverAt = nowMs;
    ref.events.push("gameOver");
  }
}

function snapshotWorld(w) {
  const pipes = [];
  for (let i = 0; i < w.pipes.count; i++) {
    const s = w.pipes.items[(w.pipes.head + i) % w.pipes.items.length];
    pipes.push({ x: s.x, gapTop: s.gapTop, passed: s.passed });
  }
  return {
    state: w.state,
    score: w.score,
    high: w.high,
    gameOverAt: w.gameOverAt,
    ghost: { x: w.ghost.x, y: w.ghost.y, vy: w.ghost.vy },
    events: w.events.items.slice(0, w.events.count),
    pipes,
    // No coin RNG is passed, so the coin fields must stay at their initial values.
    coinCount: w.coinCount,
    coinTotal: w.coinTotal,
    liveCoins: w.coins.active
  };
}

function snapshotRef(r) {
  return {
    state: r.state,
    score: r.score,
    high: r.high,
    gameOverAt: r.gameOverAt,
    ghost: { x: r.ghost.x, y: r.ghost.y, vy: r.ghost.vy },
    events: r.events.slice(),
    pipes: r.pipes.map((p) => ({ x: p.x, gapTop: p.gapTop, passed: p.passed })),
    coinCount: 0,
    coinTotal: 0,
    liveCoins: 0
  };
}

// Feature: flappy-kiro, Property 23: Pooled simulation matches the reference model
// **Validates: Requirements 4.1, 4.3, 4.6, 5.1, 6.1, 6.2**
test("Feature: flappy-kiro, Property 23: Pooled simulation matches the reference model", () => {
  const opArb = fc.oneof(
    { weight: 6, arbitrary: fc.record({ kind: fc.constant("step"), dt: fc.double({ min: -0.05, max: cfg.physics.maxDt * 2, noNaN: true }), ms: fc.integer({ min: 0, max: 400 }) }) },
    { weight: 3, arbitrary: fc.record({ kind: fc.constant("input"), dt: fc.constant(0), ms: fc.integer({ min: 0, max: 1500 }) }) }
  );
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 0xffffffff }),
      fc.integer({ min: 0, max: cfg.score.highMax }),
      fc.array(opArb, { minLength: 1, maxLength: 400 }),
      (seed, high, ops) => {
        const rngA = makeRng(seed);
        const rngB = makeRng(seed);
        const world = createWorld(cfg, rngA, high);
        const ref = createRef(cfg, rngB, high);
        assert.deepStrictEqual(snapshotWorld(world), snapshotRef(ref));
        let now = 0;
        for (const op of ops) {
          now += op.ms;
          if (op.kind === "input") {
            handleInput(cfg, world, now, rngA);
            refInput(cfg, ref, now, rngB);
          } else {
            step(cfg, world, op.dt, now, rngA);
            refStep(cfg, ref, op.dt, now, rngB);
          }
          assert.deepStrictEqual(snapshotWorld(world), snapshotRef(ref));
        }
      }
    ),
    { numRuns: 200 }
  );
});
