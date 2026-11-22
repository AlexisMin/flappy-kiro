"use strict";
// Feature: language-menu-coins, Property 21: One action per input and no flap from controls
// **Validates: Requirements 3.10, 4.4, 10.2, 10.4, 10.5**
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const ui = require("../../src/ui.js");

const ACTIONS = ["none", "pass", "play", "quitRound", "language"];
const STATES = ["Menu", "Instructions", "Ready", "Playing", "GameOver"];
const ROUND_STATES = ["Ready", "Playing", "GameOver"];
const KEYS = ["Space", "Escape", "ArrowUp", "ArrowDown", "Enter", "KeyA", "Tab", "", "Digit1"];
const rectIds = Object.keys(cfg.ui.layout.rects);

const stateArb = fc.constantFrom(...STATES);
const langArb = fc.constantFrom(...cfg.i18n.languages);
const pointArb = fc.oneof(
  fc.record({
    x: fc.double({ min: -50, max: cfg.canvas.width + 50, noNaN: true }),
    y: fc.double({ min: -50, max: cfg.canvas.height + 50, noNaN: true })
  }),
  fc.tuple(fc.constantFrom(...rectIds), fc.double({ min: 0, max: 1, noNaN: true, maxExcluded: true }), fc.double({ min: 0, max: 1, noNaN: true, maxExcluded: true })).map(([id, fx, fy]) => {
    const r = cfg.ui.layout.rects[id];
    return { x: r.x + fx * r.w, y: r.y + fy * r.h };
  })
);
const uiArb = fc.record({
  listOpen: fc.boolean(),
  focus: fc.integer({ min: -1, max: 3 }),
  lang: langArb,
  nowMs: fc.integer({ min: 0, max: 100000 })
});

function makeUi(state, s) {
  const u = ui.createUi(cfg, s.lang);
  u.screen = state === "Menu" || state === "Instructions" ? state : "Round";
  u.listOpen = s.listOpen && !ROUND_STATES.includes(state);
  u.focus = s.focus;
  return u;
}

test("Feature: language-menu-coins, Property 21: One action per input and no flap from controls (press)", () => {
  fc.assert(
    fc.property(stateArb, uiArb, pointArb, (state, s, p) => {
      const u = makeUi(state, s);
      const visible = ui.hit(cfg, u, state, p.x, p.y);
      const a = ui.press(cfg, u, state, p.x, p.y, s.nowMs);
      assert.strictEqual(typeof a, "string");
      assert.ok(ACTIONS.includes(a), "unknown action " + a);
      if (a === "pass") {
        assert.ok(ROUND_STATES.includes(state), "pass outside round in " + state);
        assert.strictEqual(visible, null, "pass from press on control " + visible);
      }
      if (!ROUND_STATES.includes(state)) assert.notStrictEqual(a, "pass");
      if (visible !== null && ROUND_STATES.includes(state)) assert.notStrictEqual(a, "pass");
    }),
    { numRuns: 300 }
  );
});

test("Feature: language-menu-coins, Property 21: One action per input and no flap from controls (key)", () => {
  fc.assert(
    fc.property(stateArb, uiArb, fc.oneof(fc.constantFrom(...KEYS), fc.string()), (state, s, code) => {
      const u = makeUi(state, s);
      const a = ui.key(cfg, u, state, code, s.nowMs);
      assert.ok(ACTIONS.includes(a), "unknown action " + a);
      if (a === "pass") {
        assert.ok(ROUND_STATES.includes(state));
        assert.strictEqual(code, "Space");
      }
      if (!ROUND_STATES.includes(state)) {
        assert.notStrictEqual(a, "pass");
        assert.notStrictEqual(a, "quitRound");
        assert.notStrictEqual(a, "language");
        if (code === "Space") assert.strictEqual(a, "none");
      }
    }),
    { numRuns: 300 }
  );
});
