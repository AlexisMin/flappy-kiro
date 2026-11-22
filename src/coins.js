/*
 * coins.js - coin pool and per-frame coin functions (pure, no DOM). Every function takes `cfg` first
 * where it needs tuning values. Coins can be collected from the middle, so the pool is a flat
 * array with `live` flags scanned by index (not a ring).
 * Allocation happens only in createCoinPool (setup).
 */
(function (root) {
  "use strict";

  var FlappyKiro = root.FlappyKiro || (root.FlappyKiro = {});

  // Setup only: allocates every slot once.
  function createCoinPool(cfg) {
    var capacity = cfg.coins.poolCapacity;
    var items = new Array(capacity);
    for (var i = 0; i < capacity; i++) {
      items[i] = { x: 0, y: 0, live: false };
    }
    return { items: items, capacity: capacity, active: 0, exhausted: 0 };
  }

  // Fully resets one slot and updates the live count.
  // @hot
  function release(pool, coin) {
    coin.x = 0;
    coin.y = 0;
    coin.live = false;
    pool.active -= 1;
  }

  // Releases every coin. Keeps the `exhausted` counter, which is a diagnostic.
  // @hot
  function resetCoins(pool) {
    var n = pool.capacity;
    for (var i = 0; i < n; i++) {
      var coin = pool.items[i];
      coin.x = 0;
      coin.y = 0;
      coin.live = false;
    }
    pool.active = 0;
  }

  // One call per pipe creation. The first draw decides whether a coin appears; a second draw
  // places it inside the gap. Returns true when a coin was added.
  // @hot
  function spawnForPipe(cfg, pool, pipe, coinRng) {
    var u = coinRng();
    if (u >= cfg.coins.spawnChance) {
      return false;
    }
    var slot = null;
    var n = pool.capacity;
    for (var i = 0; i < n; i++) {
      if (!pool.items[i].live) {
        slot = pool.items[i];
        break;
      }
    }
    if (slot === null) {
      pool.exhausted += 1;
      return false;
    }
    var inset = cfg.coins.radius + cfg.coins.edgePadding;
    var lo = pipe.gapTop + inset;
    var hi = pipe.gapTop + cfg.pipes.gapHeight - inset;
    slot.x = pipe.x + cfg.pipes.width / 2;
    slot.y = lo + coinRng() * (hi - lo);
    slot.live = true;
    pool.active += 1;
    return true;
  }

  // Moves every live coin left with the pipes. The caller passes the clamped dt.
  // @hot
  function scroll(cfg, pool, dt) {
    var dx = cfg.pipes.speed * dt;
    var n = pool.capacity;
    for (var i = 0; i < n; i++) {
      var coin = pool.items[i];
      if (coin.live) {
        coin.x -= dx;
      }
    }
  }

  // Releases coins that are completely left of the canvas.
  // @hot
  function cull(cfg, pool) {
    var r = cfg.coins.radius;
    var n = pool.capacity;
    for (var i = 0; i < n; i++) {
      var coin = pool.items[i];
      if (coin.live && coin.x + r < 0) {
        release(pool, coin);
      }
    }
  }

  // Releases every live coin that overlaps `box` ({l, t, r, b}) by at least 1 px on both axes.
  // Returns how many were collected.
  // @hot
  function collect(cfg, pool, box) {
    var r = cfg.coins.radius;
    var count = 0;
    var n = pool.capacity;
    for (var i = 0; i < n; i++) {
      var coin = pool.items[i];
      if (!coin.live) {
        continue;
      }
      var right = coin.x + r;
      var left = coin.x - r;
      var overlapX = (box.r < right ? box.r : right) - (box.l > left ? box.l : left);
      if (overlapX < 1) {
        continue;
      }
      var bottom = coin.y + r;
      var top = coin.y - r;
      var overlapY = (box.b < bottom ? box.b : bottom) - (box.t > top ? box.t : top);
      if (overlapY < 1) {
        continue;
      }
      release(pool, coin);
      count += 1;
    }
    return count;
  }

  var api = {
    createCoinPool: createCoinPool,
    resetCoins: resetCoins,
    spawnForPipe: spawnForPipe,
    scroll: scroll,
    cull: cull,
    collect: collect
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
