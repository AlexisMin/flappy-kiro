# Implementation Plan: Language, Menu and Coins

## Overview

This plan extends the finished Flappy Kiro game with five languages, a canvas-drawn Menu and Instructions screen, and collectible coins. The pure core is built first (config, i18n, text layout, score helpers, coins, world, view, UI routing), then storage and the browser shell (sprites, renderer, main), then `index.html`, the static checks and the full-suite checkpoint. Existing tests that assert exact config keys, exact world fields or the initial state are updated in the task that changes the code they cover.

Conventions used by all tasks (same as the flappy-kiro plan):
- Every `src/*.js` file is a classic-script IIFE that starts with `"use strict"`, attaches exports to `FlappyKiro`, sets `module.exports` when `module` exists, uses no `import`, `export` or `fetch`, and reads constants only from a `cfg` argument.
- All new constants, colours, storage keys and player-visible strings live in `src/config.js`. No other `src` file contains numeric literals other than 0, 1 and 2, hex colours, `assets/` paths, or `flappyKiro` strings (enforced by `tests/static-checks.test.js`).
- Functions that run every frame are marked `// @hot` and must not allocate (no `new`, object or array literals, spread, array callbacks, arrow functions, template literals). New hot functions: everything in `coins.js` except `createCoinPool`, `ui.js` `hit`, `press` and `key`, and the changed `world.js` functions.
- Tests use `node --test` with `fast-check`. Each property test is its own file `tests/properties/lmc-pNN-<name>.test.js`, where NN is the property number in this spec's design. Each uses at least 100 runs and carries the tag `Feature: language-menu-coins, Property N: <text>`. Unit tests for this feature use the prefix `tests/lmc-*.test.js`.
- Optional new `createGame` dependencies default to legacy mode (screen Round, no coins) so existing tests keep working.

## Tasks

- [x] 1. Extend the central configuration
  - [x] 1.1 Extend `src/config.js` with coins, i18n, ui and colors
    - Add `coins`, `i18n` (languages, fallback, storage key, native names, font families, script families, font roles, translations for all five languages, derived `table` that merges `cfg.texts` into `my`), `ui` (button, selector, quitRound, margin, lineGap, titleTop, goodbyeMs, minTouch, minGap, fit, derived `layout` with `rects`, `order`, `listOrder`) and the new `colors` entries
    - Derive `coins.poolCapacity` when null; derive layout rectangles in `derive()`
    - Add validation rules from the design (spawn chance range with an error naming `spawnChance`, radius and padding versus gap height, complete `en` and `my` tables, distinct storage keys, button sizes and gaps, rectangles inside the canvas, quitRound above the ground, Menu stack centre within 5% of canvas height, colour strings); keep deep-freeze
    - Keep `texts` and `fonts` unchanged
    - _Requirements: 1.1, 1.9, 1.10, 1.11, 2.1, 3.2, 3.4, 4.3, 6.9, 6.10, 8.5, 11.2, 11.3, 11.4, 11.8, 11.9_
  - [x] 1.2 Write unit tests for the new config sections
    - File `tests/lmc-config.test.js`: default config valid and frozen at every new depth; five languages, all five translation tables complete; Burmese values equal `cfg.texts`; family stacks name Myanmar, CJK, Thai and Devanagari fonts; the three storage keys are distinct and `flappyKiro.high` is unchanged; invalid overrides (wrong type, NaN, empty storage key, missing English value, rect outside canvas) throw with the constant named
    - _Requirements: 1.1, 1.9, 1.11, 11.3, 11.4, 11.8, 11.9_
  - [x]* 1.3 Write property test for spawn chance configuration validation
    - File `tests/properties/lmc-p18-config-validation.test.js`
    - **Property 18: Spawn chance configuration validation**
    - **Validates: Requirements 6.10, 11.3**
  - [x]* 1.4 Write property test for layout invariants
    - File `tests/properties/lmc-p19-layout-invariants.test.js`
    - **Property 19: Layout invariants**
    - **Validates: Requirements 1.2, 3.2, 3.4, 4.3**
  - [x] 1.5 Update the existing `tests/config.test.js`
    - Extend any exact key-set or section-list assertions with the new sections and keys; keep all existing assertions otherwise unchanged
    - _Requirements: 11.1, 11.4_

- [x] 2. Implement i18n
  - [x] 2.1 Implement `src/i18n.js`
    - `text` (English fallback for empty or missing values), `fontFor` (weight, size and family stack; setup-time only), `nativeName`, `isLanguage` (exact, case-sensitive), `chooseLanguage` (stored value, then first browser entry by lowercase primary subtag, then fallback; tolerates null, empty and non-string lists)
    - _Requirements: 1.6, 1.8, 1.10, 1.11, 2.3, 2.4, 2.5, 11.5_
  - [x]* 2.2 Write property test for text lookup with English fallback
    - File `tests/properties/lmc-p01-translation-fallback.test.js`
    - **Property 1: Text lookup with English fallback**
    - **Validates: Requirements 1.6, 1.10**
  - [x]* 2.3 Write property test for language resolution
    - File `tests/properties/lmc-p03-language-resolution.test.js`
    - **Property 3: Language resolution**
    - **Validates: Requirements 2.2, 2.3, 2.4, 2.5**
  - [x] 2.4 Write unit tests for i18n
    - File `tests/lmc-i18n.test.js`: `fontFor(cfg, "my", "score")` equals the legacy `cfg.fonts.score`; `nativeName` returns each script's own name; `chooseLanguage` examples (`zh-CN`, `th-TH`, `fr`, empty list, null list)
    - _Requirements: 1.8, 1.11, 2.4, 2.5, 11.8_

- [x] 3. Implement score helpers
  - [x] 3.1 Extend `src/score.js`
    - Add `displayNumber` (non-negative safe integer to `String(v)`, anything else to `"0"`) and `parseCoinTotal` (canonical base-10 integer in 0 to `coins.totalMax`, else 0); keep `parseHighScore`, `formatScore` and `updateHigh` unchanged
    - _Requirements: 8.1, 8.2, 9.7, 9.8, 11.1_
  - [x]* 3.2 Write property test for coin total parsing
    - File `tests/properties/lmc-p06-coin-total-parsing.test.js`
    - **Property 6: Coin total parsing**
    - **Validates: Requirements 8.1, 8.2**
  - [x]* 3.3 Write property test for displayed numbers
    - File `tests/properties/lmc-p08-display-number.test.js`
    - **Property 8: Displayed numbers are Western digit integers**
    - **Validates: Requirements 9.7, 9.8**

- [x] 4. Implement text layout
  - [x] 4.1 Implement `src/textfit.js`
    - `fitFontSize`, `wrapText` (word segmentation with `Intl.Segmenter` when available, else whitespace then grapheme-safe code point breaks), `layoutInstructions` (non-overlapping rows, margins, shrink to fit above the Back button), `layoutScoreBar` (one centred block, or left and right blocks when the single line is wider than `canvas.width - 2 * margin`, values through `displayNumber`); all take a `measure` callback and no DOM
    - _Requirements: 3.4, 5.3, 5.4, 9.2, 9.3, 9.7_
  - [x]* 4.2 Write property test for text fitting and wrapping
    - File `tests/properties/lmc-p25-text-fit-wrap.test.js`
    - **Property 25: Text fitting and wrapping**
    - **Validates: Requirements 3.4, 5.3**
  - [x]* 4.3 Write property test for the instructions layout
    - File `tests/properties/lmc-p26-instructions-layout.test.js`
    - **Property 26: Instructions layout has no overlap**
    - **Validates: Requirements 5.3, 5.4**
  - [x]* 4.4 Write property test for the Score_Display layout
    - File `tests/properties/lmc-p27-score-display-layout.test.js`
    - **Property 27: Score_Display layout**
    - **Validates: Requirements 9.2, 9.3**

- [x] 5. Implement the coin pool and pipe change
  - [x] 5.1 Implement `src/coins.js`
    - `createCoinPool` (setup only), `resetCoins`, `spawnForPipe` (first draw against `spawnChance`, then y inside the gap with radius and padding, increments `exhausted` when full), `scroll`, `cull`, `collect` (overlap of at least 1 px on both axes); all but `createCoinPool` marked `// @hot`
    - _Requirements: 6.1, 6.2, 6.3, 6.5, 6.6, 6.7, 6.8, 6.9, 7.1, 7.2, 7.3, 11.6_
  - [x] 5.2 Change `maybeSpawn` in `src/pipes.js` to return a boolean
    - Return true only when a pipe was created; keep behavior otherwise identical; check that existing callers and the tests `p08-pipe-spawn-spacing`, `p07-pipe-scrolling-removal` and `world.test.js` are unaffected
    - _Requirements: 6.1, 11.1_
  - [x]* 5.3 Write property test for coin spawn placement
    - File `tests/properties/lmc-p09-coin-spawn-placement.test.js`
    - **Property 9: Coin spawn placement**
    - **Validates: Requirements 6.1, 6.5**
  - [x]* 5.4 Write property test for coin scrolling and culling
    - File `tests/properties/lmc-p10-coin-scroll-cull.test.js`
    - **Property 10: Coin scrolling and culling**
    - **Validates: Requirements 6.2, 6.3**
  - [x]* 5.5 Write property test for a full coin pool
    - File `tests/properties/lmc-p11-coin-pool-full.test.js`
    - **Property 11: Full coin pool skips spawning**
    - **Validates: Requirements 6.7**

- [x] 6. Integrate coins into the world
  - [x] 6.1 Extend `src/world.js`
    - `createWorld(cfg, rng, highScore, coinTotal = 0)` adds `coins`, `coinCount`, `coinTotal`; `resetWorld` releases coins and zeroes `coinCount` but keeps `coinTotal`; `handleInput` and `step` take an optional `coinRng`; `step` spawns the coin for a new pipe, scrolls and culls coins with the clamped `dt`, collects coins before the collision test, clamps `coinTotal` to `totalMax`; no coin work when not Playing or when `coinRng` is absent
    - Keep all new world code allocation-free and marked `// @hot` where the existing functions are
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.8, 7.1, 7.3, 7.4, 7.5, 7.6, 7.7, 8.5, 11.1, 11.6_
  - [x]* 6.2 Write property test for frozen coins outside Playing
    - File `tests/properties/lmc-p12-coins-frozen.test.js`
    - **Property 12: Counters and coins are frozen outside Playing**
    - **Validates: Requirements 6.4, 7.7**
  - [x]* 6.3 Write property test for coin collection
    - File `tests/properties/lmc-p13-coin-collection.test.js`
    - **Property 13: Coin collection**
    - **Validates: Requirements 7.1, 7.2, 7.3, 8.5**
  - [x]* 6.4 Write property test for collection on the collision frame
    - File `tests/properties/lmc-p14-coin-collision-frame.test.js`
    - **Property 14: Coins are collected on the collision frame**
    - **Validates: Requirements 7.4**
  - [x]* 6.5 Write property test for gameplay equivalence with and without coins
    - File `tests/properties/lmc-p15-coins-no-gameplay-change.test.js`
    - **Property 15: Coins do not change gameplay**
    - **Validates: Requirements 7.5**
  - [x]* 6.6 Write property test for world reset
    - File `tests/properties/lmc-p16-world-reset.test.js`
    - **Property 16: Resetting the world**
    - **Validates: Requirements 3.6, 6.8, 7.6**
  - [x] 6.7 Update existing world tests for the new world fields
    - Inspect `tests/world.test.js`, `tests/pool-exhaustion.test.js` and `tests/properties/p05-frozen-non-playing.test.js`, `p23-pooled-simulation-equivalence.test.js`, `p24-round-reset.test.js`; extend any exact world-field, snapshot or identity checks with `coins`, `coinCount` and `coinTotal`; extend the structural no-allocation test to include coin pool items; do not change what they assert about old behavior
    - _Requirements: 6.6, 11.1, 11.6_
  - [x] 6.8 Write unit tests for coins in the world
    - File `tests/lmc-world-coins.test.js`: no coins without `coinRng`; coin created for the first pipe on Ready to Playing; a coin and a pipe collision in one frame give exactly one `gameOver` event; 10,000 steps with `spawnChance = 1` keep identity of all pooled objects
    - _Requirements: 6.1, 6.6, 7.4, 11.6_

- [x] 7. Implement pointer coordinate conversion
  - [x] 7.1 Extend `src/view.js` with `toLogical`
    - `toLogical(cfg, rect, clientX, clientY, out)` fills the caller-owned `out`; no allocation; `// @hot`
    - _Requirements: 10.1, 10.10_
  - [x]* 7.2 Write property test for pointer coordinate conversion
    - File `tests/properties/lmc-p24-pointer-conversion.test.js`
    - **Property 24: Pointer coordinate conversion**
    - **Validates: Requirements 10.1, 10.10**

- [x] 8. Implement persistence stores
  - [x] 8.1 Extend `src/storage.js` with `CoinStore` and `LanguageStore`
    - `CoinStore`: `load`, `save` (clamp, memory first, `try/catch` write), `get`; invalid stored values never rewritten at load
    - `LanguageStore`: `load(browserList)` through `chooseLanguage`, never writes; `select` ignores invalid codes, sets memory, then writes in `try/catch`; `get`
    - Keep `ScoreStore` unchanged
    - _Requirements: 2.1, 2.2, 2.6, 2.7, 2.8, 8.1, 8.2, 8.3, 8.6, 8.7, 11.7, 11.9_
  - [x]* 8.2 Write property test for the language round trip
    - File `tests/properties/lmc-p04-language-round-trip.test.js`
    - **Property 4: Language round trip**
    - **Validates: Requirements 2.1, 2.6**
  - [x]* 8.3 Write property test for storage failures
    - File `tests/properties/lmc-p05-storage-failures.test.js`
    - **Property 5: Storage failures never lose in-memory state or raise errors**
    - **Validates: Requirements 2.7, 2.8, 8.2, 8.7, 11.7**
  - [x]* 8.4 Write property test for the coin total round trip
    - File `tests/properties/lmc-p07-coin-total-round-trip.test.js`
    - **Property 7: Coin total round trip**
    - **Validates: Requirements 8.3, 8.6**

- [x] 9. Implement UI state and input routing
  - [x] 9.1 Implement `src/ui.js`
    - `createUi`, `gameState`, `hit` (topmost control by `layout.order`, list rows first), `press` and `key` (one action per input: `none`, `pass`, `play`, `quitRound`, `language`), `selectLanguage`, `toMenu`, `toRound`; Menu, Instructions, selector, list, goodbye and keyboard focus rules from the design; `hit`, `press` and `key` marked `// @hot`
    - _Requirements: 1.3, 1.5, 1.7, 1.12, 3.7, 3.8, 3.9, 3.10, 3.12, 4.1, 4.3, 4.4, 4.7, 5.5, 5.6, 5.8, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.9_
  - [x]* 9.2 Write property test for hit testing
    - File `tests/properties/lmc-p20-hit-testing.test.js`
    - **Property 20: Hit testing returns the topmost visible control**
    - **Validates: Requirements 1.3, 3.9, 3.12, 5.8, 10.3**
  - [x]* 9.3 Write property test for one action per input
    - File `tests/properties/lmc-p21-one-action-per-input.test.js`
    - **Property 21: One action per input and no flap from controls**
    - **Validates: Requirements 3.10, 4.4, 10.2, 10.4, 10.5**
  - [x]* 9.4 Write property test for the language list state machine
    - File `tests/properties/lmc-p22-language-list.test.js`
    - **Property 22: Language list state machine**
    - **Validates: Requirements 1.5, 1.7, 10.8, 10.9**
  - [x]* 9.5 Write property test for keyboard focus
    - File `tests/properties/lmc-p23-keyboard-focus.test.js`
    - **Property 23: Keyboard focus**
    - **Validates: Requirements 10.6, 10.7**
  - [x]* 9.6 Write property test for language change preserving state
    - File `tests/properties/lmc-p02-language-preserves-state.test.js`
    - **Property 2: Language change preserves game state**
    - **Validates: Requirements 1.12, 5.7**
  - [x] 9.7 Write unit tests for UI routing
    - File `tests/lmc-ui.test.js`: Menu to Instructions and Back; Escape in Instructions; Play returns `play`; Quit on the Menu sets `goodbyeUntil` and keeps the screen; Space in Menu returns `none`; the selector does not exist in Ready, Playing or GameOver; Quit button only in Ready and GameOver
    - _Requirements: 3.7, 3.8, 3.9, 4.3, 4.7, 5.5, 5.6, 5.8_

- [x] 10. Checkpoint - Pure core and stores complete
  - Ensure all tests pass, ask the user if questions arise.

- [x] 11. Implement sprites and renderer for the new screens
  - [x] 11.1 Extend `src/sprites.js` (`SpriteCache`)
    - Add the `lang` constructor argument (default first language, so existing sprite tests see Burmese text) and `setLanguage` (rebuilds language-dependent sprites and marks dynamic layers stale)
    - Add the coin sprite, button sprites (`normal` and `focused`), selector, language list, instructions sprite (through `layoutInstructions`), goodbye message, and the dynamic `scoreLayer(score, high, coins)`, `menuLayer(high, coinTotal)` and `gameOverLayer(coinCount, coinTotal)`, re-rendered only when their integer inputs change
    - Fit all labels at build time with `fitFontSize` and `measureText`; draw numbers through `displayNumber`; use each Native_Name in its own `fontFor`
    - _Requirements: 1.4, 1.8, 1.11, 3.3, 3.4, 5.1, 5.3, 5.4, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 10.6_
  - [x] 11.2 Extend `src/renderer.js`
    - `draw(world, ui, nowMs)`; without `ui` behave as the base game
    - Draw coins after pipes and clouds and before the Ghost; draw the layers and screens per the design (Menu, Instructions, Ready, Playing, GameOver); focus variant for the focused button; list and goodbye message; extend the direct-draw fallback to cover coins and screens; keep `draw` allocation-free
    - _Requirements: 1.2, 1.3, 1.5, 3.2, 3.5, 3.8, 4.3, 5.1, 5.6, 9.1, 9.2, 9.5, 9.6, 10.6, 11.6_
  - [x] 11.3 Write unit tests for sprites and renderer with a spy context
    - File `tests/lmc-render.test.js`: Menu draw order (background, clouds, Ghost, ground, buttons, selector, list); coins after pipes and before the Ghost; labels use the current language and Native_Names use their own font; `setLanguage` rebuilds only language-dependent sprites; the score layer re-renders when only `coinCount` changes; Menu and GameOver stats; focus outline drawn on the focused button; no default string needs the minimum font size in any language; 1,000 `draw` calls create no surface
    - _Requirements: 1.4, 1.8, 3.3, 3.5, 5.1, 9.1, 9.4, 9.5, 9.6, 10.6_
  - [x] 11.4 Update the existing `tests/sprites-renderer.test.js`
    - Extend any exact sprite-key, draw-call-count or constructor-argument assertions for the new sprites and the optional `ui` argument; keep existing assertions on base-game behavior
    - _Requirements: 11.1_

- [x] 12. Wire the browser shell
  - [x] 12.1 Extend `src/main.js`
    - New optional `createGame` dependencies: `ui`, `uiApi`, `coinStore`, `langStore`, `coinRng`, `toLogical`; legacy mode when `ui` is absent
    - `press(rect, clientX, clientY, nowMs)` applies a pending resize, converts coordinates, routes through `uiApi.press`, then applies the action (`pass`, `play`, `quitRound`, `language`); `keydown(code, repeat, nowMs)` ignores repeats and calls `preventDefault` for Space, Enter and the arrows
    - `quit()` saves High_Score and Coin_Total only when Playing, resets the world and cloud sprites, goes to the Menu and plays no sound; `tick` steps the world only on the Round screen and passes `ui` to the renderer; `handleEvents` saves Coin_Total on `gameOver` before the next draw
    - `bootstrap` creates `CoinStore`, `LanguageStore`, `coinRng` (separate from `rng`), loads language from `navigator.languages`, starts on the Menu, and registers `pointerdown` using `canvas.getBoundingClientRect()` and `keydown` for Space, Escape, Enter, ArrowUp and ArrowDown
    - _Requirements: 3.1, 3.6, 3.11, 4.1, 4.2, 4.4, 4.5, 4.6, 4.8, 8.3, 8.4, 10.1, 10.4, 10.5, 10.10, 11.1, 11.7_
  - [x]* 12.2 Write property test for the quit transition
    - File `tests/properties/lmc-p17-quit-transition.test.js`
    - **Property 17: Quit transition**
    - **Validates: Requirements 4.1, 4.2, 4.4, 4.5, 4.6, 4.8, 8.4**
  - [x] 12.3 Write unit tests for the new main wiring
    - File `tests/lmc-main.test.js`: first rendered frame is the Menu; Menu and Instructions ticks do not move the Ghost or clouds; `gameOver` saves Coin_Total before `draw`; Escape in Instructions leaves stored values untouched; language change calls `LanguageStore.select` and `setLanguage` once; a press on a control never flaps or starts a Round; resize before press changes the converted coordinates
    - _Requirements: 3.1, 3.10, 3.11, 4.7, 5.7, 8.3, 10.2, 10.10_
  - [x] 12.4 Update the existing `tests/main.test.js`
    - Change only the assertions about the initial Game_State on page load (bootstrap now starts on the Menu); keep legacy-mode `createGame` tests unchanged
    - _Requirements: 11.1_
  - [x] 12.5 Add the new script tags to `index.html`
    - Classic `<script>` tags, in this order: `config.js`, `physics.js`, `pool.js`, `coins.js`, `pipes.js`, `clouds.js`, `collision.js`, `score.js`, `i18n.js`, `textfit.js`, `ui.js`, `world.js`, `view.js`, `storage.js`, `audio.js`, `assets.js`, `perf.js`, `sprites.js`, `renderer.js`, `main.js`
    - _Requirements: 11.5_

- [x] 13. Static checks and compatibility
  - [x] 13.1 Update `tests/static-checks.test.js` and fix any violations in `src/`
    - Make sure the file scan covers `coins.js`, `i18n.js`, `textfit.js` and `ui.js`, and that the `// @hot` allocation check covers the new hot functions; add checks that `index.html` loads every `src/*.js` with a classic script tag in dependency order (a file's dependencies appear before it) and that no source file uses `import`, `export` or `fetch`
    - Move any literal, colour or string flagged in new source files into `src/config.js`
    - _Requirements: 6.6, 11.2, 11.5, 11.6_
  - [x]* 13.2 Write a Playwright smoke test
    - File `tests/lmc-smoke.test.js`, run only when Playwright is installed: `index.html` over `file://` renders the Menu within 1 second with no console errors; clicking Instructions and Back works; switching language shows the new Native_Name
    - _Requirements: 3.1, 5.5, 1.6_

- [x] 14. Final checkpoint - Run the full suite
  - Run `npm test` (`node --test tests/`) and ensure every existing and new test passes, including `tests/static-checks.test.js`. Ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP; every property test is optional, the implementation and the updates to existing tests are not
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate the 27 correctness properties in the design; unit tests cover examples and edge cases
- Visual appearance, real font availability and Requirement 7.8 (no real-world coin value) are checked manually

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.3", "1.4", "1.5", "2.1", "3.1", "5.1", "5.2", "7.1"] },
    { "id": 2, "tasks": ["2.2", "2.3", "2.4", "3.2", "3.3", "4.1", "5.3", "5.4", "5.5", "6.1", "7.2", "8.1", "9.1"] },
    { "id": 3, "tasks": ["4.2", "4.3", "4.4", "6.2", "6.3", "6.4", "6.5", "6.6", "6.7", "6.8", "8.2", "8.3", "8.4", "9.2", "9.3", "9.4", "9.5", "9.6", "9.7"] },
    { "id": 4, "tasks": ["10"] },
    { "id": 5, "tasks": ["11.1"] },
    { "id": 6, "tasks": ["11.2"] },
    { "id": 7, "tasks": ["11.3", "11.4", "12.1"] },
    { "id": 8, "tasks": ["12.2", "12.3", "12.4", "12.5"] },
    { "id": 9, "tasks": ["13.1", "13.2"] },
    { "id": 10, "tasks": ["14"] }
  ]
}
```
