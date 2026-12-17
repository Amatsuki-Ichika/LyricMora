# AGENTS.md

本文件是面向 AI 编码代理（Claude Code、Codex、Cursor 等）的仓库工作指南。开始修改前请先读完本文件，再按需阅读 [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) 与 [`docs/HQ_ALIGN.md`](docs/HQ_ALIGN.md)。

## 项目一句话

LyricFlow 是一个逐字歌词可视化编辑器：前端使用 **React 19 + Vite 8 + Tailwind CSS v4 + shadcn/ui 风格组件（Radix UI）+ Lucide**，构建为**单文件 `dist/index.html`**（可直接 `file://` 打开，离线可用）；连续时间轴、音频与格式解析引擎保留在 `js/` 的零依赖模块中。可选的 `tools/hq-align` 本地 Python 服务提供人声分离 + 多语种声学模型逐字对齐。

**改动任何界面前先读 [`DESIGN.md`](DESIGN.md)**；设计决策来自对 UI UX Pro Max、Taste Skill、Emil Kowalski Skills、Impeccable 的逐份审阅，以及 Penpot / shadcn / Motion / Magic UI / Floating UI / Sonner / dnd-kit / Recharts / Storybook 的落地记录，见 [`docs/UI_SKILLS.md`](docs/UI_SKILLS.md) 与 [`design/penpot/README.md`](design/penpot/README.md)。

## 不可破坏的约束

1. **离线与单文件可用**：`npm run build` 必须产出内联全部脚本与样式的 `dist/index.html`（`vite-plugin-singlefile`），并能在 `file://` 下直接运行。不要引入远程 CDN、远程字体、远程图片或需要运行时联网的资源；`npm run build:web` 仅作为普通多文件静态构建的备用选项。
2. **音频与歌词只在本机处理**：禁止把音频、歌词或用户数据发送到任何外部服务。本地服务只监听 `127.0.0.1`。不要加入遥测、分析脚本或第三方统计。
3. **技术栈与目录约定**：
   - React 组件与状态在 `src/`（TypeScript + TSX）；入口 `src/main.tsx` → `src/App.tsx`。
   - 设计令牌在 `src/styles/tokens.css`，Tailwind v4 主题映射与基础样式在 `src/styles/app.css`，时间轴专用样式在 `src/styles/timeline.css`。
   - `src/components/ui/` 是拷入项目并按设计令牌改写的 shadcn/ui 风格组件（基于 `@radix-ui/*`）；新增 shadcn 组件时沿用 `cn()` + `data-slot` + `cva` 约定。`components.json` 记录别名与样式配置。
   - 图标只用 `lucide-react`（2px 线性）；不要让 Unicode/emoji 充当图标。
   - 动效/浮层/提示/拖拽/图表分别使用 `motion/react`、`@floating-ui/react`、`sonner`、`@dnd-kit/*`、`recharts`；Magic UI 的改编组件放在 `src/components/magicui/`。所有动效必须遵守 `prefers-reduced-motion`。
   - `js/` 下的 `formats.js`、`romaji.js`、`beat.js`、`align.js`、`audio.js`、`timeline.js` 保留原有 IIFE/`window.*` 风格，由 `src/legacy/legacy.ts` 以副作用导入并打包；不要把它们改写成 ESM，也不要把界面逻辑塞回 `js/`。
4. **手动校正是锚点**：`word.locked` 与 `word.manual` 的起点和结束时间必须被智能修正原样保留。任何修改 `tools/hq-align/engine.py` 或 `js/align.js` 的改动都必须回归验证锚点零改动。
5. **对齐结果必须可复现**：同一音频 + 同一歌词输入，在两个独立进程中应得到完全一致的起点/结束时间。不要引入未固定种子的随机逻辑。
6. **通用优先，禁止过拟合**：高精度对齐的阈值、权重与启发式必须来自通用音频/语言学证据。不要针对某一首歌（如 `p.h.`、`Telephone`）写特判、硬编码时间或歌曲名。本地测试素材位于仓库外，参考 [`docs/HQ_ALIGN.md`](docs/HQ_ALIGN.md) 的回归说明。
7. **三行歌词预览（HUD）契约**：`src/components/LyricsHud.tsx` 固定显示上一行 / 当前行 / 下一行三行，位于工具栏与时间轴之间的**普通文档流**（桌面高 126px、移动高 114px），绝不能覆盖工具栏、时间轴、检查器、播放器或空状态；收起时时间轴直接顶到工具栏下方。修改 HUD 后必须跑对应 Playwright 几何断言（见 `tests/smoke.spec.js`）。
8. **黑白主色 + 强调色**：“先黑白再上色”指整个页面以中性黑白灰为主色，其他颜色只作少量状态强调——纸白 `--accent` 为主强调，琥珀用于播放头/提醒，珊瑚红用于危险，钢蓝用于就绪；不使用绿色。新增或调整颜色时，先在 `tokens.css` 的 `[data-theme="mono"]` 纯灰度令牌中验证明度层级，再更新 `:root` 令牌；同步更新 `design/penpot/build.mjs` 的 `MONO` / `COLOR` 调色板与 `docs/UI_SKILLS.md`。Penpot 原型和截图通过 `npm run design:penpot` / `npm run design:screens` 重新生成。
9. **不提交大文件与本地产物**：`tools/hq-align/models/`、`tools/hq-align/.cache/`、`.venv/`、`node_modules/`、`dist/`、`storybook-static/`、`test-results/`、`playwright-report/` 已在 `.gitignore` 中。不要用 `git add -f` 绕过。`design/penpot/*.penpot`、`design/screens/*.png` 是刻意的设计交付物，可以提交。

## 目录导航

| 路径 | 职责 |
| --- | --- |
| `index.html` | Vite 入口模板（开发时加载 `/src/main.tsx`） |
| `src/main.tsx` / `src/App.tsx` | React 挂载与整体布局：Topbar / TimelineToolbar / LyricsHud / TimelineStage / Inspector / Player / Dialogs / DropOverlay / Toaster |
| `src/store.ts` | 极简外部 store：`getState`、`setState`、`useApp(selector)`（`useSyncExternalStore`） |
| `src/app/controller.ts` | 应用控制器：撤销/重做、播放与节拍器、时间轴挂载、选择、编辑操作、文件载入、持久化、HQ ping、修正流程、导出、快捷键、拖放 |
| `src/legacy/legacy.ts` | 副作用加载 `js/` 六个引擎模块并导出 `getLegacy()` |
| `src/components/ui/` | shadcn/ui 风格组件：button、dialog、alert-dialog、tooltip、slider、input、label、toggle、badge、separator、checkbox、radio-group、tabs |
| `src/components/magicui/` | Magic UI 改编组件：number-ticker、blur-fade、border-beam |
| `src/components/ExportMenu.tsx` | Floating UI 定位的导出菜单（offset/flip/shift/size + 键盘菜单导航） |
| `src/components/LyricsHud.tsx` | 三行歌词预览（纯展示 `LyricsHudView` + 连接 store 的 `LyricsHud`） |
| `src/components/Inspector.tsx` / `SortableWordOrder.tsx` | 检查器与 dnd-kit 字序拖拽列表 |
| `src/components/dialogs/` | HelpDialog、CorrectionDialog、PreviewDialog、LineEditorDialog、ClearConfirmDialog |
| `src/components/CorrectionShiftChart.tsx` | Recharts 逐行最大位移柱状图 |
| `src/components/Toaster`（`AppToaster.tsx`） | Sonner 提示（弹窗打开时移到右上角） |
| `src/styles/tokens.css` | 语义令牌：`:root`（黑白主色 + 强调色）与 `[data-theme="mono"]`（纯灰度校验） |
| `src/styles/app.css` | Tailwind v4 导入、`@theme inline`、基础样式、弹窗/滑块/Sonner/Reduce-motion/粗指针样式 |
| `src/styles/timeline.css` | 时间轴字块、行标记、播放头、扫描线、行内编辑器样式（颜色使用 `color-mix(var(--token))`） |
| `src/stories/` + `.storybook/` | Storybook 配置与 stories（灰度/彩色、HUD、空状态、控件、字序、图表、修正预览） |
| `js/formats.js` | LRC/ELRC/SRT/VTT/TTML/JSON/TXT 解析与导出 |
| `js/romaji.js` | 日文假名/汉字转罗马音 |
| `js/beat.js` | BPM 识别 |
| `js/align.js` | 浏览器端快速起音修正 |
| `js/audio.js` | Web Audio 播放、频谱、节拍器、导出 WAV |
| `js/timeline.js` | Canvas 频谱/网格/波形、DOM 字块渲染、拖拽/缩放/滚动（颜色从 CSS 令牌读取） |
| `design/penpot/` | Penpot 原型生成脚本、`.penpot` 原型、DTCG 令牌 JSON 与说明 |
| `design/screens/` | 纯灰度校验与黑白主色定稿设计截图 |
| `tools/hq-align/engine.py` | 本地高精度对齐核心 |
| `tools/hq-align/server.py` | FastAPI 桥接：`/api/ping`、`/api/align`；存在 `dist/` 时静态挂载 `dist/index.html` |
| `tests/smoke.spec.js` | Playwright 冒烟/界面验收测试（含三行 HUD 几何断言、dnd-kit 字序、修正预览、导出下载、响应式） |
| `tests/accessibility.spec.js` | axe-core 无障碍审计（桌面各状态 + 移动端空状态与示例） |
| `tests/build.spec.js` | 单文件 `dist/index.html` 的 `file://` 离线加载验收 |
| `docs/` | 架构、对齐算法与设计 skill 记录；改动行为时同步更新 |

## 常用命令

```powershell
# 安装前端依赖（首次）
npm install

# 开发服务器（127.0.0.1:8791，热更新）
npm run dev

# 构建单文件离线产物 -> dist/index.html，可直接双击/file:// 打开
npm run build

# 普通多文件静态构建（部署到静态站点时可选）
npm run build:web

# 类型检查与旧引擎语法检查
npm run typecheck
npm run check:js

# Python 语法检查
& "python" -m py_compile tools/hq-align/engine.py tools/hq-align/server.py

# 本地高精度服务（端口 8765；有 dist 时同时托管编辑器）
cd tools/hq-align
& "python" -m uvicorn server:app --host 127.0.0.1 --port 8765

# Playwright + axe 验收（会先执行 npm run build；首次需浏览器）
npm run test:ui
# 如本机已装 Chromium，可用 CHROMIUM_PATH 指定可执行文件

# Storybook 组件工作台
npm run storybook
npm run build-storybook

# 重新生成 Penpot 原型与 DTCG 令牌
npm run design:penpot

# 重新生成灰度/彩色设计截图（先 npm run build；CHROMIUM_PATH 可选）
npm run design:screens
```

> `启动高精度修正.bat` 与本机真实 Python 路径相关；在其他机器上需要修改 `PY` 变量。若 `dist/index.html` 不存在，脚本会先尝试 `npm run build`。

## 修改前的工作流

1. **先读再改**：定位涉及的文件与函数；前端交互改动先看 `src/app/controller.ts` 与 `js/timeline.js`，界面组件看 `src/components/`，对齐精度改动先看 `docs/HQ_ALIGN.md` 与 `engine.py` 中对应阶段。
2. **保持改动聚焦**：不要顺手重构无关模块；不要引入当前任务不需要的依赖或抽象。
3. **改完立即验证**：
   - 前端：`npm run typecheck`、`npm run build`，并用真实浏览器打开页面（Playwright 测试或浏览器工具）检查控制台报错、布局与交互。
   - 对齐引擎：运行 `py_compile`，并对至少两首不同语言/风格的测试歌曲做回归（见下）。
   - UI 改动：检查桌面（1440×900、1024×768）与窄屏（390×844、320×844），同时验证 `prefers-reduced-motion`、键盘焦点可见性与三行 HUD 不遮挡其他元素；如改动组件状态，更新/新增 Storybook story 并执行 `npm run build-storybook`。
   - 令牌/布局改动：执行 `npm run design:penpot`，并重新生成灰度/彩色截图（见 `design/penpot/README.md`）。
4. **同步文档**：行为、接口、命令变化时更新 `README.md`、相关 `docs/*.md` 与 `CHANGELOG.md` 的 `[Unreleased]`。
5. **提交**：只在用户明确要求时提交；提交信息使用 Conventional Commits（`feat:`、`fix:`、`docs:`、`style:`、`refactor:`、`test:`、`chore:`）。

## 前端设计规范（摘要，完整规则见 `DESIGN.md`）

LyricFlow 是 **Operate（任务型工具）** 界面，方向为 “Signal Desk”：扁平、精确、数据优先，拒绝 AI 工具模板式的展示字体 + 紫蓝霓虹 + 玻璃光晕。

- **令牌先行**：颜色、字体、圆角、阴影、动效曲线统一取自 `src/styles/tokens.css` 与 `src/styles/app.css` 的 Tailwind `@theme inline` 映射；组件内不写孤立色值。
- **配色（黑白主色 + 强调色）**：中性黑白灰中性面（`--bg` `#0b0b0c` / `--bg-elev` `#111112` / `--panel` `#171718` / `--panel-2` `#202022`）+ 纸白正文 `#ececec`；纸白 `--accent` `#f2f2f2` 作主强调（选中/焦点/进度/主按钮）；琥珀 `--amber` `#e8aa5f` 只用于播放头/提醒/待确认；珊瑚红 `--danger` `#e66d76` 只用于危险与错误；钢蓝 `--success` `#9cbfef` 只用于就绪/成功状态；**不使用绿色**。禁止紫色/薰衣草强调色、渐变文字、装饰性径向渐变/玻璃模糊/零偏移彩色光晕。阴影只用于浮层且必须带 y 偏移软模糊。`[data-theme="mono"]` 是纯灰度校验主题，用于 Storybook / Penpot / 灰度截图。
- **排版**：一套系统无衬线字体承担全部界面角色（不使用展示字体做标题/按钮）；等宽字体仅用于时间码、标尺和测量数值并开启 `tabular-nums`；不加载远程字体。
- **图标**：只用 Lucide（`lucide-react`，`aria-hidden`）；禁止 Unicode/emoji 充当图标。
- **动效**：使用 `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` / `--ease-in-out` / `--ease-drawer`；按钮按下 `scale(0.97)` 120ms；Tooltip 用 Radix Provider（`delayDuration=380`、`skipDelayDuration=450`、`disableHoverableContent`，Radix 自动给出 `delayed-open` / `instant-open`）；导出菜单由 Floating UI 定位、Motion 以触发点为原点动画（180/120ms，键盘打开 `data-instant` 跳过动画）；检查器进出用 Motion（180/120ms）；弹窗用 Radix Dialog + `.modal` keyframes（240/160ms，居中 scale .96）；Toast 用 Sonner；HUD 行切换用 Motion（180ms，减弱动效仅透明度）；禁止 `ease-in`、禁止回弹/过冲、禁止 `scale(0)` 入场；只动画 `transform`/`opacity`（进度条用 `scaleX`）；hover 位移动画只用于精细指针；`prefers-reduced-motion` 保留透明度/颜色反馈并移除位移。
- **可访问性**：`Tab` 首焦点为跳过链接；全局 `:focus-visible` 2px 纸白描边；按钮在聚焦时 Enter/Space 走原生激活；弹窗 `role="dialog"` + `aria-modal` + 标题关联 + Tab 循环 + 关闭后焦点恢复；切换按钮 `aria-pressed`；进度条 `role="slider"`；Radix Slider 音量/缩放/节拍器音量带可读 `aria-label`；图标按钮有可读 `aria-label`；保留页面缩放（禁止 `maximum-scale=1`）；`pointer: coarse` 下可点击目标 ≥ 44px；axe-core 零违规。
- **浮层与提示**：导出菜单使用 Floating UI `offset/flip/shift/size`，不能被视口边缘裁切；菜单打开不泄漏为全局快捷键；修正流程必须先预览再应用，键盘可完成。
- **三行歌词预览**：固定上一行 / 当前行 / 下一行，流式布局，桌面 126px / 移动 114px；其他元素不被遮挡。当前行逐字用 `--p` + `background-clip: text` 点亮，底部进度用 `scaleX`。
- **性能**：时间轴高频更新只改 `transform` / Canvas；不在播放/拖拽帧中写 `width`/`left` 布局属性；窄屏 320/390 页面无横向溢出。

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

- [ ] 需求已实现，未破坏离线 / 单文件 / 本地处理约束
- [ ] `npm run typecheck`、`npm run check:js`、`npm run build` 通过
- [ ] 浏览器实测通过（布局、交互、控制台无报错；三行 HUD 不遮挡其他元素；必要时附截图）
- [ ] `npm run test:ui`（Playwright + axe-core + `file://` 构建检查）通过；UI 改动遵循 `DESIGN.md`
- [ ] UI 组件改动已更新 Storybook story 且 `npm run build-storybook` 通过
- [ ] 令牌/布局改动已运行 `npm run design:penpot` 并同步设计截图
- [ ] 回归测试通过（对齐引擎改动需附指标；锚点与确定性不变）
- [ ] 文档与 `CHANGELOG.md` 已同步
- [ ] 没有意外提交模型、缓存、音频、`dist/`、`storybook-static/` 或测试临时文件
