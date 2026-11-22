"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const ui = require("../../src/ui.js");
const worldApi = require("../../src/world.js");

// Feature: language-menu-coins, Property 2: Language change preserves game state
// **Validates: Requirements 1.12, 5.7**

const TAG = "Feature: language-menu-coins, Property 2: Language change preserves game state";
const rects = cfg.ui.layout.rects;
const listOrder = cfg.ui.layout.listOrder;
const langs = cfg.i18n.languages;

const screenArb = fc.constantFrom("Menu", "Instructions");
const langArb = fc.constantFrom(...langs);
const worldStateArb = fc.constantFrom("Ready", "Playing", "GameOver");
const countArb = fc.integer({ min: 0, max: 999999999 });

function snapshot(w) {
  return {
    state: w.state,
    score: w.score,
    high: w.high,
    coinCount: w.coinCount,
    coinTotal: w.coinTotal,
    gameOverAt: w.gameOverAt,
    ghost: { x: w.ghost.x, y: w.ghost.y, vy: w.ghost.vy },
    pipes: w.pipes.active,
    coinsActive: w.coins.active
  };
}

function build(wState, score, high, coinCount, coinTotal) {
  const w = worldApi.createWorld(cfg, () => 0.5, high, coinTotal);
  w.state = wState;
  w.score = score;
  w.coinCount = coinCount;
  return w;
}

const base = fc.record({
  screen: screenArb,
  from: langArb,
  to: langArb,
  wState: worldStateArb,
  score: countArb,
  high: countArb,
  coinCount: countArb,
  coinTotal: countArb
});

test(TAG + " (selectLanguage)", () => {
  fc.assert(
    fc.property(base, fc.boolean(), (a, open) => {
      const w = build(a.wState, a.score, a.high, a.coinCount, a.coinTotal);
      const u = ui.createUi(cfg, a.from);
      u.screen = a.screen;
      u.listOpen = open;
      const before = snapshot(w);
      ui.selectLanguage(cfg, u, a.to);
      assert.deepStrictEqual(snapshot(w), before);
      assert.strictEqual(u.screen, a.screen);
      assert.strictEqual(u.lang, a.to);
      assert.strictEqual(u.listOpen, false);
    }),
    { numRuns: 100 }
  );
});

test(TAG + " (pressing a list row)", () => {
  fc.assert(
    fc.property(base, fc.integer({ min: 0, max: 4 }), (a, row) => {
      const w = build(a.wState, a.score, a.high, a.coinCount, a.coinTotal);
      const u = ui.createUi(cfg, a.from);
      u.screen = a.screen;
      u.listOpen = true;
      const r = rects[listOrder[row]];
      const before = snapshot(w);
      const action = ui.press(cfg, u, a.screen, r.x + r.w / 2, r.y + r.h / 2, 0);
      assert.strictEqual(action, "language");
      assert.deepStrictEqual(snapshot(w), before);
      assert.strictEqual(u.screen, a.screen);
      assert.strictEqual(u.lang, langs[row]);
      assert.strictEqual(u.listOpen, false);
    }),
    { numRuns: 100 }
  );
});
