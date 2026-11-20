---
inclusion: fileMatch
fileMatchPattern: "{src/physics.js,src/collision.js,src/world.js,src/renderer.js,tests/**/*physics*,tests/**/*collision*}"
---

# Flappy Kiro physics steering

Rules for the ghost's motion, collisions and animation. They apply to `src/physics.js`, `src/collision.js`, `src/world.js` and `src/renderer.js`, and to tests for them. The spec in `.kiro/specs/flappy-kiro/` is the source of truth. If this file and the spec disagree, follow the spec and fix this file.

## Units and conventions

- Logical canvas is 480x640 px. Origin is top-left, +y points down.
- Time is in seconds, distance in logical pixels, velocity in px/s, acceleration in px/s^2.
- Angles are degrees. Negative is nose up, positive is nose down.
- Every number comes from `cfg` (`CONFIG` or `createConfig(overrides)`). Never write a literal in physics code. Physics functions take `cfg` as the first argument and never read the global.

## Momentum

- The ghost has one state variable for motion: vertical velocity `vy`. Horizontal position is constant; the world scrolls instead.
- Gravity adds `cfg.physics.gravity * dt` to `vy` each step. Downward speed is capped at `cfg.physics.maxFallSpeed`.
- A flap is an impulse that replaces `vy` with `-cfg.physics.flapVelocity`. It does not add to the current `vy`. Flapping during a fall therefore always gives the same rise, and flap height never depends on how fast the ghost was falling.
- No drag, no bounce and no horizontal momentum. Ready and GameOver apply no gravity and no integration.
- A flap input applies at most once per physical input. It takes effect in the same frame it arrives, before that frame's integration.

## Integration

- Elapsed time per frame is `dt = clampDt(cfg, rawDt)`, capped at `cfg.physics.maxDt` (100 ms) and never negative. Use the `requestAnimationFrame` timestamp, not `Date.now()`.
- `integrate` is exact for constant acceleration: compute `vyNew = min(vy + g*dt, maxFall)`, then `y += (vy + vyNew) / 2 * dt`. Plain Euler (`y += vy*dt` before or after the velocity update) is not allowed, because it drifts between 60 Hz and 144 Hz displays and breaks the 1 px requirement (Req 3.5).
- If the speed cap is reached inside a step, split the step at the crossing time so the position stays exact: accelerate until the cap, then move at the cap for the rest of `dt`.
- Update order in `step`: clamp dt, apply any flap, integrate the ghost, scroll pipes and clouds, score, then test collisions. Collisions are tested against the post-integration position.
- No allocation in these functions. They mutate the ghost in place and return it (the performance rules in the design apply).

## Collision boundaries

- The ghost's collision box is an axis-aligned rectangle of `cfg.ghost.width` x `cfg.ghost.height` (34x34), centered on `(ghost.x, ghost.y)`. It does not rotate with the sprite, and it is the same whether the sprite or the fallback shape is drawn.
- Compute box edges as `left = x - w/2`, `right = x + w/2`, `top = y - h/2`, `bottom = y + h/2`. Use floating-point world positions. Never use the rounded draw coordinates.
- Pipe hit (Req 5.1): the box overlaps a pipe rectangle by at least 1 px on both axes, using strict inequalities on the overlap depth (`overlapX >= 1 && overlapY >= 1`). Touching edges or sub-pixel overlap is not a hit. Test the top pipe `[0, gapTop)` and the bottom pipe `[gapBottom, groundTop)` separately, with the pipe's x extent `[x, x + cfg.pipes.width]`. Pipe caps are drawn wider than the body (`capOverhang`) but are not part of the hit box.
- Ground (Req 5.2): hit when `bottom >= groundTop`.
- Ceiling (Req 5.3): hit when `top < 0`.
- All three tests run every frame, and any combination ends the round once, with one game-over event (Req 5.8).
- Scoring is not a collision. A pair scores once when the pipe's right edge `x + width` is left of the ghost center x.
- Fast ghost safety: with `maxDt` 0.1 s, the largest per-step move is far less than a pipe's 160 px gap minus the ghost height. If you change `maxDt`, `maxFallSpeed` or pipe speed, re-check that a step cannot skip over a pipe (`maxFallSpeed * maxDt` and `pipeSpeed * maxDt` must stay below `cfg.pipes.width`). `createConfig` should reject values that break this.

## Animation and interpolation

- The simulation advances once per rendered frame by the clamped `dt`. There is no fixed-step accumulator, so no render interpolation (alpha blending between two states) is needed or allowed. Doing so would draw the ghost at a position the collision test never saw.
- Smoothness comes from three things: `dt`-scaled movement for everything that moves (ghost, pipes, clouds), the exact integration above, and drawing from the same state that collision tested.
- Tilt is a pure function of `vy`: `rotationDeg(cfg, vy)` is 0 at `vy = 0`, linear and monotonic in `vy`, clamped to `-tiltUpMaxDeg` going up and `+tiltDownMaxDeg` going down. Because it depends only on `vy`, it is smooth and needs no separate state or easing.
- Do not add easing, tweening or smoothing filters to the ghost position or the tilt. If a visual lag is wanted later, add it in the renderer only, keep it out of the world state, and never use it for collision.
- Rotate with one `setTransform` before the ghost blit and reset after it. Round destination coordinates only at draw time, and never write the rounded value back into the world.

## Testing physics

- Property tests use fast-check with at least 100 runs and pass an explicit `cfg`. Tag each with `Feature: flappy-kiro, Property N: ...`.
- Always cover: the speed cap is never exceeded; a flap sets `vy` regardless of the old value; 60 Hz and 144 Hz runs with the same flap times end within 1 px; `dt` above the cap behaves like the cap; the horizontal position never changes; `rotationDeg` stays within its limits and is monotonic.
- Collision tests must include the edge cases: overlap of exactly 0.5 px (no hit), exactly 1 px (hit), touching ground, `top` exactly 0 (no hit) and just above 0 (hit), and a ghost inside the gap with 1 px clearance on each side.
- Use example tests with fixed numbers for the known trajectory: from rest, one flap, then free fall, compare to the closed-form `y(t) = y0 - v0*t + g*t^2/2`.