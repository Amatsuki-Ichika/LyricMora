// @ts-check
const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const DIST = path.resolve(__dirname, "..", "dist");

test.describe("Single-file offline build", () => {
  test("dist/index.html is self-contained and opens directly from file://", async ({ browser }) => {
    const htmlPath = path.join(DIST, "index.html");
    expect(fs.existsSync(htmlPath), "run `npm run build` first").toBe(true);
    const html = fs.readFileSync(htmlPath, "utf8");
    expect(html).not.toMatch(/<script[^>]+src=/i);
    expect(html).not.toMatch(/<link[^>]+rel=["']stylesheet["']/i);

    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "zh-CN" });
    const page = await context.newPage();
    const errors = [];
    const external = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("request", (req) => {
      const url = req.url();
      if (/^https?:/i.test(url) && !url.startsWith("http://127.0.0.1:8765/")) external.push(url);
    });

    await page.goto(pathToFileURL(htmlPath).href, { waitUntil: "load" });
    await expect(page.locator("#empty-state")).toBeVisible();
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(11, 11, 12)");
    await page.locator("#empty-demo").click();
    await expect(page.locator(".word")).toHaveCount(40);
    await expect(page.locator("#lyrics-hud")).toBeVisible();
    await expect(page.locator("#lyrics-hud")).toHaveAttribute("data-line-count", "3");
    console.log("file:// title:", await page.title());
    expect(external).toEqual([]);
    expect(errors).toEqual([]);
    await context.close();
  });
});
