/*
 * pipes.js: spawn, scroll, cull and maybeSpawn over the PipePool (Req 4.1 to 4.6).
 * Pure core: every function takes `cfg` first and never reads FlappyKiro.CONFIG.
 * Depends on pool.js (acquire, releaseOldest, at), loaded before this file.
 */
(function (root) {
  "use strict";

  var FlappyKiro = root.FlappyKiro || (root.FlappyKiro = {});
  var poolApi =
    typeof module !== "undefined" && module.exports && typeof require === "function"
      ? require("./pool.js")
      : FlappyKiro;

  // @hot
  // Acquires a slot at x = canvas.width with a uniformly random gap position.
  // Returns false (spawning nothing) and counts the miss when the pool is full.
  function spawnPipe(cfg, pool, rng) {
    var slot = poolApi.acquire(pool);
    if (slot === null) {
      pool.exhausted += 1;
      return false;
    }
    var range = cfg.canvas.groundTop - 2 * cfg.pipes.gapMargin - cfg.pipes.gapHeight;
    slot.x = cfg.canvas.width;
    slot.gapTop = cfg.pipes.gapMargin + rng() * range;
    slot.passed = false;
    return true;
  }

  // @hot
  function scroll(cfg, pool, dt) {
    var shift = cfg.pipes.speed * dt;
    var n = pool.count;
    for (var i = 0; i < n; i++) {
      poolApi.at(pool, i).x -= shift;
    }
  }

  // @hot
  // Pipes are ordered by x, so only the oldest ones can be off screen.
  function cull(cfg, pool) {
    while (pool.count > 0 && poolApi.at(pool, 0).x + cfg.pipes.width < 0) {
      poolApi.releaseOldest(pool);
    }
  }

  // @hot
  // Spawns when the pool is empty or the newest pipe has moved one spacing in.
  // Returns true only when a pipe was created.
  function maybeSpawn(cfg, pool, rng) {
    if (pool.count === 0 || poolApi.at(pool, pool.count - 1).x <= cfg.canvas.width - cfg.pipes.spacing) {
      return spawnPipe(cfg, pool, rng);
    }
    return false;
  }

  var api = {
    spawnPipe: spawnPipe,
    scroll: scroll,
    cull: cull,
    maybeSpawn: maybeSpawn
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
