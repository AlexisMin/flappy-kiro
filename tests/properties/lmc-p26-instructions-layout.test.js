"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const i18n = require("../../src/i18n.js");
const textfit = require("../../src/textfit.js");

// Feature: language-menu-coins, Property 26: Instructions layout has no overlap
// **Validates: Requirements 5.3, 5.4**

const KEYS = ["instrFlap", "instrScore", "instrCrash", "instrCoins", "instrMenu"];
const MARGIN = cfg.ui.margin;
const RIGHT = cfg.canvas.width - MARGIN;
const BACK_TOP = cfg.ui.layout.rects.back.y;
const TOP = cfg.ui.titleTop;

// Deterministic fake measure: width = sum over code points of (factor by code point class) * size.
function makeMeasure(factor) {
  return (text, sizePx) => {
    let w = 0;
    for (const ch of Array.from(String(text))) {
      const cp = ch.codePointAt(0);
      w += (cp > 0x2e80 ? factor : factor * 0.6) * sizePx;
    }
    return w;
  };
}

function check(lines, measure, lang) {
  const out = textfit.layoutInstructions(cfg, measure, lang, lines, TOP, BACK_TOP);
  const boxes = [out.title].concat(out.rows);
  let prevBottom = -Infinity;
  for (const b of boxes) {
    assert.ok(b.y >= prevBottom, "boxes overlap vertically");
    assert.ok(b.h > 0);
    assert.ok(b.x >= MARGIN, "left of margin: " + b.x);
    assert.ok(b.x + b.w <= RIGHT + 1e-9, "right of margin: " + (b.x + b.w));
    prevBottom = b.y + b.h;
  }
  for (let i = 1; i < boxes.length; i += 1) {
    assert.ok(boxes[i].y > boxes[i - 1].y, "y not strictly increasing");
  }
  assert.ok(prevBottom <= BACK_TOP, "bottom " + prevBottom + " below Back top " + BACK_TOP);
}

const factor = fc.double({ min: 0.3, max: 1, noNaN: true });
const lang = fc.constantFrom(...cfg.i18n.languages);
const longLine = fc.string({ unit: fc.constantFrom(..."abcdefg XYZ中文ไทยहिन्दीမြန်မာ.,"), minLength: 0, maxLength: 90 });

test("Feature: language-menu-coins, Property 26: Instructions layout has no overlap", () => {
  fc.assert(
    fc.property(
      lang,
      factor,
      fc.boolean(),
      fc.array(longLine, { minLength: 5, maxLength: 5 }),
      (code, f, useReal, generated) => {
        const lines = useReal ? KEYS.map((k) => i18n.text(cfg, code, k)) : generated;
        check(lines, makeMeasure(f), code);
      }
    ),
    { numRuns: 300 }
  );
});

test("Feature: language-menu-coins, Property 26: real strings in all five languages", () => {
  for (const code of cfg.i18n.languages) {
    const lines = KEYS.map((k) => i18n.text(cfg, code, k));
    for (const f of [0.4, 0.7, 1]) {
      check(lines, makeMeasure(f), code);
    }
  }
});
