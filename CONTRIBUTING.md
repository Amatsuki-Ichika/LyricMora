# Contributing

Thank you for helping improve LyricMora! Bug reports, alignment accuracy work, UI polish and documentation improvements are all welcome.

## Before you start

1. Read [`README.md`](README.md), [`DESIGN.md`](DESIGN.md), [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) and [`docs/HQ_ALIGN.md`](docs/HQ_ALIGN.md).
2. Search existing issues to avoid duplicates.
3. For larger changes, open an issue to discuss the approach before sending a PR.
4. By participating you agree to follow [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md).
5. Read the “License” section below: submitting a contribution means you agree to license it under AGPL-3.0-or-later.

## Development setup

### Frontend

The frontend uses React 19 + TypeScript + Vite 8 + Tailwind CSS v4; the legacy continuous timeline and audio/format engines stay in `js/` and are bundled by Vite.

```powershell
npm install
npm run dev        # http://127.0.0.1:8791 (hot reload)
npm run build      # single-file offline build dist/index.html, opens directly from file://
```

Keep `npm run build` self-contained (all scripts and styles inlined) so it runs without a server. Do not add remote CDNs, remote fonts or runtime network resources. `npm run build:web` is only a fallback multi-file static build.

### Local high-accuracy service (optional)

```powershell
pip install -r tools/hq-align/requirements.txt
cd tools/hq-align
python -m uvicorn server:app --host 127.0.0.1 --port 8765
```

Model weights must be placed under `tools/hq-align/models/` as described in [`docs/HQ_ALIGN.md`](docs/HQ_ALIGN.md) and are not distributed with the repository. When `dist/index.html` exists the service also serves the editor page.

### Browser acceptance and Storybook (optional)

Requires Node.js 20.19+ or 22.12+ (Vite 8) and Playwright Chromium:

```powershell
npm install
npx playwright install chromium   # if no browser is installed locally
npm run test:ui                   # npm run build, then Playwright + axe + file:// build check
npm run build-storybook           # when component states or stories change
npm run design:penpot             # when design tokens/layout change, regenerate Penpot prototype and tokens
```

## Code conventions

- **React frontend (`src/`)**: TypeScript + TSX; state is subscribed through `useApp(selector)` from `src/store.ts`; actions live in `actions` in `src/app/controller.ts`. Keep presentational components pure (e.g. `LyricsHudView`, `EmptyStateView`, `PreviewDialogView`) so Storybook and reuse stay simple.
- **Component library**: `src/components/ui/` contains copied and adapted shadcn/ui-style components (Radix UI) using `cn()` + `cva` + `data-slot`; icons come from `lucide-react`; overlays, motion, toasts, drag and drop and charts use Floating UI, Motion, Sonner, dnd-kit and Recharts respectively. Do not add a second UI framework or remote resources.
- **Design tokens**: colors, fonts, radii, shadows and easing live in `src/styles/tokens.css` and are exposed as utilities through Tailwind `@theme inline` in `src/styles/app.css`. Colors and texture follow chris-skills `de-ai-ui`: neutral charcoal grayscale + a single cobalt accent (≤5% area) + low-saturation amber/dusty-rose/sage states. Do not add colored group fills, colored card borders or colored chrome gradients. When adding or changing colors, validate hierarchy first in `[data-theme="mono"]` (grayscale only), then update `:root`, and sync `design/penpot/build.mjs` and `src/stories/Foundations.stories.tsx`. Keep the 8px spacing rhythm, Lucide 1.5px linear icons, `tabular-nums` numbers and concise, real copy; no emoji, no exclamation marks, no decorative glow/glass blur and no isolated hard-coded colors.
- **Legacy engines (`js/`)**: `formats.js`, `romaji.js`, `beat.js`, `audio.js`, `timeline.js` keep the IIFE + `"use strict"` + `var/function` + `window.*` style and are imported by `src/legacy/legacy.ts`; do not mix in ESM `import/export` or add UI logic. User-facing strings go through the `window.LyricMoraI18n` bridge with the `tr()` helper, not hard-coded Chinese/English.
- **Single-file offline constraint**: `dist/`, `storybook-static/`, `node_modules/` are not committed (see `.gitignore`); `design/penpot/*.penpot`, `design/penpot/lyricmora.tokens.json`, `design/screens/*.png` are intentional design deliverables.
- **Python**: compatible with Python 3.12; prefer pure functions and determinism for new logic so regressions are reproducible; the service layer converts exceptions to JSON errors.
- **Performance**: playback ticks never rebuild timeline React DOM; high-frequency updates only touch `transform` / Canvas / CSS variables; avoid writing `width`/`left` in playback or drag frames.
- **Three-line HUD contract**: `LyricsHud` always shows previous / current / next line in flow between the toolbar and timeline (126px desktop, 114px mobile) and must never cover the toolbar, timeline, inspector, player or empty state; changes must pass the geometry assertions in `tests/smoke.spec.js`.
- **Language and copy**: documentation is English-first (with an additional Chinese README); the interface is bilingual English / Simplified Chinese; both dictionaries live in `src/lib/i18n.ts` and every user-facing string must have both translations. Code identifiers and comments are English; comments explain non-obvious “why” only.

## Commit conventions

- Keep each PR focused on one topic; avoid unrelated refactors.
- Use [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/):
  - `feat: add a feature`
  - `fix: fix a bug`
  - `docs: documentation changes`
  - `style: visual/style-only changes`
  - `refactor: behavior-preserving refactor`
  - `test: test changes`
  - `chore: build/dependencies/misc`
- Behavior changes must update `[Unreleased]` in `CHANGELOG.md` and the related documentation.

## Checklist

Before sending a PR, please confirm at least:

- [ ] `npm run typecheck` passes without errors
- [ ] `npm run check:js` passes (legacy engine syntax, when `js/*.js` changed)
- [ ] `npm run build` passes and `dist/index.html` opens directly via `file://`
- [ ] `npm run test:ui` passes (Playwright + axe-core + `file://` build check), and you exercised the page at desktop and narrow widths with no console errors
- [ ] For UI interaction/component-state changes: check `DESIGN.md`, update or add the matching story under `src/stories/`, and `npm run build-storybook` passes
- [ ] For design token/layout changes: run `npm run design:penpot` and refresh grayscale/color screenshots under `design/screens/`
- [ ] For alignment engine changes: `python -m py_compile tools/hq-align/*.py` passes, rerun regressions and baselines, and verify anchors stay untouched and repeated runs are identical
- [ ] Do not commit `dist/`, `storybook-static/`, `node_modules/`, model weights, `.cache/`, audio, lyric previews (`*.ctc-preview.lrc`), test artifacts or `.env`
- [ ] Privacy constraints are preserved: audio and lyrics are still processed locally only
- [ ] New dependencies are AGPL-3.0-or-later compatible and `NOTICE.md` is updated when needed
- [ ] For user-facing changes, add a short entry under `[Unreleased]` in `RELEASE_NOTES.md` following [docs/RELEASE.md](docs/RELEASE.md)

## Releases

Release-page copy follows the short release-notes format specified in [docs/RELEASE.md](docs/RELEASE.md) (check it with `npm run mock:github`):

- The release body starts with two shields.io `for-the-badge` download buttons (Windows x64, offline web; same-hue two-tone pairs, darker left, lighter right), followed by the version's short notes from `RELEASE_NOTES.md` — a flat highlights list for the first public release, and `### Added` / `### Fixed` / `### Changed` sections for later releases — then the full changelog link and (when a previous stable tag exists) a compare link.
- Keep `RELEASE_NOTES.md` to short, user-facing English bullets with English UI labels; the exhaustive record stays in `CHANGELOG.md`.
- Before tagging a stable release, move the `[Unreleased]` sections of both `CHANGELOG.md` and `RELEASE_NOTES.md` into `## [<version>] - <date>`, then run `npm run mock:github` and check the README (EN / 中文) and Release views in light and dark themes.

## License

LyricMora is released under the [GNU Affero General Public License v3.0 or later](LICENSE) (`AGPL-3.0-or-later`), Copyright (C) 2026 LyricMora contributors.

- Submitting a pull request, patch or snippet means you agree that your contribution is licensed under `AGPL-3.0-or-later` without a separate CLA (inbound = outbound).
- Only submit content you have the right to contribute; **do not submit full copyrighted lyrics, audio files, model weights or screenshots/logs containing other people's private information**. Use original or properly licensed short sample lyrics for examples.
- If your contribution adapts third-party code, state the source and license in the PR and make sure it is compatible with AGPL-3.0-or-later.
- If you make a modified LyricMora available as a network service, AGPL section 13 requires you to offer the corresponding source code to those users; deployers are responsible for meeting that obligation.

## Reporting issues

Please include as much of the following as possible:

- reproduction steps and expected result;
- browser version, operating system; for correction issues include CPU/GPU and whether CUDA is used;
- public sample lyrics and audio clips (never content you cannot share);
- console/service logs and screenshots.

## Security and privacy

Do not paste personal audio, private lyric files or local paths with sensitive information into public issues. Report security vulnerabilities as described in [`SECURITY.md`](SECURITY.md).
