/**
 * textfit.js - pure text layout: font fitting, wrapping, Instructions rows and
 * the score bar. Every function takes `measure(text, sizePx) -> width` instead
 * of a canvas, so no DOM is used. Runs at sprite-build time (not @hot) and may
 * allocate. Reads constants only from the `cfg` argument.
 */
(function (root) {
  "use strict";

  var FlappyKiro = root.FlappyKiro || (root.FlappyKiro = {});

  var score = typeof module !== "undefined" && module.exports && typeof require === "function"
    ? require("./score.js")
    : FlappyKiro;
  var i18n = typeof module !== "undefined" && module.exports && typeof require === "function"
    ? require("./i18n.js")
    : FlappyKiro.i18n;

  var BLANK = /^\s+$/;
  var MARK = /^\p{M}$/u;
  var VIRAMA = /[\u094d\u1039\u0e3a]$/;
  var ZWJ = "\u200d";
  var SEPARATOR_LEAD = /^[\s|]+/;

  // Largest size <= sizePx (stepping down by cfg.ui.fit.stepPx) whose width fits, floored at minFontPx.
  function fitFontSize(cfg, measure, text, maxWidth, sizePx) {
    var step = cfg.ui.fit.stepPx;
    var floor = cfg.ui.fit.minFontPx;
    var size = sizePx;
    while (size - step >= floor && measure(text, size) > maxWidth) {
      size -= step;
    }
    return size;
  }

  // Grapheme clusters of `str`. Uses Intl.Segmenter when available, else code points
  // with combining marks, ZWJ joins and virama stacks attached to the previous cluster.
  function graphemes(str, lang) {
    var out = [];
    if (typeof Intl !== "undefined" && typeof Intl.Segmenter === "function") {
      var it = new Intl.Segmenter(lang, { granularity: "grapheme" }).segment(str);
      var s = it[Symbol.iterator]();
      for (var n = s.next(); !n.done; n = s.next()) {
        out.push(n.value.segment);
      }
      return out;
    }
    var points = Array.from(str);
    for (var i = 0; i < points.length; i += 1) {
      var ch = points[i];
      var last = out.length - 1;
      if (last >= 0 && (MARK.test(ch) || ch === ZWJ || out[last].slice(-1) === ZWJ || VIRAMA.test(out[last]))) {
        out[last] += ch;
      } else {
        out.push(ch);
      }
    }
    return out;
  }

  // Word-level pieces of `text`, whitespace pieces included, joined they equal `text`.
  function pieces(text, lang) {
    if (typeof Intl !== "undefined" && typeof Intl.Segmenter === "function") {
      var out = [];
      var it = new Intl.Segmenter(lang, { granularity: "word" }).segment(text);
      var s = it[Symbol.iterator]();
      for (var n = s.next(); !n.done; n = s.next()) {
        out.push(n.value.segment);
      }
      return out;
    }
    return text.split(/(\s+)/).filter(function (p) {
      return p.length > 0;
    });
  }

  // Greedy rows no wider than maxWidth; words wider than maxWidth are split at grapheme boundaries.
  function wrapText(cfg, measure, text, maxWidth, sizePx, lang) {
    var rows = [];
    var row = "";
    var pending = "";
    var parts = pieces(String(text), lang);

    function place(word) {
      // `row` is empty here.
      if (measure(word, sizePx) <= maxWidth) {
        row = word;
        return;
      }
      var cur = "";
      var g = graphemes(word, lang);
      for (var i = 0; i < g.length; i += 1) {
        if (cur === "" && BLANK.test(g[i])) {
          continue;
        }
        var next = cur + g[i];
        if (cur !== "" && measure(next, sizePx) > maxWidth) {
          rows.push(cur);
          cur = g[i];
        } else {
          cur = next;
        }
      }
      row = cur;
    }

    for (var i = 0; i < parts.length; i += 1) {
      var part = parts[i];
      if (BLANK.test(part)) {
        pending += part;
      } else if (row === "") {
        pending = "";
        place(part);
      } else if (measure(row + pending + part, sizePx) <= maxWidth) {
        row = row + pending + part;
        pending = "";
      } else {
        rows.push(row);
        row = "";
        pending = "";
        place(part);
      }
    }
    if (row !== "") {
      rows.push(row);
    }
    return rows;
  }

  function wrapAll(cfg, measure, lang, lines, maxWidth, sizePx) {
    var rows = [];
    for (var i = 0; i < lines.length; i += 1) {
      var w = wrapText(cfg, measure, lines[i], maxWidth, sizePx, lang);
      for (var j = 0; j < w.length; j += 1) {
        rows.push(w[j]);
      }
    }
    return rows;
  }

  // Instructions: title row then wrapped body rows, top to bottom, never overlapping.
  // Returns { title: {text,x,y,w,h,sizePx}, rows: [{text,x,y,w,h}], sizePx } (sizePx is the body size).
  function layoutInstructions(cfg, measure, lang, lines, availableTop, availableBottom) {
    var ui = cfg.ui;
    var maxWidth = cfg.canvas.width - 2 * ui.margin;
    var titleText = i18n.text(cfg, lang, "instructionsTitle");
    var titleSize = fitFontSize(cfg, measure, titleText, maxWidth, cfg.i18n.fontRoles.heading.size);
    var titleW = Math.min(measure(titleText, titleSize), maxWidth);
    var title = {
      text: titleText,
      x: (cfg.canvas.width - titleW) / 2,
      y: availableTop,
      w: titleW,
      h: titleSize,
      sizePx: titleSize
    };
    var bodyTop = availableTop + titleSize + ui.lineGap * 2;
    var size = cfg.i18n.fontRoles.body.size;
    var texts;
    var bottom;
    for (;;) {
      texts = wrapAll(cfg, measure, lang, lines, maxWidth, size);
      bottom = bodyTop + texts.length * (size + ui.lineGap) - ui.lineGap;
      if (bottom <= availableBottom || size - ui.fit.stepPx < ui.fit.minFontPx) {
        break;
      }
      size -= ui.fit.stepPx;
    }
    var rows = [];
    var cursor = bodyTop;
    for (var i = 0; i < texts.length; i += 1) {
      rows.push({
        text: texts[i],
        x: ui.margin,
        y: cursor,
        w: Math.min(measure(texts[i], size), maxWidth),
        h: size
      });
      cursor += size + ui.lineGap;
    }
    return { title: title, rows: rows, sizePx: size };
  }

  function trimLead(str) {
    return str.replace(SEPARATOR_LEAD, "");
  }

  // Score bar inside the Ground_Bar. Blocks: { lines, x, y, h, align, sizePx }.
  function layoutScoreBar(cfg, measure, lang, scoreValue, highValue, coins) {
    var ui = cfg.ui;
    var canvas = cfg.canvas;
    var base = cfg.i18n.fontRoles.score.size;
    var maxWidth = canvas.width - 2 * ui.margin;
    var scoreLine = i18n.text(cfg, lang, "scoreLabel") + score.displayNumber(scoreValue);
    var highLine = i18n.text(cfg, lang, "highLabel") + score.displayNumber(highValue);
    var coinLine = i18n.text(cfg, lang, "coinLabel") + score.displayNumber(coins);
    var single = scoreLine + highLine + coinLine;

    function blockY(count, size) {
      var h = count * size + (count - 1) * ui.lineGap;
      return { y: canvas.groundTop + (canvas.groundHeight - h) / 2, h: h };
    }

    if (measure(single, base) <= maxWidth) {
      var one = blockY(1, base);
      return {
        blocks: [{ lines: [single], x: canvas.width / 2, y: one.y, h: one.h, align: "center", sizePx: base }]
      };
    }

    var half = maxWidth / 2;
    var leftLines = [scoreLine, trimLead(highLine)];
    var rightLines = [trimLead(coinLine)];
    var cap = Math.floor((canvas.groundHeight - ui.lineGap) / 2);
    var leftSize = Math.min(base, cap);
    var i;
    for (i = 0; i < leftLines.length; i += 1) {
      leftSize = Math.min(leftSize, fitFontSize(cfg, measure, leftLines[i], half, leftSize));
    }
    var rightSize = fitFontSize(cfg, measure, rightLines[0], half, base);
    var l = blockY(leftLines.length, leftSize);
    var r = blockY(rightLines.length, rightSize);
    return {
      blocks: [
        { lines: leftLines, x: ui.margin, y: l.y, h: l.h, align: "left", sizePx: leftSize },
        { lines: rightLines, x: canvas.width - ui.margin, y: r.y, h: r.h, align: "right", sizePx: rightSize }
      ]
    };
  }

  var api = {
    fitFontSize: fitFontSize,
    wrapText: wrapText,
    layoutInstructions: layoutInstructions,
    layoutScoreBar: layoutScoreBar
  };

  FlappyKiro.textfit = api;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this);
