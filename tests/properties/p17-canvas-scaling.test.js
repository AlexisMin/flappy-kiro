"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const { fitCanvas } = require("../../src/view.js");

// Feature: flappy-kiro, Property 17: Canvas scaling
// **Validates: Requirements 9.9**
test("Feature: flappy-kiro, Property 17: Canvas scaling", () => {
  const dim = fc.double({ min: 1, max: 10000, noNaN: true });
  const ratio = cfg.canvas.width / cfg.canvas.height;
  fc.assert(
    fc.property(dim, dim, (winW, winH) => {
      const r = fitCanvas(cfg, winW, winH);
      assert.ok(r.cssW > 0 && r.cssH > 0);
      assert.ok(Math.abs(r.cssW / r.cssH - ratio) < 1e-9);
      assert.ok(r.cssW <= winW * (1 + 1e-12));
      assert.ok(r.cssH <= winH * (1 + 1e-12));
      // fits tightly: at least one dimension fills the window
      assert.ok(Math.abs(r.cssW - winW) < 1e-6 * winW || Math.abs(r.cssH - winH) < 1e-6 * winH);
    }),
    { numRuns: 200 }
  );
});
