"use strict";
// Feature: language-menu-coins. Unit tests for SpriteCache and Renderer with a spy 2D context.
const test = require("node:test");
const assert = require("node:assert");
const { createConfig } = require("../src/config.js");
require("../src/score.js");
const i18n = require("../src/i18n.js");
const pool = require("../src/pool.js");
const uiApi = require("../src/ui.js");
const { createWorld } = require("../src/world.js");
const { SpriteCache } = require("../src/sprites.js");
const { Renderer } = require("../src/renderer.js");

const cfg = createConfig();
const PR = 2;
const STYLE_PROPS = ["fillStyle", "strokeStyle", "lineWidth", "font", "globalAlpha", "shadowColor", "shadowBlur",
  "shadowOffsetX", "shadowOffsetY", "textAlign", "textBaseline"];
const FONT_SIZE = /(\d+(?:\.\d+)?)px/;

function fontSize(font) {
  const m = FONT_SIZE.exec(String(font));
  return m ? Number(m[1]) : 0;
}

// Realistic width: full-width CJK 1 em, combining marks 0, everything else 0.55 em.
function realisticWidth(text, size) {
  let em = 0;
  for (const ch of String(text)) {
    const cp = ch.codePointAt(0);
    if (/\p{M}/u.test(ch) || cp === 0x200d) continue;
    em += cp >= 0x2e80 && cp <= 0xffef ? 1 : 0.55;
  }
  return em * size;
}

// Spy context. measureText reads the size from the current font string.
function makeCtx(widthOf) {
  const calls = [];
  const sets = [];
  const texts = [];
  const state = {};
  const ctx = { calls, sets, texts, state };
  const methods = ["setTransform", "drawImage", "fillRect", "beginPath", "moveTo", "lineTo", "stroke", "fill",
    "arc", "arcTo", "ellipse", "closePath", "clearRect"];
  for (const m of methods) {
    ctx[m] = (...args) => { calls.push({ name: m, args }); };
  }
  ctx.fillText = (text, x, y) => {
    calls.push({ name: "fillText", args: [text, x, y] });
    texts.push({ text, font: state.font, x, y });
  };
  ctx.measureText = (text) => ({ width: widthOf(String(text), fontSize(state.font)) });
  for (const p of STYLE_PROPS) {
    Object.defineProperty(ctx, p, {
      set(v) { sets.push({ prop: p, value: v }); state[p] = v; },
      get() { return state[p]; }
    });
  }
  return ctx;
}

function makeFactory(widthOf) {
  const surfaces = [];
  const create = (w, h) => {
    const s = { w, h, ctx: makeCtx(widthOf), getContext() { return this.ctx; } };
    surfaces.push(s);
    return s;
  };
  return { create, surfaces };
}

const halfEm = (text, size) => text.length * size * 0.5;

function setup(lang = "en", widthOf = halfEm) {
  const world = createWorld(cfg, () => 0.5, 7, 12);
  const f = makeFactory(widthOf);
  const cache = new SpriteCache(cfg, f.create, PR, lang);
  cache.setClouds(world.clouds);
  cache.build(null);
  const ctx = makeCtx(widthOf);
  const renderer = new Renderer(cfg, ctx, cache, null);
  const ui = uiApi.createUi(cfg, lang);
  return { world, f, cache, ctx, renderer, ui };
}

function seqOf(ctx) {
  return ctx.calls.map((c) => (c.name === "drawImage" ? c.args[0] : c.name));
}

function addCoin(world, x, y) {
  const slot = world.coins.items.find((c) => !c.live);
  slot.live = true;
  slot.x = x;
  slot.y = y;
  world.coins.active += 1;
}

function textsOf(surface) {
  return surface.ctx.texts;
}

test("Menu draw order: background, clouds, Ghost, ground, buttons, selector, list", () => {
  const { world, cache, ctx, renderer, ui } = setup();
  ui.listOpen = true;
  ctx.calls.length = 0;
  renderer.draw(world, ui, 0);
  const s = cache.sprites;
  const seq = seqOf(ctx);
  const at = (x) => seq.indexOf(x);
  assert.strictEqual(seq[0], s.background);
  assert.ok(world.clouds.count > 0);
  const lastCloud = Math.max(...s.clouds.map(at));
  const ghostAt = at(s.ghost);
  const groundAt = at(cache.menuLayer(world.high, world.coinTotal));
  const playAt = at(s.buttons.play.normal);
  const instrAt = at(s.buttons.instructions.normal);
  const quitAt = at(s.buttons.quit.normal);
  const selAt = at(s.selector);
  const listAt = at(s.langList);
  assert.ok(0 < lastCloud && lastCloud < ghostAt);
  assert.ok(ghostAt < groundAt);
  assert.ok(groundAt < playAt && playAt < instrAt && instrAt < quitAt);
  assert.ok(quitAt < selAt && selAt < listAt);
  assert.strictEqual(seq.filter((x) => x === s.langList).length, 1);
  // Ground blit lands on the ground bar.
  assert.strictEqual(ctx.calls[groundAt === -1 ? 0 : groundAt].args[2], cfg.canvas.groundTop);
});

test("Menu without an open list does not draw the list", () => {
  const { world, cache, ctx, renderer, ui } = setup();
  ctx.calls.length = 0;
  renderer.draw(world, ui, 0);
  assert.ok(!seqOf(ctx).includes(cache.sprites.langList));
});

test("coins are drawn after pipes and before the Ghost", () => {
  const { world, cache, ctx, renderer, ui } = setup();
  uiApi.toRound(ui);
  world.state = "Playing";
  for (const [x, top] of [[200, 150], [380, 220]]) {
    const p = pool.acquire(world.pipes);
    p.x = x; p.gapTop = top; p.passed = false;
  }
  addCoin(world, 240, 230);
  addCoin(world, 420, 300);
  ctx.calls.length = 0;
  renderer.draw(world, ui, 0);
  const s = cache.sprites;
  const seq = seqOf(ctx);
  const coinAt = seq.map((x, i) => (x === s.coin ? i : -1)).filter((i) => i >= 0);
  assert.strictEqual(coinAt.length, 2);
  assert.ok(Math.max(...coinAt.map(() => seq.lastIndexOf(s.pipeCap))) < Math.min(...coinAt));
  assert.ok(seq.lastIndexOf(s.pipeBody) < Math.min(...coinAt));
  assert.ok(Math.max(...coinAt) < seq.indexOf(s.ghost));
  const first = ctx.calls[coinAt[0]].args;
  assert.strictEqual(first[3], 2 * cfg.coins.radius);
});

test("labels use the current language and Native_Names use their own font", () => {
  const { cache, f } = setup("zh");
  const s = cache.sprites;
  assert.strictEqual(textsOf(s.buttons.play.normal)[0].text, i18n.text(cfg, "zh", "menuPlay"));
  assert.strictEqual(textsOf(s.buttons.quit.focused)[0].text, i18n.text(cfg, "zh", "menuQuit"));
  assert.ok(textsOf(s.buttons.play.normal)[0].font.includes(cfg.i18n.families.zh));
  assert.strictEqual(textsOf(s.goodbye)[0].text, i18n.text(cfg, "zh", "goodbye"));
  // Selector shows the current language's name in that language's family.
  const sel = textsOf(s.selector)[0];
  assert.strictEqual(sel.text, cfg.i18n.nativeNames.zh);
  assert.ok(sel.font.includes(cfg.i18n.families.zh));
  // The list shows every Native_Name in its own family, whatever the current language.
  const rows = textsOf(s.langList);
  assert.strictEqual(rows.length, cfg.i18n.languages.length);
  cfg.i18n.languages.forEach((code, i) => {
    assert.strictEqual(rows[i].text, cfg.i18n.nativeNames[code]);
    assert.ok(rows[i].font.includes(cfg.i18n.families[code]), code + " row font");
  });
  assert.ok(f.surfaces.length > 0);
  // Changing the language changes the labels.
  cache.setLanguage("en");
  assert.strictEqual(textsOf(cache.sprites.buttons.play.normal)[0].text, "Play");
  assert.strictEqual(textsOf(cache.sprites.selector)[0].text, cfg.i18n.nativeNames.en);
});

test("setLanguage rebuilds only language-dependent sprites", () => {
  const { cache, f } = setup("en");
  const s = cache.sprites;
  const fixed = ["background", "pipeBody", "pipeCap", "ghost", "ground", "coin"];
  const fixedBefore = fixed.map((k) => s[k]);
  const cloudsBefore = s.clouds.slice();
  const lang = ["readyOverlay", "gameOverOverlay", "selector", "langList", "instructions", "goodbye"];
  const langBefore = lang.map((k) => s[k]);
  const buttonsBefore = Object.keys(s.buttons).map((id) => [s.buttons[id].normal, s.buttons[id].focused]);
  const count = f.surfaces.length;
  cache.setLanguage("th");
  fixed.forEach((k, i) => assert.strictEqual(cache.sprites[k], fixedBefore[i], k + " must be kept"));
  assert.deepStrictEqual(cache.sprites.clouds, cloudsBefore);
  lang.forEach((k, i) => assert.notStrictEqual(cache.sprites[k], langBefore[i], k + " must be rebuilt"));
  Object.keys(cache.sprites.buttons).forEach((id, i) => {
    assert.notStrictEqual(cache.sprites.buttons[id].normal, buttonsBefore[i][0]);
    assert.notStrictEqual(cache.sprites.buttons[id].focused, buttonsBefore[i][1]);
  });
  const expected = lang.length + 2 * Object.keys(cache.sprites.buttons).length;
  assert.strictEqual(f.surfaces.length - count, expected);
});

test("setLanguage makes dynamic layers re-render with the new language", () => {
  const { cache } = setup("en");
  cache.menuLayer(7, 12);
  const menuSurface = cache._menuSurface;
  assert.ok(textsOf(menuSurface).some((t) => t.text === "High: 7"));
  cache.setLanguage("zh");
  cache.menuLayer(7, 12);
  const last = textsOf(cache._menuSurface).slice(-2).map((t) => t.text);
  assert.deepStrictEqual(last, [
    i18n.text(cfg, "zh", "highLabel").replace(/^[\s|]+/, "") + "7",
    i18n.text(cfg, "zh", "coinTotalLabel") + "12"
  ]);
});

test("score layer re-renders when only coinCount changes", () => {
  const { world, cache, ctx, renderer, ui } = setup();
  uiApi.toRound(ui);
  world.score = 3;
  world.coinCount = 1;
  renderer.draw(world, ui, 0);
  const surface = cache._scoreSurface;
  const rendered = () => textsOf(surface).length;
  const base = rendered();
  assert.ok(base > 0);
  for (let i = 0; i < 20; i++) renderer.draw(world, ui, 0);
  assert.strictEqual(rendered(), base);
  world.coinCount = 2;
  renderer.draw(world, ui, 0);
  assert.ok(rendered() > base);
  const after = rendered();
  renderer.draw(world, ui, 0);
  assert.strictEqual(rendered(), after);
  assert.ok(textsOf(surface).slice(base).some((t) => t.text.includes("2")));
  assert.ok(ctx.calls.length > 0);
});

test("Menu shows High_Score and Coin_Total in the ground area", () => {
  const { world, cache, renderer, ui } = setup();
  world.high = 7;
  world.coinTotal = 12;
  renderer.draw(world, ui, 0);
  const texts = textsOf(cache._menuSurface).map((t) => t.text);
  assert.deepStrictEqual(texts, ["High: 7", "Total coins: 12"]);
  world.coinTotal = 13;
  renderer.draw(world, ui, 0);
  assert.ok(textsOf(cache._menuSurface).map((t) => t.text).includes("Total coins: 13"));
});

test("GameOver shows round coins and Coin_Total after the overlay and before the Quit button", () => {
  const { world, cache, ctx, renderer, ui } = setup();
  uiApi.toRound(ui);
  world.state = "GameOver";
  world.coinCount = 3;
  world.coinTotal = 15;
  ctx.calls.length = 0;
  renderer.draw(world, ui, 0);
  const s = cache.sprites;
  const seq = seqOf(ctx);
  const layerAt = seq.indexOf(cache._overSurface.surface);
  assert.ok(seq.indexOf(s.gameOverOverlay) >= 0);
  assert.ok(seq.indexOf(s.gameOverOverlay) < layerAt);
  assert.ok(layerAt < seq.indexOf(s.buttons.quitRound.normal));
  assert.deepStrictEqual(textsOf(cache._overSurface).map((t) => t.text), ["Coins: 3", "Total coins: 15"]);
});

test("focus outline is drawn on the focused button only", () => {
  const { world, cache, ctx, renderer, ui } = setup();
  const s = cache.sprites;
  ui.focus = 1;
  ctx.calls.length = 0;
  renderer.draw(world, ui, 0);
  const seq = seqOf(ctx);
  assert.ok(seq.includes(s.buttons.instructions.focused));
  assert.ok(!seq.includes(s.buttons.instructions.normal));
  assert.ok(seq.includes(s.buttons.play.normal) && !seq.includes(s.buttons.play.focused));
  assert.ok(seq.includes(s.buttons.quit.normal) && !seq.includes(s.buttons.quit.focused));
  // The focus variant carries the focus colour and width; the normal one the border.
  const strokeOf = (surface) => {
    const sets = surface.ctx.sets;
    return {
      color: sets.filter((x) => x.prop === "strokeStyle").pop().value,
      width: sets.filter((x) => x.prop === "lineWidth").pop().value
    };
  };
  assert.deepStrictEqual(strokeOf(s.buttons.instructions.focused),
    { color: cfg.colors.buttonFocus, width: cfg.ui.button.focusWidth });
  assert.deepStrictEqual(strokeOf(s.buttons.instructions.normal),
    { color: cfg.colors.buttonBorder, width: cfg.ui.button.borderWidth });
  // Instructions screen focuses Back.
  uiApi.toRound(ui);
  ui.screen = "Instructions";
  ui.focus = 0;
  ctx.calls.length = 0;
  renderer.draw(world, ui, 0);
  assert.ok(seqOf(ctx).includes(s.buttons.back.focused));
});

test("no default string needs the minimum font size in any language", () => {
  const min = cfg.ui.fit.minFontPx;
  for (const lang of cfg.i18n.languages) {
    const { cache, f } = setup(lang, realisticWidth);
    cache.menuLayer(99999, 123456);
    cache.gameOverLayer(12345, 123456);
    cache.scoreLayer(123, 456, 789);
    let checked = 0;
    for (const surface of f.surfaces) {
      for (const t of surface.ctx.texts) {
        checked += 1;
        assert.ok(fontSize(t.font) > min, `${lang}: "${t.text}" uses ${t.font}`);
      }
    }
    assert.ok(checked > 20, lang + " produced text");
  }
});

test("1,000 draw calls create no surface (Menu, Round, GameOver)", () => {
  const { world, f, renderer, ui } = setup();
  const warm = () => {
    renderer.draw(world, ui, 0);
    uiApi.toRound(ui);
    renderer.draw(world, ui, 0);
    world.state = "GameOver";
    renderer.draw(world, ui, 0);
    uiApi.toMenu(ui);
    ui.listOpen = true;
  };
  warm();
  const before = f.surfaces.length;
  for (let i = 0; i < 1000; i++) renderer.draw(world, ui, i);
  uiApi.toRound(ui);
  for (let i = 0; i < 1000; i++) renderer.draw(world, ui, i);
  assert.strictEqual(f.surfaces.length, before);
});
