/*
 * sprites.js: SpriteCache, pre-rendered offscreen sprites (Req 1.5, 2.1, 5.6, 9.1, 9.3 to 9.8, 9.11).
 * Shell module: takes `cfg` in its constructor. All colours, fonts, texts and sizes come from `cfg`.
 * Sprites are rendered once at logical size x pixelRatio; the per-frame path only returns cached surfaces.
 * sprites: { background, pipeBody, pipeCap, ghost, ground, readyOverlay, gameOverOverlay, clouds[] }
 */
(function (root) {
  "use strict";

  var FlappyKiro = root.FlappyKiro || (root.FlappyKiro = {});

  // OffscreenCanvas when it exists, otherwise an unattached <canvas> element.
  function defaultCreateSurface(w, h) {
    if (typeof OffscreenCanvas !== "undefined") {
      return new OffscreenCanvas(w, h);
    }
    var canvas = root.document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    return canvas;
  }

  // Deterministic value in [0, 1) for a given integer index (no state, no magic constants).
  function unit(index) {
    return (Math.sin(index) + 1) / 2;
  }

  function roundedRectPath(ctx, x, y, w, h, r) {
    var radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function SpriteCache(cfg, createSurface, pixelRatio) {
    this.cfg = cfg;
    this.createSurface = createSurface || defaultCreateSurface;
    this.pixelRatio = pixelRatio;
    this.sprites = {
      background: null,
      pipeBody: null,
      pipeCap: null,
      ghost: null,
      ground: null,
      readyOverlay: null,
      gameOverOverlay: null,
      clouds: []
    };
    this._ghostImage = null;
    this._cloudSet = null;
    this._scoreSurface = null;
    this._lastScore = null;
    this._lastHigh = null;
  }

  // Creates a surface of logical size w x h at the current pixel ratio, with a scaled 2D context.
  SpriteCache.prototype._make = function (w, h) {
    var pr = this.pixelRatio;
    var surface = this.createSurface(Math.ceil(w * pr), Math.ceil(h * pr));
    var ctx = surface.getContext("2d");
    ctx.setTransform(pr, 0, 0, pr, 0, 0);
    return { surface: surface, ctx: ctx };
  };

  SpriteCache.prototype.build = function (ghostImage) {
    this._ghostImage = ghostImage || null;
    this._buildStatic();
    this._buildGhost();
    this._buildClouds();
    this._scoreSurface = null;
    this._lastScore = null;
    this._lastHigh = null;
  };

  SpriteCache.prototype.rebuildGhost = function (ghostImage) {
    this._ghostImage = ghostImage || null;
    this._buildGhost();
  };

  SpriteCache.prototype.rebuildScale = function (pixelRatio) {
    this.pixelRatio = pixelRatio;
    this._buildStatic();
    this._buildGhost();
    this._buildClouds();
    this._scoreSurface = null;
    this._lastScore = null;
    this._lastHigh = null;
  };

  SpriteCache.prototype.setClouds = function (cloudSet) {
    this._cloudSet = cloudSet;
    this._buildClouds();
  };

  SpriteCache.prototype._buildStatic = function () {
    var cfg = this.cfg;
    var s = this.sprites;
    var made;
    var ctx;

    made = this._make(cfg.canvas.width, cfg.canvas.height);
    ctx = made.ctx;
    ctx.fillStyle = cfg.colors.background;
    ctx.fillRect(0, 0, cfg.canvas.width, cfg.canvas.height);
    this._drawTexture(ctx);
    s.background = made.surface;

    made = this._make(cfg.pipes.width, cfg.canvas.groundTop);
    made.ctx.fillStyle = cfg.colors.pipe;
    made.ctx.fillRect(0, 0, cfg.pipes.width, cfg.canvas.groundTop);
    s.pipeBody = made.surface;

    var capWidth = cfg.pipes.width + 2 * cfg.pipes.capOverhang;
    made = this._make(capWidth, cfg.pipes.capHeight);
    made.ctx.fillStyle = cfg.colors.pipeCap;
    made.ctx.fillRect(0, 0, capWidth, cfg.pipes.capHeight);
    s.pipeCap = made.surface;

    made = this._make(cfg.canvas.width, cfg.canvas.groundHeight);
    made.ctx.fillStyle = cfg.colors.ground;
    made.ctx.fillRect(0, 0, cfg.canvas.width, cfg.canvas.groundHeight);
    s.ground = made.surface;

    s.readyOverlay = this._buildOverlay(false);
    s.gameOverOverlay = this._buildOverlay(true);
  };

  // Seeded "hand-sketched" strokes: the same picture on every build.
  SpriteCache.prototype._drawTexture = function (ctx) {
    var cfg = this.cfg;
    var t = cfg.texture;
    var perStroke = t.seedsPerStroke;
    ctx.strokeStyle = cfg.colors.backgroundTexture;
    ctx.lineWidth = t.strokeWidth;
    for (var i = 0; i < t.strokeCount; i++) {
      var base = t.seed + i * perStroke;
      var x = unit(base) * cfg.canvas.width;
      var y = unit(base + 1) * cfg.canvas.height;
      var len = t.strokeLengthMin + unit(base + 2) * (t.strokeLengthMax - t.strokeLengthMin);
      var angle = unit(base + perStroke - 1) * Math.PI;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
      ctx.stroke();
    }
  };

  SpriteCache.prototype._buildOverlay = function (isGameOver) {
    var cfg = this.cfg;
    var made = this._make(cfg.canvas.width, cfg.canvas.height);
    var ctx = made.ctx;
    var midX = cfg.canvas.width / 2;
    var midY = cfg.canvas.groundTop / 2;
    ctx.fillStyle = cfg.colors.overlayText;
    ctx.shadowColor = cfg.colors.overlayShadow;
    ctx.shadowOffsetX = 1;
    ctx.shadowOffsetY = 1;
    ctx.shadowBlur = 2;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (isGameOver) {
      ctx.font = cfg.fonts.overlayTitle;
      ctx.fillText(cfg.texts.gameOverTitle, midX, midY - cfg.ghost.height);
      ctx.font = cfg.fonts.overlayPrompt;
      ctx.fillText(cfg.texts.restartPrompt, midX, midY + cfg.ghost.height);
    } else {
      ctx.font = cfg.fonts.overlayPrompt;
      ctx.fillText(cfg.texts.readyPrompt, midX, midY + cfg.ghost.height);
    }
    return made.surface;
  };

  // ghosty.png scaled to ghost size, or a placeholder rounded shape with two eyes.
  SpriteCache.prototype._buildGhost = function () {
    var cfg = this.cfg;
    var w = cfg.ghost.width;
    var h = cfg.ghost.height;
    var made = this._make(w, h);
    var ctx = made.ctx;
    if (this._ghostImage) {
      ctx.drawImage(this._ghostImage, 0, 0, w, h);
    } else {
      ctx.fillStyle = cfg.colors.ghostPlaceholder;
      roundedRectPath(ctx, 0, 0, w, h, w / 2);
      ctx.fill();
      var eyeRadius = w / 2 / 2 / 2;
      ctx.fillStyle = cfg.colors.ghostEye;
      for (var i = 0; i < 2; i++) {
        var eyeX = i === 0 ? w / 2 - w / 2 / 2 : w / 2 + w / 2 / 2;
        ctx.beginPath();
        ctx.arc(eyeX, h / 2, eyeRadius, 0, 2 * Math.PI);
        ctx.fill();
      }
    }
    this.sprites.ghost = made.surface;
  };

  // One sprite per live cloud, opacity baked into the pixels.
  SpriteCache.prototype._buildClouds = function () {
    var list = this.sprites.clouds;
    var set = this._cloudSet;
    var n = set ? set.count : 0;
    list.length = 0;
    for (var i = 0; i < n; i++) {
      var cloud = set.items[i];
      var made = this._make(cloud.w, cloud.h);
      made.ctx.globalAlpha = cloud.opacity;
      made.ctx.fillStyle = this.cfg.colors.cloud;
      roundedRectPath(made.ctx, 0, 0, cloud.w, cloud.h, this.cfg.clouds.cornerRadius);
      made.ctx.fill();
      list.push(made.surface);
    }
  };

  // Re-renders the ground bar plus score text; called only when score or high changed.
  SpriteCache.prototype._renderScore = function (score, high) {
    var cfg = this.cfg;
    if (this._scoreSurface === null) {
      this._scoreSurface = this._make(cfg.canvas.width, cfg.canvas.groundHeight);
    }
    var made = this._scoreSurface;
    var ctx = made.ctx;
    ctx.drawImage(this.sprites.ground, 0, 0, cfg.canvas.width, cfg.canvas.groundHeight);
    ctx.fillStyle = cfg.colors.scoreText;
    ctx.font = cfg.fonts.score;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(FlappyKiro.formatScore(cfg, score, high), cfg.canvas.width / 2, cfg.canvas.groundHeight / 2);
    this._lastScore = score;
    this._lastHigh = high;
  };

  // @hot
  SpriteCache.prototype.scoreLayer = function (score, high) {
    if (score !== this._lastScore || high !== this._lastHigh) {
      this._renderScore(score, high);
    }
    return this._scoreSurface.surface;
  };

  SpriteCache.defaultCreateSurface = defaultCreateSurface;

  FlappyKiro.SpriteCache = SpriteCache;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { SpriteCache: SpriteCache, defaultCreateSurface: defaultCreateSurface };
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this);
