"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { CONFIG } = require("../src/config.js");
const fs = require("../src/perf.js");

function make(windowFrames, refreshEveryFrames) {
  const cfg = {
    units: { msPerSecond: 1000 },
    perf: {
      frameBudgetMs: 20,
      devStats: { windowFrames, refreshEveryFrames, slowFrameFactor: 1.5 }
    }
  };
  return fs.createFrameStats(cfg); // slow threshold = 30ms
}

test("empty stats report zeros", () => {
  const s = make(4, 2);
  assert.strictEqual(fs.averageFps(s), 0);
  assert.strictEqual(fs.worstFrameMs(s), 0);
  assert.strictEqual(fs.slowFrameCount(s), 0);
});

test("known intervals give expected average fps, worst and slow count", () => {
  const s = make(10, 5);
  [10, 20, 40, 30, 50].forEach((ms) => fs.record(s, ms)); // mean 30
  assert.ok(Math.abs(fs.averageFps(s) - 1000 / 30) < 1e-9);
  assert.strictEqual(fs.worstFrameMs(s), 50);
  assert.strictEqual(fs.slowFrameCount(s), 2); // 40 and 50; 30 is not > 30
});

test("constant 16.667ms intervals give 60 fps and no slow frames (real config)", () => {
  const s = fs.createFrameStats(CONFIG);
  for (let i = 0; i < 300; i++) fs.record(s, 1000 / 60);
  assert.ok(Math.abs(fs.averageFps(s) - 60) < 1e-9);
  assert.strictEqual(fs.slowFrameCount(s), 0);
});

test("window evicts oldest samples and adjusts slow count", () => {
  const s = make(3, 5);
  [100, 10, 10].forEach((ms) => fs.record(s, ms));
  assert.strictEqual(fs.slowFrameCount(s), 1);
  assert.strictEqual(fs.worstFrameMs(s), 100);
  fs.record(s, 20); // evicts 100
  assert.strictEqual(fs.slowFrameCount(s), 0);
  assert.strictEqual(fs.worstFrameMs(s), 20);
  assert.ok(Math.abs(fs.averageFps(s) - 1000 / (40 / 3)) < 1e-9);
});

test("overlayText is cached until refreshEvery frames pass", () => {
  const s = make(4, 2);
  fs.record(s, 20);
  const first = fs.overlayText(s, 0);
  assert.strictEqual(first, "fps 50.0 worst 20.0 slow 0 exh 0");
  fs.record(s, 40);
  assert.strictEqual(fs.overlayText(s, 0), first); // only 1 frame since refresh
  fs.record(s, 40);
  assert.strictEqual(fs.overlayText(s, 3), "fps 30.0 worst 40.0 slow 2 exh 3");
});
