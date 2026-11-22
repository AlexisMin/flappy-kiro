"use strict";
// Unit tests for coins in the world. Validates: Requirements 6.1, 6.6, 7.4, 11.6
const test = require("node:test");
const assert = require("node:assert");
const { createConfig } = require("../src/config.js");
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

test("no coins are created when coinRng is omitted", () => {
  const cfg = createConfig({ coins: { spawnChance: 1 } });
  const rng = seededRng(1);
  const w = world.createWorld(cfg, rng, 0, 0);
  world.handleInput(cfg, w, 0, rng);
  for (let i = 0; i < 600; i++) {
    world.step(cfg, w, 1 / 60, 16 * (i + 1), rng);
    if (w.state !== "Playing") break;
  }
  assert.strictEqual(w.coins.active, 0);
  assert.ok(w.coins.items.every((c) => c.live === false));
});

test("a coin is created for the first pipe on Ready -> Playing", () => {
  const cfg = createConfig({ coins: { spawnChance: 1 } });
  const rng = seededRng(2);
  const coinRng = seededRng(3);
  const w = world.createWorld(cfg, rng, 0, 0);
  world.handleInput(cfg, w, 0, rng, coinRng);
  assert.strictEqual(w.state, "Playing");
  assert.strictEqual(w.pipes.count, 1);
  assert.strictEqual(w.coins.active, 1);
  const pipe = pool.at(w.pipes, 0);
  const coin = w.coins.items.find((c) => c.live);
  assert.ok(coin);
  assert.strictEqual(coin.x, pipe.x + cfg.pipes.width / 2);
  assert.ok(coin.y > pipe.gapTop && coin.y < pipe.gapTop + cfg.pipes.gapHeight);
});

test("a coin and a pipe collision in one frame emit exactly one gameOver", () => {
  const cfg = createConfig({ coins: { spawnChance: 1 } });
  const rng = seededRng(4);
  const coinRng = seededRng(5);
  const w = world.createWorld(cfg, rng, 0, 7);
  world.handleInput(cfg, w, 0, rng, coinRng);
  const pipe = pool.at(w.pipes, 0);
  pipe.x = w.ghost.x - 10;
  pipe.gapTop = cfg.pipes.gapMargin;
  // Ghost overlaps the top pipe (above the gap), and a coin sits on the ghost.
  w.ghost.y = pipe.gapTop - 5;
  w.ghost.vy = 0;
  const coin = w.coins.items.find((c) => c.live);
  coin.x = w.ghost.x + cfg.pipes.speed / 60;
  coin.y = w.ghost.y;
  const events = world.step(cfg, w, 1 / 60, 1000, rng, coinRng);
  assert.strictEqual(w.coinCount, 1);
  assert.strictEqual(w.coinTotal, 8);
  assert.strictEqual(w.state, "GameOver");
  assert.strictEqual(events.count, 1);
  assert.strictEqual(events.items[0], "gameOver");
});

test("10,000 steps with spawnChance = 1 keep identity of all pooled objects", () => {
  const cfg = createConfig({ coins: { spawnChance: 1 } });
  const rng = seededRng(6);
  const coinRng = seededRng(7);
  const w = world.createWorld(cfg, rng, 0, 0);
  const refs = {
    pipeItems: w.pipes.items,
    pipes: w.pipes.items.slice(),
    coinItems: w.coins.items,
    coins: w.coins.items.slice(),
    events: w.events,
    eventItems: w.events.items,
    pipePool: w.pipes,
    coinPool: w.coins
  };
  let now = 0;
  let maxCoins = 0;
  for (let i = 0; i < 10000; i++) {
    now += 16;
    if (w.state !== "Playing") {
      now += cfg.round.restartLockMs + 1;
      world.handleInput(cfg, w, now, rng, coinRng);
      continue;
    }
    if (i % 20 === 0) world.handleInput(cfg, w, now, rng, coinRng);
    world.step(cfg, w, 1 / 60, now, rng, coinRng);
    maxCoins = Math.max(maxCoins, w.coins.active);
  }
  assert.ok(maxCoins >= 1);
  assert.strictEqual(w.pipes, refs.pipePool);
  assert.strictEqual(w.coins, refs.coinPool);
  assert.strictEqual(w.events, refs.events);
  assert.strictEqual(w.events.items, refs.eventItems);
  assert.strictEqual(w.pipes.items, refs.pipeItems);
  assert.strictEqual(w.coins.items, refs.coinItems);
  assert.strictEqual(w.pipes.items.length, refs.pipes.length);
  assert.strictEqual(w.coins.items.length, refs.coins.length);
  refs.pipes.forEach((p, i) => assert.strictEqual(w.pipes.items[i], p));
  refs.coins.forEach((c, i) => assert.strictEqual(w.coins.items[i], c));
});
