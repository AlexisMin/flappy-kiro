/*
 * renderer.js: Renderer, per-frame blitting of pre-rendered sprites (Req 2.1, 3.6, 5.6, 6.4, 9.1, 9.3,
 * 9.4, 9.6, 9.7, 9.8, 9.10, 9.11).
 * Shell module: takes `cfg` in its constructor. `draw` only blits: it sets no fill, stroke, font, alpha,
 * shadow or gradient state, creates no path and never clears the canvas (the background blit covers it).
 * Draw order: background, clouds, pipe bodies, pipe caps, ghost, score layer, overlay, dev stats.
 * Direct-draw fallback: when the sprite cache has no surfaces (none could be created), the same shapes
 * are painted with plain canvas calls each frame. It is slower and is not a hot path.
 * The base transform (pixelRatio, 0, 0, pixelRatio, 0, 0) is set by the caller; draw restores it.
 */
(function (root) {
  "use strict";

  var FlappyKiro = root.FlappyKiro || (root.FlappyKiro = {});
  var hasRequire = typeof module !== "undefined" && module.exports && typeof require === "function";
  var physics = hasRequire ? require("./physics.js") : FlappyKiro;
  var pool = hasRequire ? require("./pool.js") : FlappyKiro;
  var perf = hasRequire ? require("./perf.js") : FlappyKiro.FrameStats;
  var score = hasRequire ? require("./score.js") : FlappyKiro;

  var READY = "Ready";
  var GAME_OVER = "GameOver";
  var FULL_TURN = 2 * Math.PI;

  // @hot
  // Destination coordinate: rounded when snapping, otherwise unchanged. Never written back to the world.
  function px(snap, v) {
    return snap ? Math.round(v) : v;
  }

  function Renderer(cfg, ctx, spriteCache, assetsRef) {
    this.cfg = cfg;
    this.ctx = ctx;
    this.cache = spriteCache;
    this.assets = assetsRef || null;
    this.snap = cfg.perf.render.snapToPixels;
    this.stats = null; // optional FrameStats, set by main when perf.devStats.enabled
  }

  Renderer.prototype.setStats = function (stats) {
    this.stats = stats;
  };

  // @hot
  Renderer.prototype.draw = function (world) {
    var cache = this.cache;
    var sprites = cache.sprites;
    if (sprites.background === null) {
      this._drawDirect(world);
      return;
    }
    var cfg = this.cfg;
    var ctx = this.ctx;
    var snap = this.snap;
    var groundTop = cfg.canvas.groundTop;
    var pipeW = cfg.pipes.width;
    var capH = cfg.pipes.capHeight;
    var overhang = cfg.pipes.capOverhang;
    var capW = pipeW + 2 * overhang;
    var gapH = cfg.pipes.gapHeight;
    var pr = cache.pixelRatio;
    var i;
    var n;

    // 1. Background (also clears the previous frame).
    ctx.drawImage(sprites.background, 0, 0, cfg.canvas.width, cfg.canvas.height);

    // 2. Clouds.
    var cloudSet = world.clouds;
    var cloudSprites = sprites.clouds;
    n = cloudSet.count < cloudSprites.length ? cloudSet.count : cloudSprites.length;
    for (i = 0; i < n; i++) {
      var cloud = cloudSet.items[i];
      ctx.drawImage(cloudSprites[i], px(snap, cloud.x), px(snap, cloud.y), cloud.w, cloud.h);
    }

    // 3. Pipe bodies: cropped source rectangles of the full-height body sprite.
    var pipePool = world.pipes;
    var count = pipePool.count;
    var body = sprites.pipeBody;
    for (i = 0; i < count; i++) {
      var pipe = pool.at(pipePool, i);
      var x = px(snap, pipe.x);
      var top = px(snap, pipe.gapTop);
      var bottomY = top + gapH;
      if (top > 0) {
        ctx.drawImage(body, 0, (groundTop - top) * pr, pipeW * pr, top * pr, x, 0, pipeW, top);
      }
      if (bottomY < groundTop) {
        ctx.drawImage(body, 0, 0, pipeW * pr, (groundTop - bottomY) * pr, x, bottomY, pipeW, groundTop - bottomY);
      }
    }

    // 3b. Pipe caps, at the end facing the gap.
    var cap = sprites.pipeCap;
    for (i = 0; i < count; i++) {
      var capPipe = pool.at(pipePool, i);
      var capX = px(snap, capPipe.x) - overhang;
      var capTop = px(snap, capPipe.gapTop);
      ctx.drawImage(cap, capX, capTop - capH, capW, capH);
      ctx.drawImage(cap, capX, capTop + gapH, capW, capH);
    }

    // 4. Ghost: one setTransform before and one after the blit.
    var ghost = world.ghost;
    var gw = cfg.ghost.width;
    var gh = cfg.ghost.height;
    var rad = physics.rotationDeg(cfg, ghost.vy) * Math.PI / cfg.units.halfTurnDeg;
    var cos = Math.cos(rad) * pr;
    var sin = Math.sin(rad) * pr;
    var gx = px(snap, ghost.x);
    var gy = px(snap, ghost.y);
    ctx.setTransform(cos, sin, -sin, cos, gx * pr, gy * pr);
    ctx.drawImage(sprites.ghost, -gw / 2, -gh / 2, gw, gh);
    ctx.setTransform(pr, 0, 0, pr, 0, 0);

    // 5. Score layer (ground bar plus score text).
    ctx.drawImage(cache.scoreLayer(world.score, world.high), 0, groundTop, cfg.canvas.width, cfg.canvas.groundHeight);

    // 6. Overlay.
    var state = world.state;
    if (state === READY) {
      ctx.drawImage(sprites.readyOverlay, 0, 0, cfg.canvas.width, cfg.canvas.height);
    } else if (state === GAME_OVER) {
      ctx.drawImage(sprites.gameOverOverlay, 0, 0, cfg.canvas.width, cfg.canvas.height);
    }

    // 7. Dev stats, only when enabled.
    if (cfg.perf.devStats.enabled && this.stats !== null) {
      this._drawDevStats(world);
    }
  };

  // Dev-only text; sets context state, so it runs only when devStats.enabled.
  Renderer.prototype._drawDevStats = function (world) {
    var dev = this.cfg.perf.devStats;
    var ctx = this.ctx;
    ctx.fillStyle = dev.color;
    ctx.font = dev.font;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(perf.overlayText(this.stats, world.pipes.exhausted), dev.x, dev.y);
  };

  // Fallback when no offscreen surface exists: same shapes, colours and sizes, painted every frame.
  Renderer.prototype._drawDirect = function (world) {
    var cfg = this.cfg;
    var ctx = this.ctx;
    var colors = cfg.colors;
    var snap = this.snap;
    var w = cfg.canvas.width;
    var h = cfg.canvas.height;
    var groundTop = cfg.canvas.groundTop;
    var pipeW = cfg.pipes.width;
    var capH = cfg.pipes.capHeight;
    var overhang = cfg.pipes.capOverhang;
    var gapH = cfg.pipes.gapHeight;
    var i;

    ctx.fillStyle = colors.background;
    ctx.fillRect(0, 0, w, h);

    var cloudSet = world.clouds;
    ctx.fillStyle = colors.cloud;
    for (i = 0; i < cloudSet.count; i++) {
      var cloud = cloudSet.items[i];
      ctx.globalAlpha = cloud.opacity;
      ctx.fillRect(px(snap, cloud.x), px(snap, cloud.y), cloud.w, cloud.h);
    }
    ctx.globalAlpha = 1;

    var pipePool = world.pipes;
    ctx.fillStyle = colors.pipe;
    for (i = 0; i < pipePool.count; i++) {
      var pipe = pool.at(pipePool, i);
      var x = px(snap, pipe.x);
      var top = px(snap, pipe.gapTop);
      ctx.fillRect(x, 0, pipeW, top);
      ctx.fillRect(x, top + gapH, pipeW, groundTop - top - gapH);
    }
    ctx.fillStyle = colors.pipeCap;
    for (i = 0; i < pipePool.count; i++) {
      var capPipe = pool.at(pipePool, i);
      var capX = px(snap, capPipe.x) - overhang;
      var capTop = px(snap, capPipe.gapTop);
      ctx.fillRect(capX, capTop - capH, pipeW + 2 * overhang, capH);
      ctx.fillRect(capX, capTop + gapH, pipeW + 2 * overhang, capH);
    }

    var ghost = world.ghost;
    var gw = cfg.ghost.width;
    var gh = cfg.ghost.height;
    var rad = physics.rotationDeg(cfg, ghost.vy) * Math.PI / cfg.units.halfTurnDeg;
    var cos = Math.cos(rad);
    var sin = Math.sin(rad);
    var base = this.cache.pixelRatio;
    ctx.setTransform(cos * base, sin * base, -sin * base, cos * base, px(snap, ghost.x) * base, px(snap, ghost.y) * base);
    if (this.assets && this.assets.ghost) {
      ctx.drawImage(this.assets.ghost, -gw / 2, -gh / 2, gw, gh);
    } else {
      var eyeR = gw / 2 / 2 / 2;
      ctx.fillStyle = colors.ghostPlaceholder;
      ctx.beginPath();
      ctx.ellipse(0, 0, gw / 2, gh / 2, 0, 0, FULL_TURN);
      ctx.fill();
      ctx.fillStyle = colors.ghostEye;
      ctx.beginPath();
      ctx.arc(-gw / 2 / 2, 0, eyeR, 0, FULL_TURN);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(gw / 2 / 2, 0, eyeR, 0, FULL_TURN);
      ctx.fill();
    }
    ctx.setTransform(base, 0, 0, base, 0, 0);

    ctx.fillStyle = colors.ground;
    ctx.fillRect(0, groundTop, w, cfg.canvas.groundHeight);
    ctx.fillStyle = colors.scoreText;
    ctx.font = cfg.fonts.score;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(score.formatScore(cfg, world.score, world.high), w / 2, groundTop + cfg.canvas.groundHeight / 2);

    if (world.state === READY || world.state === GAME_OVER) {
      var midX = w / 2;
      var midY = groundTop / 2;
      ctx.fillStyle = colors.overlayText;
      if (world.state === GAME_OVER) {
        ctx.font = cfg.fonts.overlayTitle;
        ctx.fillText(cfg.texts.gameOverTitle, midX, midY - gh);
        ctx.font = cfg.fonts.overlayPrompt;
        ctx.fillText(cfg.texts.restartPrompt, midX, midY + gh);
      } else {
        ctx.font = cfg.fonts.overlayPrompt;
        ctx.fillText(cfg.texts.readyPrompt, midX, midY + gh);
      }
    }

    if (cfg.perf.devStats.enabled && this.stats !== null) {
      this._drawDevStats(world);
    }
  };

  FlappyKiro.Renderer = Renderer;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { Renderer: Renderer };
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this);
