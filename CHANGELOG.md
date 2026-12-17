# 更新日志

本项目的显著变更都记录在此文件。格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

## [Unreleased]

### Changed

- **按四个设计 skill 审阅结果重做前端（Signal Desk / Operate 模式）**：深石油青中性面 + 纸白正文 + 信号青 `#2ec4b6` + 琥珀 `#f2a65a`；移除上一版的紫蓝强调色、展示字体 Bahnschrift、径向光晕、装饰性玻璃模糊、发光描边与过冲弹簧曲线。
- 统一系统 UI 无衬线字体承担全部界面角色；等宽字体仅用于时间码/标尺/测量值并启用 `tabular-nums`。
- 全部字符型按钮图标替换为 Lucide 内联 SVG（新增 `NOTICE.md` 许可声明）；动态弹窗关闭按钮同步替换。
- 空状态按 onboarding 五要素重构：价值说明、格式清单、主次操作、视觉锚点与“查看快捷键与操作说明”入口。
- 动效规范化：按钮按下 `scale(.97)` 120ms；tooltip 125ms 且首个延迟 380ms、相邻即显；菜单 180/120ms 按触发点缩放（键盘打开跳过动画）；弹窗 240/160ms 居中进出；Toast 260ms `ease` 右下角状态提示并在弹窗打开时避让；进度条改用 `transform: scaleX()`；hover 位移动画仅在精细指针启用；`prefers-reduced-motion` 保留颜色/透明度反馈。
- 可访问性修复：新增“跳到时间轴”skip link；移除 `maximum-scale=1` 恢复页面缩放；`h1/h2/h3` 标题层级修复；按钮 `aria-label` 包含可见文本；进度条 `role="slider"` + 数值文本；可滚动弹窗正文可聚焦；修复全局快捷键抢占按钮原生 Enter/Space 的问题；点击时间轴释放工具栏按钮焦点；`pointer: coarse` 下触控目标 ≥ 44px。
- 补充 `DESIGN.md`、`docs/UI_SKILLS.md`、`NOTICE.md`；Playwright 验收扩充到 14 项并加入 axe-core 无障碍审计（empty / demo / inspector / help / correction / mobile 零违规）。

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
