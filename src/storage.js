/**
 * storage.js - ScoreStore: persists the High_Score through an injectable storage
 * provider, with an in-memory fallback when storage is missing or throws.
 */
(function (root) {
  "use strict";

  var FlappyKiro = root.FlappyKiro || (root.FlappyKiro = {});
  var hasNode = typeof require === "function" && typeof module !== "undefined" && module.exports;
  var scoreApi = hasNode ? require("./score.js") : FlappyKiro;

  // storageProvider: () => Storage, may throw (e.g. localStorage blocked on file://).
  function ScoreStore(cfg, storageProvider) {
    this.cfg = cfg;
    this.provider = storageProvider;
    this.memory = 0;
  }

  // Read the stored High_Score; on any storage failure keep the in-memory value.
  ScoreStore.prototype.load = function () {
    try {
      var storage = this.provider();
      this.memory = scoreApi.parseHighScore(this.cfg, storage.getItem(this.cfg.score.storageKey));
    } catch (e) {
      // storage unavailable: keep the in-memory value
    }
    return this.memory;
  };

  // Memory is updated first so a failing storage never loses the session's score.
  ScoreStore.prototype.save = function (high) {
    this.memory = high;
    try {
      this.provider().setItem(this.cfg.score.storageKey, String(high));
    } catch (e) {
      // storage unavailable or full: memory already holds the value
    }
  };

  ScoreStore.prototype.get = function () {
    return this.memory;
  };

  FlappyKiro.ScoreStore = ScoreStore;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { ScoreStore: ScoreStore };
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this);
