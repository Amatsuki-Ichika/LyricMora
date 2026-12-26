/*
 * Captures design screenshots from the offline single-file build:
 *   design/screens/desktop-mono.png   (Stage 1 pure grayscale pass)
 *   design/screens/desktop-color.png  (Stage 2 neutral charcoal + single cobalt-blue primary)
 *   design/screens/mobile-color.png   (390×844, three-line HUD in flow)
 * and refreshes preview.png for the README.
 * Run: npm run build && npm run design:screens
 */
import { chromium } from "playwright";
import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = path.resolve(import.meta.dirname, "..", "..");
const outDir = path.join(root, "design", "screens");
await mkdir(outDir, { recursive: true });
const url = pathToFileURL(path.join(root, "dist", "index.html")).href;

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  headless: true
});

async function prepare(page, ratio, { waitCount = true } = {}) {
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.goto(url, { waitUntil: "load" });
  await page.locator("#empty-demo").click();
  await page.locator(".word").first().waitFor({ timeout: 15000 });
  await page.waitForFunction(() => document.querySelectorAll(".word").length === 40);
  // Wait for NumberTicker and demo toasts to settle before capturing.
  if (waitCount) {
    await page.waitForFunction(
      () => {
        const count = document.getElementById("project-count");
        return count && count.textContent && count.textContent.includes("40");
      },
      null,
      { timeout: 8000 }
    );
  }
  await page.waitForTimeout(5200);
  const box = await page.locator("#progress").boundingBox();
  if (box) {
    await page.mouse.click(box.x + box.width * ratio, box.y + box.height / 2);
  }
  await page.waitForTimeout(350);
  if (errors.length) throw new Error("page errors: " + errors.join("; "));
}

const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: "en-US" });
await prepare(desktop, 5.8 / 30);
await desktop.evaluate(() => document.documentElement.setAttribute("data-theme", "mono"));
await desktop.waitForTimeout(300);
await desktop.screenshot({ path: path.join(outDir, "desktop-mono.png") });
await desktop.evaluate(() => document.documentElement.removeAttribute("data-theme"));
await desktop.waitForTimeout(300);
await desktop.screenshot({ path: path.join(outDir, "desktop-color.png") });
await copyFile(path.join(outDir, "desktop-color.png"), path.join(root, "preview.png"));
await desktop.close();

const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: "en-US" });
await prepare(mobile, 5.8 / 30, { waitCount: false });
await mobile.screenshot({ path: path.join(outDir, "mobile-color.png") });
await mobile.close();

await browser.close();
console.log("Design screenshots written to", outDir);
