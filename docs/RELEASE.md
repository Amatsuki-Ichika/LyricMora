# Release Notes and Release Page Format

This document is the single reference for release-page copy, README badges and their preview. The release page follows the short release-notes format chosen in the design review; `design/github-preview/index.html` (built by `npm run mock:github`) is the local preview used to check it.

## Release page body

The release body is assembled in this order:

1. **Download buttons first.** A row of two shields.io `for-the-badge` buttons, each using two shades of its own hue (darker label, lighter message), linking to the release assets:

   | Button | Label color | Message color | Logo | Target |
   | --- | --- | --- | --- | --- |
   | `Windows x64 \| Download` | `1E407A` | `2F7DD1` | `windows`, white | Windows desktop archive |
   | `Offline web \| Download` | `452D7C` | `8A63D2` | `html5`, white | Offline single-file archive |

   Badge URL pattern (no `#` in colors; blue pair for Windows, violet pair for offline web):

   ```text
   https://img.shields.io/badge/Windows%20x64-Download-2F7DD1?style=for-the-badge&logo=windows&logoColor=white&labelColor=1E407A
   https://img.shields.io/badge/Offline%20web-Download-8A63D2?style=for-the-badge&logo=html5&logoColor=white&labelColor=452D7C
   ```

   Both link to the release's assets (or `/releases/latest` while the tag is not yet published).

2. **Short notes** from [RELEASE_NOTES.md](../RELEASE_NOTES.md) for the release version. The first public release uses a short intro sentence and a flat list of highlights (no `### Added` / `### Fixed` / `### Changed` headings, since there is no earlier public version to compare against). Later releases use `### Added`, `### Fixed`, `### Changed` in that order (the CHANGELOG grouping). Keep every bullet to one or two short sentences, written for users, in English with the English UI labels; leave implementation details, limits and defaults in `CHANGELOG.md`. Three to five bullets per group is typical. Tagged versions use their own section (`## [<version>] - <date>`); a release candidate without a versioned section may use `[Unreleased]`; if `RELEASE_NOTES.md` has no entry for the version, fall back to the matching `CHANGELOG.md` section instead of failing.

3. **Links last.** Add `**Full changelog**: [CHANGELOG.md](https://github.com/Amatsuki-Ichika/LyricMora/blob/main/CHANGELOG.md)` and, once a previous stable tag exists, a compare link (`compare/vPREV...vTHIS`); for the first release link the releases page. A pre-release body adds one line noting that it is a pre-release after the links. Do not list commits.

`CHANGELOG.md` stays the exhaustive, detailed record; `RELEASE_NOTES.md` is the short release-page copy. When preparing a stable release, move both files' `[Unreleased]` entries into `## [<version>] - <date>` before tagging.

## Release assets

The release page links these assets (the local mock reads the built zip sizes when present and otherwise shows illustrative sizes):

- `LyricMora-<version>-win32-x64.zip` — zip the contents of `desktop/release/LyricMora-win32-x64/` produced by `npm run desktop:package`; run `LyricMora.exe`. Python dependencies and model weights are not bundled (see [HQ_ALIGN.md](HQ_ALIGN.md) and [desktop/README.md](../desktop/README.md)). Local build output: `desktop/release/LyricMora-<version>-win32-x64.zip`.
- `LyricMora-<version>-web.zip` — zip `dist/index.html` produced by `npm run build`; open the extracted `index.html` directly in a browser. Local build output: `dist/LyricMora-<version>-web.zip`.
- Source code (zip / tar.gz) — generated automatically by GitHub for the tag.

## README header and badges

- The README header is centered in this order: app icon → `LyricMora` title → language switch (`简体中文 · English`) → one-line tagline → info badges → download buttons → centered screenshot. The language switch sits below the icon and title, centered.
- **Info badges** are informational only: small shields.io `flat-square` badges in standard shields colors (default gray label `#555` + conventional message color; no custom label color). Keep the set to five:

  | Badge | Style | Label color | Message color | Link |
  | --- | --- | --- | --- | --- |
  | CI | `flat-square` (dynamic workflow status) | default `555555` | `2EA043` (`color`, passing green) | Actions workflow |
  | Windows 10/11 x64 | `flat-square` | default `555555` | `0078D4` (Windows blue) | latest release |
  | License AGPL-3.0-or-later | `flat-square` | default `555555` | `007EC6` (shields blue) | `LICENSE` |
  | React + TypeScript + Vite + Electron | `flat-square` | default `555555` | `61DAFB` (React cyan) | React site |
  | latest release | `flat-square` (dynamic `github/v/release`) | default `555555` | `FE7D37` (`color`, shields orange) | latest release |

- **Action buttons** below the info row are the clickable ones and use `for-the-badge` with the two-shade own-hue pairs: Windows blue (`1E407A` / `2F7DD1`) and offline web violet (`452D7C` / `8A63D2`), matching the release body.
- Keep the split clear: informational badges stay small, flat and standard-colored; only the clickable download buttons use the larger two-tone treatment; no neon colors and no more than five info badges.
- The README stays short (roughly 150 lines). Put full details in `docs/`, `CONTRIBUTING.md` and the other linked documents instead of expanding the README.

## Local preview and checks

- `npm run mock:github` regenerates `design/github-preview/index.html` from `package.json` (version), `README.md`, `README.zh-CN.md`, `RELEASE_NOTES.md` and `CHANGELOG.md` (fallback when `RELEASE_NOTES.md` has no section for the current version); `index.html` is generated and git-ignored. The mock follows the browser's `prefers-color-scheme` on load (light or dark), offers the manual `Light / Dark` toggle, and switches between `Repo · README (EN)`, `Repo · README (中文)` and `Release · v<version>`.
- Before publishing, check both light and dark appearance, that the download buttons and notes fit the first screen of the release view, that badges render and links resolve, and that English prose contains no Chinese UI labels (Chinese is allowed only in the Chinese README and as the literal subject of a sentence).
