"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { createConfig } = require("../../src/config.js");
const { text } = require("../../src/i18n.js");

// Feature: language-menu-coins, Property 1: Text lookup with English fallback
// **Validates: Requirements 1.6, 1.10**
test("Feature: language-menu-coins, Property 1: Text lookup with English fallback", () => {
  const cfg = createConfig();
  const langs = cfg.i18n.languages;
  const fb = cfg.i18n.fallback;
  const keys = Object.keys(cfg.i18n.table[fb]);
  assert.ok(keys.length > 0);

  // Real config: result is non-empty and equals own value, else the English value.
  fc.assert(
    fc.property(fc.constantFrom(...langs), fc.constantFrom(...keys), (lang, key) => {
      const out = text(cfg, lang, key);
      assert.strictEqual(typeof out, "string");
      assert.ok(out.length > 0);
      const own = cfg.i18n.table[lang][key];
      const expected = typeof own === "string" && own.length > 0 ? own : cfg.i18n.table[fb][key];
      assert.strictEqual(out, expected);
    }),
    { numRuns: 200 }
  );

  // Degraded tables: non-English entries missing, empty or non-string fall back to English.
  const damage = fc.constantFrom("keep", "missing", "empty", "number", "null");
  fc.assert(
    fc.property(
      fc.constantFrom(...langs.filter((l) => l !== fb)),
      fc.constantFrom(...keys),
      damage,
      fc.string({ minLength: 1 }),
      (lang, key, mode, custom) => {
        const row = Object.assign({}, cfg.i18n.table[lang]);
        if (mode === "keep") row[key] = custom;
        else if (mode === "missing") delete row[key];
        else if (mode === "empty") row[key] = "";
        else if (mode === "number") row[key] = 42;
        else row[key] = null;
        const table = Object.assign({}, cfg.i18n.table);
        table[lang] = row;
        const c = { i18n: Object.assign({}, cfg.i18n, { table }) };
        const out = text(c, lang, key);
        assert.ok(out.length > 0);
        assert.strictEqual(out, mode === "keep" ? custom : cfg.i18n.table[fb][key]);
      }
    ),
    { numRuns: 200 }
  );

  // Unknown language code falls back to English.
  fc.assert(
    fc.property(
      fc.string().filter((s) => langs.indexOf(s) === -1 && s !== "__proto__"),
      fc.constantFrom(...keys),
      (lang, key) => {
        assert.strictEqual(text(cfg, lang, key), cfg.i18n.table[fb][key]);
      }
    ),
    { numRuns: 200 }
  );
});
