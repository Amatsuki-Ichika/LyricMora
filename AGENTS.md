# AGENTS.md

This file is the repository working guide for AI coding agents (Claude Code, Codex, Cursor, etc.). Read it completely before making changes, then read [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) and [`docs/HQ_ALIGN.md`](docs/HQ_ALIGN.md) as needed.

## Project in one sentence

LyricMora is a per-word lyric timing editor: the frontend uses **React 19 + Vite 8 + Tailwind CSS v4 + shadcn/ui-style components (Radix UI) + Lucide** and builds to a **single `dist/index.html`** (opens directly from `file://`, fully offline); the continuous timeline, audio and format engines remain zero-dependency modules in `js/`. The local Python service in `tools/hq-align` provides vocal separation and multilingual acoustic per-word alignment.

**Read [`DESIGN.md`](DESIGN.md) before changing any UI.** Design decisions come from reading UI UX Pro Max, Taste Skill, Emil Kowalski Skills and Impeccable, plus implementation notes for Penpot / shadcn / Motion / Magic UI / Floating UI / Sonner / dnd-kit / Recharts / Storybook; see [`docs/UI_SKILLS.md`](docs/UI_SKILLS.md) and [`design/penpot/README.md`](design/penpot/README.md).

## Non-negotiable constraints

1. **Offline and single-file**: `npm run build` must emit `dist/index.html` with all scripts and styles inlined (`vite-plugin-singlefile`), runnable directly from `file://`. Do not add remote CDNs, remote fonts, remote images or runtime network resources; `npm run build:web` is only a fallback multi-file static build.
2. **Audio and lyrics stay local**: never send audio, lyrics or user data to any external service. The local service listens on `127.0.0.1` only. Do not add telemetry, analytics scripts or third-party statistics.
3. **Stack and directory conventions**:
   - React components and state live in `src/` (TypeScript + TSX); entry `src/main.tsx` → `src/App.tsx`.
   - Design tokens live in `src/styles/tokens.css`; Tailwind v4 theme mapping and base styles in `src/styles/app.css`; timeline-specific styles in `src/styles/timeline.css`.
   - `src/components/ui/` contains copied and token-adapted shadcn/ui-style components (based on `@radix-ui/*`); new components follow `cn()` + `data-slot` + `cva`. `components.json` holds alias/style config.
   - Icons use `lucide-react` only (1.5px linear stroke); never use Unicode/emoji as icons.
   - Motion/overlays/toasts/drag/charts use `motion/react`, `@floating-ui/react`, `sonner`, `@dnd-kit/*`, `recharts`; adapted Magic UI components live in `src/components/magicui/`. All motion must respect `prefers-reduced-motion`.
   - `js/` modules `formats.js`, `romaji.js`, `beat.js`, `audio.js`, `timeline.js` keep the IIFE/`window.*` style and are imported for side effects by `src/legacy/legacy.ts`. Do not rewrite them as ESM or move UI logic back into `js/`. Do not re-add a browser quick aligner (the old `align.js` was removed; smart correction uses the local high-accuracy service only). User-facing legacy strings must go through `window.LyricMoraI18n` and the `tr()` helper.
   - **Bilingual UI**: every user-facing string in `src/` and `js/` must exist in both English and Simplified Chinese in `src/lib/i18n.ts` (English is the source key; Chinese lives in `zh`). Components read translations through `useT()` / `t()`; the locale lives in app state and persists in `localStorage` (`lyricmora.locale`), following the browser language on first launch.
4. **Manual corrections are anchors**: `word.locked` and `word.manual` start/end times must be preserved verbatim by smart correction. Any change to `tools/hq-align/engine.py` must regression-test anchor zero-diff.
5. **Deterministic alignment**: the same audio + lyrics input in two independent processes must produce identical start/end times. Do not introduce unseeded randomness.
6. **General first, no overfitting**: high-accuracy thresholds, weights and heuristics must come from general audio/linguistic evidence. Never special-case a song (e.g. `p.h.`, `Telephone`), hard-code times or match song names. Local test assets live outside the repository; see the regression notes in [`docs/HQ_ALIGN.md`](docs/HQ_ALIGN.md).
7. **Three-line HUD contract**: `src/components/LyricsHud.tsx` always shows previous / current / next line in **normal document flow** between the toolbar and timeline (126px desktop, 114px mobile). It must never cover the toolbar, timeline, inspector, player or empty state; when collapsed the timeline moves directly under the toolbar. After HUD changes, run the Playwright geometry assertions (`tests/smoke.spec.js`). The big playhead is always on and has no off switch; there is no spectrum background feature.
8. **Color and UI texture (chris-skills / de-ai-ui)**: **neutral charcoal ramp + a single cobalt accent + low-saturation semantic colors** — surfaces `--bg` `#0b0b0c` / `--bg-elev` `#111112` / `--toolbar` `#0e0e0f` / `--panel` `#171719` / `--panel-2` `#222225`; text `--text` `#f2f2f3`; muted `--muted` `#a1a1aa` / `--faint` `#8c8c94`; structure lines at white 7% / 12% / 20%. The only accent, cobalt `--accent` `#5b8cff` (`--on-accent` `#07101f`, `--accent-soft` 14%, `--accent-border` 45%), is **only for primary buttons, active/selected states, focus, progress and the current lyric, ≤5% area**. Semantic colors stay low-saturation: amber `--amber` `#d4a15f` (playhead / warning / flagged / manual), dusty rose `--danger` `#d9828c` (danger), sage `--success` `#7fb8a3` (ready / locked). **No colored group fills, colored card borders, colored chrome gradients or one-color-per-cluster**; icons use Lucide 1.5px linear strokes; follow the 8px grid, radius ladder and `tabular-nums`; UI copy stays concise and factual — no emoji, no exclamation marks, no AI marketing speak. When adding or adjusting colors, update `[data-theme="mono"]` in `tokens.css` first, then `:root`, then sync `design/penpot/build.mjs`, `src/stories/Foundations.stories.tsx` and `docs/UI_SKILLS.md`; regenerate Penpot and screenshots with `npm run design:penpot` / `npm run design:screens`.
9. **Do not commit large files or local artifacts**: `tools/hq-align/models/`, `tools/hq-align/.cache/`, `.venv/`, `node_modules/`, `dist/`, `storybook-static/`, `test-results/`, `playwright-report/` are ignored by `.gitignore`. Never bypass with `git add -f`. `design/penpot/*.penpot` and `design/screens/*.png` are intentional design deliverables and may be committed. **Never commit full copyrighted lyrics, audio files (`*.mp3` / `*.wav` etc.) or alignment previews (`*.ctc-preview.lrc`)**; keep test assets outside the repository.
10. **License AGPL-3.0-or-later**: the project is released under GNU AGPL v3.0 or later (see `LICENSE` / `NOTICE.md`). New dependencies must be compatible with that license (no GPL-incompatible or extra-restriction dependencies) and `NOTICE.md` must be updated accordingly; do not remove or weaken source-availability obligations.

## Directory map

| Path | Responsibility |
| --- | --- |
| `index.html` | Vite entry template (loads `/src/main.tsx` in dev) |
| `README.md` / `README.zh-CN.md` | English primary README and Simplified Chinese translation |
| `RELEASE_NOTES.md` | Short release-page update notes per version (Added / Fixed / Changed; see `docs/RELEASE.md`) |
| `src/main.tsx` / `src/App.tsx` | React mount and layout: Topbar / TimelineToolbar / LyricsHud / TimelineStage / Inspector / Player / Dialogs / DropOverlay / Toaster |
| `src/store.ts` | Minimal external store: `getState`, `setState`, `useApp(selector)` (`useSyncExternalStore`) |
| `src/app/controller.ts` | App controller: undo/redo, playback and metronome, timeline mount, selection, editing, file loading, persistence, HQ ping, correction flow, export, shortcuts, drag/drop, locale switching |
| `src/lib/i18n.ts` / `useT.ts` | English/Simplified Chinese dictionary (`en` extra keys + `zh`), locale detection, `translate`, React `useT()` hook |
| `src/legacy/legacy.ts` | Side-effect loader for the five `js/` engine modules and `getLegacy()` |
| `src/components/ui/` | shadcn/ui-style components: button, dialog, alert-dialog, tooltip, slider, input, label, toggle, badge, separator, checkbox, radio-group, tabs |
| `src/components/magicui/` | Adapted Magic UI components: number-ticker, blur-fade, border-beam |
| `src/components/ExportMenu.tsx` | Floating UI export menu (offset/flip/shift/size + keyboard navigation) |
| `src/components/LyricsHud.tsx` | Three-line lyric preview (presentational `LyricsHudView` + store-connected `LyricsHud`) |
| `src/components/Inspector.tsx` / `SortableWordOrder.tsx` | Inspector and dnd-kit word-order list |
| `src/components/DesktopTitleBar.tsx` | 32px dark integrated title bar rendered only in Electron (app icon + File / View / Help menus); returns `null` in normal browsers |
| `src/components/dialogs/` | HelpDialog, CorrectionDialog, PreviewDialog, LineEditorDialog, ClearConfirmDialog |
| `src/components/CorrectionShiftChart.tsx` | Recharts per-line max shift bar chart |
| `src/components/AppToaster.tsx` | Sonner toasts (moved to the top-right while dialogs are open) |
| `src/styles/tokens.css` | Semantic tokens: `:root` (neutral charcoal + single cobalt + low-saturation semantic colors) and `[data-theme="mono"]` (grayscale validation) |
| `src/styles/app.css` | Tailwind v4 import, `@theme inline`, base styles, desktop title bar, dialog/slider/Sonner/reduced-motion/coarse-pointer styles |
| `src/styles/timeline.css` | Timeline words, line chips, playhead, scanline and inline editor styles (colors via `color-mix(var(--token))`) |
| `src/stories/` + `.storybook/` | Storybook config and stories (foundations, HUD, empty state, controls, word order, chart, correction preview) |
| `js/formats.js` | LRC/ELRC/SRT/VTT/TTML/JSON/TXT parsing and export |
| `js/romaji.js` | Japanese kana/kanji romaji conversion |
| `js/beat.js` | BPM detection |
| `js/audio.js` | Web Audio playback, waveform peaks, metronome, WAV export |
| `js/timeline.js` | Canvas grid/waveform/ruler, DOM word rendering, drag/zoom/scroll, always-visible big playhead (colors from CSS tokens) |
| `design/penpot/` | Penpot prototype build script, `.penpot` file, DTCG token JSON and notes |
| `design/screens/` | Grayscale pass and neutral + cobalt final design screenshots |
| `design/github-preview/` | Local mock of the GitHub README / Release pages (`npm run mock:github`) |
| `tools/hq-align/engine.py` | Local high-accuracy alignment core |
| `tools/hq-align/server.py` | FastAPI bridge: `/api/ping`, `/api/align`; serves `dist/index.html` when present; optional `python-path.txt` selects Python (ignored) |
| `desktop/` | Electron shell: `main.cjs` (`app://` protocol, `titleBarOverlay` dark integrated title bar, window state, save dialogs, HQ service lifecycle, single instance, `desktop:menu` and `desktop:locale` IPC), `preload.cjs` (`window.lyricmoraDesktop` bridge), `scripts/package.mjs` (packages to `desktop/release/`), `scripts/ensure-electron.mjs`, `assets/` icons (same Lucide `AudioLines` mark as the web brand), `package.json` |
| `启动 LyricMora.bat` / `启动高精度修正.bat` | Windows launchers: the first prefers the packaged exe and falls back to the browser offline build; the second validates Python deps (`LYRICMORA_PYTHON` / `.venv` / `python-path.txt` / `python`) and starts the desktop shell or local `uvicorn` |
| `tests/smoke.spec.js` | Playwright smoke/UI acceptance tests (three-line HUD geometry, dnd-kit word order, local correction preview with mocked local service, export download, responsive labels, language switching) |
| `tests/accessibility.spec.js` | axe-core audit (desktop states + mobile empty/demo) |
| `tests/build.spec.js` | Single-file `dist/index.html` `file://` offline check |
| `.github/` | Issue/PR templates, CI workflow and Dependabot config |
| `.editorconfig` / `.gitattributes` / `.gitignore` | Encoding/line-ending rules and ignore rules (models, caches, audio, lyric previews, local artifacts) |
| `docs/` | Architecture, alignment algorithm, UI skill notes and the release-page format spec (`docs/RELEASE.md`); update when behavior changes |
| `NOTICE.md` / `LICENSE` | Copyright and third-party notices, full AGPL-3.0 text |

## Common commands

```powershell
# Install frontend dependencies (first time)
npm install

# Dev server (127.0.0.1:8791, hot reload)
npm run dev

# Single-file offline build -> dist/index.html, opens directly via file://
npm run build

# Regular multi-file static build (optional for static hosting)
npm run build:web

# Type checking and legacy engine syntax checks
npm run typecheck
npm run check:js

# Python syntax check
python -m py_compile tools/hq-align/engine.py tools/hq-align/server.py

# Local high-accuracy service (port 8765; also serves the editor when dist/ exists)
cd tools/hq-align
python -m uvicorn server:app --host 127.0.0.1 --port 8765

# Playwright + axe acceptance (runs npm run build first; browser needed on first run)
npm run test:ui
# If Chromium is installed locally, point CHROMIUM_PATH at it

# Desktop app (Electron)
npm run desktop                 # run the shell in dev (needs npm run build and npm --prefix desktop install)
npm run desktop:package         # build + package to desktop/release/LyricMora-win32-x64/

# Storybook workbench
npm run storybook
npm run build-storybook

# Regenerate Penpot prototype and DTCG tokens
npm run design:penpot

# Regenerate grayscale/color design screenshots (run npm run build first; CHROMIUM_PATH optional)
npm run design:screens

# Rebuild the local GitHub README/Release preview
npm run mock:github
```

> `启动高精度修正.bat` resolves Python in the order `LYRICMORA_PYTHON` → project `.venv` → `tools\hq-align\.venv` → `tools\hq-align\python-path.txt` → `python`, validating `uvicorn / fastapi / multipart` first and printing a clear install hint on failure. `tools/hq-align\python-path.txt` is a git-ignored local file containing one `python.exe` path; never commit it. If `dist/index.html` is missing the script runs `npm run build` first.

## Workflow before changing code

1. **Read first**: locate the files and functions involved; for frontend interaction read `src/app/controller.ts` and `js/timeline.js`; for UI components read `src/components/`; for alignment accuracy read `docs/HQ_ALIGN.md` and the relevant stage in `engine.py`; for strings read `src/lib/i18n.ts`.
2. **Stay focused**: do not refactor unrelated modules; do not add dependencies or abstractions the task does not need.
3. **Verify immediately after editing**:
   - Frontend: `npm run typecheck`, `npm run build`, then open the page in a real browser (Playwright tests or browser tools) and check console errors, layout and interactions. Test both English and Chinese UI when changing copy.
   - Alignment engine: run `py_compile` and regress on at least two test songs of different languages/styles (below).
   - UI changes: check desktop (1440×900, 1024×768) and narrow (390×844, 320×844), plus `prefers-reduced-motion`, visible keyboard focus and the three-line HUD never covering other elements; update/add Storybook stories and run `npm run build-storybook` if component states change.
   - Token/layout changes: run `npm run design:penpot` and regenerate grayscale/color screenshots (see `design/penpot/README.md`).
4. **Sync documentation**: when behavior, APIs or commands change, update `README.md` (English primary), `README.zh-CN.md` when user-facing behavior changes, the relevant `docs/*.md` and `[Unreleased]` in `CHANGELOG.md`; for user-facing changes also add a short `[Unreleased]` entry to `RELEASE_NOTES.md` following `docs/RELEASE.md` (release body: two `for-the-badge` download buttons first, short Added / Fixed / Changed bullets, full changelog link last).
5. **Commit**: only when the user explicitly asks; use Conventional Commits (`feat:`, `fix:`, `docs:`, `style:`, `refactor:`, `test:`, `chore:`).

## Frontend design rules (summary; full rules in `DESIGN.md`)

LyricMora is an **Operate** interface with a “Signal Desk” direction: flat, precise, data-first; no AI-tool template display fonts, purple-blue neon or glass glow.

- **Tokens first**: colors, fonts, radii, shadows and easing come from `src/styles/tokens.css` and the Tailwind `@theme inline` map in `src/styles/app.css`; no isolated color values in components.
- **Palette (neutral charcoal + single cobalt, de-ai-ui)**: surfaces `--bg` `#0b0b0c` / `--bg-elev` `#111112` / `--toolbar` `#0e0e0f` / `--panel` `#171719` / `--panel-2` `#222225`; text `--text` `#f2f2f3` / `--text-strong` `#fafafa` / `--text-soft` `#c9c9cf` / `--muted` `#a1a1aa` / `--faint` `#8c8c94`; structure lines at white 7% / 12% / 20%. The only accent, cobalt `--accent` `#5b8cff` (hover `#7aa3ff`, pressed `#4d7feb`, soft 14%, border 45%, `--on-accent` `#07101f`), is used for primary buttons, active/selected states, focus, progress bars, the current lyric and the brand mark, ≤5% area. Low-saturation semantic colors: amber `--amber` `#d4a15f` (playhead / scanline / flagged / manual / warning), dusty rose `--danger` `#d9828c` (danger / error), sage `--success` `#7fb8a3` (ready / success / locked). No colored group fills, colored card borders, colored chrome gradients, neon colors, blue-purple gradient backgrounds, decorative glow/glass blur or marketing gradient text. `[data-theme="mono"]` is the grayscale validation theme for Storybook / Penpot / grayscale screenshots.
- **Typography**: one system sans-serif family covers all UI roles (no display fonts for headings/buttons); monospace is only for timecodes, ruler and measurements with `tabular-nums`; no remote fonts.
- **Icons**: Lucide only (`lucide-react`, uniform 1.5px linear strokes; neutral gray by default, accent when active); no Unicode/emoji icons.
- **Motion**: use `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` / `--ease-in-out` / `--ease-drawer`; button press `scale(0.97)` 120ms; Tooltip via Radix Provider (`delayDuration=380`, `skipDelayDuration=450`, `disableHoverableContent`, producing `delayed-open` / `instant-open`); export menu positioned by Floating UI and Motion origin animation (180/120ms, `data-instant` skips animation for keyboard); inspector enter/exit Motion (180/120ms); dialogs Radix Dialog + `.modal` keyframes (240/160ms, centered scale .96); Toast Sonner; HUD line switch Motion (180ms, opacity only under reduced motion); no `ease-in`, no bounce/overshoot, no `scale(0)` entrance; animate `transform`/`opacity` only (progress bars use `scaleX`); hover translate only on fine pointers; `prefers-reduced-motion` keeps opacity/color feedback and removes movement.
- **Accessibility**: first `Tab` focus is the skip link; global `:focus-visible` 2px cobalt outline; focused buttons use native Enter/Space activation; dialogs `role="dialog"` + `aria-modal` + labelled title + Tab loop + focus restore; toggles `aria-pressed`; progress `role="slider"`; Radix Sliders (volume/zoom/metronome) have readable `aria-label`s; icon buttons have readable `aria-label`s; keep page zoom (never `maximum-scale=1`); `pointer: coarse` targets ≥ 44px; zero axe-core violations.
- **Overlays and prompts**: export menu uses Floating UI `offset/flip/shift/size` and never clips at viewport edges; open menus do not leak into global shortcuts; correction must be previewed before applying and is keyboard-completable.
- **Three-line lyric preview**: fixed previous / current / next, flow layout, 126px desktop / 114px mobile; never covers other elements. The current line lights up per word via `--p` + `background-clip: text`; bottom progress uses `scaleX`.
- **Performance**: high-frequency timeline updates touch only `transform` / Canvas; no `width`/`left` layout writes in playback/drag frames; no horizontal overflow at 320/390px.

## High-accuracy alignment rules

The engine has two passes: the first fuses per-line acoustic results with constraints; the second expands repeated single tokens (onset peak chains + consonant noise evidence) and trims line-end silence with VAD. Key functions:

- `Aligner.vocals`: Demucs vocal separation and `.cache/<sha1>.vocals16.npy` cache;
- `align_mms_window` / `_ctc_window` / `_robust_rows`: multi-window perturbation consensus;
- `_compute_line_raw` / `_align_ctx` / `_apply_constraints`: per-line alignment, global offset and fusion;
- `_fix_compressed_pairs` / `_expand_token_repeats`: second-pass fixes;
- `align_project`: overall flow and output (`updates`, `repeats`, `stats`).

Regression baselines (observed during development in 2026-12; test assets live outside the repository and can be reproduced with a local setup):

| Test | Observed |
| --- | --- |
| `p.h.` lines 10–18 vs. partial manual reference (incl. `注×5 / キ×5` expansion) | start MAE ≈ 0.024s, max ≈ 0.220s; repeat rows MAE ≈ 0.039s |
| `p.h.` two independent processes | 463 updates, 0 differences; repeats identical |
| `p.h.` anchors (36 locked/manual words) | 0 changes |
| `Telephone` full song vs. manual correction | start MAE ≈ 0.038s, 93.2% ≤100ms, 99.05% ≤200ms, max 0.276s |

> The `p.h.` manual reference only covers lines 10–18; unmodified lines are not reliable ground truth. Never use test song names or timestamps as algorithm conditions.

## Definition of Done

- [ ] Requirement implemented without breaking offline / single-file / local-processing constraints
- [ ] `npm run typecheck`, `npm run check:js`, `npm run build` pass
- [ ] Real browser check passes (layout, interactions, no console errors; three-line HUD does not cover other elements; screenshots attached when useful)
- [ ] `npm run test:ui` (Playwright + axe-core + `file://` build check) passes; UI changes follow `DESIGN.md`
- [ ] UI component changes update Storybook stories and `npm run build-storybook` passes
- [ ] Token/layout changes ran `npm run design:penpot` and refreshed design screenshots
- [ ] Regression tests pass (alignment changes include metrics; anchors and determinism unchanged)
- [ ] Docs and `CHANGELOG.md` are in sync; both UI languages are complete in `src/lib/i18n.ts`; release-page copy follows `docs/RELEASE.md` and `RELEASE_NOTES.md`
- [ ] New dependencies are AGPL-3.0-or-later compatible and `NOTICE.md` is updated when needed
- [ ] Desktop shell changes pass `node --check desktop/main.cjs`, `node --check desktop/preload.cjs`, `node --check desktop/scripts/package.mjs`, and `npm run desktop` or the packaged `LyricMora.exe` was exercised (editor opens normally even without Python)
- [ ] No accidental commits of models, caches, audio, copyrighted lyrics, `dist/`, `storybook-static/`, `desktop/node_modules/`, `desktop/release/`, `desktop/.stage/`, `tools/hq-align/python-path.txt` or temporary test files
