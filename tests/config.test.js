"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createConfig, CONFIG } = require("../src/config.js");

function rejects(overrides, key) {
  assert.throws(() => createConfig(overrides), (e) => {
    assert.ok(e instanceof Error);
    assert.ok(e.message.includes(key), "message should name '" + key + "': " + e.message);
    return true;
  });
}

test("default config validates and is deep-frozen", () => {
  assert.doesNotThrow(() => createConfig());
  assert.ok(Object.isFrozen(CONFIG));
  assert.throws(() => { CONFIG.canvas = {}; }, TypeError);
  assert.throws(() => { CONFIG.physics.gravity = 1; }, TypeError);
  assert.throws(() => { CONFIG.perf.devStats.enabled = true; }, TypeError);
  assert.throws(() => { CONFIG.extra = 1; }, TypeError);
  (function walk(o) {
    Object.values(o).forEach((v) => {
      if (v !== null && typeof v === "object") {
        assert.ok(Object.isFrozen(v));
        walk(v);
      }
    });
  })(CONFIG);
});

test("array members are frozen too", () => {
  // The default has no arrays; ensure none are mutable if present.
  (function walk(o) {
    Object.values(o).forEach((v) => {
      if (Array.isArray(v)) {
        assert.ok(Object.isFrozen(v));
        assert.throws(() => { v.push(1); }, TypeError);
      } else if (v !== null && typeof v === "object") walk(v);
    });
  })(CONFIG);
});

test("derived values", () => {
  assert.equal(CONFIG.canvas.groundTop, CONFIG.canvas.height - CONFIG.canvas.groundHeight);
  assert.equal(CONFIG.canvas.groundTop, 576);
  assert.equal(CONFIG.canvas.aspect, CONFIG.canvas.width / CONFIG.canvas.height);
  assert.equal(CONFIG.ghost.startX, 120);
  assert.equal(CONFIG.ghost.startY, 320);
  assert.equal(CONFIG.perf.frameBudgetMs, 1000 / 60);
  assert.equal(CONFIG.perf.pipePool.capacity, 5);
  assert.equal(CONFIG.perf.cloudPool.capacity, CONFIG.clouds.countMax);
});

test("derived values follow overrides", () => {
  const c = createConfig({ canvas: { height: 700 }, perf: { targetFps: 30 } });
  assert.equal(c.canvas.groundTop, 636);
  assert.equal(c.ghost.startY, 350);
  assert.equal(c.perf.frameBudgetMs, 1000 / 30);
  assert.equal(createConfig({ perf: { pipePool: { capacity: 9 } } }).perf.pipePool.capacity, 9);
});

test("requirement defaults", () => {
  assert.equal(CONFIG.physics.gravity, 1500);
  assert.equal(CONFIG.physics.flapVelocity, -450);
  assert.equal(CONFIG.physics.maxFallSpeed, 900);
  assert.equal(CONFIG.physics.maxDt, 0.1);
  assert.equal(CONFIG.pipes.speed, 120);
  assert.equal(CONFIG.pipes.spacing, 220);
  assert.equal(CONFIG.pipes.gapHeight, 160);
  assert.equal(CONFIG.round.restartLockMs, 500);
  assert.equal(CONFIG.assets.loadTimeoutMs, 5000);
  assert.equal(CONFIG.score.highMax, 999999999);
});

test("each validation rule rejects a violating override naming the key", () => {
  rejects({ clouds: { countMin: 2 } }, "clouds.countMin");
  rejects({ clouds: { countMax: 7 } }, "clouds.countMax");
  rejects({ clouds: { countMin: 5, countMax: 4 } }, "clouds.countMin");
  rejects({ clouds: { opacityMin: 0.3 } }, "opacity");
  rejects({ clouds: { opacityMax: 0.9 } }, "opacity");
  rejects({ clouds: { opacityMin: 0.7, opacityMax: 0.5 } }, "opacity");
  rejects({ clouds: { speedMin: 60, speedMax: 60 } }, "clouds.speedMin");
  rejects({ clouds: { speedMax: 120 } }, "clouds.speedMax");
  rejects({ pipes: { gapHeight: 93 } }, "pipes.gapHeight");
  rejects({ pipes: { gapMargin: 300 } }, "pipes.gapMargin");
  rejects({ physics: { flapVelocity: 0 } }, "physics.flapVelocity");
  rejects({ physics: { gravity: 0 } }, "physics.gravity");
  rejects({ physics: { maxDt: 0 } }, "physics.maxDt");
  rejects({ score: { highMax: 0 } }, "score.highMax");
  rejects({ score: { highMax: 1.5 } }, "score.highMax");
  rejects({ score: { highMax: Number.MAX_SAFE_INTEGER + 1 } }, "score.highMax");
  rejects({ perf: { targetFps: 29 } }, "perf.targetFps");
  rejects({ perf: { targetFps: 241 } }, "perf.targetFps");
  rejects({ perf: { targetFps: 59.5 } }, "perf.targetFps");
  rejects({ perf: { pipePool: { margin: 0 } } }, "perf.pipePool.margin");
  rejects({ perf: { pipePool: { capacity: 1 } } }, "perf.pipePool.capacity");
  rejects({ perf: { cloudPool: { capacity: 5 } } }, "perf.cloudPool.capacity");
  rejects({ perf: { eventCapacity: 1 } }, "perf.eventCapacity");
  rejects({ perf: { render: { maxPixelRatio: 0.5 } } }, "perf.render.maxPixelRatio");
  rejects({ perf: { devStats: { windowFrames: 0 } } }, "perf.devStats.windowFrames");
  rejects({ perf: { devStats: { refreshEveryFrames: 0 } } }, "perf.devStats.refreshEveryFrames");
  rejects({ pipes: { width: Infinity } }, "pipes.width");
  rejects({ pipes: { speed: NaN } }, "pipes.speed");
});

test("boundary values are accepted", () => {
  assert.doesNotThrow(() => createConfig({ pipes: { gapHeight: 94 } }));
  assert.doesNotThrow(() => createConfig({ clouds: { countMin: 3, countMax: 6, opacityMin: 0.4, opacityMax: 0.8 } }));
  assert.doesNotThrow(() => createConfig({ perf: { targetFps: 30 } }));
  assert.doesNotThrow(() => createConfig({ perf: { targetFps: 240 } }));
});

test("unknown keys, derived keys and type mismatches throw", () => {
  rejects({ bogus: 1 }, "bogus");
  rejects({ pipes: { nope: 1 } }, "pipes.nope");
  rejects({ canvas: { groundTop: 1 } }, "canvas.groundTop");
  rejects({ perf: { frameBudgetMs: 1 } }, "perf.frameBudgetMs");
  rejects({ pipes: { speed: "fast" } }, "pipes.speed");
  assert.throws(() => createConfig(5), Error);
});

test("overrides do not mutate defaults or earlier configs", () => {
  const before = JSON.stringify(CONFIG);
  const a = createConfig({ pipes: { speed: 130 }, clouds: { speedMax: 70 } });
  assert.equal(a.pipes.speed, 130);
  assert.equal(CONFIG.pipes.speed, 120);
  assert.equal(JSON.stringify(CONFIG), before);
  assert.equal(createConfig().pipes.speed, 120);
  assert.equal(a.pipes.speed, 130);
  assert.deepEqual(createConfig({}), CONFIG);
});
