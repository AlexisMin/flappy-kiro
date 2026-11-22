"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const { formatScore } = require("../../src/score.js");

const DIGITS = /^(0|[1-9][0-9]*)$/;

// Feature: flappy-kiro, Property 16: Score display format
// **Validates: Requirements 6.4, 9.7, 9.8**
// Labels come from cfg.texts, so this check holds for any display language.
test("Feature: flappy-kiro, Property 16: Score display format", () => {
  const max = Math.max(cfg.score.highMax, 1000000);
  const arb = fc.oneof(fc.nat(max), fc.integer({ min: 1000, max: 99999999 }));
  const { scoreLabel, highLabel } = cfg.texts;
  fc.assert(
    fc.property(arb, arb, (score, high) => {
      const out = formatScore(cfg, score, high);
      assert.strictEqual(out, scoreLabel + String(score) + highLabel + String(high));
      assert.ok(out.startsWith(scoreLabel));
      const rest = out.slice(scoreLabel.length);
      const i = rest.indexOf(highLabel);
      assert.ok(i > 0);
      assert.match(rest.slice(0, i), DIGITS);
      assert.match(rest.slice(i + highLabel.length), DIGITS);
      assert.ok(!out.includes(","));
    }),
    { numRuns: 200 }
  );
});
