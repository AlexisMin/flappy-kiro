/*
 * view.js - pure canvas scaling helpers (Req 9.9). No DOM access.
 */
(function (root) {
  "use strict";

  var FlappyKiro = root.FlappyKiro || (root.FlappyKiro = {});

  // Largest size with the logical aspect ratio that fits inside winW x winH.
  function fitCanvas(cfg, winW, winH) {
    var w = cfg.canvas.width;
    var h = cfg.canvas.height;
    var scale = Math.min(winW / w, winH / h);
    return { cssW: w * scale, cssH: h * scale };
  }

  // devicePixelRatio clamped to [1, cfg.perf.render.maxPixelRatio].
  function pixelRatioFor(cfg, devicePixelRatio) {
    var max = cfg.perf.render.maxPixelRatio;
    var r = Number(devicePixelRatio);
    if (!(r >= 1)) {
      return 1;
    }
    return r > max ? max : r;
  }

  // Client position -> logical canvas coordinates, written into caller-owned out.
  // @hot
  function toLogical(cfg, rect, clientX, clientY, out) {
    var sx = rect.width / cfg.canvas.width;
    var sy = rect.height / cfg.canvas.height;
    out.x = (clientX - rect.left) / sx;
    out.y = (clientY - rect.top) / sy;
    return out;
  }

  var api = { fitCanvas: fitCanvas, pixelRatioFor: pixelRatioFor, toLogical: toLogical };
  FlappyKiro.toLogical = toLogical;
  FlappyKiro.fitCanvas = fitCanvas;
  FlappyKiro.pixelRatioFor = pixelRatioFor;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this);
