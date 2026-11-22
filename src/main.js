/*
 * main.js - bootstrap, requestAnimationFrame loop, input, resize and event wiring
 * (Req 1.2, 1.3, 1.4, 2.1, 2.2, 2.3, 2.5, 5.4, 7.1, 7.3, 8.1, 9.8, 9.9).
 * Shell module. `createGame(deps)` holds all wiring and receives every collaborator through `deps`,
 * so Node tests can drive it without a DOM. `bootstrap()` is the only code that reads
 * FlappyKiro.CONFIG and the browser globals; it runs only when `window` and `document` exist.
 *
 * deps: { cfg, rng, world, worldApi: {step, handleInput}, store, audio, cache, renderer,
 *         assetsRef, canvas, ctx, win: {innerWidth, innerHeight, devicePixelRatio},
 *         fitCanvas, pixelRatioFor, requestFrame, onError,
 *         stats (optional FrameStats), statsApi (optional {record}),
 *         optional menu/coins mode: ui, uiApi {press, key, toMenu, toRound, selectLanguage, gameState?},
 *         coinStore, langStore, coinRng, toLogical; worldApi.resetWorld. Without `ui` the game runs in
 *         legacy mode (always the Round, no coins). (Req 3.1, 3.6, 3.11, 4.x, 8.3, 8.4, 10.x, 11.x) }
 */
(function (root) {
  "use strict";

  var FlappyKiro = root.FlappyKiro || (root.FlappyKiro = {});

  var KEY_SPACE = "Space";
  var KEY_ESCAPE = "Escape";
  var KEY_ENTER = "Enter";
  var KEY_UP = "ArrowUp";
  var KEY_DOWN = "ArrowDown";
  var PREVENT_DEFAULT_KEYS = [KEY_SPACE, KEY_ENTER, KEY_UP, KEY_DOWN];
  var HANDLED_KEYS = [KEY_SPACE, KEY_ESCAPE, KEY_ENTER, KEY_UP, KEY_DOWN];
  var ACTION_PASS = "pass";
  var ACTION_PLAY = "play";
  var ACTION_QUIT_ROUND = "quitRound";
  var ACTION_LANGUAGE = "language";
  var SCREEN_ROUND = "Round";
  var STATE_PLAYING = "Playing";
  var EVENT_FLAP = "flap";
  var EVENT_GAME_OVER = "gameOver";
  var EVENT_RESET = "reset";
  var PX = "px";

  function createGame(deps) {
    var cfg = deps.cfg;
    var world = deps.world;
    var worldApi = deps.worldApi;
    var store = deps.store;
    var audio = deps.audio;
    var cache = deps.cache;
    var renderer = deps.renderer;
    var assetsRef = deps.assetsRef;
    var canvas = deps.canvas;
    var ctx = deps.ctx;
    var win = deps.win;
    var rng = deps.rng;
    var stats = deps.stats || null;
    var statsApi = deps.statsApi || null;
    var ui = deps.ui || null;
    var uiApi = deps.uiApi || null;
    var coinStore = deps.coinStore || null;
    var langStore = deps.langStore || null;
    var coinRng = deps.coinRng;
    var toLogical = deps.toLogical;
    var point = { x: 0, y: 0 };

    var last = null;
    var resizePending = false;
    var ratio = cache.pixelRatio;

    // Backing store = logical size x ratio; the transform keeps game code in logical pixels.
    function applyBackingStore() {
      canvas.width = Math.round(cfg.canvas.width * ratio);
      canvas.height = Math.round(cfg.canvas.height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    }

    // At most one call per frame: one fitCanvas, one style write; rebuild only on a new ratio.
    function applyResize() {
      var size = deps.fitCanvas(cfg, win.innerWidth, win.innerHeight);
      canvas.style.width = size.cssW + PX;
      canvas.style.height = size.cssH + PX;
      var next = deps.pixelRatioFor(cfg, win.devicePixelRatio);
      if (next !== ratio) {
        ratio = next;
        applyBackingStore();
        cache.rebuildScale(ratio);
      }
    }

    // Maps the events of the last step/handleInput call to side effects.
    function handleEvents() {
      var events = world.events;
      for (var i = 0; i < events.count; i++) {
        var name = events.items[i];
        if (name === EVENT_FLAP) {
          audio.playJump();
        } else if (name === EVENT_GAME_OVER) {
          audio.playGameOver();
          store.save(world.high);
          if (coinStore !== null) {
            coinStore.save(world.coinTotal);
          }
        } else if (name === EVENT_RESET) {
          cache.setClouds(world.clouds);
        }
      }
    }

    // One call per physical input (Space keydown or canvas pointerdown).
    function input(nowMs) {
      worldApi.handleInput(cfg, world, nowMs, rng, coinRng);
      handleEvents();
    }

    // Round reset shared by Play and Quit: world back to Ready, clouds rebuilt, no events left.
    function resetRound() {
      worldApi.resetWorld(cfg, world, rng);
      world.events.count = 0;
      cache.setClouds(world.clouds);
    }

    // Quit_Button / Escape: persist only a round in progress, then go to the Menu without a sound.
    function quit() {
      if (world.state === STATE_PLAYING) {
        store.save(world.high);
        if (coinStore !== null) {
          coinStore.save(world.coinTotal);
        }
      }
      resetRound();
      uiApi.toMenu(ui);
    }

    function apply(action, nowMs) {
      if (action === ACTION_PASS) {
        input(nowMs);
      } else if (action === ACTION_PLAY) {
        resetRound();
        uiApi.toRound(ui);
      } else if (action === ACTION_QUIT_ROUND) {
        quit();
      } else if (action === ACTION_LANGUAGE) {
        langStore.select(ui.lang);
        cache.setLanguage(ui.lang);
      }
    }

    function routeState() {
      return uiApi.gameState ? uiApi.gameState(ui, world.state) : world.state;
    }

    // One pointer press: client coordinates -> logical, routed through the UI, then applied.
    function press(rect, clientX, clientY, nowMs) {
      if (resizePending) {
        resizePending = false;
        applyResize();
      }
      toLogical(cfg, rect, clientX, clientY, point);
      apply(uiApi.press(cfg, ui, routeState(), point.x, point.y, nowMs), nowMs);
    }

    function keydown(code, repeat, nowMs) {
      if (repeat) {
        return;
      }
      apply(uiApi.key(cfg, ui, routeState(), code, nowMs), nowMs);
    }

    // @hot
    function tick(ts) {
      try {
        if (resizePending) {
          resizePending = false;
          applyResize();
        }
        var dt = last === null ? 0 : (ts - last) / cfg.units.msPerSecond;
        if (stats !== null && last !== null) {
          statsApi.record(stats, ts - last);
        }
        last = ts;
        if (ui === null || ui.screen === SCREEN_ROUND) {
          worldApi.step(cfg, world, dt, ts, rng, coinRng);
          handleEvents();
        }
        renderer.draw(world, ui, ts);
      } catch (err) {
        deps.onError(err);
      }
      deps.requestFrame(tick);
    }

    function requestResize() {
      resizePending = true;
    }

    function resetClock() {
      last = null;
    }

    // Late asset arrival: sounds are swapped in, the ghost sprite is rebuilt.
    function setAssets(assets) {
      assetsRef.ghost = assets.ghost;
      assetsRef.jump = assets.jump;
      assetsRef.over = assets.over;
      audio.jumpEl = assets.jump;
      audio.overEl = assets.over;
      cache.rebuildGhost(assets.ghost);
    }

    function start() {
      applyBackingStore();
      cache.build(assetsRef.ghost);
      cache.setClouds(world.clouds);
      if (stats !== null) {
        renderer.setStats(stats);
      }
      applyResize();
      deps.requestFrame(tick);
    }

    return {
      tick: tick,
      input: input,
      press: press,
      keydown: keydown,
      quit: quit,
      requestResize: requestResize,
      resetClock: resetClock,
      setAssets: setAssets,
      start: start
    };
  }

  // Browser only: reads the config, builds the real collaborators and registers listeners.
  function bootstrap() {
    var cfg = FlappyKiro.CONFIG;
    var win = root;
    var doc = root.document;
    var canvas = doc.getElementById("game");
    var ctx = canvas.getContext("2d", { alpha: false });
    var rng = Math.random;

    var store = new FlappyKiro.ScoreStore(cfg, function () {
      return win.localStorage;
    });
    var coinRng = Math.random;
    var provider = function () {
      return win.localStorage;
    };
    var coinStore = new FlappyKiro.CoinStore(cfg, provider);
    var langStore = new FlappyKiro.LanguageStore(cfg, provider);
    var lang = langStore.load(win.navigator ? win.navigator.languages : undefined);
    var world = FlappyKiro.createWorld(cfg, rng, store.load(), coinStore.load());
    var ui = FlappyKiro.ui.createUi(cfg, lang);
    var assetsRef = { ghost: null, jump: null, over: null };
    var audio = new FlappyKiro.AudioPlayer(null, null);
    var ratio = FlappyKiro.pixelRatioFor(cfg, win.devicePixelRatio);
    var cache = new FlappyKiro.SpriteCache(cfg, undefined, ratio);
    cache.setLanguage(lang);
    var renderer = new FlappyKiro.Renderer(cfg, ctx, cache, assetsRef);
    var stats = cfg.perf.devStats.enabled ? FlappyKiro.FrameStats.createFrameStats(cfg) : null;

    var game = createGame({
      cfg: cfg,
      rng: rng,
      world: world,
      worldApi: {
        step: FlappyKiro.step,
        handleInput: FlappyKiro.handleInput,
        resetWorld: FlappyKiro.resetWorld
      },
      ui: ui,
      uiApi: FlappyKiro.ui,
      coinStore: coinStore,
      langStore: langStore,
      coinRng: coinRng,
      toLogical: FlappyKiro.toLogical,
      store: store,
      audio: audio,
      cache: cache,
      renderer: renderer,
      assetsRef: assetsRef,
      canvas: canvas,
      ctx: ctx,
      win: win,
      fitCanvas: FlappyKiro.fitCanvas,
      pixelRatioFor: FlappyKiro.pixelRatioFor,
      requestFrame: function (fn) {
        win.requestAnimationFrame(fn);
      },
      onError: function (err) {
        win.console.error(err);
      },
      stats: stats,
      statsApi: FlappyKiro.FrameStats
    });

    win.addEventListener("keydown", function (e) {
      if (HANDLED_KEYS.indexOf(e.code) === -1) {
        return;
      }
      if (PREVENT_DEFAULT_KEYS.indexOf(e.code) !== -1) {
        e.preventDefault();
      }
      game.keydown(e.code, e.repeat, e.timeStamp);
    });
    canvas.addEventListener("pointerdown", function (e) {
      game.press(canvas.getBoundingClientRect(), e.clientX, e.clientY, e.timeStamp);
    });
    win.addEventListener("resize", game.requestResize);
    doc.addEventListener("visibilitychange", function () {
      if (doc.visibilityState === "visible") {
        game.resetClock();
      }
    });
    // A resolution change (window moved to another monitor) only marks the resize as pending.
    if (typeof win.matchMedia === "function") {
      var watch = function () {
        var query = win.matchMedia("(resolution: " + win.devicePixelRatio + "dppx)");
        query.addEventListener("change", function onChange() {
          query.removeEventListener("change", onChange);
          game.requestResize();
          watch();
        });
      };
      watch();
    }

    game.start();
    FlappyKiro.loadAssets(cfg).then(game.setAssets);
    return game;
  }

  FlappyKiro.createGame = createGame;
  FlappyKiro.bootstrap = bootstrap;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { createGame: createGame, bootstrap: bootstrap };
  }

  if (typeof window !== "undefined" && typeof document !== "undefined") {
    bootstrap();
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this);
