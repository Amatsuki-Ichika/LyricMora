# CLAUDE.md

@AGENTS.md

## Claude Code notes

- The repository-wide agent rules, constraints, commands, frontend conventions and definition of done live in `AGENTS.md`; follow it as the source of truth.
- Read `DESIGN.md` (design contract) and `docs/UI_SKILLS.md` (design skills and four-step tooling decisions) before changing the UI. The frontend uses React + Vite + Tailwind CSS v4 + shadcn/ui-style components (Radix) + Lucide and builds to the single offline file `dist/index.html`; the legacy engine modules stay in `js/`.
- For browser verification, use Playwright (`tests/`), the built-in browser tools, or open `npm run dev` / `dist/index.html` in a real browser; do not judge UI completion from static code alone.
- The design system follows chris-skills `de-ai-ui`: neutral charcoal grayscale + a single cobalt accent (≤5% area) + low-saturation amber/dusty-rose/sage states; `src/styles/tokens.css` maintains both `[data-theme="mono"]` grayscale validation tokens and the final `:root` values. The three-line lyric preview must stay between the toolbar and timeline and never cover other elements. See `DESIGN.md` and `docs/UI_SKILLS.md` for details.
- Documentation is English-first; the interface is bilingual English / Simplified Chinese; the Chinese README (`README.zh-CN.md`) is an additional translation of the English primary README. Keep `src/lib/i18n.ts` complete for both languages.
- Prefer concise, factual English for docs and code identifiers; the user may communicate in Chinese and may ask for Chinese explanations.
