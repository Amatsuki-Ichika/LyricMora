# Penpot Prototype and Design Tokens

This directory contains the code-generated, directly importable Penpot prototype and design tokens built with the [official `@penpot/library`](https://www.npmjs.com/package/@penpot/library):

| File | Description |
| --- | --- |
| `lyricmora-prototype.penpot` | Multi-page Penpot prototype file, ready to import/open in Penpot |
| `lyricmora.tokens.json` | DTCG design tokens (`Mono` and `Signal Desk` themes + `$themes`), usable for Penpot Design Tokens import or code generation |
| `build.mjs` | Build script (`npm run design:penpot`) |
| `../../design/screens/` | Matching browser grayscale screenshots and neutral + cobalt final screenshots |

## Prototype pages

1. **01 Grayscale Prototype Mono**: grayscale stage using lightness and 1px structure lines only to check hierarchy, density and focus.
   - Empty State · 1440×900
   - Editor with 3-line HUD · 1440×900
   - Editor + Inspector · 1440×900 (with word-order drag list)
   - Correction Preview · 1440×900 (per-line checkboxes)
   - Correction Preview · Shift distribution · 1440×900 (Recharts shift bar chart)
   - Mobile Editor · 390×844 (three-line HUD 114px high)
2. **02 Signal Desk Final**: the same boards with the final palette — color-cast-free charcoal surfaces + single cobalt accent + low-saturation amber/dusty-rose/sage status colors (following chris-skills `de-ai-ui`).
3. **03 Design Tokens**: colors, typography, spacing, radii, motion and implementation mapping tables.

The file also includes a design token library (`addTokensLib`) and color assets (`addLibraryColor`), so both themes can be switched in Penpot's Tokens panel.

## Import into Penpot

1. Open [Penpot](https://penpot.app) (cloud or self-hosted).
2. Choose **Open / Import file** in the file list and select `lyricmora-prototype.penpot`.
3. To import tokens separately, import `lyricmora.tokens.json` in the Design Tokens panel and choose `Signal Desk` or `Grayscale First Mono` as the theme.
4. The prototype uses `Noto Sans`; if the local Penpot lacks it, Penpot will offer a replacement, and Chinese characters can be mapped to a local Chinese font.

## Regenerate

```powershell
npm run design:penpot
npm run build; npm run design:screens   # optional: regenerate grayscale/color browser screenshots and preview.png
```

The script does not use the network and needs no Docker or Penpot account; all boards, annotations and tokens are defined in `build.mjs`, and token colors follow `src/styles/tokens.css` (translucent CSS border tokens are flattened over the `#0b0b0c` canvas for the Penpot palette and token JSON). After changing design tokens or layout, update the script and regenerate.
