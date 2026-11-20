"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { AudioPlayer } = require("../src/audio.js");
const { loadAssets } = require("../src/assets.js");
const { createConfig } = require("../src/config.js");

// ---- AudioPlayer (Requirements 8.1, 8.2, 8.3) ----

test("audio: playJump restarts from 0 and plays", () => {
  let plays = 0;
  const el = { currentTime: 3.2, play() { plays++; return Promise.resolve(); } };
  new AudioPlayer(el, null).playJump();
  assert.strictEqual(el.currentTime, 0);
  assert.strictEqual(plays, 1);
});

test("audio: playGameOver restarts from 0 and plays", () => {
  let plays = 0;
  const el = { currentTime: 1, play() { plays++; } };
  new AudioPlayer(null, el).playGameOver();
  assert.strictEqual(el.currentTime, 0);
  assert.strictEqual(plays, 1);
});

test("audio: survives a rejected play() promise", async () => {
  const el = { currentTime: 1, play: () => Promise.reject(new Error("autoplay")) };
  const p = new AudioPlayer(el, el);
  p.playJump();
  p.playGameOver();
  await new Promise((r) => setImmediate(r)); // an unhandled rejection would fail the run
});

test("audio: survives a synchronous throw from play()", () => {
  const el = { currentTime: 1, play() { throw new Error("boom"); } };
  const p = new AudioPlayer(el, el);
  assert.doesNotThrow(() => p.playJump());
  assert.doesNotThrow(() => p.playGameOver());
});

test("audio: null element is a no-op", () => {
  const p = new AudioPlayer(null, null);
  assert.doesNotThrow(() => p.playJump());
  assert.doesNotThrow(() => p.playGameOver());
});

// ---- Asset loader (Requirements 1.3, 1.4) ----

function makeEnv(behavior) {
  const created = [];
  const timers = [];
  const cleared = [];
  function make(kind) {
    return () => {
      const el = { kind, src: null };
      created.push(el);
      return el;
    };
  }
  const env = {
    createImage: make("image"),
    createAudio: make("audio"),
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: (h) => { cleared.push(h); }
  };
  env.load = (el) => behavior(el);
  return { env, created, timers, cleared };
}

// Wrap elements so that setting src triggers the behavior asynchronously.
function withBehavior(onSrc) {
  const ctx = makeEnv();
  const wrap = (create) => () => {
    const el = create();
    let src = null;
    Object.defineProperty(el, "src", {
      get: () => src,
      set: (v) => { src = v; onSrc(el); }
    });
    return el;
  };
  ctx.env.createImage = wrap(ctx.env.createImage);
  ctx.env.createAudio = wrap(ctx.env.createAudio);
  return ctx;
}

test("loader: requests the three assets/ paths and resolves elements", async () => {
  const cfg = createConfig();
  const { env, created } = withBehavior((el) => {
    setImmediate(() => (el.kind === "image" ? el.onload : el.oncanplaythrough)());
  });
  const res = await loadAssets(cfg, env);
  assert.deepStrictEqual(created.map((e) => e.src), [
    "assets/ghosty.png",
    "assets/jump.wav",
    "assets/game_over.wav"
  ]);
  assert.strictEqual(res.ghost, created[0]);
  assert.strictEqual(res.jump, created[1]);
  assert.strictEqual(res.over, created[2]);
});

test("loader: resolves null on error without throwing", async () => {
  const cfg = createConfig();
  const { env } = withBehavior((el) => setImmediate(() => el.onerror()));
  const res = await loadAssets(cfg, env);
  assert.deepStrictEqual(res, { ghost: null, jump: null, over: null });
});

test("loader: resolves null on timeout without throwing", async () => {
  const cfg = createConfig();
  const { env, timers } = withBehavior(() => {});
  const p = loadAssets(cfg, env);
  assert.strictEqual(timers.length, 3);
  timers.forEach((t) => {
    assert.strictEqual(t.ms, cfg.assets.loadTimeoutMs);
    t.fn();
  });
  assert.deepStrictEqual(await p, { ghost: null, jump: null, over: null });
});

test("loader: a factory that throws resolves null, others still load", async () => {
  const cfg = createConfig();
  const { env } = withBehavior((el) => setImmediate(() => el.onload && el.onload()));
  env.createAudio = () => { throw new Error("no audio"); };
  const res = await loadAssets(cfg, env);
  assert.notStrictEqual(res.ghost, null);
  assert.strictEqual(res.jump, null);
  assert.strictEqual(res.over, null);
});
