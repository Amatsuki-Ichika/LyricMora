# Security Policy

## Supported versions

| Version | Status |
| --- | --- |
| 0.1.x (`main` branch) | Security fixes supported |

## Reporting a vulnerability

If you find a security problem, do not disclose details in a public issue. Contact the maintainers privately:

1. If the repository host supports private vulnerability reporting (GitHub Security → Report a vulnerability / Security Advisory), prefer that channel;
2. Otherwise contact the maintainers privately through the contact information on their public profile and include `[SECURITY]` in the subject.

Please include as much of the following as possible:

- affected version/commit and component (frontend, static server, `tools/hq-align`);
- reproduction steps and impact;
- possible fix suggestions, if any.

We will reply as soon as we can confirm the issue, and credit you after a fix is released if you wish.

## Privacy and security boundaries by design

- **Local processing**: the LyricMora frontend has no backend accounts or cloud sync; browser and desktop builds only talk to the local machine at `127.0.0.1:8765` (when using local high-accuracy correction). Audio and lyrics must never be sent to any external host.
- **Desktop shell (Electron)**: the privileged `app://lyricmora/` protocol serves only `dist/index.html`; the window enables `contextIsolation` and `sandbox`, disables `nodeIntegration`, blocks in-window navigation and new windows, and terminates the high-accuracy child process started by the shell on `before-quit`. The shell only locates Python and models locally and downloads no network resources.
- **Build and dependencies**: `npm run build` inlines all frontend scripts and styles into `dist/index.html` without remote scripts, fonts or images; npm dependencies come from public packages and are used at build/dev/test time. `tools/hq-align/server.py` serves the built `dist/index.html` directly when present.
- **Temporary files**: `tools/hq-align/server.py` writes uploaded audio to the system temp directory and deletes it in `finally` after the request completes (success or failure).
- **Caches and persistence**: vocal separation results are cached in `tools/hq-align/.cache/`; browser sessions live in local `localStorage` and IndexedDB. Clearing the project removes the local audio cache; to fully clean up, delete `.cache/` and clear site data manually.
- **Local service exposure**: the high-accuracy service binds to `127.0.0.1` by default. Do not change it to `0.0.0.0` or expose it to public/untrusted networks through port forwarding. The server enables permissive CORS so `file://` pages can reach it, which means other local web pages may be able to access the port; on shared machines, stop the service when finished.
- **Third-party models**: model weights load from local directories and are never downloaded automatically; obtain them from trusted sources and follow their licenses.
- **In scope**: command/argument injection, path traversal, arbitrary file read/write, server-side resource exhaustion, dependencies or telemetry that upload audio to external hosts, and defects that bypass the local-processing constraints.

## Out of scope

- Copyright or accuracy issues caused by community lyric/audio content itself (report as a normal issue);
- access resulting from users exposing the local service to public networks;
- browser environments without installed security updates.
