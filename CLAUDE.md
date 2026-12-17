# CLAUDE.md

@AGENTS.md

## Claude Code 补充说明

- 本仓库的通用代理规则、约束、命令、前端规范与完成定义都在 `AGENTS.md`，请以其为准。
- 改动界面前先读 `DESIGN.md`（设计契约）与 `docs/UI_SKILLS.md`（设计 skill 与四步工具栈的落地与取舍）；前端采用 React + Vite + Tailwind CSS v4 + shadcn/ui 风格组件（Radix）+ Lucide，构建为单文件离线 `dist/index.html`，旧引擎模块保留在 `js/`。
- 涉及浏览器验证时，可用 Playwright（`tests/`）或内置浏览器工具实际打开 `npm run dev` 或 `dist/index.html` 检查，不要仅凭静态代码判断界面完成。
- 设计系统以黑白为主色、其他颜色只作强调：`src/styles/tokens.css` 同时维护 `[data-theme="mono"]` 纯灰度令牌与 `:root` 黑白主色 + 琥珀/珊瑚红/钢蓝强调色（不使用绿色）；三行歌词预览必须保持在工具栏与时间轴之间，不遮挡其他元素。
- 用户偏好中文交流；文档与界面文案以中文为主。
