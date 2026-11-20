"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const pool = require("../../src/pool.js");
const pipes = require("../../src/pipes.js");

// Feature: flappy-kiro, Property 8: Pipe spawn spacing
// **Validates: Requirements 4.3**
test("Feature: flappy-kiro, Property 8: Pipe spawn spacing", () => {
  const frameArb = fc.record({
    dt: fc.double({ min: 0.001, max: cfg.physics.maxDt, noNaN: true }),
    r: fc.double({ min: 0, max: 0.999999, noNaN: true })
  });

  fc.assert(
    fc.property(fc.array(frameArb, { minLength: 1, maxLength: 600 }), (frames) => {
      const p = pool.createPipePool(cfg);
      let spawns = 0;
      for (const f of frames) {
        pipes.scroll(cfg, p, f.dt);
        pipes.cull(cfg, p);

        const before = p.count;
        const prevX = before > 0 ? pool.at(p, before - 1).x : null;
        pipes.maybeSpawn(cfg, p, () => f.r);

        if (p.count > before) {
          spawns += 1;
          const fresh = pool.at(p, p.count - 1);
          assert.strictEqual(fresh.x, cfg.canvas.width, "new pipe spawns at x = WIDTH");
          if (prevX !== null) {
            const dist = fresh.x - prevX;
            assert.ok(dist >= cfg.pipes.spacing, "spacing " + dist + " >= " + cfg.pipes.spacing);
            assert.ok(dist < cfg.pipes.spacing + 12, "spacing " + dist + " < " + (cfg.pipes.spacing + 12));
          }
        }
      }
      assert.ok(spawns >= 1, "first frame spawns a pipe");
    }),
    { numRuns: 200 }
  );
});
