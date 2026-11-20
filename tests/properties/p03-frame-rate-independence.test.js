"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fc = require("fast-check");
const { createConfig } = require("../../src/config.js");
const { integrate, flap } = require("../../src/physics.js");

const cfg = createConfig();

const SECONDS = 3;
const SLOT_HZ = 12; // lcm-compatible boundary: 60/12 = 5 frames, 144/12 = 12 frames
const SLOTS = SECONDS * SLOT_HZ;

// Simulates SECONDS of play at `hz`. A flap scheduled at slot k fires before the
// frame that starts at k / SLOT_HZ. Frames are counted as integers to avoid drift.
function simulate(hz, flapSlots) {
  const dt = 1 / hz;
  const framesPerSlot = hz / SLOT_HZ;
  const ghost = { x: cfg.ghost.startX, y: cfg.ghost.startY, vy: 0 };
  for (let frame = 0; frame < SECONDS * hz; frame++) {
    if (frame % framesPerSlot === 0 && flapSlots.has(frame / framesPerSlot)) {
      flap(cfg, ghost);
    }
    integrate(cfg, ghost, dt);
  }
  return ghost.y;
}

// Feature: flappy-kiro, Property 3: Frame-rate independence
// **Validates: Requirements 3.5**
test("Feature: flappy-kiro, Property 3: Frame-rate independence", () => {
  const scheduleArb = fc.uniqueArray(fc.integer({ min: 0, max: SLOTS - 1 }), { maxLength: SLOTS });

  fc.assert(
    fc.property(scheduleArb, (slots) => {
      const set = new Set(slots);
      const y60 = simulate(60, set);
      const y144 = simulate(144, set);
      assert.ok(
        Math.abs(y60 - y144) <= 1,
        `y differs by ${Math.abs(y60 - y144)} px (60 Hz: ${y60}, 144 Hz: ${y144}) for flaps at ${JSON.stringify(slots)}`
      );
    }),
    { numRuns: 200 }
  );
});
