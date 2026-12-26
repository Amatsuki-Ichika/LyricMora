# LyricMora Design System (DESIGN.md)

> Read this file before changing the UI. Rules come from a close reading of the UI UX Pro Max, Taste Skill, Emil Kowalski Skills and Impeccable skills, plus implementation notes for shadcn/ui, Radix UI, Motion, Floating UI, Sonner, dnd-kit, Recharts, Magic UI, Storybook and Penpot. Sources and trade-offs are recorded in [`docs/UI_SKILLS.md`](docs/UI_SKILLS.md).

## Direction contract

- **THESIS:** treat the lyric timeline like a calibrated studio instrument: data (word blocks, ruler, timecodes) is always brighter than decoration; reject the “near-black + purple-blue neon + glass blur + glow shadows” AI tool template.
- **OWN-WORLD:** neutral charcoal ramp with no color cast (`#0b0b0c` / `#111112` / `#0e0e0f` / `#171719` / `#222225`) + neutral cool-white text `#f2f2f3`; the **only product accent is cobalt `#5b8cff`** (primary buttons, active/selected, focus, progress, current lyric, ≤5% area), while amber `#d4a15f`, dusty rose `#d9828c` and sage `#7fb8a3` are low-saturation status colors only; flat surfaces, low-contrast neutral structure lines, soft offset shadows only on overlays; one system sans-serif family (UI and titles), monospace only for timecodes/measurements; Lucide 1.5px linear icons. The design process validates lightness hierarchy first in `[data-theme="mono"]` grayscale, then applies the palette above; overall it follows chris-skills `de-ai-ui`.
- **STORY:** on open you know “load audio/lyrics → calibrate each word on one continuous timeline → export”; while editing, selection, playhead, alignment state and the next action are obvious at a glance; the three-line lyric preview always sits in its own region and never covers controls.
- **FIRST VIEWPORT:** 64px top bar (brand/project name + load/history/export/language/help) + 52px grouped toolbar + three-line lyric preview (when lyrics exist: 126px desktop / 114px mobile in flow) + timeline stage filling the rest + 68px player; with nothing loaded, a guided empty-state card sits in the center of the stage.
- **FORM:** code-led; design tokens → Tailwind `@theme inline` → shadcn/ui-style components (Radix primitives) → Storybook single-component states → Playwright/axe acceptance; Penpot prototype and tokens in `design/penpot/`.
- **FINISH:** unreviewed and undocumented is unfinished; finish with browser grayscale/color screenshots, Storybook, axe audits, Playwright acceptance, the Penpot prototype and this document.

## Mode

- **Operate (task tool)**: the UI serves word-by-word alignment. It uses familiar toolbar + three-line lyric preview + timeline + inspector + player structure; identity comes only from typography, palette, density and one signature detail (calibrated ruler/word blocks with cobalt selection).
- **Operator context**: night/dim desktop, often side by side with a DAW for long fine editing sessions; hence a low-glare dark UI while keeping body text contrast ≥ 4.5:1.

## Color: neutral charcoal + single cobalt accent (de-ai-ui)

The palette is built in two stages: first validate hierarchy in `[data-theme="mono"]` grayscale, then apply the Signal Desk final palette to the same structure. This version rolls back an over-colored attempt and converges on the [`tinydesign-wq/chris-skills`](https://github.com/tinydesign-wq/chris-skills) `de-ai-ui` workflow: **about 90% neutral charcoal surfaces with no color cast, 8% secondary panels/overlays, and a single cobalt accent covering ≤5% area** (primary buttons, active/selected, focus, progress bars, current lyric highlight), with only low-saturation status colors left.

### Stage 1 · Grayscale pass (Mono)

`[data-theme="mono"]` in `src/styles/tokens.css` is the grayscale validation theme used by the Storybook theme switcher, Penpot page `01 Grayscale Prototype Mono` and `design/screens/desktop-mono.png`. It checks hierarchy, density, focus and selection with lightness and 1px structure lines only:

| Role | Grayscale value | Notes |
| --- | --- | --- |
| Canvas / top bar / toolbar | `#0b0b0c` / `#111112` / `#0e0e0f` | three neutral surfaces |
| Panel / overlay | `#171719` / `#222225` | control clusters, dialogs, menus |
| Structure lines | neutral low-contrast lines | group lines / overlay borders / control borders |
| Body / strong / helper | `#f2f2f3` / `#fafafa` / `#a1a1aa` | body and metadata |
| Primary accent (grayscale) | `#e8e8e8` (`--on-accent: #0b0b0c`) | primary actions, selection, focus, progress |
| Status (grayscale) | `#c8c8c8` / `#e2e2e2` / `#dedede` | semantics only via shape/icon/text |

### Stage 2 · Signal Desk final (de-ai-ui)

All colors come from the `:root` semantic tokens in `src/styles/tokens.css`, mapped to Tailwind utilities (`bg-panel`, `text-accent`, `text-muted`, etc.) by `@theme inline` in `src/styles/app.css`. Components contain no isolated color values; legacy timeline styles derive transparent colors from tokens with `color-mix()`; Canvas reads the same tokens through `getPalette()` and repaints on `data-theme` changes via `MutationObserver`.

| Role | Token | Value | Usage |
| --- | --- | --- | --- |
| Canvas | `--bg` | `#0b0b0c` | timeline stage, input backgrounds |
| Top bar / inspector / player | `--bg-elev` | `#111112` | top bar, inspector, player |
| Toolbar layer | `--toolbar` | `#0e0e0f` | timeline toolbar |
| Panel | `--panel` / `--panel-2` | `#171719` / `#222225` | control clusters, HUD, dialogs, menus, toasts, tooltips |
| Structure lines | `--border` / `--border-strong` / `--border-control` | white 7% / 12% / 20% | faint group lines / overlay borders / form and interactive control borders |
| Body text | `--text` / `--text-strong` / `--text-soft` | `#f2f2f3` / `#fafafa` / `#c9c9cf` | body, emphasized text, secondary text |
| Muted text | `--muted` / `--faint` | `#a1a1aa` / `#8c8c94` | helper copy / metadata (both ≥ 4.5:1 on panels and overlays) |
| Primary accent · cobalt | `--accent` / `--accent-hover` / `--accent-pressed` | `#5b8cff` / `#7aa3ff` / `#4d7feb` | primary buttons, current selection, active toggles, focus, progress bars, current lyric highlight, brand mark; `--on-accent: #07101f` |
| Playhead / manual · amber | `--amber` | `#d4a15f` | playhead, scanline, flagged words, manual anchor underline, warnings |
| Danger · dusty rose | `--danger` | `#d9828c` | destructive actions and errors |
| Ready · sage | `--success` | `#7fb8a3` | ready/success states, locked anchors |

Rules:

- **Neutral base, one accent**: neutral charcoal surfaces and text cover about 90% of the area; cobalt is limited to the primary CTA, active/selected, focus rings, progress bars and the current lyric, staying ≤5% area. Toolbar clusters no longer have one color each; top bar/toolbar/player have no colored gradient backgrounds; cards have no colored borders or colored group fills.
- **Low-saturation semantics**: amber, dusty rose and sage are for status only, desaturated so they never compete with cobalt; no neon colors, blue-purple gradients, glass flares, decorative radial glows or marketing gradient text. HUD `background-clip: text` only shows current-lyric progress via `--p` (sung part cobalt, unsung part neutral gray).
- **Escape the border cage**: structure lines are low-contrast neutral white (7% / 12% / 20%); hierarchy comes from surface steps and spacing. Ordinary panels/cards use very faint neutral lines or lightness differences; shadows only appear on overlays (`--shadow-float: 0 12px 32px rgba(0,0,0,.5), 0 2px 6px rgba(0,0,0,.3)`), always with a y offset and soft blur.
- **Icons**: Lucide linear icons at uniform `1.5px` stroke, neutral gray/secondary text by default, cobalt only when active/selected; 0 decorative emoji.
- **Status never relies on color alone**: local engine online state has both tooltip copy and an `hq-online` / `hq-offline` dot; success/error toasts carry different icons and copy; flagged words have a dashed border and a “Flagged” text label; selected words have a `box-shadow` outline.
- **Charts**: regular shifts use cobalt, repeat rows neutral gray, over 300ms amber; `maxBarSize=20`, 4px top radius, very faint grid, hover fill cobalt at 14% opacity.
- When adding a color, update in this order: `[data-theme="mono"]` in `tokens.css` → `:root` → `MONO` / `COLOR` palettes in `design/penpot/build.mjs` → `src/stories/Foundations.stories.tsx` → `docs/UI_SKILLS.md`, then regenerate the Penpot prototype and design screenshots.

## Typography and scale

- **One family covers every UI role** (modern sans-serif preferred, all locally available, no network font loading):
  `"Inter", "Plus Jakarta Sans", "Geist", "MiSans", "HarmonyOS Sans SC", "PingFang SC", "Noto Sans SC", "Segoe UI Variable Text", "Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans CJK SC", system-ui, sans-serif`
- No display fonts for titles/brand/buttons; no remote fonts (offline single-file constraint).
- Monospace `--mono: "JetBrains Mono", "Geist Mono", "Cascadia Mono", "Cascadia Code", "SFMono-Regular", Consolas, monospace` is only for timecodes, ruler ticks, numeric inputs and confidence/duration measurements; `.font-mono` and all numeric/statistic columns use `font-variant-numeric: tabular-nums lining-nums`.
- Roles and sizes: body 14–15px/1.5; dialog body 13.5–14px/1.6–1.7; UI labels/buttons 12.5–14px; metadata minimum 11.5–12px; empty-state title 20–21px/600; inspector body 13–14px.
- Three-line HUD: current line 19px (mobile) / 22px (desktop) `font-semibold`, unsung words use `color-mix(text 44%, transparent)`, the sung part lights up via `--p` and the cobalt accent (`background-clip: text`); previous/next lines 13.5px (mobile) / 15px (desktop) `font-medium`, neutral `text/55`; footer line label and percentage are muted neutral text, progress bar is cobalt; kana ruby `rt` is 11.5px monospace with `tabular-nums`.
- Chinese headings/short lines use `text-wrap: balance` (empty-state title); body copy limits measure (empty-state description 46ch).
- No uppercase + wide tracking “template eyebrow” labels.

## Spacing and layout

- **8px base grid**: outer and module spacing uses 8 / 16 / 20 / 24 / 32px, compact groups 8 / 12px, micro spacing between icon and adjacent text 4 / 6px (`de-ai-ui` Step 1). Top bar and toolbar use 16px horizontal padding; empty-state card uses `p-5 sm:p-6` (20 / 24px); inspector sections use `px-4 py-4`; player `gap-2 sm:gap-3`, `px-3 sm:px-4`; button/input/card spacing tightens to the 8px rhythm, parallel controls are equal-width or aligned.
- Top bar 64px, toolbar 52px, inspector overlay drawer 340px, player 68px (mobile 62px); the toolbar has four semantic clusters (Lyric display / Smart correction / Beat & grid / Zoom). Spectrum and big-playhead toggles are not present.
- Fixed radius ladder: controls 6–8px, panels 8px, overlays/dialogs 10–12px, circles only for the play button, status dots and slider thumbs (`--radius-sm: 6px`, `--radius-md: 8px`, `--radius-lg: 12px`).
- Breakpoints: `sm` 640, `md` 768, `lg` 1024, `xl` 1280, `2xl` 1536, plus `min-[900px]` (toolbar button text labels), `min-[1080px]` (zoom caption) and `min-[1760px]` (toolbar hint); top-bar Audio / Lyrics text hides below 640px, zoom controls hide below 768px, top-bar history buttons hide below 640px; below 900px the toolbar keeps icons only and tightens spacing (no horizontal overflow at 320/390). Medium-width desktop windows must not lose button text when narrowed slightly.
- **Top-bar alignment contract**: the right action area (Audio / Lyrics / Undo / Redo / Export / Language / Help) is right-aligned to the top-bar right padding (16px at `sm+`, 12px narrow); the project-name area is `flex-1` and may shrink but must never pull the actions away from the right edge; the left-aligned brand and project name stay put.
- **Inspector layout contract**: at all breakpoints the inspector is an overlay drawer on the right side of the timeline region (`#timeline-shell`, `absolute inset-y-0 right-0`, width `min(340px, 92vw)`, left border and `--shadow-float`). Opening/closing only runs Motion `x:12/opacity` enter/exit; it must **not change** the width or position of top bar, toolbar, HUD, timeline or player and must not trigger timeline reflow; the drawer starts at the `#timeline` top edge below the HUD, so it never covers the toolbar, HUD or player.
- **Three-line lyric preview layout contract**: `#lyrics-hud` is a normal-flow `<section>` in `#stage` after the toolbar and before the timeline (width `calc(100% - 1rem/1.5rem)`, max 980px centered; desktop height 126px = 28+40+28+28 footer+2 border, mobile 114px = 24+36+24+28+2); `flex-none` occupies its own height and the timeline `flex-1 min-h-0` uses the rest. Previous/next lines each use one truncated line; the footer holds the line label, `scaleX` progress bar and percentage. When hidden it is removed from the DOM and the timeline moves directly under the toolbar. It must never cover the toolbar, timeline, inspector, player or empty state (Playwright asserts non-overlap with `getBoundingClientRect`).
- Touch: under `@media (pointer: coarse)` top bar/toolbar/player/dialog buttons have minimum height 44px and `.icon-control` icon buttons minimum width 44px; the page itself has no horizontal overflow.
- Viewport: `width=device-width, initial-scale=1, viewport-fit=cover`; **never `maximum-scale=1`** — preserve user zoom.

## Motion

Sources: Emil Kowalski `emil-design-eng` / `animate` / `review-animations` / `animation-performance`, Impeccable `animate.md`, Taste `motion.md`.

Tokens:

```css
--ease-out: cubic-bezier(0.23, 1, 0.32, 1);      /* enter/exit, press */
--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);  /* on-screen movement */
--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
--dur-press: 120ms; --dur-fast: 150ms; --dur-panel: 180ms; --dur-modal: 240ms;
```

- **Frequency threshold**: keyboard shortcuts and actions performed 100+ times a day get no animation; toolbar hover only changes color/border (no movement); press feedback is uniform `scale(0.97)`, 120ms ease-out (`app.css` provides it for `button:not(:disabled):not(.line-chip)`).
- **Purpose**: feedback, state indication, spatial continuity and avoiding abrupt changes only; no page-load choreography, scroll reveal or decorative bounce.
- **Curves**: no `ease-in`, no spring overshoot/bounce; UI enter/exit uses strong ease-out; toasts and progress bars use linear/ease. NumberTicker's numeric spring only affects numeric text and shows the final value directly under `prefers-reduced-motion`.
- **Timing**: Tooltip 125ms (`delayed-open`) and instant hand-off (`instant-open`); export menu 180ms enter / 120ms exit; inspector 180ms enter / 120ms exit; dialogs 240ms enter / 160ms exit; HUD line switch 180ms; toasts enter/exit on the same axis via Sonner at 2800ms default; button feedback 120ms.
- **Tooltip**: Radix Tooltip Provider configured with `delayDuration=380`, `skipDelayDuration=450`, `disableHoverableContent`: first hover opens after 380ms with `data-state="delayed-open"`; adjacent controls open instantly with `data-state="instant-open"` and no animation (`animate-none`) within the 450ms warm window; keyboard focus opens immediately; blur/leave closes immediately.
- **Export menu**: Floating UI `useFloating` + `offset(8)` + `flip` + `shift({padding:8})` + `size` keeps it inside the viewport; Motion uses the trigger corner as `transform-origin` (`bottom-end` → right top) entering with `scale(.96)+translateY(-4px)` and exiting with `scale(.97)`; keyboard open (`data-instant="true"`) skips animation and delay and focuses the first item; `Escape`/Tab/outside click closes and restores focus.
- **Dialogs**: Radix Dialog / AlertDialog + `.modal` / `.modal-overlay` CSS keyframes (centered `scale(.96)` + opacity, 240ms ease-out enter, faster 160ms ease-out exit); `role="dialog"`, `aria-modal="true"`, labelled title, Tab loop, Esc close, focus returns to the trigger; overlay has a light `backdrop-filter: blur(6px)` to signal the background is inert.
- **Inspector / HUD**: inspector uses Motion `initial x:12/opacity 0 → x:0/opacity 1` (180ms, exit 120ms); HUD lines use `AnimatePresence mode="popLayout"` for 180ms fade and ±4px movement on line change (no remount when line ID is unchanged, avoiding per-frame layout).
- **Toast**: Sonner; bottom-right (`bottom: 84px`), moved to top-right (`top: 68px`) while dialogs/clear-confirm are open to avoid covering the footer; success/error/info/warning use Lucide icons; `visibleToasts=1` avoids stacking overlap.
- **Properties**: animate `transform` / `opacity` only; progress bars (correction progress, HUD progress, playback progress, Recharts bars) use `scaleX` or `transform`; playback progress thumb uses `transform` + `cqw`, no `left/width` keyframes; Recharts bars disable animation under reduced motion.
- **Hit areas**: hover translate/Magic UI motion only on fine pointers or non-interactive decoration; touch uses `:active`.
- **Reduced motion**: under `prefers-reduced-motion: reduce`: all CSS animation durations collapse to 0.001ms; `.modal`/`.modal-overlay` animations are off and stay at opacity 1; button active translate removed; Motion components switch to opacity-only 120ms; NumberTicker shows the final value; BorderBeam is not rendered; HUD line change has no movement; BlurFade has no movement or blur.

## Interaction and accessibility

- Keyboard: the first `Tab` focus is the “Skip to timeline” link (`App.tsx` handles the click inline and focuses `#timeline`); keyboard-focused (`:focus-visible`) buttons use native Enter/Space activation and are not stolen by global shortcuts; focus left on a button after a pointer click must not swallow global shortcuts (Space, Enter, letters, Ctrl+Z etc. continue to run global commands); when a `role="slider"` is focused only arrow / Home / End / PageUp / PageDown keys belong to it, other shortcuts still work; Space on empty timeline plays/pauses (timeline `pointerdown` actively releases toolbar button focus); global shortcuts do not intercept when text inputs, contenteditable, menus or dialogs are active.
- Focus: global `:focus-visible` 2px cobalt outline + 2px offset, not transitioned; Radix FocusScope handles dialog focus loop/restore; inspector/menus/tooltips/scrollable lists are reachable.
- Every button has an accessible name; icon buttons use `aria-label`, text buttons include visible text in `aria-label`; toggles use Radix Toggle/Button + `aria-pressed`/`data-state`; export trigger keeps `aria-haspopup="menu"` / `aria-expanded` / `aria-controls`; playback progress is a custom `role="slider"` (`aria-valuenow` / `aria-valuetext`, ←/→/Home/End); zoom/volume/metronome volume use Radix Slider (thumb has `aria-label` and value).
- Icons: all `lucide-react` SVG (`aria-hidden="true"`, stroke scaled to 1.5px); no Unicode/emoji icons; `×` appears only as repeat-count text.
- Forms/labels: inspector fields use visible `<label htmlFor>`/`aria-label`; radio choices use Radix RadioGroup (card click and arrow keys both work); checkboxes use Radix Checkbox; scrollable dialog bodies and the word-order list are focusable with `tabIndex=0`.
- Contrast: axe-core (WCAG 2.0/2.1/2.2 A+AA + best-practice) reports zero violations across empty / demo / inspector / sortable / help / correction / preview (incl. shift chart) / mobile empty / mobile demo; under this palette body, muted and semantic colors are all ≥ 4.5:1 on panels/canvas.
- Touch: buttons ≥ 44px under `pointer: coarse` (see layout).

## Copy

- Verb + object for actions (Load audio, Load lyrics, Apply selected, Start correction); state feedback explains what happened and how to recover (e.g. “Local high-accuracy service not found… Check again”).
- Empty state follows the five onboarding elements: what appears, why it matters, how to start (primary/secondary buttons), visual anchor (icon + card + subtle beam), contextual help (view shortcuts and operations).
- Avoid marketing tone, exclamation marks, AI clichés and unsupported promises; local-processing boundaries are explicit in the empty state and correction dialog; the help dialog explains the three-line HUD location and non-overlap behavior. UI copy is bilingual English / Simplified Chinese and kept equally concise in both languages.

## Things we do not do

- No display fonts, no monospace as “technical” decoration, no gradient text, decorative glow, glassmorphism, single-side color bars or Unicode icons.
- No bounce/spring overshoot curves, no hover translate on frequent toolbar controls, no keyframes for menus/toggles that can be interrupted quickly (one-shot dialogs may use keyframes; menus/toasts/HUD/inspector use Motion or CSS transitions).
- No remote CDNs, remote fonts, telemetry or runtime network resources; the production build stays a single `dist/index.html` openable via `file://`; audio and lyrics are processed locally only.
- Never let the lyric preview cover other elements: the HUD is always three lines in its own flow area.
