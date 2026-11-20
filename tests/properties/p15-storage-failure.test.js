"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const { ScoreStore } = require("../../src/storage.js");

function boom() {
  throw new Error("storage blocked");
}

const providers = [
  () => boom(), // provider itself throws
  () => ({ getItem: boom, setItem: boom }), // reads and writes throw
];

// Feature: flappy-kiro, Property 15: Storage failure keeps the in-memory high score
// **Validates: Requirements 7.5, 7.6**
test("Feature: flappy-kiro, Property 15: Storage failure keeps the in-memory high score", () => {
  const opArb = fc.oneof(
    fc.record({ op: fc.constant("save"), v: fc.integer({ min: 0, max: cfg.score.highMax }) }),
    fc.constant({ op: "load" })
  );
  fc.assert(
    fc.property(
      fc.constantFrom(0, 1),
      fc.array(opArb, { minLength: 0, maxLength: 50 }),
      (pi, ops) => {
        const store = new ScoreStore(cfg, providers[pi]);
        let expected = 0;
        assert.strictEqual(store.get(), 0);
        for (const o of ops) {
          if (o.op === "save") {
            assert.doesNotThrow(() => store.save(o.v));
            expected = o.v;
          } else {
            let r;
            assert.doesNotThrow(() => { r = store.load(); });
            assert.strictEqual(r, expected);
          }
          assert.strictEqual(store.get(), expected);
        }
      }
    ),
    { numRuns: 200 }
  );
});
