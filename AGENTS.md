# AGENTS.md

本文件是面向 AI 编码代理（Claude Code、Codex、Cursor 等）的仓库工作指南。开始修改前请先读完本文件，再按需阅读 [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) 与 [`docs/HQ_ALIGN.md`](docs/HQ_ALIGN.md)。

## 项目一句话

LyricFlow 是一个零构建、可直接 `file://` 打开的纯前端逐字歌词编辑器；可选的 `tools/hq-align` 本地 Python 服务提供人声分离 + 多语种声学模型逐字对齐。

**改动任何界面前先读 [`DESIGN.md`](DESIGN.md)**；设计决策来自对 UI UX Pro Max、Taste Skill、Emil Kowalski Skills、Impeccable 的逐份审阅，记录见 [`docs/UI_SKILLS.md`](docs/UI_SKILLS.md)。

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
| `js/ui.js` | 零依赖界面基础件：自定义视口内 tooltip（origin 感知、相邻即显）、`title` 迁移、滑块填充、skip link |
| `js/app.js` | 应用状态、撤销栈、会话持久化、修正流程与预览、快捷键、浮层/弹窗焦点管理 |
| `DESIGN.md` | 设计系统契约：令牌、字体、布局、动效、可访问性与文案规则 |
| `docs/UI_SKILLS.md` | 设计 skill 原始来源、检索结果、落地项与有意不采用项 |
| `NOTICE.md` | Lucide 图标 ISC/MIT 许可声明 |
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

# Playwright + axe 验收（首次需 npm install 与 npx playwright install chromium）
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

## 前端设计规范（摘要，完整规则见 `DESIGN.md`）

LyricFlow 是 **Operate（任务型工具）** 界面，方向为 “Signal Desk”：扁平、精确、数据优先，拒绝 AI 工具模板式的展示字体 + 紫蓝霓虹 + 玻璃光晕。

- **令牌先行**：颜色、字体、圆角、阴影、动效曲线统一取自 `css/style.css` 的 `:root`。
- **配色**：深石油青中性面（`--bg` `#0a1215` / `--bg-elev` `#0e181c` / `--panel` `#121f24`）+ 纸白正文 `#edf2ef` + 信号青 `--accent` `#2ec4b6` + 琥珀 `--amber` `#f2a65a`；禁止紫色/薰衣草强调色、渐变文字、装饰性径向渐变/玻璃模糊/零偏移彩色光晕。阴影只用于浮层且必须带 y 偏移软模糊。
- **排版**：一套系统无衬线字体承担全部界面角色（不使用展示字体做标题/按钮）；等宽字体仅用于时间码、标尺和测量数值并开启 `tabular-nums`；不加载远程字体。
- **图标**：只用内联 SVG（Lucide 2px 线性图标，见 `NOTICE.md`）；禁止 Unicode/emoji 充当图标；装饰图标加 `aria-hidden="true"`。
- **动效**：使用 `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` / `--ease-in-out` / `--ease-drawer`；按钮按下 `scale(0.97)` 120ms；tooltip 125ms（首次 380ms 延迟，相邻 tooltip 450ms 内即时无动画）；菜单 180/120ms + `transform-origin`；弹窗 240/160ms 居中；Toast 260ms `ease`；禁止 `ease-in`、禁止回弹/过冲曲线、禁止 `scale(0)` 入场、禁止对高频键盘动作加动画、禁止用 keyframes 做快速可打断控件；只动画 `transform`/`opacity`（进度条用 `scaleX`）；hover 位移动画必须包在 `(hover: hover) and (pointer: fine)` 内；`prefers-reduced-motion` 保留透明度/颜色反馈并移除位移。
- **可访问性**：`Tab` 首焦点为跳过链接；全局 `:focus-visible` 2px 信号青描边且不参与过渡；按钮在聚焦时 Enter/Space 走原生激活；弹窗 `role="dialog"` + `aria-modal` + 标题关联 + Tab 循环 + 关闭后焦点恢复；切换按钮 `aria-pressed`；进度条 `role="slider"`；图标按钮有可读 `aria-label`；保留页面缩放（禁止 `maximum-scale=1`）；`pointer: coarse` 下可点击目标 ≥ 44px。
- **浮层与提示**：菜单、自定义提示、Toast 不能被视口边缘裁切；导出菜单打开不泄漏为全局快捷键；修正流程必须先预览再应用，键盘可完成。
- **性能**：时间轴高频更新只改 `transform` / Canvas；不在播放/拖拽帧中写 `width`/`left` 等布局属性（进度/进度条用 transform）；窄屏 320/390 页面无横向溢出。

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
- [ ] `npm run test:ui`（Playwright + axe-core）通过；UI 改动遵循 `DESIGN.md`
- [ ] 回归测试通过（对齐引擎改动需附指标；锚点与确定性不变）
- [ ] 文档与 `CHANGELOG.md` 已同步
- [ ] 没有意外提交模型、缓存、音频或临时文件
