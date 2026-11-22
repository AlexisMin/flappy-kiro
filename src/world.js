/*
 * world.js - world state machine: createWorld, resetWorld, handleInput, step.
 * Pure core: every function takes `cfg` first and never reads FlappyKiro.CONFIG.
 * createWorld is the only place that allocates; everything else mutates in place.
 * World: { state, ghost: {x, y, vy}, pipes, clouds, events, box: {l, t, r, b},
 *          score, high, gameOverAt, coins, coinCount, coinTotal }
 * Events: handleInput emits "flap" | "reset"; step emits "gameOver".
 */
(function (root) {
  "use strict";

  var FlappyKiro = root.FlappyKiro || (root.FlappyKiro = {});
  var hasRequire = typeof module !== "undefined" && module.exports && typeof require === "function";
  var physics = hasRequire ? require("./physics.js") : FlappyKiro;
  var pool = hasRequire ? require("./pool.js") : FlappyKiro;
  var pipes = hasRequire ? require("./pipes.js") : FlappyKiro;
  var clouds = hasRequire ? require("./clouds.js") : FlappyKiro;
  var collision = hasRequire ? require("./collision.js") : FlappyKiro;
  var score = hasRequire ? require("./score.js") : FlappyKiro;
  var coins = hasRequire ? require("./coins.js") : FlappyKiro;

  var READY = "Ready";
  var PLAYING = "Playing";
  var GAME_OVER = "GameOver";

  // Setup only: the single allocation point of the game.
  function createWorld(cfg, rng, highScore, coinTotal) {
    var world = {
      state: READY,
      ghost: { x: cfg.ghost.startX, y: cfg.ghost.startY, vy: 0 },
      pipes: pool.createPipePool(cfg),
      clouds: clouds.createCloudSet(cfg),
      events: pool.createEventBuffer(cfg),
      box: { l: 0, t: 0, r: 0, b: 0 },
      score: 0,
      high: highScore,
      gameOverAt: null,
      coins: coins.createCoinPool(cfg),
      coinCount: 0,
      coinTotal: coinTotal === undefined ? 0 : coinTotal
    };
    clouds.resetClouds(cfg, world.clouds, rng);
    return world;
  }

  // In-place round reset: score 0, pipes released, ghost at start, clouds re-randomised.
  // The high score is kept. Does not touch the event buffer.
  function resetWorld(cfg, world, rng) {
    world.state = READY;
    world.score = 0;
    world.gameOverAt = null;
    world.ghost.x = cfg.ghost.startX;
    world.ghost.y = cfg.ghost.startY;
    world.ghost.vy = 0;
    pool.resetPool(world.pipes);
    coins.resetCoins(world.coins);
    world.coinCount = 0;
    clouds.resetClouds(cfg, world.clouds, rng);
  }

  // @hot
  function handleInput(cfg, world, nowMs, rng, coinRng) {
    var events = world.events;
    pool.clearEvents(events);
    var state = world.state;
    if (state === READY) {
      world.state = PLAYING;
      if (pipes.spawnPipe(cfg, world.pipes, rng) && coinRng) {
        coins.spawnForPipe(cfg, world.coins, pool.at(world.pipes, world.pipes.count - 1), coinRng);
      }
      physics.flap(cfg, world.ghost);
      pool.pushEvent(events, "flap");
    } else if (state === PLAYING) {
      physics.flap(cfg, world.ghost);
      pool.pushEvent(events, "flap");
    } else if (nowMs - world.gameOverAt >= cfg.round.restartLockMs) {
      resetWorld(cfg, world, rng);
      pool.pushEvent(events, "reset");
    }
    return events;
  }

  // @hot
  function step(cfg, world, dtSeconds, nowMs, rng, coinRng) {
    var events = world.events;
    pool.clearEvents(events);
    if (world.state !== PLAYING) {
      return events;
    }
    var dt = physics.clampDt(cfg, dtSeconds);
    var ghost = world.ghost;
    var p = world.pipes;

    physics.integrate(cfg, ghost, dt);
    pipes.scroll(cfg, p, dt);
    pipes.cull(cfg, p);
    var spawned = pipes.maybeSpawn(cfg, p, rng);
    if (coinRng) {
      if (spawned) {
        coins.spawnForPipe(cfg, world.coins, pool.at(p, p.count - 1), coinRng);
      }
      coins.scroll(cfg, world.coins, dt);
      coins.cull(cfg, world.coins);
    }
    clouds.updateClouds(cfg, world.clouds, dt);

    // Scoring happens before the collision check.
    var n = p.count;
    for (var i = 0; i < n; i++) {
      var pipe = pool.at(p, i);
      if (!pipe.passed && pipe.x + cfg.pipes.width < ghost.x) {
        pipe.passed = true;
        world.score += 1;
      }
    }
    world.high = score.updateHigh(cfg, world.score, world.high);

    if (coinRng) {
      collision.ghostBox(cfg, ghost, world.box);
      var got = coins.collect(cfg, world.coins, world.box);
      if (got > 0) {
        world.coinCount += got;
        var total = world.coinTotal + got;
        world.coinTotal = total < cfg.coins.totalMax ? total : cfg.coins.totalMax;
      }
    }

    if (collision.isCollision(cfg, ghost, p, world.box)) {
      world.state = GAME_OVER;
      world.gameOverAt = nowMs;
      pool.pushEvent(events, "gameOver");
    }
    return events;
  }

  var api = {
    createWorld: createWorld,
    resetWorld: resetWorld,
    handleInput: handleInput,
    step: step
  };

  for (var key in api) {
    if (Object.prototype.hasOwnProperty.call(api, key)) {
      FlappyKiro[key] = api[key];
    }
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this);
