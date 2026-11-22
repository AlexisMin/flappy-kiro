"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const { chooseLanguage } = require("../../src/i18n.js");

const CODES = ["my", "en", "zh", "th", "hi"];

// Independent reference model of the design's Property 3.
function expected(stored, list) {
  if (CODES.indexOf(stored) !== -1) return stored;
  if (Array.isArray(list)) {
    for (const e of list) {
      if (typeof e !== "string") continue;
      const p = e.split("-")[0].toLowerCase();
      if (CODES.indexOf(p) !== -1) return p;
    }
  }
  return "en";
}

const mixedCase = (s) =>
  fc.array(fc.boolean(), { minLength: s.length, maxLength: s.length }).map((flags) =>
    s.split("").map((ch, i) => (flags[i] ? ch.toUpperCase() : ch)).join("")
  );

const codeEntry = fc
  .tuple(
    fc.constantFrom(...CODES).chain(mixedCase),
    fc.oneof(
      fc.constant(""),
      fc.stringMatching(/^[A-Za-z0-9]{1,8}$/).map((s) => "-" + s),
      fc.stringMatching(/^[A-Za-z0-9]{2,4}-[A-Za-z0-9]{2,4}$/).map((s) => "-" + s)
    )
  )
  .map(([c, sub]) => c + sub);

const entry = fc.oneof(codeEntry, fc.string(), fc.constantFrom("", "e", "english", "EN_us", "xx-en", "-en"));
const listArb = fc.oneof(fc.constant(null), fc.constant(undefined), fc.array(entry, { maxLength: 8 }));
const storedArb = fc.oneof(
  fc.constant(null),
  fc.constantFrom(...CODES),
  fc.constantFrom(...CODES).chain(mixedCase),
  fc.string()
);

// Feature: language-menu-coins, Property 3: Language resolution
// **Validates: Requirements 2.2, 2.3, 2.4, 2.5**
test("Feature: language-menu-coins, Property 3: Language resolution", () => {
  fc.assert(
    fc.property(storedArb, listArb, (stored, list) => {
      assert.strictEqual(chooseLanguage(cfg, stored, list), expected(stored, list));
    }),
    { numRuns: 300 }
  );

  // A valid stored value always wins over the browser list.
  fc.assert(
    fc.property(fc.constantFrom(...CODES), fc.array(entry, { maxLength: 8 }), (stored, list) => {
      assert.strictEqual(chooseLanguage(cfg, stored, list), stored);
    }),
    { numRuns: 200 }
  );

  // No stored value and no matching entry falls back to "en".
  assert.strictEqual(chooseLanguage(cfg, null, []), "en");
  assert.strictEqual(chooseLanguage(cfg, null, null), "en");
});
