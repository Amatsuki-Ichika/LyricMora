# Frontend Architecture and Data Model

This document describes the module boundaries, core data structures and key interactions of the LyricMora frontend (React UI + legacy continuous timeline engine). For alignment internals see [`HQ_ALIGN.md`](HQ_ALIGN.md), for the design contract see [`DESIGN.md`](../DESIGN.md), and for the tooling record see [`UI_SKILLS.md`](UI_SKILLS.md).

## 1. Running and building

- Dev: `npm run dev` (Vite dev server, `127.0.0.1:8791`), entry `index.html` → `/src/main.tsx` → `src/App.tsx`.
- Build: `npm run build` (`vite build --mode singlefile`) uses `vite-plugin-singlefile` to inline all JS/CSS into **`dist/index.html`**, so the artifact opens directly from `file://` without a CDN, network or server.
- Regular multi-file static build: `npm run build:web` (fallback deployment).
- `tools/hq-align/server.py` mounts the static frontend only when the explicit `dist/index.html` exists (it never falls back to a parent directory); `http://127.0.0.1:8765/` also works when `dist/index.html` exists, and the offline build can be opened directly from `dist/index.html`.
- Legacy engine modules (`js/formats.js`, `romaji.js`, `beat.js`, `audio.js`, `timeline.js`) keep the IIFE + `window.*` style and are imported for side effects by `src/legacy/legacy.ts`, then bundled by Vite; `getLegacy()` returns typed globals. `js/` no longer contains a UI controller (old `app.js` / `ui.js` removed) or a browser quick aligner (old `align.js` removed).

## 2. Internal data model

```js
project = {
  title: string,
  artist: string,
  lines: [
    {
      id: string,
      part: string,              // section label, e.g. Verse / Chorus
      words: [
        {
          id: string,
          text: string,
          start: number,          // seconds
          end: number,            // seconds
          conf?: number,          // correction confidence 0..1
          locked?: boolean,       // smart-correction anchor (locked)
          manual?: boolean        // manual calibration anchor
        }
      ]
    }
  ]
}
```

- Time is floating-point seconds; the internal minimum word duration is about `0.02s` (timeline drag) / `0.008s` for deduplicating metronome clicks.
- Lines have no implicit gap: the previous line's last word `end` can be earlier than the next line's first word `start`; that difference is a “ghost gap” while the timeline stays continuous.
- “Preserved characters” (punctuation) keep their relative offsets from the input and do not participate in acoustic alignment.
- TypeScript types live in `src/lib/types.ts`; `sanitizeProject()` (`src/lib/format.ts`) cleans fields on load/undo.

## 3. State management and module responsibilities

### 3.1 Store (`src/store.ts`)

- Minimal external store: module-level `state: AppState`, `getState()`, `setState(patch)`, `bumpProject()`, `resetStore()`, `useApp(selector)` (based on React `useSyncExternalStore`). `AppState.locale` (`"en" | "zh"`) initializes from `detectLocale()` in `src/lib/i18n.ts` and triggers React re-renders when switched.
- Selectors must return stable references (primitives or state fields) to avoid needless re-renders from new arrays/objects.
- **High-frequency playhead**: `tick()` updates only `playhead`, `playing` etc. per frame; only `LyricsHud` and `Player` subscribe to `playhead`; `TimelineStage`/`Topbar`/`Toolbar` do not re-render per playback frame. Canvas and word positions are still updated by native methods in `js/timeline.js`.

### 3.2 Module table

| Module | Responsibility |
| --- | --- |
| `src/app/controller.ts` | App controller (React version of old `app.js`): init, session restore, undo/redo snapshot stack, playback and word metronome, timeline mount and callbacks, selection, editing (split/insert/delete/snap/nudge/text alignment/add line/lock/reorder), inspector numeric writes, file loading, demo project, HQ ping, correction flow (local HQ + preview build + apply), export download, clear confirm, global shortcuts, drag/drop, locale switching, session persistence (`localStorage` + IndexedDB). Exposes the `actions` singleton. |
| `src/lib/i18n.ts` / `src/lib/useT.ts` | English/Simplified Chinese dictionaries (`en` extra keys for dotted data keys + `zh` translations), `detectLocale`, `setActiveLocale`, `translate`, global `window.LyricMoraI18n` bridge for legacy JS, and the React `useT()` / `useLocale()` hooks. |
| `src/lib/format.ts` | `uid`, `clamp`, `round3`, `formatClock`, `formatDurationText`, `fmtShift`, `lineStart/lineEnd/lineText`, `needsLyricSpace`, `orderedLines/lineNumber`, `sanitizeProject`, etc. |
| `src/legacy/legacy.ts` | Imports the five legacy engine scripts and provides `getLegacy()` (`LyricFormats`, `JapaneseRomaji`, `BeatDetect`, `AudioEngine`, `Timeline`). |
| `js/formats.js` | `parseFile(name, content, opts)` auto-detects and parses LRC/ELRC/SRT/VTT/TTML/JSON/TXT; `exportProject(project, format)` exports 7 formats; tokenization and joining. |
| `js/romaji.js` | Kana and unambiguous kanji romaji conversion; ambiguous kanji are not emitted. |
| `js/beat.js` | Estimates BPM and offset from energy and autocorrelation/periodicity. |
| `js/audio.js` | Web Audio playback/seek/loop, word metronome, `bufferToWavFile()`. |
| `js/timeline.js` | Single canvas (`bg-canvas` ruler/grid/waveform/ghost gaps) and DOM words/line chips/dividers; zoom/scroll/drag/snapping/split/inline editing; big playhead always visible. HUD rendering removed; colors read CSS tokens (`getPalette()`); user-facing titles via `tr()`. |
| `src/components/TimelineStage.tsx` | Renders `#timeline`, `#bg-canvas`, `#scroller/#content/#markers/#guides/#lane/#line-progress`, `#playhead/#scanline`, `EmptyState`; calls `actions.mountTimeline()` in `useEffect`. |
| `src/components/Topbar.tsx` | Brand `<h1>`, project name input, audio/line/word stats (Magic UI NumberTicker), load cluster, history undo/redo, Floating UI export menu, language switch button, help button. |
| `src/components/TimelineToolbar.tsx` | Add line, lyric display cluster (romaji / three-line preview toggle), smart correction cluster (correction status dot / flagged), beat & grid cluster (detect / BPM / grid), zoom cluster (Radix Slider). |
| `src/components/DesktopTitleBar.tsx` | 32px dark integrated title bar rendered only in Electron (app icon + File / View / Help menus, localized via `useT()`, syncs locale to main through `setLocale`). Returns `null` in a normal browser. |
| `src/components/LyricsHud.tsx` | `LyricsHudView` (presentational) and `LyricsHud` (connected to store): fixed three lines (previous/current/next) + footer progress in flow; Motion `AnimatePresence` line switch; romaji ruby; `--p` per-word progress. |
| `src/components/Inspector.tsx` | Store-connected inspector: word properties (text/start/end/duration/split/insert before/after/delete merge/delete gap/snap/lock/confidence) and line properties (section label/inline word preview/play/loop/lock/correct/edit/delete), embeds `SortableWordOrder`; absolute overlay drawer inside `#timeline-shell`, does not change main page geometry. |
| `src/components/SortableWordOrder.tsx` | dnd-kit sortable list: `DndContext` + `SortableContext` + Pointer/Keyboard Sensor; after drag/keyboard reorder calls `reorderLineWords` (or story-injected `onReorder`). |
| `src/components/Player.tsx` | Play/pause, stop, loop line, time readout, custom accessible playback progress (`role="slider"`, drag and ←/→/Home/End), metronome (Radix Toggle + Slider + volume readout), volume (mute Toggle + Slider). |
| `src/components/EmptyState.tsx` | Onboarding empty state: Magic UI BlurFade + BorderBeam, Lucide icons, format list, primary/secondary buttons, help entry. |
| `src/components/ExportMenu.tsx` | Export menu positioned and collision-handled by Floating UI; Motion origin animation; keyboard open uses `data-instant`. |
| `src/components/CorrectionShiftChart.tsx` | Recharts bar chart: per-line max shift (ms), 300ms reference line, neutral repeat rows, low-saturation amber over-threshold bars, cobalt regular bars (`maxBarSize=20`, 4px radius, very faint grid), custom tooltip, `sr-only` data list. |
| `src/components/dialogs/*` | HelpDialog, CorrectionDialog (scope RadioGroup, engine connection status and re-check, Checkbox, progress bar, cancel), PreviewDialog (per-line checkboxes, repeat expansion details, Recharts tab, apply selected), LineEditorDialog, ClearConfirmDialog (AlertDialog). |
| `src/components/AppToaster.tsx` | Sonner Toaster: tokenized styles, Lucide status icons, `visibleToasts=1`, moves to top-right while dialogs are open. |
| `src/components/DropOverlay.tsx` | File drop overlay (Motion fade). |
| `src/components/ui/*` | shadcn/ui-style primitives (based on `@radix-ui/*`): Button, Dialog, AlertDialog, Tooltip (`Tip` helper), Slider, Input/Textarea, Label, Toggle, Badge, Separator, Checkbox, RadioGroup, Tabs. |
| `src/components/magicui/*` | Adapted Magic UI components: NumberTicker, BlurFade, BorderBeam. |
| `src/styles/tokens.css` | Semantic tokens: `:root` (neutral charcoal ramp + single cobalt accent + low-saturation amber/dusty-rose/sage) and `[data-theme="mono"]` (grayscale validation). |
| `src/styles/app.css` | Tailwind v4, `@theme inline`, base styles, button press feedback, desktop title bar, `.modal`/`.modal-overlay` keyframes, `.lf-slider-*`, Sonner token styles, coarse-pointer and reduced-motion rules. |
| `src/styles/timeline.css` | Timeline word/line chip/playhead/scanline/inline editor styles; colors use `color-mix(var(--token))` and follow theme switches. |
| `design/penpot/build.mjs` | Generates the multi-page `.penpot` prototype and DTCG tokens with `@penpot/library`. |
| `design/github-preview/build.mjs` | Renders a self-contained local mock of the GitHub repository README (English / Chinese) and release page. |
| `.storybook/*` + `src/stories/*` | Storybook config (theme toolbar, Tooltip Provider) and component state stories. |

## 4. Timeline and three-line HUD

- Horizontal scale: pixels/second = `state.zoom` (30–420, default 90). `#content` width follows total audio/lyric duration; `#scroller` handles horizontal scrolling.
- After `TimelineStage` mounts, `mountTimeline()` creates `new Timeline({ getState, getPeaks, onSeek, onSelectWord, onSelectLine, onPlayLine, onEditLineText, onWordTimeChange, onCommit, onZoomRequest, onWordTextCommit, onManualTiming })`. `getState()` reads the latest `project/zoom/selection/playhead/romaji/bpm/beatOffset/showGrid` from the store on every call.
- While dragging, `Timeline` mutates `word.start/end` (and snapped neighbors) directly; `onWordTimeChange` triggers `setState({ project: { ...project } })` so the inspector/HUD update live; `onCommit` calls `pushHistory()`, `refreshAfterTimingChange()` and saves the session. `onManualTiming` marks dragged words with `manual/conf=1`.
- Word blocks receive `narrow` / `micro` / `tiny` classes based on pixel width; ultra-short words keep visible markers and drag handles; `Alt` breaks snapping, `Shift` disables snapping.
- The high-frequency playback loop updates only `playhead` state and `timeline.updatePlayhead()`; it never rebuilds the React timeline DOM.
- Grid/ruler/waveform drawing is handled by `AudioEngine` + `Timeline`; `getPalette()` parses RGB values for `--accent`, `--amber`, `--bg`, `--bg-elev`, `--text` from CSS variables, so Canvas is grayscale under `[data-theme="mono"]`; waveform and grid stay neutral, only beat bar lines use the cobalt accent; `MutationObserver` watches `data-theme` and repaints backgrounds/waveform so Storybook and screenshot theme switches stay in sync.
- **Three-line lyric preview**: `LyricsHud` renders in `#stage` after `TimelineToolbar` and before `TimelineStage` in normal flow:
  - Desktop height 126px (three lines 28+40+28 + footer 28 + border 2), mobile 114px (24+36+24+28+2); max width 980px centered;
  - Current line index is the last line with `lineStart <= playhead + 0.001`, or the first line if none has started (previous slot empty); on line change each of the three slots uses Motion `AnimatePresence` fade/±4px movement (180ms; `prefers-reduced-motion` only opacity 120ms), and Motion marks exiting lines `inert`;
  - The current line computes per-word `p` into the `--p` CSS variable, lit by `.hud-word-active` background clipping; kana get `<ruby>` romaji; footer progress uses `scaleX`;
  - Not rendered when `showLyrics=false` or no line has words; the timeline fills the remaining height; never covers any region (Playwright geometry assertions).
- **Inspector overlay**: `TimelineStage` and `Inspector` share `#timeline-shell` (`relative flex flex-1`); the inspector is an `absolute inset-y-0 right-0` 340px drawer (`min(340px, 92vw)` on narrow screens) that only covers the right side of the timeline and never changes top bar, toolbar, HUD, timeline or scroll position.
- **Global shortcuts (`onGlobalKeyDown`)**: not intercepted while text inputs (including number inputs), `textarea`, `select`, `contenteditable`, dialogs or menus are active; when a `role="slider"` is focused, only arrow / Home / End / PageUp / PageDown keys stay with the slider; keyboard-focused (`:focus-visible`) buttons keep native Enter/Space, while pointer-left focus never swallows Space, Enter or letter shortcuts. Ctrl+Shift+L / language switching happens through the top-bar language button.

## 5. State, history and persistence

- Undo/redo: `snapshot()` deep-copies `JSON.stringify(state.project)` onto `history` (max 100 entries); `pushHistory()` dedupes and truncates the future branch; `applyHistory()` restores, calls `timeline.render()` and saves.
- Autosave (350ms debounce): `localStorage["lyricmora.session.v1"]` stores project, zoom, volume/metronome, HUD/grid/romaji toggles, BPM, offset, loop and file names; `beforeunload` and `visibilitychange(hidden)` save synchronously. The UI language is stored separately at `localStorage["lyricmora.locale"]`.
- Audio Blob: IndexedDB database `lyricmora`, store `audio`; `restoreAudio()` restores it on reload/reopen and repaints the timeline; clearing the project removes it.
- Session restore runs in `actions.init()` (App mount effect): `restoreSession()` → initialize history → `setState({ ready: true })` → `timeline.render()` → async `restoreAudio()` / `checkHQ()`.

## 6. Smart correction flow

1. The user clicks **Correct** (whole song) or **Correct line** in the inspector → `actions.openCorrection(scope)` validates audio, lyrics and current line, clears the old preview, opens `CorrectionDialog` (`dialog = { type: "correction", scope }`), and forces `checkHQ(true)` to refresh local engine status.
2. `CorrectionDialog` local state stores only the scope (whole song / current line) and “treat manually calibrated words as anchors”, using Radix RadioGroup/Checkbox. The engine is fixed to local high accuracy and shows connection status (Connected / Not connected / Checking…); when not connected it shows a startup hint and a **Check again** button and disables **Start correction**. The demo project shows a notice.
3. Clicking **Start correction** → `actions.runCorrection(opts)` (the only engine is local high accuracy):
   - `engine.bufferToWavFile()` produces WAV, `POST /api/align` (`FormData`: `audio` + `project` JSON), `AbortController` supports cancel; for `scope=line` filter `updates/repeats` and set `stats.engine="ctc"`.
   - When the local service is not connected, `runCorrection` checks again and notifies “Local high-accuracy service is not connected: start the desktop app or run the local service first”.
   - While running, `CorrectionDialog` shows stage text and a `scaleX` progress bar; cancelling/closing the dialog sets the cancel flag and aborts the request.
4. Results go through `buildPreviewData(result)` to produce `PreviewData`:
   - Normal lines: aggregate changed words per line (ignore <0.5ms shifts), max shift, min/avg confidence, CTC/uniform counts; default tick rule: `uniCount===0 && avgConf>=0.6 && maxShift<=0.3`; keep the first 20 per-word diffs plus the remaining count;
   - Repeat lines: whole-line repeats or `kind:"tokens"` token-repeat expansions from `repeats`; default tick rule `conf>=0.6 && count>=2`;
   - With no changes, close the dialog and notify “No words needed changes”.
5. `PreviewDialog` (via `PreviewDialogView`) shows the summary, per-line checkboxes (Radix Checkbox), repeat expansion details, per-line audition, and the **Shift distribution** tab with `CorrectionShiftChart`; footer has Select all / Select none / Cancel / Apply selected (N words).
6. `actions.applyPreview(selectedKeys)` calls `applyCorrectionPlan(result, { ...opts, allowedLineIds, repeatLineIds })`: repeat rows rebuild the word array from `rep.words` (keeping existing IDs), normal rows write back `start/end/conf` and sort by time; `pushHistory()` + `timeline.render()` allow whole-correction `Ctrl+Z`.
7. `locked` / `manual` words keep their start/end times as anchors on the local service; when `anchorManual=false`, only non-locked words lose the `manual` flag.

## 7. Design system and UI implementation

- Tokens: `src/styles/tokens.css` defines `:root` (neutral charcoal ramp + single cobalt accent + low-saturation amber/dusty-rose/sage) and `[data-theme="mono"]` (grayscale validation); `src/styles/app.css` maps them to color/font/easing/shadow utilities with Tailwind v4 `@theme inline` and provides base layers, press feedback, dialog keyframes, slider primitives, Sonner styles, coarse-pointer and reduced-motion rules.
- shadcn/ui-style components: `src/components/ui/` based on `@radix-ui/*`, uniform `cn()`, `data-slot` and cva; `components.json` points to `src/styles/app.css` and `@/components/ui`.
- Tooltip: global `TooltipProvider` (`delayDuration=380`, `skipDelayDuration=450`, `disableHoverableContent`); `Tip` wraps icon buttons; Radix toggles `data-state="delayed-open"` / `"instant-open"` automatically.
- Export menu: Floating UI `offset/flip/shift/size`; Motion origin animation; `data-instant` flags keyboard opening for styles and tests.
- Dialogs: Radix Dialog/AlertDialog; `.modal` centers with `translate: -50% -50%` and an independent `scale` animation; `aria-modal="true"`; `DialogBody` has `tabIndex=0`; `restoreDialogFocus()` returns focus to the trigger on close.
- Icons all come from `lucide-react`; empty state uses Magic UI BlurFade + BorderBeam; top-bar counters use NumberTicker.
- Motion drives the HUD, inspector and export menu; `useReducedMotion()` removes movement/scaling.
- axe-core audits cover empty, demo, inspector (with word-order list), help, correction, preview (rows and chart), mobile empty/demo — all zero violations.
- Localization: `src/lib/i18n.ts` holds English source keys and `zh` translations; `useT()` subscribes to `state.locale`; controller uses the module-level `tr()`; the active locale is mirrored to `document.documentElement.lang` and `window.LyricMoraI18n` for legacy engines; `App` updates `document.title` using the translated fallback title.

## 8. Automated acceptance, Storybook and Penpot

- `tests/smoke.spec.js` (Playwright, Chromium headless, 25 tests): empty state/demo, skip link/zoom, Lucide icon accessible names, Radix Tooltip delay and instant hand-off, export menu keyboard + viewport containment + download, inspector text editing and lock undo, dnd-kit word-order keyboard reorder, help dialog focus trap/restore, local high-accuracy correction preview (Playwright routes mock `127.0.0.1:8765` `/api/ping` and `/api/align`; Recharts chart, apply and undo), missing local service notice and disabled start, English/Chinese interface switching and English default, three-line HUD flow and non-overlap (desktop/inspector/mobile), inspector overlay without moving main page geometry, 320/390px no overflow, reduced motion, Radix Slider/toggle, removed spectrum/playhead toggles and big playhead always visible, global shortcuts after pointer-focused controls/sliders, native Space activation and timeline playback, 44px coarse-pointer targets, right-aligned top-bar actions, medium-width desktop windows (1440/1280/1024/900) keeping labels and zoom visible, wide toolbar (romaji button content fits without overlapping neighbors), imperative playback timecode/progress/HUD updates.
- `tests/accessibility.spec.js` (2 tests): axe-core (WCAG 2.0/2.1/2.2 A+AA + best-practice), zero violations on desktop states and mobile empty/demo.
- `tests/build.spec.js` (1 test): verifies `dist/index.html` has no external `<script src>`/stylesheet references, loads directly via `file://`, loads the demo, shows the three-line HUD, and makes no external HTTP(S) requests (local HQ ping ignored).
- `playwright.config.js`: `npm run test:ui` runs `npm run build` first; during tests `webServer` starts `npm run dev` (or reuses a running 8791) with `locale: "zh-CN"`; `pageerror` is collected as a failure condition.
- Storybook: `.storybook/preview.tsx` provides the theme switch and `TooltipProvider`; `src/stories/*.stories.tsx` cover Foundations, LyricsHud, EmptyState, Controls/ExportMenu, SortableWordOrder, CorrectionShiftChart, PreviewDialog. `npm run build-storybook` verifies the build.
- Penpot: `design/penpot/build.mjs` uses `@penpot/library` to generate the 3-page `.penpot` (Mono grayscale prototype / Signal Desk neutral + cobalt final / design tokens) and DTCG tokens; `design/screens/` stores grayscale and color screenshots.
- GitHub preview: `design/github-preview/build.mjs` renders `design/github-preview/index.html`, a self-contained mock with README (English / Chinese) and Release views, using local badge rendering and embedded images.

## 9. Extension guidelines

- New format: add a parser in `js/formats.js` and wire it into `detectFormat` / `parseFile` / `exportProject`, update `GROUPS` in `ExportMenu.tsx`, the READMEs and tests.
- New editor action: implement it in `actions` in `src/app/controller.ts`, using `pushHistory()` + `bumpProject()` + `timeline.render()` so undo and persistence stay consistent; add a Storybook story when useful.
- New UI component: prefer `src/components/ui/` (shadcn style) or `src/components/`, use only `tokens.css` semantic tokens and Tailwind `@theme` utilities; use Floating UI/Radix for overlays, Sonner for toasts, dnd-kit for drag, Recharts for charts, and follow `DESIGN.md` motion/reduced-motion rules. Add both English and Chinese strings to `src/lib/i18n.ts`.
- Change design tokens: update `[data-theme="mono"]` grayscale hierarchy first, then `:root` color values, then run `npm run design:penpot` and refresh `design/screens/` screenshots.

## 10. Desktop shell (Electron)

- Directory `desktop/`: `main.cjs` is the Electron main process; `scripts/package.mjs` packages the Windows x64 app to `desktop/release/LyricMora-win32-x64/` with `@electron/packager` (`desktop/node_modules/`, `desktop/release/`, `desktop/.stage/` are ignored).
- Page loading: the main process registers the privileged `app://lyricmora/` protocol serving only `dist/index.html` (repo `dist/` in dev, `resources/dist/` when packaged), giving `localStorage`, IndexedDB and `fetch()` a stable secure origin; when `location.protocol` is `app:`, the frontend `hqBase` falls back to `http://127.0.0.1:8765`.
- Security: `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`; `preload.cjs` only exposes `window.lyricmoraDesktop` through `contextBridge` (`platform`, whitelisted menu action `menu(action)`, and `setLocale(locale)`), without Node capabilities; navigation outside `app://` is blocked and external links go to the system browser.
- Desktop experience: `titleBarStyle: "hidden"` + `titleBarOverlay` (`#111112` / `#f2f2f3` / 32px) removes the white system title bar and keeps native window buttons; the renderer `src/components/DesktopTitleBar.tsx` renders the 32px dark integrated title bar only when `window.lyricmoraDesktop` exists (app icon + localized File / View / Help menus); menu clicks and shortcuts (`Ctrl+O`, `Ctrl+Shift+O`, `Ctrl+=`, `Ctrl+-`, `Ctrl+0`, `F11`, `F1`) go through `desktop:menu` IPC to the whitelisted `runMenuAction` in main; the native application menu is `null`. Also includes single-instance lock, window bounds memory (`%APPDATA%\LyricMora\window-state.json`), `will-download` using the system “Save as” dialog, showing the window after `ready-to-show` to avoid white flash, `nativeTheme.themeSource = "dark"`, and localized native dialogs (About, service log, save/export titles) updated via `desktop:locale`. `desktop/assets/icon.ico` shares the web `AudioLines` brand mark/favicon and is copied as `resources/icon.ico` for `BrowserWindow`.
- High-accuracy service lifecycle: 600ms after ready `startHqBackend()` runs — first `GET /api/ping` checks whether 8765 already has a service (if so reuse it and do not stop it on exit); otherwise locate code via `LYRICMORA_HQ_DIR` / `config.json` / repo `tools/hq-align` / packaged resources, then find an interpreter importing `uvicorn, fastapi, multipart` in the order `LYRICMORA_PYTHON` / `config.json` / `tools/hq-align/python-path.txt` / `hqDir/.venv` / project `.venv` / `py -3.12` / `py -3` / `python` / `python3`, spawn `python -m uvicorn server:app --host 127.0.0.1 --port 8765` with `windowsHide: true`, append stdout/stderr to `%APPDATA%\LyricMora\hq-align.log`; `before-quit` kills the child tree with `taskkill /T /F` on Windows. If no Python is found it only writes to `desktop.log` and the editor opens normally.
- Packaging resources: `desktop/scripts/package.mjs` stages `dist/`, `tools/hq-align/{server.py,engine.py,requirements.txt}`, `LICENSE`, `NOTICE.md` and a usage README, then copies them as `extraResource` into `resources/`; model weights are not packaged (large and machine-specific); dev uses repo `tools/hq-align/models`.
- Launch paths: the packaged desktop app (`LyricMora.exe`) and the dev shell (`npm run desktop`) manage the local service automatically; to run the service manually for the browser build, start `python -m uvicorn server:app --host 127.0.0.1 --port 8765` from `tools/hq-align` and open `http://127.0.0.1:8765/` or `dist/index.html`.
