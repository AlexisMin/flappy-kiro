"use strict";
// Feature: language-menu-coins, Property 20: Hit testing returns the topmost visible control
// **Validates: Requirements 1.3, 3.9, 3.12, 5.8, 10.3**
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const ui = require("../../src/ui.js");

const rects = cfg.ui.layout.rects;
const STATES = ["Menu", "Instructions", "Ready", "Playing", "GameOver"];
const ids = Object.keys(rects);
const W = cfg.canvas.width;
const H = cfg.canvas.height;

// Independent reference: build the draw list bottom-to-top, last containing rect wins.
function contains(r, x, y) {
  return !(x < r.x || y < r.y || x >= r.x + r.w || y >= r.y + r.h);
}
function reference(state, listOpen, x, y) {
  const base = {
    Menu: ["play", "instructions", "quit", "selector"],
    Instructions: ["back", "selector"],
    Ready: ["quitRound"],
    GameOver: ["quitRound"],
    Playing: []
  }[state];
  const drawn = base.slice();
  if (listOpen && (state === "Menu" || state === "Instructions")) {
    for (let i = 0; i < 5; i += 1) drawn.push("lang" + i);
  }
  let found = null;
  for (const id of drawn) if (contains(rects[id], x, y)) found = id;
  return found;
}

// Coordinates: anywhere on/around the canvas, plus values on rect edges (half-open boundaries).
const edgeXs = [];
const edgeYs = [];
for (const id of ids) {
  const r = rects[id];
  for (const d of [-1, 0, 1]) {
    edgeXs.push(r.x + d, r.x + r.w + d);
    edgeYs.push(r.y + d, r.y + r.h + d);
  }
}
const coord = (max, edges) =>
  fc.oneof(
    fc.double({ min: -20, max: max + 20, noNaN: true }),
    fc.integer({ min: -20, max: max + 20 }),
    fc.constantFrom(...edges)
  );
const pointArb = fc.record({ x: coord(W, edgeXs), y: coord(H, edgeYs) });

test("Feature: language-menu-coins, Property 20: Hit testing returns the topmost visible control", () => {
  fc.assert(
    fc.property(fc.constantFrom(...STATES), fc.boolean(), pointArb, (state, listOpen, p) => {
      const u = ui.createUi(cfg);
      u.listOpen = listOpen;
      const got = ui.hit(cfg, u, state, p.x, p.y);
      assert.strictEqual(got, reference(state, listOpen, p.x, p.y));

      if (state === "Playing") assert.strictEqual(got, null);
      if (state === "Ready" || state === "GameOver" || state === "Playing") {
        assert.ok(got === null || got === "quitRound");
      }

      if (state === "Menu" || state === "Instructions") {
        // Points outside every visible control change no state and give "none".
        const outsideAll = ids.every((id) => !contains(rects[id], p.x, p.y));
        if (outsideAll) {
          const v = ui.createUi(cfg);
          const before = JSON.stringify(v);
          assert.strictEqual(ui.press(cfg, v, state, p.x, p.y, 0), "none");
          assert.strictEqual(JSON.stringify(v), before);
        }
      }
    }),
    { numRuns: 300 }
  );
});

test("Property 20: list rows are returned above the selector and buttons when open", () => {
  fc.assert(
    fc.property(fc.constantFrom("Menu", "Instructions"), fc.integer({ min: 0, max: 4 }), (state, row) => {
      const r = rects["lang" + row];
      const u = ui.createUi(cfg);
      u.listOpen = true;
      assert.strictEqual(ui.hit(cfg, u, state, r.x + r.w / 2, r.y + r.h / 2), "lang" + row);
      u.listOpen = false;
      assert.notStrictEqual(ui.hit(cfg, u, state, r.x + r.w / 2, r.y + r.h / 2), "lang" + row);
    }),
    { numRuns: 100 }
  );
});
