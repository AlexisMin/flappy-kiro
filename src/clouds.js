/*
 * clouds.js: pooled background clouds (Req 9.2, 9.11 to 9.17).
 * Pure core: every function takes `cfg` first and never reads FlappyKiro.CONFIG.
 * CloudSet: { items: Cloud[capacity], count }   Cloud: { x, y, w, h, speed, opacity }
 */
(function (root) {
  "use strict";

  var FlappyKiro = root.FlappyKiro || (root.FlappyKiro = {});

  // Allocates the set once; count stays 0 until resetClouds runs.
  function createCloudSet(cfg) {
    var capacity = cfg.perf.cloudPool.capacity;
    var items = [];
    for (var i = 0; i < capacity; i++) {
      items.push({ x: 0, y: 0, w: 0, h: 0, speed: 0, opacity: 0 });
    }
    return { items: items, count: 0 };
  }

  function between(rng, lo, hi) {
    return lo + rng() * (hi - lo);
  }

  // Re-randomises the same Cloud objects in place (no allocation of new objects).
  function resetClouds(cfg, set, rng) {
    var c = cfg.clouds;
    var items = set.items;
    var span = c.countMax - c.countMin + 1;
    var n = c.countMin + Math.floor(rng() * span);
    if (n > c.countMax) {
      n = c.countMax;
    }
    if (n > items.length) {
      n = items.length;
    }
    var i;
    var j;
    var cloud;

    // Draw widths and the other attributes.
    for (i = 0; i < n; i++) {
      cloud = items[i];
      cloud.w = between(rng, c.widthMin, c.widthMax);
      cloud.h = between(rng, c.heightMin, c.heightMax);
      cloud.opacity = between(rng, c.opacityMin, c.opacityMax);
      cloud.x = rng() * cfg.canvas.width;
      cloud.y = rng() * (cfg.canvas.groundTop - cloud.h);
    }

    // In-place insertion sort by width, descending; the other fields travel with the width.
    for (i = 1; i < n; i++) {
      for (j = i; j > 0 && items[j].w > items[j - 1].w; j--) {
        swapClouds(items[j], items[j - 1]);
      }
    }

    // Speeds ascend with index, so the widest (index 0) is the slowest.
    var steps = n - 1;
    for (i = 0; i < n; i++) {
      items[i].speed = steps > 0 ? c.speedMin + ((c.speedMax - c.speedMin) * i) / steps : c.speedMin;
    }
    set.count = n;
  }

  function swapClouds(a, b) {
    var t = a.x;
    a.x = b.x;
    b.x = t;
    t = a.y;
    a.y = b.y;
    b.y = t;
    t = a.w;
    a.w = b.w;
    b.w = t;
    t = a.h;
    a.h = b.h;
    b.h = t;
    t = a.opacity;
    a.opacity = b.opacity;
    b.opacity = t;
  }

  // @hot
  function updateClouds(cfg, set, dt) {
    var items = set.items;
    var n = set.count;
    for (var i = 0; i < n; i++) {
      var cloud = items[i];
      cloud.x -= cloud.speed * dt;
      if (cloud.x + cloud.w < 0) {
        cloud.x = cfg.canvas.width;
      }
    }
  }

  var api = {
    createCloudSet: createCloudSet,
    resetClouds: resetClouds,
    updateClouds: updateClouds
  };

  FlappyKiro.createCloudSet = createCloudSet;
  FlappyKiro.resetClouds = resetClouds;
  FlappyKiro.updateClouds = updateClouds;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
