# 参与贡献

感谢你愿意改进 LyricFlow！无论是报告问题、改进对齐精度，还是优化界面与文档，都欢迎参与。

## 开始之前

1. 阅读 [`README.md`](README.md)、[`DESIGN.md`](DESIGN.md)、[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) 与 [`docs/HQ_ALIGN.md`](docs/HQ_ALIGN.md)。
2. 搜索现有 Issue，避免重复。
3. 较大的改动建议先开 Issue 讨论方案，再提交 PR。
4. 参与本项目即表示你同意遵守 [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md)。

## 开发环境

### 前端

前端使用 React 19 + TypeScript + Vite 8 + Tailwind CSS v4；旧连续时间轴与音频/格式引擎保留在 `js/` 并由 Vite 打包。

```powershell
npm install
npm run dev        # http://127.0.0.1:8791（热更新）
npm run build      # 生成单文件离线产物 dist/index.html，可直接 file:// 打开
```

请保持 `npm run build` 的产物无需服务器即可运行（内联全部脚本与样式），不要引入远程 CDN、远程字体或需要运行时联网的资源。`npm run build:web` 仅作为普通多文件静态构建的备用方式。

### 本地高精度服务（可选）

```powershell
pip install -r tools/hq-align/requirements.txt
cd tools/hq-align
python -m uvicorn server:app --host 127.0.0.1 --port 8765
```

模型权重需按 [`docs/HQ_ALIGN.md`](docs/HQ_ALIGN.md) 放到 `tools/hq-align/models/`，不随仓库分发。服务存在 `dist/index.html` 时也会托管编辑器页面。

### 浏览器验收与 Storybook（可选）

需要 Node.js 18+ 与 Playwright Chromium：

```powershell
npm install
npx playwright install chromium   # 若本机尚无浏览器
npm run test:ui                   # 先 npm run build，再跑 Playwright + axe + file:// 构建检查
npm run build-storybook           # 如改动组件状态或 stories
npm run design:penpot             # 如改动设计令牌/布局，重新生成 Penpot 原型与令牌
```

## 代码约定

- **React 前端（`src/`）**：TypeScript + TSX；状态通过 `src/store.ts` 的 `useApp(selector)` 订阅，动作集中在 `src/app/controller.ts` 的 `actions`。界面组件尽量保持纯展示（如 `LyricsHudView`、`EmptyStateView`、`PreviewDialogView`），便于 Storybook 单测与复用。
- **组件库**：`src/components/ui/` 为拷入并改写过的 shadcn/ui 风格组件（基于 Radix UI），沿用 `cn()` + `cva` + `data-slot`；图标统一使用 `lucide-react`；浮层、动效、Toast、拖拽、图表分别使用 Floating UI、Motion、Sonner、dnd-kit、Recharts。不要引入第二套 UI 框架或远程资源。
- **设计令牌**：颜色/字体/圆角/阴影/缓动定义在 `src/styles/tokens.css`，经 `src/styles/app.css` 的 Tailwind `@theme inline` 暴露为工具类。新增或修改颜色时先在 `[data-theme="mono"]` 完成纯灰度层级校验，再更新 `:root` 的黑白主色 + 强调色色值，并同步 `design/penpot/build.mjs`。页面以中性黑白灰为主，不使用绿色/青色或紫蓝强调色，禁止渐变文字、装饰性光晕/玻璃模糊与硬编码孤立色值。
- **旧引擎（`js/`）**：`formats.js`、`romaji.js`、`beat.js`、`align.js`、`audio.js`、`timeline.js` 保持 IIFE + `"use strict"` + `var/function` + `window.*` 风格，由 `src/legacy/legacy.ts` 导入；不要混入 ESM `import/export`，也不要向其中添加界面逻辑。
- **单文件离线约束**：`dist/`、`storybook-static/`、`node_modules/` 不提交（见 `.gitignore`）；`design/penpot/*.penpot`、`design/penpot/lyricflow.tokens.json`、`design/screens/*.png` 是刻意的设计交付物。
- **Python**：兼容 Python 3.12；新增逻辑优先纯函数、无随机性，便于回归测试；异常在服务层统一转成 JSON 错误。
- **性能**：播放 tick 不重建时间轴 React DOM；高频更新只改 `transform` / Canvas / CSS 变量；避免在播放/拖拽帧中写 `width`/`left`。
- **三行 HUD 契约**：`LyricsHud` 固定上一行/当前行/下一行，位于工具栏与时间轴之间的流式区域（桌面 126px、移动 114px），不得覆盖工具栏、时间轴、检查器、播放器或空状态；改动后必须跑 `tests/smoke.spec.js` 中的几何断言。
- **格式与文案**：界面与文档以中文为主；代码标识符与注释可中英混用，注释只解释非显而易见的“为什么”。

## 提交规范

- 每个 PR 聚焦单一主题，避免夹带无关重构。
- 提交信息使用 [Conventional Commits](https://www.conventionalcommits.org/zh-hans/)：
  - `feat: 新增功能`
  - `fix: 修复缺陷`
  - `docs: 文档更新`
  - `style: 仅样式/视觉调整`
  - `refactor: 不改变行为的重构`
  - `test: 测试相关`
  - `chore: 构建/依赖/杂项`
- 行为变化需同步更新 `CHANGELOG.md` 的 `[Unreleased]` 与相关文档。

## 测试清单

提交 PR 前请至少确认：

- [ ] `npm run typecheck` 无错误
- [ ] `npm run check:js` 通过（旧引擎语法；如改动 `js/*.js`）
- [ ] `npm run build` 通过，且 `dist/index.html` 能直接以 `file://` 打开运行
- [ ] `npm run test:ui` 通过（Playwright + axe-core + `file://` 构建检查），并在桌面与窄屏宽度下实际操作页面，控制台无报错
- [ ] 如改动界面交互/组件状态：先对照 `DESIGN.md`，更新或新增 `src/stories/` 下对应 story，`npm run build-storybook` 通过
- [ ] 如改动设计令牌或关键布局：运行 `npm run design:penpot`，并同步更新 `design/screens/` 下的灰度与彩色截图
- [ ] 如改动对齐引擎：`python -m py_compile tools/hq-align/*.py` 通过，重新跑回归并对齐基线，检查锚点保持与重复运行一致性
- [ ] 不提交 `dist/`、`storybook-static/`、`node_modules/`、模型权重、`.cache/`、音频、测试截图产物或 `.env`
- [ ] 隐私约束未被破坏：音频与歌词仍只在本机处理

## 报告问题

请尽量提供：

- 复现步骤与期望结果；
- 浏览器版本、操作系统；若涉及高精度修正，请附 CPU/GPU 与是否使用 CUDA；
- 可公开的示例歌词与音频片段（不得包含你无权分享的内容）；
- 控制台/服务端日志与截图。

## 安全与隐私

请勿在公开 Issue 中粘贴个人音频、私人歌词文件或本地路径中的敏感信息。安全漏洞请按 [`SECURITY.md`](SECURITY.md) 报告。
