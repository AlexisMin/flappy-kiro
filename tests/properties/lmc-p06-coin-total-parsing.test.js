"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const { parseCoinTotal } = require("../../src/score.js");

// Feature: language-menu-coins, Property 6: Coin total parsing
// **Validates: Requirements 8.1, 8.2**
test("Feature: language-menu-coins, Property 6: Coin total parsing", () => {
  const max = cfg.coins.totalMax;
  const opts = { numRuns: 200 };
  const canonical = /^(0|[1-9][0-9]*)$/;

  // Canonical integers in range parse to their value.
  fc.assert(
    fc.property(fc.integer({ min: 0, max }), (n) => {
      assert.strictEqual(parseCoinTotal(cfg, String(n)), n);
    }),
    opts
  );

  // Above the ceiling returns 0.
  fc.assert(
    fc.property(fc.integer({ min: max + 1, max: Number.MAX_SAFE_INTEGER }), (n) => {
      assert.strictEqual(parseCoinTotal(cfg, String(n)), 0);
    }),
    opts
  );

  // Negative, signed, leading zero, whitespace, decimal and exponent forms return 0.
  fc.assert(
    fc.property(fc.integer({ min: 1, max }), (n) => {
      const s = String(n);
      for (const bad of ["-" + s, "+" + s, "0" + s, " " + s, s + " ", s + ".0", s + "e0", "0x" + s]) {
        assert.strictEqual(parseCoinTotal(cfg, bad), 0);
      }
    }),
    opts
  );

  // Arbitrary strings and null: integer iff canonical and in range, else 0.
  fc.assert(
    fc.property(
      fc.oneof(fc.string(), fc.stringMatching(/^[0-9]{0,12}$/), fc.constant(null), fc.constant("")),
      (s) => {
        const valid = typeof s === "string" && canonical.test(s) && Number(s) <= max;
        assert.strictEqual(parseCoinTotal(cfg, s), valid ? Number(s) : 0);
      }
    ),
    opts
  );

  assert.strictEqual(parseCoinTotal(cfg, null), 0);
  assert.strictEqual(parseCoinTotal(cfg, "0"), 0);
  assert.strictEqual(parseCoinTotal(cfg, String(max)), max);
  assert.strictEqual(parseCoinTotal(cfg, String(max + 1)), 0);
});
