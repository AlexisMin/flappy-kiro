"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const ui = require("../../src/ui.js");

// Feature: language-menu-coins, Property 22: Language list state machine
// **Validates: Requirements 1.5, 1.7, 10.8, 10.9**

const TAG = "Feature: language-menu-coins, Property 22: Language list state machine";
const rects = cfg.ui.layout.rects;
const listOrder = cfg.ui.layout.listOrder;
const langs = cfg.i18n.languages;

const stateArb = fc.constantFrom("Menu", "Instructions");
const langArb = fc.constantFrom(...langs);
const centre = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

function make(state, lang, open) {
  const u = ui.createUi(cfg, lang);
  u.screen = state;
  u.listOpen = open;
  return u;
}

function inAnyRow(x, y) {
  return listOrder.some((id) => {
    const r = rects[id];
    return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
  });
}

test(TAG + " (selector opens, five rows, current language marked once)", () => {
  assert.strictEqual(listOrder.length, 5);
  assert.strictEqual(langs.length, 5);
  fc.assert(
    fc.property(stateArb, langArb, (state, lang) => {
      const u = make(state, lang, false);
      const p = centre(rects.selector);
      const action = ui.press(cfg, u, state, p.x, p.y, 0);
      assert.strictEqual(action, "none");
      assert.strictEqual(u.listOpen, true);
      assert.strictEqual(u.lang, lang);
      assert.strictEqual(u.screen, state);
      assert.strictEqual(langs.filter((c) => c === u.lang).length, 1);
      assert.strictEqual(langs.indexOf(u.lang), langs.indexOf(lang));
    }),
    { numRuns: 100 }
  );
});

test(TAG + " (pressing a row selects it and closes)", () => {
  fc.assert(
    fc.property(stateArb, langArb, fc.integer({ min: 0, max: 4 }), fc.double({ min: 0, max: 0.999, noNaN: true }), fc.double({ min: 0, max: 0.999, noNaN: true }), (state, lang, row, fx, fy) => {
      const u = make(state, lang, true);
      const r = rects[listOrder[row]];
      const action = ui.press(cfg, u, state, r.x + fx * r.w, r.y + fy * r.h, 0);
      assert.strictEqual(action, "language");
      assert.strictEqual(u.lang, langs[row]);
      assert.strictEqual(u.listOpen, false);
      assert.strictEqual(u.screen, state);
    }),
    { numRuns: 100 }
  );
});

test(TAG + " (pressing elsewhere closes, returns none, nothing else changes)", () => {
  fc.assert(
    fc.property(
      stateArb,
      langArb,
      fc.integer({ min: -20, max: cfg.canvas.width + 20 }),
      fc.integer({ min: -20, max: cfg.canvas.height + 20 }),
      (state, lang, x, y) => {
        fc.pre(!inAnyRow(x, y));
        const u = make(state, lang, true);
        const action = ui.press(cfg, u, state, x, y, 0);
        assert.strictEqual(action, "none");
        assert.strictEqual(u.listOpen, false);
        assert.strictEqual(u.lang, lang);
        assert.strictEqual(u.screen, state);
        assert.strictEqual(u.goodbyeUntil, 0);
      }
    ),
    { numRuns: 200 }
  );
});

test(TAG + " (pressing the selector with the list open closes it, language unchanged)", () => {
  fc.assert(
    fc.property(stateArb, langArb, (state, lang) => {
      const u = make(state, lang, true);
      const p = centre(rects.selector);
      const action = ui.press(cfg, u, state, p.x, p.y, 0);
      assert.strictEqual(action, "none");
      assert.strictEqual(u.listOpen, false);
      assert.strictEqual(u.lang, lang);
      assert.strictEqual(u.screen, state);
    }),
    { numRuns: 100 }
  );
});
