"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { CONFIG: cfg } = require("../src/config.js");
const ui = require("../src/ui.js");

const rects = cfg.ui.layout.rects;
function centre(id) {
  const r = rects[id];
  return [r.x + r.w / 2, r.y + r.h / 2];
}
function pressId(u, state, id, now) {
  const [x, y] = centre(id);
  return ui.press(cfg, u, state, x, y, now === undefined ? 0 : now);
}
function fresh() {
  return ui.createUi(cfg);
}

test("Menu -> Instructions via button and back via Back button", () => {
  const u = fresh();
  assert.equal(ui.gameState(u, "Ready"), "Menu");
  assert.equal(pressId(u, "Menu", "instructions"), "none");
  assert.equal(u.screen, "Instructions");
  assert.equal(ui.gameState(u, "Ready"), "Instructions");
  assert.equal(pressId(u, "Instructions", "back"), "none");
  assert.equal(u.screen, "Menu");
});

test("Escape in Instructions returns to Menu", () => {
  const u = fresh();
  pressId(u, "Menu", "instructions");
  assert.equal(ui.key(cfg, u, "Instructions", "Escape", 0), "none");
  assert.equal(u.screen, "Menu");
});

test("Play returns 'play' and leaves the screen to the shell", () => {
  const u = fresh();
  assert.equal(pressId(u, "Menu", "play"), "play");
  assert.equal(u.screen, "Menu");
  ui.toRound(u);
  assert.equal(u.screen, "Round");
  assert.equal(ui.gameState(u, "Ready"), "Ready");
});

test("Quit on the Menu sets goodbyeUntil and keeps the screen", () => {
  const u = fresh();
  assert.equal(pressId(u, "Menu", "quit", 1000), "none");
  assert.equal(u.goodbyeUntil, 1000 + cfg.ui.goodbyeMs);
  assert.equal(u.screen, "Menu");
});

test("Space in Menu returns 'none'", () => {
  const u = fresh();
  assert.equal(ui.key(cfg, u, "Menu", "Space", 0), "none");
  assert.equal(u.screen, "Menu");
});

test("language selector is not hit in Ready, Playing or GameOver", () => {
  const [x, y] = centre("selector");
  for (const state of ["Ready", "Playing", "GameOver"]) {
    const u = fresh();
    ui.toRound(u);
    assert.notEqual(ui.hit(cfg, u, state, x, y), "selector");
    assert.equal(ui.press(cfg, u, state, x, y, 0), "pass");
    assert.equal(u.listOpen, false);
  }
  const u = fresh();
  assert.equal(ui.hit(cfg, u, "Menu", x, y), "selector");
});

test("Quit button exists only in Ready and GameOver", () => {
  const [x, y] = centre("quitRound");
  for (const state of ["Ready", "GameOver"]) {
    const u = fresh();
    ui.toRound(u);
    assert.equal(ui.hit(cfg, u, state, x, y), "quitRound");
    assert.equal(ui.press(cfg, u, state, x, y, 0), "quitRound");
  }
  const u = fresh();
  ui.toRound(u);
  assert.equal(ui.hit(cfg, u, "Playing", x, y), null);
  assert.equal(ui.press(cfg, u, "Playing", x, y, 0), "pass");
  assert.equal(ui.hit(cfg, u, "Menu", x, y), null);
});
