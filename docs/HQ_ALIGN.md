# Local High-Accuracy Per-Word Alignment Engine

`tools/hq-align` is LyricMora's local high-accuracy backend (the only smart-correction engine; it requires the local service to run): it sends the user's WAV and the current project lyrics to a FastAPI service, performs vocal separation and per-word alignment on this machine, and returns suggested start/end times for every word plus detected repeats. **No audio or lyric data ever leaves this machine.**

## 1. Layout and models

```text
tools/hq-align/
├── server.py               # FastAPI: /api/ping, /api/align, static file mount
├── engine.py               # alignment core
├── requirements.txt        # Python dependencies
├── models/                 # not tracked; place manually
│   ├── ja-ctc/             # Wav2Vec2 Japanese CTC (transformers format)
│   ├── demucs/             # htdemucs (htdemucs.yaml + 955717e8-8726e21a.th)
│   └── mms/
│       └── checkpoints/model.pt   # Meta MMS_FA multilingual forced-alignment model
└── .cache/                 # not tracked; 16k vocal waveforms as .npy keyed by audio hash
```

See `requirements.txt` for Python dependency versions (development environment: Python 3.12 + torch 2.14 cu126; without CUDA it falls back to CPU, but Demucs and inference get noticeably slower).

Model notes (follow each model's original license):

- `ja-ctc`: Japanese Wav2Vec2 CTC model (transformers directory layout).
- `demucs`: `htdemucs` weights and YAML.
- `mms`: checkpoint for `torchaudio` MMS_FA (`model.pt`, loaded with the `torchaudio.pipelines.MMS_FA` structure).

## 2. Service API

Start:

```powershell
cd tools/hq-align
python -m uvicorn server:app --host 127.0.0.1 --port 8765
```

The desktop app (Electron) automatically finds a Python environment in this order: `LYRICMORA_PYTHON` → `config.json` `python` → `python-path.txt` → `hqDir/.venv` → project `.venv` → `py -3.12` / `py -3` / `python` / `python3`, and starts the service in the background, stopping it on exit. Without a complete Python environment the desktop app still opens and edits lyrics, but **Correct** shows that the local high-accuracy service is not connected (the dialog offers **Check again**). `启动高精度修正.bat` uses its own order — `LYRICMORA_PYTHON` → project `.venv` → `tools/hq-align/.venv` → `tools/hq-align/python-path.txt` → `python` — and validates that `uvicorn / fastapi / multipart` import before starting, avoiding `No module named uvicorn`. The packaged desktop app reads optional `{"python": "…", "hqDir": "…"}` from `%APPDATA%\LyricMora\config.json`, or discovers code and models from a sibling `tools/hq-align` next to the repository/extracted directory; when the bundled sources are staged under `%APPDATA%\LyricMora\hq-align`, place models in `%APPDATA%\LyricMora\hq-align\models`.

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/ping` | Returns `{ok, error, device}`; `ok` means models are loaded. |
| `POST` | `/api/align` | `multipart/form-data`: `audio` (WAV file) + `project` (JSON string). Returns `{updates, repeats, stats, engine}`. |
| `GET` | `/` | Serves the frontend page from the explicit `dist/` directory when `dist/index.html` exists (no static fallback otherwise). |

`project` only needs `lines[].words[]` with `{id, text, start, end, locked?, manual?}`; the frontend converts the current AudioBuffer to 16-bit WAV before uploading. The server writes uploads to the system temp directory and deletes them in `finally` after the request.

### Response structure

```jsonc
{
  "updates": [
    {
      "id": "w_...",
      "lineId": "l_...",
      "start": 12.345,
      "end": 12.567,
      "conf": 0.85,
      "shift": 0.034,
      "moved": true,
      "anchor": false,
      "source": "mms" // mms | en_mms | ctc | prior | repeat | keep | anchor | punct
    }
  ],
  "repeats": [
    {
      "lineId": "l_...",
      "kind": "tokens",       // omitted for whole-line repeats
      "count": 5,
      "conf": 0.95,
      "groups": [{"text": "注", "count": 5, "start": 48.98, "end": 50.09}],
      "words": [{"id": "...", "text": "注", "start": 48.98, "end": 49.21, "repeat": 1}]
    }
  ],
  "stats": {
    "lines": 46, "words": 463, "changed": 463, "moved": 444,
    "anchors": 0, "coverage": 0.726, "mms": 152,
    "repeats": 2, "repeatWords": 16,
    "globalShift": 0.0624, "mode": {"ctc": 4, "mms": 39, "keep": 3}
  },
  "engine": "ctc"
}
```

`anchors` (`locked` or `manual`) keep their original start/end times in the output with `source = "anchor"`.

## 3. Alignment flow

### 3.1 Vocal separation and cache

`Aligner.vocals()`:

1. Uses the first 20 hex chars of the audio file's byte SHA-1 as the cache key; on a hit in `.cache/<hash>.vocals16.npy` it returns the 16kHz mono vocal track directly.
2. On a miss it decodes the audio, converts to stereo for Demucs `htdemucs` separation, takes the `vocals` stem, resamples to 16kHz and writes the cache.
3. If Demucs is unavailable or fails, it falls back to the mono original mix and continues alignment.

> The cache key is based on the **uploaded WAV bytes**. The browser usually produces identical WAV bytes for the same audio; changing audio files or export sample rates may create a new cache. Delete the matching `.npy` to force re-separation.

### 3.2 Global offset and line context

- `align_project()` preprocesses each line first: it identifies meaningful words (excluding punctuation/special symbols), classifies lines into Japanese, English or mixed, and extracts the input timing shape and inter-line boundaries.
- The first pass tries MMS and Japanese CTC over multiple windows (`_compute_line_raw`) per line to estimate initial candidates for each word; then the median of all candidate shifts becomes `global_shift` to absorb the global offsets common in community LRC files.
- `_build_onset_peaks()` precomputes full-song onset peaks (time, strength) from the vocals for repeat detection and onset refinement.

### 3.3 Two acoustic models

| Model | Role |
| --- | --- |
| **Japanese Wav2Vec2 CTC** (`ja-ctc`) | Converts Japanese lyrics to kana/reading tokens with `pykakasi`, aligns with CTC frame posteriors and yields pure-Japanese per-word boundaries. |
| **Multilingual MMS_FA** (`mms`) | Forced-aligns English words and romanized Japanese; splits mixed lines by language and aligns each segment. |
| **Self-similarity / repeat priors** (`vocal_groups`, `detect_repeats`, `find_repeat_prior`) | Matches short phrases that occur multiple times in the audio; whole-line repeats expand into multiple passes; `_fix_compressed_pairs` fixes adjacent word pairs compressed to near-zero duration. |

The alignment window for a line is not simply `[current line start, next line start]`: `_robust_rows()` calls the model repeatedly over several perturbed windows and selects by within-line consistency and model score, reducing the chance that a single window grabs a syllable from an adjacent line.

### 3.4 Fusion and constraints

`_fusion_word()` fuses CTC, MMS and input priors by model-evidence weight and confidence; `_pick_start()` uses acoustic consensus when multiple candidates agree. `_align_ctx()` / `_apply_constraints()` guarantee:

- word starts increase monotonically within a line and respect `MIN_DUR = 0.008s`;
- no overlap with adjacent lines, line end or the previous line's last word;
- punctuation/unsingable characters are placed at their input relative offset + `global_shift`;
- English and mixed lines try wider windows to capture actual English segments;
- scaling and window selection consider the input timing shape, but never treat input times as ground truth.

### 3.5 Second pass: line-end silence trimming and token-repeat expansion

Both are common problems in community per-word lyrics and are handled together in `align_project()` after fusion:

**Line-end vocal end detection (fixing a long silence stretched into one word lasting seconds)**

- `_frame_rms()` / `_trailing_vocal_end()` compute vocal RMS per frame: starting near the last word's start, if a quiet segment lasting ≥0.30s appears before the line-end boundary, the last active frame is returned as the vocal end.
- When the simulated line-end window clearly exceeds the vocal end (`te - v_end > 0.6s`), it computes a trimmed window `te_trim`. If the gap exceeds 2s it uses the trimmed window directly; otherwise it compares the MMS average alignment score of the wide and trimmed windows and only trims when the trimmed score is better. This trims genuine long silences without hurting normal short pauses.
- In the output, if the trail branch fired, the last word's `end` is limited near `trail_end + 0.05` to avoid artificial overlong tail words.

**Token-repeat expansion (fixing original LRC writing a phrase once while it is sung several times)**

- Only applies to lines not already handled by whole-line repeat logic, with no anchors and at least two meaningful words.
- Generic candidate conditions:
  1. single-character Japanese word (excluding sokuon `っ/ッ`);
  2. first-pass provisional duration ≥ 0.55s and input span > 0.45s;
  3. estimate repeat count `k = round(input span / clamp(average input step, 0.205, 0.34))` from this line's average input step, accepting only `5 ≤ k ≤ 8`;
  4. pick exactly `k` onset peaks inside the candidate window with dynamic programming (`_onset_chain_exact`, target spacing 0.23s, penalizing departure from uniform spacing), requiring a sufficiently long chain window;
  5. check consonant noise evidence before each peak with STFT spectral flatness (`_peak_noise_flatness`), requiring at least 75% of peaks to pass the threshold, which rules out sustained vowels/long notes (e.g. 「冥」「体」) false positives.
- If a line contains multiple repeat blocks (e.g. `注×5 ... キ×5`), free words between blocks are relocated with the remaining onset peaks (`_pick_onset_peaks` + 0.04s pre-shift compensation), and the line end uses VAD `trail_end` as final end.
- Output sets `repeats[].kind = "tokens"` with `groups` (consecutive repeat group summaries) and full `words`; the frontend preview expands the line before applying.

> The mechanism is driven only by audio evidence and timing structure; it contains no special cases for song names, lyrics or timestamps.

## 4. Accuracy, determinism and regression

Observed results on two local test songs during development (see the regression table in `AGENTS.md`):

- `p.h.` (Japanese fast song) lines 10–18 vs. partial manual reference (89 words, including the 17-word expansion on line 15): start MAE ≈ 0.024s, max ≈ 0.220s; line-end error MAE ≈ 0.026s; the line 36 long-silence issue is fixed to a reasonable line length of about 1.9s; lines 15 and 37 automatically expand `注×5、キ×5`.
- `Telephone` (Japanese/English mixed song) full song, 526 matched starts: MAE ≈ 0.038s, 93.2% within 100ms, 99.05% within 200ms, max 0.276s.
- Same input in two independent Python processes: identical update counts, 0 differences in start/end times.
- Anchor test: marking the first lines as `manual` then running produces 0 changes to any anchor start/end time.

Regression notes:

- The manual correction file is the only reliable ground truth; community LRC or automatic output is not ground truth.
- When the full manual reference for a test song only covers some lines, do not evaluate accuracy on unverified lines.
- After changing thresholds/weights, rerun at least the two song types above (mixed and monolingual fast song) and additionally check: anchors unchanged, repeated runs identical, no overfitted special cases introduced.
- The engine has no random sampling; output should be bit-identical. If new dependencies/logic introduce nondeterminism, fix it with fixed ordering and deterministic algorithms first.

## 5. Known limitations

- Acoustic models may still drift on extreme reverb, strong harmonies or buried vocals; manually audition low-confidence lines.
- Token-repeat detection requires at least 5 repeats and sufficient onset/consonant evidence; fewer repeats (e.g. 2–4) or legato repeats are not expanded yet.
- Free words between repeat blocks within a line are only approximately located from onset peaks; complex fast passages may be tens of milliseconds off.
- Line-end VAD uses RMS energy, so very quiet whisper tails may be cut early; trimming only triggers on clearly long silences.
- First Demucs separation time depends on the GPU; without CUDA it is much slower, but correctness is unaffected.
