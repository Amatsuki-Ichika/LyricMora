# LyricFlow 设计系统（DESIGN.md）

> 修改界面前先读本文件。规则来自对 UI UX Pro Max、Taste Skill、Emil Kowalski Skills、Impeccable 四个 skill 的逐份阅读与对照，来源与取舍记录见 [`docs/UI_SKILLS.md`](docs/UI_SKILLS.md)。

## Direction contract

- **THESIS:** 把歌词时间轴做成一台校准过的录音棚仪表：数据（字块、标尺、时间码）始终比装饰更亮；拒绝“近黑底 + 紫蓝霓虹 + 玻璃模糊 + 光晕阴影”的 AI 工具模板。
- **OWN-WORLD:** 深石油青中性色（`#0a1215` / `#0e181c` / `#121f24` / `#17282e`）+ 纸白正文 `#edf2ef` + 信号青 `#2ec4b6` + 磁带琥珀 `#f2a65a`；扁平表面、1px 结构线、只在浮层使用带偏移的柔和阴影；一套系统无衬线字体（界面与标题共用），等宽字体仅用于时间码/测量数据；Lucide 风格 2px 线性图标。
- **STORY:** 打开即知道“载入音频/歌词 → 在连续时间轴上校准每个字 → 导出”；编辑时当前选择、播放头、对齐状态和下一步操作一眼可辨。
- **FIRST VIEWPORT:** 64px 顶栏（品牌/工程名 + 载入/历史/导出/帮助）+ 52px 分组工具栏 + 占满剩余空间的时间轴舞台；未载入时由引导式空状态卡片占据舞台中心；底部 68px 播放器。
- **FORM:** code-led（Impeccable CLI 在当前环境不可用，按 SKILL.md fallback 直接阅读项目与 `craft-floor.md` 后实施）；`seed: none (unavailable)`。
- **FINISH:** unreviewed and undocumented is unfinished；本 build 以真实浏览器截图复查、axe 审计、Playwright 验收与本文档收尾。

## 模式

- **Operate（任务型工具）**：界面服务于逐字对齐任务。采用熟悉的工具栏 + 时间轴 + 检查器 + 播放器结构；世界感只通过字体、配色、密度和一个标志性细节（校准式标尺/字块与信号青选中态）表达。
- **操作者场景**：夜间/暗环境桌面，常与 DAW 并排长时间精细编辑；因此使用低眩光深色界面（不是按品类条件反射选黑，而是使用场景决定），同时保证正文对比度 ≥ 4.5:1（实测主要文字 7:1–16:1）。

## 颜色

所有颜色来自 `css/style.css` 的 `:root` 语义令牌，不在组件里写孤立色值。

| 角色 | 令牌 | 值 | 用途 |
| --- | --- | --- | --- |
| 画布 | `--bg` | `#0a1215` | 时间轴舞台、输入框底 |
| 第二中性层 | `--bg-elev` | `#0e181c` | 顶栏、检查器、播放器 |
| 工具栏层 | `--toolbar` | `#0c161a` | 时间轴工具栏 |
| 面板 | `--panel` / `--panel-2` | `#121f24` / `#17282e` | 控制簇、弹窗、菜单、Toast、Tooltip |
| 结构线 | `--border` / `--border-strong` / `--border-control` | `#22353c` / `#3d5660` / `#54737d` | 分组线 / 浮层边界 / 表单与可交互控件边界 |
| 正文 | `--text` / `--text-strong` / `--text-soft` | `#edf2ef` / `#f7fbf8` / `#ced9d7` | 正文、强调文字、次级文字 |
| 弱化文字 | `--muted` / `--faint` | `#aabbb9` / `#819593` | 辅助说明 / 元数据（在面板上仍 ≥ 4.5:1） |
| 信号色 | `--accent` / `--accent-hover` / `--accent-pressed` | `#2ec4b6` / `#45d3c5` / `#23a99c` | 主按钮、当前选择、焦点、进度；`--on-accent: #05201d` |
| 播放/提醒 | `--amber` | `#f2a65a` | 播放头、待确认字、警告提示 |
| 状态 | `--success` / `--danger` | `#63cf91` / `#ef7075` | 成功 / 危险与错误 |

规则：

- 信号青只用于主操作、选中、焦点、活动状态和进度，不做装饰；琥珀只用于播放头/待确认/警告；危险色只用于破坏性操作和错误。
- 禁止紫色/薰衣草色作为界面强调色；禁止渐变文字、装饰性径向光晕、零偏移彩色光晕、玻璃模糊作为装饰。`backdrop-filter` 只允许出现在模态遮罩（表明背景不可交互）。
- 阴影只用于浮层（菜单、弹窗、Toast、Tooltip、HUD）：`--shadow-float: 0 12px 32px rgba(0,0,0,.42), 0 2px 6px rgba(0,0,0,.28)`，始终带 y 偏移与柔和模糊；普通面板/卡片用 1px 边框表达层级。
- 状态不能只靠颜色：在线状态同时有 tooltip 文案；成功/错误 Toast 带不同图标；待确认字有虚线边框与文字标签。

## 字体与字阶

- **一个家族承担全部界面角色**（系统 UI 无衬线，免费、离线、中文友好）：
  `"Segoe UI Variable Text", "Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", system-ui, sans-serif`
- 不使用展示字体做标题/品牌/按钮；不加载远程字体（离线 `file://` 约束）。
- 等宽字体 `--mono: "Cascadia Mono", "Cascadia Code", Consolas, monospace` 仅用于时间码、标尺刻度、数值输入、置信度/时长等测量数据，并对数字启用 `tabular-nums`。
- 角色与尺寸：正文 15px/1.5；弹窗正文 13.5–14px/1.6–1.7；界面标签/按钮 13.5–14px；元数据最低 12px（不出现 10–11px 的关键文本）；空状态标题 21px/650；悬浮歌词 22.5px/600，当前行白色、非当前行 44% 纸白（大字号对比 ≥ 3:1）。
- 中文标题/短句使用 `text-wrap: balance`（空状态标题）；正文限制 measure（空状态描述 46ch，说明文案 65ch）。
- 不在标签上使用全大写 + 宽字距的“模板眉题”样式。

## 间距与布局

- 4px 基准节奏（4 / 8 / 12 / 16 / 20 / 24 / 28 / 32）；紧凑控件内边距 3–10px，区块间距 14–20px，不再用容器弥补弱分组。
- 顶栏 64px、工具栏 52px、检查器 340px、播放器 68px；工具栏按语义分组为 5 个控制簇（歌词显示 / 智能修正 / 节拍与网格 / 缩放 / 背景与播放头），减少同权重按钮噪音。
- 圆角层级固定：控件 6–8px、面板 8px、浮层/弹窗 10–12px、圆形仅用于播放按钮、状态点与滑块拇指。
- 断点：1180（收紧工程区/缩放）、1000（检查器浮层 `min(340px, 92vw)`）、820（顶栏仅图标，品牌 h1 视觉隐藏但保留在读屏树）、680（工具栏可横向滚动）、620（空状态/提示精简）。
- 触控：`@media (pointer: coarse)` 下所有按钮/图标按钮最小 44×44px；小屏工具栏可横向滚动，页面本身不横向溢出（320/390 实测）。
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

- **频率门槛**：键盘快捷操作与每日 100+ 次的动作不加动画；工具栏悬停只改颜色/边框（不做位移）；按下反馈统一 `scale(0.97)`、120ms ease-out。
- **目的**：只做反馈、状态指示、空间连续性、避免突兀变化；不做页面载入编舞、滚动 reveal、装饰性弹跳。
- **曲线**：不使用 `ease-in`、不使用弹簧过冲/回弹（`--ease-spring` 已移除）；进入/退出用强 ease-out；Toast 用 `ease`；进度条用 `linear`。
- **时间**：Tooltip 125ms；菜单 180ms 进入 / 120ms 退出；弹窗 240ms 进入 / 160ms 退出（退出快于进入）；Toast 260ms；按钮反馈 120ms。
- **Tooltip**：首次悬停 380ms 延迟；一旦有 tooltip 打开，相邻控件 450ms 内立即显示（`data-instant`，0 延迟、0 过渡）；键盘聚焦立即显示；缩放原点位于触发点；任意按键/滚动/按下立即收起。
- **菜单**：`transform-origin: top right` 从触发按钮缩放进入（`translateY(-4px) scale(.96) → none`），退出 `scale(.97)`；键盘打开添加 `.instant` 跳过动画与延迟。
- **弹窗**：保持居中缩放（`scale(.96) + opacity`），不锚定触发器；`role="dialog"`、`aria-modal`、标题关联、Tab 循环、Esc 关闭、关闭后焦点回到触发控件。
- **Toast**：右下角（避开中央工作区与播放器），状态图标 + 底部 2px 线性倒计时；弹窗打开时移到右上角/顶部区域避免遮挡弹窗页脚；进入与退出沿同一轴。
- **属性**：只动画 `transform` / `opacity`；进度条（修正进度、HUD 进度）使用 `transform: scaleX()`，不再动画 `width`；`clip-path` 仅作为允许的例外。
- **命中区域**：Hover 位移只用于精细指针 `(hover: hover) and (pointer: fine)`；触控使用 `:active`。
- **减弱动效**：`prefers-reduced-motion: reduce` 下保留透明度/颜色反馈，移除所有位移/缩放变换与进度条动画，弹窗/菜单/tooltip 以 120ms 淡入淡出。

## 交互与可访问性

- 键盘：`Tab` 第一个焦点是“跳到时间轴”skip link；界面按钮在聚焦时按 Enter/Space 走原生激活，不被全局快捷键抢占；时间轴空白处 Space 播放/暂停（点击时间轴会主动释放工具栏按钮焦点）。
- 焦点：全局 `:focus-visible` 2px 信号青描边 + 2px offset，不参与过渡动画；弹窗内焦点循环；检查器/菜单/Tooltip 键盘可达。
- 所有按钮有可访问名称；带可见文字的按钮 `aria-label` 必须包含可见文字（`LyricUI.setTip` 自动前缀补全）；图标按钮由 `title` 迁移为 `data-tip` + `aria-label`。
- 切换按钮维护 `aria-pressed`；导出按钮维护 `aria-haspopup` / `aria-expanded` / `aria-controls`；进度条 `role="slider"` + `aria-valuenow` / `aria-valuetext`。
- 图标：全部为内联 SVG（Lucide，2px stroke，`aria-hidden="true"`，`focusable="false"`）；禁止 Unicode/emoji 充当图标；`×` 仅作为歌词重复次数文本保留。
- 表单/滑块：所有字段有可见 label 或 aria-label；滑块使用原生 range 并绘制 `--fill` 进度轨道；禁用态有语义 `disabled` 与 0.45 透明度。
- 颜色对比：axe-core 审计 empty / demo / inspector / help / correction / mobile-empty 状态零违规；主要文字对比 7.6–16.7:1。

## 文案

- 动词 + 宾语命名操作（载入音频、载入歌词、应用选中、开始修正）；状态反馈说明发生了什么与如何恢复（如“未连接本地引擎，可使用浏览器快速版”）。
- 空状态按 onboarding 五要素：会出现什么、为什么有价值、如何开始、视觉锚点、上下文帮助（查看快捷键与操作说明）。
- 避免营销腔、感叹号、AI 套话与无依据的承诺；本地处理边界在空状态与修正弹窗中明确说明。

## 不做的事

- 不在界面使用展示字体、等宽字体当“技术感”装饰、渐变文字、装饰光晕、玻璃拟态、单侧色条、Unicode 图标。
- 不使用弹跳/弹簧过冲曲线、不给高频工具栏悬停加位移动画、不用 keyframes 做可被快速打断的 Toast/开关/菜单。
- 不引入 React/Tailwind/Radix/shadcn 运行时或远程 CDN；前端保持零构建、`file://` 可用、音频与歌词只在本机处理。
