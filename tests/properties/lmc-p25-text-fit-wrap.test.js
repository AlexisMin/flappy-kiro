"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const { fitFontSize, wrapText } = require("../../src/textfit.js");

// Feature: language-menu-coins, Property 25: Text fitting and wrapping
// **Validates: Requirements 3.4, 5.3**

// Deterministic fake measure: positive width per code point, linear in size.
function measure(text, sizePx) {
  let w = 0;
  for (const ch of text) {
    w += 1 + (ch.codePointAt(0) % 7);
  }
  return (w * sizePx) / 10;
}

const WS = /\s/gu;
const strip = (s) => s.replace(WS, "");
const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const clusterCount = (s) => Array.from(segmenter.segment(s)).length;

const SAMPLES = [
  "สวัสดีครับยินดีต้อนรับสู่เกมผีน้อยบินผ่านท่อ",
  "点击或按空格键让幽灵跳跃,穿过管道获得分数",
  "ကစားရန် နှိပ်ပါ သို့မဟုတ် space ခလုတ်ကို နှိပ်ပါ",
  "खेलने के लिए क्लिक करें या स्पेस दबाएं और पाइपों से बचें",
  "Supercalifragilisticexpialidocious_Pneumonoultramicroscopicsilicovolcanoconiosis",
  "Click or press Space to jump through the pipes"
];

const textArb = fc.oneof(
  fc.constantFrom(...SAMPLES),
  fc.array(fc.constantFrom(...SAMPLES), { minLength: 1, maxLength: 3 }).map((a) => a.join(" ")),
  fc.string({ unit: "grapheme", maxLength: 80 }),
  fc.string({ unit: fc.constantFrom("a", "b", "ก", "ำ", "中", "က", "ि", " ", "\t"), maxLength: 120 }),
  fc.integer({ min: 1, max: 200 }).map((n) => "W".repeat(n)) // long unbreakable word
);

test("Feature: language-menu-coins, Property 25: Text fitting and wrapping", () => {
  const { stepPx, minFontPx } = cfg.ui.fit;
  assert.strictEqual(stepPx, 1);
  fc.assert(
    fc.property(
      textArb,
      fc.integer({ min: 1, max: 400 }),
      fc.integer({ min: minFontPx, max: 48 }),
      (text, maxWidth, sizePx) => {
        // wrapText
        const rows = wrapText(cfg, measure, text, maxWidth, sizePx, "en");
        for (const row of rows) {
          assert.ok(row.length > 0, "row non-empty");
          assert.ok(strip(row).length > 0, "row has visible content");
          assert.ok(
            measure(row, sizePx) <= maxWidth || clusterCount(row) === 1,
            "row fits or is a single cluster: " + JSON.stringify(row)
          );
        }
        assert.strictEqual(strip(rows.join("")), strip(text));

        // fitFontSize
        const size = fitFontSize(cfg, measure, text, maxWidth, sizePx);
        assert.ok(size <= sizePx);
        assert.ok(size >= minFontPx);
        if (measure(text, minFontPx) <= maxWidth) {
          assert.ok(measure(text, size) <= maxWidth, "fits when floor fits");
          // largest fitting size
          if (size < sizePx) assert.ok(measure(text, size + stepPx) > maxWidth);
        } else {
          assert.strictEqual(size, minFontPx);
        }
      }
    ),
    { numRuns: 200 }
  );
});
