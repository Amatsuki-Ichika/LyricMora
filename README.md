# LyricFlow · 逐字歌词工作台

一个在浏览器中运行的逐字歌词可视化编辑器：所有歌词排在**一条连续时间轴**上，支持逐字拖动时长、磁吸边界、点击行播放、三行歌词预览、频谱背景、罗马音、节拍网格、多格式导入导出，以及可选的**本地高精度智能修正**。

![LyricFlow 界面预览](preview.png)

## 特性

- **单条连续时间轴**：行与行之间无缝衔接，用分隔线标示行边界；支持“幽灵空白”表示无歌词的间隔。
- **逐字精细编辑**：拖动字块左右边界修改时长；默认磁吸联动相邻字，按住 `Alt` 可断开磁吸；对 `<0.1s` 的超短字有专门的可见性与命中处理。
- **行级操作**：点击行标签或段落试听、循环当前行、任意新增行/字、拆字、删除并合并、留白删除。
- **三行歌词预览（AMLL 风格）**：工具栏下方固定显示上一行 / 当前行 / 下一行，当前行逐字点亮并带罗马音；预览框位于独立流式区域（桌面 126px、移动 114px），不会遮挡工具栏、时间轴、检查器、播放器或空状态。可随时收起或切换大播放头 / 段内扫描线。
- **字序调整（dnd-kit）**：检查器里的「字序」列表支持鼠标拖动与键盘排序，时间槽按新顺序自动重排。
- **多格式支持**：导入 LRC / ELRC / SRT / VTT / TTML / JSON / TXT；导出增强 LRC（逐字）、TTML、工程 JSON、LRC、SRT、WebVTT、纯文本。
- **罗马音**：一键显示日文假名与唯一读音汉字的罗马音，含多读音汉字的词默认不显示。
- **频谱背景与节拍网格**：Web Audio 实时频谱背景；基于能量/周期性分析的 BPM 识别与网格，可手动修正 BPM。
- **逐字节拍器**：在每个字/英文词开始时间发出节拍点击声，音量与音乐音量独立调节。
- **智能修正**：
  - 浏览器快速分析（无需后端，离线可用）；
  - 本地高精度引擎（Demucs 人声分离 + 日语 CTC + 多语种 MMS 强制对齐 + 起音/噪声证据）——所有计算都在本机完成。
- **安全可控的修正**：锁定或手动校准过的字作为锚点保持不变；修正结果先逐行预览（含 Recharts 位移分布图）再应用，可整体撤销。
- **本地持久化**：歌词与会话保存在 `localStorage`，音频保存在 IndexedDB，刷新页面后可恢复。

## 技术栈与设计系统

| 层 | 采用 |
| --- | --- |
| 界面运行时 | React 19 + TypeScript + Vite 8，`vite-plugin-singlefile` 产出可离线打开的单文件 `dist/index.html` |
| 样式 | Tailwind CSS v4 + 语义 CSS 令牌（`src/styles/tokens.css`、`src/styles/app.css`） |
| 组件 | 拷入项目并按设计令牌改写的 shadcn/ui 风格组件（`src/components/ui/`），基于 Radix UI 原语；图标全部来自 Lucide |
| 动效与浮层 | Motion（检查器、HUD、导出菜单）、Floating UI（导出菜单位置与防溢出）、Radix Tooltip（首个 380ms / 相邻即时）、Sonner（Toast） |
| 高频控件 | dnd-kit（检查器字序列表）、Recharts（修正预览位移柱状图）、Magic UI 改编组件（NumberTicker / BlurFade / BorderBeam） |
| 连续时间轴与音频引擎 | 零依赖原生模块保留在 `js/`：`formats`、`romaji`、`beat`、`align`、`audio`、`timeline` |
| 原型、组件工作台与验收 | Penpot 原型（`design/penpot/lyricflow-prototype.penpot`，由官方 `@penpot/library` 生成）、Storybook、Playwright、axe-core |
| 可选本地服务 | `tools/hq-align`：FastAPI + Demucs + Transformers（Python 3.12） |

### 设计流程：黑白为主色，其他颜色只作强调

1. **Stage 1 · 纯灰度校验**：`[data-theme="mono"]` 只用明度与 1px 结构线校验信息层级、密度、焦点与选中态；Penpot 的 `01 灰度原型 Mono` 页面与 `design/screens/desktop-mono.png` 对应此阶段。
2. **Stage 2 · Signal Desk 定稿**：整个页面保持中性黑白灰为主色（画布 `#0b0b0c`、面板 `#171718`、纸白正文 `#ececec`），纸白 `#f2f2f2` 作主强调，琥珀 `#e8aa5f`（播放头/提醒）、珊瑚红 `#e66d76`（危险）、钢蓝 `#9cbfef`（就绪）仅作少量状态强调，不使用绿色；Penpot 的 `02 定稿配色 Signal Desk` 页面与 `design/screens/desktop-color.png` 对应定稿。

完整规则见 [`DESIGN.md`](DESIGN.md)，四个设计 skill（UI UX Pro Max、Taste Skill、Emil Kowalski Skills、Impeccable）与四步工具栈的逐项落地/取舍见 [`docs/UI_SKILLS.md`](docs/UI_SKILLS.md)，Penpot 原型的导入与再生成见 [`design/penpot/README.md`](design/penpot/README.md)。

## 快速开始

### 方式一：只使用编辑器

```powershell
npm install
npm run build      # 生成单文件离线产物 dist/index.html
```

构建完成后直接用现代浏览器（Chrome / Edge）打开 [`dist/index.html`](dist/index.html) 即可使用，无需服务器或网络；`file://` 直接打开已在 Playwright 中验收。

开发时也可以运行 `npm run dev`，然后访问 `http://127.0.0.1:8791`（热更新）。

> `dist/` 是构建产物，不随仓库提交；首次使用或修改 `src/`、`js/` 后请重新执行 `npm run build`。

### 方式二：启用本地高精度智能修正

高精度修正需要一个本机 Python 服务（默认 `127.0.0.1:8765`）。模型权重与缓存体积较大，不随仓库提交。

1. 准备一个带 GPU 支持的 Python 3.12 环境，安装依赖：

   ```powershell
   pip install -r tools/hq-align/requirements.txt
   ```

2. 将模型放到以下目录（结构见 [`docs/HQ_ALIGN.md`](docs/HQ_ALIGN.md)）：

   ```text
   tools/hq-align/models/
   ├── ja-ctc/            # Wav2Vec2 日语 CTC 模型（transformers 格式）
   ├── demucs/            # htdemucs（htdemucs.yaml + 权重 .th）
   └── mms/checkpoints/model.pt
   ```

3. 修改 [`启动高精度修正.bat`](启动高精度修正.bat) 中的 `PY` 路径，指向上述 Python 可执行文件。
4. 双击 `启动高精度修正.bat`。脚本会启动本地服务并打开 `dist/index.html`（若缺少 `dist/index.html` 会先执行 `npm run build`）。
5. 在编辑器中点击工具栏的 **修正 → 本地高精度**。首次处理同一首歌会进行人声分离（约 10–30 秒，取决于硬件），之后复用缓存。

也可以手动启动服务：

```powershell
cd tools/hq-align
D:\path\to\python.exe -m uvicorn server:app --host 127.0.0.1 --port 8765
```

服务存在 `dist/index.html` 时会直接托管前端，因此也可以访问 `http://127.0.0.1:8765/`。

> 所有音频与歌词只在本机浏览器和 `127.0.0.1` 服务之间传输，不会上传到互联网。请勿把 8765 端口暴露到公网。

### Storybook 组件工作台

```powershell
npm run storybook         # http://localhost:6006
npm run build-storybook   # 静态构建到 storybook-static/（不提交）
```

Storybook 右上角工具栏可在 **Color · 黑白主色 + 强调色** 与 **Mono · 纯灰度** 之间切换；stories 覆盖设计令牌对照、三行 HUD（播放中 / 开头 / 末尾 / 日文罗马音）、空状态、控件与导出菜单、dnd-kit 字序列表、Recharts 位移图表与修正预览弹窗。

### 浏览器验收测试（面向贡献者）

```powershell
npm install
npx playwright install chromium   # 若本机尚无 Playwright 浏览器
npm run test:ui                   # 会先执行 npm run build，再运行 Playwright + axe
```

若本机已有 Chromium，可通过环境变量 `CHROMIUM_PATH` 指定可执行文件路径。测试覆盖：空状态与示例载入、skip link 与页面缩放、Lucide 图标可访问名、Radix Tooltip 延迟与相邻即时切换、Floating UI 导出菜单（键盘与视口防溢出 + 实际下载）、检查器编辑与锁定撤销、dnd-kit 字序键盘排序、帮助弹窗焦点循环与恢复、浏览器快速修正预览（逐行列表 + Recharts 图表 + 应用/撤销）、三行 HUD 几何断言（桌面、检查器打开、移动端均不遮挡其他元素）、宽屏工具栏罗马音按钮内容完整且不重叠、播放时时间码/进度条/HUD 逐字进度的实时更新、390/320 窄屏无页面溢出、减弱动效、Radix Slider 与切换、原生 Space 激活与时间轴播放、44px 粗指针目标、axe-core 无障碍审计（桌面各状态 + 移动端空状态与示例），以及 `dist/index.html` 的 `file://` 自包含离线加载检查。

## 常用快捷键

| 快捷键 | 作用 |
| --- | --- |
| `Space` | 播放 / 暂停 |
| `X` | 停止 |
| `L` | 循环当前行 |
| `M` | 静音 |
| `N` | 在播放头处新增一行 |
| `W` | 在播放头或中点拆字 |
| `K` | 锁定 / 解锁选中字 |
| `P` | 显示 / 隐藏大播放头 |
| `Enter` | 编辑选中字或当前行文本 |
| `Delete` / `Backspace` | 删除选中字（并入相邻字） |
| `[` / `]` | 选中字整体微移 50ms |
| `Alt + ←/→` | 微移选中字 10ms（加 `Shift` 为 100ms） |
| `←/→` | 播放头前后跳转 1s（加 `Shift` 为 5s） |
| `↑/↓` | 选择上一行 / 下一行 |
| `Ctrl + ↑/↓` | 调节音量 |
| `Ctrl + Z` / `Ctrl + Y` | 撤销 / 重做 |
| `Ctrl + 滚轮` | 缩放时间轴 |

完整说明可在应用内点击右上角 `?` 查看。

## 项目结构

```text
.
├── index.html                  # Vite 入口模板（开发时加载 /src/main.tsx）
├── src/
│   ├── main.tsx / App.tsx      # React 挂载与整体布局
│   ├── store.ts                # useSyncExternalStore 状态容器
│   ├── app/controller.ts       # 状态、历史、播放、编辑、持久化、修正、快捷键
│   ├── legacy/legacy.ts        # 加载 js/ 下的旧引擎模块
│   ├── lib/                    # 类型、格式化与工具函数
│   ├── components/
│   │   ├── ui/                 # shadcn/ui 风格组件（Radix）
│   │   ├── magicui/            # Magic UI 改编组件
│   │   ├── dialogs/            # 帮助 / 修正 / 预览 / 行编辑 / 清空确认
│   │   ├── LyricsHud.tsx       # 三行歌词预览
│   │   ├── TimelineStage.tsx   # 时间轴 DOM 容器（挂载旧 Timeline 引擎）
│   │   ├── Inspector.tsx       # 检查器
│   │   ├── SortableWordOrder.tsx
│   │   ├── ExportMenu.tsx      # Floating UI 菜单
│   │   ├── Player.tsx / Topbar.tsx / TimelineToolbar.tsx / EmptyState.tsx
│   │   ├── CorrectionShiftChart.tsx # Recharts 图表
│   │   └── AppToaster.tsx / DropOverlay.tsx
│   ├── styles/                 # tokens.css（纯灰度 + 黑白主色/强调色）、app.css、timeline.css
│   └── stories/                # Storybook stories
├── .storybook/                 # Storybook 配置（主题切换、Tooltip Provider）
├── js/                         # 零依赖引擎模块（IIFE，打包进单文件）
│   ├── formats.js              # 多格式解析 / 导出
│   ├── romaji.js               # 日文罗马音
│   ├── beat.js                 # BPM 识别
│   ├── align.js                # 浏览器端快速修正
│   ├── audio.js                # Web Audio 播放、频谱、节拍器
│   └── timeline.js             # 时间轴 Canvas + DOM 渲染与拖拽交互
├── design/
│   ├── penpot/                 # Penpot 原型、DTCG 令牌与生成脚本
│   └── screens/                # 纯灰度校验与黑白主色定稿截图
├── tools/hq-align/
│   ├── server.py               # FastAPI 本地桥接服务（托管 dist/）
│   ├── engine.py               # 高精度对齐引擎
│   └── requirements.txt        # Python 依赖
├── docs/
│   ├── ARCHITECTURE.md         # 前端架构与数据模型
│   ├── HQ_ALIGN.md             # 高精度对齐原理、接口与测试
│   └── UI_SKILLS.md            # 设计 skill 与四步工具栈落地记录
├── tests/
│   ├── smoke.spec.js           # Playwright 界面验收测试
│   ├── accessibility.spec.js   # axe-core 审计
│   └── build.spec.js           # 单文件 file:// 构建验收
├── DESIGN.md                   # 设计系统契约（改界面前先读）
├── NOTICE.md                   # 第三方图标与前端依赖许可说明
├── components.json             # shadcn/ui 配置
├── vite.config.mts             # Vite + Tailwind + singlefile 配置
├── playwright.config.js
├── package.json                # 前端依赖与脚本
├── .github/workflows/ci.yml    # 类型/语法检查 + 构建 + Storybook + Playwright/axe
├── AGENTS.md                   # 面向 AI 编码代理的仓库指南
├── CLAUDE.md                   # Claude Code 入口（引用 AGENTS.md）
├── CONTRIBUTING.md / SECURITY.md / CHANGELOG.md / CODE_OF_CONDUCT.md
└── LICENSE
```

## 智能修正说明與精度

- **浏览器快速版**：在页面内对中置声道、人声频段频谱通量与音高持续性做分析，在原时间附近搜索起音峰，计算量小、完全离线。
- **本地高精度版**：人声分离后进行两遍处理——第一遍用声学模型对齐每一行；第二遍检测被拉长的单字重复（起音峰链 + 辅音噪声证据）并自动展开，同时用行尾 VAD 裁剪长静音。详见 [`docs/HQ_ALIGN.md`](docs/HQ_ALIGN.md)。
- 在开发测试歌曲上的观测结果（同一输入两次运行 0 差异）：
  - 日语快歌 `p.h.` 第 10–18 行（对照人工部分修改版，含展开后的 17 字重复行）：起点平均绝对误差约 **24ms**，最大 220ms；
  - 英日混唱 `Telephone`（对照人工全曲修正版）：起点平均绝对误差约 **38ms**，93% 在 100ms 内，最大 0.28s。
- 这些数字来自特定测试曲目，不代表所有歌曲都能达到同等精度；社区 LRC 本身可能存在整体偏移或漏写重复，修正功能会尽量利用音频证据，但预览中的低置信行仍建议试听确认。

## 参与贡献

欢迎提交 Issue 与 Pull Request。请先阅读 [`CONTRIBUTING.md`](CONTRIBUTING.md) 与 [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md)。安全相关问题请按 [`SECURITY.md`](SECURITY.md) 私下报告。

## 许可证

[MIT](LICENSE)。第三方图标与依赖许可见 [`NOTICE.md`](NOTICE.md)。
