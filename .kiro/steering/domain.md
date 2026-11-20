---
inclusion: fileMatch
fileMatchPattern: "{src/world.js,src/view.js,src/main.js,src/collision.js,src/score.js,src/storage.js,src/audio.js,src/renderer.js,tests/**/*world*,tests/**/*state*,tests/**/*game*}"
---

# Flappy Kiro domain steering

Rules for Ghosty's behavior, how the world reacts to walls and obstacles, and how the game moves between states. The spec in `.kiro/specs/flappy-kiro/` is the source of truth. If this file and the spec disagree, follow the spec and fix this file. For motion and collision math, see `physics.md`.

## Ghosty behavior patterns

- Ghosty is the player character. It is drawn from `assets/ghosty.png` at `cfg.ghost.width` x `cfg.ghost.height`. If the image is unavailable, draw a white rounded shape with two black eyes at the same size and position. Collision behavior must not change between the two.
- Ghosty never moves horizontally. Its center x stays at `cfg.ghost.startX` (25% of the canvas width) in every state. The world scrolls past it.
- Ghosty has no behavior of its own. It does not steer, avoid obstacles or move on a timer. It moves only from gravity and flaps.
- Behavior by state:

| State | Ghosty | Pipes and clouds | Input |
|---|---|---|---|
| Ready | Held at the start position (center x 25%, center y 50%), upright, no gravity | Still, no pipes spawned yet | Space, click or tap starts the round with one flap |
| Playing | Falls under gravity, flaps on input, tilts with vertical velocity | Scroll left at their own speeds, pipes spawn and cull | Space, click or tap flaps |
| GameOver | Frozen where it hit, tilt unchanged | Frozen, nothing spawns or is removed | Ignored for 500 ms, then restarts |

- The first input in Ready both starts the round and flaps once. It must not flap twice and must not also count as a restart.
- One physical input (key press, click or tap) causes at most one transition and at most one flap. Ignore key auto-repeat (`event.repeat`), and ignore the synthetic click that follows a touch on browsers that send both.
- Space must call `preventDefault()` so the page does not scroll.

## Wall collision responses

"Walls" here means pipes, the ground bar and the top of the canvas. Ghosty does not bounce, slide or get pushed. Every collision has the same response: the round ends.

| Wall | Condition | Response |
|---|---|---|
| Top pipe or bottom pipe | Box overlaps the pipe by at least 1 px on both axes | GameOver |
| Ground bar | Bottom edge of the box reaches the top of the ground bar | GameOver |
| Top of canvas | Top edge of the box is above y = 0 | GameOver |

- Do not clamp Ghosty to the canvas, the ground or a pipe edge. Ghosty stays where the integration left it, so the player sees where the hit happened. The one exception is a ground hit: it is fine for the draw code to keep Ghosty from rendering below the ground bar, but the world position stays unchanged.
- If several walls are hit in the same frame, the round ends once, with one game-over event and one game-over sound.
- A hit before Ghosty passes a pipe leaves the score unchanged for that pipe. A pipe already passed keeps its point.
- Walls cannot be skipped. Per-frame movement is bounded by the `maxDt` cap, so tunneling is a config problem, not a game-logic one.

## Game over state handling

Transition (Playing to GameOver), done once, inside `step`, in this order:

1. Set `state = GameOver` and record `gameOverAt = nowMs`.
2. Stop all movement: Ghosty, pipes and clouds keep their current positions.
3. Update the high score if the score beat it.
4. Emit a single `gameOver` event into the reusable event buffer.

The shell (`main.js`) handles that event, still in the same frame and before the next draw:

1. Save the high score through the score store. This happens before the Game Over screen is first drawn. If saving fails, keep the value in memory and carry on.
2. Play `assets/game_over.wav` once. A missing file or a rejected `play()` is swallowed.
3. The next draw shows the "Game Over" text, the final score, and a restart prompt, all inside the canvas.

While in GameOver:

- `step` does not move or spawn anything and does not score.
- Flap input is ignored. Restart input within `cfg.round.restartDelayMs` (500 ms) of `gameOverAt` is ignored too, and leaves the score, pipes and Ghosty untouched.
- No `jump.wav` plays.

Restart (GameOver to Ready), on the first valid input after the delay:

- Set the score to 0, release every pipe back to the pool, put Ghosty at its start position with `vy = 0` and no tilt, reset clouds to valid values, set `state = Ready`.
- Keep the high score.
- That input does not flap and does not start the next round. A second input does.
- Reset must leave the world equal to a freshly created one (apart from the high score), and must not allocate.

## Rules to keep

- State changes happen only in `step` and `handleInput`. The renderer and the shell read state and never write it.
- Side effects (sound, saving) happen in the shell from events. The pure core never touches audio, storage or the DOM.
- A failed asset, sound or `localStorage` never stops the game loop and never shows an error dialog.
- Strings shown to the player ("Game Over", prompts) come from `cfg.texts`.

## Tests to write for this domain

- Each wall type alone, and all three together in one frame: state is GameOver once and exactly one `gameOver` event is emitted.
- GameOver freezes positions across many frames, and a flap in GameOver changes nothing.
- A restart input at 499 ms is ignored and at 500 ms is accepted.
- After restart the world matches a fresh world and the high score is kept.
- One physical input never causes two transitions or two flaps.
- A failing `localStorage.setItem` and a rejected audio `play()` still end in GameOver with the screen shown.