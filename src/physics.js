/*
 * physics.js - ghost physics (pure, no DOM). Every function takes `cfg` first.
 */
(function (root) {
  "use strict";

  var FlappyKiro = root.FlappyKiro || (root.FlappyKiro = {});

  // Frame time in seconds, capped at cfg.physics.maxDt and never negative.
  function clampDt(cfg, dtSeconds) {
    var capped = dtSeconds < cfg.physics.maxDt ? dtSeconds : cfg.physics.maxDt;
    return capped > 0 ? capped : 0;
  }

  // Replaces the vertical velocity with the flap velocity (upward is negative).
  // @hot
  function flap(cfg, ghost) {
    ghost.vy = cfg.physics.flapVelocity;
    return ghost;
  }

  // Average-velocity update: exact for constant gravity, so the result does not
  // depend on how a time span is split into frames. x is untouched.
  // @hot
  function integrate(cfg, ghost, dt) {
    var p = cfg.physics;
    var oldVy = ghost.vy;
    var newVy = oldVy + p.gravity * dt;
    if (newVy > p.maxFallSpeed) {
      newVy = p.maxFallSpeed;
    }
    ghost.y += ((oldVy + newVy) / 2) * dt;
    ghost.vy = newVy;
    return ghost;
  }

  // Tilt in degrees: negative is up, positive is down, 0 at rest, monotonic in vy.
  function rotationDeg(cfg, vy) {
    var g = cfg.ghost;
    var deg;
    if (vy < 0) {
      deg = (g.tiltUpMaxDeg * vy) / -cfg.physics.flapVelocity;
      return deg < -g.tiltUpMaxDeg ? -g.tiltUpMaxDeg : deg;
    }
    if (vy > 0) {
      deg = (g.tiltDownMaxDeg * vy) / cfg.physics.maxFallSpeed;
      return deg > g.tiltDownMaxDeg ? g.tiltDownMaxDeg : deg;
    }
    return 0;
  }

  var api = {
    clampDt: clampDt,
    flap: flap,
    integrate: integrate,
    rotationDeg: rotationDeg
  };

  FlappyKiro.clampDt = clampDt;
  FlappyKiro.flap = flap;
  FlappyKiro.integrate = integrate;
  FlappyKiro.rotationDeg = rotationDeg;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this);
