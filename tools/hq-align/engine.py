"""Local high-accuracy lyric aligner.

Separates vocals with Demucs, then aligns each line by combining Japanese CTC,
multilingual MMS forced alignment on language-specific runs, repeated-motif
self-similarity, repeated-phrase detection and the input line's timing shape.
Everything runs on the local machine; the browser app talks to this through
server.py.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import tempfile
from pathlib import Path

import numpy as np
import soundfile as sf
import torch
import torchaudio
from pykakasi import kakasi
from transformers import Wav2Vec2ForCTC, Wav2Vec2Processor

try:
    import librosa
except Exception:  # noqa: BLE001
    librosa = None

ROOT = Path(__file__).resolve().parent
MODEL_DIR = ROOT / "models" / "ja-ctc"
DEMUCS_DIR = ROOT / "models" / "demucs"
MMS_DIR = ROOT / "models" / "mms"
CACHE_DIR = ROOT / ".cache"
MIN_DUR = 0.008
TEXT_RE = re.compile(r"[0-9A-Za-z぀-ヿ㐀-䶿一-鿿가-힯]")
JP_RE = re.compile(r"[぀-ヿ㐀-䶿一-鿿가-힯]")
LATIN_RE = re.compile(r"[A-Za-z]")
SPECIAL = set("っッー・？!?…()（）&、。，．,.")
MMS_CHARS = set("abcdefghijklmnopqrstuvwxyz'")

# kana -> romaji used only for the multilingual aligner.  Readings still come
# from pykakasi with the full line as context; this table only converts the
# resulting kana one mora at a time so every romanized token can be tied back
# to the lyric word that produced it.
HIRA_ROMAJI = {
    "あ": "a", "い": "i", "う": "u", "え": "e", "お": "o",
    "か": "ka", "き": "ki", "く": "ku", "け": "ke", "こ": "ko",
    "が": "ga", "ぎ": "gi", "ぐ": "gu", "げ": "ge", "ご": "go",
    "さ": "sa", "し": "shi", "す": "su", "せ": "se", "そ": "so",
    "ざ": "za", "じ": "ji", "ず": "zu", "ぜ": "ze", "ぞ": "zo",
    "た": "ta", "ち": "chi", "つ": "tsu", "て": "te", "と": "to",
    "だ": "da", "ぢ": "ji", "づ": "zu", "で": "de", "ど": "do",
    "な": "na", "に": "ni", "ぬ": "nu", "ね": "ne", "の": "no",
    "は": "ha", "ひ": "hi", "ふ": "fu", "へ": "he", "ほ": "ho",
    "ば": "ba", "び": "bi", "ぶ": "bu", "べ": "be", "ぼ": "bo",
    "ぱ": "pa", "ぴ": "pi", "ぷ": "pu", "ぺ": "pe", "ぽ": "po",
    "ま": "ma", "み": "mi", "む": "mu", "め": "me", "も": "mo",
    "や": "ya", "ゆ": "yu", "よ": "yo",
    "ら": "ra", "り": "ri", "る": "ru", "れ": "re", "ろ": "ro",
    "わ": "wa", "を": "o", "ん": "n", "ゔ": "vu",
    "ぁ": "a", "ぃ": "i", "ぅ": "u", "ぇ": "e", "ぉ": "o",
    "ゃ": "ya", "ゅ": "yu", "ょ": "yo", "ゎ": "wa", "ゐ": "i", "ゑ": "e",
}
HIRA_DIGRAPH = {
    "きゃ": "kya", "きゅ": "kyu", "きょ": "kyo",
    "しゃ": "sha", "しゅ": "shu", "しょ": "sho",
    "ちゃ": "cha", "ちゅ": "chu", "ちょ": "cho",
    "にゃ": "nya", "にゅ": "nyu", "にょ": "nyo",
    "ひゃ": "hya", "ひゅ": "hyu", "ひょ": "hyo",
    "みゃ": "mya", "みゅ": "myu", "みょ": "myo",
    "りゃ": "rya", "りゅ": "ryu", "りょ": "ryo",
    "ぎゃ": "gya", "ぎゅ": "gyu", "ぎょ": "gyo",
    "じゃ": "ja", "じゅ": "ju", "じょ": "jo",
    "びゃ": "bya", "びゅ": "byu", "びょ": "byo",
    "ぴゃ": "pya", "ぴゅ": "pyu", "ぴょ": "pyo",
    "うぃ": "wi", "うぇ": "we", "うぉ": "wo",
    "てぃ": "ti", "でぃ": "di", "とぅ": "tu", "どぅ": "du",
    "つぁ": "tsa", "つぃ": "tsi", "つぇ": "tse", "つぉ": "tso",
    "ふぁ": "fa", "ふぃ": "fi", "ふぇ": "fe", "ふぉ": "fo",
    "ゔぁ": "va", "ゔぃ": "vi", "ゔぇ": "ve", "ゔぉ": "vo",
    "しぇ": "she", "じぇ": "je", "ちぇ": "che",
}



def _clamp(v, lo, hi):
    return max(lo, min(hi, v))


def _is_special(text: str) -> bool:
    t = (text or "").strip()
    if not t:
        return True
    if LATIN_RE.search(t):
        return True
    if not JP_RE.search(t):
        return True
    return t in SPECIAL


def _is_jp(ch: str) -> bool:
    o = ord(ch)
    return (0x3040 <= o <= 0x30FF) or (0x4E00 <= o <= 0x9FFF) or (0x3400 <= o <= 0x4DBF) or ch in "々ー"


def _to_hira(ch: str) -> str:
    if len(ch) != 1:
        return ch
    o = ord(ch)
    if 0x30A1 <= o <= 0x30F6:
        return chr(o - 0x60)
    return ch


def _hira_romaji(seq: str):
    """Romanize one kana run, returning one entry per mora."""
    out = []
    i = 0
    while i < len(seq):
        ch = _to_hira(seq[i])
        pair = "".join(_to_hira(c) for c in seq[i:i + 2])
        if ch == "っ":
            nxt = _to_hira(seq[i + 1:i + 2])
            r = HIRA_DIGRAPH.get(nxt) or HIRA_ROMAJI.get(nxt, "")
            out.append(r[0] if r else "")
            i += 1
            continue
        if ch == "ー":
            out.append(out[-1][-1] if out and out[-1] else "a")
            i += 1
            continue
        if pair in HIRA_DIGRAPH:
            out.append(HIRA_DIGRAPH[pair])
            i += 2
            continue
        if ch in HIRA_ROMAJI:
            out.append(HIRA_ROMAJI[ch])
            i += 1
            continue
        # unknown kana: keep the romanizable part if any
        out.append("")
        i += 1
    return out


def _line_chars(words: list[dict]):
    text = ""
    char_word = []
    for wi, w in enumerate(words):
        for ch in str(w.get("text") or ""):
            if _is_jp(ch) or LATIN_RE.match(ch):
                text += ch
                char_word.append(wi)
    return text, char_word


def _word_kind(text: str) -> str:
    t = str(text or "")
    if LATIN_RE.search(t):
        return "en"
    if any(_is_jp(c) for c in t):
        return "jp"
    return "punct"


MEANING_RE = re.compile(r"[0-9A-Za-zぁ-ゖゝ-ゟァ-ヺー-ヿ㐀-䶿一-鿿々]")


def _classify_word(text: str) -> str:
    t = str(text or "")
    if not MEANING_RE.search(t):
        return "punct"
    if LATIN_RE.search(t):
        return "en"
    return "jp"


def _median(vals):
    vals = sorted(vals)
    n = len(vals)
    if n == 0:
        return None
    if n % 2:
        return vals[n // 2]
    return 0.5 * (vals[n // 2 - 1] + vals[n // 2])


def _complete_rows(rows, n):
    if not rows or len(rows) < n or any(k not in rows for k in range(n)):
        return False
    for i in range(1, n):
        if rows[i]["start"] < rows[i - 1]["start"] + MIN_DUR:
            return False
    return True


def _clipped_rows(rows, n, b):
    if not _complete_rows(rows, n):
        return True
    last = rows[n - 1]
    return last["start"] >= b - 0.10 and (last["end"] - last["start"]) < 0.15


def _pick_start(cands):
    if not cands:
        return None, "none"
    if len(cands) == 1:
        return cands[0][1], cands[0][0]
    vals = [c[1] for c in cands]
    if len(cands) == 2:
        if abs(vals[0] - vals[1]) > 0.12:
            acoustic = [c for c in cands if c[0] != "base"]
            if acoustic:
                return acoustic[0][1], acoustic[0][0]
        return (vals[0] + vals[1]) / 2, "avg"
    base = cands[0][1]
    acoustics = [c for c in cands[1:] if c[0] != "base"]
    if len(acoustics) >= 2:
        av = [c[1] for c in acoustics]
        if ((all(v < base - 0.12 for v in av) or all(v > base + 0.12 for v in av))
                and max(av) - min(av) <= 0.25):
            avg = sum(av) / len(av)
            src = min(acoustics, key=lambda c: abs(c[1] - avg))[0]
            return avg, src
    m = _median(vals)
    src = min(cands, key=lambda c: abs(c[1] - m))[0]
    return m, src


def _tight_end(ctx, dur):
    if ctx.has_next:
        return min(dur, ctx.next_ls + 0.05)
    return min(dur, max(ctx.le + 0.9, ctx.ls + 1.5))


def _fuse_en(ctx, raw, global_shift, er):
    qs = [float(ctx.words[wi].get("start") or 0) for wi in ctx.en_idx]
    gaps = [qs[i + 1] - qs[i] for i in range(len(qs) - 1)]
    squashed = bool(gaps and min(gaps) < 0.045)
    out = {}
    for k, wi in enumerate(ctx.en_idx):
        q = qs[k]
        row = er.get(k)
        a_start = float(row["start"]) if row else None
        if a_start is not None and squashed:
            out[wi] = (a_start, "en_mms", row)
            continue
        vals = [q, q + global_shift]
        if a_start is not None:
            vals.append(a_start)
        st = _median(vals)
        src = "keep"
        if a_start is not None and a_start - st > 0.20:
            dur = float(row.get("end", 0)) - float(row.get("start", 0))
            close_next = False
            if k + 1 < len(qs):
                gap_in = qs[k + 1] - q
                if gap_in > 0.18 and (qs[k + 1] - a_start) < 0.30 * gap_in + 0.04:
                    close_next = True
            if not close_next and float(row.get("score", -99)) > -4.5 and dur >= 0.05:
                st = a_start
                src = "en_mms"
        out[wi] = (st, src, row)
    return out


def _strongest_peak(peaks, lo, hi):
    if peaks is None or hi <= lo:
        return None
    times, strengths = peaks
    mask = (times >= lo) & (times <= hi)
    if not np.any(mask):
        return None
    sub_t = times[mask]
    sub_s = strengths[mask]
    j = int(np.argmax(sub_s))
    if sub_s[j] < 0.45:
        return None
    return float(sub_t[j])


def _build_onset_peaks(voc, sr):
    if librosa is None:
        return None
    try:
        env = librosa.onset.onset_strength(y=voc, sr=sr, hop_length=160)
        times = np.arange(len(env)) * 160.0 / sr
        idx = librosa.util.peak_pick(env, pre_max=3, post_max=3, pre_avg=8, post_avg=8, delta=0.3, wait=3)
        return times[idx], env[idx]
    except Exception:  # noqa: BLE001
        return None


def _frame_rms(audio, sr, a, b, hop=160):
    i0 = max(0, int(round(a * sr)))
    i1 = min(len(audio), int(round(b * sr)))
    n = (i1 - i0) // hop
    if n <= 0:
        return np.zeros(0), np.zeros(0)
    frames = audio[i0:i0 + n * hop].reshape(n, hop)
    rms = np.sqrt(np.mean(frames * frames, axis=1))
    times = a + np.arange(n) * hop / float(sr)
    return times, rms


def _trailing_vocal_end(audio, sr, last_start, bound, hop=160):
    """End of the last vocal burst before a clear silence gap (None if no gap)."""
    scan_start = max(0.0, float(last_start) - 0.35)
    bound = min(len(audio) / sr, float(bound))
    if bound <= scan_start + 0.12:
        return None
    ref_a = max(0.0, float(last_start) - 0.40)
    ref_b = min(bound, float(last_start) + 1.0)
    _, ref_rms = _frame_rms(audio, sr, ref_a, ref_b, hop)
    if len(ref_rms) == 0:
        return None
    peak = float(np.percentile(ref_rms, 95))
    if peak < 0.012:
        return None
    thr = max(0.004, 0.12 * peak)
    times, rms = _frame_rms(audio, sr, scan_start, bound, hop)
    step = hop / float(sr)
    seen = False
    last_active_end = None
    gap_start = None
    for i, t in enumerate(times):
        if rms[i] > thr:
            seen = True
            last_active_end = float(t) + step
            gap_start = None
        elif seen:
            if gap_start is None:
                gap_start = float(t)
            if gap_start >= float(last_start) - 0.05 and (float(t) + step - gap_start) >= 0.30:
                return last_active_end
    return None


def _onset_chain_exact(times, strengths, lo, hi, k, target=0.23, w_gap=150.0,
                       min_gap=0.13, max_gap=0.40, min_strength=0.3):
    if times is None or strengths is None or k < 2:
        return None
    idx = [i for i in range(len(times)) if lo <= times[i] <= hi and strengths[i] >= min_strength]
    n = len(idx)
    if n < k:
        return None
    neg = -1e9
    dp = [[neg] * n for _ in range(k)]
    par = [[-1] * n for _ in range(k)]
    for i in range(n):
        dp[0][i] = float(strengths[idx[i]])
    for c in range(1, k):
        for i in range(n):
            ti = float(times[idx[i]])
            best = neg
            bp = -1
            for j in range(i):
                g = ti - float(times[idx[j]])
                if min_gap <= g <= max_gap and dp[c - 1][j] > neg / 2:
                    v = dp[c - 1][j] + float(strengths[idx[i]]) - w_gap * (g - target) ** 2
                    if v > best:
                        best = v
                        bp = j
            if bp >= 0:
                dp[c][i] = best
                par[c][i] = bp
    bi = max(range(n), key=lambda i: dp[k - 1][i])
    if dp[k - 1][bi] <= -1e8:
        return None
    chain = []
    c = k - 1
    i = bi
    while c >= 0 and i >= 0:
        chain.append(float(times[idx[i]]))
        i = par[c][i]
        c -= 1
    chain.reverse()
    return chain


def _pick_onset_peaks(times, strengths, lo, hi, count, min_strength=0.3):
    if times is None or strengths is None or count <= 0:
        return []
    idx = [i for i in range(len(times)) if lo <= times[i] <= hi and strengths[i] >= min_strength]
    if len(idx) <= count:
        return [(float(times[i]), float(strengths[i])) for i in idx]
    # choose count peaks in order with maximum total strength (tiny gap guard)
    n = len(idx)
    neg = -1e9
    dp = [[neg] * n for _ in range(count)]
    par = [[-1] * n for _ in range(count)]
    for i in range(n):
        dp[0][i] = float(strengths[idx[i]])
    for c in range(1, count):
        for i in range(n):
            ti = float(times[idx[i]])
            best = neg
            bp = -1
            for j in range(i):
                if ti - float(times[idx[j]]) >= 0.045 and dp[c - 1][j] > neg / 2:
                    v = dp[c - 1][j] + float(strengths[idx[i]])
                    if v > best:
                        best = v
                        bp = j
            if bp >= 0:
                dp[c][i] = best
                par[c][i] = bp
    bi = max(range(n), key=lambda i: dp[count - 1][i])
    if dp[count - 1][bi] <= -1e8:
        return []
    out = []
    c = count - 1
    i = bi
    while c >= 0 and i >= 0:
        out.append((float(times[idx[i]]), float(strengths[idx[i]])))
        i = par[c][i]
        c -= 1
    out.reverse()
    return out


def _peak_noise_flatness(audio, sr, lo, hi, chain):
    if librosa is None or not chain:
        return [0.0] * len(chain)
    a = max(0.0, float(lo) - 0.05)
    b = min(len(audio) / sr, float(hi) + 0.05)
    hop = 80
    clip = audio[int(a * sr):int(b * sr)]
    if len(clip) < 512:
        return [0.0] * len(chain)
    S = np.abs(librosa.stft(clip, n_fft=512, hop_length=hop))
    flat = librosa.feature.spectral_flatness(S=S, power=2.0)[0]
    rms = librosa.feature.rms(y=clip, frame_length=320, hop_length=hop)[0]
    n = min(len(flat), len(rms))
    tt = a + np.arange(n) * hop / sr
    mx = float(rms[:n].max()) if n else 0.0
    if mx <= 0:
        return [0.0] * len(chain)
    out = []
    for t in chain:
        m = (tt >= t - 0.13) & (tt <= t + 0.035) & (rms[:n] > 0.03 * mx)
        out.append(float(flat[:n][m].max()) if np.any(m) else 0.0)
    return out


class _LineCtx:
    pass


def _build_line_ctx(line, li, lines):
    c = _LineCtx()
    c.li = li
    c.line = line
    words = [w for w in (line.get("words") or []) if str(w.get("text") or "").strip()]
    c.words = words
    c.ls = float(words[0].get("start") or 0)
    c.le = max(float(w.get("end") or 0) for w in words)
    nxt = None
    for j in range(li + 1, len(lines)):
        nw = [w for w in (lines[j].get("words") or []) if str(w.get("text") or "").strip()]
        if nw:
            nxt = float(nw[0].get("start") or 0)
            break
    c.has_next = nxt is not None
    c.next_ls = nxt if nxt is not None else c.ls + 4.0
    c.cls = [_classify_word(w.get("text")) for w in words]
    c.meaningful = [i for i, k in enumerate(c.cls) if k != "punct"]
    c.en_idx = [i for i in c.meaningful if c.cls[i] == "en"]
    c.jp_idx = [i for i in c.meaningful if c.cls[i] == "jp"]
    c.anchored = [bool(w.get("locked") or w.get("manual")) for w in words]
    if c.en_idx and not c.jp_idx:
        c.pattern = "en"
    elif not c.en_idx:
        c.pattern = "jp"
    elif max(c.jp_idx) < min(c.en_idx):
        c.pattern = "mix_suffix"
    else:
        c.pattern = "mix_other"
    c.repeat_pair = False
    if len(c.en_idx) == 2:
        t0 = re.sub(r"[^a-z']", "", str(words[c.en_idx[0]].get("text") or "").lower())
        t1 = re.sub(r"[^a-z']", "", str(words[c.en_idx[1]].get("text") or "").lower())
        c.repeat_pair = bool(t0 and t0 == t1)
    c.repeat_candidate = (
        c.pattern == "en"
        and len(c.meaningful) <= 6
        and not any(c.anchored)
        and len(set(str(words[i].get("text")).lower() for i in c.en_idx)) == len(c.en_idx)
    )
    return c


class Aligner:
    def __init__(self, device: str | None = None):
        self.device = device or ("cuda:0" if torch.cuda.is_available() else "cpu")
        self.processor = Wav2Vec2Processor.from_pretrained(str(MODEL_DIR))
        self.model = Wav2Vec2ForCTC.from_pretrained(str(MODEL_DIR)).to(self.device).eval()
        self.kak = kakasi()
        self._mms = None
        self._mms_dict = None
        self._mms_failed = False

    # ---------------- vocals ----------------
    def vocals(self, audio_path: str) -> tuple[np.ndarray, int]:
        CACHE_DIR.mkdir(exist_ok=True)
        h = hashlib.sha1(Path(audio_path).read_bytes()).hexdigest()[:20]
        cache = CACHE_DIR / f"{h}.vocals16.npy"
        if cache.exists():
            return np.load(cache), 16000
        audio, sr = sf.read(audio_path, dtype="float32", always_2d=True)
        mono = audio.mean(axis=1)
        voc = None
        try:
            from demucs.apply import apply_model
            from demucs.pretrained import get_model

            wav = torch.from_numpy(audio.T.copy()).float()
            if wav.shape[0] == 1:
                wav = wav.repeat(2, 1)
            m = get_model("htdemucs", repo=DEMUCS_DIR)
            m.eval().to(self.device)
            if sr != m.samplerate:
                wav = torchaudio.functional.resample(wav, sr, m.samplerate)
            with torch.inference_mode():
                stems = apply_model(m, wav.unsqueeze(0).to(self.device), device=self.device, progress=False)[0]
            voc = stems[m.sources.index("vocals")].mean(axis=0).detach().cpu()
            if sr != m.samplerate:
                voc = torchaudio.functional.resample(voc, m.samplerate, sr)
            voc = voc.numpy()
            del m, stems
            if self.device.startswith("cuda"):
                torch.cuda.empty_cache()
        except Exception as exc:  # noqa: BLE001
            print("demucs fallback:", exc, flush=True)
            voc = mono
        wav16 = torch.from_numpy(np.ascontiguousarray(voc)).float()
        if sr != 16000:
            wav16 = torchaudio.functional.resample(wav16, sr, 16000)
        out = wav16.numpy().astype(np.float32)
        np.save(cache, out)
        return out, 16000

    # ---------------- text ----------------
    def line_tokens(self, words: list[dict]):
        text, char_word = _line_chars(words)
        if not text:
            return []
        segs = self.kak.convert(text)
        tokens = []
        ptr = 0
        for seg in segs:
            orig = seg["orig"]
            hira = seg["hira"]
            align = [c for c in orig if _is_jp(c) or LATIN_RE.match(c)]
            if not align:
                continue
            covered = []
            for c in orig:
                if not (_is_jp(c) or LATIN_RE.match(c)):
                    continue
                if ptr < len(char_word):
                    covered.append(char_word[ptr])
                    ptr += 1
            if not covered:
                continue
            covered_words = sorted(set(covered))
            counts = {w: covered.count(w) for w in covered_words}
            total = sum(counts.values()) or 1
            acc = 0.0
            for i, ch in enumerate(hira):
                if not _is_jp(ch):
                    continue
                frac = (i + 0.5) / max(1, len(hira))
                cw = covered_words[-1]
                s = 0.0
                for w in covered_words:
                    s += counts[w] / total
                    if frac <= s + 1e-9:
                        cw = w
                        break
                tokens.append((cw, ch))
        return tokens

    def line_roman_tokens(self, words: list[dict]):
        """Romanized tokens for the multilingual aligner, tied to word indices."""
        text, char_word = _line_chars(words)
        if not text:
            return []
        segs = self.kak.convert(text)
        res = []
        ptr = 0
        for seg in segs:
            orig = seg["orig"]
            hira = seg.get("hira") or orig
            oc = [c for c in orig if _is_jp(c) or LATIN_RE.match(c)]
            if not oc:
                continue
            covered = []
            for _ in oc:
                if ptr < len(char_word):
                    covered.append(char_word[ptr])
                    ptr += 1
            if not covered:
                continue
            if len(oc) == len(hira):
                read_per = list(hira)
            else:
                read_per = []
                for i, c in enumerate(oc):
                    a = int(i * len(hira) / len(oc))
                    b = int((i + 1) * len(hira) / len(oc))
                    read_per.append(hira[a:b] or c)
            for ci, (c, reading) in enumerate(zip(oc, read_per)):
                wi = covered[min(ci, len(covered) - 1)]
                if LATIN_RE.match(c):
                    for ch in re.sub(r"[^a-z']", "", c.lower()):
                        if ch in MMS_CHARS:
                            res.append((wi, ch))
                else:
                    for roma in _hira_romaji(reading):
                        for ch in roma:
                            if ch in MMS_CHARS:
                                res.append((wi, ch))
        return res

    # ---------------- multilingual CTC ----------------
    def _load_mms(self):
        if self._mms_failed:
            return None, None
        if self._mms is None:
            try:
                ckpt = MMS_DIR / "checkpoints" / "model.pt"
                if not ckpt.exists():
                    raise FileNotFoundError(str(ckpt))
                import torch.hub as _hub
                _hub.set_dir(str(MMS_DIR.resolve()))
                bundle = torchaudio.pipelines.MMS_FA
                self._mms = bundle.get_model(with_star=False).to(self.device).eval()
                self._mms_dict = bundle.get_dict(star=None)
            except Exception as exc:  # noqa: BLE001
                print("mms unavailable:", exc, flush=True)
                self._mms_failed = True
                return None, None
        return self._mms, self._mms_dict

    @staticmethod
    def _token_runs(aligned, scores, target_ids, blank=0):
        runs = []
        cur = None
        ti = 0
        for f in range(aligned.numel()):
            tok = int(aligned[f])
            if tok == blank:
                if cur is not None:
                    runs.append(cur)
                    cur = None
                continue
            if cur is not None and tok == cur["token"]:
                cur["end"] = f
                cur["scores"].append(float(scores[f]))
                continue
            if cur is not None:
                runs.append(cur)
                cur = None
            if ti >= len(target_ids) or tok != target_ids[ti]:
                return None
            cur = {"token": tok, "start": f, "end": f, "scores": [float(scores[f])]}
            ti += 1
        if cur is not None:
            runs.append(cur)
        if ti != len(target_ids) or len(runs) != len(target_ids):
            return None
        return runs

    def align_mms_window(self, audio: np.ndarray, sr: int, words: list[dict], a: float, b: float):
        model, vocab = self._load_mms()
        if model is None:
            return None
        a = max(0.0, float(a))
        b = min(len(audio) / sr, float(b))
        if b - a < 0.18:
            return None
        toks = [(wi, ch) for wi, ch in self.line_roman_tokens(words) if ch in vocab]
        if not toks:
            return None
        ids = [vocab[ch] for _, ch in toks]
        clip = audio[int(a * sr):int(b * sr)]
        if len(clip) < sr * 0.15:
            return None
        x = torch.from_numpy(np.ascontiguousarray(clip)).float().to(self.device).unsqueeze(0)
        try:
            with torch.inference_mode():
                out, _ = model(x)
            logp = out[0]
            if len(ids) >= logp.shape[0]:
                return None
            targets = torch.tensor(ids, device=logp.device, dtype=torch.long)
            aligned, scores = torchaudio.functional.forced_align(
                logp.unsqueeze(0), targets.unsqueeze(0), blank=0
            )
            runs = self._token_runs(aligned[0], scores[0], ids, blank=0)
            if runs is None:
                return None
        except Exception as exc:  # noqa: BLE001
            print("mms align failed:", exc, flush=True)
            return None
        fps = logp.shape[0] / max(1e-6, len(clip) / sr)
        rows = {}
        for run, (wi, _ch) in zip(runs, toks):
            st = a + run["start"] / fps
            en = a + (run["end"] + 1) / fps
            sc = float(np.mean(run["scores"]))
            row = rows.get(wi)
            if row is None:
                rows[wi] = {"start": st, "end": en, "score": sc, "chars": 1}
            else:
                row["end"] = en
                row["score"] += sc
                row["chars"] += 1
        for row in rows.values():
            row["score"] /= max(1, row["chars"])
        return rows

    def align_line_mms(self, audio, sr, words, ls, next_ls, line_end=None):
        le = float(line_end or max((w.get("end") or 0) for w in words))
        a = max(0.0, float(ls) - 0.08)
        b = min(len(audio) / sr, max(le, float(ls) + 0.3) + 0.08)
        if next_ls and next_ls > ls:
            b = min(b, float(next_ls) + 0.05)
        rows = self.align_mms_window(audio, sr, words, a, b)
        return rows


    # ---------------- repeated phrases ----------------
    def vocal_groups(self, audio, sr, a, b):
        a = max(0.0, float(a))
        b = min(len(audio) / sr, float(b))
        if b - a < 0.8:
            return []
        clip = audio[int(a * sr):int(b * sr)]
        hop = max(1, int(sr * 0.02))
        n = len(clip) // hop
        if n < 10:
            return []
        frames = clip[:n * hop].reshape(n, hop)
        rms = np.sqrt(np.mean(frames * frames, axis=1))
        p95 = float(np.percentile(rms, 95))
        thr = max(0.006, p95 * 0.25)
        on = rms > thr
        segs = []
        start = None
        for i, v in enumerate(on):
            if v and start is None:
                start = i
            elif not v and start is not None:
                if i - start >= 3:
                    segs.append([start * hop / sr, i * hop / sr])
                start = None
        if start is not None:
            segs.append([start * hop / sr, n * hop / sr])
        merged = []
        for s0, e0 in segs:
            if merged and s0 - merged[-1][1] < 0.16:
                merged[-1][1] = e0
            else:
                merged.append([s0, e0])
        merged = [(a + s0, a + e0) for s0, e0 in merged if e0 - s0 >= 0.12]
        # ignore a trailing instrumental tail after a clear long gap
        trimmed = []
        for i, (s0, e0) in enumerate(merged):
            if trimmed and s0 - trimmed[-1][1] > 0.7 and i >= 2:
                break
            trimmed.append((s0, e0))
        return trimmed

    def detect_repeats(self, line_id, words, audio, sr, a, b):
        if not (1 <= len(words) <= 6):
            return None
        if any(_word_kind(w.get("text")) != "en" for w in words):
            return None
        texts = [str(w.get("text") or "").lower() for w in words]
        if len(set(texts)) < len(texts):
            return None
        b = min(float(b), float(a) + 6.0)
        if b - a < 1.5:
            return None
        groups = self.vocal_groups(audio, sr, a, b)
        if not (2 <= len(groups) <= 4):
            return None
        if len(groups) >= 3:
            # the first group often absorbs the previous line's decaying tail;
            # repeated phrases should be similar length, so trim the leading excess
            durs = [gb - ga for ga, gb in groups]
            excess = durs[0] - min(durs[1:])
            if excess > 0.22:
                trim = excess - 0.15
                if groups[0][1] - (groups[0][0] + trim) >= 0.28:
                    groups = [(groups[0][0] + trim, groups[0][1])] + groups[1:]
        rows_per = []
        scores = []
        for ga, gb in groups:
            if gb - ga < 0.28:
                return None
            wa = round(max(0.0, ga - 0.03), 3)
            wb = round(min(len(audio) / sr, gb + 0.08), 3)
            call = lambda w_, aa, bb: self.align_mms_window(audio, sr, w_, aa, bb)
            rows = self._robust_rows(call, words, wa, wb, self._mms_keys(words))
            if not rows:
                rows = self.align_mms_window(audio, sr, words, wa, wb)
            if not rows or len(rows) < len(words):
                return None
            sc = float(np.mean([rows[i]["score"] for i in range(len(words)) if i in rows]))
            if sc < -5.2:
                return None
            rows_per.append((ga, gb, rows))
            scores.append(sc)
        durs = [gb - ga for ga, gb, _ in rows_per]
        if not durs or min(durs) < 0.28 or max(durs) / min(durs) > 2.3:
            return None
        group_starts_all = []
        for ga, gb, rows in rows_per:
            group_starts = []
            for wi, w in enumerate(words):
                row = rows.get(wi)
                if not row:
                    return None
                group_starts.append(max(ga - 0.01, row["start"]))
            for i in range(1, len(group_starts)):
                if group_starts[i] < group_starts[i - 1] + MIN_DUR:
                    group_starts[i] = group_starts[i - 1] + MIN_DUR
            group_starts_all.append(group_starts)
        if len(group_starts_all) >= 3:
            # the same phrase should keep the same internal rhythm in every group;
            # reject a word that got stretched into a trailing echo or into the next line
            for k in range(1, len(words)):
                offs = [gs[k] - gs[0] for gs in group_starts_all]
                med_off = float(np.median(offs))
                for gi, gs in enumerate(group_starts_all):
                    if abs(offs[gi] - med_off) <= 0.20:
                        continue
                    new = gs[0] + med_off
                    low = gs[k - 1] + MIN_DUR
                    high = (gs[k + 1] - MIN_DUR) if k + 1 < len(words) else (rows_per[gi][1] + 0.05)
                    if low <= new <= high:
                        gs[k] = new
        out_words = []
        for gi, (ga, gb, rows) in enumerate(rows_per):
            group_starts = group_starts_all[gi]
            for wi, w in enumerate(words):
                st = max(ga - 0.01, group_starts[wi])
                row = rows.get(wi)
                en = max(st + MIN_DUR, min(gb + 0.05, row["end"]))
                if wi + 1 < len(words):
                    en = min(en, group_starts[wi + 1])
                en = max(en, st + MIN_DUR)
                out_words.append({
                    "id": w.get("id") if gi == 0 else None,
                    "text": w.get("text"),
                    "start": round(st, 3),
                    "end": round(en, 3),
                    "conf": round(_clamp(0.95 + scores[gi] / 15.0, 0.25, 0.95), 3),
                    "source": "repeat",
                    "repeat": gi + 1,
                })
        conf = round(float(np.mean([_clamp(0.95 + s / 15.0, 0.25, 0.95) for s in scores])), 3)
        return {
            "lineId": line_id,
            "count": len(rows_per),
            "words": out_words,
            "conf": conf,
            "_first": rows_per[0][2],
        }

    def align_line(self, audio: np.ndarray, sr: int, words: list[dict], ls: float, next_ls: float, line_end: float | None = None, pad: float = 0.25):
        toks = self.line_tokens(words)
        if not toks:
            return None
        vocab = self.processor.tokenizer.get_vocab()
        ids, kept = [], []
        for wi, ch in toks:
            tid = vocab.get(ch)
            if tid is None:
                continue
            ids.append(tid)
            kept.append((wi, ch))
        if not ids:
            return None
        a = max(0.0, ls - pad)
        b = min(len(audio) / sr, max(next_ls, line_end or 0) + 0.06)
        if b - a < 0.25:
            b = min(len(audio) / sr, a + 0.4)
        clip = audio[int(a * sr):int(b * sr)]
        if len(clip) < sr * 0.2:
            return None
        x = torch.from_numpy(np.ascontiguousarray(clip)).float().to(self.device).unsqueeze(0)
        with torch.inference_mode():
            logits = self.model(x).logits[0]
        logp = torch.log_softmax(logits, dim=-1)
        targets = torch.tensor(ids, device=self.device, dtype=torch.long)
        if targets.numel() >= logp.shape[0]:
            return None
        aligned, scores = torchaudio.functional.forced_align(
            logp.unsqueeze(0), targets.unsqueeze(0), blank=0
        )
        spans = torchaudio.functional.merge_tokens(aligned[0], scores[0], blank=0)
        if len(spans) != len(kept):
            # token/span mismatch means the mapping cannot be trusted
            return None
        fps = logp.shape[0] / max(1e-6, len(clip) / sr)
        out = []
        for (wi, ch), sp in zip(kept, spans):
            out.append({
                "word": wi,
                "char": ch,
                "start": a + sp.start / fps,
                "end": a + (sp.end + 1) / fps,
                "score": float(sp.score),
            })
        return {"tokens": out, "window": [a, b]}

    def word_runs(self, words):
        runs = []
        for wi, w in enumerate(words):
            k = _word_kind(w.get("text"))
            if k == "punct":
                if runs:
                    runs[-1]["idx"].append(wi)
                else:
                    runs.append({"kind": "punct", "idx": [wi]})
                continue
            if runs and runs[-1]["kind"] == k:
                runs[-1]["idx"].append(wi)
            else:
                runs.append({"kind": k, "idx": [wi]})
        merged = []
        for r in runs:
            if r["kind"] == "punct" and merged:
                merged[-1]["idx"].extend(r["idx"])
            else:
                merged.append(r)
        return merged

    def choose_latin(self, words, rows, force=False):
        """Per-language-run consensus so Japanese and English are gated separately."""
        out = [None] * len(words)
        for run in self.word_runs(words):
            idx = run["idx"]
            if run["kind"] == "punct":
                for wi in idx:
                    w = words[wi]
                    q = float(w.get("start") or 0)
                    out[wi] = {"start": q, "end": float(w.get("end") or (q + 0.1)),
                               "source": "keep", "conf": 0.9, "row": None}
                continue
            present = [(wi, rows[wi]) for wi in idx if wi in rows]
            anchors = [wi for wi in idx if words[wi].get("locked") or words[wi].get("manual")]
            shifts = [r["start"] - float(words[wi].get("start") or 0) for wi, r in present]
            med = float(np.median(shifts)) if shifts else 0.0
            use_rows = bool(force or (shifts and abs(med) >= 0.06))
            if len(shifts) == 1 and abs(shifts[0]) < 0.07:
                use_rows = False
            if not use_rows and len(present) >= 3:
                cur = [float(words[wi].get("start") or 0) for wi, _ in present]
                rr = [r["start"] for _, r in present]
                cg = [cur[i + 1] - cur[i] for i in range(len(cur) - 1)]
                rg = [rr[i + 1] - rr[i] for i in range(len(rr) - 1)]
                if cg and rg and min(cg) < 0.04 and min(rg) > 0.055:
                    # the current line has words squashed together while the
                    # acoustics clearly separate them; trust the aligned run.
                    use_rows = True
            for wi in idx:
                w = words[wi]
                q = float(w.get("start") or 0)
                qe = float(w.get("end") or (q + 0.1))
                if w.get("locked") or w.get("manual"):
                    out[wi] = {"start": q, "end": qe, "source": "anchor", "conf": 1.0, "row": None}
                    continue
                row = rows.get(wi)
                if row is None:
                    if use_rows:
                        st = q + med
                        out[wi] = {"start": st, "end": st + max(MIN_DUR, qe - q),
                                   "source": "uniform", "conf": 0.45, "row": None}
                    else:
                        out[wi] = {"start": q, "end": qe, "source": "keep", "conf": 0.9, "row": None}
                    continue
                if use_rows:
                    conf = _clamp(0.95 + row["score"] / 15.0, 0.2, 0.95)
                    out[wi] = {"start": row["start"], "end": row["end"],
                               "source": "mms", "conf": conf, "row": row}
                else:
                    # A run can be mostly right while one word lingers far too
                    # late (common when a mixed JP/EN line was shifted before).
                    # Trust strongly earlier acoustic evidence, but stay
                    # conservative about late outliers.
                    shift = row["start"] - q
                    if shift <= -0.25 and row["score"] > -5.5:
                        conf = _clamp(0.95 + row["score"] / 15.0, 0.2, 0.95)
                        out[wi] = {"start": row["start"], "end": row["end"],
                                   "source": "mms", "conf": conf, "row": row}
                    else:
                        out[wi] = {"start": q, "end": qe, "source": "keep", "conf": 0.9, "row": row}
        return out

    # ---------------- mixed-line priors ----------------
    @staticmethod
    def line_key(words):
        return re.sub(r"\s+", "", "".join(str(w.get("text") or "") for w in words)).lower()

    def build_template_preds(self, lines):
        """Use a manually corrected earlier occurrence as a timing template."""
        groups = {}
        for li, line in enumerate(lines):
            words = [w for w in (line.get("words") or []) if str(w.get("text") or "").strip()]
            if words:
                groups.setdefault(self.line_key(words), []).append(li)
        out = {}
        for _key, idxs in groups.items():
            if len(idxs) < 2:
                continue
            best = None
            for i in idxs:
                words = [w for w in (lines[i].get("words") or []) if str(w.get("text") or "").strip()]
                man = sum(1 for w in words if w.get("locked") or w.get("manual"))
                if man >= max(1, len(words) // 2):
                    ratio = man / max(1, len(words))
                    if best is None or ratio > best[0]:
                        best = (ratio, i)
            if not best:
                continue
            ti = best[1]
            tw = [w for w in (lines[ti].get("words") or []) if str(w.get("text") or "").strip()]
            t0 = float(tw[0].get("start") or 0)
            t1 = max(float(w.get("end") or 0) for w in tw)
            for i in idxs:
                if i == ti:
                    continue
                words = [w for w in (lines[i].get("words") or []) if str(w.get("text") or "").strip()]
                if len(words) != len(tw):
                    continue
                s0 = float(words[0].get("start") or 0)
                s1 = max(float(w.get("end") or 0) for w in words)
                scale = (s1 - s0) / max(0.2, t1 - t0)
                if not (0.45 <= scale <= 2.0):
                    continue
                out[i] = [s0 + (float(w.get("start") or 0) - t0) * scale for w in tw]
        return out

    def find_repeat_prior(self, audio, sr, words, ls, le):
        """Locate the repeated-sounding part of a line from vocal self-similarity."""
        if librosa is None:
            return None
        kinds = [_word_kind(w.get("text")) for w in words if _word_kind(w.get("text")) != "punct"]
        if kinds.count("en") < 2:
            return None
        en_texts = [re.sub(r"[^a-z']", "", str(w.get("text") or "").lower())
                    for w in words if _word_kind(w.get("text")) == "en"]
        if not any(en_texts[i] == en_texts[i - 1] for i in range(1, len(en_texts))):
            return None
        a = max(0.0, ls - 0.1)
        b = min(len(audio) / sr, le + 0.1)
        clip = audio[int(a * sr):int(b * sr)]
        if len(clip) < sr * 0.8:
            return None
        hop = 160
        mel = librosa.feature.melspectrogram(y=clip, sr=sr, n_mels=64, fmin=80, fmax=5000,
                                             hop_length=hop, n_fft=1024)
        feat = np.log1p(mel)
        feat = feat - np.mean(feat, axis=1, keepdims=True)
        feat = feat / (np.linalg.norm(feat, axis=0, keepdims=True) + 1e-6)
        ssm = feat.T @ feat
        n = ssm.shape[0]
        best = None
        for lag_s in np.arange(0.30, 1.00, 0.01):
            lag = int(round(lag_s / (hop / sr)))
            if lag >= n - 8:
                continue
            diag = np.diagonal(ssm, offset=lag)
            sm = np.convolve(diag, np.ones(7) / 7, mode="valid")
            score = float(sm.max())
            if best is None or score > best[0]:
                best = (score, float(lag_s), lag)
        if not best or best[0] < 0.90:
            return None
        score, lag_s, lag = best
        diag = np.diagonal(ssm, offset=lag)
        sm = np.convolve(diag, np.ones(9) / 9, mode="same")
        thr = max(0.45, float(np.percentile(sm, 75)))
        runs = []
        st = None
        for i, v in enumerate(sm):
            if v > thr and st is None:
                st = i
            elif v <= thr and st is not None:
                if i - st >= 4:
                    runs.append((st, i, float(sm[st:i].mean())))
                st = None
        if st is not None and n - st >= 4:
            runs.append((st, n, float(sm[st:].mean())))
        runs = [r for r in runs if (r[1] - r[0]) * hop / sr >= 0.18 and r[2] >= 0.70]
        if not runs:
            return None
        first = min(r[0] for r in runs)
        last = max(r[1] for r in runs)
        first_t = a + first * hop / sr
        last_t = a + last * hop / sr
        return {"score": score, "lag": lag_s, "first": first_t,
                "second": first_t + lag_s, "end": last_t + lag_s}

    def select_english_window(self, audio, sr, sub, ls, le, pred_first, pred_end):
        """Try nearby windows around a template prediction and keep the most onset-backed one."""
        best = None
        env = env_times = None
        if librosa is not None:
            a0 = max(0.0, ls - 0.2)
            b0 = min(len(audio) / sr, le + 0.25)
            clip = audio[int(a0 * sr):int(b0 * sr)]
            if len(clip) > sr * 0.5:
                env = librosa.onset.onset_strength(y=clip, sr=sr, hop_length=160)
                env_times = librosa.frames_to_time(np.arange(len(env)), sr=sr, hop_length=160) + a0
        for margin in (0.20, 0.15, 0.10, 0.05, 0.0, -0.05):
            a = max(ls - 0.05, pred_first - margin)
            b = min(le + 0.20, pred_end + 0.35)
            if b - a < 0.3:
                continue
            rows = self.align_mms_window(audio, sr, sub, a, b)
            if not rows or len(rows) < len(sub):
                continue
            first = min(rows[i]["start"] for i in range(len(sub)) if i in rows)
            if abs(first - pred_first) > 0.18:
                continue
            durs = [rows[i]["end"] - rows[i]["start"] for i in range(len(sub)) if i in rows]
            if min(durs) < 0.28:
                continue
            short = sum(max(0.0, 0.30 - d) ** 2 for d in durs)
            onset = 0.0
            if env is not None and env_times is not None and len(env_times):
                idx = int(np.searchsorted(env_times, first))
                lo, hi = max(0, idx - 7), min(len(env), idx + 8)
                if hi > lo:
                    dist = np.abs(env_times[lo:hi] - first)
                    j = int(np.argmin(dist))
                    onset = float(env[lo + j] * np.exp(-(dist[j] / 0.075) ** 2) / (env.max() + 1e-6))
            score = float(np.mean([rows[i]["score"] for i in range(len(sub)) if i in rows]))
            score = score + 0.55 * onset - 6.0 * short
            if best is None or score > best[0]:
                best = (score, rows)
        return best[1] if best else None

    def align_mixed_line(self, audio, sr, words, ls, le, next_ls, pred=None):
        """Align a JP-prefix + EN-suffix line with a repeated/template prior."""
        runs = self.word_runs(words)
        en_runs = [j for j, r in enumerate(runs) if r["kind"] == "en"]
        if len(en_runs) != 1 or en_runs[0] != len(runs) - 1:
            return self.align_line_mms(audio, sr, words, ls, next_ls, le)
        en_idx = [i for i in runs[-1]["idx"] if _word_kind(words[i].get("text")) == "en"]
        jp_idx = [i for r in runs[:-1] for i in r["idx"] if r["kind"] != "punct"]
        if not jp_idx:
            return self.align_line_mms(audio, sr, words, ls, next_ls, le)
        sub = [words[i] for i in en_idx]
        base = self.align_line_mms(audio, sr, words, ls, next_ls, le)
        local = None
        jp_bound = None
        if pred is not None and len(pred) == len(words):
            pred_first = min(pred[i] for i in en_idx)
            pred_end = max(pred[i] + max(MIN_DUR, float(words[i].get("end") or 0) - float(words[i].get("start") or 0))
                           for i in en_idx)
            jp_bound = max(pred[i] + max(MIN_DUR, float(words[i].get("end") or 0) - float(words[i].get("start") or 0))
                           for i in jp_idx)
            base_first = min(base[i]["start"] for i in en_idx if base and i in base) if base else None
            if base_first is None or abs(base_first - pred_first) > 0.22:
                local = self.select_english_window(audio, sr, sub, ls, le, pred_first, pred_end)
            else:
                local = {k: base[wi] for k, wi in enumerate(en_idx) if base and wi in base}
        else:
            prior = self.find_repeat_prior(audio, sr, words, ls, le)
            if prior:
                a = max(ls - 0.05, prior["first"] - 0.20)
                b = min(le + 0.10, prior["end"] + 0.15)
                if b - a >= 0.3:
                    local = self.align_mms_window(audio, sr, sub, a, b)
        if not local or len(local) < len(sub):
            return base if base else self.align_line_mms(audio, sr, words, ls, next_ls, le)
        rows = {}
        for k, wi in enumerate(en_idx):
            if k in local:
                rows[wi] = local[k]
        if pred is None and prior:
            repeated = []
            for k in range(1, len(en_idx)):
                a_txt = re.sub(r"[^a-z']", "", str(words[en_idx[k - 1]].get("text") or "").lower())
                b_txt = re.sub(r"[^a-z']", "", str(words[en_idx[k]].get("text") or "").lower())
                if a_txt and a_txt == b_txt:
                    repeated.extend([en_idx[k - 1], en_idx[k]])
                    break
            for wi, t in zip(repeated[-2:], (prior["first"], prior["second"])):
                row = rows.get(wi)
                if row and abs(row["start"] - t) <= 0.12:
                    delta = t - row["start"]
                    row["start"] = t
                    row["end"] = max(t + MIN_DUR, row["end"] + delta)
        en_first = min(rows[i]["start"] for i in en_idx if i in rows)
        jb = min(le, en_first + 0.04)
        if jp_bound is not None:
            jb = min(jb, jp_bound + 0.10)
        jsub = [words[i] for i in jp_idx]
        local_j = self.align_mms_window(audio, sr, jsub, ls - 0.05, jb)
        use_pred_jp = False
        if pred is not None and len(pred) == len(words):
            if not local_j or len(local_j) < len(jsub):
                use_pred_jp = True
            else:
                js = [local_j[k]["start"] for k in range(len(jsub))]
                gaps = [js[i + 1] - js[i] for i in range(len(js) - 1)]
                pred_span = max(pred[i] for i in jp_idx) - min(pred[i] for i in jp_idx)
                pred_first_jp = min(pred[i] for i in jp_idx)
                pred_last_jp = max(pred[i] for i in jp_idx)
                if (gaps and max(gaps) > 0.45) or (js[-1] - js[0] > pred_span * 1.6 + 0.2):
                    use_pred_jp = True
                elif gaps and min(gaps) < 0.03:
                    pg = [pred[jp_idx[i + 1]] - pred[jp_idx[i]] for i in range(len(jp_idx) - 1)]
                    if pg and max(pg) > 0.055:
                        use_pred_jp = True
                elif abs(js[0] - pred_first_jp) > 0.25 or abs(js[-1] - pred_last_jp) > 0.25:
                    use_pred_jp = True
        if use_pred_jp:
            pj = [pred[i] for i in jp_idx]
            first = pj[0]
            last_dur = max(MIN_DUR, float(words[jp_idx[-1]].get("end") or 0) - float(words[jp_idx[-1]].get("start") or 0))
            if pj[-1] > en_first - 0.03 and pj[-1] > first:
                scale = max(0.25, (en_first - 0.05 - first) / max(0.1, pj[-1] - first))
                pj = [first + (v - first) * scale for v in pj]
            for k, wi in enumerate(jp_idx):
                st = pj[k]
                en = pj[k + 1] if k + 1 < len(pj) else min(en_first - 0.02, st + last_dur)
                en = max(st + MIN_DUR, en)
                rows[wi] = {"start": st, "end": en, "score": -3.5}
        elif local_j and len(local_j) >= len(jsub):
            for k, wi in enumerate(jp_idx):
                if k in local_j:
                    rows[wi] = local_j[k]
        return rows

    # ---------------- project ----------------
    def _ctc_window(self, audio, sr, words, a, b):
        a = round(max(0.0, float(a)), 3)
        b = round(min(len(audio) / sr, float(b)), 3)
        toks = self.line_tokens(words)
        vocab = self.processor.tokenizer.get_vocab()
        ids, kept = [], []
        for wi, ch in toks:
            tid = vocab.get(ch)
            if tid is None:
                continue
            ids.append(tid)
            kept.append((wi, ch))
        out = {}
        if not ids or b - a < 0.18:
            return out
        clip = audio[int(a * sr):int(b * sr)]
        if len(clip) < sr * 0.15:
            return out
        x = torch.from_numpy(np.ascontiguousarray(clip)).float().to(self.device).unsqueeze(0)
        with torch.inference_mode():
            logits = self.model(x).logits[0]
        logp = torch.log_softmax(logits, dim=-1)
        targets = torch.tensor(ids, device=self.device, dtype=torch.long)
        if targets.numel() >= logp.shape[0]:
            return out
        aligned, scores = torchaudio.functional.forced_align(logp.unsqueeze(0), targets.unsqueeze(0), blank=0)
        spans = torchaudio.functional.merge_tokens(aligned[0], scores[0], blank=0)
        if len(spans) != len(kept):
            return out
        fps = logp.shape[0] / max(1e-6, len(clip) / sr)
        per = {}
        for (wi, ch), sp in zip(kept, spans):
            per.setdefault(wi, []).append((a + sp.start / fps, a + (sp.end + 1) / fps, float(sp.score)))
        for wi, ts in per.items():
            out[wi] = {"start": ts[0][0], "end": ts[-1][1], "score": float(np.mean([t[2] for t in ts]))}
        return out

    def _combine_rows(self, variants, keys):
        if not variants or not keys:
            return None
        if len(variants) == 1:
            return variants[0]
        vecs = [[float(r[k]["start"]) for k in keys] for r in variants]
        best = []
        for i in range(len(vecs)):
            cl = []
            for j in range(len(vecs)):
                d = sum(abs(a - b) for a, b in zip(vecs[i], vecs[j])) / len(keys)
                if d <= 0.12:
                    cl.append(j)
            if len(cl) > len(best):
                best = cl
        need = max(2, (len(variants) * 3 + 4) // 5)
        if len(best) < need:
            return None
        if len(best) == 1:
            return variants[best[0]]
        out = {}
        for ki, k in enumerate(keys):
            starts = _median([vecs[j][ki] for j in best])
            ends = _median([float(variants[j][k]["end"]) for j in best])
            scores = [float(variants[j][k].get("score", -4.0)) for j in best]
            out[k] = {"start": float(starts), "end": float(ends), "score": float(sum(scores) / len(scores))}
        return out

    def _mms_keys(self, words):
        return sorted({wi for wi, ch in self.line_roman_tokens(words) if ch in MMS_CHARS})

    def _ctc_keys(self, words):
        vocab = self.processor.tokenizer.get_vocab()
        return sorted({wi for wi, ch in self.line_tokens(words) if vocab.get(ch) is not None})

    def _robust_rows(self, call_fn, words, a, b, keys):
        """Align with a small window perturbation ensemble to avoid boundary flips."""
        n = len(keys)
        if n == 0:
            return None
        variants = []
        seen = set()

        def complete(rows):
            if not rows:
                return False
            for k in keys:
                if k not in rows:
                    return False
            for ka, kb in zip(keys, keys[1:]):
                if rows[kb]["start"] < rows[ka]["start"] + MIN_DUR:
                    return False
            return True

        def add(aa, bb):
            aa = round(max(0.0, float(aa)), 3)
            bb = round(float(bb), 3)
            if bb <= aa + 0.25:
                return None
            key = (aa, bb)
            if key in seen:
                return None
            seen.add(key)
            rows = call_fn(words, aa, bb)
            if complete(rows):
                variants.append(rows)
                return rows
            return None

        r0 = add(a, b)
        r1 = add(a, b - 0.06)
        if r0 is not None and r1 is not None:
            d = sum(abs(float(r0[k]["start"]) - float(r1[k]["start"])) for k in keys) / n
            if d <= 0.05:
                return self._combine_rows(variants, keys) or r0
        add(a, b - 0.12)
        add(a + 0.05, b - 0.06)
        add(a - 0.04, b - 0.02)
        if not variants:
            return None
        combined = self._combine_rows(variants, keys)
        if combined is not None:
            return combined
        return r0 if r0 is not None else variants[0]

    def _compute_line_raw(self, audio, sr, dur, ctx, mms_c, ctc_c, prior_c):
        r = {}
        words = ctx.words
        te = _tight_end(ctx, dur)
        last_start = float(words[ctx.meaningful[-1]].get("start") or 0) if ctx.meaningful else ctx.ls
        v_end = _trailing_vocal_end(audio, sr, last_start, te)
        trail_end = v_end if (v_end is not None and te - v_end > 0.6) else None
        if v_end is not None and te - v_end > 0.6:
            te_trim = min(te, max(last_start + 0.15, v_end + 0.10))
            use_trim = (te - v_end > 2.0)
            if not use_trim and ctx.pattern == "jp":
                a0 = max(0.0, ctx.ls - 0.12)
                wide_rows = mms_c(words, a0, te)
                trim_rows = mms_c(words, a0, te_trim)
                need = max(1, len(ctx.meaningful) - 1)
                def _avg_score(rr):
                    vals = [float(rr[k].get("score", -9.0)) for k in rr if k in ctx.meaningful or isinstance(k, int)]
                    if len(vals) < need:
                        return -99.0
                    return sum(vals) / len(vals)
                if _avg_score(trim_rows) > _avg_score(wide_rows) + 0.03:
                    use_trim = True
            if use_trim:
                te = te_trim
        if ctx.has_next and ctx.pattern != "jp":
            # mixed lines only need the JP-prefix context here; keep enough room for
            # the line tail without letting an inflated input end push the window
            b_full = min(dur, max(ctx.next_ls + 0.15, min(ctx.le + 0.05, ctx.next_ls + 0.40)))
            if v_end is not None and b_full - v_end > 2.0:
                b_full = min(b_full, max(ctx.ls + 0.25, v_end + 0.12))
        else:
            b_full = te
        r["trail_end"] = trail_end
        r["mms_full"] = mms_c(words, max(0.0, ctx.ls - 0.12), b_full)
        r["prior"] = None
        if ctx.pattern == "mix_suffix" and ctx.repeat_pair:
            le_prior = min(dur, max(ctx.next_ls + 0.6, ctx.le + 0.2)) if ctx.has_next else min(dur, ctx.le + 1.0)
            r["prior"] = prior_c(words, ctx.ls, le_prior)
        r["ctc"] = {}
        if ctx.jp_idx:
            jp_words = [words[i] for i in ctx.jp_idx]
            if ctx.pattern == "mix_suffix":
                hint = r["prior"]["first"] if r["prior"] else min(float(words[i].get("start") or 0) for i in ctx.en_idx)
                jb = min(dur, hint - 0.02)
            else:
                jb = te
            ja = max(0.0, ctx.ls - 0.18)
            if jb - ja >= 0.2:
                r["ctc"] = ctc_c(jp_words, ja, jb)
        r["repeat"] = None
        if ctx.repeat_candidate:
            r["repeat"] = self.detect_repeats(ctx.line.get("id"), words, audio, sr, ctx.ls, min(ctx.le, ctx.ls + 6.0))
        ctx.raw = r
        return r

    def _fusion_word(self, ctx, wi, raw, global_shift):
        words = ctx.words
        base = float(words[wi].get("start") or 0) + global_shift
        cands = [("base", base)]
        if ctx.cls[wi] == "jp" and wi in ctx.jp_idx:
            row = raw["ctc"].get(ctx.jp_idx.index(wi))
            if row:
                cands.append(("ctc", row["start"]))
        row = raw["mms_full"].get(wi)
        if row:
            cands.append(("mms", row["start"]))
        return cands

    def _align_ctx(self, audio, sr, dur, ctx, global_shift, mms_c, prev_last_start, prev_last_end, onset_peaks):
        raw = ctx.raw
        words = ctx.words
        r = {"starts": {}, "sources": {}, "rows": {}, "repeat": raw.get("repeat"), "trail_end": raw.get("trail_end")}
        is_repeat = bool(ctx.repeat_candidate and raw.get("repeat"))

        if is_repeat:
            rep = raw["repeat"]
            first_rows = {}
            for w in rep.get("words") or []:
                if w.get("repeat") == 1:
                    first_rows[len(first_rows)] = {"start": w["start"], "end": w["end"], "score": -4.0}
            if not first_rows:
                first_rows = rep.get("_first") or {}
            for k, wi in enumerate(ctx.en_idx):
                if k in first_rows:
                    r["starts"][wi] = first_rows[k]["start"]
                    r["sources"][wi] = "repeat"
                    r["rows"][wi] = first_rows[k]
            for wi in ctx.meaningful:
                if wi not in r["starts"]:
                    st, src = _pick_start(self._fusion_word(ctx, wi, raw, global_shift))
                    r["starts"][wi] = st
                    r["sources"][wi] = src
            self._apply_constraints(ctx, r, raw, global_shift, prev_last_start, prev_last_end, onset_peaks, skip_overlap=True)
            return r
        prior = raw.get("prior")
        prior_direct = bool(prior and ctx.pattern == "mix_suffix" and ctx.repeat_pair)

        if ctx.pattern == "mix_other":
            for wi in ctx.meaningful:
                row = raw["mms_full"].get(wi)
                if row:
                    r["starts"][wi] = row["start"]
                    r["sources"][wi] = "mms"
                    r["rows"][wi] = row

        elif ctx.pattern == "en":
            a_en = max(0.0, ctx.ls - 0.08)
            if ctx.has_next:
                b_tight = min(dur, ctx.next_ls + 0.05)
            else:
                b_tight = min(dur, max(ctx.le + 0.9, ctx.ls + 1.5))
            if b_tight - a_en < 0.25:
                b_tight = min(dur, a_en + 0.4)
            en_words = [words[i] for i in ctx.en_idx]
            er = mms_c(en_words, a_en, b_tight)
            if ctx.has_next:
                wide = min(dur, max(ctx.next_ls + 0.9, ctx.ls + 1.5))
            else:
                wide = min(dur, ctx.le + 0.9)
            suspect_tail = _clipped_rows(er, len(en_words), b_tight) or (
                ctx.has_next and ctx.next_ls + 0.05 < ctx.le + 0.05
            )
            if suspect_tail or not _complete_rows(er, len(en_words)):
                er2 = mms_c(en_words, a_en, wide)
                if _complete_rows(er2, len(en_words)):
                    if not _complete_rows(er, len(en_words)):
                        er = er2
                    else:
                        # widen only when just the tail word was clipped; a wide window
                        # that changes the whole phrase is usually a spurious alignment
                        last_k = len(en_words) - 1
                        if last_k >= 1:
                            others = [abs(er2[k]["start"] - er[k]["start"]) for k in range(last_k)]
                            last_diff = er2[last_k]["start"] - er[last_k]["start"]
                            if all(d <= 0.18 for d in others) and last_diff >= 0.08:
                                er = er2
                        elif er2[last_k]["start"] > er[last_k]["start"] + 0.08:
                            er = er2
            fused = _fuse_en(ctx, raw, global_shift, er)
            for wi in ctx.en_idx:
                st, src, row = fused[wi]
                r["starts"][wi] = st
                r["sources"][wi] = src
                if row:
                    r["rows"][wi] = row

        elif ctx.pattern == "mix_suffix":
            if prior_direct:
                st0 = float(prior["first"])
                st1 = max(st0 + MIN_DUR, float(prior["second"]))
                r["starts"][ctx.en_idx[0]] = st0
                r["sources"][ctx.en_idx[0]] = "prior"
                r["starts"][ctx.en_idx[1]] = st1
                r["sources"][ctx.en_idx[1]] = "prior"
                r["rows"][ctx.en_idx[0]] = {"start": st0, "end": st1, "score": -4.0}
                r["rows"][ctx.en_idx[1]] = {"start": st1, "end": float(prior["end"]), "score": -4.0}
            else:
                jp_prov = []
                for wi in ctx.jp_idx:
                    st, _ = _pick_start(self._fusion_word(ctx, wi, raw, global_shift))
                    jp_prov.append(st)
                last_jp = max(jp_prov) if jp_prov else ctx.ls
                # leave room for the tail of the last JP word (MMS otherwise matches
                # English words such as "I" onto the Japanese vowel)
                a_en = max(ctx.ls - 0.05, round((last_jp + 0.22) * 10) / 10)
                b_tight = min(dur, max(ctx.next_ls + 0.05, a_en + 0.45)) if ctx.has_next else min(dur, a_en + 1.4)
                en_words = [words[i] for i in ctx.en_idx]
                er = mms_c(en_words, a_en, b_tight)
                if _clipped_rows(er, len(en_words), b_tight):
                    wide = min(dur, max(ctx.next_ls + 0.9, a_en + 1.4)) if ctx.has_next else min(dur, a_en + 1.5)
                    er2 = mms_c(en_words, a_en, wide)
                    if _complete_rows(er2, len(en_words)):
                        er = er2
                fused = _fuse_en(ctx, raw, global_shift, er)
                for wi in ctx.en_idx:
                    st, src, row = fused[wi]
                    r["starts"][wi] = st
                    r["sources"][wi] = src
                    r["rows"][wi] = row or raw["mms_full"].get(wi) or {"start": st, "end": st + 0.2, "score": -5.0}

        if ctx.pattern in ("jp", "mix_suffix"):
            for wi in ctx.jp_idx:
                st, src = _pick_start(self._fusion_word(ctx, wi, raw, global_shift))
                r["starts"][wi] = st
                r["sources"][wi] = src
                k = ctx.jp_idx.index(wi)
                if k in raw["ctc"]:
                    r["rows"][wi] = raw["ctc"][k]
                elif wi in raw["mms_full"]:
                    r["rows"][wi] = raw["mms_full"][wi]

        for wi in ctx.meaningful:
            if wi not in r["starts"] or r["starts"][wi] is None:
                st, src = _pick_start(self._fusion_word(ctx, wi, raw, global_shift))
                r["starts"][wi] = st
                r["sources"][wi] = src

        for wi in ctx.meaningful:
            if ctx.anchored[wi]:
                r["starts"][wi] = float(words[wi].get("start") or 0)
                r["sources"][wi] = "anchor"

        en_first = min((r["starts"][wi] for wi in ctx.en_idx), default=None)
        if ctx.pattern == "mix_suffix" and en_first is not None:
            if en_first < ctx.ls + 0.05:
                en_first = None
        self._apply_constraints(ctx, r, raw, global_shift, prev_last_start, prev_last_end, onset_peaks, en_first=en_first)
        return r

    def _apply_constraints(self, ctx, r, raw, global_shift, prev_last_start, prev_last_end, onset_peaks, en_first=None, skip_overlap=False):
        idxs = ctx.meaningful
        if not idxs:
            return
        first = idxs[0]
        second = idxs[1] if len(idxs) > 1 else None
        if not skip_overlap and not ctx.anchored[first]:
            start0 = r["starts"][first]
            overlap = False
            if prev_last_start is not None and start0 < prev_last_start + 0.15:
                overlap = True
            if prev_last_end is not None and prev_last_end - start0 > 0.12:
                overlap = True
            if overlap:
                hi = (r["starts"][second] - 0.03) if second is not None else (start0 + 1.5)
                lo = 0.0
                if prev_last_start is not None:
                    lo = max(lo, prev_last_start + 0.15)
                if prev_last_end is not None:
                    lo = max(lo, prev_last_end - 0.12)
                cand_vals = [v for _, v in self._fusion_word(ctx, first, raw, global_shift)]
                if r["sources"].get(first) in ("en_mms", "prior", "repeat"):
                    cand_vals.append(start0)
                opts = [v for v in cand_vals if lo <= v <= hi]
                if opts:
                    r["starts"][first] = min(opts)
                    r["sources"][first] = "overlap"
                else:
                    peak = _strongest_peak(onset_peaks, lo, hi)
                    if peak is not None:
                        r["starts"][first] = peak
                        r["sources"][first] = "onset"
                    else:
                        r["starts"][first] = min(max(lo, start0), hi) if hi > lo else lo
                        r["sources"][first] = "overlap"

        prev = None
        prev_wi = None
        jp_count = len(ctx.jp_idx)
        for pos, wi in enumerate(idxs):
            if ctx.anchored[wi]:
                prev = r["starts"][wi]
                prev_wi = wi
                continue
            val = r["starts"][wi]
            is_jp = ctx.cls[wi] == "jp"
            if is_jp and prev is not None and prev_wi is not None:
                text_i = str(ctx.words[wi].get("text") or "")
                if text_i in ("っ", "ッ"):
                    # a small tsu follows the previous mora closely; acoustic models
                    # tend to smear it into the neighbouring vowel
                    gap_in = float(ctx.words[wi].get("start") or 0) - float(ctx.words[prev_wi].get("start") or 0)
                    base_i = float(ctx.words[wi].get("start") or 0) + global_shift
                    nxt_val = r["starts"].get(idxs[pos + 1]) if pos + 1 < len(idxs) else None
                    if (0.02 <= gap_in <= 0.35 and base_i >= prev + MIN_DUR
                            and (nxt_val is None or base_i <= nxt_val - 0.005)):
                        val = base_i
                        r["sources"][wi] = "sokuon"
            if is_jp and ctx.pattern == "mix_suffix" and en_first is not None and pos < jp_count:
                bound = en_first - 0.02
                if val > bound:
                    cands = self._fusion_word(ctx, wi, raw, global_shift)
                    opts = [c[1] for c in cands if c[1] <= bound]
                    val = max(opts) if opts else bound
                    r["sources"][wi] = "bound"
            if prev is not None and val < prev + MIN_DUR:
                cands = self._fusion_word(ctx, wi, raw, global_shift)
                opts = [c[1] for c in cands if c[1] >= prev + MIN_DUR]
                val = min(opts) if opts else prev + MIN_DUR
                r["sources"][wi] = "order"
            r["starts"][wi] = val
            prev = val
            prev_wi = wi

        if ctx.pattern == "mix_suffix" and ctx.en_idx and ctx.jp_idx:
            prev = max(r["starts"][wi] for wi in ctx.jp_idx)
            for wi in ctx.en_idx:
                if ctx.anchored[wi]:
                    prev = r["starts"][wi]
                    continue
                if r["starts"][wi] < prev + MIN_DUR:
                    r["starts"][wi] = prev + MIN_DUR
                    r["sources"][wi] = "order"
                prev = r["starts"][wi]

    def _fix_compressed_pairs(self, dur, ctxs, results, mms_c):
        groups = {}
        pairs = []
        for ctx, res in zip(ctxs, results):
            if ctx.pattern != "mix_suffix" or not ctx.repeat_pair or res.get("repeat"):
                continue
            key = re.sub(r"[^a-z']", "", str(ctx.words[ctx.en_idx[0]].get("text") or "").lower())
            sp = float(res["starts"][ctx.en_idx[1]]) - float(res["starts"][ctx.en_idx[0]])
            if res["sources"].get(ctx.en_idx[0]) != "prior":
                pairs.append((ctx, res, key, sp))
            if sp > 0.25:
                groups.setdefault(key, []).append(sp)
        med = {k: _median(v) for k, v in groups.items() if len(v) >= 2}
        for ctx, res, key, sp in pairs:
            m = med.get(key)
            if not m or sp >= max(0.20, 0.45 * m):
                continue
            word_list = [ctx.words[i] for i in ctx.en_idx]
            n = len(word_list)
            last_jp = max(res["starts"][i] for i in ctx.jp_idx) if ctx.jp_idx else ctx.ls
            a = max(ctx.ls - 0.05, last_jp + 0.02)
            b = min(dur, max(ctx.next_ls + 0.9, a + 1.4)) if ctx.has_next else min(dur, a + 1.5)
            rows = mms_c(word_list, a, b)
            if not _complete_rows(rows, n):
                continue
            starts = [float(rows[k]["start"]) for k in range(n)]
            prev = last_jp
            for k in range(n):
                if starts[k] < prev + MIN_DUR:
                    starts[k] = prev + MIN_DUR
                prev = starts[k]
            for k, wi in enumerate(ctx.en_idx):
                res["starts"][wi] = starts[k]
                res["sources"][wi] = "en_mms"
                res["rows"][wi] = rows[k]

    def _expand_token_repeats(self, ctxs, results, onset_peaks, audio, sr, dur, global_shift):
        """Second pass: detect single-character stutters from stretch duration, onset
        peaks and consonant-noise evidence, then expand them into repeated words."""
        if onset_peaks is None:
            return
        times, strengths = onset_peaks
        for li, (ctx, res) in enumerate(zip(ctxs, results)):
            if res.get("repeat"):
                continue
            words = ctx.words
            meaningful = ctx.meaningful
            if len(meaningful) < 2 or any(ctx.anchored):
                continue
            gaps = []
            for a, b in zip(meaningful, meaningful[1:]):
                g = float(words[b].get("start") or 0) - float(words[a].get("start") or 0)
                if 0.06 <= g <= 0.60:
                    gaps.append(g)
            typ = float(np.mean(gaps)) if gaps else 0.2
            period = min(0.34, max(0.205, typ))
            plans = {}
            for pos, wi in enumerate(meaningful[:-1]):
                if wi not in res.get("starts", {}):
                    continue
                nxt = meaningful[pos + 1]
                if nxt not in res.get("starts", {}):
                    continue
                txt = str(words[wi].get("text") or "").strip()
                if len(txt) != 1 or ctx.cls[wi] != "jp" or txt in ("っ", "ッ"):
                    continue
                ps = float(res["starts"][wi])
                pn = float(res["starts"][nxt])
                if pn - ps < 0.55:
                    continue
                q = float(words[wi].get("start") or 0)
                qn = float(words[nxt].get("start") or 0)
                span = qn - q
                if span <= 0.45:
                    continue
                k = int(round(span / period))
                if not (5 <= k <= 8):
                    continue
                lo = max(0.0, min(q, ps) - (0.18 if pos == 0 else 0.10))
                hi = min((ctx.next_ls - 0.05) if ctx.has_next else dur, qn + 0.22)
                if hi - lo < 0.35:
                    continue
                chain = _onset_chain_exact(times, strengths, lo, hi, k, target=0.23)
                if not chain:
                    continue
                flats = _peak_noise_flatness(audio, sr, lo, hi, chain)
                hits = sum(1 for v in flats if v >= 0.08)
                if hits < int(np.ceil(0.75 * k)):
                    continue
                starts = [max(0.0, t - 0.04) for t in chain]
                for a in range(1, len(starts)):
                    if starts[a] < starts[a - 1] + MIN_DUR:
                        starts[a] = starts[a - 1] + MIN_DUR
                plans[wi] = {"text": txt, "count": k, "starts": starts, "raw": chain,
                             "hits": hits, "pos": pos}
            if not plans:
                continue
            free_starts = {}
            for wi in meaningful:
                if wi not in plans and wi in res.get("starts", {}):
                    free_starts[wi] = float(res["starts"][wi])
            if len(plans) >= 2:
                plan_by_pos = {p["pos"]: p for p in plans.values()}
                heads = [-1] + sorted(plan_by_pos) + [len(meaningful)]
                for seg in range(len(heads) - 1):
                    lp, rp = heads[seg], heads[seg + 1]
                    if rp - lp <= 1:
                        continue
                    free_idx = [meaningful[p] for p in range(lp + 1, rp)]
                    if lp >= 0:
                        left_raw = plan_by_pos[lp]["raw"][-1] + 0.04
                    else:
                        left_raw = max(0.0, min(ctx.ls, free_starts.get(free_idx[0], ctx.ls)) - 0.15)
                    if rp < len(meaningful):
                        right_raw = plan_by_pos[rp]["raw"][0] - 0.05
                    else:
                        nxt_first = None
                        if li + 1 < len(ctxs) and ctxs[li + 1].meaningful and results[li + 1].get("starts"):
                            vals = [float(results[li + 1]["starts"][w]) for w in ctxs[li + 1].meaningful
                                    if w in results[li + 1]["starts"]]
                            if vals:
                                nxt_first = min(vals)
                        stop = min(ctx.next_ls, nxt_first) if (ctx.has_next and nxt_first is not None) else (
                            ctx.next_ls if ctx.has_next else dur)
                        right_raw = stop - 0.05
                    picks = _pick_onset_peaks(times, strengths, left_raw + 0.03, right_raw, len(free_idx))
                    for j, wi in enumerate(free_idx):
                        if j < len(picks):
                            free_starts[wi] = max(0.0, picks[j][0] - 0.04)
            last_idx = meaningful[-1]
            prov_last_start = float(res["starts"][last_idx])
            nxt_first_prov = None
            if li + 1 < len(ctxs) and ctxs[li + 1].meaningful and results[li + 1].get("starts"):
                vals = [float(results[li + 1]["starts"][w]) for w in ctxs[li + 1].meaningful
                        if w in results[li + 1]["starts"]]
                if vals:
                    nxt_first_prov = min(vals)
            if res.get("trail_end") is not None:
                last_end = float(res["trail_end"]) + 0.05
            else:
                row = res.get("rows", {}).get(last_idx)
                ae = float(row.get("end", 0)) if row else 0.0
                w = words[last_idx]
                dur_in = max(MIN_DUR, float(w.get("end") or 0) - float(w.get("start") or 0))
                last_end = max(ae, prov_last_start + dur_in)
                if nxt_first_prov is not None:
                    last_end = min(last_end, nxt_first_prov)
                last_end = max(prov_last_start + MIN_DUR, last_end)
            expanded = []
            orig_entry = {}
            for wi, w in enumerate(words):
                if wi in plans:
                    p = plans[wi]
                    for c in range(p["count"]):
                        e = {"id": w.get("id") if c == 0 else None, "text": w.get("text"),
                             "start": p["starts"][c], "orig_wi": wi if c == 0 else None,
                             "copy": c, "plan_wi": wi, "plan_copy": c,
                             "source": "token_repeat", "conf": 0.9}
                        expanded.append(e)
                        if c == 0:
                            orig_entry[wi] = e
                else:
                    if wi in free_starts:
                        st = free_starts[wi]
                        src = "onset_refine" if len(plans) >= 2 and wi in meaningful else res.get("sources", {}).get(wi, "keep")
                    else:
                        st = float(w.get("start") or 0) + global_shift
                        src = "punct"
                    e = {"id": w.get("id"), "text": w.get("text"), "start": st,
                         "orig_wi": wi, "copy": 0, "source": src,
                         "conf": 0.85 if ctx.cls[wi] != "punct" else 0.6}
                    expanded.append(e)
                    orig_entry[wi] = e
            prev = -1e9
            for e in expanded:
                if e["start"] < prev + MIN_DUR:
                    e["start"] = prev + MIN_DUR
                prev = e["start"]
            for j in range(len(expanded) - 1):
                st = round(max(0.0, expanded[j]["start"]), 3)
                ne = round(max(st + MIN_DUR, expanded[j + 1]["start"]), 3)
                expanded[j]["start"] = st
                expanded[j]["end"] = ne
            last_st = round(max(0.0, expanded[-1]["start"]), 3)
            expanded[-1]["start"] = last_st
            expanded[-1]["end"] = round(max(last_st + MIN_DUR, last_end), 3)
            rep_words = []
            for e in expanded:
                rep_words.append({
                    "id": e["id"], "text": e["text"], "start": e["start"], "end": e["end"],
                    "conf": round(float(e.get("conf", 0.85)), 3), "source": e.get("source", ""),
                    "repeat": e.get("plan_copy", e.get("copy", 0)) + 1,
                })
            groups = []
            for wi in sorted(plans, key=lambda x: plans[x]["starts"][0]):
                p = plans[wi]
                es = [e for e in expanded if e.get("plan_wi") == wi]
                groups.append({
                    "text": p["text"], "count": p["count"],
                    "start": round(float(es[0]["start"]), 3) if es else round(p["starts"][0], 3),
                    "end": round(float(es[-1]["end"]), 3) if es else round(p["starts"][-1] + 0.2, 3),
                })
            conf = round(min(0.95, 0.8 + 0.03 * min(p["hits"] for p in plans.values())), 3)
            rep = {
                "lineId": ctx.line.get("id"), "kind": "tokens",
                "count": max(p["count"] for p in plans.values()),
                "words": rep_words, "groups": groups, "conf": conf,
            }
            for wi in meaningful:
                e = orig_entry.get(wi)
                if e is None:
                    continue
                res["starts"][wi] = float(e["start"])
                res.setdefault("sources", {})[wi] = e.get("source", "")
                res.setdefault("rows", {})[wi] = {"start": float(e["start"]), "end": float(e["end"]), "score": -3.0}
            res["repeat"] = rep

    def align_project(self, audio_path: str, project: dict) -> dict:
        audio, sr = self.vocals(audio_path)
        dur = len(audio) / sr
        lines = [
            l for l in (project.get("lines") or [])
            if any(str(w.get("text") or "").strip() for w in (l.get("words") or []))
        ]
        ctxs = [_build_line_ctx(line, li, lines) for li, line in enumerate(lines)]
        cache = {}

        def mms_c(words, a, b):
            a2 = round(max(0.0, float(a)), 3)
            b2 = round(min(dur, float(b)), 3)
            key = ("mms", tuple(str(w.get("text") or "") for w in words), a2, b2)
            if key not in cache:
                cache[key] = self.align_mms_window(audio, sr, words, a2, b2) or {}
            return cache[key]

        def ctc_c(words, a, b):
            a2 = round(max(0.0, float(a)), 3)
            b2 = round(min(dur, float(b)), 3)
            key = ("ctc", tuple(str(w.get("text") or "") for w in words), a2, b2)
            if key not in cache:
                cache[key] = self._ctc_window(audio, sr, words, a2, b2)
            return cache[key]

        def prior_c(words, ls, le):
            key = ("prior", tuple(str(w.get("text") or "") for w in words), round(ls, 3), round(le, 3))
            if key not in cache:
                cache[key] = self.find_repeat_prior(audio, sr, words, ls, le)
            return cache[key]

        def mms_r(words, a, b):
            return self._robust_rows(mms_c, words, a, b, self._mms_keys(words)) or {}

        def ctc_r(words, a, b):
            return self._robust_rows(ctc_c, words, a, b, self._ctc_keys(words)) or {}

        all_shifts = []
        for ctx in ctxs:
            raw = self._compute_line_raw(audio, sr, dur, ctx, mms_r, ctc_r, prior_c)
            for wi in ctx.meaningful:
                q = float(ctx.words[wi].get("start") or 0)
                if ctx.cls[wi] == "jp" and wi in ctx.jp_idx:
                    row = raw["ctc"].get(ctx.jp_idx.index(wi))
                    if row:
                        sh = row["start"] - q
                        if -0.15 <= sh <= 0.4:
                            all_shifts.append(sh)
                row = raw["mms_full"].get(wi)
                if row:
                    sh = row["start"] - q
                    if -0.15 <= sh <= 0.4:
                        all_shifts.append(sh)
        global_shift = float(_median(all_shifts)) if all_shifts else 0.0
        onset_peaks = _build_onset_peaks(audio, sr)

        results = []
        prev_last_start = None
        prev_last_end = None
        for ctx in ctxs:
            res = self._align_ctx(audio, sr, dur, ctx, global_shift, mms_r, prev_last_start, prev_last_end, onset_peaks)
            results.append(res)
            last_idx = ctx.meaningful[-1] if ctx.meaningful else None
            if last_idx is not None:
                ls = float(res["starts"][last_idx])
                prev_last_start = ls
                row = res.get("rows", {}).get(last_idx)
                if res.get("repeat") and res["repeat"].get("words"):
                    last_word = res["repeat"]["words"][-1]
                    le = float(last_word["end"])
                elif row and float(row.get("end") or 0) > ls + 0.02:
                    le = float(row["end"])
                else:
                    w = ctx.words[last_idx]
                    le = ls + max(0.10, min(0.5, float(w.get("end") or 0) - float(w.get("start") or 0)))
                prev_last_end = le

        self._fix_compressed_pairs(dur, ctxs, results, mms_r)
        self._expand_token_repeats(ctxs, results, onset_peaks, audio, sr, dur, global_shift)
        next_firsts = []
        for i in range(len(ctxs)):
            if i + 1 < len(ctxs) and ctxs[i + 1].meaningful and results[i + 1]["starts"]:
                nxt = ctxs[i + 1]
                next_firsts.append(min(float(results[i + 1]["starts"][wi]) for wi in nxt.meaningful))
            else:
                next_firsts.append(None)

        updates = []
        repeats = []
        stats = {
            "engine": "ctc",
            "lines": 0, "words": 0, "changed": 0, "moved": 0,
            "uncertain": 0, "anchors": 0, "coverage": 0, "mms": 0,
            "repeats": 0, "repeatWords": 0,
            "globalShift": round(global_shift, 4), "mode": {},
        }
        supported = 0
        for line_i, (ctx, res) in enumerate(zip(ctxs, results)):
            if res.get("repeat"):
                rep = res["repeat"]
                repeats.append({k: v for k, v in rep.items() if k != "_first"})
                stats["repeats"] += 1
                stats["repeatWords"] += max(0, len(rep["words"]) - len(ctx.words))
            stats["lines"] += 1
            words = ctx.words
            starts = [None] * len(words)
            for wi in ctx.meaningful:
                starts[wi] = float(res["starts"][wi])
            for wi, k in enumerate(ctx.cls):
                if k != "punct":
                    continue
                q = float(words[wi].get("start") or 0) + global_shift
                prev_m = max([starts[j] for j in ctx.meaningful if j < wi], default=None)
                next_m = min([starts[j] for j in ctx.meaningful if j > wi], default=None)
                if prev_m is not None:
                    q = max(q, prev_m + MIN_DUR)
                if next_m is not None:
                    q = min(q, next_m - MIN_DUR)
                starts[wi] = q
            for i in range(1, len(starts)):
                if starts[i] is None:
                    starts[i] = starts[i - 1] + MIN_DUR
                elif starts[i] < starts[i - 1] + MIN_DUR:
                    starts[i] = starts[i - 1] + MIN_DUR
            line_mode = "keep"
            for wi, w in enumerate(words):
                anchor = bool(w.get("locked") or w.get("manual"))
                ns = max(0.0, round(starts[wi], 3))
                if anchor:
                    ns = round(max(0.0, float(w.get("start") or 0)), 3)
                    ne = round(max(ns + MIN_DUR, float(w.get("end") or 0)), 3)
                elif wi + 1 < len(words):
                    ne = round(max(ns + MIN_DUR, starts[wi + 1]), 3)
                else:
                    row = res.get("rows", {}).get(wi)
                    ae = float(row.get("end", 0)) if row else 0.0
                    if res.get("trail_end") is not None:
                        te_cap = float(res["trail_end"]) + 0.05
                        ne = round(max(ns + MIN_DUR, te_cap), 3)
                    else:
                        dur_in = max(MIN_DUR, float(w.get("end") or 0) - float(w.get("start") or 0))
                        ne = round(max(ae, ns + dur_in), 3)
                    cap = next_firsts[line_i]
                    if cap is not None:
                        ne = min(ne, round(max(ns + MIN_DUR, cap), 3))
                    ne = max(ns + MIN_DUR, ne)
                src = res["sources"].get(wi, "keep") if wi in res["sources"] else "keep"
                conf = 1.0 if anchor else (0.85 if src in ("mms", "en_mms", "prior", "repeat") else (0.75 if src == "ctc" else 0.6))
                updates.append({
                    "id": w.get("id"),
                    "lineId": ctx.line.get("id"),
                    "start": ns,
                    "end": ne,
                    "conf": round(conf, 3),
                    "shift": round(ns - float(w.get("start") or 0), 3),
                    "moved": abs(ns - float(w.get("start") or 0)) >= 0.012,
                    "anchor": anchor,
                    "source": src,
                })
                stats["words"] += 1
                if anchor:
                    stats["anchors"] += 1
                if abs(ns - float(w.get("start") or 0)) >= 0.0005 or abs(ne - float(w.get("end") or 0)) >= 0.0005:
                    stats["changed"] += 1
                if abs(ns - float(w.get("start") or 0)) >= 0.012:
                    stats["moved"] += 1
                if src in ("mms", "en_mms", "prior", "repeat"):
                    stats["mms"] += 1
                    supported += 1
                    line_mode = "mms"
                elif src == "ctc":
                    supported += 1
                    if line_mode != "mms":
                        line_mode = "ctc"
                if conf < 0.5 and src != "anchor":
                    stats["uncertain"] += 1
            stats["mode"][line_mode] = stats["mode"].get(line_mode, 0) + 1
        stats["coverage"] = round(supported / max(1, stats["words"]), 3)
        return {"updates": updates, "stats": stats, "engine": "ctc", "repeats": repeats}


_aligner: Aligner | None = None


def get_aligner() -> Aligner:
    global _aligner
    if _aligner is None:
        _aligner = Aligner()
    return _aligner


def align_file(audio_path: str, project: dict) -> dict:
    return get_aligner().align_project(audio_path, project)


if __name__ == "__main__":
    import argparse

    ap = argparse.ArgumentParser()
    ap.add_argument("audio")
    ap.add_argument("project")
    ap.add_argument("--out", default="aligned.json")
    args = ap.parse_args()
    proj = json.loads(Path(args.project).read_text(encoding="utf-8"))
    result = align_file(args.audio, proj)
    Path(args.out).write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(result["stats"], ensure_ascii=False))
