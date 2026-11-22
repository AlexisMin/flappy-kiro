"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const coins = require("../../src/coins.js");
const { createWorld, handleInput, step } = require("../../src/world.js");
const { ghostBox } = require("../../src/collision.js");

const R = cfg.coins.radius;

function overlaps(coin, box) {
  const ox = Math.min(box.r, coin.x + R) - Math.max(box.l, coin.x - R);
  const oy = Math.min(box.b, coin.y + R) - Math.max(box.t, coin.y - R);
  return ox >= 1 && oy >= 1;
}

function fill(pool, list) {
  coins.resetCoins(pool);
  list.forEach((c, i) => {
    const s = pool.items[i];
    s.x = c.x;
    s.y = c.y;
    s.live = true;
    pool.active += 1;
  });
}

// Coordinates on a 0.5 px grid so that overlap boundaries (0.5 / 1) occur often and exactly.
const grid = (lo, hi) => fc.integer({ min: lo * 2, max: hi * 2 }).map((v) => v / 2);
const coinArb = fc.record({ x: grid(-10, 110), y: grid(-10, 110) });
const boxArb = fc
  .record({ l: grid(0, 60), t: grid(0, 60), w: grid(1, 50), h: grid(1, 50) })
  .map((b) => ({ l: b.l, t: b.t, r: b.l + b.w, b: b.t + b.h }));

// Feature: language-menu-coins, Property 13: Coin collection
// **Validates: Requirements 7.1, 7.2, 7.3, 8.5**
test("Feature: language-menu-coins, Property 13: Coin collection (collect)", () => {
  fc.assert(
    fc.property(fc.array(coinArb, { maxLength: Math.min(12, cfg.coins.poolCapacity) }), boxArb, (list, box) => {
      const pool = coins.createCoinPool(cfg);
      fill(pool, list);
      const expectedLive = list.map((c) => !overlaps(c, box));
      const n = coins.collect(cfg, pool, box);
      assert.strictEqual(n, expectedLive.filter((v) => !v).length);
      list.forEach((c, i) => assert.strictEqual(pool.items[i].live, expectedLive[i]));
      assert.strictEqual(pool.active, expectedLive.filter((v) => v).length);
      assert.strictEqual(coins.collect(cfg, pool, box), 0);
    }),
    { numRuns: 200 }
  );
});

test("Feature: language-menu-coins, Property 13: Coin collection (1 px boundary)", () => {
  const box = { l: 0, t: 0, r: 34, b: 34 };
  const pool = coins.createCoinPool(cfg);
  fill(pool, [{ x: 34 + R - 0.5, y: 17 }]);
  assert.strictEqual(coins.collect(cfg, pool, box), 0);
  fill(pool, [{ x: 34 + R - 1, y: 17 }]);
  assert.strictEqual(coins.collect(cfg, pool, box), 1);
  fill(pool, [{ x: 17, y: 34 + R - 0.5 }]);
  assert.strictEqual(coins.collect(cfg, pool, box), 0);
  fill(pool, [{ x: 17, y: 34 + R - 1 }]);
  assert.strictEqual(coins.collect(cfg, pool, box), 1);
});

test("Feature: language-menu-coins, Property 13: Coin collection (step count and total clamp)", () => {
  const dt = 1 / 60;
  fc.assert(
    fc.property(
      fc.array(fc.record({ dx: grid(-40, 40), dy: grid(-40, 40) }), { maxLength: Math.min(10, cfg.coins.poolCapacity) }),
      fc.oneof(
        fc.integer({ min: 0, max: 1000 }),
        fc.integer({ min: cfg.coins.totalMax - 12, max: cfg.coins.totalMax })
      ),
      (offsets, startTotal) => {
        const world = createWorld(cfg, () => 0.5, 0, startTotal);
        const noCoin = () => 1; // never spawns a coin
        handleInput(cfg, world, 0, () => 0.5, noCoin);
        const g = world.ghost;
        const startY = g.y;
        const dxScroll = cfg.pipes.speed * dt;
        fill(world.coins, offsets.map((o) => ({ x: g.x + o.dx + dxScroll, y: startY + o.dy })));
        const before = world.coins.items.slice(0, offsets.length).map((c) => ({ x: c.x, y: c.y }));
        const countBefore = world.coinCount;

        step(cfg, world, dt, 16, () => 0.5, noCoin);

        const box = ghostBox(cfg, world.ghost, { l: 0, t: 0, r: 0, b: 0 });
        const expected = before.filter((c) => overlaps({ x: c.x - dxScroll, y: c.y }, box)).length;
        assert.strictEqual(world.coinCount - countBefore, expected);
        assert.strictEqual(world.coinTotal, Math.min(startTotal + expected, cfg.coins.totalMax));
        const live = world.coins.items.filter((c) => c.live).length;
        assert.strictEqual(live, offsets.length - expected);
        assert.strictEqual(coins.collect(cfg, world.coins, box), 0);
      }
    ),
    { numRuns: 200 }
  );
});
