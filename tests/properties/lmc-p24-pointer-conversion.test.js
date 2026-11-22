"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const { toLogical, fitCanvas } = require("../../src/view.js");

// Feature: language-menu-coins, Property 24: Pointer coordinate conversion
// **Validates: Requirements 10.1, 10.10**

const rectIds = Object.keys(cfg.ui.layout.rects);

// Displayed canvas rect: size 240x320..1920x2560 (aspect-preserving or free), arbitrary offset.
const rectArb = fc.record({
  left: fc.double({ min: -500, max: 3000, noNaN: true }),
  top: fc.double({ min: -500, max: 3000, noNaN: true }),
  width: fc.double({ min: 240, max: 1920, noNaN: true }),
  height: fc.double({ min: 320, max: 2560, noNaN: true })
});

test("Feature: language-menu-coins, Property 24: Pointer coordinate conversion (round trip)", () => {
  fc.assert(
    fc.property(
      rectArb,
      fc.double({ min: 0, max: 1, noNaN: true }),
      fc.double({ min: 0, max: 1, noNaN: true }),
      (rect, fx, fy) => {
        const cx = rect.left + fx * rect.width;
        const cy = rect.top + fy * rect.height;
        const out = { x: 0, y: 0 };
        const res = toLogical(cfg, rect, cx, cy, out);
        assert.strictEqual(res, out);
        // Scale back to client space.
        const backX = rect.left + (out.x * rect.width) / cfg.canvas.width;
        const backY = rect.top + (out.y * rect.height) / cfg.canvas.height;
        const sx = rect.width / cfg.canvas.width;
        const sy = rect.height / cfg.canvas.height;
        assert.ok(Math.abs(backX - cx) / sx <= 1);
        assert.ok(Math.abs(backY - cy) / sy <= 1);
        assert.ok(out.x >= -1e-6 && out.x <= cfg.canvas.width + 1e-6);
        assert.ok(out.y >= -1e-6 && out.y <= cfg.canvas.height + 1e-6);
      }
    ),
    { numRuns: 200 }
  );
});

test("Feature: language-menu-coins, Property 24: Pointer coordinate conversion (rect centres, fitted canvas)", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 240, max: 1920 }),
      fc.integer({ min: 320, max: 2560 }),
      fc.double({ min: -300, max: 300, noNaN: true }),
      fc.double({ min: -300, max: 300, noNaN: true }),
      fc.constantFrom.apply(fc, rectIds),
      (winW, winH, left, top, id) => {
        const fit = fitCanvas(cfg, winW, winH);
        const rect = { left, top, width: fit.cssW, height: fit.cssH };
        const r = cfg.ui.layout.rects[id];
        const lx = r.x + r.w / 2;
        const ly = r.y + r.h / 2;
        const clientX = left + (lx * rect.width) / cfg.canvas.width;
        const clientY = top + (ly * rect.height) / cfg.canvas.height;
        const out = { x: 0, y: 0 };
        toLogical(cfg, rect, clientX, clientY, out);
        assert.ok(Math.abs(out.x - lx) <= 1, id + " x " + out.x + " vs " + lx);
        assert.ok(Math.abs(out.y - ly) <= 1, id + " y " + out.y + " vs " + ly);
        assert.ok(out.x >= r.x && out.x <= r.x + r.w, id + " x inside rect");
        assert.ok(out.y >= r.y && out.y <= r.y + r.h, id + " y inside rect");
      }
    ),
    { numRuns: 300 }
  );
});

test("Feature: language-menu-coins, Property 24: Pointer coordinate conversion (rect centres, free CSS size)", () => {
  fc.assert(
    fc.property(rectArb, fc.constantFrom.apply(fc, rectIds), (rect, id) => {
      const r = cfg.ui.layout.rects[id];
      const lx = r.x + r.w / 2;
      const ly = r.y + r.h / 2;
      const clientX = rect.left + (lx * rect.width) / cfg.canvas.width;
      const clientY = rect.top + (ly * rect.height) / cfg.canvas.height;
      const out = { x: 0, y: 0 };
      toLogical(cfg, rect, clientX, clientY, out);
      assert.ok(Math.abs(out.x - lx) <= 1);
      assert.ok(Math.abs(out.y - ly) <= 1);
      assert.ok(out.x >= r.x && out.x <= r.x + r.w);
      assert.ok(out.y >= r.y && out.y <= r.y + r.h);
    }),
    { numRuns: 300 }
  );
});
