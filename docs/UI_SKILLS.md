# 前端设计 Skill 审阅与落地记录

本文件记录一次“先读 skill、再重做界面”的过程：读了哪些原始 skill 文件、提取了哪些规则、哪些落地到 LyricFlow、哪些因产品形态或技术约束**有意不采用**。

## 阅读来源（2026-12-17，浅克隆官方仓库）

| Skill | 仓库（main） | 已阅读的核心文件 |
| --- | --- | --- |
| UI UX Pro Max | `nextlevelbuilder/ui-ux-pro-max-skill` | `.claude/skills/ui-ux-pro-max/SKILL.md`、`references/pro-rules.md`、`references/quick-reference.md`；实际运行 `scripts/search.py` 做设计系统、style、product、color、ux 检索 |
| Taste Skill (`design-taste-frontend` 2.5.1) | `Leonxlnx/taste-skill` | `skills/taste-skill/SKILL.md`、`references/system.md`、`references/motion.md`、`references/copy-tells.md` |
| Emil Kowalski Skills | `emilkowalski/skills` | `README.md`、`skills/emil-design-eng/SKILL.md`、`skills/animate/SKILL.md` + `RECIPES.md`、`skills/review-animations/SKILL.md` + `STANDARDS.md`、`skills/find-animation-opportunities/SKILL.md`、`skills/gestures/SKILL.md`、`skills/animation-performance/SKILL.md`、`skills/pick-ui-library/SKILL.md`、`skills/ask-sonner/SKILL.md`、`skills/learn-taste/SKILL.md` |
| Impeccable (4.13.16) | `pbakaus/impeccable` | `.claude/skills/impeccable/SKILL.md`、`skill/reference/craft-floor.md`、`new-work.md`、`operate.md`、`mode-operate.md`、`critique.md`、`critique-rubric.md`、`layout.md`、`typeset.md`、`animate.md`、`onboard.md`、`adapt.md`、`polish.md`、`distill.md` |

Impeccable 的 CLI（`impeccable context` / `detect` / `shot`）在当前环境未安装；按其 `SKILL.md` 的 fallback 条款，直接读取项目代码与 `craft-floor.md`，用 Playwright 截图和 axe-core 审计代替对应检查步骤，并把结论落盘为 [`DESIGN.md`](../DESIGN.md)。

## 关键检索结果（UI UX Pro Max）

`search.py "productivity audio editor tool lyrics timing studio" --design-system --density 8 --motion 5 --variance 5` 返回：

- Pattern：**App Shell**（工具栏动作、高信息密度、键盘导航，无营销 hero）。
- Style：**Flat Design**（清晰 1px 边界、高对比中性面、克制阴影与动效）。
- Color：teal focus + action orange（检索给的是浅色变体；结合暗环境音频工作台场景，采用同色相逻辑的深色石油青中性面 + 青信号色 + 琥珀播放头）。
- Anti-patterns：复杂 onboarding、慢性能；Pre-Delivery Checklist：SVG 图标、可见焦点、对比度、reduced-motion、375/768/1024/1440 适配、可点击 cursor。

`--domain style "dark professional creative tool"` 命中 **Adobe Spectrum**（creative tools / media workflows：token 化颜色、密集但清晰的控制、强焦点状态、跨平台一致性），进一步支持“专业工具而非炫技页面”的方向。

## 逐 skill 落地对照

### 1. UI UX Pro Max

**落地**

- 采用 App Shell + Flat Design：顶栏/工具栏/时间轴/检查器/播放器结构不变，去掉装饰性光晕、渐变与玻璃。
- 语义令牌 + 对比度：见 `DESIGN.md` 颜色表；正文与弱化文字均 ≥ 4.5:1。
- 优先级规则：可见焦点环（2px）、图标按钮可访问名称、原生控件、SVG 图标（Lucide，无 emoji/Unicode 图标）、按钮按下反馈、hover 过渡、`prefers-reduced-motion`、移动端无页面横向溢出。
- 修复既有违规：移除 `maximum-scale=1`；为可滚动弹窗正文补 `tabindex=0`；进度条加 `role="slider"` / `aria-valuenow`；为所有按钮补可访问名。

**有意调整**

- 设计系统检索返回的浅色青底 `#F0FDFA` 不适合夜间音频工作台；保留“teal primary + orange/amber accent”的关系，转为低眩光深色石油青中性面（使用场景驱动，不是品类条件反射）。
- 不做 44px 桌面控件（UI UX Pro Max 的 44px 规则主要针对触控/原生）；在 `pointer: coarse` 下统一提升到 44×44px，桌面保持密集工具尺寸（≥ 24px 可点击目标）。

### 2. Taste Skill（`design-taste-frontend` 2.5.1）

它是面向公司/产品**营销站点**的 skill（hero、照片、scene、footer 等），不能整体照搬到工具型单页应用；采用其中与产品 UI 相通的规则：

**落地**

- 一套系统：一种字体家族、一个圆角体系、一套按钮/控件/浮层词汇；不再在界面里混用展示字体与装饰。
- 禁止紫色/薰衣草强调色 → 上一版的紫蓝 `#8298ff` 被替换为信号青 `#2ec4b6`。
- 扁平表面、1px 结构线、浮层用带偏移的软阴影；不使用装饰性径向渐变、玻璃模糊、单侧色条或顶部渐变发丝线。
- 微交互：按钮按下 `scale(.97)` 并带 120ms 反馈；hover 仅在精细指针启用；不使用回弹/过冲曲线。
- 动效令牌严格按 `motion.md` 的“无过冲、transform/opacity、退出快于进入、减弱动效保留颜色与透明度反馈”原则实现。
- 文案：不用 AI 套话/感叹号/空洞承诺；空状态直接说明“会出现什么、为什么有用、如何开始、操作说明入口”。
- 浏览器验收：在 1440/1024/820/390/320 真实渲染并截图检查，不只看代码。

**不适用（有意不采用）**

- 营销站的 hero 入场、照片库、shader/scroll scene、一屏一节、页脚法务行等；LyricFlow 是 Operate 工具，Impeccable 明确要求不要载入编舞和装饰性滚动动效。
- 其 `start.mjs` 发的 Google Fonts 与 `assets/` 套件需要在线字体/Node 脚本，和离线 `file://` 约束冲突；改用系统 UI 字体。

### 3. Emil Kowalski Skills

**落地**

- 使用精确曲线与时长令牌：`--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`、`--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)`、`--ease-drawer`；移除 `--ease-spring` 过冲曲线。
- 反馈时长表：按下 120ms；Tooltip 125ms；菜单 180/120ms；弹窗 240/160ms；Toast 260ms；所有普通 UI 过渡 ≤ 300ms。
- 按下 `scale(0.97)`；不使用 `scale(0)` 入场；弹窗保持居中，菜单/Tooltip 使用触发点 `transform-origin`。
- Tooltip 首次延迟 380ms，打开后相邻 Tooltip 立即出现且无动画（`data-instant`）。
- 用 CSS transition + `@starting-style` 实现菜单/弹窗入场，替代 keyframes；Toast 使用 transition 并按 Sonner 原则带状态图标、同轴进出、线性倒计时。
- 键盘打开的菜单加 `.instant` 直接出现，不做动画。
- 性能：进度条/HUD 进度改为 `transform: scaleX()`；hover 位移只在 `(hover: hover) and (pointer: fine)`；焦点环不参与过渡。
- 拖拽时间轴继续使用 1:1 直接操作（不经弹簧），保持原有 `pointer capture`/rAF 实现。

**按 `pick-ui-library` 的取舍（为什么没有引入 React 库）**

- `Motion`：本项目只有 CSS 可清晰表达的 hover/panel/dialog/toast 过渡与原生拖拽；skill 明确“简单 hover/淡入不需要 Motion；不要为了一个效果加依赖”。
- `Floating UI`：现有自研 `js/ui.js` 已用 `position: fixed` portal 实现视口翻转/夹取和 origin 定位，无裁切；无需运行时依赖。
- `Sonner`：React 组件，且现有 Toast 已按 Sonner 原则实现（状态图标、同轴进出、`aria-live`、弹窗打开自动避让）。
- `dnd kit`：时间轴拖拽是自研磁吸节点/空白删除/行内缩放模型，React dnd 不适合当前零构建 DOM 时间轴。
- `Recharts` / `Magic UI` / `Storybook`：当前无图表数据；Operate 工具不需要营销特效；Storybook 依赖组件框架，本项目用 Playwright + axe 做真实页面验收。
- 因此改为：使用 `Lucide` 图标路径（ISC，内联到 HTML，见 `NOTICE.md`）+ Playwright 验收。

### 4. Impeccable

**落地**

- 判定模式为 **Operate**：熟悉的结构、克制配色、稳定密度；不引入展示字体、不用 mono 当“技术感”装饰（只服务时间码/测量数据）。
- `craft-floor.md`：对比度、偏移软阴影、间距节奏、真实状态、浏览器表面（选区、滚动条、焦点环、`tabular-nums`）全部按令牌处理。
- 拒绝清单：无渐变文字、无装饰玻璃、无零偏移光晕、无单侧色条、无 Unicode/emoji 图标、无 `scale(0)`、无系统展示字体、无每节淡入。
- `onboard.md`：空状态按五要素重写，并把“载入示例”和“查看快捷键与操作说明”放在首屏空状态中。
- `adapt.md`：390/320 页面无横向溢出；触控 44px 目标；`viewport-fit=cover`；保留页面缩放；小屏工具栏可滚动。
- `critique-rubric.md`：按 Nielsen 启发式与 Alex/Sam 等角色自检：键盘可达、焦点不被遮挡、撤销/预览保护、状态可见、出错有恢复路径；axe-core 审计固化为 `tests/accessibility.spec.js`。
- 新写 `DESIGN.md` 作为持久设计契约，并在 `AGENTS.md` / `CLAUDE.md` 中要求改界面前先读。

**没有照搬的部分**

- Impeccable 的 CLI 工作流（`context`/`concept-seed`/`detect`/`finish-reviewer` 等）在当前环境不可用，按 fallback 手工执行并用 Playwright/axe 替代其自动检查。
- 不切换技术栈：保留零构建原生 HTML/CSS/JS，确保 `启动高精度修正.bat` 直接打开 `index.html`、离线可用且不破坏现有时间轴与对齐功能。

## 未采用的其他工具

- **shadcn/ui + Tailwind + Radix UI**：需要 React/构建链，会把可直接 `file://` 打开的应用变成需要打包的工程；本次以原生设计令牌、语义 HTML、ARIA 状态与 Lucide 图标实现同等目标。
- **Penpot**：交互式外部设计工具，当前自动化环境无法作为设计稿工作流使用；本次走 Impeccable 的 code-led 路径并记录 `DESIGN.md`。
- **Storybook / Motion / Magic UI / Floating UI / Sonner / dnd kit / Recharts**：理由同上（当前不需要或与现有栈不匹配）；如未来迁移到 React 栈，可按 `pick-ui-library` 的推荐清单评估。

## 验收

- `npm run test:ui`：14 项 Playwright 测试全部通过（含 2 项 axe-core 审计、跳过链接、原生键盘激活、减弱动效、44px 触控目标、320/390 无溢出、修正预览流程）。
- axe-core 审计：empty / demo / inspector / help / correction / mobile-empty 零违规（仅“导出菜单打开时覆盖背后工具栏按钮”的 `target-size` 属于覆盖层瞬态行为，未计为产品缺陷）。
- `file://` 直接打开验证通过；对齐引擎与服务器代码未改动。
