"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createConfig } = require("../src/config.js");
require("../src/score.js"); // sets FlappyKiro.formatScore used by SpriteCache
const pool = require("../src/pool.js");
const { createWorld } = require("../src/world.js");
const { SpriteCache } = require("../src/sprites.js");
const { Renderer } = require("../src/renderer.js");

const cfg = createConfig();
const PR = 2;
const FORBIDDEN = ["fillStyle", "strokeStyle", "font", "globalAlpha", "shadowColor", "shadowBlur", "shadowOffsetX", "shadowOffsetY", "textAlign", "textBaseline"];

// Recording context: methods log calls, property sets log assignments.
function makeCtx() {
  const calls = [];
  const sets = [];
  const ctx = { calls, sets };
  const methods = ["setTransform", "drawImage", "fillRect", "fillText", "beginPath", "moveTo", "lineTo", "stroke", "fill",
    "arc", "arcTo", "ellipse", "closePath", "createLinearGradient", "createRadialGradient", "clearRect"];
  for (const m of methods) {
    ctx[m] = (...args) => {
      calls.push({ name: m, args });
      return m.startsWith("create") ? { addColorStop() {} } : undefined;
    };
  }
  // Deterministic width so the real fitting path (fitFontSize with measureText) runs.
  ctx.measureText = (text) => ({ width: String(text).length * 6 });
  for (const p of FORBIDDEN) {
    Object.defineProperty(ctx, p, { set(v) { sets.push({ prop: p, value: v }); }, get() { return undefined; } });
  }
  return ctx;
}

function makeFactory() {
  const surfaces = [];
  const create = (w, h) => {
    const s = { w, h, ctx: makeCtx(), getContext() { return this.ctx; } };
    surfaces.push(s);
    return s;
  };
  return { create, surfaces };
}

function setup(opts = {}) {
  const rng = () => 0.5;
  const world = createWorld(cfg, rng, 7);
  const f = makeFactory();
  const cache = new SpriteCache(cfg, f.create, PR);
  cache.setClouds(world.clouds);
  cache.build(opts.ghostImage === undefined ? null : opts.ghostImage);
  const ctx = makeCtx();
  const renderer = new Renderer(cfg, ctx, cache, null);
  return { world, f, cache, ctx, renderer };
}

function addPipe(world, x, gapTop) {
  const p = pool.acquire(world.pipes);
  p.x = x;
  p.gapTop = gapTop;
  p.passed = false;
  return p;
}

function livePlaying(world) {
  world.state = "Playing";
  addPipe(world, 200.4, 150.6);
  addPipe(world, 380.5, 220.3);
  world.ghost.x = 100.3;
  world.ghost.y = 250.7;
  world.ghost.vy = 120.5;
}

test("draw order: background, clouds, bodies before caps, ghost, score layer; two setTransform calls", () => {
  const { world, cache, ctx, renderer } = setup();
  livePlaying(world);
  assert.ok(world.clouds.count > 0, "test world needs clouds");
  ctx.calls.length = 0;
  renderer.draw(world);
  const s = cache.sprites;
  const seq = ctx.calls.map((c) => (c.name === "drawImage" ? c.args[0] : c.name));
  const idx = (img, from = 0) => seq.indexOf(img, from);
  assert.strictEqual(seq[0], s.background);
  const lastCloud = Math.max(...s.clouds.map((c) => idx(c)));
  const firstBody = idx(s.pipeBody);
  const lastBody = seq.lastIndexOf(s.pipeBody);
  const firstCap = idx(s.pipeCap);
  const lastCap = seq.lastIndexOf(s.pipeCap);
  assert.ok(s.clouds.every((c) => idx(c) > 0));
  assert.ok(lastCloud < firstBody);
  assert.ok(lastBody < firstCap, "all bodies before all caps");
  const t1 = seq.indexOf("setTransform");
  const ghostAt = idx(s.ghost);
  const t2 = seq.indexOf("setTransform", t1 + 1);
  assert.ok(lastCap < t1 && t1 < ghostAt && ghostAt < t2);
  assert.strictEqual(seq.filter((x) => x === "setTransform").length, 2);
  const layerAt = seq.indexOf(cache._scoreSurface.surface);
  assert.ok(layerAt > t2);
  assert.strictEqual(seq.filter((x) => x === s.pipeBody).length, 4);
  assert.strictEqual(seq.filter((x) => x === s.pipeCap).length, 4);
  assert.deepStrictEqual(ctx.calls[t1].args.length, 6);
  assert.deepStrictEqual(ctx.calls[t2].args, [PR, 0, 0, PR, 0, 0]);
});

test("1000 draw calls create no surface and set no context style state", () => {
  const { world, f, ctx, renderer } = setup();
  livePlaying(world);
  renderer.draw(world); // first draw lazily creates the score-layer surface
  const before = f.surfaces.length;
  ctx.sets.length = 0;
  for (let i = 0; i < 1000; i++) renderer.draw(world);
  assert.strictEqual(f.surfaces.length, before);
  assert.deepStrictEqual(ctx.sets, []);
  const names = new Set(ctx.calls.map((c) => c.name));
  for (const bad of ["createLinearGradient", "createRadialGradient", "beginPath", "fillText", "fillRect", "clearRect"]) {
    assert.ok(!names.has(bad), bad + " must not be called by draw");
  }
});

test("score layer re-renders only when score or high changes; cloud sprites only on setClouds/build", () => {
  const { world, f, cache, renderer } = setup();
  livePlaying(world);
  const scoreTexts = () => f.surfaces.flatMap((s) => s.ctx.calls).filter((c) => c.name === "fillText").length;
  renderer.draw(world);
  const base = scoreTexts();
  const cloudSprites = cache.sprites.clouds.slice();
  const surfaceCount = f.surfaces.length;
  for (let i = 0; i < 50; i++) renderer.draw(world);
  assert.strictEqual(scoreTexts(), base);
  world.score += 1;
  renderer.draw(world);
  renderer.draw(world);
  assert.strictEqual(scoreTexts(), base + 1);
  world.high += 1;
  renderer.draw(world);
  assert.strictEqual(scoreTexts(), base + 2);
  assert.strictEqual(f.surfaces.length, surfaceCount);
  assert.deepStrictEqual(cache.sprites.clouds, cloudSprites);
  cache.setClouds(world.clouds);
  assert.strictEqual(cache.sprites.clouds.length, world.clouds.count);
  assert.ok(f.surfaces.length > surfaceCount);
});

test("null ghost image builds a placeholder shape with two eyes", () => {
  const { cache } = setup({ ghostImage: null });
  const calls = cache.sprites.ghost.ctx.calls;
  assert.ok(calls.some((c) => c.name === "fill"));
  assert.strictEqual(calls.filter((c) => c.name === "arc").length, 2);
  assert.ok(!calls.some((c) => c.name === "drawImage"));
  const img = {};
  const withImg = setup({ ghostImage: img });
  assert.ok(withImg.cache.sprites.ghost.ctx.calls.some((c) => c.name === "drawImage" && c.args[0] === img));
});

test("direct-draw fallback paints placeholder when sprites are null", () => {
  const world = createWorld(cfg, () => 0.5, 0);
  livePlaying(world);
  const cache = new SpriteCache(cfg, makeFactory().create, PR); // never built: background === null
  const ctx = makeCtx();
  const renderer = new Renderer(cfg, ctx, cache, null);
  renderer.draw(world);
  assert.ok(ctx.calls.some((c) => c.name === "ellipse"), "placeholder ghost body");
  assert.strictEqual(ctx.calls.filter((c) => c.name === "arc").length, 2);
  assert.ok(ctx.calls.some((c) => c.name === "fillText"));
  assert.strictEqual(ctx.calls.filter((c) => c.name === "setTransform").length, 2);
});

test("Ready prompt and Game Over text are drawn into overlay sprites and blitted by state", () => {
  const { world, cache, ctx, renderer } = setup();
  const textsOf = (surface) => surface.ctx.calls.filter((c) => c.name === "fillText").map((c) => c.args[0]);
  assert.deepStrictEqual(textsOf(cache.sprites.readyOverlay), [cfg.texts.readyPrompt]);
  assert.deepStrictEqual(textsOf(cache.sprites.gameOverOverlay), [cfg.texts.gameOverTitle, cfg.texts.restartPrompt]);
  const blits = () => ctx.calls.filter((c) => c.name === "drawImage").map((c) => c.args[0]);
  world.state = "Ready";
  renderer.draw(world);
  assert.ok(blits().includes(cache.sprites.readyOverlay));
  assert.ok(!blits().includes(cache.sprites.gameOverOverlay));
  ctx.calls.length = 0;
  world.state = "GameOver";
  renderer.draw(world);
  assert.ok(blits().includes(cache.sprites.gameOverOverlay));
  assert.ok(!blits().includes(cache.sprites.readyOverlay));
  ctx.calls.length = 0;
  world.state = "Playing";
  renderer.draw(world);
  assert.ok(!blits().includes(cache.sprites.readyOverlay) && !blits().includes(cache.sprites.gameOverOverlay));
});

test("destinations are integers and world floats stay unchanged", () => {
  const { world, ctx, renderer } = setup();
  livePlaying(world);
  const snapshot = JSON.stringify({
    g: world.ghost,
    p: [0, 1].map((i) => pool.at(world.pipes, i)),
    c: world.clouds.items.slice(0, world.clouds.count)
  });
  ctx.calls.length = 0;
  renderer.draw(world);
  for (const c of ctx.calls) {
    if (c.name !== "drawImage" || c.args.length === 5 && c.args[3] === cfg.canvas.width) continue;
    const a = c.args;
    const dest = a.length === 9 ? [a[5], a[6]] : [a[1], a[2]];
    for (const v of dest) assert.ok(Number.isInteger(v), "non-integer destination " + v);
  }
  const tr = ctx.calls.find((c) => c.name === "setTransform");
  assert.ok(Number.isInteger(tr.args[4]) && Number.isInteger(tr.args[5]));
  assert.strictEqual(tr.args[4], Math.round(100.3) * PR);
  assert.strictEqual(
    JSON.stringify({
      g: world.ghost,
      p: [0, 1].map((i) => pool.at(world.pipes, i)),
      c: world.clouds.items.slice(0, world.clouds.count)
    }),
    snapshot
  );
  assert.strictEqual(world.ghost.x, 100.3);
  assert.strictEqual(pool.at(world.pipes, 0).x, 200.4);
});

test("new sprites exist after build and draw(world) without ui still draws only base-game content", () => {
  const { world, cache, ctx, renderer } = setup();
  assert.ok(cache.sprites.coin, "coin sprite built");
  livePlaying(world);
  ctx.calls.length = 0;
  renderer.draw(world);
  const blits = ctx.calls.filter((c) => c.name === "drawImage").map((c) => c.args[0]);
  assert.ok(!blits.includes(cache.sprites.coin), "no coins in a world without coins");
  assert.strictEqual(blits.filter((x) => x === cache.sprites.pipeBody).length, 4);
});

test("SpriteCache lang argument is optional and setLanguage keeps base sprites usable", () => {
  const f = makeFactory();
  const cache = new SpriteCache(cfg, f.create, PR);
  assert.strictEqual(cache.lang, cfg.i18n.languages[0]);
  const other = new SpriteCache(cfg, f.create, PR, "en");
  assert.strictEqual(other.lang, "en");
});
