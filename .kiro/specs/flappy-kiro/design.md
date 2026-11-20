# Design Document: Flappy Kiro

## Overview

Flappy Kiro is a static, single-page browser game. The player flaps Ghosty through gaps in green pipes. It is delivered as `index.html` plus plain JavaScript files and is opened straight from the file system (`file://`). There is no build step, no bundler and no server.

Research findings that shape the design:

- **ES modules do not load over `file://`.** Browsers treat `file://` origins as opaque, and `<script type="module">` is blocked by CORS in Chrome, Edge and Firefox. The game therefore uses classic `<script>` tags that attach to one global namespace, `FlappyKiro`. Each file is an IIFE that also sets `module.exports` when `module` exists, so the same files can be loaded by Node-based tests with no bundler. ([MDN: JavaScript modules, "Other differences"](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules))
- **Images and audio load from `file://`.** `new Image()` and `new Audio()` work for local files. The game only draws the sprite with `drawImage` and never reads pixels, so a canvas tainted by a `file://` image is not a problem.
- **`localStorage` may be missing or throw on `file://`** (private modes, blocked storage, quota). Every access is wrapped in `try/catch`, with an in-memory fallback (Req 7.5, 7.6).
- **Autoplay policy.** Audio can only start after a user gesture. Every sound is triggered from an input handler or from a frame that follows a gesture. A rejected `play()` promise is swallowed (Req 8.3).
- **Frame-rate independence.** The loop uses `requestAnimationFrame` timestamps. Elapsed time is clamped to 100 ms and physics is integrated analytically over each step (Req 3.5, 3.7).

- **Canvas cost is dominated by draw calls and state changes, not logic.** Blitting a pre-rendered offscreen canvas with `drawImage` is cheaper than rebuilding paths, gradients and shadows each frame. Integer destination coordinates avoid sub-pixel resampling. ([MDN: Optimizing canvas](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Optimizing_canvas))
- **`requestAnimationFrame` follows the display refresh rate** (60 Hz on most screens, 144 Hz on some). The game does not throttle to 60. It treats 60 FPS (16.7 ms per frame) as the budget to stay under, and keeps the existing 100 ms `dt` clamp for slow frames.
- **Garbage-collector pauses show up as dropped frames.** A small, fixed set of objects that are reused avoids per-frame allocation, so the collector has nothing to do during play.

Performance targets are non-functional and are not stated in `requirements.md`. They are specified in "Performance and Optimization" below and must not change any observable behavior required there.

Design decisions:

| Decision | Rationale |
|---|---|
| Fixed-capacity pools for pipes, clouds and events, mutated in place by `step` | No allocation in the game loop, so no GC pauses (see "Performance and Optimization"). |
| Static content is pre-rendered to offscreen canvases once and blitted | One `drawImage` per element per frame, no per-frame paths, gradients or shadows. |
| `perf` section in `CONFIG` holds the FPS target, pool sizes and render settings | Keeps the "no magic numbers" rule for performance values. |
| Pure game logic is separated from DOM/canvas/audio/storage code | Logic can be tested with property-based tests in Node without a browser. |
| One `step(cfg, world, dt, now, rng)` function plus `handleInput(cfg, world, now, rng)`, both mutating the world in place | One place decides every state transition, which satisfies "at most one transition and one flap per input" (Req 2.5). |
| Random numbers and the clock are injected (`rng`, `now`) | Makes spawning, clouds and the 500 ms restart lock deterministic in tests. |
| One frozen `CONFIG` object holds every constant and parameter | Tuning lives in one place, no module contains magic numbers, and tests can build a modified config with `createConfig(overrides)` instead of patching globals. |
| Fixed logical canvas of 480×640, scaled with CSS | All pixel constants in the requirements stay valid. Scaling is a pure function (Req 9.9). |
| Collision box for the Ghost is a constant 34×34 rectangle, independent of whether the sprite or placeholder is drawn | Req 1.5 and 9.4 require identical size in both cases. Gap (160) is at least 60 px larger than the Ghost height, as required by Req 4.5. |

## Architecture

```mermaid
flowchart LR
    subgraph Browser_Shell [Browser shell: side effects]
        Main[main.js: loop, input, resize]
        Assets[assets.js: Asset_Loader]
        Audio[AudioPlayer]
        Store[ScoreStore]
        Render[Renderer]
        Sprites[sprites.js: SpriteCache]
        Stats[perf.js: FrameStats]
    end
    subgraph Pure_Core [Pure core: no DOM]
        Config[config.js: constants]
        World[world.js: createWorld, step, handleInput]
        Phys[physics.js]
        Pool[pool.js: PipePool, EventBuffer]
        Pipes[pipes.js]
        Clouds[clouds.js]
        Coll[collision.js]
        HS[score.js: parse, format, update]
        View[view.js: fitCanvas]
    end
    Main --> World
    Main --> Render
    Main --> Audio
    Main --> Store
    Main --> Assets
    World --> Phys
    World --> Pipes
    Pipes --> Pool
    World --> Clouds
    World --> Coll
    World --> HS
    Store --> HS
    Render --> HS
    Main --> View
    Main --> Stats
    Render --> Sprites
```

Files (loaded in this order by classic `<script>` tags in `index.html`):

```
index.html
src/config.js     createConfig, CONFIG (single frozen source of all constants)
src/physics.js    clampDt, flap, integrate, rotationDeg
src/pool.js       createPipePool, acquire, releaseOldest, resetPool, createEventBuffer
src/pipes.js      spawn, scroll, cull (operate on the PipePool)
src/clouds.js     createCloudSet, resetClouds, updateClouds
src/collision.js  overlapsPipe, hitsBoundary, isCollision
src/score.js      parseHighScore, formatScore, updateHigh
src/world.js      createWorld, resetWorld, step, handleInput
src/view.js       fitCanvas, pixelRatioFor
src/storage.js    ScoreStore (injectable storage)
src/audio.js      AudioPlayer
src/assets.js     loadAssets
src/perf.js       FrameStats (frame-time window, optional dev counter)
src/sprites.js    SpriteCache (offscreen pre-rendered sprites)
src/renderer.js   Renderer
src/main.js       bootstrap, rAF loop, event wiring
assets/           ghosty.png, jump.wav, game_over.wav (existing)
```

`config.js` loads first and has no dependencies. Every other module reads constants from `FlappyKiro.CONFIG`, or receives a config object as a parameter (see "Configuration rules" below). No dependency arrow is drawn to `config.js` in the diagram because every module uses it.

### State machine

```mermaid
stateDiagram-v2
    [*] --> Ready
    Ready --> Playing: input (start + one flap)
    Playing --> GameOver: collision (once per frame)
    GameOver --> Ready: input, >= 500 ms since GameOver (reset, no flap)
    GameOver --> GameOver: input, < 500 ms (ignored)
```

### Frame sequence

```mermaid
sequenceDiagram
    participant RAF as requestAnimationFrame
    participant Main
    participant World
    participant Audio
    participant Store
    participant Renderer
    RAF->>Main: tick(timestamp)
    Main->>World: step(cfg, world, dt, now, rng)
    World-->>Main: world.events (reused EventBuffer)
    Main->>Audio: play events (gameOver)
    Main->>Store: save(high) when GameOver event
    Main->>Renderer: draw(world)
    Main->>Main: FrameStats.record (only when dev stats enabled)
```

`step` mutates the world in place and fills the world's reusable event buffer (`"gameOver"`). It never touches audio or storage. Input handling fills the same buffer (`"flap"`, `"reset"`). The buffer is cleared at the start of each `step` or `handleInput` call. `main.js` maps events to side effects, so a single collision frame produces exactly one `gameOver` event and therefore one sound (Req 5.4, 5.8). The high score is saved before the next `draw` call, so it is persisted before the GameOver screen is first rendered (Req 7.3).

## Components and Interfaces

### Config (`config.js`)

`config.js` exports one frozen object, `FlappyKiro.CONFIG`, that holds every constant and parameter of the game. It also exports the factory that builds it, so tests can create variants.

```js
FlappyKiro.createConfig(overrides = {}) -> CONFIG
   // 1. deep-merge `overrides` into the defaults below (unknown keys throw)
   // 2. compute the derived values (marked "derived")
   // 3. validate (see "Validation") and throw a descriptive Error on failure
   // 4. deep-freeze the result (every nested object and array)
FlappyKiro.CONFIG = FlappyKiro.createConfig();   // the default, used by the browser
```

#### Structure

The object is grouped into sections. Units: px = logical canvas pixels, s = seconds, ms = milliseconds, deg = degrees. The y axis grows downward, so an upward velocity is negative.

```js
CONFIG = {
  canvas: {                                   // Req 3.3, 9.9
    width: 480,            // px
    height: 640,           // px
    groundHeight: 64,      // px, Ground_Bar height                      (Req 9.6)
    groundTop: 576,        // px, derived: height - groundHeight
    aspect: 0.75           // derived: width / height                    (Req 9.9)
  },
  ghost: {                                    // Req 3.3, 3.6, 4.5, 9.4
    width: 34,             // px, collision box and sprite size
    height: 34,            // px
    startX: 120,           // px, derived: round(canvas.width * startXRatio)
    startXRatio: 0.25,     // horizontal center at 25% of width          (Req 3.3)
    startY: 320,           // px, derived: round(canvas.height * startYRatio)
    startYRatio: 0.5,      // vertical center at 50% of height           (Req 3.3)
    tiltUpMaxDeg: 25,      // deg, upward tilt limit                     (Req 3.6)
    tiltDownMaxDeg: 90     // deg, downward tilt limit                   (Req 3.6)
  },
  physics: {                                  // Req 3.1, 3.2, 3.7
    gravity: 1500,         // px/s^2
    flapVelocity: -450,    // px/s, upward (negative)
    maxFallSpeed: 900,     // px/s
    maxDt: 0.1             // s, frame time cap
  },
  pipes: {                                    // Req 4.1 to 4.6, 9.3
    speed: 120,            // px/s
    width: 60,             // px
    spacing: 220,          // px between left edges of consecutive pipes
    gapHeight: 160,        // px
    gapMargin: 40,         // px, minimum space above the gap and below it (Req 4.4)
    capHeight: 24,         // px
    capOverhang: 4         // px, cap extends beyond the pipe body on each side
  },
  clouds: {                                   // Req 9.2, 9.11 to 9.17
    countMin: 3, countMax: 6,
    opacityMin: 0.4, opacityMax: 0.8,
    speedMin: 10, speedMax: 60,               // px/s, both below pipes.speed
    widthMin: 60, widthMax: 140,              // px
    heightMin: 28, heightMax: 48,             // px
    cornerRadius: 14                          // px, rounded-rectangle radius
  },
  round: {                                    // Req 2.3, 2.4
    restartLockMs: 500     // ms after GameOver during which input is ignored
  },
  score: {                                    // Req 7.1, 7.4
    highMax: 999999999,    // largest storable High_Score
    storageKey: "flappyKiro.high"
  },
  assets: {                                   // Req 1.3, 1.4
    ghostImage: "assets/ghosty.png",
    jumpSound: "assets/jump.wav",
    gameOverSound: "assets/game_over.wav",
    loadTimeoutMs: 5000    // ms before an asset is treated as failed
  },
  colors: {                                   // Req 9.1 to 9.7, 1.5
    background: "#8ed0f0", backgroundTexture: "#7bc0e4",
    cloud: "#ffffff",
    pipe: "#4caf50", pipeCap: "#2e7d32",
    ground: "#2f3e55", scoreText: "#ffffff",
    ghostPlaceholder: "#ffffff", ghostEye: "#000000",
    overlayText: "#ffffff", overlayShadow: "#00000066"
  },
  fonts: {                                    // Req 9.7, 2.1, 5.6
    score: "bold 20px sans-serif",
    overlayTitle: "bold 40px sans-serif",
    overlayPrompt: "18px sans-serif"
  },
  texts: {                                    // Req 2.1, 5.6
    readyPrompt: "Press Space, click or tap to start",
    gameOverTitle: "Game Over",
    restartPrompt: "Press Space, click or tap to restart"
  },
  texture: {                                  // Req 9.1
    seed: 1337,            // seed of the hand-sketched background strokes
    strokeCount: 220,
    strokeLengthMin: 6, strokeLengthMax: 18,  // px
    strokeWidth: 1         // px
  },
  perf: {                                     // see "Performance and Optimization"
    targetFps: 60,         // frames per second the game should sustain
    frameBudgetMs: 16.667, // ms, derived: 1000 / targetFps
    pipePool: {
      margin: 2,           // extra slots above the computed worst case
      capacity: 5          // derived: ceil((canvas.width + pipes.width) / pipes.spacing) + margin
    },
    cloudPool: {
      capacity: 6          // derived: clouds.countMax
    },
    eventCapacity: 4,      // slots in the reusable event buffer
    render: {
      maxPixelRatio: 2,    // upper limit for devicePixelRatio used for the backing store
      snapToPixels: true   // round draw coordinates to integers
    },
    devStats: {            // optional frame-time counter, off by default
      enabled: false,
      windowFrames: 120,        // frames in the rolling window
      slowFrameFactor: 1.5,     // a frame is "slow" above frameBudgetMs * this factor
      refreshEveryFrames: 30,   // how often the overlay text is rebuilt
      x: 8, y: 16,              // px, overlay position
      font: "12px monospace", color: "#ffff00"
    }
  }
};
```

#### Validation

`createConfig` rejects a config that would break a requirement, so a bad override fails at start-up instead of producing a subtly wrong game:

- `clouds.countMin >= 3`, `clouds.countMax <= 6`, `countMin <= countMax` (Req 9.2).
- `0.4 <= clouds.opacityMin <= clouds.opacityMax <= 0.8` (Req 9.2).
- `clouds.speedMin < clouds.speedMax`, and `clouds.speedMax < pipes.speed` (Req 9.12).
- `pipes.gapHeight >= ghost.height + 60` (Req 4.5).
- `pipes.gapMargin * 2 + pipes.gapHeight <= canvas.groundTop` (Req 4.4).
- `physics.flapVelocity < 0`, `physics.gravity > 0`, `physics.maxDt > 0`.
- `score.highMax` is a positive safe integer.
- `perf.targetFps` is an integer in `[30, 240]`. `perf.frameBudgetMs` is derived and never overridden.
- `perf.pipePool.margin >= 1`, so `perf.pipePool.capacity >= floor((canvas.width + pipes.width) / pipes.spacing) + 1`, the largest number of pipes that can be alive at once (a pipe is alive from `x = canvas.width` until `x + pipes.width < 0`, and consecutive pipes are at least `pipes.spacing` apart).
- `perf.cloudPool.capacity >= clouds.countMax`, and `perf.eventCapacity >= 2`.
- `perf.render.maxPixelRatio >= 1`. `perf.devStats.windowFrames >= 1` and `perf.devStats.refreshEveryFrames >= 1`.

Production defaults must pass this validation. The unit tests check that, and that overrides outside the allowed range throw. Tests that need to explore values outside the requirement ranges (for example a faster pipe speed) override only the keys that stay valid.

#### Configuration rules

1. **No magic numbers.** No module other than `config.js` may contain a literal numeric constant, colour, font, string, file path or storage key that belongs to the game's tuning or presentation. Only structural literals are allowed (0, 1, 2 for arithmetic such as halving, array indices, `Math.PI`).
2. **Pure core takes the config as a parameter.** Every function in `physics.js`, `pool.js`, `pipes.js`, `clouds.js`, `collision.js`, `score.js`, `world.js` and `view.js` receives `cfg` as its first argument (see the signatures below). It never reads `FlappyKiro.CONFIG` itself, so a test can pass any config.
3. **Shell modules receive the config in their constructor.** `ScoreStore`, `AudioPlayer`, the asset loader, `SpriteCache`, `FrameStats`, `Renderer` and `main.js` take `cfg` as an argument. Only the bootstrap in `main.js` reads `FlappyKiro.CONFIG` and passes it on.
4. **Read-only.** The config is deep-frozen. Code that tries to change it throws in strict mode (all files start with `"use strict"`). State that changes during play lives in the `World`, never in the config.
5. **Derived values live in the config.** Ground top, ghost start position, aspect ratio, frame budget and pool capacities are computed once in `createConfig`, so they cannot drift from the values they depend on.
6. **Requirement-level values are named.** The comment on each key in the structure above names the requirement it traces to, so changing a value is a visible requirements decision.

### Physics (`physics.js`)

```js
clampDt(cfg, dtSeconds) -> number       // min(dt, cfg.physics.maxDt); never negative
flap(cfg, ghost) -> ghost               // mutates and returns the same ghost; vy = cfg.physics.flapVelocity, replaces previous vy
integrate(cfg, ghost, dt) -> ghost      // mutates and returns the same ghost; new vy = min(vy + gravity*dt, maxFallSpeed);
                                        // y += average of old and new vy * dt
                                        // (exact for constant gravity; x untouched)
rotationDeg(cfg, vy) -> number          // 0 at vy=0; down to -cfg.ghost.tiltUpMaxDeg for upward (vy<0);
                                        // up to +cfg.ghost.tiltDownMaxDeg for downward (vy>0), monotonic in vy
```

`rotationDeg` scales linearly: `vy < 0 → tiltUpMaxDeg * vy / flapVelocity * -1`, clamped to `-tiltUpMaxDeg`; `vy > 0 → tiltDownMaxDeg * vy / maxFallSpeed`, clamped to `tiltDownMaxDeg`. Because the requirement is that the same flap timing gives positions within 1 px at 60 Hz and 144 Hz, `integrate` uses the average-velocity update rather than plain Euler. Both frame rates share frame boundaries at multiples of 1/12 s, so flaps are scheduled on those boundaries in the test. A flap applied between two frame boundaries is necessarily quantised to the next frame at any refresh rate, which is outside what the requirement can control.

### Pipes (`pipes.js`)

Pipes live in a `PipePool` (see "Pipe pool" in "Performance and Optimization"). The functions below mutate the pool in place and allocate nothing.

```js
spawnPipe(cfg, pool, rng) -> boolean    // acquire a slot and initialise it: x = canvas.width, passed = false,
                                        // gapTop = gapMargin + rng() * (groundTop - 2*gapMargin - gapHeight)
                                        // returns false (and spawns nothing) if the pool is exhausted
scroll(cfg, pool, dt) -> void           // x -= pipes.speed * dt for every live pipe
cull(cfg, pool) -> void                 // release the oldest pipes while x + pipes.width < 0
maybeSpawn(cfg, pool, rng) -> void      // if the pool is empty (Playing only) or newest.x <= canvas.width - pipes.spacing, spawnPipe
```

`maybeSpawn` is called after `scroll` and `cull` in the same step. Spawn happens at most once per step; with `dt <= physics.maxDt` pipes move at most `pipes.speed * physics.maxDt` px (12 px by default), so the spacing stays at least `pipes.spacing` (220 px by default). Every pipe scrolls at the same speed, so the oldest pipe always has the smallest `x`. Pipes are therefore removed only from the front and added only at the back, which is what lets the pool be a ring buffer.

### Clouds (`clouds.js`)

```js
createCloudSet(cfg) -> CloudSet         // allocated once: cfg.perf.cloudPool.capacity Cloud objects, count = 0
resetClouds(cfg, set, rng) -> void      // re-randomises the same Cloud objects in place; countMin..countMax clouds
updateClouds(cfg, set, dt) -> void      // x -= speed*dt; wrap when x + w < 0 (in place)
// CloudSet: { items: Cloud[capacity], count }   Cloud: { x, y, w, h, speed, opacity }
```

Generation (all bounds come from `cfg.clouds`; the work happens in place, and runs only at world creation and round reset, never per frame): choose `n` in `countMin..countMax`; draw `n` widths in `widthMin..widthMax`; sort widths descending and assign speeds spread over `[speedMin, speedMax]` in ascending order, so a wider cloud never moves faster (Req 9.13). The slowest and fastest speeds are always different, so at least two speeds differ (Req 9.12). Opacity is drawn from `[opacityMin, opacityMax]`. Height is drawn from `[heightMin, heightMax]`. `y` is drawn so that `y + h <= canvas.groundTop`. Wrapping keeps `speed`, `w`, `h`, `opacity` and `y` and sets `x = canvas.width` (Req 9.16).

### Collision (`collision.js`)

```js
ghostBox(cfg, ghost, out) -> out                  // fills the caller's scratch {l, t, r, b}; constant ghost.width x ghost.height
overlapsPipe(cfg, box, pipe) -> boolean           // overlap >= 1 px on both axes
                                                  // against top rect or bottom rect
hitsBoundary(cfg, box) -> boolean                 // b >= canvas.groundTop or t < 0
isCollision(cfg, ghost, pool, scratchBox) -> boolean  // any of the above; loops over live pipes by index
```

`scratchBox` is owned by the world, so no box is allocated per frame.

### Score helpers (`score.js`)

```js
parseHighScore(cfg, str|null) -> int    // canonical base-10 integer string in [0, score.highMax] -> Number, else 0
formatScore(score, high) -> string      // `Score: ${score} | High: ${high}`
updateHigh(cfg, score, high) -> int     // min(max(score, high), score.highMax)
```

`parseHighScore` accepts only strings that match `^(0|[1-9]\d*)$` and whose numeric value is at most `cfg.score.highMax`. Signs, fractions, leading zeros (other than `"0"`) and out-of-range values all fall back to 0 (Req 7.1). The upper bound is checked against the config, not against a hard-coded digit count, so a test config with a smaller `highMax` behaves consistently. `formatScore` has no tunable inputs, so it takes no config; the label text is fixed by Req 9.7.

### World (`world.js`)

```js
createWorld(cfg, rng, highScore) -> World       // the only place that allocates: pool, cloud set, event buffer, ghost, scratch box
resetWorld(cfg, world, rng) -> void             // in-place round reset (used by handleInput from GameOver)
handleInput(cfg, world, nowMs, rng) -> EventBuffer  // world.events after the call: empty | "flap" | "reset"
step(cfg, world, dtSeconds, nowMs, rng) -> EventBuffer // world.events after the call: empty | "gameOver"
```

Both functions mutate `world` in place and return `world.events`, a reusable buffer that is cleared at the start of each call. Callers read it with `events.count` and `events.items[i]` before the next call.

- `handleInput`:
  - Ready: set Playing, spawn the first pipe at `x = canvas.width`, apply one flap, emit `flap` (Req 2.2, 4.2, 8.1).
  - Playing: apply one flap, emit `flap`.
  - GameOver: if `nowMs - gameOverAt >= round.restartLockMs` call `resetWorld` (score 0, every pooled pipe released, ghost to start, clouds re-randomised in place, state Ready) and emit `reset`, with no flap. Otherwise return the world unchanged (Req 2.3, 2.4).
- `step`:
  - Not Playing: return the world unchanged (Req 3.3, 4.7, 5.5, 9.15).
  - Playing: `dt = clampDt(cfg, dt)`; integrate ghost; scroll, cull and maybeSpawn pipes; update clouds; for each live pipe (index loop over the pool) not yet passed whose `x + pipes.width < ghost.startX` (ghost center x), set `passed = true`, `score += 1`; `high = updateHigh(score, high)`; evaluate `isCollision`. A collision sets state GameOver, records `gameOverAt = nowMs`, and emits one `gameOver` event. Scoring is computed before the collision check, but a pipe that was not yet passed when the collision happened is never counted (Req 6.5).

World shape:

```js
{ state: "Ready"|"Playing"|"GameOver", ghost: {x, y, vy}, pipes: PipePool,
  clouds: CloudSet, events: EventBuffer, box: {l, t, r, b},
  score: int, high: int, gameOverAt: number|null }
```

### View (`view.js`)

```js
fitCanvas(cfg, winW, winH) -> { cssW, cssH }
   // W = cfg.canvas.width, H = cfg.canvas.height
   // scale = min(winW/W, winH/H); sizes = W*scale, H*scale
```

```js
pixelRatioFor(cfg, devicePixelRatio) -> number  // clamp(devicePixelRatio, 1, cfg.perf.render.maxPixelRatio)
```

`main.js` calls `fitCanvas` when a resize is pending and applies the size to the canvas style. The drawing buffer is `canvas.width × ratio` by `canvas.height × ratio` and the context transform is set once to scale by `ratio`, so game code keeps working in logical pixels and nothing is distorted (Req 9.9). Resizing the window changes only the CSS size, so it costs no redraw work beyond the next normal frame. See "Resize and devicePixelRatio" below.

### ScoreStore (`storage.js`)

```js
new ScoreStore(cfg, storageProvider)  // storageProvider: () => Storage, may throw
load() -> int                    // parseHighScore(cfg, getItem(cfg.score.storageKey)); on throw -> memory (0)
save(high) -> void               // memory = high; try setItem(String(high)) catch {}
get() -> int                     // memory value
```

The in-memory value is always updated first, so a failing `localStorage` never loses the high score for the session (Req 7.5, 7.6).

### AudioPlayer (`audio.js`)

```js
new AudioPlayer(jumpEl, overEl)   // elements come from the asset loader; no tunable values
playJump()      // jumpEl.currentTime = 0; play() wrapped in try/catch and .catch(()=>{})
playGameOver()  // same for overEl
```

A single `Audio` element per sound is reused, so restarting from 0 guarantees at most one `jump.wav` instance is audible (Req 8.2). A `null` element (failed load) is a no-op (Req 1.6, 5.7).

### Asset loader (`assets.js`)

```js
loadAssets(cfg) -> Promise<{ ghost: HTMLImageElement|null, jump: Audio|null, over: Audio|null }>
```

Requests the three files at `cfg.assets.ghostImage`, `jumpSound` and `gameOverSound` (Req 1.3). Each asset resolves to `null` on `error` or after `cfg.assets.loadTimeoutMs` (5 s), never rejects (Req 1.4). The game loop starts immediately in Ready; assets fill in when they arrive, so a missing asset never blocks startup.

### Sprite cache (`sprites.js`)

```js
new SpriteCache(cfg, createSurface, pixelRatio)   // createSurface(w, h) -> offscreen canvas (OffscreenCanvas or <canvas>)
build(ghostImage|null)        // renders every static sprite once; called at start-up
rebuildGhost(ghostImage|null) // called once when ghosty.png arrives late or fails
rebuildScale(pixelRatio)      // called only when the pixel ratio changes
setClouds(cloudSet)           // renders one cloud sprite per live cloud (on world creation and reset)
scoreLayer(score, high) -> surface  // ground bar plus score text; re-rendered only when score or high changes
sprites: { background, pipeBody, pipeCap, ghost, ground, readyOverlay, gameOverOverlay, clouds[] }
```

Sprites are pre-rendered at `logical size × pixelRatio` using the colours, fonts and sizes from `cfg`. Details are in "Sprite and draw batching".

### Renderer (`renderer.js`)

```js
new Renderer(cfg, ctx, spriteCache, assetsRef)
draw(world)
```

All colours, fonts, sizes and strings come from `cfg.colors`, `cfg.fonts`, `cfg.texts`, `cfg.texture`, `cfg.ghost`, `cfg.pipes` and `cfg.canvas`. They are consumed by `SpriteCache` when it builds sprites. `draw` itself only blits and sets no fill, stroke, font or alpha state.

Draw order (back to front), which fixes Req 9.10. Each step is one batch of `drawImage` calls of the same type:

1. Background sprite (`colors.background` with a hand-sketched texture of `texture.strokeCount` short strokes in `colors.backgroundTexture`, generated once with a generator seeded by `texture.seed`). One blit, which also clears the previous frame, so no `clearRect` is needed.
2. Clouds: one blit of each cloud's pre-rendered sprite. The sprite is a `colors.cloud` rounded rectangle (`clouds.cornerRadius`) with the cloud's opacity baked into its pixels, so `globalAlpha` is never touched and the background, pipes and Ghost stay visible through it (Req 9.11).
3. Pipes, in two batches: first every pipe body (a source rectangle cropped from the `pipeBody` sprite, no scaling), then every cap (the `pipeCap` sprite, `pipes.capHeight` tall and `pipes.capOverhang` wider per side) at the end facing the Gap.
4. Ghost: one blit of the pre-scaled Ghost sprite (`ghosty.png` at `ghost.width` × `ghost.height`, or the `colors.ghostPlaceholder` rounded shape with two `colors.ghostEye` eyes if the image is `null`), rotated by `rotationDeg(cfg, vy)` through a single `setTransform` before the blit and one `setTransform` back to the base transform after it (Req 1.5, 9.4, 9.5). No `save`/`restore`.
5. Score layer: one blit of the ground bar sprite with `formatScore(score, high)` in `fonts.score` and `colors.scoreText` already drawn on it, vertically centred inside the bar. The layer is re-rendered only when `score` or `high` changed since the previous frame.
6. Overlay: one blit of the Ready overlay (`texts.readyPrompt`) or the GameOver overlay (`texts.gameOverTitle` and `texts.restartPrompt`). The final Score stays visible in the score layer (Req 5.6).
7. Dev stats text, only when `perf.devStats.enabled`.

`draw` runs every frame and reads the world directly, so score changes appear on the next frame, well within 100 ms (Req 6.4, 9.8).

### Main (`main.js`)

- Bootstrap: the only place that reads `FlappyKiro.CONFIG`. It passes `cfg` to `createWorld`, `step`, `handleInput`, `fitCanvas`, `loadAssets`, `ScoreStore` and `Renderer`.
- Input: `keydown` (Space, with `preventDefault` and `event.repeat` ignored), `pointerdown` on the canvas. Using `pointerdown` alone covers click and tap, so one physical touch is one input and cannot also fire a synthetic click (Req 2.5).
- Loop: one `tick` function created once at start-up (no closure per frame) and passed to `requestAnimationFrame` each frame; `dt = (ts - last) / 1000`; `step` clamps it; apply a pending resize; call `step`; handle events; `draw`; record frame stats when enabled.
- On `reset` event, `SpriteCache.setClouds(world.clouds)` re-renders the cloud sprites. On `flap`, `AudioPlayer.playJump()`. On `gameOver`, `AudioPlayer.playGameOver()` and `ScoreStore.save(world.high)`.
- Events are read from `world.events` with an index loop, so no iterator is created.
- `resize` and `devicePixelRatio` changes only set a `resizePending` flag. The flag is handled at the start of the next frame (see "Resize and devicePixelRatio").
- A `visibilitychange` back to visible resets `last` so the first frame after a tab switch has `dt = 0`.

## Performance and Optimization

### Goals

| Goal | Value | Source |
|---|---|---|
| Sustained frame rate | 60 FPS, a frame budget of about 16.7 ms for update plus draw | `perf.targetFps`, `perf.frameBudgetMs` |
| Allocation in the game loop | None in steady state (`step`, `handleInput` outside a reset, and `draw`) | pools, reuse |
| Draw calls per frame | One `drawImage` per visible element, no path, gradient or shadow construction | `SpriteCache` |
| Behavior | Identical to the requirements. Pooling and caching are invisible to the player | Properties 20 to 24 |

Every number above that the code uses comes from `CONFIG.perf`. The game does not throttle itself to 60 FPS. On a 144 Hz display the loop runs at the display rate, and physics uses `dt` so behavior is the same (Req 3.5). The 60 FPS target is the budget the per-frame work must fit in on a modest desktop.

### Frame loop and budget

- The loop is driven by `requestAnimationFrame`, using the timestamp it passes in. `dt` is clamped to `physics.maxDt` (100 ms) by `clampDt`, so a long stall (tab switch, GC, slow device) produces one catch-up frame and not a jump through a pipe (Req 3.7).
- The loop callback is created once. It does not create closures, arrays or strings per frame.
- A frame has three phases with a rough share of the budget: `step` (logic, well under 1 ms), `draw` (about 20 blits, a few ms at most) and idle time for the browser to composite. The budget is checked by the dev counter, not enforced at run time.
- If a frame takes longer than the budget, nothing is skipped or degraded. The next frame simply gets a larger `dt`, up to the clamp.

### Sprite and draw batching

**Pre-rendered sprites.** `SpriteCache.build` renders each static element once into an offscreen surface at `logical size × pixelRatio`. `OffscreenCanvas` is used when it exists, and an unattached `<canvas>` element otherwise.

| Sprite | Content | Rebuilt when |
|---|---|---|
| `background` | `colors.background` fill plus `texture.strokeCount` seeded strokes (the hand-sketched look) | pixel ratio changes |
| `pipeBody` | `colors.pipe` column, `pipes.width` wide and `canvas.groundTop` tall. Top and bottom pipes blit a cropped source rectangle, so no scaling is needed | pixel ratio changes |
| `pipeCap` | `colors.pipeCap` block, `pipes.width + 2 × pipes.capOverhang` wide, `pipes.capHeight` tall | pixel ratio changes |
| `ghost` | `ghosty.png` pre-scaled to `ghost.width` × `ghost.height`, or the placeholder shape | the image arrives or fails, or pixel ratio changes |
| `ground` | `colors.ground` bar across `canvas.width` | pixel ratio changes |
| `clouds[i]` | one per live cloud: rounded rectangle at the cloud's own size, opacity baked in | world creation and round reset |
| `readyOverlay`, `gameOverOverlay` | overlay text with shadow, drawn once | pixel ratio changes |
| `scoreLayer` | `ground` plus `formatScore(score, high)` text | `score` or `high` changes |

**Batching rules.**

1. **Group by type.** Draw all backgrounds, then all clouds, then all pipe bodies, then all pipe caps, then the Ghost, then the score layer and overlay. Consecutive calls use the same source sprite where possible, which keeps the browser's texture cache warm. Pipes do not overlap each other, so grouping bodies before caps does not change the picture.
2. **No state changes inside a batch.** Opacity is baked into the cloud sprites, so `globalAlpha` is never set. `fillStyle`, `font`, shadows and gradients are used only while building a sprite. The only per-frame state change is the Ghost rotation, which is one `setTransform` before and one after the Ghost blit.
3. **No per-frame path, gradient or shadow.** Rounded rectangles, textured strokes, cap borders and text shadows are rendered into sprites only.
4. **Integer destination coordinates.** When `perf.render.snapToPixels` is true, `draw` rounds `x` and `y` of every blit with `Math.round`. Game logic keeps floating-point positions, so physics, collision and scoring are unaffected. Rounding is done at draw time and the rounded value is never written back to the world. At a pixel ratio above 1, destination positions are still rounded in logical pixels, which keeps edges crisp.
5. **Score text on change only.** The score layer is a pre-rendered ground bar with text. It is re-rendered when `world.score` or `world.high` differs from the values it last rendered. The score text is built with `formatScore` only on that change. Normal frames blit the cached layer, so no string is built per frame (Req 9.7, 9.8).
6. **No full clear.** The background blit covers the whole canvas, so `clearRect` is skipped.
7. **Context options.** The 2D context is created with `{ alpha: false }`, because the background covers every pixel.

### Resize and devicePixelRatio

- The backing store is `canvas.width × ratio` by `canvas.height × ratio`, where `ratio = pixelRatioFor(cfg, window.devicePixelRatio)`. One `ctx.setTransform(ratio, 0, 0, ratio, 0, 0)` is set when the ratio is chosen. The same ratio is used when building sprites.
- A window `resize` event only sets `resizePending`. At the start of the next frame, `main.js` calls `fitCanvas` and writes the canvas style size. This happens at most once per frame, so a drag-resize cannot cause more than one layout write per frame, and the update still appears within 100 ms (Req 9.9).
- The backing store and sprites are rebuilt only if `pixelRatioFor` returns a different value than before (for example when the window moves to another monitor). A plain CSS resize needs no rebuild and no extra per-frame work.
- `matchMedia` for the current resolution is used to detect ratio changes. It only sets `resizePending`.

### Memory management and pooling

**What is pooled or reused.**

| Object | Strategy | Capacity |
|---|---|---|
| Pipe pairs | Fixed ring-buffer `PipePool` of pre-allocated pipe objects | `perf.pipePool.capacity` |
| Clouds | Fixed `CloudSet` of pre-allocated cloud objects, re-randomised in place on reset | `perf.cloudPool.capacity` |
| Events | One `EventBuffer` with a fixed array, cleared and refilled each call | `perf.eventCapacity` |
| Ghost, scratch collision box, world | Allocated once in `createWorld`, mutated in place | one each |
| Score string | Built only when `score` or `high` changes, then cached in `SpriteCache` | one |
| Dev stats | Typed arrays allocated once | `perf.devStats.windowFrames` |

**Pipe pool.** The pool is a ring buffer over `items`, an array of `capacity` pipe objects created once by `createPipePool(cfg)`:

```js
// Pipe slot: { x, gapTop, passed, live }
createPipePool(cfg) -> { items: Pipe[capacity], head: 0, count: 0, capacity, exhausted: 0 }
acquire(pool) -> Pipe | null     // slot at (head + count) % capacity; count += 1; null if count === capacity
releaseOldest(pool) -> void      // reset the slot at head to its default values; head = (head + 1) % capacity; count -= 1
resetPool(pool) -> void          // release every live pipe, then head = 0, count = 0
at(pool, i) -> Pipe              // i-th oldest live pipe, 0 <= i < count
```

- **Capacity.** `perf.pipePool.capacity = ceil((canvas.width + pipes.width) / pipes.spacing) + perf.pipePool.margin`. A pipe is alive while its `x` is between `-pipes.width` and `canvas.width`, and consecutive pipes are at least `pipes.spacing` apart, so at most `floor((canvas.width + pipes.width) / pipes.spacing) + 1` pipes (3 by default) are alive at once. The default capacity of 5 leaves room for the margin.
- **Why a ring buffer.** All pipes scroll at the same speed, so spawning happens only at the back and removal only at the front. The ring keeps pipes in age order with no shifting, no `splice` and no array allocation. The newest pipe is `at(pool, count - 1)` and the oldest is `at(pool, 0)`.
- **Acquire** returns the next free slot with `live = true` and leaves initialisation to `spawnPipe`, which sets `x`, `gapTop` and `passed = false`. A recycled pipe therefore never keeps `passed = true` from an earlier life, so it still scores exactly once (Req 6.2).
- **Release** sets `x = 0`, `gapTop = 0`, `passed = false` and `live = false`. Released slots are fully reset, so stale data cannot leak into a later pipe.
- **Exhaustion.** `acquire` returns `null` when `count === capacity`. `spawnPipe` then spawns nothing, increments `pool.exhausted` and returns `false`. `maybeSpawn` tries again on the next frame because the spawn condition is still true. No exception is thrown and no object is allocated. With a valid config this never happens during normal play, because the capacity is derived from the same values that limit how many pipes can be alive. The counter exists so tests and the dev overlay can detect it.
- **Reset.** `resetWorld` calls `resetPool`, which releases every live pipe in place. Round restart (Req 2.3) therefore leaves no pipe, and the same slot objects are reused in the next round.
- **Observable behavior.** The pool changes where pipes are stored, not how they move, spawn, are removed, collide or score. Property 23 checks this against a plain-array reference model.

**Cloud set.** `createCloudSet(cfg)` allocates `perf.cloudPool.capacity` cloud objects once. `resetClouds` picks a count in `clouds.countMin..countMax` and overwrites the first `count` objects. Wrapping a cloud overwrites only its `x`. The cloud count therefore stays between 3 and 6 after every reset (Req 9.2, 9.17), and no cloud object is created or discarded during play.

**Event buffer.** `createEventBuffer(cfg)` returns `{ items: Array(perf.eventCapacity), count: 0 }`. `push` writes an event name into `items[count]` and increments `count`. A single `step` or `handleInput` call pushes at most one event, and the capacity of 4 leaves room for future events. Event names are string literals, so they are interned and need no allocation.

**Allocation rules for hot-path code.** Functions marked with a `// @hot` comment (`step`, `handleInput` outside `resetWorld`, `scroll`, `cull`, `maybeSpawn`, `spawnPipe`, `integrate`, `flap`, `isCollision`, `updateClouds`, `Renderer.draw`, the `tick` callback) must not:

- use `new`, object or array literals, `[...]` or `{...}` spread, `.map`, `.filter`, `.slice`, `.concat`, `Array.from` or `Object.assign`;
- create arrow functions or `bind` results;
- build template literals or concatenate strings;
- call `Math.max`/`Math.min` with spread arguments.

Plain `for (let i = 0; ...)` loops are used instead of `for...of` and array callbacks. Setup, reset, resize and sprite-building code is exempt, because it runs on events and not every frame.

### Measurement

- **Dev stats.** When `perf.devStats.enabled` is true, `main.js` creates a `FrameStats` and records each frame's interval and work time (`performance.now()` before and after `step` and `draw`). When it is false, no `performance.now()` calls are made and no overlay is drawn.
- `FrameStats` keeps the last `windowFrames` intervals in a preallocated `Float64Array`. It reports average FPS (`1000 / mean interval`), worst frame time, and the number of slow frames (interval above `frameBudgetMs × slowFrameFactor`). It also exposes `pool.exhausted`.
- The overlay text is rebuilt every `refreshEveryFrames` frames and drawn at `devStats.x`, `devStats.y` in `devStats.font` and `devStats.color`. The enabled flag is a config value, so it is switched by calling `createConfig({ perf: { devStats: { enabled: true } } })` in `main.js` or in a test page. There is no URL parameter or global flag.
- **Targets to check.** Average FPS at or above 58 on a 60 Hz display, 99th-percentile frame work under `frameBudgetMs`, no slow frames in a 60-second run on a modest desktop, `pool.exhausted === 0`. These are manual or Playwright measurements. They are not part of the automated unit tests, because timing depends on hardware.

## Data Models

```js
// World  (see World shape above)
// CONFIG (see Config section): frozen, never stored in the World
// Ghost  { x: number, y: number, vy: number }       // x constant = cfg.ghost.startX; y is center
// Pipe   { x: number, gapTop: number, passed: boolean, live: boolean }   (a pooled slot, reused)
//        top rect:    x .. x+pipes.width,  0 .. gapTop
//        bottom rect: x .. x+pipes.width,  gapTop+pipes.gapHeight .. canvas.groundTop
// PipePool    { items: Pipe[capacity], head: int, count: int, capacity: int, exhausted: int }
//        live pipes are items[(head + i) % capacity] for 0 <= i < count, oldest first
// Cloud  { x, y, w, h, speed, opacity }                                   (a pooled slot, reused)
// CloudSet    { items: Cloud[capacity], count: int }
// EventBuffer { items: string[capacity], count: int }
// FrameStats  { samples: Float64Array(windowFrames), index, filled, slowFrames }   (dev only)
// SpriteCache { sprites (offscreen surfaces), pixelRatio, lastScore, lastHigh }  (shell only, not in World)
// Persistent: localStorage[cfg.score.storageKey] = decimal string of High_Score
```

Invariants (written with default values in brackets):

- `0 <= score`, `score <= high <= cfg.score.highMax` [999999999].
- `gapTop >= pipes.gapMargin` [40] and `gapTop + pipes.gapHeight <= canvas.groundTop - pipes.gapMargin` [160, 576, 40].
- `ghost.x === cfg.ghost.startX` in every state.
- `clouds.countMin <= clouds.count <= clouds.countMax` [3, 6], each live `opacity ∈ [opacityMin, opacityMax]` [0.4, 0.8], each `speed ∈ [speedMin, speedMax]` [10, 60].
- `0 <= pipes.count <= pipes.capacity` [5], and the live pipes `items[(head + i) % capacity]` are pairwise distinct objects. The set of slot objects never changes after `createWorld`.
- Every slot outside the live range has `x = 0`, `gapTop = 0`, `passed = false` and `live = false`.
- Live pipes are ordered by age, so `at(pool, i).x < at(pool, i + 1).x`.
- `world.events.count <= perf.eventCapacity` [4].

## Correctness Properties

Correctness properties are formal statements about what the system should do. Each one is a characteristic that should hold true across all valid executions of the system. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.

Reflection on redundancy: the prework produced about 40 testable criteria. Several were merged. Gravity, flap and constant x (3.1, 3.2, 3.4) form one ghost-physics property. Freeze behavior (3.3, 4.7, 5.5, 9.15) is one property. Gap placement and gap size (4.4, 4.5) are one property. The three collision conditions and multi-collision (5.1 to 5.3, 5.8) are one predicate property. One-increment-per-pipe and no-score-on-unpassed (6.1, 6.2, 6.5) are one scoring property. All cloud generation rules (9.2, 9.11 to 9.13, 9.17) are one property. Restart lock, single transition per input, reset to zero and no jump sound outside Playing (2.3 to 2.5, 6.3, 8.4) are one input-state-machine property.

Properties 20 to 24 cover the pooling added for performance. The pool-slot rules (capacity, distinct slots, full reset on release) are separate properties because they fail in different ways. Property 23 subsumes any narrower check that pooled pipes move, spawn, are removed and score like plain pipes, so there is no separate property for each of those. The FPS target, sprite caching and draw batching are not properties, because they depend on timing and the browser. They are covered by example tests and measurement (see "Testing Strategy").

The properties below quote the default values from the requirements (for example 0.1 s, 220 px, 480:640). In the tests each of these numbers is read from the `cfg` passed to the function under test, so a property holds for the default `CONFIG` and for any valid config produced by `createConfig(overrides)`.

### Property 1: Frame time is capped

For any elapsed frame time `dt >= 0`, `clampDt(dt)` equals `min(dt, 0.1)`, and is never greater than 0.1 s.

**Validates: Requirements 3.7**

### Property 2: Ghost physics step

For any ghost with any vertical velocity and any `dt` in `[0, 0.1]`, `integrate` yields a velocity of `min(vy + 1500·dt, 900)` and leaves `x` unchanged. For any previous velocity, `flap` sets the velocity to exactly −450.

**Validates: Requirements 3.1, 3.2, 3.4**

### Property 3: Frame-rate independence

For any flap schedule whose flap times fall on shared frame boundaries of 60 Hz and 144 Hz (multiples of 1/12 s), simulating 3 seconds at 60 Hz and at 144 Hz gives ghost `y` values that differ by at most 1 px.

**Validates: Requirements 3.5**

### Property 4: Rotation mapping

For any vertical velocity `vy`, `rotationDeg(vy)` lies in `[-25, 90]`, equals 0 when `vy = 0`, is negative when `vy < 0`, positive when `vy > 0`, and is non-decreasing in `vy`.

**Validates: Requirements 3.6**

### Property 5: Non-playing worlds are frozen

For any world in state Ready or GameOver and any `dt`, `step` leaves the world deep-equal to a snapshot taken before the call, with no pipes added or removed, no ghost or cloud movement, and an empty event buffer. For any Ready world, the ghost stays at 25% of the width (±1 px) horizontally and 50% of the height (±1 px) vertically.

**Validates: Requirements 3.3, 4.7, 5.5, 9.15**

### Property 6: Input state machine

For any world state and any input time, `handleInput` makes at most one state transition and applies at most one flap. It emits `flap` only when the prior state was Ready or Playing. From GameOver with at least 500 ms elapsed it leaves the world Ready with score 0, no live pipes, the ghost at its start position, no flap event and 3 to 6 clouds with speeds in `[10, 60]`. From GameOver with less than 500 ms elapsed it leaves the world unchanged.

**Validates: Requirements 2.2, 2.3, 2.4, 2.5, 6.3, 8.1, 8.4, 9.17**

### Property 7: Pipe scrolling and removal

For any pool of live pipes and any `dt`, after a Playing step every live pipe that remained has moved left by exactly `120·dt` (±1 px/s tolerance on speed), and no pipe with `x + PIPE_W < 0` remains.

**Validates: Requirements 4.1, 4.6**

### Property 8: Pipe spawn spacing

For any sequence of frame times, each newly spawned pipe appears at `x = WIDTH`, and the horizontal distance between consecutive pipes' left edges is at least 220 px and less than 220 + 12 px.

**Validates: Requirements 4.3**

### Property 9: Gap placement

For any random value in `[0, 1)`, `spawnPipe` produces a gap of exactly 160 px whose top is at least 40 px below the canvas top and whose bottom is at least 40 px above the Ground_Bar top.

**Validates: Requirements 4.4, 4.5**

### Property 10: Collision predicate

For any ghost position and any pipe list, `isCollision` is true if and only if the ghost box overlaps a pipe rectangle by at least 1 px on both axes, or its bottom reaches the ground top, or its top is above 0. The result is a single boolean, so multiple simultaneous conditions yield one game over.

**Validates: Requirements 5.1, 5.2, 5.3, 5.8**

### Property 11: Scoring counts each passed pipe once

For any sequence of Playing steps, the score increases by exactly 1 for each pipe the first time its right edge is behind the ghost, never more than once per pipe, and never for a pipe the ghost had not passed when the collision occurred.

**Validates: Requirements 6.1, 6.2, 6.5**

### Property 12: High score tracks the maximum

For any score and high score, `updateHigh` returns `max(score, high)`, and after any step `high >= score`.

**Validates: Requirements 7.2**

### Property 13: High score parsing

For any string or null, `parseHighScore` returns the integer value when the string is a base-10 integer in `[0, 999999999]` and 0 otherwise (empty, negative, non-numeric, fractional or out of range).

**Validates: Requirements 7.1**

### Property 14: High score storage round trip

For any integer `h` in `[0, 999999999]`, `ScoreStore.save(h)` followed by loading through a new `ScoreStore` on the same storage returns `h`.

**Validates: Requirements 7.4**

### Property 15: Storage failure keeps the in-memory high score

For any sequence of high scores saved to a storage whose reads and writes throw, `save` and `load` never throw, and `get()` returns the most recent saved value.

**Validates: Requirements 7.5, 7.6**

### Property 16: Score display format

For any non-negative integers `score` and `high`, `formatScore` returns exactly `"Score: " + score + " | High: " + high` with decimal digits only and no thousands separators.

**Validates: Requirements 6.4, 9.7, 9.8**

### Property 17: Canvas scaling

For any positive window size, `fitCanvas` returns a size with the same aspect ratio as 480:640 (within rounding) that is no larger than the window in either dimension.

**Validates: Requirements 9.9**

### Property 18: Cloud generation invariants

For any random source, `resetClouds` leaves 3 to 6 live clouds in the cloud set, each with opacity in `[0.4, 0.8]`, speed in `[10, 60]` (below the pipe speed of 120), and vertical extent inside the canvas above the Ground_Bar. At least two clouds have different speeds, and for any two clouds, the wider one has a speed less than or equal to the narrower one's.

**Validates: Requirements 9.2, 9.11, 9.12, 9.13**

### Property 19: Cloud movement and wrap

For any clouds and any `dt` in a Playing step, each cloud moves left by `speed·dt`. Any cloud whose right edge is below 0 is placed with its left edge at `WIDTH` and keeps its speed, width, opacity and vertical position.

**Validates: Requirements 9.14, 9.16**

### Property 20: Pool capacity is never exceeded

For any sequence of `acquire`, `releaseOldest` and `resetPool` operations on a pool of any capacity, `count` stays between 0 and `capacity`, `acquire` returns `null` exactly when `count === capacity` (and does not change the pool), and no operation throws. For any valid config and any sequence of Playing frame times in `[0, physics.maxDt]`, the live pipe count never exceeds `perf.pipePool.capacity` and `spawnPipe` never reports exhaustion.

**Validates: Requirements 4.3, 4.6**

### Property 21: Live pipes are distinct and slots are never replaced

For any sequence of pool operations or world steps and inputs, the live pipes are pairwise distinct objects, each live pipe is one of the slot objects created by `createPipePool`, `count` equals the number of slots with `live = true`, and the set of slot objects is the same as at creation.

**Validates: Requirements 4.3, 4.6, 6.2**

### Property 22: Released pipes are fully reset

For any pipe that was acquired, initialised with any `x`, `gapTop` and `passed` values and then released, the slot has `x = 0`, `gapTop = 0`, `passed = false` and `live = false`. For any slot, a pipe acquired from it and initialised by `spawnPipe` has `x = canvas.width` and `passed = false`, regardless of its earlier use.

**Validates: Requirements 4.2, 6.2**

### Property 23: Pooled simulation matches the reference model

For any seeded random source and any sequence of inputs and frame times, a world that uses the pipe pool has the same state, score, high score, events, and list of live pipes (`x`, `gapTop`, `passed`, in age order) after every step as a reference simulation that stores pipes in a plain array it allocates and discards freely.

**Validates: Requirements 4.1, 4.3, 4.6, 5.1, 6.1, 6.2**

### Property 24: Round reset restores a fresh pooled world

For any world driven through any sequence of steps until GameOver, after a restart input at least 500 ms later, the pipe pool has `count = 0`, every slot is in its released state, and the world is deep-equal (ignoring slot identity) to a world made by `createWorld` with the same high score and an equivalent random source. The cloud set keeps the same cloud objects, has 3 to 6 live clouds, and each has speed in `[10, 60]` and opacity in `[0.4, 0.8]`.

**Validates: Requirements 2.3, 6.3, 9.17**

## Error Handling

| Failure | Handling | Req |
|---|---|---|
| `ghosty.png` fails or times out (5 s) | Loader resolves `null`; renderer draws the white rounded placeholder with two black eyes at the same size and collision box. | 1.4, 1.5, 9.5 |
| `jump.wav` or `game_over.wav` fails to load | Loader resolves `null`; `AudioPlayer` method is a no-op. | 1.6, 5.7, 8.3 |
| `audio.play()` throws or returns a rejected promise | Wrapped in `try/catch` plus `.catch(() => {})`. No dialog, game loop continues. | 8.3 |
| `localStorage` unavailable, read throws | `ScoreStore.load` returns 0 and keeps memory state. | 7.5 |
| `localStorage` write throws | The in-memory high score is already set; error is swallowed. | 7.5, 7.6 |
| Corrupt stored value | `parseHighScore` returns 0. | 7.1 |
| Long frame (tab switch, stall) | `dt` clamped to 0.1 s, `last` reset on visibility change. | 3.7 |
| Duplicate input from one physical action | Only `pointerdown` and non-repeating `keydown` are handled. | 2.5 |
| Invalid override passed to `createConfig` (unknown key, or a value that breaks a rule in "Validation") | `createConfig` throws an `Error` that names the key and the rule. The default `CONFIG` is built at load time and must pass, which a unit test checks. | 4.4, 4.5, 9.2, 9.12 |
| Code attempts to modify `CONFIG` at run time | The deep-frozen object rejects the write (a `TypeError` in strict mode). Run-time state lives in the `World`. | n/a |
| Pipe pool exhausted (`acquire` returns `null`) | `spawnPipe` spawns nothing, increments `pool.exhausted`, returns `false`; `maybeSpawn` retries next frame. No throw, no allocation. Cannot happen with a valid config, because capacity is derived from the spacing. | 4.3 |
| Offscreen surface cannot be created (`OffscreenCanvas` missing, `getContext` returns `null`) | `createSurface` falls back to an unattached `<canvas>`. If that also fails, `Renderer` uses a direct-draw path that paints the same shapes each frame with the same colours and sizes. The game stays playable, only slower. | 9.1, 9.3, 9.6 |
| Pixel ratio changes (monitor change, browser zoom) | `resizePending` is set; at the next frame the backing store and sprites are rebuilt once. | 9.9 |
| Frame takes longer than the budget | No frames are dropped or skipped. `dt` is clamped to 100 ms and the dev counter records a slow frame. | 3.7 |
| Dev stats enabled but `performance.now` missing | `FrameStats` is not created and the game runs without the overlay. | n/a |
| Unexpected exception in a frame | `rAF` callback is wrapped in `try/catch` that logs to the console and schedules the next frame. No `alert` is ever used. | 1.4 |

## Testing Strategy

**Property-based testing applies** to the pure core (physics, pipes, clouds, collision, score helpers, world transitions, view scaling, storage with injected fake storage). It does not apply to rendering, asset loading, audio and the browser wiring, which are covered with example-based and smoke tests.

**Tooling**

- Test runner: Node's built-in `node --test` (or Vitest), run with `node --test tests/` so there is no build step for the game itself. Tests are developer tooling only and are not needed to play the game.
- Property-based library: [fast-check](https://github.com/dubzzz/fast-check). Properties are not implemented from scratch.
- Each logic file exports through `module.exports` when available, so tests `require` the same files the browser loads.

**Property tests**

- One property-based test per Correctness Property above (24 tests), each with a minimum of 100 iterations (`fc.assert(..., { numRuns: 100 })` or higher).
- Each test carries a comment tag in the format `Feature: flappy-kiro, Property {number}: {property_text}`.
- Generators: floats for `dt` and `vy`, arbitrary strings plus integer-like strings for the parser, arbitrary rectangles and ghost positions for collision (checked against a brute-force pixel-overlap oracle), and seeded `rng` functions for spawning and clouds.
- Properties 20 to 22 generate random operation sequences (`acquire`, `releaseOldest`, `resetPool`, with random field values) with `fc.array(fc.constantFrom(...))`, and random pool capacities from 1 up. Property 23 runs the same seeded `rng`, inputs and `dt` values through the pooled world and a small allocating reference implementation kept in the test file, and compares them after every step. Property 24 drives a random run to GameOver and compares the reset world with `createWorld`.
- Property 3 compares two simulations of the same flap schedule at 60 Hz and 144 Hz.
- Every property test receives its config from the test, not from a global. The default is `FlappyKiro.CONFIG`. Tests that vary parameters call `createConfig(overrides)` (for example a different `pipes.spacing`, `physics.maxDt` or `score.highMax`) and pass the result to the function under test. Generators derive their ranges from that same `cfg`, so a test never repeats a literal such as 160 or 0.1.

**Config tests**

- Default `CONFIG` passes `createConfig` validation and is deep-frozen: assigning to a top-level, nested and array member throws in strict mode.
- Derived values: `canvas.groundTop === height - groundHeight`, `ghost.startX === round(width * startXRatio)` (120), `ghost.startY === round(height * startYRatio)` (320), `canvas.aspect === width / height`.
- Defaults match the requirements: gravity 1500, flap −450, max fall 900, max dt 0.1, pipe speed 120, spacing 220, gap 160, restart lock 500, load timeout 5000, high max 999999999.
- Each validation rule rejects a violating override with an error naming the key, and `createConfig` rejects unknown keys.
- `createConfig({})` and the default `CONFIG` are deeply equal, and an override does not mutate the defaults or a previously built config.
- Static check (a Node test that scans `src/*.js` except `config.js`): no numeric literal other than 0, 1, 2 and `Math.PI`-based expressions, no colour string (`#` followed by hex digits), and no `"assets/"` or `"flappyKiro"` string appears outside `config.js`. The check keeps the "no magic numbers" rule enforceable.

**Unit and example tests**

- Asset requests: the loader is called with the three `assets/` paths (Req 1.3).
- Loader failures and timeouts resolve to `null` without throwing (Req 1.4, 1.5, 1.6).
- First pipe is created at `x = WIDTH` on Ready → Playing (Req 4.2).
- `gameOver` event is emitted once on the transition. A mock `AudioPlayer` receives exactly one `playGameOver` call, and `save` is called before `draw` (Req 5.4, 7.3).
- `AudioPlayer` resets `currentTime` to 0 before `play()`, and survives a rejected promise and a synchronous throw (Req 8.1 to 8.3).
- Renderer with a recording mock context: draw order is background, clouds, pipes, ghost, ground; fill colours are green with darker caps and slate-blue ground; the Ready prompt and "Game Over" text are drawn; the placeholder is drawn when the sprite is `null` (Req 2.1, 5.6, 9.1, 9.3, 9.4, 9.6, 9.10).

**Performance and pooling tests (example-based)**

- Perf config: defaults are `targetFps` 60, `frameBudgetMs` about 16.667, pipe pool capacity 5, cloud pool capacity 6, event capacity 4. Capacity is at least `floor((canvas.width + pipes.width) / pipes.spacing) + 1` for several valid `createConfig` overrides, and a config with `margin` 0, a `targetFps` outside `[30, 240]` or a `cloudPool.capacity` below `clouds.countMax` is rejected.
- Pool exhaustion: with a pool of capacity 1 forced by test code, a second `spawnPipe` returns `false`, increments `exhausted`, spawns nothing and does not throw. After a release the next call spawns.
- No steady-state allocation, structural check: run 10,000 `step` calls through several rounds and assert that `world`, `world.pipes.items`, `world.clouds.items`, `world.events.items`, `world.ghost` and `world.box` keep the same identity, and that every pipe seen in the pool is one of the original slot objects.
- No steady-state allocation, static check: a Node test scans the source of every function marked `// @hot` and fails on `new`, array or object literals, spread, `.map`, `.filter`, `.slice`, `.concat`, `Array.from`, arrow functions, `bind` and template literals.
- No steady-state allocation, heap check (best effort): when Node runs with `--expose-gc`, force a collection, run 100,000 `step` calls on a Playing world, force another collection and assert the heap growth stays under a small fixed margin. The test is skipped when `gc` is not exposed.
- Sprite cache with a recording mock context and a mock `createSurface`: `build` makes one surface per sprite and renders each once; 1,000 calls to `draw` create no new surface and set no `fillStyle`, `font`, `globalAlpha`, shadow or gradient; the score layer is re-rendered only when score or high changes (a run of frames with unchanged values re-renders it zero times); the cloud sprites are re-rendered only on reset.
- Draw batching with the recording mock: all pipe bodies are blitted before all caps, clouds are blitted before pipes and the Ghost, and `setTransform` is called exactly twice per frame (Ghost rotation and restore).
- Pixel snapping: with `snapToPixels` on, every `drawImage` destination coordinate is an integer, and the world's float positions are unchanged after `draw`.
- Resize: many `resize` events within one frame cause one `fitCanvas` call at the next frame; the backing store and sprites are rebuilt only when `pixelRatioFor` returns a new value.
- `FrameStats`: for a known list of intervals, average FPS equals `1000 / mean` over the last `windowFrames` entries, the worst frame time is the maximum, and the slow frame count matches the threshold `frameBudgetMs × slowFrameFactor`. With `devStats.enabled` false, `main.js` makes no `performance.now()` calls and draws no overlay.

**Frame-rate measurement (manual or Playwright)**

- Open `index.html` with `devStats.enabled` set to true and play or script a 60-second run on a 60 Hz display. Check average FPS of at least 58, no slow frames, `pool.exhausted` equal to 0 and no growth of the JavaScript heap in the browser's performance profile after the first round. Repeat on a 144 Hz display and check that Ghost trajectories for the same flap schedule match (Property 3). These runs depend on hardware, so they are not gating unit tests.

**Smoke tests**

- Open `index.html` via `file://` in Chromium (for example with Playwright) and check that the canvas renders in the Ready state within 2 seconds with no console errors (Req 1.1, 1.2). Cross-browser checks on Chrome, Firefox, Edge and Safari are manual.
