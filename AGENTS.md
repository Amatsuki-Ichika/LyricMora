# AGENTS.md

本文件是面向 AI 编码代理（Claude Code、Codex、Cursor 等）的仓库工作指南。开始修改前请先读完本文件，再按需阅读 [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) 与 [`docs/HQ_ALIGN.md`](docs/HQ_ALIGN.md)。

## 项目一句话

LyricFlow 是一个零构建、可直接 `file://` 打开的纯前端逐字歌词编辑器；可选的 `tools/hq-align` 本地 Python 服务提供人声分离 + 多语种声学模型逐字对齐。

## 不可破坏的约束

1. **零构建、离线可用**：前端由 `index.html` 直接加载 `css/style.css` 和 `js/*.js`，不使用打包器、ES Module 或远程 CDN。不要引入需要 `npm run build` 才能运行的前端框架；界面库/技能里的设计原则可以在原生 JS + CSS 中落地。
2. **音频与歌词只在本机处理**：禁止把音频、歌词或用户数据发送到任何外部服务。本地服务只监听 `127.0.0.1`。不要加入遥测、分析脚本、远程字体或远程图片。
3. **原生 JS 风格**：`js/` 下模块均使用 IIFE + `"use strict"` + `var` / `function`，通过 `window.LyricFormats` 等全局对象衔接。保持相同风格，不混入 ESM `import/export`。（`async/await`、`const/let` 已在现有代码中使用，局部可读性优先。）
4. **手动校正是锚点**：`word.locked` 与 `word.manual` 的起点和结束时间必须被智能修正原样保留。任何修改 `tools/hq-align/engine.py` 或 `js/align.js` 的改动都必须回归验证锚点零改动。
5. **对齐结果必须可复现**：同一音频 + 同一歌词输入，在两个独立进程中应得到完全一致的起点/结束时间。不要引入未固定种子的随机逻辑。
6. **通用优先，禁止过拟合**：高精度对齐的阈值、权重与启发式必须来自通用音频/语言学证据。不要针对某一首歌（如 `p.h.`、`Telephone`）写特判、硬编码时间或歌曲名。本地测试素材位于仓库外，参考 [`docs/HQ_ALIGN.md`](docs/HQ_ALIGN.md) 的回归说明。
7. **不提交大文件与本地产物**：`tools/hq-align/models/`、`tools/hq-align/.cache/`、`.venv/`、`node_modules/`、`test-results/`、`playwright-report/` 已在 `.gitignore` 中。不要用 `git add -f` 绕过。
8. **修改前端资源后递增缓存版本**：`index.html` 中 CSS/JS 引用带有 `?v=YYYYMMDDx` 查询参数，修改后请更新版本号以便浏览器刷新缓存。

## 目录导航

| 路径 | 职责 |
| --- | --- |
| `index.html` | 页面结构：顶栏、时间轴、检查器、播放器、弹窗容器、Toast |
| `css/style.css` | 全部样式；设计令牌集中在 `:root` |
| `js/formats.js` | LRC/ELRC/SRT/VTT/TTML/JSON/TXT 解析与导出 |
| `js/romaji.js` | 日文假名/汉字转罗马音 |
| `js/beat.js` | BPM 识别 |
| `js/align.js` | 浏览器端快速起音修正 |
| `js/audio.js` | Web Audio 播放、频谱、节拍器、导出 WAV |
| `js/timeline.js` | Canvas 频谱/网格/波形、DOM 字块渲染、拖拽/缩放/滚动 |
| `js/ui.js` | 零依赖界面基础件：自定义视口内 tooltip、`title` 迁移、滑块填充 |
| `js/app.js` | 应用状态、撤销栈、会话持久化、修正流程与预览、快捷键 |
| `tools/hq-align/engine.py` | 本地高精度对齐核心 |
| `tools/hq-align/server.py` | FastAPI 桥接：`/api/ping`、`/api/align`、静态文件挂载 |
| `tests/smoke.spec.js` | Playwright 冒烟/界面验收测试（不参与运行时） |
| `docs/` | 架构与算法文档；改动行为时同步更新 |

## 常用命令

```powershell
# 全部前端脚本语法检查
npm run check:js

# Python 语法检查
& "python" -m py_compile tools/hq-align/engine.py tools/hq-align/server.py

# 本地高精度服务（端口 8765）
cd tools/hq-align
& "python" -m uvicorn server:app --host 127.0.0.1 --port 8765

# 纯静态服务（端口 8791）
python -m http.server 8791 --bind 127.0.0.1

# Playwright 浏览器验收（首次需 npm install 与 npx playwright install chromium）
npm run test:ui
# 如本机已装 Chromium，可用 CHROMIUM_PATH 指定可执行文件
```

> 仓库内的 `启动高精度修正.bat` 与本机真实 Python 路径相关；在其他机器上需要修改 `PY` 变量。

## 修改前的工作流

1. **先读再改**：定位涉及的文件与函数；前端交互改动先看 `js/timeline.js` / `js/app.js`，对齐精度改动先看 `docs/HQ_ALIGN.md` 与 `engine.py` 中对应阶段。
2. **保持改动聚焦**：不要顺手重构无关模块；不要引入当前任务不需要的依赖或抽象。
3. **改完立即验证**：
   - 前端：至少运行 `node --check`，并用真实浏览器打开页面检查控制台错误、布局与交互（Playwright 或浏览器工具）。
   - 对齐引擎：运行 `py_compile`，并对至少两首不同语言/风格的测试歌曲做回归（见下）。
   - UI 改动：检查桌面宽度与窄屏（如 1366×768、1024×768、390×844），同时验证 `prefers-reduced-motion` 与键盘焦点可见性。
4. **同步文档**：行为、接口、命令变化时更新 `README.md`、相关 `docs/*.md` 与 `CHANGELOG.md` 的 `[Unreleased]`。
5. **提交**：只在用户明确要求时提交；提交信息使用 Conventional Commits（`feat:`、`fix:`、`docs:`、`style:`、`refactor:`、`test:`、`chore:`）。

## 前端设计规范

界面追求“专业音频工作站 / 母带工作台”的精确感，避免通用后台模板味：

- **令牌先行**：颜色、字号、圆角、阴影、动效曲线统一从 `css/style.css` 的 `:root` 变量取值，不写孤立魔法数字。
- **配色**：深色碳黑底 + 冷色主强调 + 琥珀色播放头/提示；正文对比度至少 4.5:1，弱化文本不低于 3:1 且仅用于非关键信息。
- **排版**：界面使用系统无衬线字体栈（中文优先 `Microsoft YaHei UI` / `PingFang SC`），时间与数值使用等宽字体并开启 `tabular-nums`；不加载远程字体。
- **动效**：使用令牌化的缓出曲线（如 `--ease-out` / `--ease-spring`），时长 120–320ms；菜单/弹窗/Toast 有进入与退出状态；所有动画在 `prefers-reduced-motion: reduce` 下降级。
- **可访问性**：所有可交互控件有 `:focus-visible` 焦点环、可读的 `aria-label` / `aria-expanded` 状态；图标按钮不单独依赖颜色传达状态；弹窗支持 `Esc` 关闭与焦点管理。
- **浮层与提示**：导出菜单、自定义提示、Toast 不能被视口边缘裁切；窄屏下提供可用的响应式降级。
- **性能**：时间轴高频更新只改 `transform` / Canvas；避免在滚动/播放帧中触发布局抖动或大量 DOM 重建。

## 高精度对齐修改守则

引擎分为两遍：第一遍逐行融合声学结果并做约束；第二遍做单字重复展开（起音峰链 + 辅音噪声证据）与行尾 VAD 裁剪。关键函数：

- `Aligner.vocals`：Demucs 人声分离与 `.cache/<sha1>.vocals16.npy` 缓存；
- `align_mms_window` / `_ctc_window` / `_robust_rows`：多窗口扰动共识；
- `_compute_line_raw` / `_align_ctx` / `_apply_constraints`：单行对齐、全局偏移与融合；
- `_fix_compressed_pairs` / `_expand_token_repeats`：第二遍修正；
- `align_project`：总流程与输出（`updates`、`repeats`、`stats`）。

回归测试基线（2026-12 开发时观测值；测试素材在仓库外，可用本地环境复现）：

| 测试 | 观测值 |
| --- | --- |
| `p.h.` 第 10–18 行对照人工部分修改版（含 `注×5 / キ×5` 展开） | 起点 MAE ≈ 0.024s，最大 ≈ 0.220s；重复行 MAE ≈ 0.039s |
| `p.h.` 两次独立进程 | 463 个更新 0 差异；重复行一致 |
| `p.h.` 锚点（36 个字锁定/手动） | 0 改动 |
| `Telephone` 全曲对照人工修正版 | 起点 MAE ≈ 0.038s，93.2% ≤100ms，99.05% ≤200ms，最大 0.276s |

> `p.h.` 的人工参考只覆盖前 10–18 行；未修改的行不是可靠真值。不要用测试歌曲名称或时间点作为算法条件。

## 完成定义（Definition of Done）

- [ ] 需求已实现，未破坏零构建与离线约束
- [ ] `node --check` / `py_compile` 通过
- [ ] 浏览器实测通过（布局、交互、控制台无报错；必要时附截图）
- [ ] 回归测试通过（对齐引擎改动需附指标；锚点与确定性不变）
- [ ] 文档与 `CHANGELOG.md` 已同步
- [ ] 没有意外提交模型、缓存、音频或临时文件
