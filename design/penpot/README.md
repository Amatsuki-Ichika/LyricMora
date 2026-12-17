# Penpot 原型与设计令牌

本目录是用 [Penpot 官方库 `@penpot/library`](https://www.npmjs.com/package/@penpot/library) 以代码生成、可直接导入 Penpot 的原型文件与设计令牌：

| 文件 | 说明 |
| --- | --- |
| `lyricflow-prototype.penpot` | 多页面 Penpot 原型文件，可直接在 Penpot 中导入/打开 |
| `lyricflow.tokens.json` | DTCG 格式设计令牌（`Mono` 与 `Signal Desk` 两套主题 + `$themes`），可用于 Penpot Design Tokens 导入或代码生成 |
| `build.mjs` | 生成脚本（`npm run design:penpot`） |
| `../../design/screens/` | 对应的浏览器纯灰度截图与黑白主色定稿截图 |

## 原型页面

1. **01 灰度原型 Mono**：纯灰度阶段，只用明度与 1px 结构线检查信息层级、密度与焦点。
   - Empty State · 1440×900
   - Editor with 3-line HUD · 1440×900
   - Editor + Inspector · 1440×900（含字序拖拽列表）
   - Correction Preview · 1440×900（逐行勾选）
   - Correction Preview · 位移分布 · 1440×900（Recharts 位移柱状图）
   - Mobile Editor · 390×844（三行 HUD 高 114px）
2. **02 定稿配色 Signal Desk**：同一组画板套用最终配色——以中性黑白灰为主色，纸白作主强调，琥珀/珊瑚红/钢蓝只用于少量状态强调（不使用绿色）。
3. **03 设计令牌 Tokens**：颜色、字体、间距、圆角、动效与实现映射表。

文件中同时写入了设计令牌库（`addTokensLib`）与颜色资产（`addLibraryColor`），两种主题可在 Penpot 的 Tokens 面板中切换。

## 导入到 Penpot

1. 打开 [Penpot](https://penpot.app)（云端或自建实例）。
2. 在文件列表选择 **Open / Import file**，选中 `lyricflow-prototype.penpot`。
3. 需要单独导入令牌时，在 Design Tokens 面板导入 `lyricflow.tokens.json`，并在主题中选择 `Signal Desk` 或 `灰度先行 Mono`。
4. 原型中的字体使用 `Noto Sans`；如果本机 Penpot 缺少该字体，Penpot 会提示替换，中文字符可替换为本机中文字体。

## 重新生成

```powershell
npm run design:penpot
npm run build; npm run design:screens   # 可选：重新生成灰度/彩色浏览器截图与 preview.png
```

脚本不联网、不需要 Docker 或 Penpot 账号；所有画板、标注与令牌都在 `build.mjs` 中定义，令牌色值与 `src/styles/tokens.css` 保持一致。修改设计令牌或布局后请同步更新脚本并重新生成。
