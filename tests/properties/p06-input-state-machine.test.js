"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const { createWorld, handleInput } = require("../../src/world.js");
const { acquire } = require("../../src/pool.js");

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function snapshot(w) {
  return JSON.stringify({
    state: w.state,
    ghost: w.ghost,
    score: w.score,
    high: w.high,
    gameOverAt: w.gameOverAt,
    count: w.pipes.count,
    head: w.pipes.head,
    pipes: w.pipes.items,
    clouds: w.clouds.items.slice(0, w.clouds.count),
    cloudCount: w.clouds.count
  });
}

function eventsOf(w) {
  return w.events.items.slice(0, w.events.count);
}

// Feature: flappy-kiro, Property 6: Input state machine
// **Validates: Requirements 2.2, 2.3, 2.4, 2.5, 6.3, 8.1, 8.4, 9.17**
test("Feature: flappy-kiro, Property 6: Input state machine", () => {
  const worldArb = fc.record({
    state: fc.constantFrom("Ready", "Playing", "GameOver"),
    y: fc.double({ min: -1000, max: 1000, noNaN: true }),
    vy: fc.double({ min: -1000, max: 1000, noNaN: true }),
    score: fc.integer({ min: 0, max: 1000 }),
    high: fc.integer({ min: 0, max: 1000 }),
    pipeCount: fc.integer({ min: 0, max: cfg.perf.pipePool.capacity }),
    gameOverAt: fc.integer({ min: 0, max: 1e7 }),
    delta: fc.oneof(
      fc.integer({ min: -1000, max: 1500 }),
      fc.constantFrom(cfg.round.restartLockMs - 1, cfg.round.restartLockMs, cfg.round.restartLockMs + 1)
    ),
    seedA: fc.integer(),
    seedB: fc.integer()
  });

  fc.assert(
    fc.property(worldArb, (a) => {
      const w = createWorld(cfg, makeRng(a.seedA), a.high);
      w.state = a.state;
      w.ghost.y = a.y;
      w.ghost.vy = a.vy;
      w.score = a.score;
      for (let i = 0; i < a.pipeCount; i++) {
        const p = acquire(w.pipes);
        p.x = 100 + i * 10;
        p.gapTop = 50;
        p.passed = i % 2 === 0;
      }
      let nowMs = 0;
      if (a.state === "GameOver") {
        w.gameOverAt = a.gameOverAt;
        nowMs = a.gameOverAt + a.delta;
      }
      const before = snapshot(w);
      const priorState = a.state;

      const ret = handleInput(cfg, w, nowMs, makeRng(a.seedB));
      assert.strictEqual(ret, w.events);
      const ev = eventsOf(w);
      const flaps = ev.filter((e) => e === "flap").length;

      // At most one flap, and flap only from Ready/Playing.
      assert.ok(flaps <= 1);
      assert.ok(ev.length <= 1);
      if (priorState === "GameOver") assert.strictEqual(flaps, 0);

      if (priorState === "Ready") {
        assert.strictEqual(w.state, "Playing");
        assert.deepStrictEqual(ev, ["flap"]);
        assert.strictEqual(w.ghost.vy, cfg.physics.flapVelocity);
        assert.strictEqual(w.pipes.count, a.pipeCount + (a.pipeCount < w.pipes.capacity ? 1 : 0));
      } else if (priorState === "Playing") {
        assert.strictEqual(w.state, "Playing");
        assert.deepStrictEqual(ev, ["flap"]);
        assert.strictEqual(w.ghost.vy, cfg.physics.flapVelocity);
        assert.strictEqual(w.ghost.y, a.y);
        assert.strictEqual(w.pipes.count, a.pipeCount);
        assert.strictEqual(w.score, a.score);
      } else if (a.delta >= cfg.round.restartLockMs) {
        assert.strictEqual(w.state, "Ready");
        assert.strictEqual(w.score, 0);
        assert.strictEqual(w.high, a.high);
        assert.strictEqual(w.pipes.count, 0);
        assert.ok(w.pipes.items.every((p) => !p.live));
        assert.strictEqual(w.ghost.x, cfg.ghost.startX);
        assert.strictEqual(w.ghost.y, cfg.ghost.startY);
        assert.strictEqual(w.ghost.vy, 0);
        assert.deepStrictEqual(ev, ["reset"]);
        assert.ok(w.clouds.count >= 3 && w.clouds.count <= 6);
        for (let i = 0; i < w.clouds.count; i++) {
          const s = w.clouds.items[i].speed;
          assert.ok(s >= 10 && s <= 60);
        }
      } else {
        assert.strictEqual(snapshot(w), before);
        assert.strictEqual(w.state, "GameOver");
        assert.strictEqual(ev.length, 0);
      }
    }),
    { numRuns: 300 }
  );
});
