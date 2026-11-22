"use strict";
// Feature: language-menu-coins, Property 18: Spawn chance configuration validation
// **Validates: Requirements 6.10, 11.3**
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { createConfig } = require("../../src/config.js");

const TAG = "Feature: language-menu-coins, Property 18: Spawn chance configuration validation";
const RUNS = { numRuns: 100 };

const invalidChance = fc.oneof(
  fc.constantFrom(NaN, Infinity, -Infinity),
  fc.double({ noNaN: true, noDefaultInfinity: true, min: 1.0000001, max: 1e9 }),
  fc.double({ noNaN: true, noDefaultInfinity: true, min: -1e9, max: -1e-9 })
);

test(TAG + ": out-of-range or non-finite spawnChance throws naming spawnChance", () => {
  fc.assert(
    fc.property(invalidChance, (v) => {
      assert.throws(() => createConfig({ coins: { spawnChance: v } }), /spawnChance/);
    }),
    RUNS
  );
});

test(TAG + ": spawnChance in [0, 1] returns a config", () => {
  fc.assert(
    fc.property(fc.double({ noNaN: true, noDefaultInfinity: true, min: 0, max: 1 }), (v) => {
      assert.strictEqual(createConfig({ coins: { spawnChance: v } }).coins.spawnChance, v);
    }),
    RUNS
  );
  assert.strictEqual(createConfig({ coins: { spawnChance: 0 } }).coins.spawnChance, 0);
  assert.strictEqual(createConfig({ coins: { spawnChance: 1 } }).coins.spawnChance, 1);
});

test(TAG + ": wrong types for new constants throw", () => {
  const wrong = fc.oneof(fc.string(), fc.boolean(), fc.constant(null), fc.constant(undefined), fc.array(fc.nat(), { maxLength: 2 }));
  fc.assert(
    fc.property(wrong, (v) => {
      assert.throws(() => createConfig({ coins: { spawnChance: v } }));
      assert.throws(() => createConfig({ coins: { radius: v } }));
      assert.throws(() => createConfig({ coins: { storageKey: typeof v === "string" ? 5 : v } }));
    }),
    RUNS
  );
});

test(TAG + ": non-finite numbers in new constants throw", () => {
  fc.assert(
    fc.property(fc.constantFrom(NaN, Infinity, -Infinity), (v) => {
      assert.throws(() => createConfig({ coins: { radius: v } }));
      assert.throws(() => createConfig({ coins: { edgePadding: v } }));
      assert.throws(() => createConfig({ ui: { goodbyeMs: v } }));
    }),
    RUNS
  );
});

test(TAG + ": language codes and storage keys must be non-empty strings", () => {
  const badCode = fc.oneof(fc.constant(""), fc.integer(), fc.constant(null), fc.boolean());
  fc.assert(
    fc.property(badCode, fc.integer({ min: 0, max: 4 }), (bad, idx) => {
      const langs = ["my", "en", "zh", "th", "hi"];
      langs[idx] = bad;
      assert.throws(() => createConfig({ i18n: { languages: langs } }));
    }),
    RUNS
  );
  fc.assert(
    fc.property(fc.constant(""), (empty) => {
      assert.throws(() => createConfig({ i18n: { storageKey: empty } }), /storageKey/);
      assert.throws(() => createConfig({ coins: { storageKey: empty } }), /storageKey/);
    }),
    RUNS
  );
  fc.assert(
    fc.property(fc.oneof(fc.integer(), fc.boolean(), fc.constant(null)), (bad) => {
      assert.throws(() => createConfig({ i18n: { storageKey: bad } }));
      assert.throws(() => createConfig({ coins: { storageKey: bad } }));
    }),
    RUNS
  );
});
