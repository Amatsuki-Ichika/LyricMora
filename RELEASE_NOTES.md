# Release notes

Short, user-facing notes for the GitHub Releases page. The first public release uses an intro sentence plus a flat highlights list; later releases are grouped as Added / Fixed / Changed. Keep the full per-change record in [CHANGELOG.md](CHANGELOG.md); the exact release-page and README badge format is specified in [docs/RELEASE.md](docs/RELEASE.md). Write entries in English with the English UI labels.

## [Unreleased]

## [0.1.0] - 2026-12-26

LyricMora 0.1.0 is the first public release: a local-first, per-word lyric timing editor for Windows desktop and the browser.

- **Bilingual interface** — English and Simplified Chinese follow the system language and can be switched from the top bar.
- **Timeline editor** — one continuous timeline, three-line lyric preview, inspector, word-order list, beat grid, word metronome and multi-format import/export.
- **Local high-accuracy correction** — preview per-line results, keep locked and manually edited words as anchors, expand repeated phrases and tokens, and undo in one step.
- **Windows desktop app** — integrated dark title bar, single-instance mode, window-state memory and automatic local service lifecycle.
- **Offline and local** — single-file offline web build and no telemetry; audio and lyrics stay on your machine. Local high-accuracy correction requires the local Python service and model weights, which are not bundled in the release archives (see [docs/HQ_ALIGN.md](docs/HQ_ALIGN.md)).
