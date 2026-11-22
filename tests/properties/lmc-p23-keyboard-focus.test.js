"use strict";
// Feature: language-menu-coins, Property 23: Keyboard focus
// **Validates: Requirements 10.6, 10.7**
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const ui = require("../../src/ui.js");

const RUNS = { numRuns: 200 };
const BUTTONS = ["play", "instructions", "quit"];
const arrows = fc.array(fc.constantFrom("ArrowUp", "ArrowDown"), { maxLength: 40 });

function applyModel(pos, code) {
  if (code === "ArrowDown") return pos < 0 ? 0 : (pos + 1) % 3;
  return pos < 0 ? 2 : (pos + 2) % 3;
}

test("Feature: language-menu-coins, Property 23: Keyboard focus - arrows wrap per model", () => {
  fc.assert(
    fc.property(arrows, (seq) => {
      const u = ui.createUi(cfg);
      let pos = -1;
      for (const code of seq) {
        assert.strictEqual(ui.key(cfg, u, "Menu", code, 0), "none");
        pos = applyModel(pos, code);
        assert.strictEqual(u.focus, pos);
      }
    }),
    RUNS
  );
});

test("Feature: language-menu-coins, Property 23: Keyboard focus - Up then Down restores focus", () => {
  fc.assert(
    fc.property(arrows, (seq) => {
      const u = ui.createUi(cfg);
      for (const code of seq) ui.key(cfg, u, "Menu", code, 0);
      if (u.focus < 0) ui.key(cfg, u, "Menu", "ArrowDown", 0);
      const before = u.focus;
      ui.key(cfg, u, "Menu", "ArrowUp", 0);
      ui.key(cfg, u, "Menu", "ArrowDown", 0);
      assert.strictEqual(u.focus, before);
      ui.key(cfg, u, "Menu", "ArrowDown", 0);
      ui.key(cfg, u, "Menu", "ArrowUp", 0);
      assert.strictEqual(u.focus, before);
    }),
    RUNS
  );
});

test("Feature: language-menu-coins, Property 23: Keyboard focus - Enter activates focused button once", () => {
  fc.assert(
    fc.property(arrows, fc.integer({ min: 0, max: 100000 }), (seq, now) => {
      const u = ui.createUi(cfg);
      for (const code of seq) ui.key(cfg, u, "Menu", code, 0);
      const focus = u.focus;
      const result = ui.key(cfg, u, "Menu", "Enter", now);
      if (focus < 0) {
        assert.strictEqual(result, "none");
        assert.strictEqual(u.screen, "Menu");
        assert.strictEqual(u.goodbyeUntil, 0);
        assert.strictEqual(u.focus, -1);
        return;
      }
      const id = BUTTONS[focus];
      // Reference: the pointer press path on the same button.
      const r = cfg.ui.layout.rects[id];
      const ref = ui.createUi(cfg);
      const refResult = ui.press(cfg, ref, "Menu", r.x + r.w / 2, r.y + r.h / 2, now);
      assert.strictEqual(result, refResult);
      assert.strictEqual(u.screen, ref.screen);
      assert.strictEqual(u.goodbyeUntil, ref.goodbyeUntil);
      if (id === "play") assert.strictEqual(result, "play");
      if (id === "instructions") assert.strictEqual(u.screen, "Instructions");
      if (id === "quit") assert.strictEqual(u.goodbyeUntil, now + cfg.ui.goodbyeMs);
    }),
    RUNS
  );
});

test("Feature: language-menu-coins, Property 23: Keyboard focus - Instructions focus stays on Back and Enter returns to Menu", () => {
  fc.assert(
    fc.property(arrows, (seq) => {
      const u = ui.createUi(cfg);
      u.screen = "Instructions";
      for (const code of seq) {
        ui.key(cfg, u, "Instructions", code, 0);
        assert.strictEqual(u.focus, 0);
      }
      if (seq.length === 0) {
        assert.strictEqual(ui.key(cfg, u, "Instructions", "Enter", 0), "none");
        assert.strictEqual(u.screen, "Instructions");
        return;
      }
      ui.key(cfg, u, "Instructions", "Enter", 0);
      assert.strictEqual(u.screen, "Menu");
    }),
    RUNS
  );
});
