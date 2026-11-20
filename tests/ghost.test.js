"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { CONFIG: cfg } = require("../src/config.js");
const physics = require("../src/physics.js");
const pool = require("../src/pool.js");
const { Ghost } = require("../src/ghost.js");

function pipeAt(x, gapTop) {
  return { x, gapTop, passed: false, live: true };
}

test("starts idle at the start position and does not move", () => {
  const g = new Ghost(cfg);
  assert.strictEqual(g.state, Ghost.IDLE);
  assert.strictEqual(g.x, cfg.ghost.startX);
  assert.strictEqual(g.y, cfg.ghost.startY);
  g.update(0.05);
  assert.strictEqual(g.y, cfg.ghost.startY);
  assert.strictEqual(g.vy, 0);
  assert.strictEqual(g.rotationDeg(), 0);
});

test("flap and update match the pure functions", () => {
  const g = new Ghost(cfg);
  const ref = { x: cfg.ghost.startX, y: cfg.ghost.startY, vy: 0 };
  g.flap();
  physics.flap(cfg, ref);
  for (let i = 0; i < 40; i++) {
    g.update(1 / 60);
    physics.integrate(cfg, ref, physics.clampDt(cfg, 1 / 60));
  }
  assert.strictEqual(g.y, ref.y);
  assert.strictEqual(g.vy, ref.vy);
  assert.strictEqual(g.rotationDeg(), physics.rotationDeg(cfg, ref.vy));
});

test("state follows vy: rising, then falling", () => {
  const g = new Ghost(cfg);
  g.flap();
  assert.strictEqual(g.state, Ghost.RISING);
  let sawFalling = false;
  for (let i = 0; i < 120; i++) {
    g.update(1 / 60);
    assert.strictEqual(g.state, g.vy < 0 ? Ghost.RISING : Ghost.FALLING);
    if (g.state === Ghost.FALLING) sawFalling = true;
  }
  assert.ok(sawFalling);
});

test("a flap replaces vy instead of adding to it", () => {
  const g = new Ghost(cfg);
  g.flap();
  g.update(0.3);
  g.flap();
  assert.strictEqual(g.vy, cfg.physics.flapVelocity);
});

test("fall speed never exceeds the cap and x never changes", () => {
  const g = new Ghost(cfg);
  g.flap();
  for (let i = 0; i < 300; i++) {
    g.update(1 / 60);
    assert.ok(g.vy <= cfg.physics.maxFallSpeed);
    assert.strictEqual(g.x, cfg.ghost.startX);
  }
});

test("dt above the cap behaves like the cap", () => {
  const a = new Ghost(cfg).flap();
  const b = new Ghost(cfg).flap();
  a.update(5);
  b.update(cfg.physics.maxDt);
  assert.strictEqual(a.y, b.y);
  assert.strictEqual(a.vy, b.vy);
});

test("dead is frozen: update and flap do nothing", () => {
  const g = new Ghost(cfg).flap();
  g.update(0.1);
  g.kill();
  const { y, vy } = g;
  g.update(0.1);
  g.flap();
  assert.strictEqual(g.state, Ghost.DEAD);
  assert.strictEqual(g.y, y);
  assert.strictEqual(g.vy, vy);
});

test("reset returns to idle at the start with no tilt", () => {
  const g = new Ghost(cfg).flap();
  g.update(0.2);
  g.kill();
  g.reset();
  assert.strictEqual(g.state, Ghost.IDLE);
  assert.strictEqual(g.y, cfg.ghost.startY);
  assert.strictEqual(g.vy, 0);
  assert.strictEqual(g.rotationDeg(), 0);
});

test("box is constant size and reuses one object", () => {
  const g = new Ghost(cfg);
  const b1 = g.box();
  g.flap().update(0.1);
  const b2 = g.box();
  assert.strictEqual(b1, b2);
  assert.strictEqual(b2.r - b2.l, cfg.ghost.width);
  assert.strictEqual(b2.b - b2.t, cfg.ghost.height);
});

test("pipe collision needs at least 1 px of overlap", () => {
  const g = new Ghost(cfg);
  const right = g.x - cfg.ghost.width / 2; // ghost left edge
  // Pipe whose right edge overlaps the ghost box horizontally by `ox`.
  const horizontal = (ox) => pipeAt(right + ox - cfg.pipes.width, g.y + 200);
  // Gap far below the ghost, so the ghost is inside the top pipe's vertical range.
  assert.strictEqual(g.hitsPipe(horizontal(0.5)), false);
  assert.strictEqual(g.hitsPipe(horizontal(1)), true);
  // Ghost vertically in the gap with clearance: no hit even when overlapping in x.
  const inGap = pipeAt(g.x - cfg.pipes.width / 2, g.y - cfg.ghost.height / 2 - 1);
  assert.strictEqual(g.hitsPipe(inGap), false);
});

test("vertical overlap of 0.5 px is not a hit, 1 px is", () => {
  const g = new Ghost(cfg);
  const top = g.y - cfg.ghost.height / 2;
  const bottom = g.y + cfg.ghost.height / 2;
  const x = g.x - cfg.pipes.width / 2;
  // Bottom pipe starts at gapTop + gapHeight; top pipe ends at gapTop.
  assert.strictEqual(g.hitsPipe(pipeAt(x, top + 0.5)), false); // top pipe covers 0.5 px
  assert.strictEqual(g.hitsPipe(pipeAt(x, top + 1)), true);
  assert.strictEqual(g.hitsPipe(pipeAt(x, bottom - cfg.pipes.gapHeight - 0.5)), false);
  assert.strictEqual(g.hitsPipe(pipeAt(x, bottom - cfg.pipes.gapHeight - 1)), true);
});

test("ground and ceiling boundaries", () => {
  const g = new Ghost(cfg);
  g.y = cfg.canvas.groundTop - cfg.ghost.height / 2 - 0.01;
  assert.strictEqual(g.hitsBoundary(), false);
  g.y = cfg.canvas.groundTop - cfg.ghost.height / 2; // bottom exactly on the ground
  assert.strictEqual(g.hitsBoundary(), true);
  g.y = cfg.ghost.height / 2; // top exactly 0
  assert.strictEqual(g.hitsBoundary(), false);
  g.y = cfg.ghost.height / 2 - 0.01; // top just above 0
  assert.strictEqual(g.hitsBoundary(), true);
});

test("collides checks the pipe pool and the boundaries", () => {
  const g = new Ghost(cfg);
  const p = pool.createPipePool(cfg);
  assert.strictEqual(g.collides(p), false);
  const slot = pool.acquire(p);
  slot.x = g.x - cfg.pipes.width / 2;
  slot.gapTop = g.y + 200; // ghost inside the top pipe
  assert.strictEqual(g.collides(p), true);
  slot.gapTop = g.y - cfg.ghost.height / 2 - 1;
  assert.strictEqual(g.collides(p), false);
});