"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { CONFIG: cfg } = require("../../src/config.js");
const { integrate, flap } = require("../../src/physics.js");

const p = cfg.physics;

function close(actual, expected, msg) {
  const tol = 1e-9 * Math.max(1, Math.abs(expected));
  assert.ok(Math.abs(actual - expected) <= tol, `${msg}: ${actual} vs ${expected}`);
}

// Feature: flappy-kiro, Property 2: Ghost physics step
// **Validates: Requirements 3.1, 3.2, 3.4**
test("Feature: flappy-kiro, Property 2: Ghost physics step", () => {
  const stateArb = fc.record({
    x: fc.double({ min: 0, max: cfg.canvas.width, noNaN: true }),
    y: fc.double({ min: -1000, max: 2000, noNaN: true }),
    vy: fc.double({ min: -2000, max: p.maxFallSpeed, noNaN: true })
  });
  const dtArb = fc.double({ min: 1e-6, max: p.maxDt, noNaN: true });

  fc.assert(
    fc.property(stateArb, dtArb, (s, dt) => {
      // integrate (Req 3.1, 3.4)
      const g = { x: s.x, y: s.y, vy: s.vy };
      integrate(cfg, g, dt);
      const expVy = Math.min(s.vy + p.gravity * dt, p.maxFallSpeed);
      close(g.vy, expVy, "vy");
      close(g.y, s.y + ((s.vy + expVy) / 2) * dt, "y");
      assert.strictEqual(g.x, s.x);
      assert.ok(g.vy <= p.maxFallSpeed);

      // flap (Req 3.2)
      const f = { x: s.x, y: s.y, vy: s.vy };
      flap(cfg, f);
      assert.strictEqual(f.vy, p.flapVelocity);
      assert.strictEqual(f.vy, -450);
      assert.strictEqual(f.x, s.x);
      assert.strictEqual(f.y, s.y);
    }),
    { numRuns: 200 }
  );
});
