/*
 * assets.js - Asset_Loader. Requests the ghost image and the two sounds named in
 * cfg.assets. Each asset resolves to null on error or after cfg.assets.loadTimeoutMs.
 * The returned promise never rejects, so a missing asset never blocks start-up.
 * Browser shell: side effects are injectable through `env` for Node tests.
 */
(function (root) {
  "use strict";

  var FlappyKiro = root.FlappyKiro || (root.FlappyKiro = {});

  // env (all optional): createImage() -> Image-like, createAudio() -> Audio-like,
  // setTimeout(fn, ms) -> handle, clearTimeout(handle).
  function defaultEnv(env) {
    var e = env || {};
    return {
      createImage:
        e.createImage ||
        function () {
          return new root.Image();
        },
      createAudio:
        e.createAudio ||
        function () {
          return new root.Audio();
        },
      setTimeout: e.setTimeout || root.setTimeout.bind(root),
      clearTimeout: e.clearTimeout || root.clearTimeout.bind(root)
    };
  }

  // Resolves with `el` on any of `okEvents`, or null on "error", a throw or timeout.
  function loadOne(env, create, src, okEvents, timeoutMs) {
    return new Promise(function (resolve) {
      var done = false;
      var timer = null;
      var el = null;

      function finish(value) {
        if (done) {
          return;
        }
        done = true;
        if (timer !== null) {
          env.clearTimeout(timer);
        }
        if (el !== null) {
          try {
            el.onerror = null;
            for (var i = 0; i < okEvents.length; i++) {
              el["on" + okEvents[i]] = null;
            }
          } catch (ignored) {
            /* nothing to clean up */
          }
        }
        resolve(value);
      }

      try {
        el = create();
        timer = env.setTimeout(function () {
          timer = null;
          finish(null);
        }, timeoutMs);
        el.onerror = function () {
          finish(null);
        };
        for (var i = 0; i < okEvents.length; i++) {
          el["on" + okEvents[i]] = function () {
            finish(el);
          };
        }
        if (okEvents.indexOf("canplaythrough") !== -1) {
          el.preload = "auto";
        }
        el.src = src;
        if (typeof el.load === "function") {
          el.load();
        }
      } catch (err) {
        finish(null);
      }
    });
  }

  function loadAssets(cfg, env) {
    var e = defaultEnv(env);
    var a = cfg.assets;
    return Promise.all([
      loadOne(e, e.createImage, a.ghostImage, ["load"], a.loadTimeoutMs),
      loadOne(e, e.createAudio, a.jumpSound, ["canplaythrough"], a.loadTimeoutMs),
      loadOne(e, e.createAudio, a.gameOverSound, ["canplaythrough"], a.loadTimeoutMs)
    ]).then(function (r) {
      return { ghost: r[0], jump: r[1], over: r[2] };
    });
  }

  FlappyKiro.loadAssets = loadAssets;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { loadAssets: loadAssets };
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this);
