# 更新日志

本项目的显著变更都记录在此文件。格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

## [Unreleased]

### Fixed

- 修复宽屏（≥1520px）下罗马音按钮因固定 28px 宽度导致文字溢出并压到相邻歌词按钮的问题；工具栏标签/提示语断点调整为 1520px / 1760px。
- 修复播放时横向滑动卡顿：Canvas 调色板按主题缓存（不再每帧 `getComputedStyle`）、波形改为单路径填充、HUD 与播放器进度改为 `store.subscribe` 直写 DOM 避免逐帧 React 重渲染、滚动期间禁用字块/行标签 hover 过渡。
- 重做配色为“整个页面黑白为主色、其他颜色只作强调”：移除石油青底与绿色/青色信号色，改用中性黑白灰底 + 纸白主强调 + 琥珀/珊瑚红/钢蓝状态强调。

### Added

- **四步工具栈全量落地**：React 19 + Vite 8 + TypeScript + Tailwind CSS v4 + shadcn/ui 风格组件（基于 Radix UI）+ lucide-react；新增 `src/` 架构（`store.ts`、`app/controller.ts`、`components/`、`components/ui/`、`components/magicui/`、`components/dialogs/`、`stories/`）与 `vite-plugin-singlefile` 单文件构建，`npm run build` 产出的 `dist/index.html` 仍可直接以 `file://` 打开。
- **视觉/动效库**：Motion（检查器、三行 HUD 行切换、导出菜单 origin 动画）、Magic UI 改编组件（NumberTicker / BlurFade / BorderBeam，均适配 reduced-motion）、Floating UI（导出菜单 `offset/flip/shift/size` 防溢出 + 键盘菜单导航）、Sonner（Token 化 Toast，弹窗打开时移到右上角）、dnd-kit（检查器“字序”列表，鼠标/键盘重排并重排时间槽）、Recharts（修正预览「位移分布」柱状图 + 300ms 参考线）。
- **三行歌词预览 HUD**：`src/components/LyricsHud.tsx` 固定显示上一行 / 当前行 / 下一行，位于工具栏与时间轴之间的普通流式区域（桌面 126px、移动 114px），不再浮动覆盖任何控件；保留逐字点亮与日文 ruby；隐藏时时间轴直接顶到工具栏下方。
- **Penpot 原型与设计令牌**：`design/penpot/` 使用官方 `@penpot/library` 生成可导入的 `lyricflow-prototype.penpot`（3 页 / 13 画板：纯灰度 Mono、Signal Desk 黑白主色定稿、Tokens）与 DTCG `lyricflow.tokens.json`；`npm run design:penpot` 可重新生成。
- **Storybook 11**：`.storybook/` + `src/stories/`（Foundations 灰度→彩色对照、LyricsHud 四种状态、EmptyState、Controls/ExportMenu、SortableWordOrder、CorrectionShiftChart、PreviewDialog）；工具栏可切换 `Mono · 灰度先行` 与 `Color · Signal Desk`。
- **纯灰度校验 → 黑白主色定稿流程**：`src/styles/tokens.css` 新增 `[data-theme="mono"]` 令牌；时间轴 CSS 与 Canvas 颜色全部改读语义令牌；设计截图 `design/screens/desktop-mono.png` / `desktop-color.png`。
- **验收扩充**：Playwright/axe 测试共 21 项，新增三行 HUD 几何断言（桌面/检查器/移动端不遮挡）、dnd-kit 字序键盘重排、导出菜单视口防溢出与真实文件下载、Radix Slider、Toast 状态、宽屏工具栏按钮内容完整/不重叠、播放时时间码与进度/HUD 直写 DOM 更新、`tests/build.spec.js`（`file://` 单文件自包含与无外部请求）；axe 审计覆盖 sortable / preview / 图表 / mobile-demo，零违规。
- **本地服务与启动脚本**：`tools/hq-align/server.py` 在存在 `dist/index.html` 时直接托管构建产物；`启动高精度修正.bat` 缺少构建产物时先执行 `npm run build`，然后打开 `dist/index.html`。

### Changed

- **按四个设计 skill 审阅结果重做前端（Signal Desk / Operate 模式）**：最终配色为黑白主色 + 少量强调色——中性黑白灰中性面（`#0b0b0c` / `#111112` / `#171718` / `#202022`）+ 纸白正文与主强调 `#f2f2f2` + 琥珀 `#e8aa5f`（播放/提醒）+ 珊瑚红 `#e66d76`（危险）+ 钢蓝 `#9cbfef`（就绪），不使用绿色；移除紫蓝强调色、展示字体 Bahnschrift、径向光晕、装饰性玻璃模糊、发光描边与过冲弹簧曲线。
- 统一系统 UI 无衬线字体承担全部界面角色；等宽字体仅用于时间码/标尺/测量值并启用 `tabular-nums`。
- 全部字符型按钮图标替换为 Lucide（现由 `lucide-react` 提供）；新增 `NOTICE.md` 许可声明。
- 空状态按 onboarding 五要素重构：价值说明、格式清单、主次操作、视觉锚点（BlurFade + BorderBeam）与“查看快捷键与操作说明”入口。
- 动效规范化：按钮按下 `scale(.97)` 120ms；Radix Tooltip 首个延迟 380ms、相邻 450ms 内即时无动画；导出菜单 180/120ms 按触发点缩放（键盘打开跳过动画）；弹窗 240/160ms 居中进出；检查器/HUD 180/120ms；Sonner Toast；进度条改用 `transform: scaleX()` / `cqw`；hover 位移动画仅在精细指针启用；`prefers-reduced-motion` 保留颜色/透明度反馈并移除位移。
- 可访问性：skip link、恢复页面缩放、`h1/h2/h3` 层级、`aria-modal` 与标题关联、焦点循环/恢复、按钮原生 Enter/Space 激活、进度条 `role="slider"`、可滚动弹窗正文/字序列表可聚焦、`pointer: coarse` 下 44px 目标；axe-core 全部审计状态零违规。
- 文档同步新架构与四步工具栈：`README.md`、`AGENTS.md`、`CLAUDE.md`、`DESIGN.md`、`docs/ARCHITECTURE.md`、`docs/UI_SKILLS.md`、`CONTRIBUTING.md`、`SECURITY.md`、`NOTICE.md`、`.github/workflows/ci.yml` 与 issue 模板。
- 新增 `design/penpot/README.md`、`components.json`、`tsconfig.json`、`vite.config.mts`。

### Removed

- 移除原零构建界面文件 `js/app.js`、`js/ui.js`、`css/style.css`；旧引擎 `js/formats.js`、`romaji.js`、`beat.js`、`align.js`、`audio.js`、`timeline.js` 保留并打包进单文件产物。
- `timeline.js` 内置的 HUD 渲染与 `app.js` / `ui.js` 的自定义 Toast/Tooltip/导出菜单逻辑由 React 组件与上述库取代。

## [0.1.0] - 2026-12-17

首个纳入版本管理的基线版本。

### Added

- 单条连续时间轴的逐字歌词编辑器：逐字拖动时长、默认磁吸边界与 `Alt` 独立拖动、行分隔线、幽灵空白、点击行试听。
- 超短字可见性处理（`narrow` / `micro` / `tiny` 状态与专用拖拽手柄）。
- AMLL 风格逐字滚动悬浮歌词 HUD，可切换大播放头 / 段内扫描线。
- 多格式导入导出：LRC / ELRC / SRT / VTT / TTML / JSON / TXT。
- 日文罗马音显示（含多读音汉字的词不显示）、BPM 识别与节拍网格、背景频谱与音量控制、逐字节拍器（独立音量）。
- 浏览器端快速智能修正与本地高精度修正引擎（Demucs 人声分离、日语 Wav2Vec2 CTC、多语种 MMS_FA、自相似重复检测、全局偏移与锚点保护）。
- 智能修正预览与应用流程：逐行勾选、整句重复展开、单字重复展开、`Ctrl+Z` 整体撤销。
- 高精度引擎第二遍处理：行尾人声活动检测（VAD）裁剪长静音；单字重复通过“起音峰链 + 辅音噪声证据”检测并自动展开。
- 本地会话持久化（`localStorage` + IndexedDB 音频缓存）与文件拖放。
- 社区与工程文档：`README`、`CONTRIBUTING`、`CODE_OF_CONDUCT`、`SECURITY`、`docs/ARCHITECTURE.md`、`docs/HQ_ALIGN.md`、`AGENTS.md`、`CLAUDE.md`。

### Fixed

- `p.h.` 第 15、37 行未写入 LRC 的 `注×5`、`キ×5` 单字重复现可自动检测并展开。
- `p.h.` 第 36 行 `体内を喰フ` 后长静音被错误拉伸成约 18 秒的问题，现按真实人声结束裁剪（约 1.9 秒）。
- 行尾长静音误拉伸影响相邻行（如第 18 行“空”尾音）的问题。
- 手动/锁定锚点被输出覆盖结束时间的问题，现原样保留起止时间。
- 多候选声学结果不一致导致的偶发起点跳变（声学共识融合）。
