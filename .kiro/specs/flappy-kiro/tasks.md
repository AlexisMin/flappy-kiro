# Implementation Plan: Flappy Kiro

## Overview

Flappy Kiro is built in plain JavaScript (classic `<script>` tags, one global `FlappyKiro` namespace, no build step). Each file in `src/` is an IIFE that also sets `module.exports` when `module` exists, so Node tests load the same files as the browser. The plan builds the pure core first (config, physics, pools, pipes, clouds, collision, score, view, world), then the browser shell (storage, audio, assets, perf, sprites, renderer, main), and wires everything in `index.html` and `main.js`.

Conventions used by all tasks:
- Every `src/*.js` file starts with `"use strict"`, reads constants only from a `cfg` argument (never from `FlappyKiro.CONFIG`, except the bootstrap in `main.js`), and has no magic numbers.
- Hot-path functions are marked with a `// @hot` comment and must not allocate (no `new`, literals, spread, array callbacks, arrow functions, template literals).
- Tests use `node --test` with `fast-check`. Test files live in `tests/`. Each property test uses at least 100 runs and carries the tag `Feature: flappy-kiro, Property N: <text>`. Each property test gets its own file `tests/properties/pNN-<name>.test.js`, so tasks in the same wave never write to the same file.

## Tasks

- [x] 1. Set up project scaffold
  - [x] 1.1 Create `index.html`, `package.json` and test tooling
    - `index.html`: a canvas element, and classic `<script>` tags in this order: `config.js`, `physics.js`, `pool.js`, `pipes.js`, `clouds.js`, `collision.js`, `score.js`, `world.js`, `view.js`, `storage.js`, `audio.js`, `assets.js`, `perf.js`, `sprites.js`, `renderer.js`, `main.js`
    - Minimal CSS so the canvas is centered and scaled by CSS, no server or build step
    - `package.json` with `fast-check` as a dev dependency and `"test": "node --test tests/"`
    - Create empty `src/` and `tests/properties/` directories and a `FlappyKiro` namespace/IIFE convention note in a short `src/README` comment inside `config.js` (created next)
    - _Requirements: 1.1_

- [x] 2. Implement central configuration
  - [x] 2.1 Implement `src/config.js` with `createConfig` and `CONFIG`
    - All sections from the design: `canvas`, `ghost`, `physics`, `pipes`, `clouds`, `round`, `score`, `assets`, `colors`, `fonts`, `texts`, `texture`, `perf` (pipe pool, cloud pool, event capacity, render, devStats)
    - Deep-merge overrides (unknown keys throw), compute derived values (`groundTop`, `aspect`, ghost start, `frameBudgetMs`, pool capacities), validate every rule in the design's "Validation" list, deep-freeze the result
    - Export `FlappyKiro.createConfig` and `FlappyKiro.CONFIG`
    - _Requirements: 3.1, 3.2, 3.3, 3.7, 4.1, 4.3, 4.4, 4.5, 7.1, 9.2, 9.12_
  - [ ]* 2.2 Write unit tests for config
    - Default config passes validation and is deep-frozen (writes throw in strict mode)
    - Derived values and requirement defaults match (gravity 1500, flap -450, speed 120, spacing 220, gap 160, lock 500, timeout 5000)
    - Each validation rule rejects a violating override with an error naming the key; unknown keys throw; overrides do not mutate defaults
    - _Requirements: 3.1, 3.2, 4.1, 4.3, 4.5, 9.2, 9.12_

- [x] 3. Implement ghost physics
  - [x] 3.1 Implement `src/physics.js`
    - `clampDt`, `flap`, `integrate` (average-velocity update, max fall speed), `rotationDeg`; mark `flap` and `integrate` with `// @hot`
    - _Requirements: 3.1, 3.2, 3.4, 3.5, 3.6, 3.7_
  - [ ]* 3.2 Write property test for frame time cap
    - **Property 1: Frame time is capped**
    - **Validates: Requirements 3.7**
  - [ ]* 3.3 Write property test for ghost physics step
    - **Property 2: Ghost physics step**
    - **Validates: Requirements 3.1, 3.2, 3.4**
  - [ ]* 3.4 Write property test for frame-rate independence
    - **Property 3: Frame-rate independence**
    - **Validates: Requirements 3.5**
  - [ ]* 3.5 Write property test for rotation mapping
    - **Property 4: Rotation mapping**
    - **Validates: Requirements 3.6**

- [x] 4. Implement pools and pipes
  - [x] 4.1 Implement `src/pool.js`
    - `createPipePool` (ring buffer of pre-allocated `{x, gapTop, passed, live}` slots), `acquire`, `releaseOldest` (full slot reset), `resetPool`, `at`, `exhausted` counter, and `createEventBuffer` with a push function
    - Mark hot functions with `// @hot`
    - _Requirements: 4.2, 4.3, 4.6, 6.2_
  - [ ]* 4.2 Write property test for pool capacity
    - **Property 20: Pool capacity is never exceeded**
    - **Validates: Requirements 4.3, 4.6**
  - [ ]* 4.3 Write property test for distinct live pipes
    - **Property 21: Live pipes are distinct and slots are never replaced**
    - **Validates: Requirements 4.3, 4.6, 6.2**
  - [ ]* 4.4 Write property test for released pipe reset
    - **Property 22: Released pipes are fully reset**
    - **Validates: Requirements 4.2, 6.2**
  - [ ]* 4.5 Write unit tests for pool exhaustion and event buffer
    - Capacity-1 pool: second `spawnPipe` returns false, increments `exhausted`, does not throw; spawns again after a release
    - Event buffer push/clear and capacity
    - _Requirements: 4.3_
  - [x] 4.6 Implement `src/pipes.js`
    - `spawnPipe` (x = canvas width, uniform gap position, `passed = false`, returns false on exhaustion), `scroll`, `cull`, `maybeSpawn`; mark all with `// @hot`
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6_
  - [ ]* 4.7 Write property test for pipe scrolling and removal
    - **Property 7: Pipe scrolling and removal**
    - **Validates: Requirements 4.1, 4.6**
  - [ ]* 4.8 Write property test for pipe spawn spacing
    - **Property 8: Pipe spawn spacing**
    - **Validates: Requirements 4.3**
  - [ ]* 4.9 Write property test for gap placement
    - **Property 9: Gap placement**
    - **Validates: Requirements 4.4, 4.5**

- [x] 5. Implement clouds
  - [x] 5.1 Implement `src/clouds.js`
    - `createCloudSet` (pre-allocated objects), `resetClouds` (in-place; count, widths, speeds ordered so wider is not faster, opacity, height, y above ground), `updateClouds` (move and wrap); `updateClouds` marked `// @hot`
    - _Requirements: 9.2, 9.11, 9.12, 9.13, 9.14, 9.16, 9.17_
  - [ ]* 5.2 Write property test for cloud generation
    - **Property 18: Cloud generation invariants**
    - **Validates: Requirements 9.2, 9.11, 9.12, 9.13**
  - [ ]* 5.3 Write property test for cloud movement and wrap
    - **Property 19: Cloud movement and wrap**
    - **Validates: Requirements 9.14, 9.16**

- [x] 6. Implement collision, score helpers and view scaling
  - [x] 6.1 Implement `src/collision.js`
    - `ghostBox` (fills a caller-owned scratch box), `overlapsPipe`, `hitsBoundary`, `isCollision` (index loop over the pool); hot functions marked `// @hot`
    - _Requirements: 5.1, 5.2, 5.3, 5.8_
  - [ ]* 6.2 Write property test for collision predicate
    - **Property 10: Collision predicate**
    - **Validates: Requirements 5.1, 5.2, 5.3, 5.8**
  - [x] 6.3 Implement `src/score.js`
    - `parseHighScore` (canonical base-10 integers in range, else 0), `formatScore`, `updateHigh`
    - _Requirements: 6.4, 7.1, 7.2, 9.7, 9.8_
  - [ ]* 6.4 Write property test for high score tracking
    - **Property 12: High score tracks the maximum**
    - **Validates: Requirements 7.2**
  - [ ]* 6.5 Write property test for high score parsing
    - **Property 13: High score parsing**
    - **Validates: Requirements 7.1**
  - [ ]* 6.6 Write property test for score display format
    - **Property 16: Score display format**
    - **Validates: Requirements 6.4, 9.7, 9.8**
  - [x] 6.7 Implement `src/view.js`
    - `fitCanvas` (aspect-preserving fit) and `pixelRatioFor` (clamped to `perf.render.maxPixelRatio`)
    - _Requirements: 9.9_
  - [ ]* 6.8 Write property test for canvas scaling
    - **Property 17: Canvas scaling**
    - **Validates: Requirements 9.9**

- [x] 7. Implement world state machine
  - [x] 7.1 Implement `src/world.js`
    - `createWorld` (the only allocation point), `resetWorld` (in place), `handleInput` (Ready start with first pipe and one flap, Playing flap, GameOver restart after the lock, ignore before it), `step` (frozen unless Playing, clamp dt, integrate, scroll/cull/spawn, clouds, scoring before collision, single `gameOver` event with `gameOverAt`)
    - Events go to the reusable event buffer; `step` and `handleInput` marked `// @hot`
    - _Requirements: 2.2, 2.3, 2.4, 2.5, 3.3, 4.2, 4.7, 5.1, 5.2, 5.3, 5.5, 5.8, 6.1, 6.2, 6.3, 6.5, 7.2, 8.1, 8.4, 9.15, 9.17_
  - [ ]* 7.2 Write property test for frozen non-playing worlds
    - **Property 5: Non-playing worlds are frozen**
    - **Validates: Requirements 3.3, 4.7, 5.5, 9.15**
  - [ ]* 7.3 Write property test for the input state machine
    - **Property 6: Input state machine**
    - **Validates: Requirements 2.2, 2.3, 2.4, 2.5, 6.3, 8.1, 8.4, 9.17**
  - [ ]* 7.4 Write property test for scoring
    - **Property 11: Scoring counts each passed pipe once**
    - **Validates: Requirements 6.1, 6.2, 6.5**
  - [ ]* 7.5 Write property test for pooled simulation equivalence
    - **Property 23: Pooled simulation matches the reference model**
    - Include a small allocating reference implementation inside the test file
    - **Validates: Requirements 4.1, 4.3, 4.6, 5.1, 6.1, 6.2**
  - [ ]* 7.6 Write property test for round reset
    - **Property 24: Round reset restores a fresh pooled world**
    - **Validates: Requirements 2.3, 6.3, 9.17**
  - [ ]* 7.7 Write unit tests for world behavior
    - First pipe at `x = canvas.width` on Ready to Playing; exactly one `gameOver` event when several collisions occur in one frame
    - Structural no-allocation check: 10,000 steps across several rounds keep identity of world, pool items, cloud items, event items, ghost and scratch box
    - Heap-growth check over 100,000 steps, skipped when `gc` is not exposed
    - _Requirements: 4.2, 5.4, 5.8_

- [-] 8. Checkpoint - Pure core complete
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 9. Implement browser shell services
  - [~] 9.1 Implement `src/storage.js` (`ScoreStore`)
    - Injectable storage provider; `load` uses `parseHighScore`; `save` sets memory first, then writes in `try/catch`; `get`
    - _Requirements: 7.1, 7.3, 7.4, 7.5, 7.6_
  - [ ]* 9.2 Write property test for high score round trip
    - **Property 14: High score storage round trip**
    - **Validates: Requirements 7.4**
  - [ ]* 9.3 Write property test for storage failure
    - **Property 15: Storage failure keeps the in-memory high score**
    - **Validates: Requirements 7.5, 7.6**
  - [~] 9.4 Implement `src/audio.js` (`AudioPlayer`)
    - `playJump` and `playGameOver` reset `currentTime` to 0, call `play()` inside `try/catch` plus `.catch`, and are no-ops for `null` elements
    - _Requirements: 1.6, 5.4, 5.7, 8.1, 8.2, 8.3_
  - [~] 9.5 Implement `src/assets.js` (`loadAssets`)
    - Request the three paths from `cfg.assets`; each asset resolves to `null` on error or after `loadTimeoutMs`; never rejects
    - _Requirements: 1.3, 1.4, 1.5, 1.6_
  - [ ]* 9.6 Write unit tests for audio and asset loading
    - Audio: restart from 0, survives rejected promise and synchronous throw, `null` element is a no-op
    - Loader: requests the three `assets/` paths, resolves `null` on error and on timeout without throwing
    - _Requirements: 1.3, 1.4, 8.1, 8.2, 8.3_
  - [~] 9.7 Implement `src/perf.js` (`FrameStats`)
    - Preallocated `Float64Array` window; average FPS, worst frame time, slow-frame count (`frameBudgetMs * slowFrameFactor`), overlay text rebuilt every `refreshEveryFrames`
    - _Requirements: 3.7_
  - [ ]* 9.8 Write unit tests for `FrameStats`
    - Known intervals give the expected average FPS, worst time and slow count
    - _Requirements: 3.7_

- [ ] 10. Implement sprites and renderer
  - [~] 10.1 Implement `src/sprites.js` (`SpriteCache`)
    - `createSurface` injection with `OffscreenCanvas` or `<canvas>` fallback; `build`, `rebuildGhost`, `rebuildScale`, `setClouds`, `scoreLayer`; sprites for background (seeded texture), pipe body, pipe cap, ghost (image or placeholder with two eyes), ground, overlays, per-cloud sprites with baked opacity
    - Score layer re-rendered only when score or high changes
    - _Requirements: 1.5, 2.1, 5.6, 9.1, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.11_
  - [~] 10.2 Implement `src/renderer.js` (`Renderer`)
    - `draw(world)` blits in order: background, clouds, pipe bodies, pipe caps, ghost (one `setTransform` before and one after), score layer, Ready or GameOver overlay, dev stats text when enabled
    - Integer destination coordinates when `snapToPixels`; no `clearRect`, no `globalAlpha`, no per-frame path, gradient or shadow; `// @hot`
    - Direct-draw fallback when no offscreen surface can be created
    - _Requirements: 2.1, 3.6, 5.6, 6.4, 9.1, 9.3, 9.4, 9.6, 9.7, 9.8, 9.10, 9.11_
  - [ ]* 10.3 Write unit tests for sprite cache and renderer
    - Recording mock context: draw order, bodies before caps, clouds before pipes and ghost, `setTransform` called twice per frame
    - 1,000 `draw` calls create no surface and set no `fillStyle`, `font`, `globalAlpha`, shadow or gradient; score layer re-rendered only on change; cloud sprites only on reset
    - Placeholder drawn when sprite is `null`; Ready prompt and "Game Over" text drawn; integer destinations and unchanged world floats
    - _Requirements: 1.5, 2.1, 5.6, 9.3, 9.4, 9.5, 9.10_

- [ ] 11. Wire the game together
  - [~] 11.1 Implement `src/main.js`
    - Bootstrap reads `FlappyKiro.CONFIG`, creates world, `ScoreStore` (loads high score), assets, `AudioPlayer`, sprites, renderer, optional `FrameStats` when `perf.devStats.enabled`
    - Input: non-repeating Space `keydown` (with `preventDefault`) and `pointerdown` on the canvas; one handler call per physical input
    - Single `tick` function through `requestAnimationFrame`: compute `dt`, apply pending resize (`fitCanvas`, `pixelRatioFor`, rebuild only on ratio change), `step`, map events (`flap` plays jump, `gameOver` plays sound and saves high score before `draw`, `reset` re-renders cloud sprites), `draw`; `try/catch` around the frame; `visibilitychange` resets `last`
    - Late asset arrival triggers `rebuildGhost`
    - _Requirements: 1.2, 1.3, 1.4, 2.1, 2.2, 2.3, 2.5, 5.4, 7.1, 7.3, 8.1, 9.8, 9.9_
  - [ ]* 11.2 Write unit and smoke tests for main wiring
    - Mock `AudioPlayer` gets exactly one `playGameOver`, and `save` runs before `draw`
    - Many resize events in one frame cause one `fitCanvas` call; sprites rebuild only on ratio change
    - No `performance.now()` calls and no overlay when `devStats.enabled` is false
    - Playwright smoke test (optional environment): `index.html` over `file://` renders the Ready state within 2 seconds with no console errors
    - _Requirements: 1.1, 1.2, 5.4, 7.3, 9.9_
  - [ ]* 11.3 Write static source checks
    - Fail on numeric literals other than 0, 1, 2 (and `Math.PI` expressions), colour hex strings, `"assets/"` or `"flappyKiro"` strings in `src/*.js` outside `config.js`
    - Fail on `new`, array or object literals, spread, `.map`, `.filter`, `.slice`, `.concat`, `Array.from`, arrow functions, `bind` and template literals inside functions marked `// @hot`
    - _Requirements: 3.5, 3.7_

- [~] 12. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate the 24 universal correctness properties; unit tests cover examples and edge cases
- Frame rate (60 FPS target) and cross-browser behavior are checked manually, as described in the design's Testing Strategy

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["2.2", "3.1", "4.1", "5.1", "6.3", "6.7"] },
    { "id": 3, "tasks": ["3.2", "3.3", "3.4", "3.5", "4.2", "4.3", "4.4", "4.5", "4.6", "5.2", "5.3", "6.1", "6.4", "6.5", "6.6", "6.8"] },
    { "id": 4, "tasks": ["4.7", "4.8", "4.9", "6.2", "7.1"] },
    { "id": 5, "tasks": ["7.2", "7.3", "7.4", "7.5", "7.6", "7.7"] },
    { "id": 6, "tasks": ["8"] },
    { "id": 7, "tasks": ["9.1", "9.4", "9.5", "9.7"] },
    { "id": 8, "tasks": ["9.2", "9.3", "9.6", "9.8", "10.1"] },
    { "id": 9, "tasks": ["10.2"] },
    { "id": 10, "tasks": ["10.3", "11.1"] },
    { "id": 11, "tasks": ["11.2", "11.3"] },
    { "id": 12, "tasks": ["12"] }
  ]
}
```
