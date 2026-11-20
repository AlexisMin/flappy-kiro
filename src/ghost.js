/*
 * ghost.js - Ghost class: a thin wrapper over the pure physics and collision
 * functions. It owns x, y, vy, an animation state and one reusable collision
 * box, and adds no behavior of its own. Every number comes from cfg.
 *
 * Animation states: "idle" (Ready, no gravity), "rising" (vy < 0),
 * "falling" (vy >= 0 while playing), "dead" (frozen after kill()).
 */
(function (root) {
  "use strict";
  var FlappyKiro = root.FlappyKiro || (root.FlappyKiro = {});
  var hasNode = typeof require === "function" && typeof module !== "undefined" && module.exports;
  var physics = hasNode ? require("./physics.js") : FlappyKiro;
  var collision = hasNode ? require("./collision.js") : FlappyKiro;

  var IDLE = "idle";
  var RISING = "rising";
  var FALLING = "falling";
  var DEAD = "dead";

  function Ghost(cfg) {
    this.cfg = cfg;
    this.x = cfg.ghost.startX;
    this.y = cfg.ghost.startY;
    this.vy = 0;
    this.state = IDLE;
    this.scratchBox = { l: 0, t: 0, r: 0, b: 0 };
  }

  // Back to the start position, at rest, with no tilt (Ready state).
  Ghost.prototype.reset = function () {
    this.x = this.cfg.ghost.startX;
    this.y = this.cfg.ghost.startY;
    this.vy = 0;
    this.state = IDLE;
    return this;
  };

  // True while gravity applies.
  Ghost.prototype.isActive = function () {
    return this.state === RISING || this.state === FALLING;
  };

  // @hot
  // Replaces vy with the flap velocity. The first flap from idle starts physics.
  // Ignored when dead.
  Ghost.prototype.flap = function () {
    if (this.state === DEAD) {
      return this;
    }
    physics.flap(this.cfg, this);
    this.state = RISING;
    return this;
  };

  // @hot
  // Advances by dt seconds (capped at cfg.physics.maxDt). Does nothing while
  // idle or dead. x never changes.
  Ghost.prototype.update = function (dt) {
    if (!this.isActive()) {
      return this;
    }
    physics.integrate(this.cfg, this, physics.clampDt(this.cfg, dt));
    this.state = this.vy < 0 ? RISING : FALLING;
    return this;
  };

  // Freezes the ghost where it is. Flap and update then do nothing.
  Ghost.prototype.kill = function () {
    this.state = DEAD;
    return this;
  };

  // Tilt in degrees from vy (negative is up).
  Ghost.prototype.rotationDeg = function () {
    return physics.rotationDeg(this.cfg, this.vy);
  };

  // @hot
  // Constant-size collision box {l, t, r, b} around the center. Reuses one object.
  Ghost.prototype.box = function () {
    return collision.ghostBox(this.cfg, this, this.scratchBox);
  };

  // @hot
  Ghost.prototype.hitsPipe = function (pipe) {
    return collision.overlapsPipe(this.cfg, this.box(), pipe);
  };

  // @hot
  // Ground reached (b >= groundTop) or ceiling crossed (t < 0).
  Ghost.prototype.hitsBoundary = function () {
    return collision.hitsBoundary(this.cfg, this.box());
  };

  // @hot
  // Boundary or any live pipe in the pool.
  Ghost.prototype.collides = function (pool) {
    return collision.isCollision(this.cfg, this, pool, this.scratchBox);
  };

  Ghost.IDLE = IDLE;
  Ghost.RISING = RISING;
  Ghost.FALLING = FALLING;
  Ghost.DEAD = DEAD;

  FlappyKiro.Ghost = Ghost;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { Ghost: Ghost };
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this);