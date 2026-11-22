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
        overlayShadow: "#00000066",
        coinFill: "#ffd23f",
        coinOutline: "#c79100",
        buttonFill: "#2f3e55",
        buttonBorder: "#ffffff",
        buttonText: "#ffffff",
        buttonFocus: "#ffd23f",
        selectorFill: "#2f3e55",
        selectorText: "#ffffff",
        listFill: "#1f2a3b",
        listMark: "#ffd23f",
        panel: "#00000066",
        goodbyeText: "#ffffff"
      },
      coins: {
        spawnChance: 0.35, // probability per Pipe_Pair, finite, 0..1 (Req 6.1, 6.10)
        radius: 10, // px, drawn diameter is 2 * radius (Req 9.1)
        edgePadding: 4, // px between coin edge and Gap edge (Req 6.1)
        poolCapacity: null, // derived when null: perf.pipePool.capacity (Req 6.6, 6.9)
        totalMax: 999999999, // Coin_Total ceiling (Req 8.5)
        outlineWidth: 2, // px, darker gold outline
        storageKey: "flappyKiro.coins" // (Req 8.1)
      },
      i18n: {
        languages: ["my", "en", "zh", "th", "hi"], // first entry is the default for sprite callers
        fallback: "en", // used for missing strings and when nothing else matches (Req 1.10, 2.5)
        storageKey: "flappyKiro.language", // (Req 2.1)
        nativeNames: { my: "မြန်မာ", en: "English", zh: "中文", th: "ไทย", hi: "हिन्दी" },
        families: {
          my: "'Myanmar Text', 'Noto Sans Myanmar', Padauk, sans-serif",
          en: "'Segoe UI', Arial, sans-serif",
          zh: "'Microsoft YaHei', 'PingFang SC', 'Noto Sans SC', 'Noto Sans CJK SC', sans-serif",
          th: "'Leelawadee UI', 'Noto Sans Thai', Tahoma, sans-serif",
          hi: "'Nirmala UI', 'Noto Sans Devanagari', Mangal, sans-serif"
        },
        scriptFamilies: { my: "Myanmar", zh: "CJK", th: "Thai", hi: "Devanagari" },
        fontRoles: {
          score: { weight: "bold", size: 20 },
          overlayTitle: { weight: "bold", size: 40 },
          overlayPrompt: { weight: "", size: 18 },
          button: { weight: "bold", size: 20 },
          heading: { weight: "bold", size: 28 },
          body: { weight: "", size: 16 },
          selector: { weight: "", size: 16 }
        },
        translations: {
          // Burmese: only the new keys. The legacy strings stay in cfg.texts.
          my: {
            coinLabel: " | ဒင်္ဂါး: ",
            coinTotalLabel: "ဒင်္ဂါးစုစုပေါင်း: ",
            menuPlay: "ကစားမည်",
            menuInstructions: "လမ်းညွှန်",
            menuQuit: "ထွက်မည်",
            goodbye: "ကစားပေးတဲ့အတွက် ကျေးဇူးတင်ပါတယ်",
            instructionsTitle: "ကစားနည်း",
            instructionsBack: "နောက်သို့",
            instrFlap: "ပျံရန် Space ကိုနှိပ်ပါ၊ ကလစ်နှိပ်ပါ သို့မဟုတ် တို့ပါ",
            instrScore: "ပိုက်များအကြား ကြားဖြတ်ပျံ၍ ရမှတ်ရယူပါ",
            instrCrash: "ပိုက်၊ မြေပြင် သို့မဟုတ် မျက်နှာပြင်အပေါ်ဘက်ကို ထိမိလျှင် ဂိမ်းပြီးပါမည်",
            instrCoins: "ဒင်္ဂါးများကို ထိမိအောင် ပျံ၍ စုဆောင်းပါ",
            instrMenu: "မီနူးသို့ပြန်ရန် Esc ခလုတ် သို့မဟုတ် ထွက်မည် ခလုတ်ကို နှိပ်ပါ"
          },
          en: {
            readyPrompt: "Press Space, click or tap to start",
            gameOverTitle: "Game Over",
            restartPrompt: "Press Space, click or tap to restart",
            scoreLabel: "Score: ",
            highLabel: " | High: ",
            coinLabel: " | Coins: ",
            coinTotalLabel: "Total coins: ",
            menuPlay: "Play",
            menuInstructions: "Instructions",
            menuQuit: "Quit",
            goodbye: "Thanks for playing. Goodbye!",
            instructionsTitle: "How to Play",
            instructionsBack: "Back",
            instrFlap: "Press Space, click or tap to flap upward.",
            instrScore: "Fly through the gaps between pipes to score.",
            instrCrash: "Touching a pipe, the ground or the top of the screen ends the round.",
            instrCoins: "Fly into coins to collect them.",
            instrMenu: "Press Escape or the Quit button to return to the menu."
          },
          zh: {
            readyPrompt: "按空格键、点击或轻触开始",
            gameOverTitle: "游戏结束",
            restartPrompt: "按空格键、点击或轻触重新开始",
            scoreLabel: "得分：",
            highLabel: " | 最高分：",
            coinLabel: " | 金币：",
            coinTotalLabel: "金币总数：",
            menuPlay: "开始游戏",
            menuInstructions: "游戏说明",
            menuQuit: "退出",
            goodbye: "感谢游玩，再见！",
            instructionsTitle: "游戏说明",
            instructionsBack: "返回",
            instrFlap: "按空格键、点击或轻触屏幕，让幽灵向上飞。",
            instrScore: "穿过管道之间的缺口即可得分。",
            instrCrash: "碰到管道、地面或画面顶部，本局就结束。",
            instrCoins: "飞过金币即可收集。",
            instrMenu: "按 Esc 键或点击退出按钮返回主菜单。"
          },
          th: {
            readyPrompt: "กด Space คลิก หรือแตะเพื่อเริ่ม",
            gameOverTitle: "เกมจบแล้ว",
            restartPrompt: "กด Space คลิก หรือแตะเพื่อเล่นใหม่",
            scoreLabel: "คะแนน: ",
            highLabel: " | สูงสุด: ",
            coinLabel: " | เหรียญ: ",
            coinTotalLabel: "เหรียญทั้งหมด: ",
            menuPlay: "เล่น",
            menuInstructions: "วิธีเล่น",
            menuQuit: "ออก",
            goodbye: "ขอบคุณที่เล่น แล้วพบกันใหม่!",
            instructionsTitle: "วิธีเล่น",
            instructionsBack: "กลับ",
            instrFlap: "กด Space คลิก หรือแตะเพื่อกระพือบินขึ้น",
            instrScore: "บินผ่านช่องว่างระหว่างท่อเพื่อรับคะแนน",
            instrCrash: "ถ้าชนท่อ พื้น หรือขอบบนของจอ เกมจะจบ",
            instrCoins: "บินผ่านเหรียญเพื่อเก็บสะสม",
            instrMenu: "กด Esc หรือปุ่มออกเพื่อกลับไปเมนู"
          },
          hi: {
            readyPrompt: "शुरू करने के लिए Space दबाएँ, क्लिक करें या टैप करें",
            gameOverTitle: "खेल समाप्त",
            restartPrompt: "दोबारा खेलने के लिए Space दबाएँ, क्लिक करें या टैप करें",
            scoreLabel: "स्कोर: ",
            highLabel: " | सर्वोच्च: ",
            coinLabel: " | सिक्के: ",
            coinTotalLabel: "कुल सिक्के: ",
            menuPlay: "खेलें",
            menuInstructions: "निर्देश",
            menuQuit: "बाहर निकलें",
            goodbye: "खेलने के लिए धन्यवाद, फिर मिलेंगे!",
            instructionsTitle: "कैसे खेलें",
            instructionsBack: "वापस",
            instrFlap: "ऊपर उड़ने के लिए Space दबाएँ, क्लिक करें या टैप करें।",
            instrScore: "अंक पाने के लिए पाइपों के बीच की खाली जगह से निकलें।",
            instrCrash: "पाइप, ज़मीन या स्क्रीन के ऊपरी हिस्से से टकराने पर खेल खत्म हो जाता है।",
            instrCoins: "सिक्के इकट्ठा करने के लिए उन्हें छूते हुए उड़ें।",
            instrMenu: "मेनू पर लौटने के लिए Esc दबाएँ या बाहर निकलें बटन दबाएँ।"
          }
        },
        table: {} // derived: per language, my = texts + translations.my
      },
      ui: {
        button: { width: 200, height: 48, gap: 16, radius: 10, paddingX: 16, borderWidth: 2, focusWidth: 3 },
        selector: { x: 8, y: 8, width: 120, height: 36, rowHeight: 36 },
        quitRound: { width: 96, height: 44, margin: 8 },
        margin: 16, // px, text margin at the left and right canvas edges (Req 5.3)
        lineGap: 6, // px between wrapped rows
        titleTop: 48, // px, top of the Instructions title
        goodbyeMs: 2000, // ms (Req 3.8)
        minTouch: 44, // px, minimum hit area (Req 3.4)
        minGap: 8, // px, minimum gap between buttons (Req 3.4)
        fit: { stepPx: 1, minFontPx: 10 },
        layout: {
          rects: {}, // derived
          order: {}, // derived
          listOrder: [] // derived
        }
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
    "perf.frameBudgetMs",
    "i18n.table",
    "ui.layout"
  ];

  var TRANSLATION_KEYS = [
    "readyPrompt", "gameOverTitle", "restartPrompt", "scoreLabel", "highLabel",
    "coinLabel", "coinTotalLabel", "menuPlay", "menuInstructions", "menuQuit", "goodbye",
    "instructionsTitle", "instructionsBack",
    "instrFlap", "instrScore", "instrCrash", "instrCoins", "instrMenu"
  ];

  function rect(x, y, w, h) {
    return { x: x, y: y, w: w, h: h };
  }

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
    if (c.coins.poolCapacity === null) {
      c.coins.poolCapacity = c.perf.pipePool.capacity;
    }

    // i18n.table: per language, the translations; Burmese also gets the legacy texts first.
    var table = {};
    var langs = Array.isArray(c.i18n.languages) ? c.i18n.languages : [];
    langs.forEach(function (code) {
      if (typeof code !== "string") {
        return;
      }
      var row = {};
      if (code === "my") {
        Object.keys(c.texts).forEach(function (k) {
          row[k] = c.texts[k];
        });
      }
      var tr = c.i18n.translations[code];
      if (isPlainObject(tr)) {
        Object.keys(tr).forEach(function (k) {
          row[k] = tr[k];
        });
      }
      table[code] = row;
    });
    c.i18n.table = table;

    // ui.layout: every rectangle in logical pixels.
    var b = c.ui.button;
    var s = c.ui.selector;
    var q = c.ui.quitRound;
    var cx = (c.canvas.width - b.width) / 2;
    var top = c.canvas.height / 2 - (3 * b.height + 2 * b.gap) / 2;
    var step = b.height + b.gap;
    var rects = {
      play: rect(cx, top, b.width, b.height),
      instructions: rect(cx, top + step, b.width, b.height),
      quit: rect(cx, top + 2 * step, b.width, b.height),
      back: rect(cx, c.canvas.groundTop - c.ui.margin - b.height, b.width, b.height),
      quitRound: rect(
        c.canvas.width - q.width - q.margin,
        c.canvas.groundTop - q.margin - q.height,
        q.width,
        q.height
      ),
      selector: rect(s.x, s.y, s.width, s.height)
    };
    var listOrder = [];
    for (var i = 0; i < 5; i += 1) {
      rects["lang" + i] = rect(s.x, s.y + s.height + i * s.rowHeight, s.width, s.rowHeight);
      listOrder.push("lang" + i);
    }
    c.ui.layout.rects = rects;
    c.ui.layout.order = {
      Menu: ["play", "instructions", "quit", "selector"],
      Instructions: ["back", "selector"],
      Ready: ["quitRound"],
      GameOver: ["quitRound"],
      Playing: []
    };
    c.ui.layout.listOrder = listOrder;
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

    // Coins (Req 6.9, 6.10).
    var co = c.coins;
    need(
      typeof co.spawnChance === "number" && isFinite(co.spawnChance) && co.spawnChance >= 0 && co.spawnChance <= 1,
      "coins.spawnChance must be a finite number in [0, 1] (Req 6.10)"
    );
    need(co.radius > 0, "coins.radius must be > 0");
    need(co.edgePadding >= 0, "coins.edgePadding must be >= 0");
    need(
      2 * (co.radius + co.edgePadding) <= c.pipes.gapHeight,
      "coins.radius and coins.edgePadding must fit inside pipes.gapHeight: 2 * (radius + edgePadding) <= gapHeight"
    );
    need(
      Number.isInteger(co.poolCapacity) && co.poolCapacity >= 1,
      "coins.poolCapacity must be an integer >= 1"
    );
    need(
      Number.isSafeInteger(co.totalMax) && co.totalMax > 0,
      "coins.totalMax must be a positive safe integer"
    );
    need(co.outlineWidth >= 0, "coins.outlineWidth must be >= 0");

    // i18n (Req 1, 2, 11.8, 11.9).
    function nonEmpty(v) {
      return typeof v === "string" && v.length > 0;
    }
    var i18n = c.i18n;
    var langs = i18n.languages;
    var langsOk =
      Array.isArray(langs) &&
      langs.length === 5 &&
      langs.every(nonEmpty) &&
      langs.every(function (code, idx) {
        return langs.indexOf(code) === idx;
      });
    need(langsOk, "i18n.languages must hold exactly five distinct non-empty strings");
    need(nonEmpty(i18n.storageKey), "i18n.storageKey must be a non-empty string");
    need(nonEmpty(c.coins.storageKey), "coins.storageKey must be a non-empty string");
    need(nonEmpty(c.score.storageKey), "score.storageKey must be a non-empty string");
    need(
      i18n.storageKey !== c.score.storageKey && i18n.storageKey !== c.coins.storageKey &&
        c.coins.storageKey !== c.score.storageKey,
      "i18n.storageKey, coins.storageKey and score.storageKey must be distinct"
    );
    need(c.score.storageKey === "flappyKiro.high", "score.storageKey must stay 'flappyKiro.high' (Req 11.9)");
    if (langsOk) {
      need(langs.indexOf(i18n.fallback) !== -1, "i18n.fallback must be one of i18n.languages");
      langs.forEach(function (code) {
        need(nonEmpty(i18n.nativeNames[code]), "i18n.nativeNames." + code + " must be a non-empty string");
        need(nonEmpty(i18n.families[code]), "i18n.families." + code + " must be a non-empty string");
        need(isPlainObject(i18n.translations[code]), "i18n.translations." + code + " must be an object");
        var sf = i18n.scriptFamilies[code];
        need(sf === undefined || nonEmpty(sf), "i18n.scriptFamilies." + code + " must be a non-empty string");
      });
      ["en", "my"].forEach(function (code) {
        need(langs.indexOf(code) !== -1, "i18n.languages must include '" + code + "'");
        var row = i18n.table[code] || {};
        TRANSLATION_KEYS.forEach(function (k) {
          need(nonEmpty(row[k]), "i18n.table." + code + "." + k + " must be a non-empty string");
        });
      });
    }
    Object.keys(i18n.fontRoles).forEach(function (role) {
      need(
        typeof i18n.fontRoles[role].weight === "string" && i18n.fontRoles[role].size > 0,
        "i18n.fontRoles." + role + " needs a string weight and size > 0"
      );
    });

    // UI layout (Req 1.2, 3.2, 3.4, 4.3).
    var ui = c.ui;
    need(ui.minTouch > 0 && ui.minGap >= 0, "ui.minTouch must be > 0 and ui.minGap >= 0");
    need(ui.button.width >= ui.minTouch, "ui.button.width must be >= ui.minTouch (Req 3.4)");
    need(ui.button.height >= ui.minTouch, "ui.button.height must be >= ui.minTouch (Req 3.4)");
    need(ui.button.gap >= ui.minGap, "ui.button.gap must be >= ui.minGap (Req 3.4)");
    need(ui.quitRound.width >= ui.minTouch && ui.quitRound.height >= ui.minTouch,
      "ui.quitRound size must be >= ui.minTouch");
    need(ui.fit.stepPx > 0 && ui.fit.minFontPx > 0, "ui.fit.stepPx and ui.fit.minFontPx must be > 0");
    need(ui.goodbyeMs >= 2000, "ui.goodbyeMs must be >= 2000 (Req 3.8)");
    var rects = ui.layout.rects;
    Object.keys(rects).forEach(function (id) {
      var r = rects[id];
      need(
        r.x >= 0 && r.y >= 0 && r.x + r.w <= c.canvas.width && r.y + r.h <= c.canvas.height,
        "ui.layout.rects." + id + " must lie inside the canvas"
      );
    });
    need(
      rects.quitRound.y + rects.quitRound.h <= c.canvas.groundTop,
      "ui.layout.rects.quitRound must lie above canvas.groundTop (Req 4.3)"
    );
    need(
      rects.back.y + rects.back.h <= c.canvas.groundTop,
      "ui.layout.rects.back must lie above canvas.groundTop"
    );
    var stackMid = (rects.play.y + rects.quit.y + rects.quit.h) / 2;
    need(
      Math.abs(stackMid - c.canvas.height / 2) <= c.canvas.height * 0.05,
      "the Menu button stack centre must be within 5% of the canvas height of the canvas centre (Req 3.2)"
    );
    need(
      rects.play.y + rects.play.h <= rects.instructions.y &&
        rects.instructions.y + rects.instructions.h <= rects.quit.y,
      "Menu buttons must not overlap"
    );

    // Colour strings.
    var colorRe = /^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
    Object.keys(c.colors).forEach(function (k) {
      need(typeof c.colors[k] === "string" && colorRe.test(c.colors[k]), "colors." + k + " must be a '#' colour string");
    });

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
