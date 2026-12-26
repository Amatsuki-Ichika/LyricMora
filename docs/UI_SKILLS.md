# Frontend Design Skills and Four-Step Tool Stack Record

This document records six rounds of work:

1. **Round 1**: read the original instructions of UI UX Pro Max, Taste Skill, Emil Kowalski Skills and Impeccable one by one, then rebuilt the interface in the Signal Desk direction using their rules.
2. **Round 2**: implemented the full requested “four-step tool stack” — design skills → Penpot / shadcn/ui + Tailwind + Radix + Lucide → Motion / Magic UI / Floating UI / Sonner / dnd-kit / Recharts → Storybook + Playwright; also reduced the lyric preview to three lines that never cover other elements.
3. **Round 3**: revised palette interpretation per feedback — the page became primarily monochrome, with color used only as accents and green/cyan removed; fixed the wide-screen romaji button text overflow; fixed horizontal-scroll jank during playback (palette caching, HUD/Player writing DOM via store subscriptions, hover transitions disabled while scrolling, single-path waveform fill).
4. **Round 4**: renamed the project to **LyricMora**; right-aligned the top-bar actions (Audio → Help); fixed pointer-focused buttons/sliders swallowing global shortcuts; changed the inspector into an overlay drawer on the right of the timeline region so opening/closing no longer changes main page geometry.
5. **Round 5**: first tried a deep-blue multi-accent palette, then rolled it back per feedback and re-optimized with the [`tinydesign-wq/chris-skills`](https://github.com/tinydesign-wq/chris-skills) `de-ai-ui` workflow — neutral charcoal surfaces + a single cobalt accent (≤5% area) + low-saturation amber/dusty-rose/sage semantic colors; unified 8px spacing grid, removed colored tiers and redundant borders, Lucide 1.5px icons, refined charts, modern sans-serif stack and `tabular-nums`, purified copy.
6. **Round 6 (current)**: added full English / Simplified Chinese interface localization with a top-bar language switch; made all documentation English-first with an additional Chinese README and English technical terms preserved in the Chinese README; removed the spectrum background and the big-playhead toggle (playhead always on); removed the browser quick aligner so smart correction uses only local high accuracy; relaxed responsive label breakpoints; added `for-the-badge` badges to the README; trimmed the release notes to avoid repeating the README.

## 1. Sources read (2026-12-17, shallow-cloned official repositories)

| Skill | Repository (main) | Core files read |
| --- | --- | --- |
| UI UX Pro Max | `nextlevelbuilder/ui-ux-pro-max-skill` | `.claude/skills/ui-ux-pro-max/SKILL.md`, `references/pro-rules.md`, `references/quick-reference.md`; ran `scripts/search.py` for design system, style, product, color and UX queries |
| Taste Skill (`design-taste-frontend` 2.5.1) | `Leonxlnx/taste-skill` | `skills/taste-skill/SKILL.md`, `references/system.md`, `references/motion.md`, `references/copy-tells.md` |
| Emil Kowalski Skills | `emilkowalski/skills` | `README.md`, `skills/emil-design-eng/SKILL.md`, `skills/animate/SKILL.md` + `RECIPES.md`, `skills/review-animations/SKILL.md` + `STANDARDS.md`, `skills/find-animation-opportunities/SKILL.md`, `skills/gestures/SKILL.md`, `skills/animation-performance/SKILL.md`, `skills/pick-ui-library/SKILL.md`, `skills/ask-sonner/SKILL.md`, `skills/learn-taste/SKILL.md` |
| Impeccable (4.13.16) | `pbakaus/impeccable` | `.claude/skills/impeccable/SKILL.md`, `skill/reference/craft-floor.md`, `new-work.md`, `operate.md`, `mode-operate.md`, `critique.md`, `critique-rubric.md`, `layout.md`, `typeset.md`, `animate.md`, `onboard.md`, `adapt.md`, `polish.md`, `distill.md` |

The Impeccable CLI (`impeccable context` / `detect` / `shot`) was not installed in this environment; following its `SKILL.md` fallback clause, project code and `craft-floor.md` were read directly, Playwright screenshots and axe-core audits replaced the CLI checks, and conclusions were written to [`DESIGN.md`](../DESIGN.md).

## 2. Key query results (UI UX Pro Max)

`search.py "productivity audio editor tool lyrics timing studio" --design-system --density 8 --motion 5 --variance 5` returned:

- Pattern: **App Shell** (toolbar actions, high information density, keyboard navigation, no marketing hero).
- Style: **Flat Design** (clear 1px boundaries, high-contrast neutral surfaces, restrained shadows and motion).
- Color: the query first suggested teal focus + action orange; round 2 built a petrol-teal base + cyan signals from it, round 3 moved to monochrome with accents, and round 5 rolled back over-coloring and converged on **neutral charcoal + a single cobalt accent** (≤5% area) + low-saturation amber/dusty-rose/sage status colors per chris-skills / de-ai-ui.
- Anti-patterns: complex onboarding, slow performance; Pre-Delivery Checklist: SVG icons, visible focus, contrast, reduced-motion, 375/768/1024/1440 adaptation, clickable cursors.
- `--domain style "dark professional creative tool"` matched **Adobe Spectrum**, supporting the “professional tool, not showcase page” direction.

## 3. Applying each skill

### 1. UI UX Pro Max

- Adopted App Shell + Flat Design: top bar / toolbar / three-line lyric preview / timeline / inspector / player structure; removed decorative glow, gradients and glass.
- Semantic tokens + contrast: tokens live in `src/styles/tokens.css` and map to utilities via Tailwind v4 `@theme inline` in `src/styles/app.css`; body and muted text are both ≥ 4.5:1.
- Priority rules: visible focus ring (2px), accessible names on icon buttons, native control semantics, Lucide SVG icons, button press feedback, hover transitions, `prefers-reduced-motion`, no horizontal page overflow on mobile.
- Key fixes: keep page zoom (no `maximum-scale`); scrollable dialog bodies and word-order list are focusable; progress is `role="slider"`; every button has an accessible name.
- Addition: **grayscale before color** — `[data-theme="mono"]` validates hierarchy in grayscale, then final `:root` uses neutral charcoal + a single cobalt accent + low-saturation semantic colors; cobalt only handles primary actions/selection/focus/progress/current lyric at ≤5% area, while the rest builds hierarchy through neutral steps and spacing.

### 2. Taste Skill (`design-taste-frontend` 2.5.1)

Aimed mainly at marketing sites; only rules shared with tool products were adopted — no hero/photo/section/footer copying:

- One system: one font family, one radius system, one vocabulary of buttons/controls/overlays.
- No purple/lavender accents, gradient text, decorative radial gradients/glass blur/single-side color bars/top gradient hairlines; flat surfaces, 1px structure lines, offset soft shadows on overlays.
- 120ms `scale(.97)` press feedback, no bounce/overshoot, hover only on fine pointers, exits faster than entrances, reduced motion keeps opacity/color feedback.
- Copy: no AI clichés/exclamation marks/empty promises; the empty state states “what appears, why it helps, how to start, where the operation guide is”.
- Browser acceptance at 1440 / 1024 / 390 / 320 with real rendering and screenshots.

### 3. Emil Kowalski Skills

**Implemented**

- Curves and durations: `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`, `--ease-in-out`, `--ease-drawer`; press 120ms; tooltip 125ms; menu 180/120ms; inspector 180/120ms; dialog 240/160ms; toast 260ms; HUD 180ms.
- Press `scale(0.97)`; no `scale(0)` entrance; dialogs centered; menus/tooltips use the trigger point as `transform-origin`.
- **Tooltip**: Radix Tooltip Provider (`delayDuration=380`, `skipDelayDuration=450`, `disableHoverableContent`) gives first delay 380ms (`data-state="delayed-open"`), instant hand-off within 450ms (`data-state="instant-open"`, `animate-none`), immediate close on leave.
- **Export menu**: Floating UI handles positioning and collision (`offset` + `flip` + `shift` + `size`), Motion handles origin-aware enter/exit; keyboard open (`data-instant="true"`) skips animation and focuses the first item.
- **Toasts**: `ask-sonner` principles with the ready-made component — Sonner provides status icons, same-axis enter/exit, `visibleToasts=1`, and moving to the top-right while dialogs are open.
- **Performance**: progress bars / HUD progress / playback progress use `transform: scaleX()` or `translateX(cqw)`; playhead updates write DOM through `store.subscribe` without React per-frame rendering; word hover transitions are disabled while scrolling; Canvas caches the palette and draws the waveform in one path; hover translate only on `(hover: hover) and (pointer: fine)`; focus rings are not transitioned.
- **Drag**: the continuous timeline keeps 1:1 native pointer + rAF (snapped nodes/gap delete/inline resize) without springs; the inspector word-order list uses dnd-kit.
- **`pick-ui-library`**: the user explicitly asked to adopt the full four-step stack, replacing the round-1 conclusion of not introducing React libraries; the continuous timeline engine stays native (“good enough and maintainable”) while the UI around it uses React and the libraries above.

### 4. Impeccable

- Mode classified as **Operate**: familiar structure, restrained palette, stable density; no display fonts, no mono as “technical” decoration (only timecodes/measurements).
- `craft-floor.md`: contrast, offset soft shadows, spacing rhythm, real states, browser surfaces (selection, scrollbars, focus ring, `tabular-nums`) handled through tokens.
- Rejection list: no gradient text, decorative glass, zero-offset glow, single-side color bar, Unicode/emoji icons, `scale(0)`, system display fonts or per-section fade-in.
- `onboard.md`: empty state rewritten around the five elements, including “Load demo” and “View keyboard shortcuts & help”.
- `adapt.md`: no horizontal overflow at 390/320; 44px touch targets; `viewport-fit=cover`; preserve page zoom.
- `critique-rubric.md`: keyboard reachable, focus never obscured, undo/preview protection, visible states, recovery paths on errors; axe-core audits are codified in `tests/accessibility.spec.js`.
- `DESIGN.md` was written as the persistent design contract and `AGENTS.md` / `CLAUDE.md` require reading it before UI changes.

## 4. Four-step tool stack details

### Step 1 · Aesthetic and motion skill packs

See above for reading and applying UI UX Pro Max, Taste Skill, Emil Kowalski Skills and Impeccable. Color runs in two stages: grayscale validation (`[data-theme="mono"]` + Penpot Mono page + `design/screens/desktop-mono.png`), then the Signal Desk final pass (`:root` neutral charcoal + single cobalt + low-saturation status colors + Penpot final page + `desktop-color.png`). Round 5 rolled back over-coloring and re-converged palette, spacing, icons, charts, fonts and copy with the four-step `de-ai-ui` workflow from [chris-skills](https://github.com/tinydesign-wq/chris-skills).

### Step 2 · High-fit primary foundation

| Tool | How it is used |
| --- | --- |
| **Penpot** | No Penpot service/account or Docker was available, so the official **`@penpot/library`** generates a genuinely importable `.penpot` file in code (3 pages, 13 boards, token library and color assets): `design/penpot/lyricmora-prototype.penpot`, plus DTCG tokens `lyricmora.tokens.json`; the build script is `design/penpot/build.mjs` (`npm run design:penpot`). The archive structure was checked locally (3 pages, 12 prototype boards + 1 token board, token sets) but not opened manually in a live Penpot instance; follow `design/penpot/README.md` to import. |
| **shadcn/ui** | Uses shadcn's “copy source into the project” approach: 13 components in `src/components/ui/` follow `cva` + `cn()` + `data-slot` and are adapted to tokens; `components.json` records aliases, style and the Tailwind v4 CSS entry; `src/lib/utils.ts` provides `cn`. |
| **Tailwind CSS v4** | `@tailwindcss/vite`; `src/styles/app.css` imports `tailwindcss` and maps semantic tokens to utilities with `@theme inline`; utilities coexist with a small amount of component CSS (`.modal`, `.lf-slider-*`, `.hud-word-active`, etc.). |
| **Radix UI** | Used through the shadcn-style components: Dialog, AlertDialog, Tooltip, Slider, RadioGroup, Checkbox, Tabs, Toggle, Label, Separator, Slot. |
| **Lucide** | `lucide-react` replaced hand-copied SVG paths; all UI icons come from Lucide (`aria-hidden`), license in `NOTICE.md`. |

### Step 3 · Micro-interactions and high-frequency controls

| Tool | How it is used |
| --- | --- |
| **Motion** | Inspector enter/exit (`motion.aside`), HUD line switching (`AnimatePresence mode="popLayout"`), export menu (`motion.div` + origin), empty-state BlurFade, NumberTicker spring; all respect `useReducedMotion()`. |
| **Magic UI** | Three components copied and adapted into `src/components/magicui/`: `NumberTicker` (top-bar line/word counts and correction stats, React-state driven and final value under reduced motion), `BlurFade` (empty-state entrance, opacity only under reduced motion), `BorderBeam` (subtle empty-state card beam, not rendered under reduced motion). No Meteors, gradient text or glow cards — conflicting with Operate tools and Taste/Impeccable restraint. |
| **Floating UI** | `ExportMenu` uses `useFloating` + `offset(8)` + `flip` + `shift({padding:8})` + `size` (clamping `maxHeight/maxWidth` for small viewports); keyboard menu navigation (↑/↓/Home/End/Esc/Tab), closes on outside click/scroll/resize. |
| **Sonner** | Global `AppToaster` replaces the custom toast; custom icons, tokenized styles, `visibleToasts=1`; moves from bottom-right to top-right while dialogs/clear confirm are open. |
| **dnd-kit** | `SortableWordOrder` (`DndContext` + `SortableContext` + `PointerSensor`/`KeyboardSensor` + `sortableKeyboardCoordinates`) powers the inspector word-order list: drag or keyboard (Space to pick up, arrows to move, Space to drop) reorders words, reassigns timing slots and records manual calibration/undo entries. |
| **Recharts** | `CorrectionShiftChart` draws the per-line max start shift bar chart in the “Shift distribution” tab of the correction preview: 300ms reference line, regular bars cobalt, repeat rows neutral gray, >300ms bars low-saturation amber; thin bars `maxBarSize=20`, 4px top radius, faint grid and cobalt 14% hover fill, custom tooltip, `isAnimationActive` respecting reduced motion; chart hidden from screen readers with an `sr-only` data list. |

### Step 4 · Preview and automated acceptance

- **Storybook 11** (`@storybook/react-vite`): `.storybook/main.ts`, `.storybook/preview.tsx`; global `Theme` toolbar switches between Color (neutral + cobalt) and Mono (grayscale); stories cover Foundations (grayscale → neutral + cobalt), LyricsHud (playing / start / end / Japanese romaji, adjustable playhead), EmptyState, Controls (buttons/toggles/tooltips/export menu), SortableWordOrder (interactive reorder), CorrectionShiftChart (normal and repeat-only), PreviewDialog (correction preview). `npm run build-storybook` passes.
- **Playwright 1.66 + axe-core**: `tests/smoke.spec.js`, `tests/accessibility.spec.js`, `tests/build.spec.js`; `npm run test:ui` runs the single-file build first and then all tests (see acceptance below).

### Three-line lyric preview (HUD) and non-overlap

- HUD rendering was removed from `js/timeline.js` and rebuilt as the React component `src/components/LyricsHud.tsx` placed between the toolbar and timeline in `#stage` as a **normal flow region**.
- Fixed three lines: previous / current / next (`data-slot="hud-prev|hud-current|hud-next"`, container `data-line-count="3"`); the current line lights up per word with `--p` + `background-clip: text`, supports romaji ruby; the footer holds the line label, `scaleX` progress and percentage.
- Fixed heights: desktop 126px (28+40+28 + 28 footer + 2 border), mobile 114px (24+36+24+28+2); previous/next lines are single-line ellipsis; before the first line the first line is shown as current with an empty previous slot, and after the last line the next slot is empty.
- When hidden it is removed from the DOM and the timeline moves directly under the toolbar; the inspector is an overlay drawer on the right of the timeline, opening/closing does not change HUD or stage geometry (no shift) and never overlaps the HUD.
- Playwright uses `getBoundingClientRect` on desktop, inspector-open and mobile states to assert the HUD does not overlap toolbar/timeline/inspector/player/top bar, that opening the inspector does not change main page geometry, and that the three-line text is correct after switching lines.

## 5. Deliberate restraint or non-adoption

- **Showy Magic UI components** (Meteors, Aurora, gradient text, glow cards, etc.) are not used: they conflict with Operate tools, Taste's anti-template rules and Impeccable's craft floor; only NumberTicker / BlurFade / BorderBeam that preserve hierarchy and readability are used.
- **Live Penpot editing**: no Penpot service could run in this environment; the deliverable is an official-library-generated importable prototype and tokens, and it is recorded honestly that it was not opened in a live instance.
- **Storybook does not test the full app controller**: component stories focus on presentational or interactive local state; full workflows are verified by Playwright on the real page.
- **Continuous timeline drag stays native**: `js/timeline.js` snapping, ghost gaps, inline editing and micro-word gestures are too specific for a React drag library; dnd-kit is used for the inspector word-order list, not to replace the timeline.
- **High-frequency playhead/canvas stay out of React re-renders**: playback ticks call native `timeline.updatePlayhead()`; the HUD only re-renders when the current line changes, while per-word progress/progress percentages and player timecode/progress/ARIA values write DOM directly via `store.subscribe`. While horizontally scrolling `#timeline.is-scrolling` disables word hover transitions; Canvas uses a cached CSS-token palette and draws the waveform in a single fill path.
- **Round-1 conclusions were superseded**: the round-1 notes of “do not migrate to React/Tailwind/shadcn/Penpot/Storybook, do not introduce Motion/Floating UI/Sonner/dnd-kit/Recharts” were trade-offs under the constraints at that time; after the user explicitly requested the full four-step stack, it was implemented as recorded here.

## 6. Acceptance

- `npm run typecheck`, `npm run check:js`, `npm run build` (single-file `dist/index.html`) pass.
- `npm run build-storybook` passes (Storybook 11 static build).
- `npm run design:penpot` generates `lyricmora-prototype.penpot` (3 pages / 12 prototype boards + token board) and `lyricmora.tokens.json`.
- `npm run test:ui`: 28 Playwright tests pass (UI/interaction + 2 axe-core audits + 1 `file://` single-file build check); axe covers empty / demo / inspector / sortable / help / correction / preview (with chart) / mobile-empty / mobile-demo with zero violations. Round 3 added wide-toolbar button containment and live playback DOM update regressions; round 4 added right-aligned top bar, pointer focus not swallowing shortcuts, and inspector overlay not changing page geometry; round 6 added English UI switching / default and simplified the removed-feature assertions.
- Opening `file://dist/index.html` directly passes (background `rgb(11, 11, 12)`, 40-word demo, three-line HUD visible, no external requests).
- Design screenshots: `design/screens/desktop-mono.png` (grayscale validation) and `design/screens/desktop-color.png` (neutral charcoal + cobalt final).

### Round 3 addendum (palette / buttons / performance)

- Palette: `tokens.css`, Penpot `COLOR`, Storybook Foundations and `index.html` favicon/theme-color were synced to a neutral monochrome base + paper-white accent + amber/coral red/steel-blue status accents with all green/cyan removed; `[data-theme="mono"]` remained the grayscale validation theme.
- Toolbar: `btn-romaji` stopped using the fixed 28px `icon-sm` and became auto-width; toolbar text breakpoints adjusted to `min-[1520px]` and the hint to `min-[1760px]` so the wide-screen romaji label stays complete, does not overlap neighbors and does not push the toolbar out of the viewport. (Round 6 lowered these breakpoints again: labels at `min-[900px]`, zoom caption at `min-[1080px]`, zoom controls from `md`.)
- Scroll performance: `js/timeline.js` caches the palette by `data-theme` and fills the waveform in one path; `LyricsHud` / `Player` no longer re-render per frame; hover transitions are disabled during `#timeline.is-scrolling`.

### Round 5 addendum (rollback and chris-skills / de-ai-ui re-optimization)

**Source**: [`tinydesign-wq/chris-skills`](https://github.com/tinydesign-wq/chris-skills) → `SKILL.md` (de-AI UI optimization workflow) with `references/design-tokens.md`, `icons-and-charts.md`, `copy-purification.md`. Per the skill, an audit checklist came first, then a one-pass refactor in four steps: 01 unified spacing → 02 visual de-noising → 03 icons and charts → 04 typography and copy, followed by self-check.

**AI-flavor audit (before refactor)**

1. **Palette swinging between extremes**: paper-white accent felt too plain; the temporary deep-blue multi-accent version brought colored control clusters, colored gradients and multiple competing accents, violating “neutral base + one accent ≤5% area”.
2. **Heavy borders**: toolbar clusters, HUD, empty-state card and inputs relied heavily on 1px borders, creating a “border cage” instead of hierarchy from neutral surface steps and spacing.
3. **Inconsistent spacing**: non-8px rhythm like `sm:px-3.5`, `sm:p-7`, `py-3.5`, `gap-2.5 / 3.5` mixed together with misaligned edges.
4. **Icon stroke and color disorder**: Lucide default 2px mixed with 2.2px brand paths, lacking the discipline of “neutral gray by default, accent only when active”.
5. **Rough charts**: bar radius only 3px, no max bar width, heavy grid lines, unclear hierarchy between regular/repeat/over-threshold bars.
6. **Fonts and numbers**: font stack started with system default `Segoe UI`, lacking modern sans-serif priorities; some statistic numbers lacked tabular figures.
7. **Weak accent discipline**: accent and semantic usage areas lacked explicit limits, easily sliding back into multicolor competition.

**Four-step implementation**

- **01 Unified spacing and grid**: tightened spacing to the 8px base — top bar `px-4`; toolbar `px-2 sm:px-4`, `gap-1 sm:gap-2`; empty-state card `p-5 sm:p-6`, format pills `px-3 py-1`; inspector sections `px-4 py-4`, fields `mb-2`; player `gap-2 sm:gap-3`, `px-3 sm:px-4`; chart card `p-4`; radius ladder 6/8/12, cards ≤12px.
- **02 Visual de-noising and single accent**: surfaces returned to a color-cast-free neutral charcoal ramp (`#0b0b0c` / `#111112` / `#0e0e0f` / `#171719` / `#222225`), structure lines became neutral white 7% / 12% / 20%; the only accent cobalt `#5b8cff` is used for primary buttons, active/selected, focus rings, progress bars, current lyric and brand mark (≤5% area); status colors desaturated to amber `#d4a15f`, dusty rose `#d9828c`, sage `#7fb8a3`; colored control clusters, colored chrome gradients and colored card borders removed; timeline words, waveform and grid return to neutral gray with cobalt only on selection/playing row/bar lines and beat accents; sung HUD words light up cobalt via `--p` clipping.
- **03 Icons and charts**: global `.lucide { stroke-width: 1.5 }`; icons follow neutral text color by default and accent only when active, 0 emoji; `CorrectionShiftChart` refined to `maxBarSize=20`, 4px top radius, very faint grid (60% opacity), cobalt 14% hover fill, regular bars cobalt, repeat rows neutral gray, >300ms low-saturation amber, tooltip numbers `tabular-nums`.
- **04 Typography and copy**: local sans stack upgraded to `Inter / Plus Jakarta Sans / Geist / MiSans / HarmonyOS Sans SC / PingFang SC / Noto Sans SC / Segoe UI / Microsoft YaHei` fallback chain (no remote fonts), mono stack gains `JetBrains Mono / Geist Mono`; `.font-mono` and all time, count, ratio and table numbers enable `font-variant-numeric: tabular-nums lining-nums`; full copy scan: no decorative emoji, no exclamation marks, no AI marketing clichés, keeping concise factual business copy.

**Synced assets**: `src/styles/tokens.css`, `src/styles/app.css`, `src/styles/timeline.css`, `js/timeline.js`, `src/components/Topbar.tsx`, `TimelineToolbar.tsx`, `EmptyState.tsx`, `Inspector.tsx`, `Player.tsx`, `CorrectionShiftChart.tsx`, `src/stories/Foundations.stories.tsx`, `design/penpot/build.mjs` and regenerated `.penpot` / `lyricmora.tokens.json`, `index.html` favicon, `design/screens/*.png` / `preview.png`, plus `DESIGN.md`, `AGENTS.md`, `CLAUDE.md`, `README.md`, `CONTRIBUTING.md`, `docs/ARCHITECTURE.md`, `design/penpot/README.md` and `CHANGELOG.md`.

### Round 6 addendum (bilingual UI, English-primary docs, feature cleanup)

- **Bilingual UI**: `src/lib/i18n.ts` holds the English source keys plus the `zh` dictionary; `useT()` subscribes to `state.locale`; the controller uses `tr()`; legacy JS modules use the `window.LyricMoraI18n` bridge (`tr()`), and the desktop main process receives `desktop:locale` through the preload bridge. First launch follows the browser language; the top-bar language button switches at runtime and persists in `localStorage`.
- **English-primary documentation**: README.md, CONTRIBUTING/SECURITY/SUPPORT/CODE_OF_CONDUCT, DESIGN.md, AGENTS.md, CLAUDE.md, docs/*, desktop/README.md, design/penpot/README.md, issue/PR templates, RELEASE_NOTES.md and CHANGELOG are English; `README.zh-CN.md` is the additional Chinese README and keeps proper nouns such as `Design`, `Architecture`, `HQ Align`, `UI Skills`, `Release`, `Contributing`, `Changelog`, `Preview`, `Anchor`, `Inspector`, `Ghost Gap`, `Romaji` and `MAE` in English.
- **Feature cleanup**: removed the browser quick aligner (`js/align.js`) and correction-engine/strength selectors; smart correction is local high accuracy only and the dialog reports connection status with a re-check button. Removed the spectrum background feature and all its rendering/state. Removed the big-playhead toggle; the playhead is always on.
- **Responsive labels**: toolbar button text shows from 900px instead of 1520px; zoom controls show from 768px; top-bar Audio/Lyrics text shows from 640px.
- **README badges**: short README with a centered header (icon, title, language switch below the title, tagline, screenshot); information-only badges stay small flat-square in standard shields colors (gray label + conventional color), while the two clickable download buttons are for-the-badge in same-hue two-tone pairs (Windows blue, offline web violet); trim the release notes to highlight only changes not repeated from the README.
