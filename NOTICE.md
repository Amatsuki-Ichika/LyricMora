# Notices

## LyricMora

LyricMora — Copyright (C) 2026 LyricMora contributors

LyricMora is free software: you can redistribute it and/or modify it under
the terms of the GNU Affero General Public License as published by the Free
Software Foundation, either version 3 of the License, or (at your option)
any later version.

LyricMora is distributed in the hope that it will be useful, but WITHOUT ANY
WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR
A PARTICULAR PURPOSE. See the [`LICENSE`](LICENSE) file for the full text of
the GNU Affero General Public License v3.0.

The table below lists third-party components used by the project. All of them
are distributed under licenses compatible with AGPL-3.0-or-later; model
weights and third-party audio/lyrics are **not** distributed with this
repository and remain subject to their own licenses.

## Lucide icons

The interface uses [Lucide](https://lucide.dev) icons through `lucide-react`
(version 1.94.0), including icons derived from the Feather project. The
following license and notice apply to those icons.

Source: https://github.com/lucide-icons/lucide

```
ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

---

The following Lucide icons are derived from the Feather project:

airplay, alert-circle, alert-octagon, alert-triangle, aperture, arrow-down-circle, arrow-down-left, arrow-down-right, arrow-down, arrow-left-circle, arrow-left, arrow-right-circle, arrow-right, arrow-up-circle, arrow-up-left, arrow-up-right, arrow-up, at-sign, calendar, cast, check, chevron-down, chevron-left, chevron-right, chevron-up, chevrons-down, chevrons-left, chevrons-right, chevrons-up, circle, clipboard, clock, code, columns, command, compass, corner-down-left, corner-down-right, corner-left-down, corner-left-up, corner-right-down, corner-right-up, corner-up-left, corner-up-right, crosshair, database, divide-circle, divide-square, dollar-sign, download, external-link, feather, frown, hash, headphones, help-circle, info, italic, key, layout, life-buoy, link-2, link, loader, lock, log-in, log-out, maximize, meh, minimize, minimize-2, minus-circle, minus-square, minus, monitor, moon, more-horizontal, more-vertical, move, music, navigation-2, navigation, octagon, pause-circle, percent, plus-circle, plus-square, plus, power, radio, rss, search, server, share, shopping-bag, sidebar, smartphone, smile, square, table-2, tablet, target, terminal, trash-2, trash, triangle, tv, type, upload, x-circle, x-octagon, x-square, x, zoom-in, zoom-out

The MIT License (MIT) (for the icons listed above)

Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Frontend stack

The production frontend bundles the following third-party packages. They are
installed from npm and their full license texts are shipped inside each
package in `node_modules/`.

| Package / project | License | Usage |
| --- | --- | --- |
| [React](https://react.dev) / React DOM | MIT | UI runtime |
| [Vite](https://vite.dev) + `@vitejs/plugin-react` | MIT | dev server and single-file production build (build-time only) |
| [vite-plugin-singlefile](https://github.com/richardtallent/vite-plugin-singlefile) | MIT | inlines scripts and styles into the single `dist/index.html` (build-time only) |
| [Tailwind CSS](https://tailwindcss.com) + `@tailwindcss/vite` | MIT | utility CSS and design tokens mapping |
| [tw-animate-css](https://github.com/Wombosvideo/tw-animate-css) | MIT | small enter/exit animation utilities |
| [shadcn/ui](https://ui.shadcn.com) | MIT | component source patterns adapted into `src/components/ui/` |
| [Radix UI](https://www.radix-ui.com) primitives | MIT | Dialog, AlertDialog, Tooltip, Slider, RadioGroup, Checkbox, Tabs, Toggle, Label, Separator, Slot |
| [Lucide](https://lucide.dev) (`lucide-react`) | ISC | interface icons (see the Lucide notice above) |
| [Motion](https://motion.dev) | MIT | inspector, HUD, menu and dialog-supporting motion |
| [Magic UI](https://magicui.design) | MIT | NumberTicker, BlurFade and BorderBeam adapted in `src/components/magicui/` |
| [Floating UI](https://floating-ui.com) | MIT | export menu positioning (offset/flip/shift/size) |
| [Sonner](https://sonner.emilkowal.ski) | MIT | toast notifications |
| [dnd-kit](https://dndkit.com) | MIT | sortable word-order list in the inspector |
| [Recharts](https://recharts.org) | MIT | correction shift bar chart |
| [Storybook](https://storybook.js.org) | MIT | component workshop (development only) |
| [Electron](https://www.electronjs.org) | MIT | desktop shell runtime (packaged Windows app; includes Chromium/Node third-party notices in `LICENSES.chromium.html`) |
| [class-variance-authority](https://cva.style), [clsx](https://github.com/lukeed/clsx), [tailwind-merge](https://github.com/dcastil/tailwind-merge) | MIT | component class composition |
| [@penpot/library](https://www.npmjs.com/package/@penpot/library) | MPL-2.0 | build-time generator for `design/penpot/*.penpot` (not bundled into the app) |
| [Playwright](https://playwright.dev) + [axe-core](https://github.com/dequelabs/axe-core) | Apache-2.0 / MPL-2.0 | browser and accessibility acceptance tests (development only) |

Magic UI components were copied from `magicuidesign/magicui` and adapted:
NumberTicker displays its value from React state and honours reduced motion;
BlurFade drops spatial/filter motion under `prefers-reduced-motion`; BorderBeam
uses the Signal Desk CSS variables and is hidden under reduced motion.
