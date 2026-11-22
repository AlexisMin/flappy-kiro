"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: base } = require("../../src/config.js");
const { createCoinPool, spawnForPipe } = require("../../src/coins.js");

// Feature: language-menu-coins, Property 9: Coin spawn placement
// **Validates: Requirements 6.1, 6.5**
test("Feature: language-menu-coins, Property 9: Coin spawn placement", () => {
  const unit = { min: 0, max: 1, noNaN: true, maxExcluded: true };
  fc.assert(
    fc.property(
      fc.double({ min: 0, max: 600, noNaN: true }), // pipe.x
      fc.double({ min: 0, max: 300, noNaN: true }), // pipe.gapTop
      fc.double({ min: 1, max: 40, noNaN: true }), // radius
      fc.double({ min: 0, max: 40, noNaN: true }), // edgePadding
      fc.double({ min: 0, max: 1, noNaN: true }), // spawnChance
      fc.double(unit),
      fc.double(unit),
      (px, gapTop, radius, edgePadding, spawnChance, u1, u2) => {
        fc.pre(2 * (radius + edgePadding) <= base.pipes.gapHeight);
        const cfg = {
          pipes: base.pipes,
          coins: Object.assign({}, base.coins, { radius, edgePadding, spawnChance })
        };
        const pool = createCoinPool(cfg);
        const draws = [u1, u2];
        let calls = 0;
        const rng = () => draws[calls++];
        const pipe = { x: px, gapTop };
        const added = spawnForPipe(cfg, pool, pipe, rng);
        const live = pool.items.filter((c) => c.live);
        assert.ok(live.length <= 1);
        assert.strictEqual(pool.active, live.length);
        if (u1 >= spawnChance) {
          assert.strictEqual(added, false);
          assert.strictEqual(live.length, 0);
        } else {
          assert.strictEqual(added, true);
          assert.strictEqual(live.length, 1);
          const c = live[0];
          assert.strictEqual(c.x, px + cfg.pipes.width / 2);
          const inset = radius + edgePadding;
          const lo = gapTop + inset;
          const hi = gapTop + cfg.pipes.gapHeight - inset;
          assert.ok(c.y >= lo && c.y <= hi, `y ${c.y} outside [${lo}, ${hi}]`);
        }
      }
    ),
    { numRuns: 200 }
  );
});
