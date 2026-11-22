"use strict";
// Unit tests for world behavior. Validates: Requirements 4.2, 5.4, 5.8
const test = require("node:test");
const assert = require("node:assert");
const { CONFIG } = require("../src/config.js");
const world = require("../src/world.js");
const pool = require("../src/pool.js");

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

test("first pipe spawns at x = canvas.width on Ready -> Playing", () => {
  const rng = seededRng(1);
  const w = world.createWorld(CONFIG, rng, 0);
  assert.strictEqual(w.state, "Ready");
  assert.strictEqual(w.pipes.count, 0);
  world.handleInput(CONFIG, w, 0, rng);
  assert.strictEqual(w.state, "Playing");
  assert.strictEqual(w.pipes.count, 1);
  assert.strictEqual(pool.at(w.pipes, 0).x, CONFIG.canvas.width);
});

test("several simultaneous collisions in one frame emit exactly one gameOver", () => {
  const rng = seededRng(2);
  const w = world.createWorld(CONFIG, rng, 0);
  world.handleInput(CONFIG, w, 0, rng);
  // Ghost inside the ground, overlapping a pipe column and below the gap.
  const pipe = pool.at(w.pipes, 0);
  pipe.x = w.ghost.x - 10;
  pipe.gapTop = CONFIG.pipes.gapMargin;
  w.ghost.y = CONFIG.canvas.groundTop + 5;
  w.ghost.vy = 0;
  const events = world.step(CONFIG, w, 1 / 60, 1000, rng);
  assert.strictEqual(w.state, "GameOver");
  assert.strictEqual(w.gameOverAt, 1000);
  assert.strictEqual(events.count, 1);
  assert.strictEqual(events.items[0], "gameOver");
  // Later steps in GameOver emit nothing.
  assert.strictEqual(world.step(CONFIG, w, 1 / 60, 1016, rng).count, 0);
});

function runRounds(w, rng, targetSteps) {
  let steps = 0;
  let now = 0;
  while (steps < targetSteps) {
    world.handleInput(CONFIG, w, now, rng); // start (or restart)
    if (w.state === "GameOver") {
      now += CONFIG.round.restartLockMs + 1;
      world.handleInput(CONFIG, w, now, rng);
      continue;
    }
    let guard = 0;
    while (w.state === "Playing" && steps < targetSteps && guard++ < 100000) {
      // Flap occasionally so rounds last several pipes before ending.
      if (steps % 20 === 0) world.handleInput(CONFIG, w, now, rng);
      now += 16;
      world.step(CONFIG, w, 1 / 60, now, rng);
      steps++;
    }
    if (w.state === "GameOver") {
      now += CONFIG.round.restartLockMs + 1;
      world.handleInput(CONFIG, w, now, rng); // reset to Ready
    } else if (w.state === "Playing") {
      break;
    }
  }
  return steps;
}

function snapshot(w) {
  return {
    world: w,
    ghost: w.ghost,
    box: w.box,
    pipes: w.pipes,
    pipeItems: w.pipes.items.slice(),
    clouds: w.clouds,
    cloudItems: w.clouds.items.slice(),
    events: w.events,
    eventItems: w.events.items,
    coins: w.coins,
    coinItems: w.coins.items.slice()
  };
}

test("no allocation: object identities stay stable over 10,000 steps and several rounds", () => {
  const rng = seededRng(3);
  const w = world.createWorld(CONFIG, rng, 0);
  const before = snapshot(w);
  const steps = runRounds(w, rng, 10000);
  assert.ok(steps >= 10000);
  const after = snapshot(w);
  assert.strictEqual(after.world, before.world);
  assert.strictEqual(after.ghost, before.ghost);
  assert.strictEqual(after.box, before.box);
  assert.strictEqual(after.pipes, before.pipes);
  assert.strictEqual(after.clouds, before.clouds);
  assert.strictEqual(after.events, before.events);
  assert.strictEqual(after.eventItems, before.eventItems);
  assert.strictEqual(w.pipes.items.length, before.pipeItems.length);
  assert.strictEqual(w.clouds.items.length, before.cloudItems.length);
  assert.strictEqual(after.coins, before.coins);
  assert.strictEqual(w.coins.items.length, before.coinItems.length);
  before.coinItems.forEach((c, i) => assert.strictEqual(w.coins.items[i], c));
  before.pipeItems.forEach((p, i) => assert.strictEqual(w.pipes.items[i], p));
  before.cloudItems.forEach((c, i) => assert.strictEqual(w.clouds.items[i], c));
});

test(
  "heap growth stays small over 100,000 steps",
  { skip: typeof global.gc !== "function" && "gc not exposed (run node --expose-gc)" },
  () => {
    const rng = seededRng(4);
    const w = world.createWorld(CONFIG, rng, 0);
    runRounds(w, rng, 2000); // warm up
    global.gc();
    const base = process.memoryUsage().heapUsed;
    runRounds(w, rng, 100000);
    global.gc();
    const growth = process.memoryUsage().heapUsed - base;
    assert.ok(growth < 1024 * 1024, "heap grew by " + growth + " bytes");
  }
);
