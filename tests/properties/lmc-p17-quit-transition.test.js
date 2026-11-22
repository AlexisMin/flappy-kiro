"use strict";
// Feature: language-menu-coins, Property 17: Quit transition
// **Validates: Requirements 4.1, 4.2, 4.4, 4.5, 4.6, 4.8, 8.4**
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const { createWorld, handleInput, step, resetWorld } = require("../../src/world.js");
const ui = require("../../src/ui.js");
const { createGame } = require("../../src/main.js");
const { ScoreStore, CoinStore } = require("../../src/storage.js");

function seeded(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function build(spec) {
  const rng = seeded(spec.seed);
  const coinRng = () => 0; // always spawn a coin when a pipe appears
  const world = createWorld(cfg, rng, spec.high, spec.coinTotal);
  // Populate pipes and coins through the real game logic.
  handleInput(cfg, world, 0, rng, coinRng);
  let now = 0;
  for (let i = 0; i < spec.frames; i++) {
    now += 16;
    step(cfg, world, 0.016, now, rng, coinRng);
    if (world.state !== "Playing") break;
  }
  if (spec.state === "Ready") {
    resetWorld(cfg, world, rng);
    world.events.count = 0;
  } else if (spec.state === "Playing") {
    world.state = "Playing";
    world.gameOverAt = null;
  } else {
    world.state = "GameOver";
    world.gameOverAt = now;
    // a stale gameOver event must not survive the quit
    world.events.items[0] = "gameOver";
    world.events.count = 1;
  }
  world.score = spec.score;
  world.high = spec.high;
  world.coinTotal = spec.coinTotal;
  world.coinCount = spec.coinTotal > 0 ? 1 : 0;
  return { world, rng, coinRng };
}

function makeGame(spec, throwing) {
  const { world, rng, coinRng } = build(spec);
  const log = [];
  const u = ui.createUi(cfg, cfg.i18n.languages[0]);
  ui.toRound(u);
  const provider = () => ({
    getItem() { return null; },
    setItem(k, v) { log.push(["write", k, v]); if (throwing) throw new Error("storage"); }
  });
  const scoreStore = new ScoreStore(cfg, provider);
  const coinStore = new CoinStore(cfg, provider);
  const game = createGame({
    cfg, rng, world,
    worldApi: { step, handleInput, resetWorld },
    ui: u, uiApi: ui, coinRng,
    coinStore,
    langStore: { select() {} },
    toLogical(c, rect, x, y, out) { out.x = x; out.y = y; },
    store: scoreStore,
    audio: {
      playGameOver() { log.push(["gameOverSound"]); },
      playJump() { log.push(["jump"]); }
    },
    cache: { pixelRatio: 1, build() {}, setClouds() {}, setLanguage() {}, rebuildScale() {}, rebuildGhost() {} },
    renderer: { draw() { log.push(["draw"]); }, setStats() {} },
    assetsRef: {},
    canvas: { width: 0, height: 0, style: {} },
    ctx: { setTransform() {} },
    win: { innerWidth: 800, innerHeight: 600, devicePixelRatio: 1 },
    fitCanvas() { return { cssW: 1, cssH: 1 }; },
    pixelRatioFor(c, d) { return d; },
    requestFrame() {},
    onError(e) { throw e; }
  });
  return { game, world, u, log, scoreStore, coinStore };
}

const specArb = fc.record({
  state: fc.constantFrom("Ready", "Playing", "GameOver"),
  via: fc.constantFrom("escape", "button"),
  throwing: fc.boolean(),
  seed: fc.integer({ min: 0, max: 0xffffffff }),
  frames: fc.integer({ min: 0, max: 120 }),
  score: fc.integer({ min: 0, max: 500 }),
  high: fc.integer({ min: 0, max: 500 }),
  coinTotal: fc.integer({ min: 0, max: cfg.coins.totalMax })
});

test("Feature: language-menu-coins, Property 17: Quit transition", () => {
  fc.assert(
    fc.property(specArb, (spec) => {
      // The in-round Quit button exists only in Ready and GameOver.
      const via = spec.state === "Playing" ? "escape" : spec.via;
      const { game, world, u, log, scoreStore, coinStore } = makeGame(spec, spec.throwing);
      const wasPlaying = world.state === "Playing";
      const high = world.high;
      const total = world.coinTotal;
      const ghostY0 = cfg.ghost.startY;

      const act = () => {
        if (via === "escape") {
          game.keydown("Escape", false, 1000);
        } else {
          const r = cfg.ui.layout.rects.quitRound;
          game.press({}, r.x + r.w / 2, r.y + r.h / 2, 1000);
        }
      };
      const run = () => {
        act();
        game.tick(2000); // first Menu draw
      };

      if (spec.throwing && wasPlaying) {
        // Save failures must not stop the transition: the error is swallowed or the Menu is
        // still reached; the thrown error may only surface from quit itself if unguarded.
        try { run(); } catch (e) {
          assert.fail("quit threw on storage failure: " + e.message);
        }
      } else {
        run();
      }

      assert.strictEqual(u.screen, "Menu");
      assert.strictEqual(world.state, "Ready");
      assert.strictEqual(world.score, 0);
      assert.strictEqual(world.pipes.count, 0);
      assert.strictEqual(world.coins.active, 0);
      assert.ok(world.coins.items.every((c) => !c.live));
      assert.strictEqual(world.ghost.x, cfg.ghost.startX);
      assert.strictEqual(world.ghost.y, ghostY0);
      assert.strictEqual(world.ghost.vy, 0);
      assert.strictEqual(world.high, high);
      assert.strictEqual(world.coinTotal, total);
      assert.strictEqual(world.events.count, 0);

      const names = log.map((e) => e[0]);
      assert.ok(!names.includes("gameOverSound"));
      assert.ok(!names.includes("jump"));
      const writes = log.filter((e) => e[0] === "write");
      if (wasPlaying) {
        assert.deepStrictEqual(
          writes.map((w) => [w[1], w[2]]),
          [[cfg.score.storageKey, String(high)], [cfg.coins.storageKey, String(total)]]
        );
        assert.ok(names.lastIndexOf("write") < names.indexOf("draw"));
        assert.strictEqual(scoreStore.memory, high);
        assert.strictEqual(coinStore.memory, total);
      } else {
        assert.deepStrictEqual(writes, []);
      }
    }),
    { numRuns: 200 }
  );
});
