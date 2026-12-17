// @ts-check
const { test, expect } = require("@playwright/test");
const axePath = require.resolve("axe-core/axe.min.js");

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

async function runAxe(page) {
  await page.addScriptTag({ path: axePath });
  return page.evaluate(async (tags) => {
    // @ts-ignore axe is injected above
    const result = await window.axe.run(document, { runOnly: { type: "tag", values: tags } });
    return result.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      targets: v.nodes.map((n) => n.target.join(" "))
    }));
  }, AXE_TAGS);
}

async function fresh(page) {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator("#empty-state")).toBeVisible();
}

test.describe("Accessibility audit (axe-core)", () => {
  test("empty, demo, inspector, help, and correction states have no axe violations", async ({ page }) => {
    await fresh(page);
    expect(await runAxe(page)).toEqual([]);

    await page.locator("#empty-demo").click();
    await expect(page.locator(".word")).toHaveCount(40);
    expect(await runAxe(page)).toEqual([]);

    await page.locator(".word").first().click();
    await expect(page.locator("#inspector")).toBeVisible();
    expect(await runAxe(page)).toEqual([]);

    await page.locator("#btn-help").click();
    await expect(page.locator('.modal[role="dialog"]')).toBeVisible();
    expect(await runAxe(page)).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(page.locator("#modal-root .modal")).toHaveCount(0, { timeout: 2000 });

    await page.locator("#btn-correct").click();
    await expect(page.locator('.modal[role="dialog"]')).toBeVisible();
    expect(await runAxe(page)).toEqual([]);
  });

  test("mobile empty state has no axe violations", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await fresh(page);
    expect(await runAxe(page)).toEqual([]);
    await context.close();
  });
});
