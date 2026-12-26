# Release notes

Short, user-facing update notes for the GitHub Releases page, grouped as Added / Fixed / Changed in the style of the CHANGELOG. Keep the full per-change record in [CHANGELOG.md](CHANGELOG.md); this file is the short release-page copy. Write entries in English with the English UI labels. The exact release-page and README badge format is specified in [docs/RELEASE.md](docs/RELEASE.md).

## [Unreleased]

## [0.1.0] - 2026-12-26

### Added

- Bilingual English / Simplified Chinese interface that follows the system language and can be switched from the top bar.
- Windows desktop app with an integrated dark title bar, single-instance mode, window-state memory and automatic local service lifecycle.
- Editor features: three-line lyric preview, word-order list, beat grid, word metronome and multi-format import/export.
- Local high-accuracy correction preview with per-line results, anchors, repeat expansion and undo.

### Fixed

- Pointer-focused buttons and sliders no longer swallow global shortcuts such as Space, Enter or letter keys.
- Opening the inspector no longer shifts the toolbar, lyric preview, timeline or player.
- Medium-width windows keep toolbar labels and zoom controls visible; the romaji button no longer overlaps neighboring controls.
- Playback timecode, lyric progress and horizontal scrolling stay smooth.

### Changed

- Smart correction uses only the local high-accuracy engine; the browser quick aligner, strength selector and engine picker were removed.
- Removed the spectrum background feature and the playhead toggle; the big playhead is always shown.
- README and release notes were shortened; detailed documentation moved to `docs/`.
- Local high-accuracy correction requires the local Python service and model weights, which are not bundled in the release archives; start the service through the desktop app or manually from `tools/hq-align` as described in [docs/HQ_ALIGN.md](docs/HQ_ALIGN.md).
