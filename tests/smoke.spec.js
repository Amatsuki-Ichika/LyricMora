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
  await expect(page.locator("#project-count")).toContainText("8 行");
  await expect(page.locator(".word")).toHaveCount(40);
}

test.describe("LyricFlow UI acceptance", () => {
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

  test("empty state teaches the workflow and loads the demo project", async ({ page }) => {
    await expect(page.locator(".empty-inner h2")).toContainText("把歌词放进一条连续时间轴");
    await page.locator("#empty-help").click();
    await expect(page.locator('.modal[role="dialog"]')).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#empty-help")).toBeFocused();

    await loadDemo(page);
    await expect(page.locator("#empty-state")).toBeHidden();
    await expect(page.locator("#project-title")).toHaveValue("示例 · 回声");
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

  test("controls use SVG icons with accessible names", async ({ page }) => {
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
    expect(audit.svgIcons).toBeGreaterThan(10);
  });

  test("custom tooltip opens instantly after the first, export menu is keyboard-operable", async ({ page }) => {
    await loadDemo(page);

    await page.locator("#btn-romaji").hover();
    await expect(page.locator(".ui-tooltip.show")).toContainText("罗马音");
    await expect(page.locator(".ui-tooltip")).toHaveAttribute("data-instant", "false");

    await page.locator("#btn-correct").hover();
    await expect(page.locator(".ui-tooltip")).toHaveAttribute("data-instant", "true");
    await expect(page.locator(".ui-tooltip.show")).toContainText("智能修正");

    await page.locator("#btn-export").focus();
    await page.keyboard.press("ArrowDown");
    await expect(page.locator("#export-menu")).toBeVisible();
    await expect(page.locator("#export-menu")).toHaveClass(/instant/);
    await expect(page.locator("#export-menu .menu-item").first()).toBeFocused();
    await expect(page.locator("#export-menu .menu-item").first()).toContainText("Enhanced LRC");

    await page.keyboard.press("ArrowDown");
    await expect(page.locator("#export-menu .menu-item").nth(1)).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(page.locator("#export-menu")).toBeHidden();
    await expect(page.locator("#btn-export")).toBeFocused();

    // Opening the menu must not trigger timeline shortcuts (e.g. playback).
    await expect(page.locator("#btn-play")).toHaveAttribute("aria-label", "播放");
    await expect(page.locator("#time-current")).toHaveText("00:00.00");
  });

  test("word selection, inspector, and lock undo", async ({ page }) => {
    await loadDemo(page);
    await page.locator(".word").first().click();
    await expect(page.locator("#inspector")).toBeVisible();
    await expect(page.locator("#insp-text")).toHaveValue("夜色");

    await page.keyboard.press("k");
    await expect(page.locator("#btn-lock-word")).toHaveText("已锁定");

    await page.keyboard.press("Control+z");
    await expect(page.locator("#btn-lock-word")).toHaveText("锁定时间");
  });

  test("help dialog is accessible, traps focus, and restores focus on close", async ({ page }) => {
    await page.locator("#btn-help").click();
    const dialog = page.locator('.modal[role="dialog"]');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute("aria-modal", "true");
    await expect(dialog).toHaveAttribute("aria-labelledby", /modal-title-/);

    await page.keyboard.press("Shift+Tab");
    await expect(page.locator(".modal-foot .btn.primary")).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(page.locator("#modal-root")).not.toHaveClass(/show/);
    await expect(page.locator("#btn-help")).toBeFocused();
    await expect(page.locator("#modal-root .modal")).toHaveCount(0, { timeout: 2000 });
  });

  test("browser quick correction produces a preview dialog", async ({ page }) => {
    await loadDemo(page);
    await page.locator("#btn-correct").click();
    await expect(page.locator('.modal[role="dialog"]')).toBeVisible();
    await page.locator(".modal-foot .btn.primary").click();

    await expect(page.locator(".corr-preview-modal")).toBeVisible({ timeout: 15000 });
    await expect(page.locator(".corr-preview-modal .modal-head h2")).toHaveText("修正预览");
    await page.keyboard.press("Escape");
    await expect(page.locator(".corr-preview-modal")).toHaveCount(0, { timeout: 2000 });
  });

  test("narrow viewports keep toolbar usable without page overflow", async ({ browser }) => {
    for (const width of [390, 320]) {
      const context = await browser.newContext({ viewport: { width, height: 844 } });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (err) => errors.push(err.message));
      await page.goto("http://127.0.0.1:8791/");
      await expect(page.locator("#empty-state")).toBeVisible();
      await loadDemo(page);

      const layout = await page.evaluate(() => ({
        docWidth: document.documentElement.scrollWidth,
        winWidth: window.innerWidth,
        toolbarScroll: document.querySelector("#timeline-toolbar").scrollWidth,
        toolbarClient: document.querySelector("#timeline-toolbar").clientWidth
      }));
      expect(layout.docWidth).toBeLessThanOrEqual(layout.winWidth);
      if (width === 390) {
        expect(layout.toolbarScroll).toBeLessThanOrEqual(layout.toolbarClient + 1);
      }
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
    await page.keyboard.press("Escape");
    await expect(page.locator(".modal")).toHaveCount(0, { timeout: 2000 });
  });

  test("slider fill and custom tooltip survive state toggles", async ({ page }) => {
    await loadDemo(page);
    await page.locator("#btn-spectrum").hover();
    await expect(page.locator(".ui-tooltip.show")).toHaveText("关闭频谱背景");
    await page.locator("#btn-spectrum").click();
    await page.locator("#timeline").click({ position: { x: 20, y: 300 } });
    await page.locator("#btn-spectrum").hover();
    await expect(page.locator(".ui-tooltip.show")).toHaveText("开启频谱背景");

    const fill = await page.locator("#volume").evaluate((el) => el.style.getPropertyValue("--fill"));
    expect(fill).toMatch(/%$/);
  });

  test("Space activates focused controls natively and toggles playback on the timeline", async ({ page }) => {
    await loadDemo(page);
    await page.locator("#btn-help").focus();
    await page.keyboard.press("Space");
    await expect(page.locator('.modal[role="dialog"]')).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#btn-help")).toBeFocused();

    await page.locator("#timeline").click({ position: { x: 20, y: 650 } });
    await page.keyboard.press("Space");
    await expect(page.locator("#btn-play")).toHaveAttribute("aria-label", "暂停");
    await page.keyboard.press("Space");
    await expect(page.locator("#btn-play")).toHaveAttribute("aria-label", "播放");
  });

  test("coarse pointer targets are at least 44px", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const page = await context.newPage();
    await page.goto("http://127.0.0.1:8791/");
    await expect(page.locator("#empty-state")).toBeVisible();
    const audit = await page.evaluate(() => {
      const coarse = window.matchMedia("(pointer: coarse)").matches;
      const controls = Array.from(document.querySelectorAll("#topbar button, #timeline-toolbar button, #player button"))
        .filter((el) => el.offsetParent !== null);
      const sizes = controls.map((el) => {
        const r = el.getBoundingClientRect();
        return { id: el.id || el.className, w: Math.round(r.width), h: Math.round(r.height) };
      });
      return { coarse, sizes };
    });
    expect(audit.coarse).toBe(true);
    expect(audit.sizes.length).toBeGreaterThan(5);
    for (const item of audit.sizes) {
      expect(item.h, item.id + " height").toBeGreaterThanOrEqual(44);
    }
    for (const item of audit.sizes.filter((x) => String(x.id).includes("icon-btn"))) {
      expect(item.w, item.id + " width").toBeGreaterThanOrEqual(44);
    }
    await context.close();
  });
});
