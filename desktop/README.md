# LyricMora Desktop App (Electron)

`desktop/` is the Windows desktop shell for LyricMora: it loads the single-file frontend `dist/index.html` in a native window and optionally starts the local high-accuracy correction service in the background.

## Run and package

```powershell
# From the repository root
npm install
npm run build                  # generate dist/index.html
npm --prefix desktop install   # install Electron and @electron/packager
npm run desktop                # run the desktop shell in dev
npm run desktop:package        # package -> desktop/release/LyricMora-win32-x64/LyricMora.exe
```

The packaged app can be started directly via `desktop\release\LyricMora-win32-x64\LyricMora.exe` or the root `启动 LyricMora.bat`. `desktop/node_modules/`, `desktop/release/` and `desktop/.stage/` are ignored by `.gitignore`.

> Electron 44's npm package has no postinstall; `npm --prefix desktop install` runs `scripts/ensure-electron.mjs`, which extracts `electron-v44.7.2-win32-x64.zip` from the local Electron cache or `ELECTRON_ZIP_DIR`, falling back to Electron's official `install.js` download when no cache is found. If the binary is still missing, run `node desktop/node_modules/electron/install.js` manually.
## Main process behavior (`main.cjs`)

- **Loading**: registers the standard/secure `app://lyricmora/` protocol serving only `dist/index.html`; dev reads the repo `dist/`, packaged reads `resources/dist/`. The page has a stable origin so `localStorage`, IndexedDB and local `fetch` work normally.
- **Security**: `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`; `preload.cjs` exposes only `window.lyricmoraDesktop` through `contextBridge` (platform, whitelisted menu action IPC, and `setLocale`); in-window navigation and new windows are denied, external links go to the system browser.
- **Title bar and menus**: `titleBarStyle: "hidden"` + `titleBarOverlay` (`#111112` / `#f2f2f3` / 32px) removes the white system title bar while keeping native minimize/maximize/close buttons; the renderer `DesktopTitleBar` shows the app icon and localized File / View / Help menus in the 32px dark integrated title bar (File: Load audio `Ctrl+O`, Load lyrics `Ctrl+Shift+O`, Quit; View: Reload, Actual size, Zoom in/out interface, Toggle fullscreen `F11`; Help: Keyboard shortcuts & operations `F1`, Open data directory, View local service log, About). Menu actions go through `window.lyricmoraDesktop.menu(action)` → `desktop:menu` IPC to the whitelisted `runMenuAction` in main; main also handles `Ctrl+O / Ctrl+Shift+O / Ctrl+= / Ctrl+- / Ctrl+0 / F11 / F1` with `before-input-event`. The native application menu is `null` to avoid an extra white/system menu bar.
- **Window and icon**: single instance; remembers size/position/maximized state in `%APPDATA%\LyricMora\window-state.json`; minimum 960×620; default fits the primary work area up to 1440×900; `backgroundColor: #0b0b0c`; `nativeTheme.themeSource = "dark"`. `assets/icon.ico` uses the same Lucide `AudioLines` cobalt brand mark as the web top bar / `index.html` favicon and is copied to `resources/icon.ico` for `BrowserWindow` when packaging.
- **Export**: `will-download` opens the system “Save as” dialog via `setSaveDialogOptions` (title localized through `desktop:locale`).
- **Local high-accuracy service**: after launch, waits 600ms then probes `http://127.0.0.1:8765/api/ping`; reuses an existing service. Otherwise locates the HQ directory (`LYRICMORA_HQ_DIR` → `hqDir` in `%APPDATA%\LyricMora\config.json` → repo `tools/hq-align` / executable ancestor search → packaged resources copied to `%APPDATA%\LyricMora\hq-align`), then finds an interpreter importing `uvicorn, fastapi, multipart` in the order `LYRICMORA_PYTHON` → config `python` → `tools/hq-align/python-path.txt` → `.venv` → `py -3.12` / `py -3` / `python` / `python3`, and runs `python -m uvicorn server:app --host 127.0.0.1 --port 8765` hidden. Logs go to `%APPDATA%\LyricMora\desktop.log` and `hq-align.log`; on exit `taskkill /T /F` terminates the child process started by this app. Smart correction uses only this local high-accuracy service; when it is not connected the Correct dialog shows Not connected, disables Start correction and offers Check again.
- **Environment variables**: `LYRICMORA_PYTHON`, `LYRICMORA_HQ_DIR`, `LYRICMORA_NO_HQ=1` (disable auto-start of the local service), `ELECTRON_ZIP_DIR` (Electron cache for packaging). The desktop app looks for Python in this order: `LYRICMORA_PYTHON` → `config.json` `python` → `python-path.txt` → `hqDir/.venv` → project `.venv` → `py -3.12` / `py -3` / `python` / `python3`.

## Configuration example

`%APPDATA%\LyricMora\config.json`:

```json
{
  "python": "D:\\path\\to\\python.exe",
  "hqDir": "D:\\path\\to\\lyric-editor\\tools\\hq-align"
}
```

Or write `tools/hq-align/python-path.txt` locally (one `python.exe` path, git-ignored).

Model weights are not bundled with the desktop app. Place them under `tools/hq-align/models/` in a source checkout as described in [`docs/HQ_ALIGN.md`](../docs/HQ_ALIGN.md); for the packaged app the bundled service sources are staged to `%APPDATA%\LyricMora\hq-align`, so place `models/` under `%APPDATA%\LyricMora\hq-align\models\` (and optionally `python-path.txt` beside it), or provide `models/` inside the directory `hqDir` points to. A copy of the HQ Align guide ships as `resources/docs/HQ_ALIGN.md` and is also available in the repository docs.
