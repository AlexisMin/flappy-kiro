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
  var MENU = "Menu";
  var INSTRUCTIONS = "Instructions";
  var FULL_TURN = 2 * Math.PI;

  // Button ids (keys of cfg.ui.layout.rects and of sprites.buttons) and focus positions on each screen.
  var ID_PLAY = "play";
  var ID_INSTRUCTIONS = "instructions";
  var ID_QUIT = "quit";
  var ID_BACK = "back";
  var ID_QUIT_ROUND = "quitRound";
  var ID_SELECTOR = "selector";
  var ID_LIST_FIRST = "lang0";
  var FOCUS_PLAY = 0;
  var FOCUS_INSTRUCTIONS = 1;
  var FOCUS_QUIT = 2;
  var FOCUS_BACK = 0;

  // Label keys for the direct-draw fallback.
  var LABEL_KEYS = {
    play: "menuPlay",
    instructions: "menuInstructions",
    quit: "menuQuit",
    back: "instructionsBack",
    quitRound: "menuQuit"
  };
  var INSTRUCTION_KEYS = ["instructionsTitle", "instrFlap", "instrScore", "instrCrash", "instrCoins", "instrMenu"];

  // The i18n module may load after this file in the browser, so it is resolved when first needed.
  function i18nApi() {
    return hasRequire ? require("./i18n.js") : FlappyKiro.i18n;
  }

  // @hot
  // Destination coordinate: rounded when snapping, otherwise unchanged. Never written back to the world.
  function px(snap, v) {
    return snap ? Math.round(v) : v;
  }

  // @hot
  // Blits a sprite at the rectangle's position and size.
  function blitRect(ctx, surface, r) {
    ctx.drawImage(surface, r.x, r.y, r.w, r.h);
  }

  // @hot
  // Blits a Menu_Button sprite, in its focus variant when `focused`.
  function drawButton(sprites, ctx, rects, id, focused) {
    var pair = sprites.buttons[id];
    blitRect(ctx, focused ? pair.focused : pair.normal, rects[id]);
  }

  // @hot
  // Selector, then the language list when open.
  function drawSelector(cfg, sprites, ctx, rects, ui) {
    blitRect(ctx, sprites.selector, rects[ID_SELECTOR]);
    if (ui.listOpen) {
      var first = rects[ID_LIST_FIRST];
      ctx.drawImage(sprites.langList, first.x, first.y, first.w, cfg.ui.layout.listOrder.length * first.h);
    }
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
  Renderer.prototype.draw = function (world, ui, nowMs) {
    var cache = this.cache;
    var sprites = cache.sprites;
    if (sprites.background === null) {
      this._drawDirect(world, ui, nowMs);
      return;
    }
    var shell = ui ? ui.screen : null;
    var onMenu = shell === MENU;
    var onInstructions = shell === INSTRUCTIONS;
    var rects = ui ? this.cfg.ui.layout.rects : null;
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

    // 3c. Coins: in front of pipes and clouds, behind the Ghost; nothing when none are live.
    var coinSet = world.coins;
    if (coinSet && coinSet.active > 0) {
      var coinR = cfg.coins.radius;
      var coinSlots = coinSet.items;
      for (i = 0; i < coinSet.capacity; i++) {
        var coin = coinSlots[i];
        if (coin.live) {
          ctx.drawImage(sprites.coin, px(snap, coin.x - coinR), px(snap, coin.y - coinR), 2 * coinR, 2 * coinR);
        }
      }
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

    // 5. Ground area: score layer in a round, stats layer on the Menu, plain ground on Instructions.
    var groundSurface;
    if (onMenu) {
      groundSurface = cache.menuLayer(world.high, world.coinTotal);
    } else if (onInstructions) {
      groundSurface = sprites.ground;
    } else if (ui) {
      groundSurface = cache.scoreLayer(world.score, world.high, world.coinCount);
    } else {
      groundSurface = cache.scoreLayer(world.score, world.high);
    }
    ctx.drawImage(groundSurface, 0, groundTop, cfg.canvas.width, cfg.canvas.groundHeight);

    // 6. Screen content.
    if (onMenu) {
      var focus = ui.focus;
      drawButton(sprites, ctx, rects, ID_PLAY, focus === FOCUS_PLAY);
      drawButton(sprites, ctx, rects, ID_INSTRUCTIONS, focus === FOCUS_INSTRUCTIONS);
      drawButton(sprites, ctx, rects, ID_QUIT, focus === FOCUS_QUIT);
      drawSelector(cfg, sprites, ctx, rects, ui);
      if (nowMs < ui.goodbyeUntil) {
        var quitRect = rects[ID_QUIT];
        ctx.drawImage(sprites.goodbye, 0, quitRect.y + quitRect.h + cfg.ui.button.gap, cfg.canvas.width,
          cfg.i18n.fontRoles.button.size + 2 * cfg.ui.lineGap);
      }
    } else if (onInstructions) {
      ctx.drawImage(sprites.instructions, 0, 0, cfg.canvas.width, cfg.canvas.height);
      drawButton(sprites, ctx, rects, ID_BACK, ui.focus === FOCUS_BACK);
      drawSelector(cfg, sprites, ctx, rects, ui);
    } else {
      var state = world.state;
      if (state === READY) {
        ctx.drawImage(sprites.readyOverlay, 0, 0, cfg.canvas.width, cfg.canvas.height);
      } else if (state === GAME_OVER) {
        ctx.drawImage(sprites.gameOverOverlay, 0, 0, cfg.canvas.width, cfg.canvas.height);
        if (ui) {
          ctx.drawImage(cache.gameOverLayer(world.coinCount, world.coinTotal), 0, 0, cfg.canvas.width, cfg.canvas.height);
        }
      }
      if (ui && state !== "Playing") {
        drawButton(sprites, ctx, rects, ID_QUIT_ROUND, false);
      }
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
  Renderer.prototype._drawDirect = function (world, ui, nowMs) {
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

    var coinSet = world.coins;
    if (coinSet && coinSet.active > 0) {
      ctx.fillStyle = colors.coinFill;
      ctx.strokeStyle = colors.coinOutline;
      ctx.lineWidth = cfg.coins.outlineWidth;
      for (i = 0; i < coinSet.capacity; i++) {
        var coin = coinSet.items[i];
        if (coin.live) {
          ctx.beginPath();
          ctx.arc(px(snap, coin.x), px(snap, coin.y), cfg.coins.radius, 0, FULL_TURN);
          ctx.fill();
          ctx.stroke();
        }
      }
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
    if (ui) {
      this._drawDirectScreens(world, ui, nowMs);
      if (cfg.perf.devStats.enabled && this.stats !== null) {
        this._drawDevStats(world);
      }
      return;
    }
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

  // Fallback text: current language, role font, centred at (x, y).
  Renderer.prototype._directText = function (ui, role, key, x, y) {
    var cfg = this.cfg;
    var api = i18nApi();
    this.ctx.font = api.fontFor(cfg, ui.lang, role);
    this.ctx.fillText(api.text(cfg, ui.lang, key), x, y);
  };

  Renderer.prototype._directButton = function (ui, id, focused) {
    var cfg = this.cfg;
    var ctx = this.ctx;
    var r = cfg.ui.layout.rects[id];
    var border = focused ? cfg.ui.button.focusWidth : cfg.ui.button.borderWidth;
    ctx.fillStyle = focused ? cfg.colors.buttonFocus : cfg.colors.buttonBorder;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = cfg.colors.buttonFill;
    ctx.fillRect(r.x + border, r.y + border, r.w - 2 * border, r.h - 2 * border);
    ctx.fillStyle = cfg.colors.buttonText;
    this._directText(ui, "button", LABEL_KEYS[id], r.x + r.w / 2, r.y + r.h / 2);
  };

  Renderer.prototype._directSelector = function (ui) {
    var cfg = this.cfg;
    var ctx = this.ctx;
    var api = i18nApi();
    var rects = cfg.ui.layout.rects;
    var r = rects[ID_SELECTOR];
    ctx.fillStyle = cfg.colors.selectorFill;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = cfg.colors.selectorText;
    ctx.font = api.fontFor(cfg, ui.lang, "selector");
    ctx.fillText(api.nativeName(cfg, ui.lang), r.x + r.w / 2, r.y + r.h / 2);
    if (!ui.listOpen) {
      return;
    }
    var order = cfg.ui.layout.listOrder;
    for (var i = 0; i < order.length; i++) {
      var row = rects[order[i]];
      var code = cfg.i18n.languages[i];
      ctx.fillStyle = cfg.colors.listFill;
      ctx.fillRect(row.x, row.y, row.w, row.h);
      if (code === ui.lang) {
        ctx.fillStyle = cfg.colors.listMark;
        ctx.fillRect(row.x, row.y, cfg.ui.button.focusWidth * 2, row.h);
      }
      ctx.fillStyle = cfg.colors.selectorText;
      ctx.font = api.fontFor(cfg, code, "selector");
      ctx.fillText(api.nativeName(cfg, code), row.x + row.w / 2, row.y + row.h / 2);
    }
  };

  // Fallback for the Menu, Instructions, Ready, Playing and GameOver content with plain canvas calls.
  Renderer.prototype._drawDirectScreens = function (world, ui, nowMs) {
    var cfg = this.cfg;
    var ctx = this.ctx;
    var colors = cfg.colors;
    var api = i18nApi();
    var w = cfg.canvas.width;
    var groundTop = cfg.canvas.groundTop;
    var midY = groundTop / 2;
    var barY = groundTop + cfg.canvas.groundHeight / 2;
    var lang = ui.lang;
    var rects = cfg.ui.layout.rects;
    var focus = ui.focus;
    var i;
    ctx.fillStyle = colors.scoreText;
    if (ui.screen === MENU) {
      ctx.font = api.fontFor(cfg, lang, "score");
      ctx.fillText(api.text(cfg, lang, "coinTotalLabel") + score.displayNumber(world.coinTotal), w / 2, barY);
      this._directButton(ui, ID_PLAY, focus === FOCUS_PLAY);
      this._directButton(ui, ID_INSTRUCTIONS, focus === FOCUS_INSTRUCTIONS);
      this._directButton(ui, ID_QUIT, focus === FOCUS_QUIT);
      this._directSelector(ui);
      if (nowMs < ui.goodbyeUntil) {
        ctx.fillStyle = colors.goodbyeText;
        this._directText(ui, "button", "goodbye", w / 2, rects[ID_QUIT].y + rects[ID_QUIT].h + cfg.ui.button.gap);
      }
      return;
    }
    if (ui.screen === INSTRUCTIONS) {
      ctx.fillStyle = colors.panel;
      ctx.fillRect(0, 0, w, groundTop);
      ctx.fillStyle = colors.overlayText;
      var rowH = cfg.i18n.fontRoles.body.size + cfg.ui.lineGap;
      for (i = 0; i < INSTRUCTION_KEYS.length; i++) {
        this._directText(ui, i === 0 ? "heading" : "body", INSTRUCTION_KEYS[i], w / 2, cfg.ui.titleTop + i * rowH);
      }
      this._directButton(ui, ID_BACK, focus === FOCUS_BACK);
      this._directSelector(ui);
      return;
    }
    ctx.font = api.fontFor(cfg, lang, "score");
    ctx.fillText(api.text(cfg, lang, "scoreLabel") + score.displayNumber(world.score) +
      api.text(cfg, lang, "highLabel") + score.displayNumber(world.high) +
      api.text(cfg, lang, "coinLabel") + score.displayNumber(world.coinCount), w / 2, barY);
    var state = world.state;
    ctx.fillStyle = colors.overlayText;
    if (state === GAME_OVER) {
      this._directText(ui, "heading", "gameOverTitle", w / 2, midY - cfg.ghost.height);
      this._directText(ui, "body", "restartPrompt", w / 2, midY + cfg.ghost.height);
      this._directText(ui, "body", "coinLabel", w / 2, midY + 2 * cfg.ghost.height);
      ctx.fillText(score.displayNumber(world.coinCount) + " / " + score.displayNumber(world.coinTotal),
        w / 2, midY + 2 * cfg.ghost.height + cfg.i18n.fontRoles.body.size);
    } else if (state === READY) {
      this._directText(ui, "body", "readyPrompt", w / 2, midY + cfg.ghost.height);
    }
    if (state !== "Playing") {
      this._directButton(ui, ID_QUIT_ROUND, false);
    }
  };

  FlappyKiro.Renderer = Renderer;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { Renderer: Renderer };
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this);
