# 前端架构与数据模型

本文档描述 LyricFlow 纯前端部分的模块边界、核心数据结构和关键交互，供贡献者快速定位代码。高精度对齐部分见 [`HQ_ALIGN.md`](HQ_ALIGN.md)。

## 1. 运行方式

- `index.html` 直接加载 `css/style.css` 与 8 个 IIFE 脚本（顺序：`formats → romaji → beat → align → audio → timeline → ui → app`）。
- 不使用 ES Module、打包器或远程资源，可直接以 `file://` 打开，也可通过 `http.server` 或本地 FastAPI 服务的静态挂载访问。
- 所有脚本通过 `window.LyricFormats`、`window.JapaneseRomaji`、`window.BeatDetect`、`window.LyricAlign`、`window.AudioEngine`、`window.Timeline`、`window.LyricUI` 等全局对象衔接。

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
          conf?: number,          // 修正置信度
          source?: string,        // 对齐来源
          locked?: boolean,       // 智能修正锚点
          manual?: boolean        // 手动校准锚点
        }
      ]
    }
  ]
}
```

- 时间是浮点秒；内部最小字时长 `MIN_DUR = 0.008s`。
- 行与行之间没有隐式间隔：上一行末字的 `end` 可以小于下一行首字的 `start`，这段差即“幽灵空白时间”；时间轴仍是一条连续轴。
- “保留字”（punctuation）按原输入相对偏移处理，不参与声学对齐主体。

## 3. 模块职责

| 模块 | 入口 | 职责 |
| --- | --- | --- |
| `js/formats.js` | `LyricFormats` | `parseFile(name, content, opts)` 自动识别并解析 LRC/ELRC/SRT/VTT/TTML/JSON/TXT；`exportProject(project, format)` 导出逐字/行级格式。负责逐字标记解析、CJK 分词拼接与格式序列化。 |
| `js/romaji.js` | `JapaneseRomaji` | 假名与唯一读音汉字的罗马音转换；多读音汉字不输出，避免误导。 |
| `js/beat.js` | `BeatDetect` | 基于能量与自相关/周期性估计 BPM，输出节拍相位。 |
| `js/align.js` | `LyricAlign` | 浏览器端快速修正：中置声道提取、人声频段谱通量、音高持续性、起音峰候选打分；三档力度（soft/normal/strong）；尊重 `locked/manual` 锚点。 |
| `js/audio.js` | `AudioEngine` | Web Audio 播放/跳转/循环、AnalyserNode 频谱数据、逐字节拍器调度；`bufferToWavFile()` 把音频转成 WAV 供本地高精度服务上传。 |
| `js/timeline.js` | `Timeline` | 两层 Canvas（`fx-canvas` 频谱、`bg-canvas` 网格/波形）与 DOM 时间轴内容（`#content` 下的字块、行标签、分隔线、引导线）。负责缩放/滚动/拖拽/磁吸/拆字/行内编辑与播放头/扫描线/高亮进度更新。 |
| `js/ui.js` | `LyricUI` | 零依赖界面基础件：将静态/动态 `title` 迁移为 `data-tip` 并补全无障碍标签；挂载单例 `.ui-tooltip` 到 `body`，按视口自动上下翻转与水平夹取；为 `input[type=range]` 写入 `--fill` 进度。 |
| `js/app.js` | 应用控制器 | 全局 `state`、撤销/重做快照栈、DOM 绑定、快捷键、检查器、弹窗（焦点循环/恢复）、导出菜单键盘导航、Toast、文件载入/拖放、会话保存/恢复、修正流程（浏览器/本地 HQ）与预览应用。 |

## 4. 时间轴与渲染

- 横向比例：像素/秒 = `state.zoom`（30–420，默认 90）。`#content` 宽度按音频/歌词总时长计算，`#scroller` 负责横向滚动。
- 字块 `.word` 绝对定位在 `#lane`；按像素宽度附加 `narrow` / `micro` / `tiny` 类，超短字仍保留可见标记与拖拽手柄。
- 拖拽边界默认“磁吸联动”：调整两个相邻字之间的分割节点；按住 `Alt` 进入独立拖动，产生或消除空白。行间分隔线 `.line-divider` 与行标签 `.line-chip` 提供点击试听/选中。
- 高频播放循环只更新 `transform`、Canvas 与 CSS 变量（如 HUD 逐字进度 `--p`），避免整树重排。
- 频谱背景由 `AudioEngine` 提供频段能量数组，`timeline.drawSpectrum()` 绘制；网格根据 BPM 与偏移绘制。

## 5. 状态、历史与持久化

- 撤销/重做：`snapshot()` 深拷贝工程状态写入 `history`，`pushHistory()` 在每次结构性编辑后截断未来分支；`applyHistory()` 恢复并重新渲染。
- 自动保存（防抖 350ms）：`localStorage["lyricflow.session.v1"]` 保存工程、缩放、音量/节拍器、频谱/网格/HUD 开关、BPM、音频名等。
- 音频 Blob：保存到 IndexedDB 数据库 `lyricflow` 的 `audio` object store，刷新后自动恢复；清空工程时一并移除。
- 页面 `beforeunload` 与 `visibilitychange(hidden)` 时会同步保存。

## 6. 智能修正流程（前端）

1. 用户点击“修正” → `openCorrectionModal(scope)` 选择范围（全曲/当前行）与引擎（本地高精度/浏览器快速）。
2. 本地高精度：`engine.bufferToWavFile()` 生成 WAV，`POST /api/align`（`multipart/form-data`：`audio` + `project` JSON）。服务返回 `{updates, repeats, stats, engine}`。
3. 浏览器快速：`LyricAlign.analyze()` 分析当前 AudioBuffer，`alignProject()` 生成相同结构的 `updates`。
4. `previewCorrection(result, opts)` 渲染逐行预览：
   - 普通行展示改动字数、最大位移、来源与置信度；
   - `repeats` 行展示整句重复展开或第二遍检测到的**单字重复展开**（`kind: "tokens"`，含 `groups`）；
   - 默认只勾选置信度较高的行。
5. `applyCorrectionPlan(result, opts)` 把选中的更新写回工程；重复行用 `rep.words` 重建该行字数组（保留原字 ID 用于匹配锚点，新增副本生成新 ID），随后 `pushHistory()`，可用 `Ctrl+Z` 整体撤销。
6. `locked` 或 `manual` 字在服务端/浏览器端都作为锚点，起点与结束时间保持原值。

## 7. 样式与设计系统

- 所有设计令牌位于 `css/style.css` 顶部 `:root`：深靛蓝基底（`--bg` / `--bg-elev` / `--panel` / `--panel-2`）、暖纸白正文（`--text` / `--muted` / `--faint`）、长春花蓝信号色（`--accent`）、琥珀播放头（`--amber`）与危险/成功语义色；圆角、阴影、`--ease-out` / `--ease-spring` / `--ease-snap` 缓动曲线与三套字体栈（`--display` Bahnschrift、`--sans` 系统界面字体、`--mono` Cascadia Mono）。
- 顶栏与时间轴工具栏使用 `.top-action-group` / `.tool-cluster` 分组控制簇；`#btn-correct` 上的 `#hq-dot` 以 `.hq-online` / `.hq-offline` 表示本地引擎连接状态。
- 断点：1180px（收紧工程区与缩放）、1000px（检查器浮层，宽度 `min(340px, 92vw)`）、820px（顶栏与工具栏仅图标）、680px（工具栏可横向滚动）、620px（播放器与空状态精简）。
- 动效：菜单 `menuIn`、弹窗 `modalIn`/`veilIn`、Toast 弹性进入与进度条 `toastProgress`、Tooltip 缩放淡入；统一在 `@media (prefers-reduced-motion: reduce)` 下关闭或缩短。
- 自定义浮层提示（`.ui-tooltip`）挂载在 `body` 下使用 `position: fixed`，由 `js/ui.js` 按目标矩形与视口尺寸计算位置；导出菜单 `aria-haspopup="menu"`、`aria-expanded` 与方向键导航由 `js/app.js` 维护；弹窗设置 `role="dialog"` / `aria-modal` / `aria-labelledby`，支持 Tab 循环与 Esc 关闭。
- 滑块的已填充轨道通过 `--fill` 百分比渐变实现，由 `LyricUI.paintRange` 在状态更新时刷新；带状态切换的按钮同步维护 `aria-pressed`。

## 8. 自动化验收

`tests/smoke.spec.js` 使用 Playwright（Chromium headless）在真实浏览器中验证：示例工程载入、自定义 tooltip、导出菜单键盘导航且不触发全局快捷键、选中字/检查器/锁定撤销、帮助弹窗焦点循环与焦点恢复、浏览器快速修正预览、390px 窄屏工具栏不溢出、状态切换后 tooltip 与滑块填充正常。`playwright.config.js` 会自动启动 `python -m http.server 8791`（或复用已运行实例），并收集 `pageerror` 作为失败条件。

## 9. 扩展建议

- 新格式：在 `formats.js` 增加解析器并接入 `detectFormat` / `parseFile` / `exportProject`，同时更新 `README.md` 与测试。
- 新编辑器操作：优先复用 `pushHistory()` + `renderAll()` 模式，确保撤销栈与持久化一致。
- 新视觉组件：继续使用 CSS 变量，不引入运行时依赖；确需第三方库时先确认它可本地打包且不破坏 `file://` 直接打开。
