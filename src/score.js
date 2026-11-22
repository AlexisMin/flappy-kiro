/**
 * score.js - pure score helpers: parse the stored High_Score, format the score
 * text, and track the high score. Reads constants only from the `cfg` argument.
 */
(function (root) {
  "use strict";

  var FlappyKiro = root.FlappyKiro || (root.FlappyKiro = {});

  var CANONICAL_INT = /^(0|[1-9]\d*)$/;

  // Canonical base-10 integer string in [0, cfg.score.highMax] -> Number, else 0.
  function parseHighScore(cfg, str) {
    if (typeof str !== "string" || !CANONICAL_INT.test(str)) {
      return 0;
    }
    var n = Number(str);
    if (!(n <= cfg.score.highMax)) {
      return 0;
    }
    return n;
  }

  // Labels come from cfg.texts, so the display language is set in config.js.
  function formatScore(cfg, score, high) {
    return cfg.texts.scoreLabel + score + cfg.texts.highLabel + high;
  }

  // min(max(score, high), cfg.score.highMax)
  function updateHigh(cfg, score, high) {
    var best = score > high ? score : high;
    return best < cfg.score.highMax ? best : cfg.score.highMax;
  }

  // Non-negative safe integer -> String(v), anything else -> "0".
  function displayNumber(v) {
    if (typeof v !== "number" || !Number.isSafeInteger(v) || v < 0) {
      return "0";
    }
    return String(v);
  }

  // Canonical base-10 integer string in [0, cfg.coins.totalMax] -> Number, else 0.
  function parseCoinTotal(cfg, str) {
    if (typeof str !== "string" || !CANONICAL_INT.test(str)) {
      return 0;
    }
    var n = Number(str);
    if (!(n <= cfg.coins.totalMax)) {
      return 0;
    }
    return n;
  }

  FlappyKiro.parseHighScore = parseHighScore;
  FlappyKiro.formatScore = formatScore;
  FlappyKiro.updateHigh = updateHigh;
  FlappyKiro.displayNumber = displayNumber;
  FlappyKiro.parseCoinTotal = parseCoinTotal;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      parseHighScore: parseHighScore,
      formatScore: formatScore,
      updateHigh: updateHigh,
      displayNumber: displayNumber,
      parseCoinTotal: parseCoinTotal
    };
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this);
