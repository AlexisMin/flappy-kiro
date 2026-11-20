"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const { createPipePool, at } = require("../../src/pool.js");
const { spawnPipe } = require("../../src/pipes.js");

// Feature: flappy-kiro, Property 9: Gap placement
// **Validates: Requirements 4.4, 4.5**
test("Feature: flappy-kiro, Property 9: Gap placement", () => {
  fc.assert(
    fc.property(fc.double({ min: 0, max: 1, noNaN: true, maxExcluded: true }), (r) => {
      const pool = createPipePool(cfg);
      assert.strictEqual(spawnPipe(cfg, pool, () => r), true);
      const p = at(pool, 0);
      const gapTop = p.gapTop;
      const gapBottom = gapTop + cfg.pipes.gapHeight;
      assert.strictEqual(cfg.pipes.gapHeight, 160);
      assert.ok(gapTop >= 40, `gap top ${gapTop} < 40 below canvas top`);
      assert.ok(
        gapBottom <= cfg.canvas.groundTop - 40,
        `gap bottom ${gapBottom} too close to ground top ${cfg.canvas.groundTop}`
      );
    }),
    { numRuns: 200 }
  );
});
