/*
 * perf.js - FrameStats: rolling frame-interval window for the optional dev overlay.
 * Shell module: takes cfg in its constructor. Allocation happens only in createFrameStats.
 */
(function (root) {
  "use strict";

  var FlappyKiro = root.FlappyKiro || (root.FlappyKiro = {});

  var TEXT_SEPARATOR = " ";

  // Setup only: allocates the sample window once.
  function createFrameStats(cfg) {
    var dev = cfg.perf.devStats;
    return {
      samples: new Float64Array(dev.windowFrames),
      index: 0,
      filled: 0,
      slowFrames: 0,
      sinceRefresh: 0,
      refreshEvery: dev.refreshEveryFrames,
      msPerSecond: cfg.units.msPerSecond,
      slowThresholdMs: cfg.perf.frameBudgetMs * dev.slowFrameFactor,
      text: ""
    };
  }

  // @hot
  // Stores one frame interval (ms), evicting the oldest once the window is full.
  function record(stats, intervalMs) {
    var samples = stats.samples;
    var slow = stats.slowThresholdMs;
    if (stats.filled === samples.length && samples[stats.index] > slow) {
      stats.slowFrames -= 1;
    }
    samples[stats.index] = intervalMs;
    if (intervalMs > slow) {
      stats.slowFrames += 1;
    }
    stats.index = (stats.index + 1) % samples.length;
    if (stats.filled < samples.length) {
      stats.filled += 1;
    }
    stats.sinceRefresh += 1;
  }

  // @hot
  // 1000 / mean interval over the filled window, 0 when empty.
  function averageFps(stats) {
    if (stats.filled === 0) {
      return 0;
    }
    var sum = 0;
    for (var i = 0; i < stats.filled; i++) {
      sum += stats.samples[i];
    }
    return sum > 0 ? (stats.msPerSecond * stats.filled) / sum : 0;
  }

  // @hot
  function worstFrameMs(stats) {
    var worst = 0;
    for (var i = 0; i < stats.filled; i++) {
      if (stats.samples[i] > worst) {
        worst = stats.samples[i];
      }
    }
    return worst;
  }

  // @hot
  function slowFrameCount(stats) {
    return stats.slowFrames;
  }

  // Rebuilds the overlay text only every refreshEvery frames (or when empty).
  // Returns the cached string otherwise. `exhausted` is pool.exhausted.
  function overlayText(stats, exhausted) {
    if (stats.text === "" || stats.sinceRefresh >= stats.refreshEvery) {
      stats.sinceRefresh = 0;
      stats.text =
        "fps" + TEXT_SEPARATOR + averageFps(stats).toFixed(1) +
        TEXT_SEPARATOR + "worst" + TEXT_SEPARATOR + worstFrameMs(stats).toFixed(1) +
        TEXT_SEPARATOR + "slow" + TEXT_SEPARATOR + stats.slowFrames +
        TEXT_SEPARATOR + "exh" + TEXT_SEPARATOR + exhausted;
    }
    return stats.text;
  }

  var api = {
    createFrameStats: createFrameStats,
    record: record,
    averageFps: averageFps,
    worstFrameMs: worstFrameMs,
    slowFrameCount: slowFrameCount,
    overlayText: overlayText
  };

  FlappyKiro.FrameStats = api;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this);
