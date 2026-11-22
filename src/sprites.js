/*
 * sprites.js: SpriteCache, pre-rendered offscreen sprites (Req 1.5, 2.1, 5.6, 9.1, 9.3 to 9.8, 9.11).
 * Shell module: takes `cfg` in its constructor. All colours, fonts, texts and sizes come from `cfg`.
 * Sprites are rendered once at logical size x pixelRatio; the per-frame path only returns cached surfaces.
 * sprites: { background, pipeBody, pipeCap, ghost, ground, readyOverlay, gameOverOverlay, clouds[],
 *   coin, buttons{id:{normal,focused}}, selector, langList, instructions, goodbye }
 * Language-dependent sprites are rebuilt by setLanguage. Dynamic layers (score, menu, game over)
 * re-render only when their integer inputs change; hot checks compare integers only.
 */
(function (root) {
  "use strict";

  var FlappyKiro = root.FlappyKiro || (root.FlappyKiro = {});

  var isNode = typeof module !== "undefined" && module.exports && typeof require === "function";
  var i18n = isNode ? require("./i18n.js") : FlappyKiro.i18n;
  var textfit = isNode ? require("./textfit.js") : FlappyKiro.textfit;
  var scoreApi = isNode ? require("./score.js") : FlappyKiro;
  var SEPARATOR_LEAD = /^[\s|]+/;
  var BUTTON_KEYS = {
    play: "menuPlay",
    instructions: "menuInstructions",
    quit: "menuQuit",
    back: "instructionsBack",
    quitRound: "menuQuit"
  };
  var INSTRUCTION_KEYS = ["instrFlap", "instrScore", "instrCrash", "instrCoins", "instrMenu"];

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

  function SpriteCache(cfg, createSurface, pixelRatio, lang) {
    this.cfg = cfg;
    this.createSurface = createSurface || defaultCreateSurface;
    this.pixelRatio = pixelRatio;
    this.lang = typeof lang === "string" ? lang : cfg.i18n.languages[0];
    this._built = false;
    this.sprites = {
      background: null,
      pipeBody: null,
      pipeCap: null,
      ghost: null,
      ground: null,
      readyOverlay: null,
      gameOverOverlay: null,
      clouds: [],
      coin: null,
      buttons: {},
      selector: null,
      langList: null,
      instructions: null,
      goodbye: null
    };
    this._ghostImage = null;
    this._cloudSet = null;
    this._resetDynamic();
  }

  // Drops every dynamic layer key (and, with `drop`, the surfaces) so the next call re-renders once.
  SpriteCache.prototype._resetDynamic = function (drop) {
    if (drop || this._scoreSurface === undefined) {
      this._scoreSurface = null;
      this._menuSurface = null;
      this._overSurface = null;
    }
    this._lastScore = null;
    this._lastHigh = null;
    this._lastCoins = null;
    this._menuHigh = null;
    this._menuTotal = null;
    this._overCount = null;
    this._overTotal = null;
  };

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
    this._buildCoin();
    this._buildLanguage();
    this._built = true;
    this._resetDynamic(true);
  };

  // Rebuilds every language-dependent sprite and marks the dynamic layers stale.
  SpriteCache.prototype.setLanguage = function (lang) {
    this.lang = lang;
    if (this._built) {
      this._buildLanguage();
    }
    this._resetDynamic();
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
    this._buildCoin();
    this._buildLanguage();
    this._built = true;
    this._resetDynamic(true);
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
      this._fillFitted(ctx, "overlayTitle", "gameOverTitle", cfg.canvas.width - 2 * cfg.ui.margin, midX, midY - cfg.ghost.height);
      this._fillFitted(ctx, "overlayPrompt", "restartPrompt", cfg.canvas.width - 2 * cfg.ui.margin, midX, midY + cfg.ghost.height);
    } else {
      this._fillFitted(ctx, "overlayPrompt", "readyPrompt", cfg.canvas.width - 2 * cfg.ui.margin, midX, midY + cfg.ghost.height);
    }
    return made.surface;
  };

  // measure(text, sizePx) using the context's own measureText in the role's font for this language.
  // Contexts without measureText fall back to half an em per UTF-16 unit.
  SpriteCache.prototype._measure = function (ctx, role, altRole, altAbove) {
    var cfg = this.cfg;
    var lang = this.lang;
    return function (text, sizePx) {
      var useRole = altRole && sizePx > altAbove ? altRole : role;
      ctx.font = i18n.fontFor(cfg, lang, useRole, sizePx);
      if (typeof ctx.measureText === "function") {
        return ctx.measureText(text).width;
      }
      return (text.length * sizePx) / 2;
    };
  };

  // Draws one label centred at (x, y) in the role font, shrunk to fit maxWidth.
  SpriteCache.prototype._fillFitted = function (ctx, role, key, maxWidth, x, y) {
    var cfg = this.cfg;
    var str = i18n.text(cfg, this.lang, key);
    var size = textfit.fitFontSize(cfg, this._measure(ctx, role), str, maxWidth, cfg.i18n.fontRoles[role].size);
    ctx.font = i18n.fontFor(cfg, this.lang, role, size);
    ctx.fillText(str, x, y);
  };

  // Everything that depends on the language.
  SpriteCache.prototype._buildLanguage = function () {
    var s = this.sprites;
    var cfg = this.cfg;
    s.readyOverlay = this._buildOverlay(false);
    s.gameOverOverlay = this._buildOverlay(true);
    s.buttons = {};
    var ids = Object.keys(BUTTON_KEYS);
    for (var i = 0; i < ids.length; i++) {
      s.buttons[ids[i]] = {
        normal: this._buildButton(ids[i], false),
        focused: this._buildButton(ids[i], true)
      };
    }
    s.selector = this._buildSelector();
    s.langList = this._buildLangList();
    s.instructions = this._buildInstructions();
    s.goodbye = this._buildGoodbye();
  };

  SpriteCache.prototype._buildCoin = function () {
    var co = this.cfg.coins;
    var made = this._make(2 * co.radius, 2 * co.radius);
    var ctx = made.ctx;
    ctx.beginPath();
    ctx.arc(co.radius, co.radius, co.radius - co.outlineWidth / 2, 0, 2 * Math.PI);
    ctx.fillStyle = this.cfg.colors.coinFill;
    ctx.fill();
    ctx.strokeStyle = this.cfg.colors.coinOutline;
    ctx.lineWidth = co.outlineWidth;
    ctx.stroke();
    this.sprites.coin = made.surface;
  };

  SpriteCache.prototype._buildButton = function (id, focused) {
    var cfg = this.cfg;
    var b = cfg.ui.button;
    var r = cfg.ui.layout.rects[id];
    var made = this._make(r.w, r.h);
    var ctx = made.ctx;
    var border = focused ? b.focusWidth : b.borderWidth;
    roundedRectPath(ctx, border / 2, border / 2, r.w - border, r.h - border, b.radius);
    ctx.fillStyle = cfg.colors.buttonFill;
    ctx.fill();
    ctx.strokeStyle = focused ? cfg.colors.buttonFocus : cfg.colors.buttonBorder;
    ctx.lineWidth = border;
    ctx.stroke();
    ctx.fillStyle = cfg.colors.buttonText;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    this._fillFitted(ctx, "button", BUTTON_KEYS[id], r.w - 2 * b.paddingX, r.w / 2, r.h / 2);
    return made.surface;
  };

  // Draws a language's Native_Name in its own font, fitted to maxWidth.
  SpriteCache.prototype._fillNative = function (ctx, code, maxWidth, x, y) {
    var cfg = this.cfg;
    var name = i18n.nativeName(cfg, code);
    var base = cfg.i18n.fontRoles.selector.size;
    var measure = function (text, sizePx) {
      ctx.font = i18n.fontFor(cfg, code, "selector", sizePx);
      return typeof ctx.measureText === "function" ? ctx.measureText(text).width : (text.length * sizePx) / 2;
    };
    var size = textfit.fitFontSize(cfg, measure, name, maxWidth, base);
    ctx.font = i18n.fontFor(cfg, code, "selector", size);
    ctx.fillText(name, x, y);
  };

  SpriteCache.prototype._buildSelector = function () {
    var cfg = this.cfg;
    var r = cfg.ui.layout.rects.selector;
    var made = this._make(r.w, r.h);
    var ctx = made.ctx;
    ctx.fillStyle = cfg.colors.selectorFill;
    ctx.fillRect(0, 0, r.w, r.h);
    ctx.fillStyle = cfg.colors.selectorText;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    this._fillNative(ctx, this.lang, r.w - 2 * cfg.ui.button.borderWidth, r.w / 2, r.h / 2);
    return made.surface;
  };

  // Five rows stacked from rects.lang0; the current language row carries a marker bar.
  SpriteCache.prototype._buildLangList = function () {
    var cfg = this.cfg;
    var rects = cfg.ui.layout.rects;
    var order = cfg.ui.layout.listOrder;
    var first = rects[order[0]];
    var made = this._make(first.w, order.length * first.h);
    var ctx = made.ctx;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (var i = 0; i < order.length; i++) {
      var row = rects[order[i]];
      var y = row.y - first.y;
      ctx.fillStyle = cfg.colors.listFill;
      ctx.fillRect(0, y, row.w, row.h);
      if (cfg.i18n.languages[i] === this.lang) {
        ctx.fillStyle = cfg.colors.listMark;
        ctx.fillRect(0, y, cfg.ui.button.focusWidth * 2, row.h);
      }
      ctx.fillStyle = cfg.colors.selectorText;
      this._fillNative(ctx, cfg.i18n.languages[i], row.w - 2 * cfg.ui.button.focusWidth * 2, row.w / 2, y + row.h / 2);
    }
    return made.surface;
  };

  SpriteCache.prototype._buildInstructions = function () {
    var cfg = this.cfg;
    var lang = this.lang;
    var made = this._make(cfg.canvas.width, cfg.canvas.height);
    var ctx = made.ctx;
    var lines = [];
    for (var i = 0; i < INSTRUCTION_KEYS.length; i++) {
      lines.push(i18n.text(cfg, lang, INSTRUCTION_KEYS[i]));
    }
    var bodySize = cfg.i18n.fontRoles.body.size;
    var measure = this._measure(ctx, "body", "heading", bodySize);
    var bottom = cfg.ui.layout.rects.back.y - cfg.ui.lineGap;
    var layout = textfit.layoutInstructions(cfg, measure, lang, lines, cfg.ui.titleTop, bottom);
    ctx.fillStyle = cfg.colors.panel;
    ctx.fillRect(0, 0, cfg.canvas.width, cfg.canvas.groundTop);
    ctx.fillStyle = cfg.colors.overlayText;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.font = i18n.fontFor(cfg, lang, "heading", layout.title.sizePx);
    ctx.fillText(layout.title.text, layout.title.x, layout.title.y);
    ctx.font = i18n.fontFor(cfg, lang, "body", layout.sizePx);
    for (var j = 0; j < layout.rows.length; j++) {
      ctx.fillText(layout.rows[j].text, layout.rows[j].x, layout.rows[j].y);
    }
    return made.surface;
  };

  SpriteCache.prototype._buildGoodbye = function () {
    var cfg = this.cfg;
    var h = cfg.i18n.fontRoles.button.size + 2 * cfg.ui.lineGap;
    var made = this._make(cfg.canvas.width, h);
    var ctx = made.ctx;
    ctx.fillStyle = cfg.colors.goodbyeText;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    this._fillFitted(ctx, "button", "goodbye", cfg.canvas.width - 2 * cfg.ui.margin, cfg.canvas.width / 2, h / 2);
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

  // Re-renders the ground bar plus score text; called only when score, high or coins changed.
  // With `coins` undefined it draws the legacy Burmese single line (two-argument callers).
  SpriteCache.prototype._renderScore = function (score, high, coins) {
    var cfg = this.cfg;
    if (this._scoreSurface === null) {
      this._scoreSurface = this._make(cfg.canvas.width, cfg.canvas.groundHeight);
    }
    var made = this._scoreSurface;
    var ctx = made.ctx;
    ctx.drawImage(this.sprites.ground, 0, 0, cfg.canvas.width, cfg.canvas.groundHeight);
    ctx.fillStyle = cfg.colors.scoreText;
    if (coins === undefined) {
      ctx.font = cfg.fonts.score;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(FlappyKiro.formatScore(cfg, score, high), cfg.canvas.width / 2, cfg.canvas.groundHeight / 2);
    } else {
      var layout = textfit.layoutScoreBar(cfg, this._measure(ctx, "score"), this.lang, score, high, coins);
      ctx.textBaseline = "top";
      for (var i = 0; i < layout.blocks.length; i++) {
        var block = layout.blocks[i];
        ctx.textAlign = block.align;
        ctx.font = i18n.fontFor(cfg, this.lang, "score", block.sizePx);
        for (var j = 0; j < block.lines.length; j++) {
          ctx.fillText(block.lines[j], block.x, block.y - cfg.canvas.groundTop + j * (block.sizePx + cfg.ui.lineGap));
        }
      }
    }
    this._lastScore = score;
    this._lastHigh = high;
    this._lastCoins = coins;
  };

  // @hot
  SpriteCache.prototype.scoreLayer = function (score, high, coins) {
    if (score !== this._lastScore || high !== this._lastHigh || coins !== this._lastCoins) {
      this._renderScore(score, high, coins);
    }
    return this._scoreSurface.surface;
  };

  // Draws `lines` (already built strings) stacked and centred at (x, midY), each fitted to maxWidth.
  SpriteCache.prototype._fillStack = function (ctx, role, lines, maxWidth, x, midY) {
    var cfg = this.cfg;
    var base = cfg.i18n.fontRoles[role].size;
    var measure = this._measure(ctx, role);
    var size = Math.min(base, Math.floor((cfg.canvas.groundHeight - cfg.ui.lineGap) / 2));
    var i;
    for (i = 0; i < lines.length; i++) {
      size = Math.min(size, textfit.fitFontSize(cfg, measure, lines[i], maxWidth, size));
    }
    var total = lines.length * size + (lines.length - 1) * cfg.ui.lineGap;
    var top = midY - total / 2;
    ctx.font = i18n.fontFor(cfg, this.lang, role, size);
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], x, top + i * (size + cfg.ui.lineGap));
    }
    return total;
  };

  SpriteCache.prototype._renderMenu = function (high, coinTotal) {
    var cfg = this.cfg;
    if (this._menuSurface === null) {
      this._menuSurface = this._make(cfg.canvas.width, cfg.canvas.groundHeight);
    }
    var ctx = this._menuSurface.ctx;
    ctx.drawImage(this.sprites.ground, 0, 0, cfg.canvas.width, cfg.canvas.groundHeight);
    ctx.fillStyle = cfg.colors.scoreText;
    var lines = [
      i18n.text(cfg, this.lang, "highLabel").replace(SEPARATOR_LEAD, "") + scoreApi.displayNumber(high),
      i18n.text(cfg, this.lang, "coinTotalLabel") + scoreApi.displayNumber(coinTotal)
    ];
    this._fillStack(ctx, "score", lines, cfg.canvas.width - 2 * cfg.ui.margin, cfg.canvas.width / 2, cfg.canvas.groundHeight / 2);
    this._menuHigh = high;
    this._menuTotal = coinTotal;
  };

  // @hot
  SpriteCache.prototype.menuLayer = function (high, coinTotal) {
    if (high !== this._menuHigh || coinTotal !== this._menuTotal) {
      this._renderMenu(high, coinTotal);
    }
    return this._menuSurface.surface;
  };

  // Full-canvas layer: a panel with the round coins and the Coin_Total, centred on the overlay midline.
  SpriteCache.prototype._renderOver = function (coinCount, coinTotal) {
    var cfg = this.cfg;
    if (this._overSurface === null) {
      this._overSurface = this._make(cfg.canvas.width, cfg.canvas.height);
    }
    var ctx = this._overSurface.ctx;
    var midY = cfg.canvas.groundTop / 2;
    var width = cfg.canvas.width - 2 * cfg.ui.margin;
    var lines = [
      i18n.text(cfg, this.lang, "coinLabel").replace(SEPARATOR_LEAD, "") + scoreApi.displayNumber(coinCount),
      i18n.text(cfg, this.lang, "coinTotalLabel") + scoreApi.displayNumber(coinTotal)
    ];
    var size = cfg.i18n.fontRoles.body.size;
    var h = lines.length * size + (lines.length - 1) * cfg.ui.lineGap;
    ctx.clearRect(0, 0, cfg.canvas.width, cfg.canvas.height);
    ctx.fillStyle = cfg.colors.panel;
    ctx.fillRect(cfg.ui.margin, midY - h / 2 - cfg.ui.lineGap / 2, width, h + cfg.ui.lineGap);
    ctx.fillStyle = cfg.colors.overlayText;
    this._fillStack(ctx, "body", lines, width, cfg.canvas.width / 2, midY);
    this._overCount = coinCount;
    this._overTotal = coinTotal;
  };

  // @hot
  SpriteCache.prototype.gameOverLayer = function (coinCount, coinTotal) {
    if (coinCount !== this._overCount || coinTotal !== this._overTotal) {
      this._renderOver(coinCount, coinTotal);
    }
    return this._overSurface.surface;
  };

  SpriteCache.defaultCreateSurface = defaultCreateSurface;

  FlappyKiro.SpriteCache = SpriteCache;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { SpriteCache: SpriteCache, defaultCreateSurface: defaultCreateSurface };
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this);
