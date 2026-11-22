"use strict";

// language-menu-coins browser smoke test (Req 3.1, 5.5, 1.6).
// Runs only when Playwright and a browser are available; otherwise it is skipped.
const test = require("node:test");
const assert = require("node:assert");
const path = require("node:path");

const { createConfig } = require("../src/config.js");

test("lmc smoke: Menu renders, Instructions/Back work, language switch applies", async (t) => {
  let pw;
  try {
    pw = require("playwright");
  } catch (e) {
    t.skip("playwright not available");
    return;
  }
  let browser;
  try {
    browser = await pw.chromium.launch();
  } catch (e) {
    t.skip("browser not available");
    return;
  }
  try {
    const cfg = createConfig();
    const rects = cfg.ui.layout.rects;
    const page = await browser.newPage({ viewport: { width: 1000, height: 900 } });
    const errors = [];
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    page.on("pageerror", (e) => errors.push(String(e)));

    const url = "file:///" + path.resolve(__dirname, "../index.html").replace(/\\/g, "/");
    const started = Date.now();
    await page.goto(url);
    const canvas = page.locator("#game");
    await canvas.waitFor({ timeout: 1000 });

    // Everything is canvas-drawn: compare screenshots of a logical rect.
    const box = async () => {
      const b = await canvas.boundingBox();
      assert.ok(b && b.width > 0 && b.height > 0);
      return b;
    };
    const toPage = async (r) => {
      const b = await box();
      const sx = b.width / cfg.canvas.width;
      const sy = b.height / cfg.canvas.height;
      return { x: b.x + r.x * sx, y: b.y + r.y * sy, width: r.w * sx, height: r.h * sy };
    };
    const shot = async (r) => page.screenshot({ clip: await toPage(r) });
    const clickRect = async (id) => {
      const p = await toPage(rects[id]);
      await page.mouse.click(p.x + p.width / 2, p.y + p.height / 2);
      await page.waitForTimeout(150);
    };
    const full = { x: 0, y: 0, w: cfg.canvas.width, h: cfg.canvas.height };

    // Menu is drawn within 1 second: the Play button area differs from empty background.
    await page.waitForTimeout(Math.max(0, 1000 - (Date.now() - started)));
    const playShot = await shot(rects.play);
    const bgShot = await shot({ x: 0, y: rects.play.y - 40, w: rects.play.w, h: rects.play.h });
    assert.ok(!playShot.equals(bgShot), "Menu Play button should be drawn");
    const menuShot = await shot(full);

    // Instructions then Back.
    await clickRect("instructions");
    const instrShot = await shot(full);
    assert.ok(!instrShot.equals(menuShot), "Instructions screen should differ from Menu");
    await clickRect("back");
    const backShot = await shot(full);
    assert.ok(backShot.equals(menuShot) || !backShot.equals(instrShot), "Back should return to Menu");

    // Language switch: open the selector, pick the row for another language.
    const before = await shot(rects.selector);
    await clickRect("selector");
    const target = cfg.i18n.languages.indexOf("zh");
    await clickRect("lang" + target);
    const after = await shot(rects.selector);
    assert.ok(!after.equals(before), "selector should show the new Native_Name " + cfg.i18n.nativeNames.zh);
    const stored = await page.evaluate((k) => {
      try { return window.localStorage.getItem(k); } catch (e) { return null; }
    }, cfg.i18n.storageKey);
    if (stored !== null) assert.ok(String(stored).indexOf("zh") !== -1);

    assert.deepStrictEqual(errors, []);
  } finally {
    await browser.close();
  }
});
