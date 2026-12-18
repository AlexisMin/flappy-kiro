# Flappy Kiro

A Flappy Bird style browser game starring a friendly ghost. It is written in plain JavaScript with no frameworks and no build step, supports five languages, and was built with spec-driven development in [Kiro](https://kiro.dev).

**[Play it live](https://alexismin.github.io/flappy-kiro/)**

![Flappy Kiro](img/example-ui.png)

## Features

- **Five languages:** Burmese, English, Chinese, Thai and Hindi. Pick one from the button in the top-left corner. The choice is saved, and the game starts in your browser's language when it is supported.
- **Main menu:** Play, Instructions and Quit buttons, drawn on the canvas, with mouse, touch and keyboard (arrow keys and Enter) support.
- **How-to-play screen** in the selected language.
- **Coins:** gold coins appear inside some pipe gaps. Fly through one to collect it. Your coin total is saved. Coins are only a counter and never change how the game plays.
- **Score and high score**, saved in the browser.
- **Sound:** a flap sound and a short bell alarm when the round ends.
- **Responsive canvas:** the game scales to the window, and clicks and taps are converted so they land on the right button at any size. Touch input is supported but has been tested only through automated tests so far.

## How to play

| Action | Control |
|---|---|
| Flap | Space, click or tap |
| Leave a round | Escape, or the Quit button |
| Menu navigation | Mouse, tap, or Up/Down arrows and Enter |

Fly through the gaps between pipes to score. Touching a pipe, the ground or the top of the screen ends the round.

## Run it locally

No install is needed to play. Open `index.html` in a browser.

To run the tests (Node.js 18 or newer):

```bash
npm install
npm test
```

## How it is built

- **Pure core, thin shell.** Game rules (physics, collisions, pipes, coins, scoring, menu logic, translations, text layout) are plain functions that run in Node and in the browser. Only a small shell touches the canvas, sound and `localStorage`.
- **Frame-rate independent physics.** The ghost moves the same on 60 Hz and 144 Hz screens, within 1 pixel after three seconds.
- **No allocation in the game loop.** Pipes, coins, clouds and events live in pre-allocated pools, and static checks keep allocating code out of the per-frame functions.
- **All settings in one file.** Numbers, colors, fonts and every translated string live in `src/config.js`, which is validated and frozen at start-up.
- **Safe storage.** If `localStorage` is blocked, the game keeps running and holds the values in memory.

## Tests

The suite has 176 automated tests, including 51 property-based tests written with [fast-check](https://fast-check.dev). Property tests check rules such as "coins never change gameplay", "a button press never makes the ghost flap" and "text always fits on screen in every language". Static checks also enforce the code conventions.

Two browser smoke tests are skipped unless [Playwright](https://playwright.dev) is installed.

## Project layout

```
index.html        Page and script tags
src/              Game code (config, physics, world, coins, ui, i18n, renderer, main, ...)
tests/            Unit tests and tests/properties/ (property-based tests)
assets/           Ghost image and sounds
.kiro/specs/      Requirements, design and task lists for each feature
```

The specs in `.kiro/specs/` show how each feature was planned before it was written: `flappy-kiro` for the base game and `language-menu-coins` for languages, menu and coins.

## Notes

- Translations other than English and Burmese were machine-written and have not been reviewed by native speakers.
- Text for Chinese, Thai, Hindi and Burmese uses fonts already installed on the player's device. A device without a matching font may show empty boxes.

## License

See [LICENCE.md](LICENCE.md).
