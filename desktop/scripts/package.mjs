/*
 * Packages the LyricMora desktop app for Windows x64 via @electron/packager.
 * Prerequisites:
 *   npm run build             (root)      -> dist/index.html
 *   npm --prefix desktop install          -> electron + packager
 * Output:
 *   desktop/release/LyricMora-win32-x64/LyricMora.exe
 */
import { packager } from "@electron/packager";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const desktopDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rootDir = path.resolve(desktopDir, "..");
const distHtml = path.join(rootDir, "dist", "index.html");
const stageDir = path.join(desktopDir, ".stage");
const outDir = path.join(desktopDir, "release");

if (!existsSync(distHtml)) {
  console.error("dist/index.html not found. Run `npm run build` in the project root first.");
  process.exit(1);
}

rmSync(stageDir, { recursive: true, force: true });
rmSync(outDir, { recursive: true, force: true });
mkdirSync(path.join(stageDir, "dist"), { recursive: true });
mkdirSync(path.join(stageDir, "hq-align"), { recursive: true });
mkdirSync(path.join(stageDir, "docs"), { recursive: true });
copyFileSyncSafe(distHtml, path.join(stageDir, "dist", "index.html"));

for (const name of ["server.py", "engine.py", "requirements.txt"]) {
  copyFileSyncSafe(path.join(rootDir, "tools", "hq-align", name), path.join(stageDir, "hq-align", name));
}
copyFileSyncSafe(path.join(rootDir, "docs", "HQ_ALIGN.md"), path.join(stageDir, "docs", "HQ_ALIGN.md"));
for (const name of ["LICENSE", "NOTICE.md"]) {
  copyFileSyncSafe(path.join(rootDir, name), path.join(stageDir, name));
}

const electronPkg = JSON.parse(readFileSync(path.join(desktopDir, "package.json"), "utf8"));
writeFileSync(
  path.join(stageDir, "README.txt"),
  [
    `${electronPkg.productName || "LyricMora"} ${electronPkg.version} · Desktop`,
    "",
    "Local high-accuracy correction (optional):",
    "- On launch the desktop app looks for a Python environment with uvicorn / fastapi / python-multipart and local models.",
    "- You can set LYRICMORA_PYTHON to a python.exe path,",
    "  or put one python.exe path in %APPDATA%/LyricMora/hq-align/python-path.txt (or tools/hq-align/python-path.txt in a source checkout),",
    "  or configure {\"python\": \"...\", \"hqDir\": \"...\"} in %APPDATA%/LyricMora/config.json.",
    "- Place models under %APPDATA%/LyricMora/hq-align/models/ for the packaged app (or tools/hq-align/models/ in a source checkout).",
    "- Model layout: see resources/docs/HQ_ALIGN.md. Without the service you can still edit lyrics; \"Correct\" requires it.",
    "",
    "All audio and lyrics are processed locally and never uploaded to external services.",
    "License: GNU AGPL v3.0 or later (AGPL-3.0-or-later).",
    ""
  ].join("\r\n"),
  "utf8"
);

function findElectronZipDir(version) {
  const zipName = `electron-v${version}-win32-x64.zip`;
  const roots = [];
  if (process.env.ELECTRON_ZIP_DIR) roots.push(process.env.ELECTRON_ZIP_DIR);
  if (process.env.ELECTRON_CACHE) roots.push(process.env.ELECTRON_CACHE);
  if (process.env.LOCALAPPDATA) roots.push(path.join(process.env.LOCALAPPDATA, "electron", "Cache"));
  roots.push(path.join(os.homedir(), ".cache", "electron"));
  roots.push(path.join(os.homedir(), "Library", "Caches", "electron"));
  for (const root of roots) {
    if (!root) continue;
    if (existsSync(path.join(root, zipName))) return root;
    try {
      for (const entry of readdirSync(root, { withFileTypes: true })) {
        if (entry.isDirectory() && existsSync(path.join(root, entry.name, zipName))) {
          return path.join(root, entry.name);
        }
      }
    } catch {
      /* try next cache root */
    }
  }
  console.warn("Electron ZIP not found in local cache; packager will try to download it.");
  return null;
}

const electronZipDir = findElectronZipDir(electronPkg.devDependencies.electron);
if (electronZipDir) console.log("Using Electron ZIP cache:", electronZipDir);

const paths = await packager({
  dir: desktopDir,
  name: "LyricMora",
  executableName: "LyricMora",
  appVersion: electronPkg.version,
  platform: "win32",
  arch: "x64",
  ...(electronZipDir ? { electronZipDir } : {}),
  out: outDir,
  overwrite: true,
  asar: true,
  prune: true,
  icon: path.join(desktopDir, "assets", "icon.ico"),
  extraResource: [
    path.join(stageDir, "dist"),
    path.join(stageDir, "hq-align"),
    path.join(stageDir, "docs"),
    path.join(stageDir, "LICENSE"),
    path.join(stageDir, "NOTICE.md"),
    path.join(stageDir, "README.txt"),
    path.join(desktopDir, "assets", "icon.ico")
  ],
  ignore: [
    /^\/release($|\/)/,
    /^\/scripts($|\/)/,
    /^\/\.stage($|\/)/,
    /^\/README\.md$/,
    /^\/node_modules($|\/)/
  ],
  win32metadata: {
    CompanyName: "LyricMora contributors",
    FileDescription: "LyricMora · Per-word lyric workbench",
    ProductName: "LyricMora",
    InternalName: "LyricMora",
    OriginalFilename: "LyricMora.exe"
  }
});

console.log("Desktop app packaged:");
for (const p of paths) console.log("  " + p);

rmSync(stageDir, { recursive: true, force: true });

function copyFileSyncSafe(from, to) {
  if (!existsSync(from)) {
    console.warn("skip missing file:", from);
    return;
  }
  copyFileSync(from, to);
}
