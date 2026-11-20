"use strict";
// Task 11.2: main wiring tests (Req 1.1, 1.2, 5.4, 7.3, 9.9).
const test = require("node:test");
const assert = require("node:assert");
const path = require("node:path");
const { createGame } = require("../src/main.js");

function makeDeps(over) {
  const calls = [];
  const world = { events: { count: 0, items: [] }, high: 7, clouds: [] };
  const canvas = { width: 0, height: 0, style: {} };
  const ctx = { setTransform() {} };
  const cache = {
    pixelRatio: 1,
    build() {},
    setClouds() {},
    rebuildScale(r) { calls.push(["rebuildScale", r]); },
    rebuildGhost() {}
  };
  const audio = {
    plays: 0,
    jumps: 0,
    playGameOver() { this.plays++; calls.push(["gameOver"]); },
    playJump() { this.jumps++; }
  };
  const store = { save(v) { calls.push(["save", v]); } };
  const renderer = {
    draw() { calls.push(["draw"]); },
    setStats() { calls.push(["setStats"]); }
  };
  const frames = [];
  const win = { innerWidth: 800, innerHeight: 600, devicePixelRatio: 1 };
  const deps = {
    cfg: { canvas: { width: 400, height: 600 }, units: { msPerSecond: 1000 } },
    rng: () => 0.5,
    world,
    worldApi: {
      step() {},
      handleInput() {}
    },
    store,
    audio,
    cache,
    renderer,
    assetsRef: {},
    canvas,
    ctx,
    win,
    fitCanvas() { calls.push(["fitCanvas"]); return { cssW: 400, cssH: 600 }; },
    pixelRatioFor(cfg, dpr) { return dpr; },
    requestFrame(fn) { frames.push(fn); },
    onError(e) { throw e; }
  };
  Object.assign(deps, over || {});
  return { deps, calls, world, audio, win, cache, frames };
}

test("game over: one playGameOver and save happens before draw", () => {
  const { deps, calls, world, audio } = makeDeps();
  deps.worldApi.step = () => {
    world.events.count = 1;
    world.events.items[0] = "gameOver";
  };
  const game = createGame(deps);
  game.tick(0);
  assert.strictEqual(audio.plays, 1);
  const names = calls.map((c) => c[0]);
  assert.ok(names.indexOf("save") !== -1);
  assert.ok(names.indexOf("save") < names.indexOf("draw"));
  assert.deepStrictEqual(calls.find((c) => c[0] === "save"), ["save", 7]);
});

test("many resize events in one frame call fitCanvas once; rebuild only on ratio change", () => {
  const { deps, calls, win } = makeDeps();
  const game = createGame(deps);
  for (let i = 0; i < 50; i++) game.requestResize();
  game.tick(0);
  assert.strictEqual(calls.filter((c) => c[0] === "fitCanvas").length, 1);
  assert.strictEqual(calls.filter((c) => c[0] === "rebuildScale").length, 0);

  game.requestResize();
  game.requestResize();
  win.devicePixelRatio = 2;
  game.tick(16);
  assert.strictEqual(calls.filter((c) => c[0] === "fitCanvas").length, 2);
  assert.deepStrictEqual(calls.filter((c) => c[0] === "rebuildScale"), [["rebuildScale", 2]]);

  game.requestResize();
  game.tick(32);
  assert.strictEqual(calls.filter((c) => c[0] === "rebuildScale").length, 1);

  // No resize pending: no fit.
  game.tick(48);
  assert.strictEqual(calls.filter((c) => c[0] === "fitCanvas").length, 3);
});

test("stats disabled: no performance.now calls, no overlay, no record", () => {
  const { deps, calls } = makeDeps();
  let nowCalls = 0;
  const orig = globalThis.performance.now;
  globalThis.performance.now = function () { nowCalls++; return orig.call(globalThis.performance); };
  try {
    const game = createGame(deps);
    game.start();
    game.tick(0);
    game.tick(16);
  } finally {
    globalThis.performance.now = orig;
  }
  assert.strictEqual(nowCalls, 0);
  assert.ok(!calls.some((c) => c[0] === "setStats"));
});

test("stats enabled: overlay set and frame times recorded", () => {
  const recorded = [];
  const { deps, calls } = makeDeps({
    stats: {},
    statsApi: { record(s, ms) { recorded.push(ms); } }
  });
  const game = createGame(deps);
  game.start();
  game.tick(0);
  game.tick(16);
  assert.ok(calls.some((c) => c[0] === "setStats"));
  assert.deepStrictEqual(recorded, [16]);
});

test("playwright smoke: index.html renders with no console errors", async (t) => {
  let pw;
  try {
    pw = require("playwright");
  } catch (e) {
    t.skip("playwright not available");
    return;
  }
  let browser;
  try {
    browser = await pw.chromium.launch();
  } catch (e) {
    t.skip("browser not available");
    return;
  }
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    page.on("pageerror", (e) => errors.push(String(e)));
    const url = "file:///" + path.resolve(__dirname, "../index.html").replace(/\\/g, "/");
    await page.goto(url);
    await page.waitForSelector("#game", { timeout: 2000 });
    await page.waitForTimeout(500);
    const size = await page.evaluate(() => {
      const c = document.getElementById("game");
      return [c.width, c.height];
    });
    assert.ok(size[0] > 0 && size[1] > 0);
    assert.deepStrictEqual(errors, []);
  } finally {
    await browser.close();
  }
});
