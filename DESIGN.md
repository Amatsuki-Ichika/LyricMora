# LyricFlow 设计系统（DESIGN.md）

> 修改界面前先读本文件。规则来自对 UI UX Pro Max、Taste Skill、Emil Kowalski Skills、Impeccable 四个 skill 的逐份阅读与对照，以及 shadcn/ui、Radix UI、Motion、Floating UI、Sonner、dnd-kit、Recharts、Magic UI、Storybook、Penpot 的落地。来源与取舍记录见 [`docs/UI_SKILLS.md`](docs/UI_SKILLS.md)。

## Direction contract

- **THESIS:** 把歌词时间轴做成一台校准过的录音棚仪表：数据（字块、标尺、时间码）始终比装饰更亮；拒绝“近黑底 + 紫蓝霓虹 + 玻璃模糊 + 光晕阴影”的 AI 工具模板。
- **OWN-WORLD:** 整个页面以中性黑白灰为主色（`#0b0b0c` / `#111112` / `#171718` / `#202022`）+ 纸白正文 `#ececec`；纸白 `#f2f2f2` 作主强调，琥珀 `#e8aa5f`、珊瑚红 `#e66d76`、钢蓝 `#9cbfef` 只作少量状态强调，不使用绿色；扁平表面、1px 结构线、只在浮层使用带偏移的柔和阴影；一套系统无衬线字体（界面与标题共用），等宽字体仅用于时间码/测量数据；Lucide 2px 线性图标。设计流程先在 `[data-theme="mono"]` 用纯灰度校验明度层级，再确认上述黑白主色 + 强调色。
- **STORY:** 打开即知道“载入音频/歌词 → 在连续时间轴上校准每个字 → 导出”；编辑时当前选择、播放头、对齐状态和下一步操作一眼可辨；三行歌词预览始终在独立区域，不遮挡任何控件。
- **FIRST VIEWPORT:** 64px 顶栏（品牌/工程名 + 载入/历史/导出/帮助）+ 52px 分组工具栏 + 三行歌词预览（有歌词时，桌面 126px / 移动 114px，流式区域）+ 占满剩余空间的时间轴舞台 + 68px 播放器；未载入时由引导式空状态卡片占据舞台中心。
- **FORM:** code-led；设计令牌 → Tailwind `@theme inline` → shadcn/ui 风格组件（Radix 原语）→ Storybook 单组件状态 → Playwright/axe 验收；Penpot 原型文件与令牌见 `design/penpot/`。
- **FINISH:** unreviewed and undocumented is unfinished；以浏览器灰度/彩色截图、Storybook、axe 审计、Playwright 验收、Penpot 原型与本文档收尾。

## 模式

- **Operate（任务型工具）**：界面服务于逐字对齐任务。采用熟悉的工具栏 + 三行歌词预览 + 时间轴 + 检查器 + 播放器结构；世界感只通过字体、配色、密度和一个标志性细节（校准式标尺/字块与纸白选中态）表达。
- **操作者场景**：夜间/暗环境桌面，常与 DAW 并排长时间精细编辑；因此使用低眩光深色界面，同时保证正文对比度 ≥ 4.5:1。

## 颜色：黑白为主色，其他颜色只作强调

“先黑白再上色”的含义是：**整个页面以黑白灰为主色**，色相只保留给少量状态强调（琥珀 / 珊瑚红 / 钢蓝），不使用绿色。流程上先用纯灰度校验层级，再套用同一中性基底上的强调色。

### Stage 1 · 纯灰度校验（Mono）

`src/styles/tokens.css` 的 `[data-theme="mono"]` 是纯灰度校验主题，用于 Storybook 主题切换、Penpot `01 灰度原型 Mono` 页面与 `design/screens/desktop-mono.png`。只用明度与 1px 结构线校验层级、密度、焦点和选中态：

| 角色 | 灰度值 | 说明 |
| --- | --- | --- |
| 画布 / 顶栏 / 工具栏 | `#0b0b0c` / `#111112` / `#0e0e0f` | 三级中性面 |
| 面板 / 浮层 | `#171718` / `#202022` | 控制簇、弹窗、菜单 |
| 结构线 | `#2b2b2e` / `#4a4a4e` / `#6e6e73` | 分组线 / 浮层边界 / 控件边界 |
| 正文 / 强调 / 辅助 | `#ececec` / `#fafafa` / `#b3b3b3` | 正文与元数据 |
| 主强调（灰度） | `#e8e8e8`（`--on-accent: #0b0b0c`） | 主操作、选中、焦点、进度 |
| 播放 / 提醒 / 危险 | `#c8c8c8` / `#e2e2e2` | 仅靠形状/图标/文字补充语义 |

### Stage 2 · Signal Desk 定稿（黑白主色 + 强调色）

所有颜色来自 `src/styles/tokens.css` 的 `:root` 语义令牌，经 `src/styles/app.css` 的 `@theme inline` 映射为 Tailwind 工具类（如 `bg-panel`、`text-muted`、`border-border-control`、`text-accent`）。组件里不写孤立色值；时间轴旧样式用 `color-mix(in srgb, var(--accent) 28%, transparent)` 派生透明色，Canvas 通过 `getPalette()` 读取同一组令牌，因此灰度主题下 Canvas 也会随之变灰。

| 角色 | 令牌 | 值 | 用途 |
| --- | --- | --- | --- |
| 画布 | `--bg` | `#0b0b0c` | 时间轴舞台、输入框底 |
| 第二中性层 | `--bg-elev` | `#111112` | 顶栏、检查器、播放器 |
| 工具栏层 | `--toolbar` | `#0e0e0f` | 时间轴工具栏 |
| 面板 | `--panel` / `--panel-2` | `#171718` / `#202022` | 控制簇、HUD、弹窗、菜单、Toast、Tooltip |
| 结构线 | `--border` / `--border-strong` / `--border-control` | `#2b2b2e` / `#4a4a4e` / `#6e6e73` | 分组线 / 浮层边界 / 表单与可交互控件边界 |
| 正文 | `--text` / `--text-strong` / `--text-soft` | `#ececec` / `#fafafa` / `#d0d0d0` | 正文、强调文字、次级文字 |
| 弱化文字 | `--muted` / `--faint` | `#b3b3b3` / `#8d8d91` | 辅助说明 / 元数据（在面板上仍 ≥ 4.5:1） |
| 主强调 · 纸白 | `--accent` / `--accent-hover` / `--accent-pressed` | `#f2f2f2` / `#ffffff` / `#d9d9d9` | 主按钮、当前选择、焦点、进度；`--on-accent: #0b0b0c` |
| 播放/提醒 · 琥珀 | `--amber` | `#e8aa5f` | 播放头、扫描线、待确认字、警告提示 |
| 状态 | `--success` / `--danger` | `#9cbfef` / `#e66d76` | 就绪与成功（钢蓝） / 危险与错误（珊瑚红）；不使用绿色 |

规则：

- 页面主体只使用中性黑白灰；纸白只用于主操作、选中、焦点、活动状态和进度；琥珀只用于播放头/扫描线/待确认/警告；珊瑚红只用于破坏性操作和错误；钢蓝只用于就绪/成功状态。**不使用任何绿色/青色**，也不让彩色成为大面积底色。
- 禁止紫色/薰衣草色作为界面强调色；禁止渐变文字、装饰性径向光晕、零偏移彩色光晕、玻璃模糊作为装饰。`backdrop-filter` 只允许出现在模态遮罩（表明背景不可交互）。
- 阴影只用于浮层（导出菜单、弹窗、Toast、Tooltip、HUD、空状态卡片）：`--shadow-float: 0 12px 32px rgba(0,0,0,.42), 0 2px 6px rgba(0,0,0,.28)`，始终带 y 偏移与柔和模糊；普通面板/卡片用 1px 边框表达层级。
- 状态不能只靠颜色：本地引擎在线状态同时有 tooltip 文案（`hq-online` / `hq-offline` 状态点）；成功/错误 Toast 带不同图标与文案；待确认字有虚线边框与「待确认」文字标签。
- 新增颜色时同时更新：`tokens.css` 的 `[data-theme="mono"]` → `:root` → `design/penpot/build.mjs` 的 `MONO` / `COLOR` 调色板 → `docs/UI_SKILLS.md`，并重新生成 Penpot 原型与设计截图。

## 字体与字阶

- **一个家族承担全部界面角色**（系统 UI 无衬线，免费、离线、中文友好）：
  `"Segoe UI Variable Text", "Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", system-ui, sans-serif`
- 不使用展示字体做标题/品牌/按钮；不加载远程字体（离线单文件约束）。
- 等宽字体 `--mono: "Cascadia Mono", "Cascadia Code", "SFMono-Regular", Consolas, monospace` 仅用于时间码、标尺刻度、数值输入、置信度/时长等测量数据，并启用 `tabular-nums`。
- 角色与尺寸：正文 14–15px/1.5；弹窗正文 13.5–14px/1.6–1.7；界面标签/按钮 12.5–14px；元数据最低 11.5–12px；空状态标题 20–21px/600；检查器正文 13–14px。
- 三行歌词预览（HUD）：当前行 19px（移动）/ 22px（桌面）`font-semibold`，未唱到的字用 `color-mix(text 52%, transparent)`，已唱部分由 `--p` 变量与 `background-clip: text` 点亮；上一行/下一行 13.5px（移动）/ 15px（桌面）`font-medium`，颜色 `text/55`（对比度 ≥ 4.5:1）；页脚行标签/百分比 12px；假名注音 `rt` 11.5px 等宽。
- 中文标题/短句使用 `text-wrap: balance`（空状态标题）；正文限制 measure（空状态描述 46ch）。
- 不在标签上使用全大写 + 宽字距的“模板眉题”样式。

## 间距与布局

- 4px 基准节奏（4 / 8 / 12 / 16 / 20 / 24 / 28 / 32）；紧凑控件内边距 3–10px，区块间距 14–20px。
- 顶栏 64px、工具栏 52px、检查器 340px、播放器 68px（移动 62px）；工具栏按语义分组为 5 个控制簇（歌词显示 / 智能修正 / 节拍与网格 / 缩放 / 背景与播放头）。
- 圆角层级固定：控件 6–8px、面板 8px、浮层/弹窗 10–12px、圆形仅用于播放按钮、状态点与滑块拇指（`--radius-sm: 6px`、`--radius-md: 8px`、`--radius-lg: 12px`）。
- 断点：`sm` 640、`md` 768、`lg` 1024、`xl` 1280、`2xl` 1536，外加 `min-[1520px]`（工具栏文字标签）与 `min-[1760px]`（工具栏提示语）；检查器在 `<1024px` 变为右侧浮层抽屉；顶部历史按钮在 `<640px` 隐藏；工具栏在窄屏只保留图标并收紧间距（320/390 无横向溢出）。
- **三行歌词预览布局契约**：`#lyrics-hud` 是 `#stage` 中位于工具栏之后、时间轴之前的普通流式 `<section>`（宽 `calc(100% - 1rem/1.5rem)`、最大 980px 居中；桌面高 126px = 28+40+28+28 页脚+2 边框，移动高 114px = 24+36+24+28+2）；`flex-none` 占据自己的高度，时间轴 `flex-1 min-h-0` 使用剩余空间。上一行/下一行各占一行并用省略号截断；页脚包含行标签、`scaleX` 进度条与百分比。隐藏时从 DOM 移除，时间轴直接顶到工具栏下方。任何情况下不得覆盖工具栏、时间轴、检查器、播放器、空状态（Playwright 用 `getBoundingClientRect` 断言不重叠）。
- 触控：`@media (pointer: coarse)` 下顶栏/工具栏/播放器/弹窗按钮最小高度 44px，`.icon-control` 图标按钮最小宽度 44px；页面本身不横向溢出。
- 视口：`width=device-width, initial-scale=1, viewport-fit=cover`，**禁止 `maximum-scale=1`**，保留用户缩放能力。

## 动效

规范来源：Emil Kowalski `emil-design-eng` / `animate` / `review-animations` / `animation-performance`，Impeccable `animate.md`，Taste `motion.md`。

令牌：

```css
--ease-out: cubic-bezier(0.23, 1, 0.32, 1);      /* 进入/退出、按下 */
--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);  /* 屏上移动 */
--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
--dur-press: 120ms; --dur-fast: 150ms; --dur-panel: 180ms; --dur-modal: 240ms;
```

- **频率门槛**：键盘快捷操作与每日 100+ 次的动作不加动画；工具栏悬停只改颜色/边框（不做位移）；按下反馈统一 `scale(0.97)`、120ms ease-out（`app.css` 对 `button:not(:disabled):not(.line-chip)` 统一提供）。
- **目的**：只做反馈、状态指示、空间连续性、避免突兀变化；不做页面载入编舞、滚动 reveal、装饰性弹跳。
- **曲线**：不使用 `ease-in`、不使用弹簧过冲/回弹；界面进入/退出用强 ease-out；Toast 与进度条用线性/ease。NumberTicker 的数值弹簧只作用于数字文本，并在 `prefers-reduced-motion` 下直接显示终值。
- **时间**：Tooltip 125ms（`delayed-open`）并即时切换（`instant-open`）；导出菜单 180ms 进入 / 120ms 退出；检查器 180ms 进入 / 120ms 退出；弹窗 240ms 进入 / 160ms 退出；HUD 行切换 180ms；Toast 由 Sonner 以 2800ms 默认时长同轴进出；按钮反馈 120ms。
- **Tooltip**：Radix Tooltip Provider 配置 `delayDuration=380`、`skipDelayDuration=450`、`disableHoverableContent`：首次悬停 380ms 后以 `data-state="delayed-open"` 出现；离开后相邻控件在 450ms 热窗口内立即以 `data-state="instant-open"` 出现且无动画（`animate-none`）；键盘聚焦立即显示；失焦/移出立即关闭。
- **导出菜单**：Floating UI `useFloating` + `offset(8)` + `flip` + `shift({padding:8})` + `size` 保证不溢出视口；Motion 以触发角为 `transform-origin`（`bottom-end` → right top）做 `scale(.96)+translateY(-4px)` 进入、`scale(.97)` 退出；键盘打开（`data-instant="true"`）跳过动画与延迟并聚焦第一项；`Escape`/Tab/外部点击关闭并恢复焦点。
- **弹窗**：Radix Dialog / AlertDialog + `.modal` / `.modal-overlay` CSS keyframes（居中 `scale(.96)` + opacity，进入 240ms ease-out，退出 160ms ease-out 更快）；`role="dialog"`、`aria-modal="true"`、标题关联、Tab 循环、Esc 关闭、关闭后焦点回到触发控件；遮罩带轻微 `backdrop-filter: blur(6px)` 表明背景不可交互。
- **检查器 / HUD**：检查器用 Motion `initial x:12/opacity 0 → x:0/opacity 1`（180ms，退出 120ms）；HUD 三行用 `AnimatePresence mode="popLayout"` 对行切换做 180ms 淡入与 ±4px 位移（行 ID 不变时不重挂载，避免逐帧重排）。
- **Toast**：Sonner；位于右下角（`bottom: 84px`），弹窗/清空确认打开时移到右上角（`top: 68px`）避免遮挡页脚；成功/错误/信息/警告使用 Lucide 图标；`visibleToasts=1` 避免堆叠遮挡。
- **属性**：只动画 `transform` / `opacity`；进度条（修正进度、HUD 进度、播放进度、Recharts 柱形）使用 `scaleX` 或 `transform`，播放进度滑块位置用 `transform` + `cqw`，不写 `left/width` 关键帧；Recharts 柱形在减弱动效下禁用动画。
- **命中区域**：Hover 位移/Magic UI 动效只用于精细指针或非交互装饰；触控使用 `:active`。
- **减弱动效**：`prefers-reduced-motion: reduce` 下：所有 CSS 动画时长压到 0.001ms；`.modal`/`.modal-overlay` 动画关闭并保持 opacity 1；按钮 active 位移移除；Motion 组件改用仅 opacity 120ms；NumberTicker 直接显示终值；BorderBeam 不渲染；HUD 行切换无位移；BlurFade 无位移与 blur。

## 交互与可访问性

- 键盘：`Tab` 第一个焦点是“跳到时间轴”skip link（`App.tsx` 内联处理点击并聚焦 `#timeline`）；界面按钮在聚焦时按 Enter/Space 走原生激活，不被全局快捷键抢占；时间轴空白处 Space 播放/暂停（时间轴捕获 `pointerdown` 会主动释放工具栏按钮焦点）；输入框、滑块、菜单、弹窗打开时全局快捷键不拦截。
- 焦点：全局 `:focus-visible` 2px 纸白描边 + 2px offset，不参与过渡动画；弹窗内 Radix FocusScope 负责焦点循环与恢复；检查器/菜单/Tooltip/可滚动列表可达。
- 所有按钮有可访问名称；图标按钮用 `aria-label`，可见文字按钮的 `aria-label` 包含可见文字；切换按钮用 Radix Toggle/Button + `aria-pressed`/`data-state`；导出按钮维护 `aria-haspopup="menu"` / `aria-expanded` / `aria-controls`；播放进度为自定义 `role="slider"`（`aria-valuenow` / `aria-valuetext`，支持 ←/→/Home/End）；缩放/音量/节拍器音量为 Radix Slider（Thumb 带 `aria-label` 与数值）。
- 图标：全部为 `lucide-react` SVG（`aria-hidden="true"`，2px stroke）；禁止 Unicode/emoji 充当图标；`×` 仅作为歌词重复次数文本保留。
- 表单/标签：检查器字段使用可见 `<label htmlFor>`/`aria-label`；单选项用 Radix RadioGroup（卡片点击与键盘方向键均可选）；复选框用 Radix Checkbox；可滚动弹窗正文与字序列表 `tabIndex=0` 可聚焦。
- 颜色对比：axe-core（WCAG 2.0/2.1/2.2 A+AA + best-practice）在 empty / demo / inspector / sortable / help / correction / preview（含位移图表）/ mobile empty / mobile demo 状态零违规；正文与弱化文字均 ≥ 4.5:1。
- 触控：`pointer: coarse` 下按钮 ≥ 44px（见布局）。

## 文案

- 动词 + 宾语命名操作（载入音频、载入歌词、应用选中、开始修正）；状态反馈说明发生了什么与如何恢复（如“未连接本地引擎，可使用浏览器快速版”）。
- 空状态按 onboarding 五要素：会出现什么、为什么有价值、如何开始（主次按钮）、视觉锚点（图标 + 卡片 + 细流光）、上下文帮助（查看快捷键与操作说明）。
- 避免营销腔、感叹号、AI 套话与无依据的承诺；本地处理边界在空状态与修正弹窗中明确说明；帮助弹窗说明三行 HUD 的位置与不遮挡行为。

## 不做的事

- 不在界面使用展示字体、等宽字体当“技术感”装饰、渐变文字、装饰光晕、玻璃拟态、单侧色条、Unicode 图标。
- 不使用弹跳/弹簧过冲曲线、不给高频工具栏悬停加位移动画、不用 keyframes 做可被快速打断的菜单/开关（弹窗一次性进出用 keyframes，菜单/Toast/HUD/检查器用 Motion 或 CSS transition）。
- 不引入远程 CDN、远程字体、遥测或需要运行时联网的资源；生产构建保持单文件 `dist/index.html` 可 `file://` 直接打开；音频与歌词只在本机处理。
- 不让歌词预览覆盖其他元素：HUD 固定三行、始终位于独立流式区域。
