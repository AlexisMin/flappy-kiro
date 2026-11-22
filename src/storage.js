/**
 * storage.js - ScoreStore, CoinStore and LanguageStore: persist the High_Score,
 * Coin_Total and language through an injectable storage
 * provider, with an in-memory fallback when storage is missing or throws.
 */
(function (root) {
  "use strict";

  var FlappyKiro = root.FlappyKiro || (root.FlappyKiro = {});
  var hasNode = typeof require === "function" && typeof module !== "undefined" && module.exports;
  var scoreApi = hasNode ? require("./score.js") : FlappyKiro;
  // Resolved lazily so script order in the browser does not matter.
  function i18nApi() {
    return hasNode ? require("./i18n.js") : FlappyKiro.i18n;
  }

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

  // CoinStore: persists the Coin_Total. Invalid stored values are never rewritten at load.
  function CoinStore(cfg, storageProvider) {
    this.cfg = cfg;
    this.provider = storageProvider;
    this.memory = 0;
  }

  CoinStore.prototype.load = function () {
    try {
      var storage = this.provider();
      this.memory = scoreApi.parseCoinTotal(this.cfg, storage.getItem(this.cfg.coins.storageKey));
    } catch (e) {
      // storage unavailable: keep the in-memory value
    }
    return this.memory;
  };

  // Memory is set first (clamped), then the write may fail silently.
  CoinStore.prototype.save = function (total) {
    var n = Number(total);
    var max = this.cfg.coins.totalMax;
    if (!(n > 0)) {
      n = 0;
    } else if (n > max) {
      n = max;
    }
    this.memory = n;
    try {
      this.provider().setItem(this.cfg.coins.storageKey, String(n));
    } catch (e) {
      // storage unavailable or full: memory already holds the value
    }
  };

  CoinStore.prototype.get = function () {
    return this.memory;
  };

  // LanguageStore: persists the selected language code. load never writes.
  function LanguageStore(cfg, storageProvider) {
    this.cfg = cfg;
    this.provider = storageProvider;
    this.memory = cfg.i18n.fallback;
  }

  LanguageStore.prototype.load = function (browserList) {
    var stored = null;
    try {
      stored = this.provider().getItem(this.cfg.i18n.storageKey);
    } catch (e) {
      stored = null;
    }
    this.memory = i18nApi().chooseLanguage(this.cfg, stored, browserList);
    return this.memory;
  };

  LanguageStore.prototype.select = function (code) {
    if (!i18nApi().isLanguage(this.cfg, code)) {
      return;
    }
    this.memory = code;
    try {
      this.provider().setItem(this.cfg.i18n.storageKey, code);
    } catch (e) {
      // storage unavailable or full: memory already holds the value
    }
  };

  LanguageStore.prototype.get = function () {
    return this.memory;
  };

  FlappyKiro.ScoreStore = ScoreStore;
  FlappyKiro.CoinStore = CoinStore;
  FlappyKiro.LanguageStore = LanguageStore;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { ScoreStore: ScoreStore, CoinStore: CoinStore, LanguageStore: LanguageStore };
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this);
