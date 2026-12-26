<p align="center">
  <img src="desktop/assets/icon.png" width="120" alt="LyricMora 应用图标">
</p>

<h1 align="center">LyricMora</h1>

<div align="center">

<strong>简体中文</strong> · <a href="README.md">English</a>

</div>

<p align="center">本地优先的逐字歌词时间轴编辑器，提供浏览器离线版与 Windows 桌面应用：连续时间轴、三行歌词预览、本地高精度对齐与多格式导入导出。</p>

<p align="center">
  <a href="https://github.com/Amatsuki-Ichika/LyricMora/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/Amatsuki-Ichika/LyricMora/ci.yml?label=CI&amp;style=flat-square&amp;color=2EA043"></a>
  <a href="https://github.com/Amatsuki-Ichika/LyricMora/releases/latest"><img alt="Windows 10/11 x64" src="https://img.shields.io/badge/Windows-10%2F11%20x64-0078D4?style=flat-square&amp;logo=windows&amp;logoColor=white"></a>
  <a href="LICENSE"><img alt="许可证：AGPL-3.0-or-later" src="https://img.shields.io/badge/License-AGPL--3.0--or--later-007EC6?style=flat-square"></a>
  <a href="https://react.dev"><img alt="React + TypeScript + Vite + Electron" src="https://img.shields.io/badge/React-TypeScript%20%2B%20Vite%20%2B%20Electron-61DAFB?style=flat-square&amp;logo=react&amp;logoColor=white"></a>
  <a href="https://github.com/Amatsuki-Ichika/LyricMora/releases/latest"><img alt="最新版本" src="https://img.shields.io/github/v/release/Amatsuki-Ichika/LyricMora?sort=semver&amp;label=latest&amp;style=flat-square&amp;color=FE7D37"></a>
</p>

<p align="center">
  <a href="https://github.com/Amatsuki-Ichika/LyricMora/releases/latest"><img alt="Windows x64 | Download" src="https://img.shields.io/badge/Windows%20x64-Download-2F7DD1?style=for-the-badge&amp;logo=windows&amp;logoColor=white&amp;labelColor=1E407A"></a>
  <a href="https://github.com/Amatsuki-Ichika/LyricMora/releases/latest"><img alt="Offline web | Download" src="https://img.shields.io/badge/Offline%20web-Download-8A63D2?style=for-the-badge&amp;logo=html5&amp;logoColor=white&amp;labelColor=452D7C"></a>
</p>

<p align="center">
  <img src="preview.png" width="720" alt="LyricMora 界面预览">
</p>

> **Docs**：[Design](DESIGN.md) · [Architecture](docs/ARCHITECTURE.md) · [HQ Align](docs/HQ_ALIGN.md) · [UI Skills](docs/UI_SKILLS.md) · [Release](docs/RELEASE.md) · [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md)

## 特性

- **单条连续时间轴** — 所有行共享一条时间轴，支持拖动字块时长、相邻字磁吸（`Alt` 断开）、Ghost Gap 与拆字。
- **三行歌词预览** — 上一行 / 当前行 / 下一行位于独立流式区域，逐字点亮并可选 Romaji，不遮挡时间轴或控件。
- **本地高精度修正** — Demucs 人声分离 + 日语 CTC + 多语种 MMS + 起音 / 重复检测；先按行 Preview 再应用，锁定与手动校准的字保持为 Anchor。
- **编辑工具** — Inspector、dnd-kit Word Order、识拍与节拍网格、逐字节拍器，以及多格式导入导出（LRC、Enhanced LRC、SRT、WebVTT、TTML、JSON、TXT）。
- **双语界面** — English 与简体中文，首次启动跟随系统语言，可在顶栏切换。
- **离线与本地** — 单文件 `dist/index.html`、Electron 桌面应用、无遥测；音频与歌词只与本机 `127.0.0.1:8765` 通信。

## 快速开始

### 桌面应用（Windows 10/11 x64）

运行 `desktop\release\LyricMora-win32-x64\LyricMora.exe`。下载包只包含桌面应用本身，不包含 Python 依赖与模型权重。当本机可用 Python 3.12 环境具备 `uvicorn` / `fastapi` / `python-multipart` 且模型可用时，应用会在后台自动启动本地高精度服务：源码环境把模型放在 `tools/hq-align/models/`，打包版放在 `%APPDATA%\LyricMora\hq-align\models\`（或在 `%APPDATA%\LyricMora\config.json` 设置 `hqDir`，详见 [desktop/README.md](desktop/README.md)）。缺少环境或模型时编辑器仍可正常打开并使用全部编辑功能，但 **Correct** 需要该服务。

```powershell
npm install
npm run build
npm --prefix desktop install
npm run desktop:package   # -> desktop/release/LyricMora-win32-x64/LyricMora.exe
```

### 浏览器离线版

```powershell
npm install
npm run build      # -> dist/index.html
```

直接用现代浏览器打开 `dist/index.html`；开发时运行 `npm run dev`（`http://127.0.0.1:8791`）。

### 启用本地高精度修正

```powershell
pip install -r tools/hq-align/requirements.txt
```

按 [docs/HQ_ALIGN.md](docs/HQ_ALIGN.md) 准备模型，然后启动桌面版（Python 与模型可用时会自动启动服务），或在 `tools/hq-align` 中手动启动服务：

```powershell
python -m uvicorn server:app --host 127.0.0.1 --port 8765
```

在编辑器中点击 **Correct**，确认显示 **Connected** 后再开始修正。

## 开发

```powershell
npm run typecheck        # TypeScript 检查
npm run check:js         # 旧引擎语法检查
npm run test:ui          # 构建 + Playwright + axe + file:// 验收
npm run build-storybook  # Storybook 静态构建
npm run design:penpot    # 重新生成 Penpot 原型与 Tokens
npm run design:screens   # 重新生成设计截图与 preview.png
npm run mock:github      # 本地 GitHub README / Release 预览
```

CI 会在 `main` 推送与 Pull Request 上运行类型检查、语法检查、单文件构建、Storybook 与全部测试。

## 项目结构

```text
src/              React 界面、store、controller、i18n
js/               零依赖格式、音频与时间轴引擎
desktop/          Electron 桌面壳与打包脚本
tools/hq-align/   本地高精度 Python 服务
design/           Penpot 原型、设计截图、GitHub 预览
docs/             架构、对齐引擎与 UI skill 记录
tests/            Playwright + axe-core 验收测试
```

## 精度与隐私

本地高精度在 Vocal Separation 后分两遍运行：声学对齐，再做单字重复展开与行尾静音裁剪。开发期观测结果：`p.h.` 第 10–18 行起点 MAE 约 24ms，`Telephone` 约 38ms；说明与回归数据见 [docs/HQ_ALIGN.md](docs/HQ_ALIGN.md)。

音频与歌词只留在本机：运行时不发起外部请求、无遥测，模型与缓存都在本地，可选 Python 服务仅绑定 `127.0.0.1`。仓库不包含歌曲音频、受版权保护的完整歌词或模型权重。

## 参与贡献与许可证

欢迎参与贡献，请先阅读 [CONTRIBUTING.md](CONTRIBUTING.md) 与 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)；安全问题请按 [SECURITY.md](SECURITY.md) 私下报告。

LyricMora 以 [GNU AGPL v3.0 或更高版本](LICENSE)（`AGPL-3.0-or-later`）发布，Copyright (C) 2026 LyricMora contributors。第三方许可见 [NOTICE.md](NOTICE.md)。
