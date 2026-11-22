"use strict";
// Feature: language-menu-coins, Property 27: Score_Display layout
// **Validates: Requirements 9.2, 9.3**
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { createConfig } = require("../../src/config.js");
const i18n = require("../../src/i18n.js");
const { layoutScoreBar } = require("../../src/textfit.js");

const cfg = createConfig();
const { canvas, ui } = cfg;
const maxWidth = canvas.width - 2 * ui.margin;
const groundBottom = canvas.groundTop + canvas.groundHeight;

// Deterministic fake measure: width = chars * size * factor (factor in 0.3..0.7 per run).
const measureOf = (factor) => (text, sizePx) => Array.from(String(text)).length * sizePx * factor;

const valueArb = fc.oneof(
  fc.integer({ min: 0, max: 99999 }),
  fc.integer({ min: 0, max: Number.MAX_SAFE_INTEGER })
);

function blockWidth(measure, block) {
  return Math.max.apply(null, block.lines.map((l) => measure(l, block.sizePx)));
}

test("Feature: language-menu-coins, Property 27: Score_Display layout", () => {
  fc.assert(
    fc.property(
      fc.constantFrom.apply(null, cfg.i18n.languages),
      valueArb,
      valueArb,
      valueArb,
      fc.integer({ min: 30, max: 70 }),
      (lang, s, h, c, f) => {
        const measure = measureOf(f / 100);
        const res = layoutScoreBar(cfg, measure, lang, s, h, c);
        const single =
          i18n.text(cfg, lang, "scoreLabel") + s +
          i18n.text(cfg, lang, "highLabel") + h +
          i18n.text(cfg, lang, "coinLabel") + c;
        const fits = measure(single, cfg.i18n.fontRoles.score.size) <= maxWidth;

        if (fits) {
          assert.strictEqual(res.blocks.length, 1);
          assert.deepStrictEqual(res.blocks[0].lines, [single]);
        } else {
          assert.strictEqual(res.blocks.length, 2);
          assert.strictEqual(res.blocks[0].align, "left");
          assert.strictEqual(res.blocks[1].align, "right");
        }

        for (const b of res.blocks) {
          assert.ok(b.y >= canvas.groundTop, "block above Ground_Bar");
          assert.ok(b.y + b.h <= groundBottom, "block below Ground_Bar");
          const w = blockWidth(measure, b);
          let left;
          let right;
          if (b.align === "center") {
            left = b.x - w / 2;
            right = b.x + w / 2;
          } else if (b.align === "left") {
            left = b.x;
            right = b.x + w;
          } else {
            left = b.x - w;
            right = b.x;
          }
          assert.ok(left >= 0, "block left of canvas: " + left);
          assert.ok(right <= canvas.width, "block right of canvas: " + right);
        }

        const text = res.blocks.map((b) => b.lines.join("\n")).join("\n");
        for (const v of [s, h, c]) {
          assert.ok(text.includes(String(v)), "missing digits " + v);
        }
      }
    ),
    { numRuns: 200 }
  );
});
