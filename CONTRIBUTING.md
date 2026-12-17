# 参与贡献

感谢你愿意改进 LyricFlow！无论是报告问题、改进对齐精度，还是优化界面与文档，都欢迎参与。

## 开始之前

1. 阅读 [`README.md`](README.md)、[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) 与 [`docs/HQ_ALIGN.md`](docs/HQ_ALIGN.md)。
2. 搜索现有 Issue，避免重复。
3. 较大的改动建议先开 Issue 讨论方案，再提交 PR。
4. 参与本项目即表示你同意遵守 [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md)。

## 开发环境

### 前端

前端零依赖、零构建。任意静态服务器即可：

```powershell
python -m http.server 8791 --bind 127.0.0.1
# 打开 http://127.0.0.1:8791
```

也可以直接双击 `index.html`。请保持这一能力，不要引入必须打包才能运行的依赖。

### 本地高精度服务（可选）

```powershell
pip install -r tools/hq-align/requirements.txt
cd tools/hq-align
python -m uvicorn server:app --host 127.0.0.1 --port 8765
```

模型权重需按 [`docs/HQ_ALIGN.md`](docs/HQ_ALIGN.md) 放到 `tools/hq-align/models/`，不随仓库分发。

### 浏览器验收测试（可选）

需要 Node.js 18+ 与 Playwright Chromium：

```powershell
npm install
npx playwright install chromium   # 若本机尚无浏览器
npm run test:ui
```

## 代码约定

- **前端**：原生 JS（IIFE + `"use strict"` + `var/function`），样式令牌集中在 `css/style.css` 的 `:root`。不引入远程资源或网络请求。
- **Python**：兼容 Python 3.12；新增逻辑优先纯函数、无随机性，便于回归测试；异常在服务层统一转成 JSON 错误。
- **性能**：时间轴与播放高频路径避免布局抖动；对齐引擎注意避免重复推理（复用 `mms_c` / `ctc_c` 缓存）。
- **格式与文案**：界面与文档以中文为主；代码标识符与注释可中英混用，注释只解释非显而易见的“为什么”。

## 提交规范

- 每个 PR 聚焦单一主题，避免夹带无关重构。
- 提交信息使用 [Conventional Commits](https://www.conventionalcommits.org/zh-hans/)：
  - `feat: 新增功能`
  - `fix: 修复缺陷`
  - `docs: 文档更新`
  - `style: 仅样式/视觉调整`
  - `refactor: 不改变行为的重构`
  - `test: 测试相关`
  - `chore: 构建/依赖/杂项`
- 行为变化需同步更新 `CHANGELOG.md` 的 `[Unreleased]` 与相关文档。

## 测试清单

提交 PR 前请至少确认：

- [ ] `npm run check:js`（或逐文件 `node --check js/*.js`）无语法错误
- [ ] `python -m py_compile tools/hq-align/*.py` 通过（如改动后端）
- [ ] 在桌面与窄屏宽度下实际操作页面，控制台无报错
- [ ] 如改动界面交互：先对照 `DESIGN.md`，`npm run test:ui`（Playwright + axe-core）通过，并同步更新 `tests/` 下对应测试
- [ ] 如改动对齐引擎：重新跑回归并对齐基线，检查锚点保持与重复运行一致性
- [ ] 不提交模型权重、`.cache/`、音频、测试截图产物或 `.env`
- [ ] 隐私约束未被破坏：音频与歌词仍只在本机处理

## 报告问题

请尽量提供：

- 复现步骤与期望结果；
- 浏览器版本、操作系统；若涉及高精度修正，请附 CPU/GPU 与是否使用 CUDA；
- 可公开的示例歌词与音频片段（不得包含你无权分享的内容）；
- 控制台/服务端日志与截图。

## 安全与隐私

请勿在公开 Issue 中粘贴个人音频、私人歌词文件或本地路径中的敏感信息。安全漏洞请按 [`SECURITY.md`](SECURITY.md) 报告。
