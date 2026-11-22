"use strict";
// Task 12.3: unit tests for the menu/coins wiring in createGame
// (Req 3.1, 3.10, 3.11, 4.7, 5.7, 8.3, 10.2, 10.10).
const test = require("node:test");
const assert = require("node:assert");
globalThis.FlappyKiro = globalThis.FlappyKiro || {};
const { CONFIG: cfg } = require("../src/config.js");
const worldMod = require("../src/world.js");
const uiApi = require("../src/ui.js");
const view = require("../src/view.js");
const { createGame } = require("../src/main.js");

function makeGame(over) {
  const log = [];
  const rng = () => 0.5;
  const world = worldMod.createWorld(cfg, rng, 3, 5);
  const ui = uiApi.createUi(cfg, "en");
  const scale = { v: 1 };
  const worldApi = {
    step(c, w, dt, ts, r, cr) {
      log.push("step");
      return worldMod.step(c, w, dt, ts, r, cr);
    },
    handleInput(c, w, ts, r, cr) {
      log.push("handleInput");
      return worldMod.handleInput(c, w, ts, r, cr);
    },
    resetWorld: worldMod.resetWorld
  };
  const deps = {
    cfg,
    rng,
    world,
    worldApi,
    ui,
    uiApi,
    coinRng: () => 0.5,
    toLogical: view.toLogical,
    store: { save(v) { log.push("save:" + v); } },
    coinStore: { save(v) { log.push("coinSave:" + v); } },
    langStore: { select(c) { log.push("select:" + c); } },
    audio: { playJump() { log.push("jump"); }, playGameOver() { log.push("over"); } },
    cache: {
      pixelRatio: 1,
      build() {},
      setClouds() {},
      rebuildScale() {},
      rebuildGhost() {},
      setLanguage(l) { log.push("setLanguage:" + l); }
    },
    renderer: {
      draw(w, u) { log.push("draw:" + (u ? u.screen : "none")); },
      setStats() {}
    },
    assetsRef: {},
    canvas: { width: 0, height: 0, style: {} },
    ctx: { setTransform() {} },
    win: { innerWidth: 800, innerHeight: 600, devicePixelRatio: 1 },
    fitCanvas() { scale.v = 0.5; return { cssW: 240, cssH: 320 }; },
    pixelRatioFor() { return 1; },
    requestFrame() {},
    onError(e) { throw e; }
  };
  Object.assign(deps, over || {});
  const game = createGame(deps);
  return { game, deps, world, ui, log, scale };
}

function rectOf(scale) {
  return {
    left: 0,
    top: 0,
    get width() { return cfg.canvas.width * scale.v; },
    get height() { return cfg.canvas.height * scale.v; }
  };
}

function center(id) {
  const r = cfg.ui.layout.rects[id];
  return [r.x + r.w / 2, r.y + r.h / 2];
}

test("first rendered frame is the Menu", () => {
  const { game, log } = makeGame();
  game.tick(0);
  assert.strictEqual(log.filter((l) => l.startsWith("draw:"))[0], "draw:Menu");
});

test("Menu and Instructions ticks do not step or move Ghost and clouds", () => {
  const { game, world, ui, log } = makeGame();
  const snap = () => JSON.stringify([world.ghost, world.clouds, world.state]);
  const before = snap();
  game.tick(0);
  game.tick(16);
  game.tick(1000);
  ui.screen = "Instructions";
  game.tick(2000);
  assert.ok(!log.includes("step"));
  assert.strictEqual(snap(), before);
});

test("gameOver saves Coin_Total before the next draw", () => {
  const { game, world, ui, log } = makeGame();
  uiApi.toRound(ui);
  world.state = "Playing";
  world.ghost.y = cfg.canvas.groundTop;
  world.coinTotal = 9;
  game.tick(0);
  game.tick(16);
  assert.ok(log.includes("coinSave:9"));
  assert.ok(log.indexOf("coinSave:9") < log.lastIndexOf("draw:Round"));
  assert.strictEqual(log.filter((l) => l === "over").length, 1);
});

test("Escape in Instructions returns to Menu and leaves stored values untouched", () => {
  const { game, ui, log } = makeGame();
  ui.screen = "Instructions";
  game.keydown("Escape", false, 0);
  assert.strictEqual(ui.screen, "Menu");
  assert.ok(!log.some((l) => l.startsWith("save:") || l.startsWith("coinSave:") || l.startsWith("select:")));
});

test("language change calls select and setLanguage once", () => {
  const { game, ui, log, scale } = makeGame();
  const rect = rectOf(scale);
  let [x, y] = center("selector");
  game.press(rect, x, y, 0);
  assert.strictEqual(ui.listOpen, true);
  [x, y] = center("lang2");
  game.press(rect, x, y, 1);
  const lang = cfg.i18n.languages[2];
  assert.strictEqual(ui.lang, lang);
  assert.deepStrictEqual(log.filter((l) => l.startsWith("select:")), ["select:" + lang]);
  assert.deepStrictEqual(log.filter((l) => l.startsWith("setLanguage:")), ["setLanguage:" + lang]);
});

test("a press on a control never flaps or starts a Round", () => {
  const { game, world, ui, log, scale } = makeGame();
  const rect = rectOf(scale);
  // Menu: Instructions and Back controls do not pass input to the world.
  let [x, y] = center("instructions");
  game.press(rect, x, y, 0);
  assert.strictEqual(ui.screen, "Instructions");
  [x, y] = center("back");
  game.press(rect, x, y, 1);
  assert.strictEqual(ui.screen, "Menu");
  // Play: enters the Round in Ready without a flap.
  [x, y] = center("play");
  game.press(rect, x, y, 2);
  assert.strictEqual(ui.screen, "Round");
  assert.strictEqual(world.state, "Ready");
  // Quit_Button in Ready: back to the Menu, still no flap.
  [x, y] = center("quitRound");
  game.press(rect, x, y, 3);
  assert.strictEqual(ui.screen, "Menu");
  assert.strictEqual(world.state, "Ready");
  assert.ok(!log.includes("handleInput"));
  assert.ok(!log.includes("jump"));
});

test("resize before press changes the converted coordinates", () => {
  const [cx, cy] = center("play");
  // Without a pending resize the scale stays 1: half-size client point misses Play.
  const a = makeGame();
  a.game.press(rectOf(a.scale), cx / 2, cy / 2, 0);
  assert.strictEqual(a.ui.screen, "Menu");
  // With a pending resize the scale becomes 0.5 first, so the same point hits Play.
  const b = makeGame();
  b.game.requestResize();
  b.game.press(rectOf(b.scale), cx / 2, cy / 2, 0);
  assert.strictEqual(b.ui.screen, "Round");
});
