# Design Document: Language, Menu and Coins

## Overview

This feature extends the finished Flappy Kiro game (`.kiro/specs/flappy-kiro/`) with five languages, a canvas-drawn main menu, an Instructions screen, and collectible coins. The architecture, file layout and conventions of the base game stay the same: classic `<script>` files that are IIFEs on the `FlappyKiro` namespace and also set `module.exports`, a pure core that takes `cfg` as its first argument, a browser shell for side effects, pre-rendered sprites blitted by the Renderer, and every constant and player-visible string in `src/config.js`.

Research findings that shape the design:

- **Text in a canvas uses system fonts and per-glyph fallback.** `ctx.font` takes a normal CSS font stack. Glyphs missing from the first family fall through the list, so each language gets a stack that ends in a family covering its script (Myanmar, CJK, Thai, Devanagari). No web font is downloaded, which keeps Req 11.5 (no network request for fonts). ([MDN: CanvasRenderingContext2D.font](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/font))
- **`measureText` gives the width of text in the current font** and accounts for shaping of complex scripts (Devanagari, Thai, Burmese). Layout (button labels, wrapped instruction lines, the split score display) therefore measures with the real context at sprite-build time and never at draw time. ([MDN: measureText](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/measureText))
- **Thai and Chinese have no spaces between words.** Wrapping on spaces alone fails for them. `Intl.Segmenter` with word granularity splits Thai and Chinese into words and gives grapheme clusters as a fallback, so combining marks are never separated from their base. When `Intl.Segmenter` is missing, the wrapper breaks on whitespace and then on grapheme-safe code point boundaries (never before a combining mark). ([MDN: Intl.Segmenter](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/Segmenter))
- **`navigator.languages`** is the ordered list of the user's preferred languages. The first entry whose primary subtag matches a supported code wins (Req 2.4). The list can be missing or empty, which falls back to English. ([MDN: Navigator.languages](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/languages))
- **Pointer coordinates must be mapped through the canvas's displayed size.** `getBoundingClientRect()` returns the current CSS box of the canvas, so reading it on every press means a window resize can never leave a stale scale (Req 10.10). ([MDN: getBoundingClientRect](https://developer.mozilla.org/en-US/docs/Web/API/Element/getBoundingClientRect))
- **The existing code base already solves the hard parts**: fixed-capacity pools and `// @hot` allocation rules (pool.js, pipes.js), cached text layers re-rendered only when their inputs change (`SpriteCache.scoreLayer`), an injectable storage provider with an in-memory fallback (`ScoreStore`), and an event buffer that maps world transitions to side effects in `main.js`. This design reuses each of these patterns instead of inventing new ones.

### Design decisions

| Decision | Rationale |
|---|---|
| Menu and Instructions are **shell UI state** (`ui.screen`), not world states. The world keeps `Ready`, `Playing`, `GameOver`. | `step` and `handleInput` and every existing world test and property (p01 to p24) stay valid. Menu freezing (Req 3.11) falls out of the shell not calling `step` outside the Round screen. |
| `Game_State` in the requirements is a derived view: `gameState(ui, world)` returns `ui.screen` for Menu and Instructions, otherwise `world.state`. | One definition of "current state" for rendering and input routing. |
| Input routing is a pure module, `src/ui.js`, with `hit`, `press` and `key` functions returning at most one action string. | At most one transition and one flap per input (Req 10.5) holds by construction, and routing is testable in Node without a DOM. |
| All button, selector and list rectangles are **derived in `createConfig`** (`cfg.ui.layout`) and frozen. | Config rule 5 (derived values live in config). Hit tests and drawing read the same rectangles, so a hit area always coincides with the drawn button (Req 10.10). Validation can check sizes, gaps and bounds (Req 3.4, 1.2). |
| Coins live in their own fixed-capacity pool on the world (`world.coins`) and spawn from a **separate random stream** (`coinRng`), passed as an optional last argument. | Req 7.5. The gap positions come from `rng`, which coin spawning never touches. Without `coinRng`, no coins spawn, so existing callers and tests are unchanged. |
| Coins are collected **before** the pipe, ground and ceiling test in `step`, and do not feed back into any state the collision test reads. | Req 7.4 (collect on the collision frame, GameOver once) and Req 7.5 (identical Ghost, Score and GameOver frame). |
| Existing `cfg.texts` stays as the Burmese source of the five legacy strings. New strings live in `cfg.i18n.translations`. A derived `cfg.i18n.table` merges them per language. | Req 11.8 (Burmese strings identical) with no duplicated text. `formatScore(cfg, score, high)` and its tests stay valid. |
| Language-dependent sprites are rebuilt when the language changes. Dynamic text layers (score, menu stats, game over stats) are re-rendered only when their integer inputs change. | No per-frame allocation or string building. The rebuild happens once per language switch, outside `// @hot` code. |
| `createConfig` requires a complete table only for `en` (the fallback) and for `my` (legacy). Other languages may have empty values, which fall back to English at run time. A unit test requires all five languages to be complete in the default config. | Req 1.9 (complete tables) and Req 1.10 (fallback) are both testable. A config that lacks an English value is rejected (Req 11.3). |
| Optional new `createGame` dependencies default to "legacy mode" (screen `Round`, no coins). | Existing `main.test.js` keeps working. Only the test that asserts the initial state on load changes (Req 11.1). |

## Architecture

```mermaid
flowchart LR
    subgraph Browser_Shell [Browser shell: side effects]
        Main[main.js: loop, input routing, wiring]
        Store[ScoreStore, CoinStore, LanguageStore: storage.js]
        Render[Renderer]
        Sprites[SpriteCache]
        Audio[AudioPlayer]
    end
    subgraph Pure_Core [Pure core: no DOM]
        Config[config.js: constants, texts, layout]
        I18n[i18n.js: text, fontFor, chooseLanguage]
        Fit[textfit.js: fitFontSize, wrapText, layoutScoreBar]
        UI[ui.js: createUi, gameState, hit, press, key]
        World[world.js: createWorld, resetWorld, step, handleInput]
        Coins[coins.js: coin pool, spawn, scroll, cull, collect]
        Pipes[pipes.js]
        Coll[collision.js]
        Score[score.js: parse, format, display numbers]
        View[view.js: fitCanvas, toLogical]
    end
    Main --> UI
    Main --> World
    Main --> Store
    Main --> Render
    Main --> View
    Main --> Audio
    World --> Coins
    World --> Pipes
    World --> Coll
    UI --> Config
    Render --> Sprites
    Sprites --> I18n
    Sprites --> Fit
    Store --> Score
    Store --> I18n
```

Files. New files are marked with `+`, changed files with `*`. Script order in `index.html`:

```
src/config.js     *  adds coins, i18n, ui sections, derived layout, validation
src/physics.js
src/pool.js
src/coins.js      +  coin pool and per-frame coin functions
src/pipes.js      *  maybeSpawn returns a boolean
src/clouds.js
src/collision.js
src/score.js      *  adds displayNumber, parseCoinTotal, scoreItems
src/i18n.js       +  text lookup with fallback, fontFor, chooseLanguage
src/textfit.js    +  fitFontSize, wrapText, layoutScoreBar (measure callback, no DOM)
src/ui.js         +  UI state, hit testing, press and key routing
src/world.js      *  coin pool, coin counters, coin step, extended reset
src/view.js       *  adds toLogical
src/storage.js    *  adds CoinStore and LanguageStore
src/audio.js
src/assets.js
src/perf.js
src/sprites.js    *  language-dependent and UI sprites, coin sprite, dynamic layers
src/renderer.js   *  draws coins and the screens
src/main.js       *  new input routing, quit, language switch, coin persistence
```

### Screens and states

`ui.screen` is `"Menu"`, `"Instructions"` or `"Round"`. While the screen is `Round`, the world state machine of the base game runs unchanged.

```mermaid
stateDiagram-v2
    [*] --> Menu
    Menu --> Instructions: Instructions button
    Instructions --> Menu: Back button or Escape
    Menu --> Ready: Play button (world reset)
    Ready --> Playing: input (base game)
    Playing --> GameOver: collision (base game)
    GameOver --> Ready: input after 500 ms (base game)
    Ready --> Menu: Quit button or Escape
    Playing --> Menu: Escape (save high score and coins first)
    GameOver --> Menu: Quit button or Escape
    Menu --> Menu: Quit button (goodbye message)
```

`Ready`, `Playing` and `GameOver` are the world states. `Menu` and `Instructions` are `ui.screen` values. The world is reset (`resetWorld`) on every entry into Menu and on Play, so a Menu always shows a fresh world: Score 0, no pipes, no coins, Ghost at its start.

### Input sequence (pointer press)

```mermaid
sequenceDiagram
    participant DOM as pointerdown
    participant Main
    participant View as view.toLogical
    participant UI as ui.press
    participant World
    DOM->>Main: clientX, clientY, timeStamp
    Main->>Main: apply pending resize
    Main->>View: rect, client point -> logical point
    Main->>UI: press(cfg, ui, gameState, x, y, now)
    UI-->>Main: one action: none, pass, play, quitRound, language
    alt pass
        Main->>World: handleInput (flap, start, restart)
    else play or quitRound
        Main->>World: resetWorld (and saves when quitting from Playing)
    else language
        Main->>Main: LanguageStore.select, SpriteCache.setLanguage
    end
```

## Components and Interfaces

### Config additions (`config.js`)

New sections follow the existing rules: unit comments, requirement traces, validation in `createConfig`, deep freeze. The existing `texts` and `fonts` sections are kept.

```js
coins: {                                   // Req 6, 7, 8, 9.1
  spawnChance: 0.35,                       // probability per Pipe_Pair, finite, 0..1   (Req 6.1, 6.10)
  radius: 10,                              // px, drawn diameter is 2 * radius          (Req 9.1)
  edgePadding: 4,                          // px between coin edge and Gap edge         (Req 6.1)
  poolCapacity: null,                      // derived when null: perf.pipePool.capacity (Req 6.6, 6.9)
  totalMax: 999999999,                     // Coin_Total ceiling                        (Req 8.5)
  outlineWidth: 2,                         // px, darker gold outline
  storageKey: "flappyKiro.coins"           // (Req 8.1)
},
i18n: {                                    // Req 1, 2
  languages: ["my", "en", "zh", "th", "hi"],  // first entry is the default for Renderer and SpriteCache callers
  fallback: "en",                          // language used for missing strings and when nothing else matches (Req 1.10, 2.5)
  storageKey: "flappyKiro.language",       // (Req 2.1)
  nativeNames: { my: "မြန်မာ", en: "English", zh: "中文", th: "ไทย", hi: "हिन्दी" },
  families: {                              // font-family stacks, each ends with a script fallback (Req 1.11)
    my: "'Myanmar Text', 'Noto Sans Myanmar', Padauk, sans-serif",
    en: "'Segoe UI', Arial, sans-serif",
    zh: "'Microsoft YaHei', 'PingFang SC', 'Noto Sans SC', 'Noto Sans CJK SC', sans-serif",
    th: "'Leelawadee UI', 'Noto Sans Thai', Tahoma, sans-serif",
    hi: "'Nirmala UI', 'Noto Sans Devanagari', Mangal, sans-serif"
  },
  scriptFamilies: { my: "Myanmar", zh: "CJK", th: "Thai", hi: "Devanagari" },  // names checked by validation
  fontRoles: {                             // weight and size per role; fontFor builds `${weight} ${size}px ${family}`
    score: { weight: "bold", size: 20 },  overlayTitle: { weight: "bold", size: 40 },
    overlayPrompt: { weight: "", size: 18 }, button: { weight: "bold", size: 20 },
    heading: { weight: "bold", size: 28 },   body: { weight: "", size: 16 },
    selector: { weight: "", size: 16 }
  },
  translations: { my: { /* new Burmese strings */ }, en: { /* all keys */ }, zh: {}, th: {}, hi: {} },
  table: {}                                // derived: per language, my = texts + translations.my
},
ui: {                                      // Req 1.2, 3.2 to 3.5, 4.3, 5, 10.6
  button: { width: 200, height: 48, gap: 16, radius: 10, paddingX: 16, borderWidth: 2, focusWidth: 3 },
  selector: { x: 8, y: 8, width: 120, height: 36, rowHeight: 36 },
  quitRound: { width: 96, height: 44, margin: 8 },   // bottom right, above the Ground_Bar (Req 4.3)
  margin: 16,                              // px, text margin on the left and right canvas edges (Req 5.3)
  lineGap: 6,                              // px between wrapped rows
  titleTop: 48,                            // px, top of the Instructions title
  goodbyeMs: 2000,                         // (Req 3.8)
  minTouch: 44, minGap: 8,                 // lower bounds checked by validation (Req 3.4)
  fit: { stepPx: 1, minFontPx: 10 },       // font shrink step and floor for fitFontSize
  layout: {}                               // derived, see below
},
colors: { /* added */ coinFill: "#ffd23f", coinOutline: "#c79100", buttonFill: "#2f3e55", buttonBorder: "#ffffff",
          buttonText: "#ffffff", buttonFocus: "#ffd23f", selectorFill: "#2f3e55", selectorText: "#ffffff",
          listFill: "#1f2a3b", listMark: "#ffd23f", panel: "#00000066", goodbyeText: "#ffffff" }
```

Translation keys (every key must exist in `en`). The five legacy keys keep their meaning. Labels that contain a separator (`highLabel`, `coinLabel`) keep it, so the single-line score text is `scoreLabel + score + highLabel + high + coinLabel + coins`. The split layout strips a leading `|` and spaces from a label.

| Key | Used for |
|---|---|
| `readyPrompt`, `gameOverTitle`, `restartPrompt`, `scoreLabel`, `highLabel` | existing strings (Burmese values unchanged, Req 11.8) |
| `coinLabel` | Score_Display coin count and the GameOver round coins |
| `coinTotalLabel` | Menu and GameOver Coin_Total |
| `menuPlay`, `menuInstructions`, `menuQuit` | Menu_Button labels. `menuQuit` also labels the in-round Quit button |
| `goodbye` | Quit message on the Menu |
| `instructionsTitle`, `instructionsBack` | Instructions screen |
| `instrFlap`, `instrScore`, `instrCrash`, `instrCoins`, `instrMenu` | exactly five instruction lines (Req 5.2) |

**Derived layout (`cfg.ui.layout`).** `derive()` fills, and `validate()` checks:

```js
layout: {
  rects: { play, instructions, quit,       // vertical stack, centred at width/2, group centred at height/2
           back,                           // bottom centre, above the Ground_Bar
           quitRound,                      // bottom right, above the Ground_Bar
           selector,                       // top left
           lang0, lang1, lang2, lang3, lang4 },   // list rows below the selector, one per language
  order: { Menu: ["play","instructions","quit","selector"],        // bottom to top = draw order
           Instructions: ["back","selector"],
           Ready: ["quitRound"], GameOver: ["quitRound"], Playing: [] },
  listOrder: ["lang0","lang1","lang2","lang3","lang4"]
}
```

Each rect is `{ x, y, w, h }` in logical pixels. The Menu stack is `top = height / 2 - (3 * h + 2 * gap) / 2`, `x = (width - w) / 2`. Validation rules added:

- `coins.spawnChance` is a finite number in `[0, 1]`, otherwise the error message names `coins.spawnChance` (Req 6.10). `radius > 0`, `edgePadding >= 0`, `2 * (radius + edgePadding) <= pipes.gapHeight`, `poolCapacity` an integer `>= 1`, `totalMax` a positive safe integer, `storageKey` a non-empty string.
- `i18n.languages` holds exactly five distinct non-empty strings. `fallback` is one of them. `nativeNames`, `families` and `translations` have an entry for each code. `storageKey` is a non-empty string and differs from `score.storageKey` and `coins.storageKey` (Req 11.9). `scriptFamilies[code]`, when present, is a substring of `families[code]` case-insensitively matching one of the stacks' fallback names. The default config's `families` lists name Myanmar, CJK-capable, Thai and Devanagari-capable fonts, and a unit test checks the named families.
- `translations.en` and `translations.my` (merged with `texts`) have a non-empty value for every key above. Other languages may have empty or missing values.
- `ui.button.width >= minTouch`, `height >= minTouch`, `gap >= minGap` (Req 3.4). Every rect, including the selector and the open list, lies fully inside the canvas (Req 1.2). `quitRound` lies fully above `groundTop` and inside the canvas (Req 4.3). The Menu stack's centre is within 5% of the canvas height of `height / 2` (Req 3.2). Stack buttons do not overlap each other.
- The new `colors` entries are `#` colour strings. No new constant may be non-finite or of the wrong type (Req 11.3, already enforced by `merge` and the finite-number walk).

### i18n (`i18n.js`, pure)

```js
text(cfg, lang, key) -> string
   // cfg.i18n.table[lang][key] when a non-empty string, otherwise the fallback language value (Req 1.10)
fontFor(cfg, lang, role, sizePx) -> string
   // `${weight} ${size}px ${families[lang]}`, size defaults to the role size. Setup-time only.
nativeName(cfg, lang) -> string
isLanguage(cfg, code) -> boolean         // exactly one of the five codes, case-sensitive, no whitespace (Req 2.3)
chooseLanguage(cfg, stored, browserList) -> code
   // 1. stored valid -> stored
   // 2. else first browserList entry whose primary subtag (before "-", lowercased) is a code
   // 3. else cfg.i18n.fallback. browserList may be null, empty or contain non-strings.
```

`fontFor(cfg, "my", "score")` equals the legacy `cfg.fonts.score`, which a unit test asserts, so Burmese rendering does not change.

### Text layout (`textfit.js`, pure)

All functions take a `measure(text, sizePx) -> width` callback instead of a canvas, so Node tests can use a fake measure. They run at sprite-build time and may allocate.

```js
fitFontSize(cfg, measure, text, maxWidth, sizePx) -> number
   // largest size <= sizePx (reduced by cfg.ui.fit.stepPx) whose width <= maxWidth; floors at minFontPx
wrapText(cfg, measure, text, maxWidth, sizePx, lang) -> string[]
   // greedy rows: break at word boundaries from Intl.Segmenter (when available) or whitespace, and at
   // grapheme boundaries inside a word wider than maxWidth. Rows are never empty and never start with a
   // combining mark. Joining the rows reproduces the text apart from whitespace at break points.
layoutInstructions(cfg, measure, lang, lines, availableTop, availableBottom) -> { title, rows[], sizePx }
   // rows are placed top to bottom with cursor += rowHeight + lineGap, so they cannot overlap.
   // If the rows do not fit between availableTop and availableBottom, the body size is reduced and wrapped again.
layoutScoreBar(cfg, measure, lang, score, high, coins) -> { blocks: [{ lines[], x, align, sizePx }] }
   // one centred block when the single line fits in canvas.width - 2 * margin,
   // otherwise a left block (score, high) and a right block (coins), each fitted to half the width.
```

### UI state and routing (`ui.js`, pure)

```js
createUi(cfg, lang) -> Ui       // setup only: { screen: "Menu", lang, listOpen: false, focus: -1,
                                //   goodbyeUntil: 0, hitIndex: 0 }
gameState(ui, worldState) -> "Menu"|"Instructions"|"Ready"|"Playing"|"GameOver"
hit(cfg, ui, state, x, y) -> id|null    // topmost visible control containing the point; list rows first when open
press(cfg, ui, state, x, y, nowMs) -> action
key(cfg, ui, state, code, nowMs) -> action
selectLanguage(cfg, ui, code) -> void   // sets ui.lang and closes the list; touches nothing else
toMenu(ui), toRound(ui)                 // screen changes that also clear focus, list and goodbye
```

`action` is one of: `"none"` (handled or ignored), `"pass"` (let the world handle it, Round only), `"play"` (Menu to Round, shell resets the world), `"quitRound"` (shell saves and resets the world, then `toMenu`), `"language"` (`ui.lang` changed, shell persists and rebuilds sprites).

Rules, in order, for `press`:

1. In `Ready`, `Playing` or `GameOver`, the language selector does not exist. If the point is inside `quitRound` (state `Ready` or `GameOver` only), return `"quitRound"`. Otherwise return `"pass"`.
2. In `Menu` or `Instructions` with the list open: a point inside a row selects that language (`"language"`, list closes, no button is activated, Req 10.9). A point inside the selector closes the list and keeps the language (Req 1.7). Any other point closes the list and returns `"none"` (Req 10.8).
3. With the list closed: take the topmost control from `layout.order[state]` (last containing the point wins, Req 3.12, 10.3). `selector` opens the list. `play` returns `"play"`. `instructions` sets `screen = "Instructions"`. `quit` sets `goodbyeUntil = nowMs + goodbyeMs`. `back` calls `toMenu`. All return `"none"` except `play` and the `selector` language outcome.
4. A point outside every control returns `"none"` and changes nothing (Req 3.9, 5.8).

`key` handles `Space` (`"pass"` in Round, `"none"` elsewhere), `Escape` (`"quitRound"` in Round, `toMenu` in Instructions, otherwise `"none"`), and, in Menu or Instructions, `ArrowUp`, `ArrowDown` (focus moves over the visible Menu_Buttons, `-1` means none, wraps with `(i + n - 1) % n` and `(i + 1) % n`) and `Enter` (activates the focused button through the same code as a press, once). `Menu_Buttons` are `play, instructions, quit` in Menu and `back` in Instructions.

### Coins (`coins.js`, pure core)

```js
createCoinPool(cfg) -> { items: [{x, y, live}], capacity, active, exhausted }   // setup only
resetCoins(pool) -> void                      // release every coin
spawnForPipe(cfg, pool, pipe, coinRng) -> boolean
scroll(cfg, pool, dt) -> void
cull(cfg, pool) -> void
collect(cfg, pool, box) -> number             // removes overlapped coins, returns how many
```

All except `createCoinPool` are `// @hot` and allocate nothing. Coins can be collected from the middle, so the pool is a flat array with `live` flags, scanned with an index loop (capacity is about 5). It is not a ring.

- `spawnForPipe`: first draw `u = coinRng()`. If `u >= cfg.coins.spawnChance`, return false. Otherwise take the first non-live slot (none: `exhausted += 1`, return false, Req 6.7), set `x = pipe.x + pipes.width / 2`, and `y = lo + coinRng() * (hi - lo)` with `lo = gapTop + radius + edgePadding` and `hi = gapTop + gapHeight - radius - edgePadding` (Req 6.1). One call per pipe creation gives at most one coin per pair (Req 6.5).
- `scroll`: `x -= pipes.speed * dt` for live coins. The caller passes the clamped `dt` used for the Ghost (Req 6.2).
- `cull`: release a coin when `x + radius < 0` (Req 6.3). Release resets `x`, `y` and `live`.
- `collect`: for each live coin, `overlapX = min(box.r, x + r) - max(box.l, x - r)` and `overlapY = min(box.b, y + r) - max(box.t, y - r)`. When both are `>= 1`, release it and count it (Req 7.1, 7.3). A released coin cannot be counted again (Req 7.2).

### World changes (`world.js`)

```js
createWorld(cfg, rng, highScore, coinTotal = 0) -> World   // adds coins, coinCount: 0, coinTotal
resetWorld(cfg, world, rng)        // also resetCoins and coinCount = 0, coinTotal unchanged (Req 6.8, 7.6)
handleInput(cfg, world, nowMs, rng, coinRng)   // coinRng optional; Ready -> Playing also spawns the first pipe's coin
step(cfg, world, dtSeconds, nowMs, rng, coinRng)   // coinRng optional
```

`step` order inside Playing, with the new parts marked `+`:

1. clamp `dt`, integrate the Ghost, scroll and cull pipes, `maybeSpawn` pipes (now returns whether it spawned).
2. `+` if a pipe was spawned and `coinRng` is given, `spawnForPipe(newest pipe, coinRng)`.
3. `+` scroll and cull coins with the same `dt`.
4. update clouds, score passed pipes, update the high score (unchanged).
5. `+` fill `world.box` with `ghostBox`, `n = collect(...)`, `coinCount += n`, `coinTotal = min(coinTotal + n, coins.totalMax)`.
6. test `isCollision` and set GameOver once (unchanged, runs after coins are collected, Req 7.4).

Nothing in steps 2, 3 and 5 writes a field read by steps 1, 4 or 6, and the separate pool plus `coinRng` stream mean `rng` draws are identical with and without coins (Req 7.5). Outside Playing, `step` returns early, so coins, `coinCount` and `coinTotal` are frozen (Req 6.4, 7.7).

### Score helpers (`score.js`)

```js
displayNumber(v) -> string             // String(v) for a non-negative safe integer, otherwise "0" (Req 9.7, 9.8)
parseCoinTotal(cfg, str|null) -> int   // same canonical rule as parseHighScore, bound cfg.coins.totalMax (Req 8.1, 8.2)
formatScore(cfg, score, high)          // unchanged, Burmese legacy
```

### View (`view.js`)

```js
toLogical(cfg, rect, clientX, clientY, out) -> out
   // out.x = (clientX - rect.left) / (rect.width / cfg.canvas.width), same for y
```

`rect` comes from `canvas.getBoundingClientRect()` on every press, so the ratio of displayed CSS size to logical size is always current. `main.js` applies a pending resize before reading the rect (Req 10.1, 10.10). `out` is a scratch point owned by `main.js`.

### Storage (`storage.js`)

```js
new CoinStore(cfg, provider)       // load() -> int, save(total) -> void, get() -> int
new LanguageStore(cfg, provider)   // load(browserList) -> code, select(code) -> void, get() -> code
```

- `CoinStore.load`: `parseCoinTotal(getItem(cfg.coins.storageKey))`. A throw leaves the in-memory total 0. Invalid stored values are never rewritten at load (Req 8.2, 8.7).
- `CoinStore.save`: memory is set first, clamped to `[0, totalMax]`, then `setItem(String(total))` in a `try/catch` (Req 8.3, 8.7).
- `LanguageStore.load`: reads `cfg.i18n.storageKey`, calls `chooseLanguage(cfg, stored, browserList)`, and keeps the result in memory. It never writes (Req 2.8).
- `LanguageStore.select`: ignores codes that are not one of the five, sets memory, then `setItem(code)` in a `try/catch` (Req 2.1, 2.7). `get()` returns the in-memory code, so the round trip `select(c); load()` returns `c` when storage works (Req 2.6).

### Sprite cache (`sprites.js`)

New constructor argument: `SpriteCache(cfg, createSurface, pixelRatio, lang)`. `lang` defaults to `cfg.i18n.languages[0]` (Burmese), so existing sprite tests see unchanged text.

```js
setLanguage(lang) -> void       // rebuilds every language-dependent sprite, resets dynamic layer keys
sprites.coin                    // one gold circle with outline, diameter 2 * radius, built once per pixel ratio
sprites.buttons[id] = { normal, focused }   // play, instructions, quit, back, quitRound
sprites.selector                // current native name in a box
sprites.langList                // five rows, native names in their own fonts, current row marked
sprites.instructions            // title plus wrapped rows over a panel
sprites.goodbye                 // message, centred
dynamic layers (re-rendered in place when their integer keys change):
scoreLayer(score, high, coins)        // Ground_Bar, Score_Display (Req 9.2 to 9.4)
menuLayer(high, coinTotal)            // Ground_Bar with High_Score and Coin_Total (Req 9.6)
gameOverLayer(coinCount, coinTotal)   // panel with round coins and total (Req 9.5)
```

Language switch invalidation:

- `setLanguage` re-renders `readyOverlay`, `gameOverOverlay`, all `buttons`, `selector`, `langList`, `instructions` and `goodbye` with `text(cfg, lang, key)` and `fontFor(cfg, lang, role)`. Language-independent sprites (background, pipes, ghost, coin, clouds, ground) are untouched.
- The three dynamic layers are marked stale by setting their last-key fields to `null`. The next `draw` call re-renders each one once, because `scoreLayer` compares integers (`score !== this._lastScore ...`) and only then builds text. Per frame there is only integer comparison, so the draw path allocates nothing.
- Every text sprite is fitted at build time. Button labels use `fitFontSize` against `button.width - 2 * paddingX`. Overlay prompts use `fitFontSize` against `canvas.width - 2 * margin`. Instructions use `layoutInstructions`. All measurement uses the sprite's own context `measureText`, wrapped as the `measure` callback.
- The sprite for the Native_Name of each language always uses that language's own `fontFor` (Req 1.8).
- A rejected alternative: caching all five languages' surfaces at once. It costs five times the memory for a rare event, so the cache rebuilds on demand.

### Renderer (`renderer.js`)

`draw(world, ui, nowMs)`. When `ui` is omitted the renderer behaves as the base game (screen Round), so existing renderer tests hold.

Back to front:

1. background, clouds, pipe bodies, pipe caps (unchanged).
2. **Coins**: one blit of `sprites.coin` per live coin at `px(x - r), px(y - r)` (Req 9.1). In front of pipes and clouds, behind the Ghost.
3. Ghost (unchanged).
4. Ground area: Ready, Playing, GameOver draw `scoreLayer(score, high, coinCount)`. Menu draws `menuLayer`. Instructions draws the plain ground sprite.
5. Screen content:
   - Menu: three buttons (`focused` variant for the focused one), then the selector, then the list when open, then the goodbye message while `nowMs < goodbyeUntil`.
   - Instructions: `instructions` sprite, Back button, selector, list when open.
   - Ready: `readyOverlay`, Quit button. GameOver: `gameOverOverlay`, `gameOverLayer`, Quit button. Playing: nothing extra.

The direct-draw fallback (no offscreen surface) gets the coins and the same screens drawn with plain canvas calls, using the same layout rectangles. It is slow and not a hot path.

### Main (`main.js`)

New optional `createGame` dependencies: `ui`, `uiApi {press, key, toMenu, toRound, selectLanguage}`, `coinStore`, `langStore`, `coinRng`, `toLogical`. Without `ui`, the game runs in legacy mode (always Round, no coins).

- `press(clientRect, clientX, clientY, nowMs)`: apply a pending resize, `toLogical`, `uiApi.press`, then `apply(action, nowMs)`.
- `keydown(code, repeat, nowMs)`: ignores `repeat`, calls `uiApi.key`, then `apply`. `Space` and `Enter` and the arrows call `preventDefault`.
- `apply(action)`:
  - `"pass"`: `worldApi.handleInput(cfg, world, nowMs, rng, coinRng)` then `handleEvents()`. This is the existing `input`.
  - `"play"`: `resetWorld`, clear events, `cache.setClouds`, `uiApi.toRound`. The world is `Ready`.
  - `"quitRound"`: `quit()` below.
  - `"language"`: `langStore.select(ui.lang)`, `cache.setLanguage(ui.lang)`.
- `quit()`: when `world.state === "Playing"`, `store.save(world.high)` and `coinStore.save(world.coinTotal)`. Then `resetWorld`, clear events, `cache.setClouds`, `uiApi.toMenu`. The world's event buffer holds no `gameOver`, so `game_over.wav` does not play (Req 4.6). Storage failures are swallowed by the stores, so the Menu is always reached (Req 4.8).
- `tick`: calls `worldApi.step` only when `ui.screen === "Round"`; then `renderer.draw(world, ui, ts)`. The Menu and Instructions screens therefore hold the Ghost and clouds still (Req 3.11).
- `handleEvents`: on `gameOver` it additionally calls `coinStore.save(world.coinTotal)` before the next draw (Req 8.3).
- `bootstrap`: creates the stores, `lang = langStore.load(navigator.languages)`, `coinTotal = coinStore.load()`, `createWorld(cfg, rng, store.load(), coinTotal)`, `createUi(cfg, lang)` (screen `Menu`, so the first rendered frame is the Menu, Req 3.1), `coinRng = Math.random` (a separate function value from `rng`). The `pointerdown` listener calls `game.press(canvas.getBoundingClientRect(), e.clientX, e.clientY, e.timeStamp)`. The `keydown` listener routes `Space`, `Escape`, `Enter`, `ArrowUp`, `ArrowDown`.

## Data Models

```js
Ui = { screen: "Menu"|"Instructions"|"Round", lang: "my"|"en"|"zh"|"th"|"hi",
       listOpen: boolean, focus: int /* -1 none */, goodbyeUntil: number /* ms, 0 none */, hitIndex: int }

CoinPool = { items: [{ x, y, live }] /* capacity entries, created once */, capacity, active, exhausted }

World = { ...base world, coins: CoinPool, coinCount: int, coinTotal: int }   // coinTotal in 0..coins.totalMax

Translation_Table = cfg.i18n.table[lang][key] -> string      // derived from texts + translations

Storage keys: flappyKiro.high (unchanged), flappyKiro.coins (canonical integer string 0..999999999),
              flappyKiro.language (one of my, en, zh, th, hi)
```

New files and sprite surfaces are allocated at setup or on a language switch. The frame loop allocates nothing new: coins use the fixed pool, routing writes into `ui` and the scratch point, and dynamic layers are re-rendered in place only on integer change.

## Correctness Properties

A correctness statement here is a characteristic or behavior that should hold true across all valid executions of a system, a formal statement about what the system should do. These statements bridge human-readable specifications and machine-verifiable correctness guarantees.

Redundancy review: the prework items on control presses (3.10, 4.4, 10.2, 10.4, 10.5) collapse into one routing property. Topmost-wins and visibility (1.3, 3.12, 3.9, 5.8, 10.3) collapse into one hit-testing property. Reset (6.8, 7.6, 3.6), frozen-outside-Playing (6.4, 7.7) and persistence failures (2.7, 2.8, 8.7, 11.7) each become a single property. Rendering-only criteria (1.4, 1.8, 3.3, 3.5, 5.1, 9.1, 9.4 to 9.6) are example tests with a spy context.

### Property 1: Text lookup with English fallback

*For any* language code and any translation key, `text(cfg, lang, key)` returns a non-empty string. It equals that language's value when the value is a non-empty string, and otherwise equals the English value for the key.

**Validates: Requirements 1.6, 1.10**

### Property 2: Language change preserves game state

*For any* world, any UI screen and any supported language, selecting that language leaves `world.state`, Score, High_Score, Coin_Count, Coin_Total and `ui.screen` unchanged, sets `ui.lang` to the selected language and closes the list.

**Validates: Requirements 1.12, 5.7**

### Property 3: Language resolution

*For any* stored value (any string or null) and any browser language list (including empty, null, and entries with arbitrary case and subtags), `chooseLanguage` returns the stored value when it is exactly one of `my`, `en`, `zh`, `th`, `hi`. Otherwise it returns the first list entry whose lowercase primary subtag is one of the five codes, and otherwise `en`.

**Validates: Requirements 2.2, 2.3, 2.4, 2.5**

### Property 4: Language round trip

*For any* supported language code and a working storage, `select(code)` writes exactly `code` under `flappyKiro.language`, and a fresh `LanguageStore.load` on that storage returns `code`.

**Validates: Requirements 2.1, 2.6**

### Property 5: Storage failures never lose in-memory state or raise errors

*For any* language code or Coin_Total in range, and any storage provider that throws on read, on write, or both, `LanguageStore` and `CoinStore` do not throw, `select` and `save` keep the new value in memory, and `load` on a throwing read returns the language chosen by Property 3 (with no stored value) or a Coin_Total of 0. A `load` on a working storage that holds an invalid value never calls `setItem`.

**Validates: Requirements 2.7, 2.8, 8.2, 8.7, 11.7**

### Property 6: Coin total parsing

*For any* string or null, `parseCoinTotal` returns the integer value when the string is a canonical base-10 integer (digits only, no sign, whitespace, decimal point, exponent, or leading zeros except `"0"`) in the range 0 to 999,999,999, and returns 0 otherwise.

**Validates: Requirements 8.1, 8.2**

### Property 7: Coin total round trip

*For any* integer from 0 to 999,999,999, `CoinStore.save(total)` followed by a fresh `CoinStore.load` on the same storage returns `total`, and the stored text is the canonical decimal string.

**Validates: Requirements 8.3, 8.6**

### Property 8: Displayed numbers are Western digit integers

*For any* value (integers, negatives, fractions, NaN, Infinity, strings, null), `displayNumber(v)` matches `^[0-9]+$`, equals `String(v)` when `v` is a non-negative safe integer, and equals `"0"` otherwise.

**Validates: Requirements 9.7, 9.8**

### Property 9: Coin spawn placement

*For any* Pipe_Pair, any config with a valid radius and padding, and any two random draws, `spawnForPipe` adds at most one coin. It adds none when the first draw is at least `spawnChance`. When it adds one, the coin centre x equals the pipe centre x, and the centre y lies in `[gapTop + radius + 4, gapTop + gapHeight - radius - 4]` (padding from config).

**Validates: Requirements 6.1, 6.5**

### Property 10: Coin scrolling and culling

*For any* set of live coins and any frame time, after `scroll` with the clamped `dt` every live coin has moved left by exactly `pipes.speed * min(dt, maxDt)`. After `cull` no live coin has `x + radius < 0` and every coin with `x + radius >= 0` is still live.

**Validates: Requirements 6.2, 6.3**

### Property 11: Full coin pool skips spawning

*For any* sequence of spawn, scroll, collect and cull operations, the number of live coins never exceeds `poolCapacity`. A spawn on a full pool returns false, leaves every existing coin unchanged, and does not throw.

**Validates: Requirements 6.7**

### Property 12: Counters and coins are frozen outside Playing

*For any* world in Ready or GameOver (including worlds holding coins) and any number of `step` calls, coin positions, live flags, Coin_Count and Coin_Total are unchanged and no coin is created or removed.

**Validates: Requirements 6.4, 7.7**

### Property 13: Coin collection

*For any* Ghost box and any set of live coins, `collect` removes exactly the coins whose bounding square overlaps the box by at least 1 px on both axes, and returns their number `n`. After a `step`, Coin_Count increases by `n`, and Coin_Total becomes `min(total + n, 999999999)`. A second `collect` with the same box returns 0.

**Validates: Requirements 7.1, 7.2, 7.3, 8.5**

### Property 14: Coins are collected on the collision frame

*For any* world in which the Ghost overlaps one or more coins and also hits a pipe, the ground or the ceiling in the same step, all overlapped coins are collected, Coin_Count and Coin_Total increase by their number, the state becomes GameOver, and exactly one `gameOver` event is emitted.

**Validates: Requirements 7.4**

### Property 15: Coins do not change gameplay

*For any* sequence of inputs, frame times and gap random draws, a Round simulated with `spawnChance = 1` and a Round simulated with `spawnChance = 0` have identical Ghost positions on every frame, identical Score and High_Score, and the same GameOver frame.

**Validates: Requirements 7.5**

### Property 16: Resetting the world

*For any* world in any state with any coins, Score, Coin_Count and Coin_Total, `resetWorld` leaves zero live coins, Coin_Count 0, Score 0, no pipes and the Ghost at its start with `vy = 0`. High_Score and Coin_Total are unchanged. Entering a Round with Play produces a world in Ready with the same properties.

**Validates: Requirements 3.6, 6.8, 7.6**

### Property 17: Quit transition

*For any* world in Ready, Playing or GameOver, an Escape press, or a press inside the Quit button in Ready or GameOver, leads to `ui.screen = "Menu"` and a reset world. The stored High_Score and Coin_Total are written exactly when the world was Playing and before the Menu is first drawn. No `gameOver` event is present afterwards, so no game over sound plays. This holds when storage throws on write: the Menu is still reached and in-memory values are kept.

**Validates: Requirements 4.1, 4.2, 4.4, 4.5, 4.6, 4.8, 8.4**

### Property 18: Spawn chance configuration validation

*For any* number that is NaN, infinite, below 0 or above 1, `createConfig({ coins: { spawnChance: v } })` throws an error naming `spawnChance`. *For any* value in `[0, 1]` it returns a config. Any new constant with the wrong type, a non-finite number, or a language code or storage key that is not a non-empty string also makes `createConfig` throw.

**Validates: Requirements 6.10, 11.3**

### Property 19: Layout invariants

*For any* valid config overrides of button size, gap, selector size and quit button size, the derived layout satisfies: every rect lies inside the 480x640 canvas; Menu buttons are ordered Play, Instructions, Quit top to bottom with centre x within 1 px of 240, at least 44 by 44, at least 8 px apart, and the group's vertical centre within 32 px of 320; the Quit button for a Round lies fully above the Ground_Bar. Overrides that break these rules make `createConfig` throw.

**Validates: Requirements 1.2, 3.2, 3.4, 4.3**

### Property 20: Hit testing returns the topmost visible control

*For any* point, any game state and any list-open flag, `hit` returns the last control in the draw order of that state (list rows above the selector above buttons) whose rect contains the point, or null. In Ready, Playing and GameOver the selector and list rows are never returned, and in Playing no control is returned. Points outside every control change no state and give action `"none"` in Menu and Instructions.

**Validates: Requirements 1.3, 3.9, 3.12, 5.8, 10.3**

### Property 21: One action per input and no flap from controls

*For any* screen, state and input (a press at any point, or any supported key), `press` and `key` return exactly one action. The action is `"pass"` only in Round, and never when the press lies inside a visible control. Space in Menu or Instructions returns `"none"`.

**Validates: Requirements 3.10, 4.4, 10.2, 10.4, 10.5**

### Property 22: Language list state machine

*For any* UI in Menu or Instructions with the list closed and any current language, pressing the selector opens the list with exactly five rows, exactly one of them marked and it is the current language. *For any* open list, pressing the selector closes it with the language unchanged. Pressing a row sets that language, closes the list and activates no button. Pressing anywhere else closes the list, returns `"none"`, and leaves the screen and language unchanged.

**Validates: Requirements 1.5, 1.7, 10.8, 10.9**

### Property 23: Keyboard focus

*For any* sequence of ArrowUp and ArrowDown presses in Menu, focus equals the model position modulo 3 (starting from none), wraps in both directions, and an ArrowUp followed by an ArrowDown restores the previous focus. Enter performs the action of the focused button exactly once, and does nothing when no button is focused.

**Validates: Requirements 10.6, 10.7**

### Property 24: Pointer coordinate conversion

*For any* displayed canvas size from 240x320 to 1920x2560 CSS pixels and any point inside the canvas rect, `toLogical` maps it to logical coordinates within 1 logical pixel of the point obtained by scaling back, and every control rect contains the logical point obtained from the CSS position of its drawn centre.

**Validates: Requirements 10.1, 10.10**

### Property 25: Text fitting and wrapping

*For any* text, any measure function with positive per-character widths and any maximum width, `wrapText` returns rows that are non-empty, each no wider than the maximum (except a single unbreakable cluster wider than the maximum), and whose concatenation equals the text with only break whitespace removed. `fitFontSize` returns a size that is at most the requested size and at least the configured floor, and fits the text whenever any size at or above the floor fits.

**Validates: Requirements 3.4, 5.3**

### Property 26: Instructions layout has no overlap

*For any* five instruction strings and any measure function, `layoutInstructions` places the title and all rows with strictly increasing, non-overlapping vertical boxes, each box within the horizontal margins (at least 16 px from both canvas edges), and all above the Back button.

**Validates: Requirements 5.3, 5.4**

### Property 27: Score_Display layout

*For any* Score, High_Score and Coin_Count and any measure function, `layoutScoreBar` returns one block when the single-line text fits in `canvas.width - 2 * margin`, and otherwise a left block and a right block. Every block lies within the Ground_Bar rectangle and within the canvas horizontally, and the text contains each value as a Western digit string.

**Validates: Requirements 9.2, 9.3**

## Error Handling

| Situation | Behavior |
|---|---|
| `localStorage` missing or throwing on read or write (language, coins, high score) | The store keeps the value in memory, the game continues, nothing is shown to the player (Req 2.7, 8.7, 11.7). |
| Stored language or coin value is invalid | The default is used for this session. The stored value is not rewritten until the next valid write (Req 2.8, 8.2). |
| A translation value is empty or missing in a non-English language | `text` returns the English value. A missing English value is rejected by `createConfig`. |
| `Intl.Segmenter` is missing | `wrapText` breaks on whitespace and then on grapheme-safe code point boundaries. |
| Text does not fit even at the minimum font size | The label is drawn at the floor size. A unit test checks that no default string needs the floor in any language at the default sizes. |
| Coin pool full | The coin is skipped, the frame continues, existing coins stay (Req 6.7). |
| Pipe pool full | Unchanged: no pipe and therefore no coin is spawned. |
| `coinRng` not supplied | No coins spawn. Existing callers behave exactly as before. |
| Invalid new config constant | `createConfig` throws an `Error` naming the constant and returns no config (Req 6.10, 11.3). |
| Quit while storage fails | The Menu is reached anyway, in-memory High_Score and Coin_Total are kept (Req 4.8). |
| Exception inside a frame | Unchanged: `tick` catches, reports through `onError`, and requests the next frame. |
| A very long frame skips a coin vertically | The coin test is a per-frame overlap test, like the pipe test. At the default `maxDt` of 0.1 s the Ghost can move up to 90 px in one frame, more than the 54 px of combined Ghost and coin height. A missed coin is possible at the largest frame time. A swept test is out of scope because Req 7.1 defines collection by overlap in the frame. |

## Testing Strategy

Property-based testing applies: the new logic is pure (translation lookup, language resolution, parsing, coin pool, world step, hit testing, layout and text fitting) with large input spaces. It is combined with example tests for rendering and wiring. Browser-only code is tested through fakes: a fake storage provider, a fake canvas context that records calls, and a fake `measure` function.

**Library and configuration.** Property tests use `fast-check` with `node --test`, as the existing properties do. Each property is one test with at least 100 runs (`numRuns: 100` or more), an explicit `cfg` from `createConfig`, and a tag comment in the form `Feature: language-menu-coins, Property N: <property text>`. New files continue the existing numbering: `tests/properties/p25-translation-fallback.test.js` and so on, one file per property.

**Generators.** Browser language lists mix valid codes, region subtags (`zh-CN`), mixed case, empty strings and non-strings. Worlds are built with `createWorld` and then driven through random inputs and frame times. Pipes and coins are placed by arbitrary valid values. The fake `measure(text, size)` returns `sum(charWidth) * size` with positive random per-character widths. Layout properties vary button, selector and quit sizes within the validation limits.

**Example and unit tests.**
- Config: default config is valid and frozen; `en` and `my` tables are complete; all five languages are complete in the default config (Req 1.9); the Burmese legacy strings equal `cfg.texts` (Req 11.8); `fontFor(cfg, "my", role)` equals the legacy font; every family stack names the script fallback (Req 1.11); the three storage keys are distinct (Req 11.9); `cfg.i18n.languages` has five entries (Req 1.1).
- Routing and Menu: Instructions and Back transitions; Quit on the Menu sets the goodbye time and keeps the screen (Req 3.8); Escape in Instructions (Req 4.7); the Menu does not move the Ghost or clouds across ticks (Req 3.11); the first frame after bootstrap is the Menu (Req 3.1).
- Persistence wiring: `createGame` saves Coin_Total when a `gameOver` event is handled (Req 8.3).
- Rendering with a spy context: draw order of Menu layers (Req 3.5) and coins in front of pipes behind the Ghost (Req 9.1); labels come from the current language; Native_Names use their own font (Req 1.8); the Score_Display re-renders when only Coin_Count changes (Req 9.4); GameOver and Menu stats (Req 9.5, 9.6).
- Static checks: the existing `tests/static-checks.test.js` scans every file in `src/`, so `coins.js`, `i18n.js`, `textfit.js` and `ui.js` are checked for numeric literals, hex colours, `assets/` paths and `flappyKiro` strings. The `// @hot` functions in `coins.js`, `ui.js` (`hit`, `press`, `key`) and the changed `world.js` functions are checked for allocation. A new check asserts that `index.html` loads the new files with classic `script` tags in dependency order and that no source file uses `import`, `export` or `fetch` (Req 11.5).
- Regression: the existing suites must pass. Only the test that asserts the initial state on page load changes (Req 11.1). If an existing test compares the exact key set of the config or the exact world fields, it is extended with the new keys.

**Out of scope for automated tests.** Visual appearance (colours, alignment), real font availability on a player's machine, and Req 7.8 (no real-world value for coins) are checked by manual review.
