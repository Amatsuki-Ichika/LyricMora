// @ts-check
const { test, expect } = require("@playwright/test");

async function freshPage(page) {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator("#empty-state")).toBeVisible();
}

async function loadDemo(page) {
  await page.locator("#empty-demo").click();
  await expect(page.locator("#project-count")).toContainText("8 行", { timeout: 6000 });
  await expect(page.locator(".word")).toHaveCount(40);
}

const HQ_ORIGIN = "http://127.0.0.1:8765";

/** Stub the local high-precision service so correction flows can be tested offline. */
async function mockHq(page, options = {}) {
  const ready = options.ready !== false;
  await page.route(HQ_ORIGIN + "/api/ping", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify(ready ? { ok: true, device: "cuda:0" } : { ok: false, error: "not running" })
    })
  );
  await page.route(HQ_ORIGIN + "/api/align", async (route) => {
    const body = (route.request().postDataBuffer() || Buffer.from("")).toString("utf8");
    const marker = 'name="project"';
    const at = body.indexOf(marker);
    let project = { lines: [] };
    if (at >= 0) {
      const start = body.indexOf("\r\n\r\n", at);
      const boundary = body.indexOf("\r\n--", start + 4);
      if (start >= 0 && boundary > start) project = JSON.parse(body.slice(start + 4, boundary));
    }
    const updates = [];
    for (const line of project.lines || []) {
      for (const w of line.words || []) {
        if (w.locked || w.manual) continue;
        updates.push({
          id: w.id,
          lineId: line.id,
          start: w.start + 0.12,
          end: w.end + 0.12,
          conf: 0.9,
          source: "ctc",
          shift: 0.12
        });
      }
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify({
        updates,
        repeats: [],
        stats: { engine: "ctc", mms: true, uncertain: 0, changed: updates.length },
        engine: "ctc"
      })
    });
  });
}

function overlaps(a, b) {
  return !(a.right <= b.left + 0.5 || a.left >= b.right - 0.5 || a.bottom <= b.top + 0.5 || a.top >= b.bottom - 0.5);
}

test.describe("LyricMora UI acceptance", () => {
  /** @type {string[]} */
  let pageErrors;

  test.beforeEach(async ({ page }) => {
    pageErrors = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));
    await freshPage(page);
  });

  test.afterEach(async () => {
    expect(pageErrors).toEqual([]);
  });

  test("topbar actions from load to help are right-aligned", async ({ page }) => {
    await loadDemo(page);
    const g = await page.evaluate(() => {
      const top = document.getElementById("topbar").getBoundingClientRect();
      const actions = document.querySelector(".topbar-actions").getBoundingClientRect();
      const help = document.getElementById("btn-help").getBoundingClientRect();
      const load = document.getElementById("btn-load-audio").getBoundingClientRect();
      return {
        topRight: top.right,
        actionsRight: actions.right,
        helpRight: help.right,
        loadLeft: load.left,
        viewport: innerWidth
      };
    });
    // Topbar has 16px right padding at sm+; the help button should touch it.
    expect(Math.abs(g.helpRight - (g.topRight - 16))).toBeLessThanOrEqual(1);
    expect(Math.abs(g.actionsRight - (g.topRight - 16))).toBeLessThanOrEqual(1);
    expect(g.loadLeft).toBeGreaterThan(g.viewport * 0.5);
  });

  test("empty state teaches the workflow and loads the demo project", async ({ page }) => {
    await expect(page.locator(".brand-name")).toHaveText("LyricMora");
    await expect(page.locator("#empty-state h2")).toContainText("把歌词放进一条连续时间轴");
    await page.locator("#empty-help").click();
    await expect(page.locator('[role="dialog"]')).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#empty-help")).toBeFocused();

    await loadDemo(page);
    await expect(page.locator("#empty-state")).toBeHidden();
    await expect(page.locator("#project-title")).toHaveValue("示例 · 回声");
    await expect(page).toHaveTitle(/^LyricMora /);
  });

  test("skip link reaches the timeline and page zoom stays enabled", async ({ page }) => {
    await page.keyboard.press("Tab");
    const skip = page.locator(".skip-link");
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await page.keyboard.press("Enter");
    await expect(page.locator("#timeline")).toBeFocused();

    const viewport = await page.locator('meta[name="viewport"]').getAttribute("content");
    expect(viewport).toContain("viewport-fit=cover");
    expect(viewport).not.toContain("maximum-scale");
  });

  test("controls use Lucide SVG icons with accessible names", async ({ page }) => {
    await loadDemo(page);
    const audit = await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll("button"));
      const visible = buttons.filter((b) => b.offsetParent !== null);
      const glyphIcons = visible.filter((b) => /^[?×−+♩あ]$/.test((b.textContent || "").trim()));
      const unnamed = visible.filter((b) => {
        const label = (b.getAttribute("aria-label") || "").trim();
        const text = (b.textContent || "").trim();
        return !label && !text;
      });
      const svgIcons = visible.filter((b) => b.querySelector("svg")).length;
      return { glyphIcons: glyphIcons.length, unnamed: unnamed.length, svgIcons };
    });
    expect(audit.glyphIcons).toBe(0);
    expect(audit.unnamed).toBe(0);
    expect(audit.svgIcons).toBeGreaterThan(12);
  });

  test("tooltip delays first, hands off instantly, and export menu is keyboard-operable", async ({ page }) => {
    await loadDemo(page);

    await page.locator("#btn-romaji").hover();
    const firstTip = page.locator('[role="tooltip"][data-state="delayed-open"]');
    await expect(firstTip).toContainText("罗马音");

    await page.locator("#btn-correct").hover();
    const instantTip = page.locator('[role="tooltip"][data-state="instant-open"]');
    await expect(instantTip).toContainText("智能修正");

    await page.locator("#btn-export").focus();
    await page.keyboard.press("ArrowDown");
    const menu = page.locator("#export-menu");
    await expect(menu).toBeVisible();
    await expect(menu).toHaveAttribute("data-instant", "true");
    await expect(menu.locator('[role="menuitem"]').first()).toBeFocused();
    await expect(menu.locator('[role="menuitem"]').first()).toContainText("Enhanced LRC");

    await page.keyboard.press("ArrowDown");
    await expect(menu.locator('[role="menuitem"]').nth(1)).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0, { timeout: 2000 });
    await expect(page.locator("#btn-export")).toBeFocused();

    await expect(page.locator("#btn-play")).toHaveAttribute("aria-label", "播放");
    await expect(page.locator("#time-current")).toHaveText("00:00.00");
  });

  test("export menu stays inside the viewport and downloads a lyric file", async ({ page }) => {
    await loadDemo(page);
    await page.setViewportSize({ width: 390, height: 700 });
    await page.locator("#btn-export").click();
    const menu = page.locator("#export-menu");
    await expect(menu).toBeVisible();
    const box = await menu.boundingBox();
    expect(box).not.toBeNull();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390 + 0.5);
    expect(box.y + box.height).toBeLessThanOrEqual(700 + 0.5);

    const downloadPromise = page.waitForEvent("download");
    await menu.locator('[role="menuitem"]').first().click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.lrc$/);
    await expect(page.locator('[data-sonner-toast][data-front="true"]')).toContainText("已导出 Enhanced LRC");
  });

  test("word selection, inspector edit, and lock undo", async ({ page }) => {
    await loadDemo(page);
    await page.locator(".word").first().click();
    await expect(page.locator("#inspector")).toBeVisible();
    await expect(page.locator("#insp-text")).toHaveValue("夜色");

    await page.locator("#insp-text").fill("夜幕");
    await page.locator("#insp-text").press("Enter");
    await expect(page.locator(".word").first()).toContainText("夜幕");

    await page.keyboard.press("k");
    await expect(page.locator("#btn-lock-word")).toHaveText("已锁定");

    await page.keyboard.press("Control+z");
    await expect(page.locator("#btn-lock-word")).toHaveText("锁定时间");
  });

  test("sortable word order list reorders words by keyboard with dnd-kit", async ({ page }) => {
    await loadDemo(page);
    await page.locator(".word").first().click();
    const rows = page.locator('#inspector ul[aria-label="本行字序"] li');
    await expect(rows).toHaveCount(5);
    await expect(rows.first()).toContainText("夜色");

    const handle = page.locator('#inspector button[aria-label^="拖动调整「窗棂」"]');
    await handle.focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Space");

    await expect(rows.first()).toContainText("窗棂");
    await expect(rows.first()).toContainText("0.90s");
    await expect(rows.nth(1)).toContainText("夜色");
    await expect(page.locator("#insp-text")).toHaveValue("窗棂");

    await page.keyboard.press("Control+z");
    await expect(page.locator('#inspector ul[aria-label="本行字序"] li').first()).toContainText("夜色");
  });

  test("interface switches between Chinese and English and remembers the choice", async ({ page }) => {
    await loadDemo(page);
    await expect(page.locator("#btn-add-line")).toContainText("新增行");
    await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
    await page.locator("#btn-locale").click();
    await expect(page.locator("#btn-add-line")).toContainText("Add line");
    await expect(page.locator("#btn-romaji")).toContainText("Romaji");
    await expect(page.locator("#btn-correct")).toContainText("Correct");
    await expect(page.locator("#btn-detect")).toContainText("Detect");
    await expect(page.locator("#btn-load-audio")).toHaveAttribute("aria-label", "Audio");
    await expect(page.locator("#btn-help")).toHaveAttribute("aria-label", "Keyboard shortcuts & help");
    await expect(page.locator("#project-count")).toContainText("8 lines");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");

    await page.locator("#btn-correct").click();
    const setup = page.locator('.modal[role="dialog"]');
    await expect(setup.locator("h2")).toHaveText("Smart-correct word timing");
    await expect(setup.getByText("Local high accuracy", { exact: true })).toBeVisible();
    await expect(setup.getByText("Correction scope", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator('.modal[role="dialog"]')).toHaveCount(0, { timeout: 2000 });

    await page.reload();
    await expect(page.locator("#btn-add-line")).toContainText("Add line");
    await page.locator("#btn-locale").click();
    await expect(page.locator("#btn-add-line")).toContainText("新增行");
    await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
  });

  test("English is the default for English browsers and localizes the demo", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "en-US" });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.goto("http://127.0.0.1:8791/");
    await expect(page.locator("#empty-state h2")).toContainText("Put your lyrics on one continuous timeline");
    await expect(page.locator("#empty-demo")).toContainText("Load demo");
    await page.locator("#empty-demo").click();
    await expect(page.locator(".word").first()).toContainText("Night");
    await expect(page.locator("#project-title")).toHaveValue("Demo · Echo");
    await expect(page.locator("#project-count")).toContainText("8 lines · 40 words");
    await expect(page.locator("#lyrics-hud")).toBeVisible();
    await page.locator(".line-chip").nth(1).click();
    await expect(page.locator('[data-slot="hud-current"]:not([inert])')).toContainText("Lamplight casts shadows stretching long");
    await page.locator("#btn-stop").click();
    expect(errors).toEqual([]);
    await context.close();
  });

  test("help dialog is accessible, traps focus, and restores focus on close", async ({ page }) => {
    await page.locator("#btn-help").click();
    const dialog = page.locator('.modal[role="dialog"]');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute("aria-modal", "true");
    await expect(dialog).toHaveAttribute("aria-labelledby", /.+/);
    await expect(page.locator('[role="dialog"] h2')).toHaveText("快捷键与操作");

    for (let i = 0; i < 10; i++) {
      await page.keyboard.press("Tab");
      const inside = await page.evaluate(() => !!document.activeElement.closest('[role="dialog"]'));
      expect(inside, "Tab " + i + " stays inside dialog").toBe(true);
    }
    await page.keyboard.press("Shift+Tab");
    expect(await page.evaluate(() => !!document.activeElement.closest('[role="dialog"]'))).toBe(true);

    await page.keyboard.press("Escape");
    await expect(page.locator('[role="dialog"]')).toHaveCount(0, { timeout: 2000 });
    await expect(page.locator("#btn-help")).toBeFocused();
  });

  test("local HQ correction shows preview with Recharts chart and applies changes", async ({ page }) => {
    await mockHq(page);
    await loadDemo(page);
    await page.locator("#btn-correct").click();
    const setup = page.locator('.modal[role="dialog"]');
    await expect(setup).toBeVisible();
    await expect(setup.locator("h2")).toHaveText("智能修正逐字时间");
    await expect(setup.getByText("已连接", { exact: true })).toBeVisible();
    await expect(setup.getByText("浏览器快速")).toHaveCount(0);
    await expect(page.locator("#corr-run")).toBeEnabled();
    await page.locator("#corr-run").click();

    const preview = page.locator(".corr-preview-modal");
    await expect(preview).toBeVisible({ timeout: 15000 });
    await expect(preview.locator("h2")).toHaveText("修正预览");
    await expect(preview.locator(".corr-preview-summary")).toContainText("本地高精度");
    await expect(preview.locator(".corr-preview-line")).toHaveCount(8);

    await page.locator("#corr-all").click();
    await expect(page.locator("#corr-apply")).toContainText("应用选中（");

    await page.getByRole("tab", { name: "位移分布" }).click();
    await expect(preview.locator("figure svg.recharts-surface")).toBeVisible();
    await expect(preview.locator("figure figcaption")).toContainText("300ms");

    await page.getByRole("tab", { name: "逐行改动" }).click();
    await page.locator("#corr-apply").click();
    await expect(page.locator(".corr-preview-modal")).toHaveCount(0, { timeout: 2000 });
    await expect(page.locator('[data-sonner-toast][data-front="true"]')).toContainText("已应用");
    await expect(page.locator("#btn-undo")).toBeEnabled();

    await page.keyboard.press("Control+z");
    await expect(page.locator(".word").first()).toBeVisible();
  });

  test("correction requires the local high-precision service", async ({ page }) => {
    await mockHq(page, { ready: false });
    await loadDemo(page);
    await page.locator("#btn-correct").click();
    const setup = page.locator('.modal[role="dialog"]');
    await expect(setup).toBeVisible();
    await expect(setup.getByText("未连接", { exact: true })).toBeVisible();
    await expect(setup.getByText("未检测到本地高精度服务")).toBeVisible();
    await expect(page.locator("#corr-recheck")).toBeVisible();
    await expect(page.locator("#corr-run")).toBeDisabled();
    await expect(setup.getByText("浏览器快速")).toHaveCount(0);
  });

  test("three-line lyric HUD stays in normal flow and never covers other elements", async ({ page }) => {
    await loadDemo(page);
    const hud = page.locator("#lyrics-hud");
    await expect(hud).toBeVisible();
    await expect(hud).toHaveAttribute("data-line-count", "3");
    await expect(hud.locator('[data-slot^="hud-"]')).toHaveCount(3);

    const geometry = await page.evaluate(() => {
      const pick = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
      };
      return {
        toolbar: pick("#timeline-toolbar"),
        hud: pick("#lyrics-hud"),
        timeline: pick("#timeline"),
        player: pick("#player"),
        topbar: pick("#topbar")
      };
    });
    expect(geometry.hud.height).toBeLessThanOrEqual(140);
    expect(geometry.hud.top).toBeGreaterThanOrEqual(geometry.toolbar.bottom - 0.5);
    expect(geometry.hud.bottom).toBeLessThanOrEqual(geometry.timeline.top + 0.5);
    expect(overlaps(geometry.hud, geometry.toolbar)).toBe(false);
    expect(overlaps(geometry.hud, geometry.timeline)).toBe(false);
    expect(overlaps(geometry.hud, geometry.player)).toBe(false);
    expect(overlaps(geometry.hud, geometry.topbar)).toBe(false);

    await page.locator(".line-chip").nth(1).click();
    await expect(page.locator('[data-slot="hud-prev"]:not([inert])')).toContainText("夜色沿着窗棂慢慢落下");
    await expect(page.locator('[data-slot="hud-current"]:not([inert])')).toContainText("灯火把影子拉得很长");
    await expect(page.locator('[data-slot="hud-next"]:not([inert])')).toContainText("我把心事写进风里");
    await page.locator("#btn-stop").click();

    await page.locator(".word").first().click();
    await expect(page.locator("#inspector")).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => Number(getComputedStyle(document.getElementById("inspector")).opacity)))
      .toBeGreaterThan(0.99);
    const sideBySide = await page.evaluate(() => {
      const h = document.getElementById("lyrics-hud").getBoundingClientRect();
      const i = document.getElementById("inspector").getBoundingClientRect();
      const t = document.getElementById("timeline").getBoundingClientRect();
      return {
        hud: { left: h.left, right: h.right, top: h.top, bottom: h.bottom },
        inspector: { left: i.left, right: i.right, top: i.top, bottom: i.bottom },
        timeline: { left: t.left, right: t.right, top: t.top, bottom: t.bottom }
      };
    });
    expect(overlaps(sideBySide.hud, sideBySide.inspector)).toBe(false);
    expect(sideBySide.inspector.top).toBeGreaterThanOrEqual(sideBySide.hud.bottom - 0.5);
    expect(sideBySide.inspector.top).toBeGreaterThanOrEqual(sideBySide.timeline.top - 0.5);
    expect(sideBySide.inspector.bottom).toBeLessThanOrEqual(sideBySide.timeline.bottom + 0.5);
    expect(sideBySide.inspector.right).toBeLessThanOrEqual(sideBySide.timeline.right + 0.5);

    await page.locator("#btn-lyrics").click();
    await expect(page.locator("#lyrics-hud")).toHaveCount(0);
    const afterHide = await page.evaluate(() => {
      const t = document.getElementById("timeline-toolbar").getBoundingClientRect();
      const tl = document.getElementById("timeline").getBoundingClientRect();
      return { toolbarBottom: t.bottom, timelineTop: tl.top };
    });
    expect(Math.abs(afterHide.toolbarBottom - afterHide.timelineTop)).toBeLessThanOrEqual(1);
  });

  test("opening the inspector overlays the timeline without moving the main page", async ({ page }) => {
    await loadDemo(page);
    const read = () =>
      page.evaluate(() => {
        const pick = (sel) => {
          const r = document.querySelector(sel).getBoundingClientRect();
          return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
        };
        return {
          toolbar: pick("#timeline-toolbar"),
          hud: pick("#lyrics-hud"),
          timeline: pick("#timeline"),
          firstWord: pick(".word"),
          scroller: {
            scrollLeft: document.getElementById("scroller").scrollLeft,
            clientWidth: document.getElementById("scroller").clientWidth
          }
        };
      });
    const before = await read();
    await page.locator(".word").first().click();
    await expect(page.locator("#inspector")).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => Number(getComputedStyle(document.getElementById("inspector")).opacity)))
      .toBeGreaterThan(0.99);
    await page.waitForTimeout(250);
    const after = await read();
    for (const key of ["toolbar", "hud", "timeline", "firstWord", "scroller"]) {
      expect(after[key], key + " unchanged when inspector opens").toEqual(before[key]);
    }
  });

  test("three-line HUD fits on a narrow phone without covering controls", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "zh-CN" });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.goto("http://127.0.0.1:8791/");
    await page.locator("#empty-demo").click();
    await expect(page.locator("#lyrics-hud")).toBeVisible();
    const g = await page.evaluate(() => {
      const pick = (sel) => {
        const r = document.querySelector(sel).getBoundingClientRect();
        return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
      };
      return { toolbar: pick("#timeline-toolbar"), hud: pick("#lyrics-hud"), timeline: pick("#timeline"), player: pick("#player"), docW: document.documentElement.scrollWidth, winW: innerWidth };
    });
    expect(g.docW).toBeLessThanOrEqual(g.winW);
    expect(g.hud.height).toBeLessThanOrEqual(124);
    expect(g.hud.top).toBeGreaterThanOrEqual(g.toolbar.bottom - 0.5);
    expect(g.hud.bottom).toBeLessThanOrEqual(g.timeline.top + 0.5);
    expect(g.hud.left).toBeGreaterThanOrEqual(0);
    expect(g.hud.right).toBeLessThanOrEqual(390 + 0.5);
    expect(overlaps(g.hud, g.toolbar)).toBe(false);
    expect(overlaps(g.hud, g.timeline)).toBe(false);
    expect(overlaps(g.hud, g.player)).toBe(false);
    expect(errors).toEqual([]);
    await context.close();
  });

  test("narrow viewports keep toolbar usable without page overflow", async ({ browser }) => {
    for (const width of [390, 320]) {
      const context = await browser.newContext({ viewport: { width, height: 844 }, locale: "zh-CN" });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (err) => errors.push(err.message));
      await page.goto("http://127.0.0.1:8791/");
      await expect(page.locator("#empty-state")).toBeVisible();
      await page.locator("#empty-demo").click();
      await expect(page.locator(".word")).toHaveCount(40);

      const layout = await page.evaluate(() => ({
        docWidth: document.documentElement.scrollWidth,
        winWidth: window.innerWidth,
        toolbarScroll: document.querySelector("#timeline-toolbar").scrollWidth,
        toolbarClient: document.querySelector("#timeline-toolbar").clientWidth,
        topScroll: document.getElementById("topbar").scrollWidth,
        topClient: document.getElementById("topbar").clientWidth
      }));
      expect(layout.docWidth).toBeLessThanOrEqual(layout.winWidth);
      expect(layout.toolbarScroll).toBeLessThanOrEqual(layout.toolbarClient + 1);
      expect(layout.topScroll).toBeLessThanOrEqual(layout.topClient + 1);
      await expect(page.locator("#btn-load-audio")).toBeVisible();
      await expect(page.locator("#btn-export")).toBeVisible();
      await expect(page.locator("#btn-help")).toBeVisible();
      expect(errors).toEqual([]);
      await context.close();
    }
  });

  test("reduced motion removes spatial movement but keeps dialogs legible", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await loadDemo(page);
    await page.locator("#btn-help").click();
    const modal = page.locator(".modal");
    await expect(modal).toBeVisible();
    const style = await modal.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { transform: cs.transform, opacity: cs.opacity };
    });
    expect(style.transform).toBe("none");
    await expect.poll(async () => Number(await modal.evaluate((el) => getComputedStyle(el).opacity))).toBeGreaterThan(0.99);
    const hudTransform = await page.locator("#lyrics-hud").evaluate((el) => getComputedStyle(el).transform);
    expect(hudTransform).toBe("none");
    await page.keyboard.press("Escape");
    await expect(page.locator(".modal")).toHaveCount(0, { timeout: 2000 });
  });

  test("toggles and Radix sliders survive state changes", async ({ page }) => {
    await loadDemo(page);
    // Spectrum background and the big-playhead toggle were removed; the big
    // playhead is always on and cannot be hidden.
    await expect(page.locator("#btn-spectrum")).toHaveCount(0);
    await expect(page.locator("#btn-playhead")).toHaveCount(0);
    const playhead = page.locator("#playhead");
    await expect(playhead).toHaveCSS("opacity", "1");
    await page.keyboard.press("p");
    await expect(playhead).toHaveCSS("opacity", "1");

    const romaji = page.locator("#btn-romaji");
    await romaji.hover();
    await expect(page.locator('[role="tooltip"]')).toContainText("罗马音");
    await romaji.click();
    await page.mouse.move(600, 400);
    await expect(romaji).toHaveAttribute("aria-pressed", "true");

    const volume = page.getByRole("slider", { name: "音量", exact: true });
    await expect(volume).toBeVisible();
    await volume.focus();
    await page.keyboard.press("End");
    await expect(volume).toHaveAttribute("aria-valuenow", "100");
    await page.keyboard.press("Home");
    await expect(volume).toHaveAttribute("aria-valuenow", "0");
    await page.locator("#btn-mute").click();
    await expect(page.locator("#btn-mute")).toHaveAttribute("aria-pressed", "true");

    const zoom = page.getByRole("slider", { name: "时间轴缩放" });
    await zoom.focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#zoom-label")).toHaveText("91");
  });

  test("pointer-focused controls and sliders do not swallow global shortcuts", async ({ page }) => {
    await loadDemo(page);

    // A pointer click leaves the toggle focused; Space must still toggle playback.
    const lyrics = page.locator("#btn-lyrics");
    await expect(lyrics).toHaveAttribute("aria-pressed", "true");
    await lyrics.click();
    await expect(lyrics).toHaveAttribute("aria-pressed", "false");
    await page.keyboard.press("Space");
    await expect(page.locator("#btn-play")).toHaveAttribute("aria-label", "暂停");
    await expect(lyrics).toHaveAttribute("aria-pressed", "false");
    await page.keyboard.press("Space");
    await expect(page.locator("#btn-play")).toHaveAttribute("aria-label", "播放");

    // A focused slider only keeps its own arrow / Home / End / Page keys.
    const zoom = page.getByRole("slider", { name: "时间轴缩放" });
    await zoom.focus();
    await page.keyboard.press("m");
    await expect(page.locator("#btn-mute")).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("m");
    await expect(page.locator("#btn-mute")).toHaveAttribute("aria-pressed", "false");
    await page.keyboard.press("Space");
    await expect(page.locator("#btn-play")).toHaveAttribute("aria-label", "暂停");
    await page.keyboard.press("Space");
    await expect(page.locator("#btn-play")).toHaveAttribute("aria-label", "播放");
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#zoom-label")).toHaveText("91");

    // Keyboard-focused controls still activate natively.
    await page.locator("#btn-help").focus();
    await page.keyboard.press("Space");
    await expect(page.locator('.modal[role="dialog"]')).toBeVisible();
  });

  test("Space activates focused controls natively and toggles playback on the timeline", async ({ page }) => {
    await loadDemo(page);
    await page.locator("#btn-help").focus();
    await page.keyboard.press("Space");
    await expect(page.locator('.modal[role="dialog"]')).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#btn-help")).toBeFocused();

    await page.locator("#timeline").click({ position: { x: 20, y: 300 } });
    await page.keyboard.press("Space");
    await expect(page.locator("#btn-play")).toHaveAttribute("aria-label", "暂停");
    await page.keyboard.press("Space");
    await expect(page.locator("#btn-play")).toHaveAttribute("aria-label", "播放");
  });

  test("button labels stay visible on moderately narrow desktop windows", async ({ page }) => {
    await loadDemo(page);
    for (const width of [1440, 1280, 1024, 900]) {
      await page.setViewportSize({ width, height: 800 });
      await page.waitForTimeout(100);
      const g = await page.evaluate(() => {
        const textVisible = (id) => {
          const btn = document.getElementById(id);
          if (!btn) return false;
          const span = btn.querySelector("span");
          if (!span) return false;
          const r = span.getBoundingClientRect();
          return getComputedStyle(span).display !== "none" && r.width > 0;
        };
        const tb = document.getElementById("timeline-toolbar");
        const zoom = document.getElementById("zoom");
        return {
          overflow: tb.scrollWidth - tb.clientWidth,
          add: textVisible("btn-add-line"),
          romaji: textVisible("btn-romaji"),
          correct: textVisible("btn-correct"),
          detect: textVisible("btn-detect"),
          loadAudio: textVisible("btn-load-audio"),
          loadLyrics: textVisible("btn-load-lyrics"),
          zoomWidth: zoom ? zoom.getBoundingClientRect().width : 0
        };
      });
      expect(g.overflow, "toolbar fits at " + width).toBeLessThanOrEqual(1);
      expect(g.add && g.romaji && g.correct && g.detect, "toolbar labels visible at " + width).toBe(true);
      expect(g.loadAudio && g.loadLyrics, "topbar labels visible at " + width).toBe(true);
      expect(g.zoomWidth, "zoom control visible at " + width).toBeGreaterThan(40);
    }
  });

  test("wide toolbar keeps the romaji label inside its button without overlapping neighbors", async ({ page }) => {
    await loadDemo(page);
    for (const width of [1440, 1600]) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(100);
      const g = await page.evaluate(() => {
        const tb = document.getElementById("timeline-toolbar");
        const romaji = document.getElementById("btn-romaji");
        const lyrics = document.getElementById("btn-lyrics");
        const rr = romaji.getBoundingClientRect();
        const lr = lyrics.getBoundingClientRect();
        return {
          toolbarOverflow: tb.scrollWidth - tb.clientWidth,
          romaji: { right: rr.right, width: rr.width, scrollWidth: romaji.scrollWidth, clientWidth: romaji.clientWidth },
          lyrics: { left: lr.left, right: lr.right },
          labelDisplay: getComputedStyle(romaji.querySelector("span")).display
        };
      });
      expect(g.toolbarOverflow, "toolbar fits at " + width).toBeLessThanOrEqual(1);
      expect(g.romaji.scrollWidth, "romaji content fits at " + width).toBeLessThanOrEqual(g.romaji.clientWidth + 1);
      expect(g.romaji.right, "romaji does not overlap lyrics at " + width).toBeLessThanOrEqual(g.lyrics.left + 0.5);
      if (width >= 1600) {
        expect(g.labelDisplay).not.toBe("none");
        expect(g.romaji.width).toBeGreaterThan(50);
      }
    }
  });

  test("playback updates readouts, progress slider and HUD word progress imperatively", async ({ page }) => {
    await loadDemo(page);
    const initialTime = await page.locator("#time-current").textContent();
    expect(initialTime).toBe("00:00.00");
    expect(await page.locator("#progress").getAttribute("aria-valuenow")).toBe("0");
    await page.locator("#btn-play").click();
    await expect(page.locator("#btn-play")).toHaveAttribute("aria-label", "暂停");

    await expect
      .poll(() => page.evaluate(() => document.getElementById("time-current").textContent), { timeout: 4000 })
      .not.toBe(initialTime);
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const el = document.querySelector('[data-hud-word]');
            return el ? parseFloat(getComputedStyle(el).getPropertyValue("--p")) || 0 : 0;
          }),
        { timeout: 4000 }
      )
      .toBeGreaterThan(0);
    const progress = Number(await page.locator("#progress").getAttribute("aria-valuenow"));
    expect(progress).toBeGreaterThanOrEqual(1);
    expect(await page.locator("#progress").getAttribute("aria-valuetext")).toMatch(/^00:0\d\.\d\d \/ 00:30\.00$/);
    await page.locator("#btn-stop").click();
    await expect(page.locator("#btn-play")).toHaveAttribute("aria-label", "播放");
  });

  test("coarse pointer targets are at least 44px", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, locale: "zh-CN" });
    const page = await context.newPage();
    await page.goto("http://127.0.0.1:8791/");
    await expect(page.locator("#empty-state")).toBeVisible();
    const audit = await page.evaluate(() => {
      const coarse = window.matchMedia("(pointer: coarse)").matches;
      const controls = Array.from(document.querySelectorAll("#topbar button, #timeline-toolbar button, #player button"))
        .filter((el) => el.offsetParent !== null);
      const sizes = controls.map((el) => {
        const r = el.getBoundingClientRect();
        return { id: el.id || el.className, icon: el.classList.contains("icon-control"), w: Math.round(r.width), h: Math.round(r.height) };
      });
      return { coarse, sizes };
    });
    expect(audit.coarse).toBe(true);
    expect(audit.sizes.length).toBeGreaterThan(8);
    for (const item of audit.sizes) {
      expect(item.h, item.id + " height").toBeGreaterThanOrEqual(44);
    }
    for (const item of audit.sizes.filter((x) => x.icon)) {
      expect(item.w, item.id + " width").toBeGreaterThanOrEqual(44);
    }
    await context.close();
  });
});
