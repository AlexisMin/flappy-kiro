"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const coins = require("../../src/coins.js");

// Feature: language-menu-coins, Property 10: Coin scrolling and culling
// **Validates: Requirements 6.2, 6.3**
test("Feature: language-menu-coins, Property 10: Coin scrolling and culling", () => {
  const slotArb = fc.record({
    live: fc.boolean(),
    x: fc.double({ min: -300, max: 1500, noNaN: true }),
    y: fc.double({ min: 0, max: 600, noNaN: true })
  });
  const slotsArb = fc.array(slotArb, { minLength: 0, maxLength: cfg.coins.poolCapacity });
  const dtArb = fc.double({ min: 0, max: 5, noNaN: true });

  fc.assert(
    fc.property(slotsArb, dtArb, (slots, rawDt) => {
      const pool = coins.createCoinPool(cfg);
      slots.forEach((s, i) => {
        pool.items[i].live = s.live;
        pool.items[i].x = s.x;
        pool.items[i].y = s.y;
        if (s.live) pool.active += 1;
      });
      const before = pool.items.map((c) => ({ x: c.x, y: c.y, live: c.live }));
      const dt = Math.min(rawDt, cfg.physics.maxDt);
      const dx = cfg.pipes.speed * dt;

      coins.scroll(cfg, pool, dt);
      pool.items.forEach((c, i) => {
        if (before[i].live) {
          assert.ok(Math.abs(c.x - (before[i].x - dx)) < 1e-9);
          assert.strictEqual(c.y, before[i].y);
          assert.strictEqual(c.live, true);
        } else {
          assert.strictEqual(c.x, before[i].x);
        }
      });

      const afterScroll = pool.items.map((c) => ({ x: c.x, live: c.live }));
      coins.cull(cfg, pool);
      const r = cfg.coins.radius;
      let liveCount = 0;
      pool.items.forEach((c, i) => {
        if (afterScroll[i].live) {
          const offscreen = afterScroll[i].x + r < 0;
          assert.strictEqual(c.live, !offscreen);
        } else {
          assert.strictEqual(c.live, false);
        }
        if (c.live) {
          liveCount += 1;
          assert.ok(c.x + r >= 0);
        }
      });
      assert.strictEqual(pool.active, liveCount);
    }),
    { numRuns: 200 }
  );
});
