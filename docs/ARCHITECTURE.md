# 前端架构与数据模型

本文档描述 LyricFlow 前端（React 界面 + 旧连续时间轴引擎）的模块边界、核心数据结构与关键交互。高精度对齐部分见 [`HQ_ALIGN.md`](HQ_ALIGN.md)，设计契约见 [`DESIGN.md`](../DESIGN.md)，工具栈落地记录见 [`UI_SKILLS.md`](UI_SKILLS.md)。

## 1. 运行与构建方式

- 开发：`npm run dev`（Vite 开发服务器，`127.0.0.1:8791`），入口 `index.html` → `/src/main.tsx` → `src/App.tsx`。
- 构建：`npm run build`（`vite build --mode singlefile`）使用 `vite-plugin-singlefile` 把全部 JS/CSS 内联进 **`dist/index.html`**，因此构建产物可直接以 `file://` 打开，不依赖 CDN、网络或服务器。
- 普通多文件静态构建：`npm run build:web`（备用部署方式）。
- `tools/hq-align/server.py` 在存在 `dist/index.html` 时把静态目录指向 `dist/`，否则退回仓库根目录；因此 `启动高精度修正.bat` 启动本地服务后打开的是构建产物，也可以通过 `http://127.0.0.1:8765/` 访问。
- 旧引擎模块（`js/formats.js`、`romaji.js`、`beat.js`、`align.js`、`audio.js`、`timeline.js`）保持 IIFE + `window.*` 风格，由 `src/legacy/legacy.ts` 以副作用导入并随 Vite 打包；`getLegacy()` 返回带类型的全局引用。`js/` 中不再包含界面控制器（原 `app.js` / `ui.js` 已移除）。

## 2. 内部数据模型

```js
project = {
  title: string,
  artist: string,
  lines: [
    {
      id: string,
      part: string,              // 段落标签，如主歌 / Chorus
      words: [
        {
          id: string,
          text: string,
          start: number,          // 秒
          end: number,            // 秒
          conf?: number,          // 修正置信度 0..1
          locked?: boolean,       // 智能修正锚点（锁定）
          manual?: boolean        // 手动手动校准锚点
        }
      ]
    }
  ]
}
```

- 时间是浮点秒；内部最小字时长约 `0.02s`（时间轴拖拽）/ `0.008s` 去重节拍器点击。
- 行与行之间没有隐式间隔：上一行末字的 `end` 可以小于下一行首字的 `start`，这段差即“幽灵空白时间”；时间轴仍是一条连续轴。
- “保留字”（punctuation）按原输入相对偏移处理，不参与声学对齐主体。
- TypeScript 类型定义位于 `src/lib/types.ts`；`sanitizeProject()`（`src/lib/format.ts`）负责载入/撤销时的字段清洗。

## 3. 状态管理与模块职责

### 3.1 状态容器（`src/store.ts`）

- 极简外部 store：模块级 `state: AppState`、`getState()`、`setState(patch)`、`bumpProject()`、`resetStore()`、`useApp(selector)`（基于 React `useSyncExternalStore`）。
- Selector 必须返回稳定引用（原始值或某个 state 字段），避免每次生成新数组/对象导致无意义重渲染。
- **高频播放头**：`tick()` 每帧只更新 `playhead`、`playing` 等字段；订阅 `playhead` 的只有 `LyricsHud` 和 `Player`，`TimelineStage`/`Topbar`/`Toolbar` 不随播放逐帧重渲染。画布、字块位置仍由 `js/timeline.js` 原生方法更新。

### 3.2 模块表

| 模块 | 职责 |
| --- | --- |
| `src/app/controller.ts` | 应用控制器（原 `app.js` 的 React 版）：初始化、会话恢复、撤销/重做快照栈、播放与逐字节拍器、时间轴挂载与回调、选择、编辑操作（拆字/插入/删除/吸附/微移/对齐文本/新增行/锁定/字序重排）、检查器数值写入、文件载入、示例工程、HQ ping、修正流程（浏览器快速 + 本地 HQ + 预览构建 + 应用）、导出下载、清空确认、全局快捷键、拖放、会话持久化（`localStorage` + IndexedDB）。对外暴露 `actions` 单例。 |
| `src/lib/format.ts` | `uid`、`clamp`、`round3`、`formatClock`、`formatDurationText`、`fmtShift`、`lineStart/lineEnd/lineText`、`needsLyricSpace`、`orderedLines/lineNumber`、`sanitizeProject` 等。 |
| `src/legacy/legacy.ts` | 导入六个旧引擎脚本并提供 `getLegacy()`（含 `LyricFormats`、`JapaneseRomaji`、`BeatDetect`、`LyricAlign`、`AudioEngine`、`Timeline`）。 |
| `js/formats.js` | `parseFile(name, content, opts)` 自动识别并解析 LRC/ELRC/SRT/VTT/TTML/JSON/TXT；`exportProject(project, format)` 导出 7 种格式；分词与拼接。 |
| `js/romaji.js` | 假名与唯一读音汉字的罗马音转换；多读音汉字不输出。 |
| `js/beat.js` | 基于能量与自相关/周期性估计 BPM 与偏移。 |
| `js/align.js` | 浏览器端快速修正：中置声道提取、人声频段谱通量、音高持续性、起音峰候选打分；三档力度；尊重锚点。 |
| `js/audio.js` | Web Audio 播放/跳转/循环、AnalyserNode 频谱、逐字节拍器、`bufferToWavFile()`。 |
| `js/timeline.js` | 两层 Canvas（`fx-canvas` 频谱、`bg-canvas` 标尺/网格/波形/幽灵空白）与 DOM 字块/行标签/分隔线；缩放/滚动/拖拽/磁吸/拆字/行内编辑。HUD 渲染已移除，颜色从 CSS 令牌读取（`getPalette()`）。 |
| `src/components/TimelineStage.tsx` | 渲染 `#timeline`、两块 canvas、`#scroller/#content/#markers/#guides/#lane/#line-progress`、`#playhead/#scanline`、`EmptyState`；`useEffect` 中调用 `actions.mountTimeline()`。 |
| `src/components/Topbar.tsx` | 品牌 `<h1>`、工程名输入、音频/行/字统计（Magic UI NumberTicker）、载入簇、历史撤销/重做、Floating UI 导出菜单、帮助按钮。 |
| `src/components/TimelineToolbar.tsx` | 新增行、歌词显示簇（罗马音/三行预览开关）、智能修正簇（修正状态点/待确认）、节拍与网格簇（识拍/BPM/网格）、缩放簇（Radix Slider）、背景与播放头簇。 |
| `src/components/LyricsHud.tsx` | `LyricsHudView`（纯展示）与 `LyricsHud`（连接 store）：固定三行（上一行/当前行/下一行）+ 页脚进度，流式布局；Motion `AnimatePresence` 行切换；罗马音 ruby；`--p` 逐字进度。 |
| `src/components/Inspector.tsx` | 连接 store 的检查器：字属性（文字/开始/结束/时长/拆字/前插/后插/删除合并/留白删除/吸附/锁定/置信度）与行属性（段落标签/行内字预览/播放/循环/锁定/修正/编辑/删除），内嵌 `SortableWordOrder`；Motion 进出动画。 |
| `src/components/SortableWordOrder.tsx` | dnd-kit 排序列表：`DndContext` + `SortableContext` + Pointer/Keyboard Sensor；拖拽或键盘重排后调用 `reorderLineWords`（或 story 注入的 `onReorder`）。 |
| `src/components/Player.tsx` | 播放/暂停、停止、循环行、时间读数、自定义 accessible 播放进度条（`role="slider"`，拖动与 ←/→/Home/End）、节拍器（Radix Toggle + Slider + 音量读数）、音量（静音 Toggle + Slider）。 |
| `src/components/EmptyState.tsx` | onboarding 空状态：Magic UI BlurFade + BorderBeam、Lucide 图标、格式清单、主次按钮、帮助入口。 |
| `src/components/ExportMenu.tsx` | Floating UI 定位与防溢出的导出菜单；Motion origin 动画；键盘打开 `data-instant`。 |
| `src/components/CorrectionShiftChart.tsx` | Recharts 柱状图：逐行最大位移（ms）、300ms 参考线、琥珀色超阈值柱、自定义 Tooltip、`sr-only` 数据列表。 |
| `src/components/dialogs/*` | HelpDialog、CorrectionDialog（范围/引擎/力度 RadioGroup、Checkbox、进度条、取消）、PreviewDialog（逐行勾选、重复展开详情、Recharts 标签页、应用选中）、LineEditorDialog、ClearConfirmDialog（AlertDialog）。 |
| `src/components/AppToaster.tsx` | Sonner Toaster：令牌化样式、Lucide 状态图标、`visibleToasts=1`、弹窗打开时移到右上角。 |
| `src/components/DropOverlay.tsx` | 文件拖放遮罩（Motion 淡入淡出）。 |
| `src/components/ui/*` | shadcn/ui 风格基础组件（基于 `@radix-ui/*`）：Button、Dialog、AlertDialog、Tooltip（`Tip` 辅助）、Slider、Input/Textarea、Label、Toggle、Badge、Separator、Checkbox、RadioGroup、Tabs。 |
| `src/components/magicui/*` | Magic UI 改编组件：NumberTicker、BlurFade、BorderBeam。 |
| `src/styles/tokens.css` | 语义令牌：`:root`（黑白主色 + 强调色）与 `[data-theme="mono"]`（纯灰度校验）。 |
| `src/styles/app.css` | Tailwind v4、`@theme inline`、基础样式、按钮按压反馈、`.modal`/`.modal-overlay` keyframes、`.lf-slider-*`、Sonner 令牌样式、粗指针与 reduced-motion 规则。 |
| `src/styles/timeline.css` | 时间轴字块/行标记/播放头/扫描线/行内编辑样式；颜色使用 `color-mix(var(--token))`，随主题切换。 |
| `design/penpot/build.mjs` | 用 `@penpot/library` 生成多页面 `.penpot` 原型与 DTCG 令牌。 |
| `.storybook/*` + `src/stories/*` | Storybook 配置（Theme 工具栏、Tooltip Provider）与组件状态 stories。 |

## 4. 时间轴与三行 HUD

- 横向比例：像素/秒 = `state.zoom`（30–420，默认 90）。`#content` 宽度按音频/歌词总时长计算，`#scroller` 负责横向滚动。
- `TimelineStage` 挂载后由 `mountTimeline()` 创建 `new Timeline({ getState, getPeaks, onSeek, onSelectWord, onSelectLine, onPlayLine, onEditLineText, onWordTimeChange, onCommit, onZoomRequest, onWordTextCommit, onManualTiming })`。`getState()` 每次从 store 读取最新 `project/zoom/selection/playhead/showPlayhead/romaji/bpm/beatOffset/showGrid`。
- 拖拽期间 `Timeline` 直接修改 `word.start/end`（以及磁吸邻居），`onWordTimeChange` 触发 `setState({ project: { ...project } })` 让检查器/HUD 实时更新；`onCommit` 调用 `pushHistory()`、`refreshAfterTimingChange()` 并保存会话。`onManualTiming` 为被拖动的字打上 `manual/conf=1`。
- 字块按像素宽度附加 `narrow` / `micro` / `tiny` 类，超短字保留可见标记与拖拽手柄；`Alt` 断开磁吸，`Shift` 关闭吸附。
- 高频播放循环只更新 `playhead` state、`timeline.updatePlayhead()`、`drawSpectrum()`；不重建 React 时间轴 DOM。
- 频谱/网格/标尺/波形绘制由 `AudioEngine` + `Timeline` 负责；`getPalette()` 从 CSS 变量解析 `--accent`、`--amber`、`--bg`、`--bg-elev`、`--text` 的 RGB，因此 `[data-theme="mono"]` 下 Canvas 也是灰度。
- **三行歌词预览**：`LyricsHud` 渲染在 `#stage` 中 `TimelineToolbar` 之后、`TimelineStage` 之前，普通流式布局：
  - 桌面高 126px（三行 28+40+28 + 页脚 28 + 边框 2），移动高 114px（24+36+24+28+2）；最大宽 980px 居中；
  - 当前行索引为最后一行 `lineStart <= playhead + 0.001`，若尚无行开始则取第 1 行（上一行空槽）；行切换时三行各自用 Motion `AnimatePresence` 淡入/±4px 位移（180ms，`prefers-reduced-motion` 仅 opacity 120ms），退出的行由 Motion 标记 `inert`；
  - 当前行按字计算 `p` 写入 `--p` CSS 变量，由 `.hud-word-active` 渐变裁剪点亮；假名附 `<ruby>` 罗马音；页脚进度 `scaleX`；
  - `showLyrics=false` 或没有含字歌词时不渲染，时间轴自动占满剩余高度；不覆盖任何其他区域（Playwright 几何断言）。

## 5. 状态、历史与持久化

- 撤销/重做：`snapshot()` 深拷贝 `JSON.stringify(state.project)` 压入 `history`（最多 100 条）；`pushHistory()` 去重并截断未来分支；`applyHistory()` 恢复后 `timeline.render()` 并保存。
- 自动保存（防抖 350ms）：`localStorage["lyricflow.session.v1"]` 保存工程、缩放、音量/节拍器、HUD/频谱/网格/罗马音开关、BPM、偏移、循环与文件名；`beforeunload` 与 `visibilitychange(hidden)` 同步保存。
- 音频 Blob：IndexedDB 数据库 `lyricflow` 的 `audio` store，刷新/重新打开后 `restoreAudio()` 自动恢复并重绘时间轴；清空工程时移除。
- 会话恢复在 `actions.init()`（App 首次挂载的 effect）中执行：`restoreSession()` → 初始化历史 → `setState({ ready: true })` → `timeline.render()` → 异步 `restoreAudio()` / `checkHQ()`。

## 6. 智能修正流程

1. 用户点击「修正」（全曲）或检查器「修正本行」→ `actions.openCorrection(scope)` 做前置校验（音频、歌词、当前行），清空旧预览并打开 `CorrectionDialog`（`dialog = { type: "correction", scope }`），同时 `checkHQ(true)` 刷新本地引擎状态。
2. `CorrectionDialog` 本地状态保存范围（全曲/当前行）、引擎（本地高精度/浏览器快速，HQ 不可用时禁用并回退浏览器）、力度（保守/标准/强力）与“手动校准也作为锚点”，通过 Radix RadioGroup/Checkbox 交互；示例工程显示提示。
3. 点击「开始修正」→ `actions.runCorrection(opts)`：
   - 浏览器快速：`LyricAlign.analyze(audioBuffer, { onProgress, shouldCancel })`（按 AudioBuffer 缓存分析结果）→ `LyricAlign.plan(project, analysis, { strength, anchorManual, lineIds, minConf: 0.5, useLineShift: false })`；
   - 本地高精度：`engine.bufferToWavFile()` 生成 WAV，`POST /api/align`（`FormData`: `audio` + `project` JSON），`AbortController` 支持取消；`scope=line` 时过滤 `updates/repeats` 并标记 `stats.engine="ctc"`。
   - 运行时 `CorrectionDialog` 显示阶段文案与 `scaleX` 进度条；取消/关闭弹窗会设置取消标志并中止请求。
4. 结果交由 `buildPreviewData(result, opts)` 生成 `PreviewData`：
   - 普通行：按行汇总改动字（忽略 <0.5ms 变化）、最大位移、最小/平均置信度、CTC/uniform 计数；默认勾选规则：CTC 模式 `uniCount===0 && avgConf>=0.6 && maxShift<=0.3`，浏览器模式 `minConf>=0.55 && maxShift<=0.3`；保留前 20 条逐字改动与剩余数量；
   - 重复行：`repeats` 中整句重复或 `kind:"tokens"` 的单字重复展开；默认勾选 `conf>=0.6 && count>=2`；
   - 无改动时关闭弹窗并提示“没有检测到需要改动的字”。
5. `PreviewDialog` 以 `PreviewDialogView` 展示：摘要、逐行勾选（Radix Checkbox）、重复展开详情、每行试听、以及「位移分布」标签页的 `CorrectionShiftChart`；底部全选/全不选/取消/应用选中（N 字）。
6. `actions.applyPreview(selectedKeys)` 调用 `applyCorrectionPlan(result, { ...opts, allowedLineIds, repeatLineIds })`：重复行用 `rep.words` 重建字数组（保留原字 ID），普通行写回 `start/end/conf` 并按时间排序；`pushHistory()` 与 `timeline.render()` 后可整体 `Ctrl+Z` 撤销。
7. `locked` / `manual` 字在浏览器端与本地服务端都作为锚点保留起止时间；`anchorManual=false` 时仅非锁定字取消 manual 标记。

## 7. 设计系统与界面实现

- 令牌：`src/styles/tokens.css` 定义 `:root`（黑白主色 + 琥珀/珊瑚红/钢蓝强调色）与 `[data-theme="mono"]`（纯灰度校验）；`src/styles/app.css` 用 Tailwind v4 `@theme inline` 映射为颜色/字体/缓动/阴影工具类，并提供基础层、按钮按压反馈、弹窗 keyframes、滑块原语、Sonner 样式、粗指针与 reduced-motion 规则。
- shadcn/ui 风格组件：`src/components/ui/` 基于 `@radix-ui/*`，统一 `cn()`、`data-slot` 与 cva；`components.json` 指向 `src/styles/app.css` 与 `@/components/ui` 别名。
- Tooltip：全局 `TooltipProvider`（`delayDuration=380`、`skipDelayDuration=450`、`disableHoverableContent`），`Tip` 辅助包裹图标按钮；Radix 自动切换 `data-state="delayed-open"` / `"instant-open"`。
- 导出菜单：Floating UI `offset/flip/shift/size`；Motion origin 动画；`data-instant` 供样式与测试识别键盘打开。
- 弹窗：Radix Dialog/AlertDialog；`.modal` 使用 `translate: -50% -50%` 居中与独立 `scale` 动画；`aria-modal="true"`；`DialogBody` `tabIndex=0`；关闭后通过 `restoreDialogFocus()` 恢复触发控件焦点。
- 图标全部来自 `lucide-react`；空状态使用 Magic UI BlurFade + BorderBeam；顶栏计数用 NumberTicker。
- 三行 HUD、检查器与导出菜单的动效由 Motion 提供；`useReducedMotion()` 控制去除位移/缩放。
- axe-core 审计覆盖 empty、demo、inspector（含字序列表）、help、correction、preview（逐行与图表）、移动端 empty/demo，均零违规。

## 8. 自动化验收、Storybook 与 Penpot

- `tests/smoke.spec.js`（Playwright，Chromium headless，18 项）：空状态/示例、skip link/缩放、Lucide 图标可访问名、Radix Tooltip 延迟与热切换、导出菜单键盘与视口防溢出+下载、检查器文字编辑与锁定撤销、dnd-kit 字序键盘重排、帮助弹窗焦点循环与恢复、浏览器快速修正预览（Recharts 图表、应用与撤销）、三行 HUD 流式布局与不遮挡（桌面/检查器/移动端）、320/390 窄屏无溢出、减弱动效、Radix Slider/切换、原生 Space 激活与时间轴播放、44px 粗指针目标、宽屏工具栏（罗马音按钮内容完整且不与相邻按钮重叠）、播放时时间码/进度条/HUD 逐字进度直写 DOM 更新。
- `tests/accessibility.spec.js`（2 项）：axe-core（WCAG 2.0/2.1/2.2 A+AA + best-practice），桌面各状态与移动端空状态/示例零违规。
- `tests/build.spec.js`（1 项）：校验 `dist/index.html` 无外部 `<script src>`/样式表引用，通过 `file://` 直接加载、载入示例、显示三行 HUD，且无外部 HTTP(S) 请求（忽略可选的本地 HQ ping）。
- `playwright.config.js`：`npm run test:ui` 先执行 `npm run build`；测试期间 `webServer` 启动 `npm run dev`（或复用已运行的 8791），收集 `pageerror` 作为失败条件。
- Storybook：`.storybook/preview.tsx` 提供主题切换与 `TooltipProvider`；`src/stories/*.stories.tsx` 覆盖 Foundations、LyricsHud、EmptyState、Controls/ExportMenu、SortableWordOrder、CorrectionShiftChart、PreviewDialog。`npm run build-storybook` 验证可构建。
- Penpot：`design/penpot/build.mjs` 使用 `@penpot/library` 生成 3 页 `.penpot`（Mono 灰度原型 / Signal Desk 黑白主色定稿 / 设计令牌）与 DTCG 令牌；`design/screens/` 保存灰度与彩色截图。

## 9. 扩展建议

- 新格式：在 `js/formats.js` 增加解析器并接入 `detectFormat` / `parseFile` / `exportProject`，同步更新 `ExportMenu.tsx` 的 `GROUPS`、README 与测试。
- 新编辑器操作：在 `src/app/controller.ts` 的 `actions` 中实现，统一 `pushHistory()` + `bumpProject()` + `timeline.render()`，确保撤销栈与持久化一致；必要时在 `src/stories/` 添加 Storybook story。
- 新界面组件：优先放进 `src/components/ui/`（shadcn 风格）或 `src/components/`，只使用 `tokens.css` 语义令牌和 Tailwind `@theme` 工具类；浮层使用 Floating UI/Radix 定位，Toast 使用 Sonner，拖拽使用 dnd-kit，图表使用 Recharts，并遵守 `DESIGN.md` 的动效与 reduced-motion 规则。
- 修改设计令牌：先更新 `[data-theme="mono"]` 灰度层级，再更新 `:root` 彩色值，然后 `npm run design:penpot` 重新生成原型并刷新 `design/screens/` 截图。
