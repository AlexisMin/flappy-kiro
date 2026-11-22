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

  FlappyKiro.parseHighScore = parseHighScore;
  FlappyKiro.formatScore = formatScore;
  FlappyKiro.updateHigh = updateHigh;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      parseHighScore: parseHighScore,
      formatScore: formatScore,
      updateHigh: updateHigh
    };
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this);
