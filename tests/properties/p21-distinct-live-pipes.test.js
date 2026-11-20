"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const pool = require("../../src/pool.js");
const pipes = require("../../src/pipes.js");

// Feature: flappy-kiro, Property 21: Live pipes are distinct and slots are never replaced
// **Validates: Requirements 4.3, 4.6, 6.2**
test("Feature: flappy-kiro, Property 21: Live pipes are distinct and slots are never replaced", () => {
  const opArb = fc.oneof(
    fc.constant({ op: "acquire" }),
    fc.constant({ op: "release" }),
    fc.constant({ op: "reset" }),
    fc.record({ op: fc.constant("spawn"), r: fc.double({ min: 0, max: 0.999999, noNaN: true }) }),
    fc.record({ op: fc.constant("maybeSpawn"), r: fc.double({ min: 0, max: 0.999999, noNaN: true }) }),
    fc.record({ op: fc.constant("scroll"), dt: fc.double({ min: 0, max: 0.05, noNaN: true }) }),
    fc.constant({ op: "cull" })
  );

  fc.assert(
    fc.property(fc.array(opArb, { minLength: 0, maxLength: 300 }), (ops) => {
      const p = pool.createPipePool(cfg);
      const original = p.items.slice();
      const originalSet = new Set(original);
      assert.strictEqual(originalSet.size, original.length, "initial slots distinct");

      for (const o of ops) {
        switch (o.op) {
          case "acquire": {
            const s = pool.acquire(p);
            if (s !== null) {
              s.x = cfg.canvas.width;
            }
            break;
          }
          case "release": pool.releaseOldest(p); break;
          case "reset": pool.resetPool(p); break;
          case "spawn": pipes.spawnPipe(cfg, p, () => o.r); break;
          case "maybeSpawn": pipes.maybeSpawn(cfg, p, () => o.r); break;
          case "scroll": pipes.scroll(cfg, p, o.dt); break;
          case "cull": pipes.cull(cfg, p); break;
        }

        assert.strictEqual(p.items.length, original.length, "capacity unchanged");
        for (let i = 0; i < original.length; i++) {
          assert.strictEqual(p.items[i], original[i], "slot object replaced at " + i);
        }
        const live = [];
        for (let i = 0; i < p.count; i++) live.push(pool.at(p, i));
        assert.strictEqual(new Set(live).size, live.length, "live pipes distinct");
        for (const s of live) {
          assert.ok(originalSet.has(s), "live pipe is an original slot");
          assert.strictEqual(s.live, true);
        }
        assert.strictEqual(p.items.filter((s) => s.live).length, p.count, "count matches live slots");
      }
    }),
    { numRuns: 200 }
  );
});
