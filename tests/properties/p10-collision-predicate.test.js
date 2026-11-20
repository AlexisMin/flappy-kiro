"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const pool = require("../../src/pool.js");
const { isCollision } = require("../../src/collision.js");

// Independent oracle written from the requirements (not from the implementation).
function oracle(ghost, pipeList) {
  const l = ghost.x - cfg.ghost.width / 2;
  const r = ghost.x + cfg.ghost.width / 2;
  const t = ghost.y - cfg.ghost.height / 2;
  const b = ghost.y + cfg.ghost.height / 2;
  if (b >= cfg.canvas.groundTop) return true;
  if (t < 0) return true;
  for (const p of pipeList) {
    const px1 = p.x;
    const px2 = p.x + cfg.pipes.width;
    if (Math.min(r, px2) - Math.max(l, px1) < 1) continue;
    const gapBottom = p.gapTop + cfg.pipes.gapHeight;
    const topHit = Math.min(b, p.gapTop) - Math.max(t, 0) >= 1;
    const botHit = Math.min(b, cfg.canvas.height) - Math.max(t, gapBottom) >= 1;
    if (topHit || botHit) return true;
  }
  return false;
}

// Feature: flappy-kiro, Property 10: Collision predicate
// **Validates: Requirements 5.1, 5.2, 5.3, 5.8**
test("Feature: flappy-kiro, Property 10: Collision predicate", () => {
  const maxGapTop = cfg.canvas.groundTop - cfg.pipes.gapMargin - cfg.pipes.gapHeight;
  // Mix of integer and half-integer coordinates so exact boundary cases occur often.
  const half = (min, max) => fc.integer({ min: min * 2, max: max * 2 }).map((n) => n / 2);
  const pipeArb = fc.record({
    x: half(-cfg.pipes.width - 20, cfg.canvas.width + 20),
    gapTop: half(cfg.pipes.gapMargin, maxGapTop)
  });
  const ghostArb = fc.record({
    x: half(-20, cfg.canvas.width + 20),
    y: half(-30, cfg.canvas.height + 30)
  });
  // Bias ghosts near the pipe edges / boundaries.
  const nearArb = (pipes) =>
    pipes.length === 0
      ? ghostArb
      : fc.oneof(
          ghostArb,
          fc.record({
            pi: fc.nat(pipes.length - 1),
            dx: fc.integer({ min: -3, max: 3 }),
            dy: fc.integer({ min: -3, max: 3 }),
            side: fc.constantFrom(0, 1, 2, 3)
          }).map(({ pi, dx, dy, side }) => {
            const p = pipes[pi];
            const hw = cfg.ghost.width / 2;
            const hh = cfg.ghost.height / 2;
            const gb = p.gapTop + cfg.pipes.gapHeight;
            const x = (side % 2 === 0 ? p.x - hw : p.x + cfg.pipes.width + hw) + dx;
            const y = (side < 2 ? p.gapTop - hh : gb + hh) + dy;
            return { x, y };
          })
        );

  fc.assert(
    fc.property(
      fc.array(pipeArb, { minLength: 0, maxLength: cfg.perf.pipePool.capacity }).chain((pipes) =>
        fc.record({
          pipes: fc.constant(pipes),
          ghost: nearArb(pipes),
          head: fc.nat(cfg.perf.pipePool.capacity - 1)
        })
      ),
      ({ pipes, ghost, head }) => {
        const p = pool.createPipePool(cfg);
        // Rotate the ring so wraparound is exercised.
        p.head = head;
        for (const d of pipes) {
          const s = pool.acquire(p);
          s.x = d.x;
          s.gapTop = d.gapTop;
        }
        const scratch = { l: 0, t: 0, r: 0, b: 0 };
        const result = isCollision(cfg, ghost, p, scratch);
        assert.strictEqual(typeof result, "boolean");
        assert.strictEqual(result, oracle(ghost, pipes));
      }
    ),
    { numRuns: 500 }
  );
});
