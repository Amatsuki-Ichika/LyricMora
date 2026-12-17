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

  test("empty state loads the demo project", async ({ page }) => {
    await expect(page.locator(".empty-inner h2")).toContainText("拖入文件");
    await loadDemo(page);
    await expect(page.locator("#empty-state")).toBeHidden();
    await expect(page.locator("#project-title")).toHaveValue("示例 · 回声");
  });

  test("custom tooltip and export menu keyboard navigation", async ({ page }) => {
    await loadDemo(page);

    await page.locator("#btn-romaji").hover();
    await expect(page.locator(".ui-tooltip.show")).toContainText("罗马音");

    await page.locator("#btn-export").focus();
    await page.keyboard.press("ArrowDown");
    await expect(page.locator("#export-menu")).toBeVisible();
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
  });

  test("browser quick correction produces a preview dialog", async ({ page }) => {
    await loadDemo(page);
    await page.locator("#btn-correct").click();
    await expect(page.locator('.modal[role="dialog"]')).toBeVisible();
    await page.locator(".modal-foot .btn.primary").click();

    await expect(page.locator(".corr-preview-modal")).toBeVisible({ timeout: 15000 });
    await expect(page.locator(".corr-preview-modal .modal-head h3")).toHaveText("修正预览");
    await page.keyboard.press("Escape");
    await expect(page.locator(".corr-preview-modal")).toHaveCount(0);
  });

  test("narrow viewport keeps toolbar usable without horizontal overflow", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await expect(page.locator("#empty-state")).toBeVisible();
    await loadDemo(page);

    const sizes = await page.locator("#timeline-toolbar").evaluate((el) => ({
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth
    }));
    expect(sizes.scrollWidth).toBeLessThanOrEqual(sizes.clientWidth + 1);
    await expect(page.locator("#btn-load-audio")).toBeVisible();
    await expect(page.locator("#btn-export")).toBeVisible();
    await expect(page.locator("#btn-help")).toBeVisible();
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
});
