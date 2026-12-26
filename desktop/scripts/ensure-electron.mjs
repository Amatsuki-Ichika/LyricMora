/*
 * Ensures the Electron binary is present after `npm install`.
 * Electron 44 no longer ships a postinstall script, so we either extract a
 * cached Electron ZIP or fall back to Electron's own install.js downloader.
 */
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptsDir = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(scriptsDir, "..");
const electronDir = path.join(desktopDir, "node_modules", "electron");

if (!existsSync(path.join(electronDir, "package.json"))) {
  console.log("[ensure-electron] electron package not installed yet; skip.");
  process.exit(0);
}

const version = JSON.parse(readFileSync(path.join(electronDir, "package.json"), "utf8")).version;
const platform = process.env.ELECTRON_INSTALL_PLATFORM || process.platform;
const arch = process.env.ELECTRON_INSTALL_ARCH || process.arch;
const platformPath =
  platform === "win32"
    ? "electron.exe"
    : platform === "darwin"
      ? "Electron.app/Contents/MacOS/Electron"
      : "electron";
const distDir = path.join(electronDir, "dist");
const executable = path.join(distDir, platformPath);
const pathTxt = path.join(electronDir, "path.txt");

if (existsSync(executable) && existsSync(pathTxt)) {
  process.exit(0);
}

function findCachedZip() {
  const zipName = `electron-v${version}-${platform}-${arch}.zip`;
  const roots = [];
  if (process.env.ELECTRON_ZIP_DIR) roots.push(process.env.ELECTRON_ZIP_DIR);
  if (process.env.ELECTRON_CACHE) roots.push(process.env.ELECTRON_CACHE);
  if (process.env.LOCALAPPDATA) roots.push(path.join(process.env.LOCALAPPDATA, "electron", "Cache"));
  roots.push(path.join(os.homedir(), ".cache", "electron"));
  roots.push(path.join(os.homedir(), "Library", "Caches", "electron"));
  for (const root of roots) {
    if (!root) continue;
    if (existsSync(path.join(root, zipName))) return path.join(root, zipName);
    try {
      for (const entry of readdirSync(root, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const candidate = path.join(root, entry.name, zipName);
        if (existsSync(candidate)) return candidate;
      }
    } catch {
      /* try next cache root */
    }
  }
  return null;
}

const cached = findCachedZip();
if (cached) {
  console.log("[ensure-electron] extracting cached", cached);
  const require = createRequire(path.join(electronDir, "package.json"));
  const { extract } = require("@electron-internal/extract-zip");
  rmSync(distDir, { recursive: true, force: true });
  mkdirSync(distDir, { recursive: true });
  await extract(cached, { dir: distDir });
  const typeDef = path.join(distDir, "electron.d.ts");
  if (existsSync(typeDef)) {
    try {
      rmSync(path.join(electronDir, "electron.d.ts"), { force: true });
    } catch {
      /* ignore */
    }
  }
  writeFileSync(pathTxt, platformPath, "ascii");
  console.log("[ensure-electron] ready:", platformPath);
  process.exit(0);
}

console.log("[ensure-electron] no cached ZIP found; running Electron's install.js …");
const result = spawnSync(process.execPath, [path.join(electronDir, "install.js")], {
  stdio: "inherit"
});
process.exit(result.status ?? 1);
