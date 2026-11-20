/*
 * collision.js - ghost collision tests (pure, no DOM). Every function takes `cfg` first.
 * Boxes are {l, t, r, b} in logical pixels; ghost.x / ghost.y are the box center.
 * Nothing here allocates: the scratch box is owned by the caller (the world).
 */
(function (root) {
  "use strict";

  var FlappyKiro = root.FlappyKiro || (root.FlappyKiro = {});
  var poolApi = typeof require === "function" && typeof module !== "undefined" && module.exports
    ? require("./pool.js")
    : FlappyKiro;

  // Fills `out` with the ghost's constant-size box around its center and returns it.
  // @hot
  function ghostBox(cfg, ghost, out) {
    var halfW = cfg.ghost.width / 2;
    var halfH = cfg.ghost.height / 2;
    out.l = ghost.x - halfW;
    out.r = ghost.x + halfW;
    out.t = ghost.y - halfH;
    out.b = ghost.y + halfH;
    return out;
  }

  // True when the box overlaps the top or bottom pipe rectangle by at least
  // 1 px on both axes (Req 5.1). The top pipe spans canvas top to gapTop, the
  // bottom pipe spans gapTop + gapHeight to the canvas bottom.
  // @hot
  function overlapsPipe(cfg, box, pipe) {
    var left = pipe.x;
    var right = pipe.x + cfg.pipes.width;
    var overlapX = (box.r < right ? box.r : right) - (box.l > left ? box.l : left);
    if (overlapX < 1) {
      return false;
    }
    var gapBottom = pipe.gapTop + cfg.pipes.gapHeight;
    var topEdge = 0;
    var bottomEdge = cfg.canvas.height;
    // Top pipe: [topEdge, gapTop]
    var overlapTop = (box.b < pipe.gapTop ? box.b : pipe.gapTop) - (box.t > topEdge ? box.t : topEdge);
    if (overlapTop >= 1) {
      return true;
    }
    // Bottom pipe: [gapBottom, bottomEdge]
    var overlapBottom = (box.b < bottomEdge ? box.b : bottomEdge) - (box.t > gapBottom ? box.t : gapBottom);
    return overlapBottom >= 1;
  }

  // Ground reached or passed (b >= groundTop, Req 5.2) or ceiling crossed (t < 0, Req 5.3).
  // @hot
  function hitsBoundary(cfg, box) {
    return box.b >= cfg.canvas.groundTop || box.t < 0;
  }

  // Any boundary or pipe hit. Index loop over live pipes; fills scratchBox.
  // @hot
  function isCollision(cfg, ghost, pool, scratchBox) {
    var box = ghostBox(cfg, ghost, scratchBox);
    if (hitsBoundary(cfg, box)) {
      return true;
    }
    var n = pool.count;
    for (var i = 0; i < n; i++) {
      if (overlapsPipe(cfg, box, poolApi.at(pool, i))) {
        return true;
      }
    }
    return false;
  }

  var api = {
    ghostBox: ghostBox,
    overlapsPipe: overlapsPipe,
    hitsBoundary: hitsBoundary,
    isCollision: isCollision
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
