/*
 * config.js: single source of every constant and parameter of Flappy Kiro.
 *
 * Conventions used by every file in src/
 * - Namespace / IIFE: each file is a classic script wrapped in an IIFE that starts
 *   with "use strict". It attaches its exports to the global `FlappyKiro` object
 *   (created if missing), so the game runs from file:// without ES modules. When
 *   `module` exists (Node tests) the same exports are also set on module.exports.
 * - Hot path: functions that run every frame (step, integrate, scroll, draw, ...)
 *   are marked with a `// @hot` comment. Code under that marker must not allocate
 *   (no object/array/closure creation, no string building) and must not read
 *   FlappyKiro.CONFIG directly; it receives `cfg` as a parameter.
 * - config.js has no dependencies and loads first.
 */
(function (root) {
  "use strict";

  var FlappyKiro = root.FlappyKiro || (root.FlappyKiro = {});

  function defaults() {
    return {
      canvas: {
        width: 480,
        height: 640,
        groundHeight: 64,
        groundTop: 0, // derived: height - groundHeight
        aspect: 0 // derived: width / height
      },
      ghost: {
        width: 34,
        height: 34,
        startX: 0, // derived: round(canvas.width * startXRatio)
        startXRatio: 0.25,
        startY: 0, // derived: round(canvas.height * startYRatio)
        startYRatio: 0.5,
        tiltUpMaxDeg: 25,
        tiltDownMaxDeg: 90
      },
      physics: {
        gravity: 1500,
        flapVelocity: -450,
        maxFallSpeed: 900,
        maxDt: 0.1
      },
      pipes: {
        speed: 120,
        width: 60,
        spacing: 220,
        gapHeight: 160,
        gapMargin: 40,
        capHeight: 24,
        capOverhang: 4
      },
      clouds: {
        countMin: 3,
        countMax: 6,
        opacityMin: 0.4,
        opacityMax: 0.8,
        speedMin: 10,
        speedMax: 60,
        widthMin: 60,
        widthMax: 140,
        heightMin: 28,
        heightMax: 48,
        cornerRadius: 14
      },
      units: {
        msPerSecond: 1000,
        halfTurnDeg: 180
      },
      round: {
        restartLockMs: 500
      },
      score: {
        highMax: 999999999,
        storageKey: "flappyKiro.high"
      },
      assets: {
        ghostImage: "assets/ghosty.png",
        jumpSound: "assets/jump.wav",
        gameOverSound: "assets/game_over.wav",
        loadTimeoutMs: 5000
      },
      colors: {
        background: "#8ed0f0",
        backgroundTexture: "#7bc0e4",
        cloud: "#ffffff",
        pipe: "#4caf50",
        pipeCap: "#2e7d32",
        ground: "#2f3e55",
        scoreText: "#ffffff",
        ghostPlaceholder: "#ffffff",
        ghostEye: "#000000",
        overlayText: "#ffffff",
        overlayShadow: "#00000066"
      },
      fonts: {
        score: "bold 20px 'Myanmar Text', 'Noto Sans Myanmar', Padauk, sans-serif",
        overlayTitle: "bold 40px 'Myanmar Text', 'Noto Sans Myanmar', Padauk, sans-serif",
        overlayPrompt: "18px 'Myanmar Text', 'Noto Sans Myanmar', Padauk, sans-serif"
      },
      texts: {
        // Burmese (Myanmar) texts. English: "Press Space, click or tap to start",
        // "Game Over", "Press Space, click or tap to restart", "Score: ", " | High: ".
        readyPrompt: "စတင်ရန် Space ကိုနှိပ်ပါ သို့မဟုတ် တို့ပါ",
        gameOverTitle: "ဂိမ်းပြီးပါပြီ",
        restartPrompt: "ပြန်ကစားရန် Space ကိုနှိပ်ပါ သို့မဟုတ် တို့ပါ",
        scoreLabel: "ရမှတ်: ",
        highLabel: " | အမြင့်ဆုံး: "
      },
      texture: {
        seed: 1337,
        strokeCount: 220,
        strokeLengthMin: 6,
        strokeLengthMax: 18,
        strokeWidth: 1,
        seedsPerStroke: 4
      },
      perf: {
        targetFps: 60,
        frameBudgetMs: 0, // derived: 1000 / targetFps
        pipePool: {
          margin: 2,
          capacity: null // derived when not given: ceil((width + pipes.width) / spacing) + margin
        },
        cloudPool: {
          capacity: null // derived when not given: clouds.countMax
        },
        eventCapacity: 4,
        render: {
          maxPixelRatio: 2,
          snapToPixels: true
        },
        devStats: {
          enabled: false,
          windowFrames: 120,
          slowFrameFactor: 1.5,
          refreshEveryFrames: 30,
          x: 8,
          y: 16,
          font: "12px monospace",
          color: "#ffff00"
        }
      }
    };
  }

  // Paths that are always computed and may not be overridden.
  var ALWAYS_DERIVED = [
    "canvas.groundTop",
    "canvas.aspect",
    "ghost.startX",
    "ghost.startY",
    "perf.frameBudgetMs"
  ];

  function isPlainObject(v) {
    return v !== null && typeof v === "object" && !Array.isArray(v);
  }

  function typeName(v) {
    return v === null ? "null" : typeof v;
  }

  // Merges `src` into `dst` in place. Unknown keys and type mismatches throw.
  function merge(dst, src, path) {
    if (!isPlainObject(src)) {
      throw new Error("createConfig: '" + (path || "overrides") + "' must be an object");
    }
    Object.keys(src).forEach(function (key) {
      var here = path ? path + "." + key : key;
      if (!Object.prototype.hasOwnProperty.call(dst, key)) {
        throw new Error("createConfig: unknown config key '" + here + "'");
      }
      if (ALWAYS_DERIVED.indexOf(here) !== -1) {
        throw new Error("createConfig: '" + here + "' is derived and cannot be overridden");
      }
      var base = dst[key];
      var val = src[key];
      if (isPlainObject(base)) {
        merge(base, val, here);
      } else if (base === null) {
        // Optional derived numbers (pool capacities): accept a number or null.
        if (val !== null && typeof val !== "number") {
          throw new Error("createConfig: '" + here + "' must be a number or null");
        }
        dst[key] = val;
      } else {
        if (typeof val !== typeName(base)) {
          throw new Error(
            "createConfig: '" + here + "' must be of type " + typeName(base) + ", got " + typeName(val)
          );
        }
        dst[key] = val;
      }
    });
  }

  function deepFreeze(obj) {
    Object.keys(obj).forEach(function (key) {
      var v = obj[key];
      if (v !== null && typeof v === "object" && !Object.isFrozen(v)) {
        deepFreeze(v);
      }
    });
    return Object.freeze(obj);
  }

  function derive(c) {
    c.canvas.groundTop = c.canvas.height - c.canvas.groundHeight;
    c.canvas.aspect = c.canvas.width / c.canvas.height;
    c.ghost.startX = Math.round(c.canvas.width * c.ghost.startXRatio);
    c.ghost.startY = Math.round(c.canvas.height * c.ghost.startYRatio);
    c.perf.frameBudgetMs = c.units.msPerSecond / c.perf.targetFps;
    if (c.perf.pipePool.capacity === null) {
      c.perf.pipePool.capacity =
        Math.ceil((c.canvas.width + c.pipes.width) / c.pipes.spacing) + c.perf.pipePool.margin;
    }
    if (c.perf.cloudPool.capacity === null) {
      c.perf.cloudPool.capacity = c.clouds.countMax;
    }
  }

  function validate(c) {
    var errors = [];
    function need(ok, msg) {
      if (!ok) {
        errors.push(msg);
      }
    }
    function isNum(v) {
      return typeof v === "number" && isFinite(v);
    }

    // Every number must be finite.
    (function walk(o, p) {
      Object.keys(o).forEach(function (k) {
        var v = o[k];
        var here = p + "." + k;
        if (typeof v === "number") {
          need(isFinite(v), here + " must be a finite number");
        } else if (isPlainObject(v)) {
          walk(v, here);
        }
      });
    })(c, "config");

    var cl = c.clouds;
    need(cl.countMin >= 3, "clouds.countMin must be >= 3 (Req 9.2)");
    need(cl.countMax <= 6, "clouds.countMax must be <= 6 (Req 9.2)");
    need(cl.countMin <= cl.countMax, "clouds.countMin must be <= clouds.countMax");
    need(
      cl.opacityMin >= 0.4 && cl.opacityMin <= cl.opacityMax && cl.opacityMax <= 0.8,
      "clouds opacity must satisfy 0.4 <= opacityMin <= opacityMax <= 0.8 (Req 9.2)"
    );
    need(cl.speedMin < cl.speedMax, "clouds.speedMin must be < clouds.speedMax (Req 9.12)");
    need(cl.speedMax < c.pipes.speed, "clouds.speedMax must be < pipes.speed (Req 9.12)");
    need(
      c.pipes.gapHeight >= c.ghost.height + 60,
      "pipes.gapHeight must be >= ghost.height + 60 (Req 4.5)"
    );
    need(
      c.pipes.gapMargin * 2 + c.pipes.gapHeight <= c.canvas.groundTop,
      "pipes.gapMargin * 2 + pipes.gapHeight must be <= canvas.groundTop (Req 4.4)"
    );
    need(c.physics.flapVelocity < 0, "physics.flapVelocity must be < 0");
    need(c.physics.gravity > 0, "physics.gravity must be > 0");
    need(c.physics.maxDt > 0, "physics.maxDt must be > 0");
    need(
      typeof c.score.highMax === "number" && Number.isSafeInteger(c.score.highMax) && c.score.highMax > 0,
      "score.highMax must be a positive safe integer"
    );
    need(
      Number.isInteger(c.perf.targetFps) && c.perf.targetFps >= 30 && c.perf.targetFps <= 240,
      "perf.targetFps must be an integer in [30, 240]"
    );
    need(c.perf.pipePool.margin >= 1, "perf.pipePool.margin must be >= 1");
    var maxAlive = Math.floor((c.canvas.width + c.pipes.width) / c.pipes.spacing) + 1;
    need(
      isNum(c.perf.pipePool.capacity) && c.perf.pipePool.capacity >= maxAlive,
      "perf.pipePool.capacity must be >= " + maxAlive
    );
    need(
      isNum(c.perf.cloudPool.capacity) && c.perf.cloudPool.capacity >= cl.countMax,
      "perf.cloudPool.capacity must be >= clouds.countMax"
    );
    need(c.perf.eventCapacity >= 2, "perf.eventCapacity must be >= 2");
    need(c.perf.render.maxPixelRatio >= 1, "perf.render.maxPixelRatio must be >= 1");
    need(c.perf.devStats.windowFrames >= 1, "perf.devStats.windowFrames must be >= 1");
    need(c.perf.devStats.refreshEveryFrames >= 1, "perf.devStats.refreshEveryFrames must be >= 1");

    if (errors.length > 0) {
      throw new Error("createConfig: invalid config: " + errors.join("; "));
    }
  }

  function createConfig(overrides) {
    var cfg = defaults();
    if (overrides !== undefined) {
      merge(cfg, overrides, "");
    }
    derive(cfg);
    validate(cfg);
    return deepFreeze(cfg);
  }

  FlappyKiro.createConfig = createConfig;
  FlappyKiro.CONFIG = createConfig();

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { createConfig: createConfig, CONFIG: FlappyKiro.CONFIG };
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this);
