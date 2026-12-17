# 前端设计 Skill 与四步工具栈落地记录

本文件记录三轮工作：

1. **第一轮**：逐份阅读 UI UX Pro Max、Taste Skill、Emil Kowalski Skills、Impeccable 的原始说明，并用其规则把界面重做为 Signal Desk 方向。
2. **第二轮**：按用户要求把“四步工具栈”全部落地——设计 skill → Penpot / shadcn/ui + Tailwind + Radix + Lucide → Motion / Magic UI / Floating UI / Sonner / dnd-kit / Recharts → Storybook + Playwright；同时把歌词预览框缩为三行且不遮挡其他元素。
3. **第三轮**（当前）：按用户反馈修正配色理解——**整个页面以黑白为主色，其他颜色只作强调色，移除绿色/青色**；修复宽屏下罗马音按钮文字溢出压到相邻按钮；修复播放时横向滚动卡顿（调色板缓存、HUD/Player 改为 store 订阅直写 DOM、滚动期间关闭 hover 过渡、波形单路径绘制）。

## 一、阅读来源（2026-12-17，浅克隆官方仓库）

| Skill | 仓库（main） | 已阅读的核心文件 |
| --- | --- | --- |
| UI UX Pro Max | `nextlevelbuilder/ui-ux-pro-max-skill` | `.claude/skills/ui-ux-pro-max/SKILL.md`、`references/pro-rules.md`、`references/quick-reference.md`；实际运行 `scripts/search.py` 做设计系统、style、product、color、ux 检索 |
| Taste Skill (`design-taste-frontend` 2.5.1) | `Leonxlnx/taste-skill` | `skills/taste-skill/SKILL.md`、`references/system.md`、`references/motion.md`、`references/copy-tells.md` |
| Emil Kowalski Skills | `emilkowalski/skills` | `README.md`、`skills/emil-design-eng/SKILL.md`、`skills/animate/SKILL.md` + `RECIPES.md`、`skills/review-animations/SKILL.md` + `STANDARDS.md`、`skills/find-animation-opportunities/SKILL.md`、`skills/gestures/SKILL.md`、`skills/animation-performance/SKILL.md`、`skills/pick-ui-library/SKILL.md`、`skills/ask-sonner/SKILL.md`、`skills/learn-taste/SKILL.md` |
| Impeccable (4.13.16) | `pbakaus/impeccable` | `.claude/skills/impeccable/SKILL.md`、`skill/reference/craft-floor.md`、`new-work.md`、`operate.md`、`mode-operate.md`、`critique.md`、`critique-rubric.md`、`layout.md`、`typeset.md`、`animate.md`、`onboard.md`、`adapt.md`、`polish.md`、`distill.md` |

Impeccable 的 CLI（`impeccable context` / `detect` / `shot`）在当前环境未安装；按其 `SKILL.md` 的 fallback 条款，直接读取项目代码与 `craft-floor.md`，用 Playwright 截图和 axe-core 审计代替对应检查步骤，并把结论落盘为 [`DESIGN.md`](../DESIGN.md)。

## 二、关键检索结果（UI UX Pro Max）

`search.py "productivity audio editor tool lyrics timing studio" --design-system --density 8 --motion 5 --variance 5` 返回：

- Pattern：**App Shell**（工具栏动作、高信息密度、键盘导航，无营销 hero）。
- Style：**Flat Design**（清晰 1px 边界、高对比中性面、克制阴影与动效）。
- Color：检索最初给出 teal focus + action orange；第二轮曾据此做出石油青底 + 青色信号，第三轮按用户明确反馈改为**黑白主色 + 强调色**（纸白主强调 + 琥珀/珊瑚红/钢蓝，不使用绿色）。
- Anti-patterns：复杂 onboarding、慢性能；Pre-Delivery Checklist：SVG 图标、可见焦点、对比度、reduced-motion、375/768/1024/1440 适配、可点击 cursor。
- `--domain style "dark professional creative tool"` 命中 **Adobe Spectrum**，支持“专业工具而非炫技页面”的方向。

## 三、逐 skill 落地

### 1. UI UX Pro Max

- 采用 App Shell + Flat Design：顶栏 / 工具栏 / 三行歌词预览 / 时间轴 / 检查器 / 播放器结构；去掉装饰性光晕、渐变与玻璃。
- 语义令牌 + 对比度：令牌集中在 `src/styles/tokens.css`，通过 `src/styles/app.css` 的 Tailwind v4 `@theme inline` 映射到工具类；正文与弱化文字均 ≥ 4.5:1。
- 优先级规则：可见焦点环（2px）、图标按钮可访问名称、原生控件语义、Lucide SVG 图标、按钮按下反馈、hover 过渡、`prefers-reduced-motion`、移动端无页面横向溢出。
- 关键修复：保留页面缩放（无 `maximum-scale`）；可滚动弹窗正文与字序列表可聚焦；进度条 `role="slider"`；所有按钮有可访问名。
- 新增：**先黑白再上色**——`[data-theme="mono"]` 做纯灰度层级校验，最终 `:root` 仍以黑白为主色，只把少量色相留给状态强调。

### 2. Taste Skill（`design-taste-frontend` 2.5.1）

它主要面向营销站点；只采用与工具型产品相通的规则，没有照搬 hero / 照片 / section / footer 那一套：

- 一套系统：一种字体家族、一个圆角体系、一套按钮/控件/浮层词汇。
- 禁止紫色/薰衣草强调色、渐变文字、装饰性径向渐变/玻璃模糊/单侧色条/顶部渐变发丝线；扁平表面、1px 结构线、浮层用带偏移软阴影。
- 按下的 120ms `scale(.97)` 反馈、无回弹/过冲、hover 仅在精细指针、退出快于进入、减弱动效保留透明度/颜色反馈。
- 文案：不用 AI 套话/感叹号/空洞承诺；空状态直接说明“会出现什么、为什么有用、如何开始、操作说明入口”。
- 浏览器验收：在 1440 / 1024 / 390 / 320 真实渲染并截图检查。

### 3. Emil Kowalski Skills

**落地**

- 曲线与时长：`--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`、`--ease-in-out`、`--ease-drawer`；按下 120ms；Tooltip 125ms；菜单 180/120ms；检查器 180/120ms；弹窗 240/160ms；Toast 260ms；HUD 180ms。
- 按下 `scale(0.97)`；无 `scale(0)` 入场；弹窗居中；菜单/Tooltip 使用触发点 `transform-origin`。
- **Tooltip**：Radix Tooltip Provider（`delayDuration=380`、`skipDelayDuration=450`、`disableHoverableContent`）实现首次延迟 380ms（`data-state="delayed-open"`）、相邻 450ms 内即时无动画（`data-state="instant-open"`、`animate-none`）、离开立即关闭。
- **导出菜单**：Floating UI 负责定位与防溢出（`offset` + `flip` + `shift` + `size`），Motion 负责 origin 感知进入/退出；键盘打开 `data-instant="true"` 跳过动画并聚焦第一项。
- **Toasts**：`ask-sonner` 的原则与现成组件一起采用——Sonner 负责实现（状态图标、同轴进出、`visibleToasts=1`、弹窗打开时自动移到右上角）。
- **性能**：进度条 / HUD 进度 / 播放进度用 `transform: scaleX()` 或 `translateX(cqw)`；播放头同位更新改为 `store.subscribe` 直写 DOM，不触发 React 逐帧渲染；滚动期间关闭字块 hover 过渡；Canvas 调色板缓存、波形单路径填充；hover 位移只在 `(hover: hover) and (pointer: fine)`；焦点环不参与过渡。
- **拖拽**：连续时间轴仍使用 1:1 原生 pointer + rAF（磁吸节点/空白删除/行内缩放），不套弹簧；检查器字序列表使用 dnd-kit。
- **`pick-ui-library`**：用户明确要求四步全量采用，因此上一轮“全部不引入 React 库”的结论被取代；按“够用且可维护”保留连续时间轴引擎为原生实现，仅在其周围用 React + 上述库重构界面。

### 4. Impeccable

- 判定模式为 **Operate**：熟悉结构、克制配色、稳定密度；不引入展示字体、不用 mono 当“技术感”装饰（只服务时间码/测量数据）。
- `craft-floor.md`：对比度、偏移软阴影、间距节奏、真实状态、浏览器表面（选区、滚动条、焦点环、`tabular-nums`）按令牌处理。
- 拒绝清单：无渐变文字、无装饰玻璃、无零偏移光晕、无单侧色条、无 Unicode/emoji 图标、无 `scale(0)`、无系统展示字体、无每节淡入。
- `onboard.md`：空状态按五要素重写，包含“载入示例”和“查看快捷键与操作说明”。
- `adapt.md`：390/320 页面无横向溢出；触控 44px 目标；`viewport-fit=cover`；保留页面缩放。
- `critique-rubric.md`：键盘可达、焦点不被遮挡、撤销/预览保护、状态可见、出错有恢复路径；axe-core 审计固化为 `tests/accessibility.spec.js`。
- 新写 `DESIGN.md` 作为持久设计契约，并在 `AGENTS.md` / `CLAUDE.md` 中要求改界面前先读。

## 四、四步工具栈落地明细

### 第一步 · 审美与动效 skill 包

UI UX Pro Max、Taste Skill、Emil Kowalski Skills、Impeccable 的阅读与落地见上。配色按额外要求执行两阶段：纯灰度校验（`[data-theme="mono"]` + Penpot Mono 页面 + `design/screens/desktop-mono.png`），然后在同一中性基底上用少量强调色定稿（`:root` + Penpot 定稿页面 + `desktop-color.png`）。第三轮确认“黑白为主色”是最终形态：页面本体不再使用石油青/绿色。

### 第二步 · 高命中率主力底座

| 工具 | 落地方式 |
| --- | --- |
| **Penpot** | 当前环境没有 Penpot 服务/账号与 Docker，因此使用 **Penpot 官方 `@penpot/library`** 以代码生成真正可导入 Penpot 的 `.penpot` 文件（3 个页面、13 个画板、设计令牌库与颜色资产）：`design/penpot/lyricflow-prototype.penpot`，另导出 DTCG 令牌 `lyricflow.tokens.json`；生成脚本 `design/penpot/build.mjs`（`npm run design:penpot`）。已在本地校验压缩包结构（3 页、12 个原型画板 + 1 个令牌画板、令牌集），未在实时 Penpot 实例中人工打开检查，使用时按 `design/penpot/README.md` 导入即可。 |
| **shadcn/ui** | 采用 shadcn 的“源码拷进项目”方式：`src/components/ui/` 下 13 个组件沿用 `cva` + `cn()` + `data-slot` 约定并按设计令牌改写；`components.json` 记录别名、样式与 Tailwind v4 CSS 入口；`src/lib/utils.ts` 提供 `cn`。 |
| **Tailwind CSS v4** | `@tailwindcss/vite`；`src/styles/app.css` 通过 `@import "tailwindcss"` 与 `@theme inline` 把语义令牌映射为工具类；工具类与少量组件 CSS（`.modal`、`.lf-slider-*`、`.hud-word-active` 等）共存。 |
| **Radix UI** | 通过 shadcn 风格组件间接使用：Dialog、AlertDialog、Tooltip、Slider、RadioGroup、Checkbox、Tabs、Toggle、Label、Separator、Slot。 |
| **Lucide** | `lucide-react` 替换上一轮手抄 SVG 路径；所有界面图标统一来自 Lucide（`aria-hidden`），许可仍见 `NOTICE.md`。 |

### 第三步 · 微交互与高频控件

| 工具 | 落地方式 |
| --- | --- |
| **Motion** | 检查器进出（`motion.aside`）、HUD 三行切换（`AnimatePresence mode="popLayout"`）、导出菜单（`motion.div` + origin）、空状态 BlurFade、NumberTicker 数值弹簧；全部遵循 `useReducedMotion()`。 |
| **Magic UI** | 拷入并改编三个组件到 `src/components/magicui/`：`NumberTicker`（顶栏行/字计数与修正统计，改为 React 状态驱动且在 reduced-motion 下直接显示终值）、`BlurFade`（空状态入场，减弱动效时只有透明度）、`BorderBeam`（空状态卡片细流光，减弱动效时不渲染）。未引入 Meteors、渐变文字、光效卡片等营销特效——与 Operate 工具和 Taste/Impeccable 的克制原则冲突。 |
| **Floating UI** | `ExportMenu` 使用 `useFloating` + `offset(8)` + `flip` + `shift({padding:8})` + `size`（限制 `maxHeight/maxWidth` 适配小视口）；键盘菜单导航（↑/↓/Home/End/Esc/Tab）、外部点击/滚动/缩放关闭。 |
| **Sonner** | 全局 `AppToaster` 替代自研 Toast；自定义图标、令牌化样式、`visibleToasts=1`；弹窗/清空确认打开时从右下角移到右上角。 |
| **dnd-kit** | `SortableWordOrder`（`DndContext` + `SortableContext` + `PointerSensor`/`KeyboardSensor` + `sortableKeyboardCoordinates`）用于检查器“字序”列表：拖拽或键盘（Space 拿起、方向键移动、Space 放下）重排字序，时间槽依次重排并记入手动校准/撤销栈。 |
| **Recharts** | `CorrectionShiftChart` 在修正预览的「位移分布」标签页绘制逐行最大起点位移柱状图：300ms 参考线、超过 300ms 的柱为琥珀色、自定义 Tooltip、`isAnimationActive` 遵循 reduced-motion；图表对读屏隐藏并提供 `sr-only` 数据列表。 |

### 第四步 · 预览与自动验收

- **Storybook 11**（`@storybook/react-vite`）：`.storybook/main.ts`、`.storybook/preview.tsx`；全局 `Theme` 工具栏在 Color（黑白主色 + 强调色）/ Mono（纯灰度）切换；stories 覆盖 Foundations（灰度 → 黑白主色 + 强调色对照）、LyricsHud（播放中 / 开头 / 末尾 / 日文罗马音，可调 playhead）、EmptyState、Controls（按钮/切换/Tooltip/导出菜单）、SortableWordOrder（可交互重排）、CorrectionShiftChart（普通与仅重复句）、PreviewDialog（修正预览）。`npm run build-storybook` 已通过。
- **Playwright 1.66 + axe-core**：`tests/smoke.spec.js`、`tests/accessibility.spec.js`、`tests/build.spec.js`；`npm run test:ui` 先执行单文件构建再运行全部测试（详见下方验收）。

### 三行歌词预览（HUD）与不遮挡

- 将原 `js/timeline.js` 内部的 HUD 渲染移除，改为 `src/components/LyricsHud.tsx` 的 React 组件，并放在 `#stage` 的工具栏与时间轴之间，成为**普通流式区域**。
- 固定三行：上一行 / 当前行 / 下一行（`data-slot="hud-prev|hud-current|hud-next"`，容器 `data-line-count="3"`）；当前行逐字用 `--p` + `background-clip: text` 点亮，支持罗马音 ruby；页脚含行标签、`scaleX` 进度与百分比。
- 高度固定：桌面 126px（28+40+28 三行 + 28 页脚 + 2 边框），移动 114px（24+36+24+28+2）；上一行/下一行单行省略；首行前把第一行作为当前行显示（上一行留空），最后一行后下一行留空。
- 隐藏时从 DOM 移除，时间轴直接顶到工具栏下方；打开检查器时舞台宽度收缩、HUD 随流式布局自适应，不与检查器重叠。
- Playwright 在桌面、检查器打开、移动端三种状态用 `getBoundingClientRect` 断言 HUD 与工具栏/时间轴/检查器/播放器/顶栏不重叠，并断言三行文本在切行后正确。

## 五、有意克制或不采用的部分

- **Magic UI 的炫技组件**（Meteors、Aurora、渐变文字、光效卡片等）未使用：与 Operate 工具、Taste 的反模板规则和 Impeccable 的 craft floor 冲突；只采用不破坏层级与可读性的 NumberTicker / BlurFade / BorderBeam。
- **Penpot 实时编辑**：无法在当前环境运行 Penpot 服务；交付的是官方库生成的可导入原型与令牌，并如实记录未在实时实例中打开检查。
- **Storybook 不测试完整应用控制器**：组件 stories 以纯展示或可交互局部状态为主；完整工作流仍由 Playwright 在真实页面验收。
- **连续时间轴拖拽保持原生**：`js/timeline.js` 的磁吸、幽灵空白、行内编辑、超短字等复杂手势不适合套 React 拖拽库；dnd-kit 用于检查器字序列表而非替代时间轴。
- **高频播放头/画布不进 React 重渲染**：播放 tick 调用 `timeline.updatePlayhead()`/`drawSpectrum()` 原生方法；HUD 仅在当前行切换时重渲染，逐字进度/进度条百分比与播放器时间码/进度条/ARIA 值通过 `store.subscribe` 直接写 DOM，整棵树不再逐帧渲染。横向滚动期间 `#timeline.is-scrolling` 关闭字块 hover 过渡，Canvas 使用缓存的 CSS 令牌调色板并以单条填充路径绘制波形。
- **首版结论已被取代**：第一轮记录的“不迁移 React/Tailwind/shadcn/Penpot/Storybook、不引入 Motion/Floating UI/Sonner/dnd-kit/Recharts”是当时基于原约束的取舍；用户明确要求四步全部采用后已按本文件落地。

## 六、验收

- `npm run typecheck`、`npm run check:js`、`npm run build`（单文件 `dist/index.html`）通过。
- `npm run build-storybook` 通过（Storybook 11 静态构建）。
- `npm run design:penpot` 生成 `lyricflow-prototype.penpot`（3 页 / 12 原型画板 + 令牌画板）与 `lyricflow.tokens.json`。
- `npm run test:ui`：21 项 Playwright 测试通过（18 项界面/交互 + 2 项 axe-core 审计 + 1 项 `file://` 单文件构建验收）；axe 覆盖 empty / demo / inspector / sortable / help / correction / preview（含图表）/ mobile-empty / mobile-demo，零违规。第三轮新增宽屏工具栏按钮不溢出/不重叠与播放时 DOM 实时更新两项回归测试。
- `file://dist/index.html` 直接打开验证通过（背景色 `rgb(11, 11, 12)`、示例 40 字、三行 HUD 可见、无外部请求）。
- 设计截图：`design/screens/desktop-mono.png`（纯灰度校验）与 `design/screens/desktop-color.png`（黑白主色 + 强调色定稿）。

### 第三轮补充（配色 / 按钮 / 性能）

- 配色：`tokens.css`、Penpot `COLOR`、Storybook Foundations、`index.html` favicon/theme-color 同步为中性黑白灰主色 + 纸白主强调 + 琥珀/珊瑚红/钢蓝状态强调，移除所有绿色/青色；`[data-theme="mono"]` 保留为纯灰度校验。
- 工具栏：`btn-romaji` 不再使用固定 28px 的 `icon-sm`，改为自适应宽度；工具栏文字标签断点调整到 `min-[1520px]`、提示语到 `min-[1760px]`，宽屏下“罗马音”文字完整显示且不与相邻按钮重叠、不把工具栏挤出视口。
- 滚动性能：`js/timeline.js` 调色板按 `data-theme` 缓存、波形改为单路径填充；`LyricsHud` / `Player` 不再逐帧 React 重渲染；`#timeline.is-scrolling` 期间禁用 hover 过渡。
