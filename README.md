<p align="center">
  <img src="desktop/assets/icon.png" width="120" alt="LyricMora app icon">
</p>

<h1 align="center">LyricMora</h1>

<div align="center">

<a href="README.zh-CN.md">简体中文</a> · <strong>English</strong>

</div>

<p align="center">A local-first, per-word lyric timing editor for the browser and Windows desktop: one continuous timeline, three-line preview, local high-accuracy alignment and multi-format import/export.</p>

<p align="center">
  <a href="https://github.com/Amatsuki-Ichika/LyricMora/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/Amatsuki-Ichika/LyricMora/ci.yml?label=CI&amp;style=flat-square&amp;color=2EA043"></a>
  <a href="https://github.com/Amatsuki-Ichika/LyricMora/releases/latest"><img alt="Windows 10/11 x64" src="https://img.shields.io/badge/Windows-10%2F11%20x64-0078D4?style=flat-square&amp;logo=windows&amp;logoColor=white"></a>
  <a href="LICENSE"><img alt="License: AGPL-3.0-or-later" src="https://img.shields.io/badge/License-AGPL--3.0--or--later-007EC6?style=flat-square"></a>
  <a href="https://react.dev"><img alt="React + TypeScript + Vite + Electron" src="https://img.shields.io/badge/React-TypeScript%20%2B%20Vite%20%2B%20Electron-61DAFB?style=flat-square&amp;logo=react&amp;logoColor=white"></a>
  <a href="https://github.com/Amatsuki-Ichika/LyricMora/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/Amatsuki-Ichika/LyricMora?sort=semver&amp;label=latest&amp;style=flat-square&amp;color=FE7D37"></a>
</p>

<p align="center">
  <a href="https://github.com/Amatsuki-Ichika/LyricMora/releases/latest"><img alt="Windows x64 | Download" src="https://img.shields.io/badge/Windows%20x64-Download-2F7DD1?style=for-the-badge&amp;logo=windows&amp;logoColor=white&amp;labelColor=1E407A"></a>
  <a href="https://github.com/Amatsuki-Ichika/LyricMora/releases/latest"><img alt="Offline web | Download" src="https://img.shields.io/badge/Offline%20web-Download-8A63D2?style=for-the-badge&amp;logo=html5&amp;logoColor=white&amp;labelColor=452D7C"></a>
</p>

<p align="center">
  <img src="preview.png" width="720" alt="LyricMora interface preview">
</p>

> **Docs:** [Design](DESIGN.md) · [Architecture](docs/ARCHITECTURE.md) · [HQ Align](docs/HQ_ALIGN.md) · [UI Skills](docs/UI_SKILLS.md) · [Release](docs/RELEASE.md) · [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md)

## Features

- **One continuous timeline** — all lines share a single timeline with drag-to-resize word blocks, neighbor snapping (`Alt` breaks), ghost gaps and word splitting.
- **Three-line preview** — previous / current / next line in its own flow area with per-word lighting and optional romaji; never covers the timeline or controls.
- **Local high-accuracy correction** — Demucs vocal separation + Japanese CTC + multilingual MMS + onset/repeat detection; preview per line before applying, with locked and manual words kept as anchors.
- **Editing tools** — inspector, dnd-kit word ordering, beat detection and grid, word-by-word metronome and multi-format import/export (LRC, Enhanced LRC, SRT, WebVTT, TTML, JSON, TXT).
- **Bilingual UI** — English and Simplified Chinese, following the system language and switchable from the top bar.
- **Offline and local** — single-file `dist/index.html`, Electron desktop app, no telemetry; audio and lyrics only talk to `127.0.0.1:8765`.

## Quick start

### Desktop app (Windows 10/11 x64)

Run `desktop\release\LyricMora-win32-x64\LyricMora.exe`. The download contains the desktop app only — Python dependencies and model weights are not bundled. On launch the app starts the local high-accuracy service automatically when a Python 3.12 environment with `uvicorn` / `fastapi` / `python-multipart` and local models are available: place models under `tools/hq-align/models/` in a source checkout, or under `%APPDATA%\LyricMora\hq-align\models\` for the packaged app (or set `hqDir` in `%APPDATA%\LyricMora\config.json`; see [desktop/README.md](desktop/README.md)). Without them the editor still opens normally with every editing feature; **Correct** requires the service.

```powershell
npm install
npm run build
npm --prefix desktop install
npm run desktop:package   # -> desktop/release/LyricMora-win32-x64/LyricMora.exe
```

### Offline web build

```powershell
npm install
npm run build      # -> dist/index.html
```

Open `dist/index.html` directly in a modern browser; `npm run dev` serves `http://127.0.0.1:8791`.

### Local high-accuracy correction

```powershell
pip install -r tools/hq-align/requirements.txt
```

Place the models as described in [docs/HQ_ALIGN.md](docs/HQ_ALIGN.md), then launch the desktop app (it starts the service automatically when Python and the models are available) or start the service manually from `tools/hq-align`:

```powershell
python -m uvicorn server:app --host 127.0.0.1 --port 8765
```

In the editor click **Correct** and wait for **Connected** before starting.

## Development

```powershell
npm run typecheck        # TypeScript check
npm run check:js         # legacy engine syntax check
npm run test:ui          # build + Playwright + axe + file:// check
npm run build-storybook  # Storybook static build
npm run design:penpot    # regenerate Penpot prototype + tokens
npm run design:screens   # regenerate design screenshots + preview.png
npm run mock:github      # local GitHub README/Release preview
```

CI runs type checks, syntax checks, the single-file build, Storybook and all tests on pushes to `main` and pull requests.

## Project layout

```text
src/              React UI, store, controller, i18n
js/               zero-dependency format, audio and timeline engines
desktop/          Electron desktop shell and packaging scripts
tools/hq-align/   local high-accuracy Python service
design/           Penpot prototype, screenshots, GitHub preview
docs/             architecture, alignment engine, UI skills
tests/            Playwright + axe-core acceptance tests
```

## Accuracy and privacy

Local high accuracy runs in two passes after vocal separation: acoustic alignment, then token-repeat expansion and line-end silence trimming. Observed development results: start-time MAE about 24ms on `p.h.` lines 10–18 and about 38ms on `Telephone`; see [docs/HQ_ALIGN.md](docs/HQ_ALIGN.md) for caveats and regression data.

Audio and lyrics stay on your machine: no external requests at runtime, no telemetry, models and caches stay local, and the optional Python service binds to `127.0.0.1` only. The repository contains no song audio, copyrighted full lyrics or model weights.

## Contributing and license

Contributions are welcome — read [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) first. Report security issues privately as described in [SECURITY.md](SECURITY.md).

LyricMora is released under [GNU AGPL v3.0 or later](LICENSE) (`AGPL-3.0-or-later`), Copyright (C) 2026 LyricMora contributors. Third-party notices are in [NOTICE.md](NOTICE.md).
