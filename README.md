# LyricFlow · 逐字歌词工作台

一个在浏览器中运行的逐字歌词可视化编辑器：所有歌词排在**一条连续时间轴**上，支持逐字拖动时长、磁吸边界、点击行播放、频谱背景、罗马音、节拍网格、多格式导入导出，以及可选的**本地高精度智能修正**。

![LyricFlow 界面预览](preview.png)

## 特性

- **单条连续时间轴**：行与行之间无缝衔接，用分隔线标示行边界；支持“幽灵空白”表示无歌词的间隔。
- **逐字精细编辑**：拖动字块左右边界修改时长；默认磁吸联动相邻字，按住 `Alt` 可断开磁吸；对 `<0.1s` 的超短字有专门的可见性与命中处理。
- **行级操作**：点击行标签或段落试听、循环当前行、任意新增行/字、拆字、删除并合并、留白删除。
- **多格式支持**：导入 LRC / ELRC / SRT / VTT / TTML / JSON / TXT；导出增强 LRC（逐字）、TTML、工程 JSON、LRC、SRT、WebVTT、纯文本。
- **AMLL 风格逐字悬浮歌词**：播放时在时间轴上方滚动显示当前行与逐字进度；可切换大播放头 / 段内扫描线。
- **罗马音**：一键显示日文假名与唯一读音汉字的罗马音，含多读音汉字的词默认不显示。
- **频谱背景与节拍网格**：Web Audio 实时频谱背景；基于能量/周期性分析的 BPM 识别与网格，可手动修正 BPM。
- **逐字节拍器**：在每个字/英文词开始时间发出节拍点击声，音量与音乐音量独立调节。
- **智能修正**：
  - 浏览器快速分析（无需后端，离线可用）；
  - 本地高精度引擎（Demucs 人声分离 + 日语 CTC + 多语种 MMS 强制对齐 + 起音/噪声证据）——所有计算都在本机完成。
- **安全可控的修正**：锁定或手动校准过的字作为锚点保持不变；修正结果先逐行预览再应用，可整体撤销。
- **本地持久化**：歌词与会话保存在 `localStorage`，音频保存在 IndexedDB，刷新页面后可恢复。

## 快速开始

### 方式一：只使用编辑器（无需安装）

直接用现代浏览器（Chrome / Edge）打开 [`index.html`](index.html)，拖入音频与歌词即可开始编辑。页面不依赖构建工具、CDN 或网络请求。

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
4. 双击 `启动高精度修正.bat`。脚本会启动本地服务并打开 `index.html`。
5. 在编辑器中点击工具栏的 **修正 → 本地高精度**。首次处理同一首歌会进行人声分离（约 10–30 秒，取决于硬件），之后复用缓存。

也可以手动启动服务：

```powershell
cd tools/hq-align
D:\path\to\python.exe -m uvicorn server:app --host 127.0.0.1 --port 8765
```

> 所有音频与歌词只在本机浏览器和 `127.0.0.1` 服务之间传输，不会上传到互联网。请勿把 8765 端口暴露到公网。

### 浏览器验收测试（可选，面向贡献者）

前端运行时不需要 Node.js；仅自动验收测试使用 Playwright：

```powershell
npm install
npx playwright install chromium
npm run test:ui
```

若本机已有 Chromium，可通过环境变量 `CHROMIUM_PATH` 指定可执行文件路径。测试会启动静态服务器（或复用已运行的 8791 服务器），共 14 项：示例载入、跳过链接与页面缩放、SVG 图标可访问名、工具提示与导出菜单键盘导航、选中/锁定撤销、帮助弹窗焦点循环、浏览器快速修正预览、320/390 窄屏无溢出、减弱动效、原生键盘激活、44px 触控目标，以及 axe-core 无障碍审计（empty/demo/inspector/help/correction/mobile）。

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
| `Ctrl + ←/→` 或 `Ctrl + ↑/↓` | 调节音量 |
| `Ctrl + Z` / `Ctrl + Y` | 撤销 / 重做 |
| `Ctrl + 滚轮` | 缩放时间轴 |

完整说明可在应用内点击右上角 `?` 查看。

## 项目结构

```text
.
├── index.html               # 单页入口，可直接 file:// 打开
├── css/style.css            # 设计令牌与全部界面样式
├── js/
│   ├── formats.js           # 多格式解析 / 导出
│   ├── romaji.js            # 日文罗马音
│   ├── beat.js              # BPM 识别
│   ├── align.js             # 浏览器端快速修正
│   ├── audio.js             # Web Audio 播放、频谱、节拍器
│   ├── timeline.js          # 时间轴渲染与拖拽交互
│   ├── ui.js                # 自定义 tooltip、滑块填充等轻量界面基础件
│   └── app.js               # 状态、历史、持久化与界面逻辑
├── tools/hq-align/
│   ├── server.py            # FastAPI 本地桥接服务
│   ├── engine.py            # 高精度对齐引擎
│   └── requirements.txt     # Python 依赖
├── docs/
│   ├── ARCHITECTURE.md      # 前端架构与数据模型
│   ├── HQ_ALIGN.md          # 高精度对齐原理、接口与测试
│   └── UI_SKILLS.md         # 设计 skill 审阅记录与落地/取舍
├── DESIGN.md                # 设计系统契约（改界面前先读）
├── NOTICE.md                # 第三方图标许可（Lucide）
├── tests/
│   ├── smoke.spec.js        # Playwright 浏览器验收测试
│   └── accessibility.spec.js# axe-core 可访问性审计
├── playwright.config.js
├── package.json             # 仅测试工具链；前端运行时无 npm 依赖
├── .github/workflows/ci.yml # 语法检查 + Playwright/axe 验收
├── AGENTS.md                # 面向 AI 编码代理的仓库指南
├── CLAUDE.md                # Claude Code 入口（引用 AGENTS.md）
├── CONTRIBUTING.md
├── SECURITY.md
├── CHANGELOG.md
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

[MIT](LICENSE)
