"use strict";
// Feature: language-menu-coins, Property 19: Layout invariants
// **Validates: Requirements 1.2, 3.2, 3.4, 4.3**
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { createConfig } = require("../../src/config.js");

const W = 480;
const H = 640;
const GROUND_TOP = createConfig().canvas.groundTop;

const overridesArb = fc.record({
  button: fc.record({
    width: fc.integer({ min: 20, max: 520 }),
    height: fc.integer({ min: 20, max: 200 }),
    gap: fc.integer({ min: 0, max: 100 })
  }),
  selector: fc.record({
    x: fc.integer({ min: 0, max: 60 }),
    y: fc.integer({ min: 0, max: 60 }),
    width: fc.integer({ min: 20, max: 300 }),
    height: fc.integer({ min: 20, max: 80 }),
    rowHeight: fc.integer({ min: 20, max: 80 })
  }),
  quitRound: fc.record({
    width: fc.integer({ min: 20, max: 200 }),
    height: fc.integer({ min: 20, max: 120 }),
    margin: fc.integer({ min: 0, max: 40 })
  })
});

// Independent oracle: do the overrides satisfy every layout rule?
function rulesHold(o) {
  const b = o.button;
  const s = o.selector;
  const q = o.quitRound;
  if (b.width < 44 || b.height < 44 || b.gap < 8) return false;
  if (q.width < 44 || q.height < 44) return false;
  const left = (W - b.width) / 2;
  if (left < 0) return false;
  const stack = 3 * b.height + 2 * b.gap;
  const top = H / 2 - stack / 2;
  if (top < 0 || top + stack > H) return false;
  if (Math.abs(top + stack / 2 - H / 2) > 32) return false;
  if (b.height > 0 && GROUND_TOP - 16 - b.height < 0) return false;
  // selector and language list
  if (s.x + s.width > W) return false;
  if (s.y + s.height + 5 * s.rowHeight > H) return false;
  // Quit-in-round
  if (W - q.width - q.margin < 0) return false;
  if (GROUND_TOP - q.margin - q.height < 0) return false;
  return true;
}

test("Feature: language-menu-coins, Property 19: Layout invariants", () => {
  fc.assert(
    fc.property(overridesArb, (o) => {
      let cfg = null;
      let err = null;
      try {
        cfg = createConfig({ ui: o });
      } catch (e) {
        err = e;
      }
      if (err) {
        // Overrides that break a rule must be rejected; valid ones must not be.
        assert.ok(!rulesHold(o), "valid overrides were rejected: " + err.message);
        assert.match(err.message, /createConfig/);
        return;
      }
      assert.ok(rulesHold(o), "rule-breaking overrides were accepted");
      const r = cfg.ui.layout.rects;
      Object.keys(r).forEach((id) => {
        const x = r[id];
        assert.ok(x.x >= 0 && x.y >= 0 && x.x + x.w <= W && x.y + x.h <= H, id + " outside canvas");
      });
      const [p, i, qt] = [r.play, r.instructions, r.quit];
      assert.ok(p.y < i.y && i.y < qt.y, "menu order");
      [p, i, qt].forEach((m) => {
        assert.ok(Math.abs(m.x + m.w / 2 - 240) <= 1, "centre x");
        assert.ok(m.w >= 44 && m.h >= 44, "min touch");
      });
      assert.ok(i.y - (p.y + p.h) >= 8 && qt.y - (i.y + i.h) >= 8, "gap");
      const mid = (p.y + qt.y + qt.h) / 2;
      assert.ok(Math.abs(mid - 320) <= 32, "group centre");
      assert.ok(r.quitRound.y + r.quitRound.h <= cfg.canvas.groundTop, "quitRound above ground");
    }),
    { numRuns: 300 }
  );
});
