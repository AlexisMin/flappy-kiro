"use strict";
// Unit tests for pool exhaustion and the event buffer. Validates: Requirements 4.3
const test = require("node:test");
const assert = require("node:assert");
const { CONFIG } = require("../src/config.js");
const pool = require("../src/pool.js");
const pipes = require("../src/pipes.js");

function cfgWith(perf) {
  return Object.assign({}, CONFIG, { perf: Object.assign({}, CONFIG.perf, perf) });
}

test("capacity-1 pool: second spawn fails, counts exhaustion, never throws", () => {
  const cfg = cfgWith({ pipePool: { margin: 2, capacity: 1 } });
  const p = pool.createPipePool(cfg);
  const rng = () => 0.5;
  assert.strictEqual(pipes.spawnPipe(cfg, p, rng), true);
  assert.strictEqual(p.count, 1);
  assert.doesNotThrow(() => {
    assert.strictEqual(pipes.spawnPipe(cfg, p, rng), false);
  });
  assert.strictEqual(p.exhausted, 1);
  assert.strictEqual(p.count, 1);
  pipes.spawnPipe(cfg, p, rng);
  assert.strictEqual(p.exhausted, 2);
});

test("capacity-1 pool: spawns again after a release", () => {
  const cfg = cfgWith({ pipePool: { margin: 2, capacity: 1 } });
  const p = pool.createPipePool(cfg);
  const rng = () => 0.5;
  pipes.spawnPipe(cfg, p, rng);
  assert.strictEqual(pipes.spawnPipe(cfg, p, rng), false);
  pool.releaseOldest(p);
  assert.strictEqual(p.count, 0);
  assert.strictEqual(pipes.spawnPipe(cfg, p, rng), true);
  assert.strictEqual(p.count, 1);
  assert.strictEqual(pool.at(p, 0).x, cfg.canvas.width);
  assert.strictEqual(p.exhausted, 1);
});

test("event buffer: push, clear and capacity", () => {
  const cfg = cfgWith({ eventCapacity: 2 });
  const b = pool.createEventBuffer(cfg);
  assert.strictEqual(b.count, 0);
  assert.strictEqual(pool.pushEvent(b, "flap"), true);
  assert.strictEqual(pool.pushEvent(b, "score"), true);
  assert.strictEqual(b.count, 2);
  assert.deepStrictEqual(b.items.slice(0, b.count), ["flap", "score"]);
  assert.strictEqual(pool.pushEvent(b, "dead"), false);
  assert.strictEqual(b.count, 2);
  assert.strictEqual(b.items.length, 2);
  pool.clearEvents(b);
  assert.strictEqual(b.count, 0);
  assert.strictEqual(pool.pushEvent(b, "dead"), true);
  assert.strictEqual(b.items[0], "dead");
});
