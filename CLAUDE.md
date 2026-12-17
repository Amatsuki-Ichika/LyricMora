# CLAUDE.md

@AGENTS.md

## Claude Code 补充说明

- 本仓库的通用代理规则、约束、命令、前端规范与完成定义都在 `AGENTS.md`，请以其为准。
- 改动界面前先读 `DESIGN.md`（设计契约）与 `docs/UI_SKILLS.md`（UI UX Pro Max / Taste / Emil Kowalski / Impeccable 的落地与取舍）；实现必须保持原生 CSS/JS 与零构建约束。
- 涉及浏览器验证时，可用 Playwright 脚本（`tests/`）或内置浏览器工具实际打开 `index.html` 检查，不要仅凭静态代码判断界面完成。
- 用户偏好中文交流；文档与界面文案以中文为主。
