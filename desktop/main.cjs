/*
 * LyricMora desktop shell (Electron main process).
 *
 * - Serves the single-file offline frontend (dist/index.html) through the
 *   privileged `app://lyricmora/` scheme so localStorage, IndexedDB and
 *   fetch() keep a stable secure origin.
 * - Optionally starts the local high-accuracy aligner (tools/hq-align) in
 *   the background when a Python environment with uvicorn/fastapi is found;
 *   the desktop app still opens normally when the local service is absent.
 */
"use strict";

const {
  app,
  BrowserWindow,
  Menu,
  dialog,
  ipcMain,
  nativeTheme,
  protocol,
  session,
  shell,
  screen
} = require("electron");
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const APP_ID = "com.lyricmora.desktop";
const APP_NAME = "LyricMora";
const APP_SCHEME = "app";
const APP_ORIGIN = `${APP_SCHEME}://lyricmora`;
const HQ_PORT = 8765;
const isDev = !app.isPackaged;
const projectRoot = isDev ? path.resolve(__dirname, "..") : null;

protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true
    }
  }
]);

let mainWindow = null;
let backendChild = null;
let backendLogFd = null;
let appLocale = "en";

const MAIN_STRINGS = {
  en: {
    loadFailed:
      "Could not find the frontend build (dist/index.html). Run `npm run build` in the project directory first.",
    hqLogTitle: "No local high-accuracy service log yet",
    hqLogDetail: "The local high-accuracy service has not been started yet, or the log has not been created.",
    aboutTitle: `About ${APP_NAME}`,
    aboutTagline: "Per-word lyric studio · local offline desktop edition",
    aboutPrivacy: "Audio and lyrics are processed only on this machine and are never sent to external services.",
    aboutLicense: "License: GNU AGPL v3.0 or later (AGPL-3.0-or-later)",
    ok: "OK",
    exportTitle: "Export lyrics"
  },
  zh: {
    loadFailed: "未找到前端构建产物 dist/index.html，请先在项目目录运行 npm run build。",
    hqLogTitle: "尚无本地高精度服务日志",
    hqLogDetail: "当前未启动过本地高精度服务，或日志尚未生成。",
    aboutTitle: `关于 ${APP_NAME}`,
    aboutTagline: "逐字歌词可视化编辑器 · 本地离线桌面版",
    aboutPrivacy: "音频与歌词仅在本机处理，不上传到任何外部服务。",
    aboutLicense: "许可证：GNU AGPL v3.0 或更高版本（AGPL-3.0-or-later）",
    ok: "好",
    exportTitle: "导出歌词"
  }
};

function ms(key) {
  const table = MAIN_STRINGS[appLocale] || MAIN_STRINGS.en;
  return table[key] || MAIN_STRINGS.en[key] || key;
}

function userDataFile(name) {
  return path.join(app.getPath("userData"), name);
}

function logLine(message) {
  try {
    const line = `[${new Date().toISOString()}] ${message}\n`;
    const file = userDataFile("desktop.log");
    try {
      if (fs.existsSync(file) && fs.statSync(file).size > 512 * 1024) {
        fs.writeFileSync(file, "");
      }
    } catch {
      /* logging is best effort */
    }
    fs.appendFileSync(file, line, "utf8");
  } catch {
    /* ignore logging failures */
  }
}

function readConfig() {
  try {
    const raw = fs.readFileSync(userDataFile("config.json"), "utf8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function resolveUiFile() {
  if (app.isPackaged) return path.join(process.resourcesPath, "dist", "index.html");
  return path.join(projectRoot, "dist", "index.html");
}

function registerAppProtocol() {
  const uiFile = resolveUiFile();
  protocol.handle(APP_SCHEME, (request) => {
    let pathname = "/";
    try {
      pathname = new URL(request.url).pathname || "/";
    } catch {
      return new Response("Bad request", { status: 400 });
    }
    if (pathname !== "/" && pathname !== "/index.html") {
      return new Response("Not found", { status: 404 });
    }
    try {
      const html = fs.readFileSync(uiFile);
      return new Response(html, {
        status: 200,
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store"
        }
      });
    } catch (err) {
      logLine(`Failed to load UI file: ${err && err.message}`);
      return new Response(ms("loadFailed"), {
        status: 500,
        headers: { "content-type": "text/plain; charset=utf-8" }
      });
    }
  });
}

function windowStateFile() {
  return userDataFile("window-state.json");
}

function loadWindowState() {
  try {
    const state = JSON.parse(fs.readFileSync(windowStateFile(), "utf8"));
    if (!state || typeof state !== "object") return null;
    const width = Number(state.width);
    const height = Number(state.height);
    if (!Number.isFinite(width) || !Number.isFinite(height)) return null;
    if (width < 960 || height < 620) return null;
    return {
      width: Math.round(width),
      height: Math.round(height),
      x: Number.isFinite(Number(state.x)) ? Math.round(Number(state.x)) : undefined,
      y: Number.isFinite(Number(state.y)) ? Math.round(Number(state.y)) : undefined,
      maximized: !!state.maximized
    };
  } catch {
    return null;
  }
}

function saveWindowState(win) {
  if (!win || win.isDestroyed()) return;
  try {
    const bounds = win.isMaximized() ? win.getNormalBounds() : win.getBounds();
    fs.writeFileSync(
      windowStateFile(),
      JSON.stringify({ ...bounds, maximized: win.isMaximized() }, null, 2),
      "utf8"
    );
  } catch {
    /* ignore state persistence errors */
  }
}

function defaultWindowBounds() {
  const area = screen.getPrimaryDisplay().workAreaSize;
  const width = Math.max(980, Math.min(1440, area.width - 80));
  const height = Math.max(660, Math.min(900, area.height - 80));
  return { width, height };
}

function createWindow() {
  const saved = loadWindowState();
  const fallback = defaultWindowBounds();
  const win = new BrowserWindow({
    width: saved?.width || fallback.width,
    height: saved?.height || fallback.height,
    ...(saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)
      ? { x: saved.x, y: saved.y }
      : {}),
    minWidth: 960,
    minHeight: 620,
    show: false,
    title: APP_NAME,
    icon: app.isPackaged
      ? path.join(process.resourcesPath, "icon.ico")
      : path.join(__dirname, "assets", "icon.ico"),
    backgroundColor: "#0b0b0c",
    autoHideMenuBar: true,
    ...(process.platform === "darwin"
      ? { titleBarStyle: "hiddenInset" }
      : {
          titleBarStyle: "hidden",
          titleBarOverlay: { color: "#111112", symbolColor: "#f2f2f3", height: 32 }
        }),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false
    }
  });

  mainWindow = win;
  win.once("ready-to-show", () => {
    win.show();
    if (saved?.maximized) win.maximize();
  });
  win.on("close", () => saveWindowState(win));
  win.on("closed", () => {
    if (mainWindow === win) mainWindow = null;
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith(`${APP_ORIGIN}/`)) event.preventDefault();
  });

  win.webContents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown") return;
    const mod = input.control || input.meta;
    const key = String(input.key || "").toLowerCase();
    let action = "";
    if (mod && input.shift && key === "o") action = "load-lyrics";
    else if (mod && key === "o") action = "load-audio";
    else if (mod && (key === "=" || key === "+")) action = "zoom-in";
    else if (mod && key === "-") action = "zoom-out";
    else if (mod && key === "0") action = "zoom-reset";
    else if (key === "f11") action = "fullscreen";
    else if (key === "f1") action = "help";
    if (!action) return;
    event.preventDefault();
    runMenuAction(action);
  });

  win.loadURL(`${APP_ORIGIN}/index.html`);
  return win;
}

function clickInApp(id) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.show();
  mainWindow.focus();
  void mainWindow.webContents
    .executeJavaScript(`document.getElementById(${JSON.stringify(id)})?.click();`, true)
    .catch(() => {});
}

const MENU_ACTIONS = new Set([
  "load-audio",
  "load-lyrics",
  "quit",
  "reload",
  "zoom-reset",
  "zoom-in",
  "zoom-out",
  "fullscreen",
  "help",
  "open-data-dir",
  "open-hq-log",
  "about"
]);

function runMenuAction(action) {
  if (!MENU_ACTIONS.has(action)) return;
  if (!mainWindow || mainWindow.isDestroyed()) return;
  switch (action) {
    case "load-audio":
      clickInApp("btn-load-audio");
      break;
    case "load-lyrics":
      clickInApp("btn-load-lyrics");
      break;
    case "help":
      clickInApp("btn-help");
      break;
    case "quit":
      app.quit();
      break;
    case "reload":
      mainWindow.webContents.reload();
      break;
    case "zoom-reset":
      mainWindow.webContents.setZoomLevel(0);
      break;
    case "zoom-in":
      mainWindow.webContents.setZoomLevel(
        Math.min(3, mainWindow.webContents.getZoomLevel() + 0.5)
      );
      break;
    case "zoom-out":
      mainWindow.webContents.setZoomLevel(
        Math.max(-3, mainWindow.webContents.getZoomLevel() - 0.5)
      );
      break;
    case "fullscreen":
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
      break;
    case "open-data-dir":
      void shell.openPath(app.getPath("userData"));
      break;
    case "open-hq-log": {
      const logFile = userDataFile("hq-align.log");
      if (fs.existsSync(logFile)) void shell.openPath(logFile);
      else
        void dialog.showMessageBox(mainWindow, {
          type: "info",
          title: APP_NAME,
          message: ms("hqLogTitle"),
          detail: ms("hqLogDetail")
        });
      break;
    }
    case "about":
      showAbout();
      break;
    default:
      break;
  }
}

function registerMenuIpc() {
  ipcMain.on("desktop:menu", (event, action) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (event.sender !== mainWindow.webContents) return;
    if (typeof action === "string") runMenuAction(action);
  });
  ipcMain.on("desktop:locale", (event, locale) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (event.sender !== mainWindow.webContents) return;
    appLocale = locale === "zh" ? "zh" : "en";
  });
}

function showAbout() {
  void dialog.showMessageBox(mainWindow, {
    type: "info",
    title: ms("aboutTitle"),
    message: `${APP_NAME} ${app.getVersion()}`,
    detail: [
      ms("aboutTagline"),
      ms("aboutPrivacy"),
      "",
      `Electron ${process.versions.electron} · Chromium ${process.versions.chrome} · Node ${process.versions.node}`,
      ms("aboutLicense")
    ].join("\n"),
    buttons: [ms("ok")]
  });
}

/* ------------------------- Local HQ aligner ------------------------- */

function readPythonFromFile(hqDir) {
  try {
    const raw = fs.readFileSync(path.join(hqDir, "python-path.txt"), "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#") || /^rem\s/i.test(trimmed)) continue;
      return trimmed.replace(/^"|"$/g, "");
    }
  } catch {
    /* optional file */
  }
  return "";
}

function findHqDir() {
  const config = readConfig();
  const candidates = [];
  if (process.env.LYRICMORA_HQ_DIR) candidates.push(process.env.LYRICMORA_HQ_DIR);
  if (typeof config.hqDir === "string" && config.hqDir) candidates.push(path.resolve(config.hqDir));
  if (projectRoot) candidates.push(path.join(projectRoot, "tools", "hq-align"));
  candidates.push(path.join(process.cwd(), "tools", "hq-align"));
  let dir = app.isPackaged ? path.dirname(app.getPath("exe")) : __dirname;
  for (let i = 0; i < 8; i += 1) {
    candidates.push(path.join(dir, "tools", "hq-align"));
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      if (
        fs.existsSync(path.join(candidate, "server.py")) &&
        fs.existsSync(path.join(candidate, "engine.py"))
      ) {
        return candidate;
      }
    } catch {
      /* try next candidate */
    }
  }
  // Packaged fallback: copy bundled server/engine sources to userData so
  // users can place their models under <userData>/hq-align/models.
  if (app.isPackaged) {
    const bundled = path.join(process.resourcesPath, "hq-align");
    if (fs.existsSync(path.join(bundled, "server.py"))) {
      const dst = path.join(app.getPath("userData"), "hq-align");
      try {
        fs.mkdirSync(dst, { recursive: true });
        for (const name of ["server.py", "engine.py", "requirements.txt"]) {
          const src = path.join(bundled, name);
          if (fs.existsSync(src)) fs.copyFileSync(src, path.join(dst, name));
        }
        return dst;
      } catch (err) {
        logLine(`Failed to stage bundled hq-align sources: ${err && err.message}`);
      }
    }
  }
  return null;
}

function canImportUvicorn(command, args) {
  if (!command) return false;
  if ((command.includes("/") || command.includes("\\")) && !fs.existsSync(command)) return false;
  try {
    const result = spawnSync(
      command,
      [...args, "-c", "import uvicorn, fastapi, multipart"],
      { windowsHide: true, timeout: 12000, stdio: "ignore" }
    );
    return result.status === 0;
  } catch {
    return false;
  }
}

function findPython(hqDir) {
  const config = readConfig();
  const candidates = [];
  if (process.env.LYRICMORA_PYTHON) candidates.push([process.env.LYRICMORA_PYTHON]);
  if (typeof config.python === "string" && config.python) {
    candidates.push([path.resolve(config.python)]);
  }
  const fromFile = readPythonFromFile(hqDir);
  if (fromFile) candidates.push([fromFile]);
  const venvNames = process.platform === "win32"
    ? ["Scripts", "python.exe"]
    : ["bin", "python"];
  candidates.push([path.join(hqDir, ".venv", ...venvNames)]);
  if (projectRoot) candidates.push([path.join(projectRoot, ".venv", ...venvNames)]);
  if (process.platform === "win32") {
    candidates.push(["py", "-3.12"], ["py", "-3"]);
  }
  candidates.push(["python"], ["python3"]);

  for (const [command, ...args] of candidates) {
    if (canImportUvicorn(command, args)) return { command, args };
  }
  return null;
}

function pingHq() {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    try {
      const req = http.get(
        { host: "127.0.0.1", port: HQ_PORT, path: "/api/ping", timeout: 800 },
        (res) => {
          res.resume();
          done(res.statusCode === 200);
        }
      );
      req.on("error", () => done(false));
      req.on("timeout", () => {
        req.destroy();
        done(false);
      });
    } catch {
      done(false);
    }
  });
}

async function startHqBackend() {
  if (process.env.LYRICMORA_NO_HQ === "1") return;
  if (await pingHq()) {
    logLine("HQ service already running on port 8765; reusing it.");
    return;
  }
  const hqDir = findHqDir();
  if (!hqDir) {
    logLine("HQ aligner not started: tools/hq-align not found.");
    return;
  }
  const python = findPython(hqDir);
  if (!python) {
    logLine(
      "HQ aligner not started: no Python environment with uvicorn/fastapi/multipart found. " +
        "Install dependencies with `pip install -r tools/hq-align/requirements.txt` " +
        "or set LYRICMORA_PYTHON / tools/hq-align/python-path.txt."
    );
    return;
  }
  const logFile = userDataFile("hq-align.log");
  try {
    backendLogFd = fs.openSync(logFile, "a");
  } catch {
    backendLogFd = "ignore";
  }
  const args = [
    ...python.args,
    "-m",
    "uvicorn",
    "server:app",
    "--host",
    "127.0.0.1",
    "--port",
    String(HQ_PORT)
  ];
  logLine(`Starting HQ service: ${python.command} ${args.join(" ")} (cwd=${hqDir})`);
  try {
    backendChild = spawn(python.command, args, {
      cwd: hqDir,
      windowsHide: true,
      stdio: ["ignore", backendLogFd, backendLogFd],
      env: { ...process.env, PYTHONIOENCODING: "utf-8", PYTHONUNBUFFERED: "1" }
    });
  } catch (err) {
    logLine(`HQ spawn failed: ${err && err.message}`);
    backendChild = null;
    return;
  }
  backendChild.on("error", (err) => logLine(`HQ process error: ${err && err.message}`));
  backendChild.on("exit", (code, signal) => {
    logLine(`HQ process exited (code=${code}, signal=${signal}).`);
    backendChild = null;
  });
}

function stopHqBackend() {
  if (!backendChild) return;
  const pid = backendChild.pid;
  backendChild = null;
  try {
    if (process.platform === "win32") {
      spawnSync("taskkill", ["/pid", String(pid), "/T", "/F"], {
        windowsHide: true,
        stdio: "ignore",
        timeout: 5000
      });
    } else {
      try {
        process.kill(pid, "SIGTERM");
      } catch {
        /* already exited */
      }
    }
  } catch {
    /* ignore cleanup failures */
  }
}

/* ------------------------------ App lifecycle ------------------------------ */

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    app.setName(APP_NAME);
    nativeTheme.themeSource = "dark";
    if (process.platform === "win32") app.setAppUserModelId(APP_ID);
    logLine(`${APP_NAME} ${app.getVersion()} starting (packaged=${app.isPackaged}).`);
    registerAppProtocol();
    session.defaultSession.on("will-download", (_event, item) => {
      try {
        if (typeof item.setSaveDialogOptions === "function") {
          const filename = item.getFilename();
          const ext = path.extname(filename).replace(/^\./, "");
          item.setSaveDialogOptions({
            title: ms("exportTitle"),
            defaultPath: path.join(app.getPath("downloads"), filename),
            ...(ext ? { filters: [{ name: ext.toUpperCase(), extensions: [ext] }] } : {})
          });
        }
      } catch {
        /* fall back to Electron's default download handling */
      }
    });
    Menu.setApplicationMenu(null);
    registerMenuIpc();
    createWindow();
    setTimeout(() => {
      startHqBackend().catch((err) => logLine(`HQ startup error: ${err && err.message}`));
    }, 600);
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on("before-quit", () => {
    stopHqBackend();
    try {
      if (typeof backendLogFd === "number") fs.closeSync(backendLogFd);
    } catch {
      /* ignore */
    }
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}
