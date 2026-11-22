/**
 * ui.js - pure UI state and input routing (no DOM). Menu and Instructions are
 * shell UI screens; Ready, Playing and GameOver stay world states.
 * `hit`, `press` and `key` are // @hot: they allocate nothing. Rectangles come
 * from cfg.ui.layout. `press` and `key` return at most one action string:
 * "none", "pass", "play", "quitRound" or "language". "play" and "quitRound"
 * do not change `ui.screen`: the shell resets the world, then calls
 * `toRound` or `toMenu`.
 */
(function (root) {
  "use strict";

  var FlappyKiro = root.FlappyKiro || (root.FlappyKiro = {});

  // Screen and state names.
  var MENU = "Menu";
  var INSTRUCTIONS = "Instructions";
  var ROUND = "Round";
  var READY = "Ready";
  var PLAYING = "Playing";
  var GAME_OVER = "GameOver";

  // Action names.
  var NONE = "none";
  var PASS = "pass";
  var PLAY = "play";
  var QUIT_ROUND = "quitRound";
  var LANGUAGE = "language";

  // Control ids (match cfg.ui.layout.rects keys).
  var ID_PLAY = "play";
  var ID_INSTRUCTIONS = "instructions";
  var ID_QUIT = "quit";
  var ID_BACK = "back";
  var ID_SELECTOR = "selector";
  var ID_QUIT_ROUND = "quitRound";

  // Key codes (KeyboardEvent.code).
  var KEY_SPACE = "Space";
  var KEY_ESCAPE = "Escape";
  var KEY_UP = "ArrowUp";
  var KEY_DOWN = "ArrowDown";
  var KEY_ENTER = "Enter";

  // Focusable Menu_Buttons per screen.
  var MENU_BUTTONS = [ID_PLAY, ID_INSTRUCTIONS, ID_QUIT];
  var BACK_BUTTONS = [ID_BACK];

  function createUi(cfg, lang) {
    return {
      screen: MENU,
      lang: typeof lang === "string" ? lang : cfg.i18n.languages[0],
      listOpen: false,
      focus: -1,
      goodbyeUntil: 0,
      hitIndex: 0
    };
  }

  // The derived Game_State: the shell screen for Menu and Instructions, else the world state.
  function gameState(ui, worldState) {
    return ui.screen === MENU || ui.screen === INSTRUCTIONS ? ui.screen : worldState;
  }

  function isRoundState(state) {
    return state === READY || state === PLAYING || state === GAME_OVER;
  }

  function inRect(r, x, y) {
    return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
  }

  // Topmost visible control containing the point, or null. List rows come first when the list is open.
  // @hot
  function hit(cfg, ui, state, x, y) {
    var layout = cfg.ui.layout;
    var rects = layout.rects;
    var i;
    if (ui.listOpen && (state === MENU || state === INSTRUCTIONS)) {
      var rows = layout.listOrder;
      for (i = 0; i < rows.length; i += 1) {
        if (inRect(rects[rows[i]], x, y)) {
          return rows[i];
        }
      }
    }
    var order = layout.order[state];
    if (order === undefined) {
      return null;
    }
    // Last entry is drawn on top, so it wins.
    for (i = order.length - 1; i >= 0; i -= 1) {
      if (inRect(rects[order[i]], x, y)) {
        return order[i];
      }
    }
    return null;
  }

  function clearTransient(ui) {
    ui.focus = -1;
    ui.listOpen = false;
    ui.goodbyeUntil = 0;
  }

  function toMenu(ui) {
    ui.screen = MENU;
    clearTransient(ui);
  }

  function toRound(ui) {
    ui.screen = ROUND;
    clearTransient(ui);
  }

  function selectLanguage(cfg, ui, code) {
    if (cfg.i18n.languages.indexOf(code) !== -1) {
      ui.lang = code;
    }
    ui.listOpen = false;
  }

  // Runs a Menu_Button action. Shared by pointer press and the Enter key.
  function activate(cfg, ui, id, nowMs) {
    if (id === ID_PLAY) {
      return PLAY;
    }
    if (id === ID_INSTRUCTIONS) {
      ui.screen = INSTRUCTIONS;
      ui.focus = -1;
      ui.listOpen = false;
    } else if (id === ID_QUIT) {
      ui.goodbyeUntil = nowMs + cfg.ui.goodbyeMs;
    } else if (id === ID_BACK) {
      toMenu(ui);
    }
    return NONE;
  }

  // @hot
  function press(cfg, ui, state, x, y, nowMs) {
    var id = hit(cfg, ui, state, x, y);
    if (isRoundState(state)) {
      return id === ID_QUIT_ROUND ? QUIT_ROUND : PASS;
    }
    if (state !== MENU && state !== INSTRUCTIONS) {
      return NONE;
    }
    if (ui.listOpen) {
      var row = cfg.ui.layout.listOrder.indexOf(id);
      if (row !== -1) {
        selectLanguage(cfg, ui, cfg.i18n.languages[row]);
        return LANGUAGE;
      }
      ui.listOpen = false;
      return NONE;
    }
    if (id === null) {
      return NONE;
    }
    if (id === ID_SELECTOR) {
      ui.listOpen = true;
      return NONE;
    }
    return activate(cfg, ui, id, nowMs);
  }

  // @hot
  function key(cfg, ui, state, code, nowMs) {
    if (isRoundState(state)) {
      if (code === KEY_SPACE) {
        return PASS;
      }
      return code === KEY_ESCAPE ? QUIT_ROUND : NONE;
    }
    if (state !== MENU && state !== INSTRUCTIONS) {
      return NONE;
    }
    var buttons = state === MENU ? MENU_BUTTONS : BACK_BUTTONS;
    var n = buttons.length;
    if (code === KEY_ESCAPE) {
      if (state === INSTRUCTIONS) {
        toMenu(ui);
      }
      return NONE;
    }
    if (code === KEY_UP) {
      ui.focus = ui.focus < 0 ? n - 1 : (ui.focus + n - 1) % n;
    } else if (code === KEY_DOWN) {
      ui.focus = (ui.focus + 1) % n;
    } else if (code === KEY_ENTER && ui.focus >= 0 && ui.focus < n) {
      return activate(cfg, ui, buttons[ui.focus], nowMs);
    }
    return NONE;
  }

  var api = {
    createUi: createUi,
    gameState: gameState,
    hit: hit,
    press: press,
    key: key,
    selectLanguage: selectLanguage,
    toMenu: toMenu,
    toRound: toRound
  };

  FlappyKiro.ui = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this);
