/* eslint-disable @typescript-eslint/no-explicit-any */
import { toast } from "sonner";
import { getLegacy } from "../legacy/legacy";
import { bumpProject, getState, setState } from "../store";
import type {
  AppState,
  CorrectionEngine,
  CorrectionOpts,
  CorrectionScope,
  CorrectionStrength,
  DialogState,
  Line,
  PreviewData,
  PreviewRow,
  Project,
  Word
} from "../lib/types";
import {
  allWords,
  clamp,
  extent,
  formatClock,
  formatDurationText,
  lineEnd,
  lineNumber,
  lineStart,
  lineText,
  makeEmptyProject,
  orderedLines,
  round3,
  sanitizeProject,
  uid
} from "../lib/format";

const lf = getLegacy();
const F = lf.LyricFormats;
export const engine = new lf.AudioEngine();

const st = (): AppState => getState();

let timeline: any = null;
let history: string[] = [];
let histIdx = -1;
let saveTimer: number | null = null;
let rafId = 0;
let clickTimesCache: number[] | null = null;
let clickScheduledKeys = new Set<string>();
let clickNodes: any[] = [];
let dragDepth = 0;
let restoredFromSession = false;
let alignCache: { buffer: AudioBuffer; analysis: any } | null = null;
let corrRunning = false;
let corrCancel = false;
let hqAbort: AbortController | null = null;
let lastCorrStage = "";
let pendingCorrection: { result: any; opts: CorrectionOpts; preview: PreviewData } | null = null;
let booted = false;
let focusBeforeDialog: HTMLElement | null = null;

const LS_KEY = "lyricflow.session.v1";
const hqBase =
  (location.protocol === "http:" || location.protocol === "https:") && location.port === "8765"
    ? ""
    : "http://127.0.0.1:8765";
let hqReady = false;
let hqCheckedAt = 0;
let hqChecking: Promise<boolean> | null = null;

/* =========================================================
   Notifications & small helpers
   ========================================================= */

export function notify(message: string, kind?: "success" | "error" | null, ms?: number): void {
  const duration = ms && ms > 0 ? ms : kind === "error" ? 4200 : 2800;
  if (kind === "success") toast.success(message, { duration });
  else if (kind === "error") toast.error(message, { duration });
  else toast(message, { duration });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function findLine(lineId: string | null | undefined): Line | null {
  if (!lineId) return null;
  return st().project.lines.find((line) => line.id === lineId) || null;
}

function findWord(wordId: string | null | undefined): { line: Line; word: Word; index: number } | null {
  if (!wordId) return null;
  const lines = st().project.lines;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (let j = 0; j < line.words.length; j++) {
      if (line.words[j].id === wordId) return { line, word: line.words[j], index: j };
    }
  }
  return null;
}

function currentWord(): { line: Line; word: Word; index: number } | null {
  return findWord(st().selection.wordId);
}

function currentLine(): Line | null {
  const s = st();
  if (s.selection.lineId) {
    const byId = findLine(s.selection.lineId);
    if (byId) return byId;
  }
  const rec = currentWord();
  return rec ? rec.line : null;
}

export function lineAtTime(project: Project, time: number): Line | null {
  let found: Line | null = null;
  const lines = orderedLines(project);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (time >= lineStart(line) - 0.02 && time <= lineEnd(line) + 0.02) found = line;
  }
  return found;
}

export function songEnd(): number {
  return Math.max(st().audioReady ? st().audioDuration : 0, extent(st().project));
}

export function progressDuration(): number {
  return st().audioReady ? st().audioDuration : extent(st().project);
}

export function reviewWords(project: Project): Array<{ line: Line; word: Word }> {
  const out: Array<{ line: Line; word: Word }> = [];
  (project.lines || []).forEach((line) => {
    (line.words || []).forEach((w) => {
      if (!String(w.text || "").trim()) return;
      if (w.locked || w.manual) return;
      if (w.conf != null && isFinite(w.conf) && w.conf < 0.5) out.push({ line, word: w });
    });
  });
  out.sort((a, b) => a.word.start - b.word.start);
  return out;
}

function copyWordMeta(from: Word, to: Word): Word {
  if (!from || !to) return to;
  if (from.locked) to.locked = true;
  if (from.manual) to.manual = true;
  if (isFinite(Number(from.conf))) to.conf = from.conf;
  return to;
}

function markManual(words: Array<Word | null | undefined>): void {
  let touched = false;
  (words || []).forEach((w) => {
    if (!w) return;
    if (w.locked) {
      if (w.conf !== 1) {
        w.conf = 1;
        touched = true;
      }
      return;
    }
    if (!w.manual) {
      w.manual = true;
      touched = true;
    }
    if (w.conf !== 1) {
      w.conf = 1;
      touched = true;
    }
  });
  if (!touched) return;
  bumpProject();
  scheduleSave();
}

/* =========================================================
   History
   ========================================================= */

function snapshot(): string {
  return JSON.stringify(st().project);
}

function updateHistoryFlags(): void {
  setState({ canUndo: histIdx > 0, canRedo: histIdx < history.length - 1 });
}

function pushHistory(): void {
  clickTimesCache = null;
  const snap = snapshot();
  if (histIdx >= 0 && history[histIdx] === snap) {
    updateHistoryFlags();
    scheduleSave();
    return;
  }
  history = history.slice(0, histIdx + 1);
  history.push(snap);
  if (history.length > 100) history.shift();
  histIdx = history.length - 1;
  updateHistoryFlags();
  scheduleSave();
}

function resetHistory(): void {
  clickTimesCache = null;
  history = [snapshot()];
  histIdx = 0;
  updateHistoryFlags();
}

function applyHistory(index: number): void {
  let parsed: any;
  try {
    parsed = JSON.parse(history[index]);
  } catch {
    return;
  }
  const project = sanitizeProject(parsed);
  const s = st();
  const selection = { ...s.selection };
  if (!project.lines.some((l) => l.id === selection.lineId)) selection.lineId = null;
  if (selection.wordId && !project.lines.some((l) => l.words.some((w) => w.id === selection.wordId))) {
    selection.wordId = null;
  }
  histIdx = index;
  updateHistoryFlags();
  setState({ project, selection });
  timeline?.render();
  scheduleSave();
}

function undo(): void {
  if (histIdx > 0) applyHistory(histIdx - 1);
  else notify("没有可撤销的操作");
}

function redo(): void {
  if (histIdx < history.length - 1) applyHistory(histIdx + 1);
  else notify("没有可重做的操作");
}

function commitAndRender(opts: { render?: boolean; history?: boolean; save?: boolean } = {}): void {
  if (opts.history !== false) pushHistory();
  bumpProject();
  if (opts.render !== false) timeline?.render();
  if (opts.save !== false) scheduleSave();
}

/* =========================================================
   Dialogs
   ========================================================= */

function captureDialogFocus(): void {
  const active = document.activeElement as HTMLElement | null;
  if (!active) return;
  if (active.closest && active.closest('[role="dialog"]')) return;
  focusBeforeDialog = active;
}

function openDialog(dialog: DialogState): void {
  captureDialogFocus();
  setState({ dialog });
}

export function restoreDialogFocus(event?: { preventDefault: () => void }): void {
  if (st().dialog) return;
  const target = focusBeforeDialog;
  focusBeforeDialog = null;
  if (target && document.contains(target) && typeof target.focus === "function") {
    if (event) event.preventDefault();
    requestAnimationFrame(() => {
      try {
        target.focus({ preventScroll: true });
      } catch {
        /* noop */
      }
    });
  }
}

function closeDialog(): void {
  const s = st();
  if (s.corrRunning) {
    corrCancel = true;
    if (hqAbort) hqAbort.abort();
    setState({ dialog: null, corrCancelling: true });
    return;
  }
  setState({ dialog: null });
}

/* =========================================================
   Persistence
   ========================================================= */

function scheduleSave(): void {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    saveTimer = null;
    saveSession();
  }, 350);
}

function saveSession(): void {
  const s = st();
  try {
    localStorage.setItem(
      LS_KEY,
      JSON.stringify({
        project: s.project,
        zoom: s.zoom,
        volume: s.volume,
        muted: s.muted,
        metronome: s.metronome,
        metronomeVolume: s.metronomeVolume,
        spectrum: s.spectrum,
        showPlayhead: s.showPlayhead,
        showLyrics: s.showLyrics,
        romaji: s.romaji,
        bpm: s.bpm,
        beatOffset: s.beatOffset,
        showGrid: s.showGrid,
        loopLine: s.loopLine,
        audioName: s.audioName,
        lyricsName: s.lyricsName,
        savedAt: Date.now()
      })
    );
  } catch {
    /* storage failures must not interrupt editing */
  }
}

function restoreSession(): void {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(LS_KEY);
  } catch {
    return;
  }
  if (!raw) return;
  let data: any;
  try {
    data = JSON.parse(raw);
  } catch {
    return;
  }
  if (!data) return;
  const patch: Partial<AppState> = {};
  if (data.project) {
    const p = sanitizeProject(data.project);
    if (p.lines.length) {
      patch.project = p;
      restoredFromSession = true;
    }
  }
  if (isFinite(data.zoom)) patch.zoom = clamp(Number(data.zoom), 30, 420);
  if (isFinite(data.volume)) patch.volume = clamp(Number(data.volume), 0, 1);
  patch.muted = !!data.muted;
  if (typeof data.metronome === "boolean") patch.metronome = data.metronome;
  if (isFinite(data.metronomeVolume)) patch.metronomeVolume = clamp(Number(data.metronomeVolume), 0, 1);
  if (typeof data.spectrum === "boolean") patch.spectrum = data.spectrum;
  if (typeof data.showPlayhead === "boolean") patch.showPlayhead = data.showPlayhead;
  if (typeof data.showLyrics === "boolean") patch.showLyrics = data.showLyrics;
  if (typeof data.romaji === "boolean") patch.romaji = data.romaji;
  if (typeof data.showGrid === "boolean") patch.showGrid = data.showGrid;
  if (isFinite(data.bpm)) patch.bpm = clamp(Number(data.bpm), 0, 240);
  if (isFinite(data.beatOffset)) patch.beatOffset = Math.max(0, Number(data.beatOffset));
  if (typeof data.loopLine === "boolean") patch.loopLine = data.loopLine;
  if (data.audioName) patch.audioName = String(data.audioName);
  if (data.lyricsName) patch.lyricsName = String(data.lyricsName);
  setState(patch);
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error("no idb"));
      return;
    }
    const req = indexedDB.open("lyricflow", 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("audio")) db.createObjectStore("audio");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("idb error"));
  });
  return dbPromise;
}

async function saveAudioBlob(file: Blob & { name?: string }): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("audio", "readwrite");
      tx.objectStore("audio").put(
        {
          blob: file,
          name: file.name,
          type: file.type,
          savedAt: Date.now()
        },
        "current"
      );
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    /* ignore private mode / quota issues */
  }
}

function readAudioBlob(): Promise<any> {
  return openDB().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction("audio", "readonly");
        const req = tx.objectStore("audio").get("current");
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      })
  );
}

async function clearAudioBlob(): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction("audio", "readwrite");
      tx.objectStore("audio").delete("current");
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    /* noop */
  }
}

async function restoreAudio(): Promise<void> {
  let rec: any;
  try {
    rec = await readAudioBlob();
  } catch {
    return;
  }
  if (!rec || !rec.blob) return;
  try {
    await engine.loadBlob(rec.blob, rec.name || "已恢复音频");
    const name = rec.name || "已恢复音频";
    alignCache = null;
    stopTicker();
    setState({
      audioName: name,
      audioReady: true,
      audioDuration: engine.duration,
      playing: false,
      playhead: Math.min(st().playhead, engine.duration)
    });
    timeline?.render();
    if (st().bpm > 0) {
      /* keep restored tempo */
    } else {
      detectBeats(false);
    }
    notify("已恢复上次的音频", "success", 2000);
  } catch {
    clearAudioBlob();
  }
}

/* =========================================================
   Playback & seeking
   ========================================================= */

function startTicker(): void {
  if (rafId) return;
  rafId = requestAnimationFrame(tick);
}

function stopTicker(): void {
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
}

function tick(): void {
  rafId = 0;
  const s = st();
  if (!s.playing) return;
  const t = engine.getTime();

  if (s.loopLine) {
    const loopLine = lineAtTime(s.project, t) || currentLine();
    if (loopLine) {
      const ls = lineStart(loopLine);
      const le = lineEnd(loopLine);
      if (le > ls + 0.08 && t >= le - 0.02) {
        setState({ playhead: ls });
        engine.seek(ls);
        resetClickTrack(ls);
        timeline?.updatePlayhead(ls);
        if (s.spectrum) timeline?.drawSpectrum(engine.getSpectrum());
        rafId = requestAnimationFrame(tick);
        return;
      }
    }
  }

  setState({ playhead: t });
  scheduleClickTrack(t, t + 1.0);
  timeline?.updatePlayhead(t);

  if (s.spectrum) {
    const data = engine.getSpectrum();
    if (data) timeline?.drawSpectrum(data);
  }

  if (engine.ready && t >= engine.duration - 0.015) {
    pausePlayback();
    setState({ playhead: engine.duration });
    timeline?.updatePlayhead(engine.duration);
    return;
  }
  rafId = requestAnimationFrame(tick);
}

function startPlayback(): void {
  if (!engine.ready) {
    notify("请先载入音频，或点击「示例」体验");
    return;
  }
  const s = st();
  let from = s.playhead;
  if (from >= engine.duration - 0.03) from = 0;
  engine.play(from);
  setState({ playing: true, playhead: from });
  if (timeline) timeline.following = true;
  startTicker();
  resetClickTrack(from);
}

function pausePlayback(): void {
  if (!st().playing) return;
  engine.pause();
  const t = engine.getTime();
  stopClickNodes();
  stopTicker();
  setState({ playing: false, playhead: t });
  timeline?.updatePlayhead(t);
  timeline?.clearSpectrum();
  scheduleSave();
}

function togglePlayback(): void {
  if (st().playing) pausePlayback();
  else startPlayback();
}

function stopPlayback(): void {
  engine.stop();
  stopClickNodes();
  stopTicker();
  setState({ playing: false, playhead: 0 });
  timeline?.updatePlayhead(0);
  timeline?.clearSpectrum();
  if (timeline) timeline.following = true;
}

function seekTo(time: number): void {
  const max = engine.ready ? engine.duration : Math.max(extent(st().project), 0);
  const clamped = clamp(Number(time) || 0, 0, max || 0);
  setState({ playhead: clamped });
  if (engine.ready) engine.seek(clamped);
  if (st().playing) resetClickTrack(clamped);
  else stopClickNodes();
  timeline?.updatePlayhead(clamped);
  if (st().playing && timeline) timeline.following = true;
}

function playLine(lineId: string): void {
  const line = findLine(lineId);
  if (!line) return;
  const start = lineStart(line);
  seekTo(start);
  if (!engine.ready) {
    notify("载入音频后即可从本行开始播放");
    return;
  }
  if (st().playing) {
    engine.seek(start);
    if (timeline) timeline.following = true;
  } else {
    startPlayback();
  }
}

/* ---------------- Metronome clicks ---------------- */

function collectClickTimes(): number[] {
  const arr: number[] = [];
  (st().project.lines || []).forEach((line) => {
    (line.words || []).forEach((w) => {
      const t = Number(w.start);
      if (isFinite(t) && t >= 0) arr.push(t);
    });
  });
  arr.sort((a, b) => a - b);
  const out: number[] = [];
  arr.forEach((t) => {
    if (!out.length || t - out[out.length - 1] > 0.008) out.push(t);
  });
  return out;
}

function stopClickNodes(): void {
  clickNodes.forEach((n) => {
    try {
      n.osc.onended = null;
      n.osc.stop();
    } catch {
      /* already stopped */
    }
    try {
      n.osc.disconnect();
    } catch {
      /* noop */
    }
    try {
      n.gain.disconnect();
    } catch {
      /* noop */
    }
  });
  clickNodes = [];
}

function resetClickTrack(from: number): void {
  stopClickNodes();
  clickTimesCache = collectClickTimes();
  clickScheduledKeys = new Set();
  const s = st();
  if (s.playing && s.metronome) scheduleClickTrack(from, Number(from) + 1.0);
}

function scheduleClickTrack(from: number, to: number): void {
  const s = st();
  if (!s.metronome || s.metronomeVolume <= 0.001 || !s.playing || !engine.ready || !engine.ctx) return;
  if (!clickTimesCache) clickTimesCache = collectClickTimes();
  const nowSong = engine.getTime();
  const ctxNow = engine.ctx.currentTime;
  let lo = 0;
  let hi = clickTimesCache.length;
  const lowTime = Number(from) - 0.04;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (clickTimesCache[mid] < lowTime) lo = mid + 1;
    else hi = mid;
  }
  for (let i = lo; i < clickTimesCache.length; i++) {
    const t = clickTimesCache[i];
    if (t > to) break;
    const key = t.toFixed(3);
    if (clickScheduledKeys.has(key)) continue;
    clickScheduledKeys.add(key);
    let when = ctxNow + (t - nowSong);
    if (when < ctxNow + 0.003) when = ctxNow + 0.003;
    const node = engine.click(when);
    if (node) {
      clickNodes.push(node);
      node.osc.onended = () => {
        const idx = clickNodes.indexOf(node);
        if (idx >= 0) clickNodes.splice(idx, 1);
      };
    }
  }
  if (clickScheduledKeys.size > 2000) {
    clickScheduledKeys.forEach((k) => {
      if (Number(k) < nowSong - 2) clickScheduledKeys.delete(k);
    });
  }
}

function toggleMetronome(): void {
  const next = !st().metronome;
  setState({ metronome: next });
  if (!next) stopClickNodes();
  else if (st().playing) resetClickTrack(engine.getTime());
  scheduleSave();
  notify(next ? "逐字节拍器：开" : "逐字节拍器：关");
}

function setMetronomeVolume(v: number): void {
  const value = clamp(Number(v) || 0, 0, 1);
  engine.setClickVolume(value);
  setState({ metronomeVolume: value });
  scheduleSave();
}

function setVolume(v: number): void {
  const next = clamp(Number(v) || 0, 0, 1);
  const patch: Partial<AppState> = { volume: next };
  if (next > 0 && st().muted) patch.muted = false;
  engine.setVolume(patch.muted ? 0 : next);
  setState(patch);
  scheduleSave();
}

function setMuted(muted: boolean): void {
  engine.setVolume(muted ? 0 : st().volume);
  setState({ muted });
  scheduleSave();
}

function adjustVolume(delta: number): void {
  setVolume(st().volume + delta);
  notify("音量 " + Math.round(st().volume * 100) + "%", null, 1200);
}

/* =========================================================
   Selection
   ========================================================= */

function selectWord(lineId: string, wordId: string): void {
  setState({ selection: { lineId, wordId } });
  timeline?.updateSelection();
  const rec = findWord(wordId);
  if (rec) timeline?.ensureVisible(rec.word.start);
}

function selectLine(lineId: string): void {
  const line = findLine(lineId);
  if (!line) return;
  setState({ selection: { lineId, wordId: null } });
  timeline?.updateSelection();
  timeline?.ensureVisible(lineStart(line));
}

function clearSelection(): void {
  setState({ selection: { lineId: null, wordId: null } });
  timeline?.updateSelection();
}

function selectAdjacentLine(dir: number): void {
  const arr = orderedLines(st().project);
  if (!arr.length) return;
  const cur = currentLine();
  const idx = cur ? arr.indexOf(cur) : -1;
  const next = idx === -1 ? (dir > 0 ? 0 : arr.length - 1) : clamp(idx + dir, 0, arr.length - 1);
  const line = arr[next];
  selectLine(line.id);
  seekTo(lineStart(line));
}

/* =========================================================
   Editing operations
   ========================================================= */

function applyWordText(lineId: string, wordId: string, raw: string): void {
  const rec = findWord(wordId);
  if (!rec) return;
  const line = rec.line;
  const word = rec.word;
  const index = rec.index;
  const tokens: string[] = F.tokenize(String(raw || ""));

  if (tokens.length === 0) {
    word.text = "";
    commitAndRender({ render: true });
    return;
  }
  if (tokens.length === 1) {
    word.text = tokens[0];
    commitAndRender({ render: true });
    return;
  }

  const dur = Math.max(0.05, word.end - word.start);
  const n = tokens.length;
  const replacement: Word[] = tokens.map((tok, i) => {
    const item: Word = {
      id: i === 0 ? word.id : uid("w"),
      text: tok,
      start: round3(word.start + (dur * i) / n),
      end: round3(word.start + (dur * (i + 1)) / n)
    };
    return copyWordMeta(word, item);
  });
  line.words.splice(index, 1, ...replacement);
  setState({ selection: { lineId: line.id, wordId: replacement[0].id } });
  commitAndRender();
}

function splitSelectedWord(): void {
  const rec = currentWord();
  if (!rec) {
    notify("先选中一个字块");
    return;
  }
  const { line, word } = rec;
  let at = st().playhead;
  if (!(at > word.start + 0.04 && at < word.end - 0.04)) at = (word.start + word.end) / 2;
  at = round3(at);
  const nw = copyWordMeta(word, { id: uid("w"), text: "", start: at, end: word.end });
  word.end = at;
  line.words.splice(rec.index + 1, 0, nw);
  setState({ selection: { lineId: line.id, wordId: nw.id } });
  commitAndRender();
  timeline?.editWordInline(nw.id);
}

function insertWord(before: boolean): void {
  const rec = currentWord();
  if (!rec) return;
  const { line, word } = rec;
  const mid = round3((word.start + word.end) / 2);
  const nw = copyWordMeta(word, { id: uid("w"), text: "", start: mid, end: word.end });
  if (before) {
    nw.start = word.start;
    nw.end = mid;
    word.start = mid;
    line.words.splice(rec.index, 0, nw);
  } else {
    word.end = mid;
    line.words.splice(rec.index + 1, 0, nw);
  }
  setState({ selection: { lineId: line.id, wordId: nw.id } });
  commitAndRender();
  timeline?.editWordInline(nw.id);
}

function nextWordInLine(line: Line, word: Word): Word | null {
  const sorted = line.words.slice().sort((a, b) => a.start - b.start);
  const idx = sorted.indexOf(word);
  return idx >= 0 && idx < sorted.length - 1 ? sorted[idx + 1] : null;
}

function toggleJoinNext(): void {
  const rec = currentWord();
  if (!rec) return;
  const { line, word } = rec;
  const sorted = line.words.slice().sort((a, b) => a.start - b.start);
  const idx = sorted.indexOf(word);
  const next = sorted[idx + 1];
  if (!next) return;
  const joined = Math.abs(word.end - next.start) <= 0.02;
  if (joined) {
    for (let i = idx + 1; i < sorted.length; i++) {
      sorted[i].start = round3(sorted[i].start + 0.1);
      sorted[i].end = round3(sorted[i].end + 0.1);
    }
    markManual(sorted.slice(idx + 1));
    notify("已在两个字之间留出 0.1s", null, 1600);
  } else {
    const gap = next.start - word.end;
    for (let j = idx + 1; j < sorted.length; j++) {
      sorted[j].start = round3(sorted[j].start - gap);
      sorted[j].end = round3(sorted[j].end - gap);
    }
    markManual(sorted.slice(idx + 1));
    notify("已吸附下一字", null, 1600);
  }
  commitAndRender();
}

function deleteWord(mode: "merge" | "gap"): void {
  const rec = currentWord();
  if (!rec) return;
  const { line, word, index } = rec;
  const byTime = line.words.slice().sort((a, b) => a.start - b.start);
  const timeIdx = byTime.indexOf(word);
  const prev = timeIdx > 0 ? byTime[timeIdx - 1] : null;
  const next = timeIdx >= 0 && timeIdx < byTime.length - 1 ? byTime[timeIdx + 1] : null;

  line.words.splice(index, 1);
  if (mode === "merge") {
    if (prev) prev.end = Math.max(prev.end, word.end);
    else if (next) next.start = Math.min(next.start, word.start);
    markManual([prev || next]);
  }

  if (!line.words.length) {
    const lineIdx = st().project.lines.indexOf(line);
    if (lineIdx >= 0) st().project.lines.splice(lineIdx, 1);
    setState({ selection: { lineId: null, wordId: null } });
  } else {
    const target = prev || next || line.words[Math.min(index, line.words.length - 1)];
    setState({ selection: { lineId: line.id, wordId: target.id } });
  }
  commitAndRender();
}

function deleteLine(lineId: string): void {
  const line = findLine(lineId);
  if (!line) return;
  const idx = st().project.lines.indexOf(line);
  if (idx >= 0) st().project.lines.splice(idx, 1);
  setState({ selection: { lineId: null, wordId: null } });
  commitAndRender();
}

function deleteSelection(): void {
  if (currentWord()) deleteWord("merge");
  else if (st().selection.lineId) deleteLine(st().selection.lineId!);
}

function nudgeSelected(delta: number): void {
  const rec = currentWord();
  if (rec) {
    const word = rec.word;
    const d = Math.max(delta, -word.start);
    word.start = round3(word.start + d);
    word.end = round3(word.end + d);
    markManual([word]);
  } else {
    const line = currentLine();
    if (!line || !line.words.length) return;
    const min = Math.min(...line.words.map((w) => w.start));
    const dl = Math.max(delta, -min);
    line.words.forEach((w) => {
      w.start = round3(w.start + dl);
      w.end = round3(w.end + dl);
    });
    markManual(line.words);
  }
  commitAndRender();
}

function lcsPairs(a: string[], b: string[]): Array<[number, number]> {
  const n = a.length;
  const m = b.length;
  if (!n || !m) return [];
  const dp: Uint16Array[] = [];
  for (let i = 0; i <= n; i++) dp.push(new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const pairs: Array<[number, number]> = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      pairs.push([i, j]);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  return pairs;
}

function alignTokens(
  tokens: string[],
  words: Word[],
  winStart: number,
  winEnd: number
): Word[] {
  if (!words.length) {
    return F.distribute(tokens, winStart, Math.max(winStart + 0.5, winEnd)).map((w: any) => ({
      id: uid("w"),
      text: w.text,
      start: w.start,
      end: w.end
    }));
  }
  const oldTexts = words.map((w) => w.text);
  const pairs = lcsPairs(oldTexts, tokens);
  const slots: Array<{ start: number; end: number } | null> = new Array(tokens.length).fill(null);
  const idByToken: Array<string | null> = new Array(tokens.length).fill(null);
  const metaByToken: Array<{ locked: boolean; manual: boolean; conf: number | null } | null> = new Array(
    tokens.length
  ).fill(null);

  pairs.forEach((pair) => {
    const w = words[pair[0]];
    slots[pair[1]] = { start: w.start, end: w.end };
    idByToken[pair[1]] = w.id;
    metaByToken[pair[1]] = {
      locked: !!w.locked,
      manual: !!w.manual,
      conf: isFinite(Number(w.conf)) ? Number(w.conf) : null
    };
  });

  if (!pairs.length) {
    return F.distribute(tokens, winStart, Math.max(winStart + 0.5, winEnd)).map((w: any) => ({
      id: uid("w"),
      text: w.text,
      start: w.start,
      end: w.end
    }));
  }

  let i = 0;
  while (i < tokens.length) {
    if (slots[i]) {
      i++;
      continue;
    }
    const a0 = i;
    let a = i;
    while (a < tokens.length && !slots[a]) a++;
    let from = i === 0 ? winStart : slots[i - 1]!.end;
    let to = a < tokens.length ? slots[a]!.start : winEnd;
    const count = a - i;
    if (!(to > from + 0.01)) {
      const need = count * 0.1;
      if (a < tokens.length && slots[a]) {
        const nextSlot = slots[a]!;
        const nextDur = Math.max(0.05, nextSlot.end - nextSlot.start);
        const takeNext = Math.min(need, nextDur * 0.45);
        nextSlot.start = round3(nextSlot.start + takeNext);
        to = nextSlot.start;
        if (to <= from + 0.005) from = Math.max(0, to - Math.max(0.05, need));
      } else if (i > 0 && slots[i - 1]) {
        const prevSlot = slots[i - 1]!;
        const prevDur = Math.max(0.05, prevSlot.end - prevSlot.start);
        const takePrev = Math.min(need, prevDur * 0.45);
        prevSlot.end = round3(prevSlot.end - takePrev);
        from = prevSlot.end;
        if (to <= from + 0.005) to = from + Math.max(0.05, need);
      } else {
        to = from + Math.max(0.05, need);
      }
    }
    for (let k = i; k < a; k++) {
      slots[k] = {
        start: round3(from + ((to - from) * (k - i)) / count),
        end: round3(from + ((to - from) * (k - i + 1)) / count)
      };
    }
    i = a;
  }

  return tokens.map((tok, idx) => {
    const s = slots[idx] || { start: winStart, end: winStart + 0.3 };
    const out: Word = {
      id: idByToken[idx] || uid("w"),
      text: tok,
      start: round3(s.start),
      end: round3(Math.max(s.start + 0.02, s.end))
    };
    const meta = metaByToken[idx];
    if (meta) {
      if (meta.locked) out.locked = true;
      if (meta.manual) out.manual = true;
      if (meta.conf != null) out.conf = meta.conf;
    }
    return out;
  });
}

function applyLineText(line: Line, text: string): void {
  const tokens: string[] = F.tokenize(text);
  const words = line.words.slice().sort((a, b) => a.start - b.start);
  const winStart = words.length ? words[0].start : line.anchor != null ? line.anchor : st().playhead;
  const winEnd = words.length ? words[words.length - 1].end : winStart + 2;

  if (!tokens.length) {
    line.words = [
      {
        id: words[0] ? words[0].id : uid("w"),
        text: "",
        start: winStart,
        end: Math.max(winStart + 0.4, winEnd)
      }
    ];
    setState({ selection: { lineId: line.id, wordId: line.words[0].id } });
    return;
  }
  const aligned = alignTokens(tokens, words, winStart, Math.max(winStart + 0.4, winEnd));
  line.words = aligned;
  setState({ selection: { lineId: line.id, wordId: aligned[0].id } });
}

function addLineAtPlayhead(): void {
  const t = clamp(st().playhead, 0, Math.max(0, songEnd()));
  let nextStart = Infinity;
  allWords(st().project).forEach((w) => {
    if (w.start > t + 0.05 && w.start < nextStart) nextStart = w.start;
  });
  let end = Math.min(t + 2, nextStart - 0.02);
  if (!(end > t + 0.25)) end = t + Math.max(0.8, Math.min(2, songEnd() - t || 2));
  const line: Line = {
    id: uid("l"),
    part: "",
    words: [{ id: uid("w"), text: "", start: round3(t), end: round3(end) }]
  };
  st().project.lines.push(line);
  setState({ selection: { lineId: line.id, wordId: line.words[0].id } });
  commitAndRender({ render: true });
  timeline?.scrollToTime(t, 0.3);
  openLineEditor(line.id);
}

function toggleWordLock(): void {
  const rec = currentWord();
  if (!rec) return;
  const w = rec.word;
  if (w.locked) {
    w.locked = false;
    w.manual = false;
    w.conf = null;
    notify("已解锁，可被智能修正改动", null, 1700);
  } else {
    w.locked = true;
    w.conf = 1;
    notify("已锁定为锚点，智能修正不会改动", "success", 2000);
  }
  commitAndRender({ render: true });
}

function toggleLineLock(): void {
  const line = currentLine();
  if (!line) return;
  const words = (line.words || []).filter((w) => String(w.text || "").trim());
  if (!words.length) return;
  const allLocked = words.every((w) => w.locked);
  words.forEach((w) => {
    if (allLocked) {
      w.locked = false;
      w.manual = false;
      w.conf = null;
    } else {
      w.locked = true;
      w.conf = 1;
    }
  });
  commitAndRender({ render: true });
  notify(allLocked ? "已解锁本行" : "已锁定本行 " + words.length + " 字为锚点", "success", 2200);
}

function reviewNext(): void {
  const project = st().project;
  const list = reviewWords(project);
  if (!list.length) return;
  const rec = currentWord();
  let idx = -1;
  if (rec) idx = list.findIndex((it) => it.word.id === rec.word.id);
  const nextIdx = (idx + 1) % list.length;
  const next = list[nextIdx];
  selectWord(next.line.id, next.word.id);
  seekTo(next.word.start);
  timeline?.scrollToTime(next.word.start, 0.34);
  notify("待确认 " + (nextIdx + 1) + "/" + list.length + " · 拖动微调，或按 K 锁定为锚点", null, 2800);
}

function reorderLineWords(lineId: string, activeId: string, overId: string): void {
  if (activeId === overId) return;
  const line = findLine(lineId);
  if (!line) return;
  const sorted = line.words.slice().sort((a, b) => a.start - b.start);
  const from = sorted.findIndex((w) => w.id === activeId);
  const to = sorted.findIndex((w) => w.id === overId);
  if (from < 0 || to < 0) return;
  const slots = sorted.map((w) => ({ start: w.start, end: w.end }));
  const next = sorted.slice();
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  next.forEach((w, i) => {
    w.start = slots[i].start;
    w.end = slots[i].end;
  });
  line.words = next;
  markManual(next);
  setState({ selection: { lineId: line.id, wordId: moved.id } });
  commitAndRender();
  notify("已调整字序，时间槽保持连续", null, 1800);
}

function setWordStartValue(value: number): void {
  const rec = currentWord();
  if (!rec) return;
  if (!isFinite(value)) return;
  rec.word.start = round3(clamp(value, 0, rec.word.end - 0.02));
  markManual([rec.word]);
  commitAndRender();
}

function setWordEndValue(value: number): void {
  const rec = currentWord();
  if (!rec) return;
  if (!isFinite(value)) return;
  rec.word.end = round3(Math.max(value, rec.word.start + 0.02));
  markManual([rec.word]);
  commitAndRender();
}

function setWordDurationValue(value: number): void {
  const rec = currentWord();
  if (!rec) return;
  if (!isFinite(value)) return;
  rec.word.end = round3(rec.word.start + Math.max(0.02, value));
  markManual([rec.word]);
  commitAndRender();
}

function setLinePartValue(value: string): void {
  const line = currentLine();
  if (!line) return;
  line.part = value.trim();
  commitAndRender();
}

/* =========================================================
   Zoom / toggles / BPM
   ========================================================= */

function setZoom(z: number, anchorTime?: number, anchorX?: number): void {
  const next = clamp(Number(z) || st().zoom, 30, 420);
  setState({ zoom: next });
  timeline?.render();
  if (anchorTime != null && timeline) {
    const x = anchorX != null ? anchorX : timeline.scroller.clientWidth / 2;
    timeline.setScroll(Math.max(0, anchorTime * next - x));
  }
  timeline?.updatePlayheadPosition(st().playhead);
  scheduleSave();
}

function zoomStep(factor: number): void {
  if (!timeline) return;
  const centerX = timeline.scroller.clientWidth / 2;
  const centerTime = (timeline.scroller.scrollLeft + centerX) / st().zoom;
  setZoom(clamp(st().zoom * factor, 30, 420), centerTime, centerX);
}

function toggleSpectrum(): void {
  const next = !st().spectrum;
  setState({ spectrum: next });
  if (!next) timeline?.clearSpectrum();
  else if (st().playing) {
    const data = engine.getSpectrum();
    if (data) timeline?.drawSpectrum(data);
  }
  scheduleSave();
  notify(next ? "频谱背景已开启" : "频谱背景已关闭");
}

function toggleLyrics(): void {
  const next = !st().showLyrics;
  setState({ showLyrics: next });
  timeline?.updatePlayhead(st().playhead);
  scheduleSave();
}

function toggleRomaji(): void {
  const next = !st().romaji;
  setState({ romaji: next, showLyrics: next ? true : st().showLyrics });
  timeline?.render();
  scheduleSave();
  notify(next ? "罗马音：开（含汉字的词不显示）" : "罗马音：关", null, 2000);
}

function detectBeats(manual: boolean): void {
  if (st().detecting) return;
  if (!engine.ready) {
    if (manual) notify("请先载入音频，或手动输入 BPM");
    return;
  }
  setState({ detecting: true });
  if (manual) notify("正在识别节拍…", null, 1500);
  window.setTimeout(() => {
    let result: any = null;
    try {
      result = lf.BeatDetect ? lf.BeatDetect.detect(engine.buffer) : null;
    } catch {
      result = null;
    }
    if (result && result.bpm > 0) {
      setState({
        detecting: false,
        bpm: result.bpm,
        beatOffset: result.offset,
        showGrid: true
      });
      timeline?.render();
      scheduleSave();
      notify("识别到 " + result.bpm.toFixed(1) + " BPM", "success", 2200);
    } else {
      setState({ detecting: false });
      if (manual) notify("未能识别节拍，可手动输入 BPM", "error", 3000);
    }
  }, 30);
}

function setBpmValue(value: number): void {
  if (!isFinite(value) || value <= 0) {
    setState({ bpm: 0, beatOffset: 0 });
    timeline?.render();
    scheduleSave();
    return;
  }
  const v = clamp(value, 40, 240);
  const bpm = Math.round(v * 10) / 10;
  setState({
    bpm,
    beatOffset: st().beatOffset % (60 / bpm),
    showGrid: true
  });
  timeline?.render();
  scheduleSave();
  notify("BPM 已设置为 " + bpm.toFixed(1), null, 1600);
}

function toggleGrid(): void {
  if (!(st().bpm > 0)) return;
  setState({ showGrid: !st().showGrid });
  timeline?.render();
  scheduleSave();
}

function toggleLoopLine(): void {
  setState({ loopLine: !st().loopLine });
  scheduleSave();
  notify(st().loopLine ? "循环当前行：开" : "循环当前行：关");
}

function togglePlayhead(): void {
  const next = !st().showPlayhead;
  setState({ showPlayhead: next });
  timeline?.updatePlayhead(st().playhead);
  scheduleSave();
  notify(next ? "大播放头：显示" : "大播放头：隐藏（使用段内扫描线）", null, 1500);
}

/* =========================================================
   Files & demo
   ========================================================= */

function isAudioFile(file: File): boolean {
  const name = String(file.name || "").toLowerCase();
  const type = String(file.type || "").toLowerCase();
  if (type.startsWith("audio/")) return true;
  if (type === "video/mp4") return true;
  return /\.(mp3|wav|wave|ogg|oga|m4a|aac|flac|opus|webm|aif|aiff|mp4)$/.test(name);
}

function isLyricsFile(file: File): boolean {
  const name = String(file.name || "").toLowerCase();
  return /\.(lrc|elrc|srt|vtt|ttml|xml|json|txt)$/.test(name);
}

async function handleAudioFile(file: File): Promise<void> {
  if (!file) return;
  notify("正在解码音频…");
  try {
    await engine.loadFile(file);
  } catch (err: any) {
    notify(err?.message || "音频载入失败", "error", 4200);
    return;
  }
  alignCache = null;
  stopTicker();
  stopClickNodes();
  const s = st();
  const title = s.project.title ? s.project.title : file.name.replace(/\.[^.]+$/, "");
  setState({
    audioName: file.name,
    audioReady: true,
    audioDuration: engine.duration,
    playing: false,
    project: s.project.title ? s.project : { ...s.project, title },
    bpm: 0,
    beatOffset: 0,
    showGrid: true,
    detecting: false,
    playhead: s.playhead > engine.duration ? 0 : s.playhead
  });
  saveAudioBlob(file);
  timeline?.render();
  seekTo(Math.min(st().playhead, engine.duration));
  scheduleSave();
  notify("已载入音频 · " + formatDurationText(engine.duration), "success");
  detectBeats(false);
}

async function handleLyricsFile(file: File): Promise<void> {
  if (!file) return;
  let text = "";
  try {
    text = await file.text();
  } catch {
    notify("无法读取歌词文件", "error");
    return;
  }
  let parsed: any;
  try {
    parsed = F.parseFile(file.name, text, { duration: engine.duration || 0 });
  } catch (err: any) {
    notify(err?.message || "歌词解析失败", "error", 4200);
    return;
  }
  if (!parsed.lines || !parsed.lines.length) {
    notify("没有解析到歌词行，请检查文件内容", "error", 4200);
    return;
  }
  applyParsedLyrics(parsed, file.name);
}

function applyParsedLyrics(parsed: any, fileName: string): void {
  const s = st();
  const project: Project = {
    title: parsed.title || s.project.title || "",
    artist: parsed.artist || s.project.artist || "",
    lines: parsed.lines.map((line: any) => ({
      id: uid("l"),
      part: line.part || "",
      words: (line.words || []).map((w: any) => {
        const item: Word = {
          id: uid("w"),
          text: String(w.text || ""),
          start: Math.max(0, round3(Number(w.start) || 0)),
          end: Math.max(0.02, round3(Number(w.end) || (Number(w.start) || 0) + 0.2))
        };
        if (w.locked) item.locked = true;
        if (w.manual) item.manual = true;
        const c = Number(w.conf != null ? w.conf : w.confidence);
        if (isFinite(c)) item.conf = round3(clamp(c, 0, 1));
        return item;
      })
    }))
  };
  if (!project.title && engine.ready) {
    project.title = (s.audioName || "").replace(/\.[^.]+$/, "");
  }
  stopTicker();
  if (engine.ready) engine.stop();
  stopClickNodes();
  setState({
    project: sanitizeProject(project),
    lyricsName: fileName,
    selection: { lineId: null, wordId: null },
    playhead: 0,
    playing: false
  });
  pushHistory();
  timeline?.render();
  timeline?.scrollToTime(0, 0);
  scheduleSave();

  const wordCount = allWords(st().project).filter((w) => String(w.text || "").trim()).length;
  notify(
    "已载入 " +
      String(parsed.format || "").toUpperCase() +
      " · " +
      st().project.lines.length +
      " 行 · " +
      wordCount +
      " 字",
    "success",
    3600
  );
}

function demoProject(): Project {
  const makeLine = (part: string, entries: Array<[string, number, number]>): Line => ({
    id: uid("l"),
    part: part || "",
    words: entries.map((entry) => ({ id: uid("w"), text: entry[0], start: entry[1], end: entry[2] }))
  });
  return {
    title: "示例 · 回声",
    artist: "LyricFlow",
    lines: [
      makeLine("主歌", [
        ["夜色", 0.9, 1.5],
        ["沿着", 1.5, 2.05],
        ["窗棂", 2.05, 2.7],
        ["慢慢", 2.7, 3.25],
        ["落下", 3.25, 4.0]
      ]),
      makeLine("主歌", [
        ["灯火", 4.8, 5.4],
        ["把", 5.4, 5.75],
        ["影子", 5.75, 6.4],
        ["拉得", 6.4, 7.0],
        ["很长", 7.0, 7.8]
      ]),
      makeLine("主歌", [
        ["我把", 8.6, 9.25],
        ["心事", 9.25, 9.9],
        ["写进", 9.9, 10.6],
        ["风里", 10.6, 11.3]
      ]),
      makeLine("主歌", [
        ["等", 12.0, 12.35],
        ["一场", 12.35, 13.0],
        ["回声", 13.0, 13.65],
        ["的", 13.65, 13.95],
        ["应答", 13.95, 14.7]
      ]),
      makeLine("副歌", [
        ["就让", 15.6, 16.3],
        ["旋律", 16.3, 16.95],
        ["穿过", 16.95, 17.6],
        ["胸膛", 17.6, 18.4]
      ]),
      makeLine("副歌", [
        ["在", 19.2, 19.55],
        ["每个", 19.55, 20.2],
        ["沉默", 20.2, 20.8],
        ["的", 20.8, 21.1],
        ["夜晚", 21.1, 21.75],
        ["发亮", 21.75, 22.6]
      ]),
      makeLine("副歌", [
        ["你", 23.4, 23.75],
        ["听见了", 23.75, 24.5],
        ["吗", 24.5, 24.85],
        ["这", 24.85, 25.15],
        ["无声", 25.15, 25.8],
        ["的", 25.8, 26.05],
        ["歌唱", 26.05, 27.0]
      ]),
      makeLine("尾声", [
        ["在", 27.7, 28.15],
        ["时间", 28.15, 28.85],
        ["尽头", 28.85, 29.45],
        ["回响", 29.45, 29.95]
      ])
    ]
  };
}

async function loadDemo(): Promise<void> {
  notify("正在合成示例音轨…");
  await sleep(40);
  try {
    await engine.loadDemo();
  } catch {
    notify("示例音轨生成失败", "error");
    return;
  }
  try {
    const demoFile = engine.bufferToWavFile("LyricFlow-samples.wav");
    if (demoFile) saveAudioBlob(demoFile);
  } catch {
    /* ignore persistence failure */
  }
  alignCache = null;
  stopTicker();
  stopClickNodes();
  const project = demoProject();
  setState({
    project,
    audioName: "示例音轨 · 合成",
    audioReady: true,
    audioDuration: engine.duration,
    lyricsName: "示例歌词",
    bpm: 0,
    beatOffset: 0,
    showGrid: true,
    detecting: false,
    selection: { lineId: null, wordId: null },
    playhead: 0,
    playing: false
  });
  resetHistory();
  timeline?.render();
  timeline?.scrollToTime(0, 0);
  seekTo(0);
  scheduleSave();
  notify("示例已就绪：点击行标记即可播放，拖动字块试试", "success", 4200);
  detectBeats(false);
}

/* =========================================================
   HQ engine ping
   ========================================================= */

function checkHQ(force = false): Promise<boolean> {
  if (!force && hqCheckedAt && Date.now() - hqCheckedAt < 8000) return Promise.resolve(hqReady);
  if (hqChecking) return hqChecking;
  hqChecking = new Promise((resolve) => {
    const ctrl = window.AbortController ? new AbortController() : null;
    const timer = window.setTimeout(() => {
      if (ctrl) ctrl.abort();
    }, 1200);
    fetch(hqBase + "/api/ping", { cache: "no-store", signal: ctrl ? ctrl.signal : undefined })
      .then((res) => (res.ok ? res.json() : null))
      .then((info) => {
        hqReady = !!(info && info.ok);
      })
      .catch(() => {
        hqReady = false;
      })
      .then(() => {
        clearTimeout(timer);
        hqCheckedAt = Date.now();
        hqChecking = null;
        setState({ hqReady, hqChecked: true });
        resolve(hqReady);
      });
  });
  return hqChecking;
}

/* =========================================================
   Correction: open, run, preview, apply
   ========================================================= */

function openCorrection(scope: CorrectionScope): void {
  if (corrRunning) return;
  const s = st();
  if (!engine.ready) {
    notify("智能修正需要音频：请先载入歌曲", "error", 3200);
    return;
  }
  if (!s.project.lines.length) {
    notify("还没有歌词，先载入或新增一行", "error", 2600);
    return;
  }
  if (scope === "line" && !currentLine()) {
    notify("先在时间轴上选中一行", "error", 2200);
    return;
  }
  setState({ preview: null, previewOpts: null });
  openDialog({ type: "correction", scope });
  checkHQ(true);
}

function setCorrProgress(p: number, text?: string): void {
  if (corrCancel) return;
  const pct = clamp(Number(p) || 0, 0, 1);
  if (text) lastCorrStage = text;
  setState({ corrProgress: { pct, text: lastCorrStage } });
}

function failCorrection(message: string, ms?: number): void {
  corrRunning = false;
  hqAbort = null;
  setState({
    corrRunning: false,
    corrCancelling: false,
    corrProgress: null,
    dialog: null
  });
  notify(message, "error", ms || 4200);
}

function finishCorrectionCancel(): void {
  corrRunning = false;
  hqAbort = null;
  setState({
    corrRunning: false,
    corrCancelling: false,
    corrProgress: null,
    dialog: null
  });
  notify("已取消修正", null, 1800);
}

function requestCancelCorrection(): void {
  if (!corrRunning) return;
  corrCancel = true;
  setState({ corrCancelling: true });
  if (hqAbort) hqAbort.abort();
}

function runCorrection(opts: CorrectionOpts): void {
  if (corrRunning) return;
  if (opts.engine === "hq" && !st().hqReady) {
    notify("本地高精度服务未连接：先运行 启动高精度修正.bat", "error", 4200);
    return;
  }
  corrRunning = true;
  corrCancel = false;
  hqAbort = null;
  lastCorrStage = "准备音频…";
  setState({
    corrRunning: true,
    corrCancelling: false,
    corrProgress: { pct: 0.05, text: lastCorrStage }
  });
  if (opts.engine === "hq") void runHQCorrection(opts);
  else void runBrowserCorrection(opts);
}

async function runBrowserCorrection(opts: CorrectionOpts): Promise<void> {
  const audioBuffer = engine.buffer;
  const projectRef = st().project;
  try {
    let analysis: any;
    if (alignCache && alignCache.buffer === audioBuffer) {
      analysis = alignCache.analysis;
      setCorrProgress(1, "使用已缓存的分析结果");
      await sleep(60);
    } else {
      analysis = await lf.LyricAlign.analyze(audioBuffer, {
        onProgress: (p: number, text?: string) => {
          if (!corrCancel) setCorrProgress(p, text || undefined);
        },
        shouldCancel: () => corrCancel
      });
      if (!analysis) {
        if (corrCancel) {
          finishCorrectionCancel();
          return;
        }
        failCorrection("音频太短或无法分析，无法进行修正", 3600);
        return;
      }
      alignCache = { buffer: audioBuffer, analysis };
    }
    if (corrCancel) {
      finishCorrectionCancel();
      return;
    }
    if (engine.buffer !== audioBuffer || st().project !== projectRef) {
      failCorrection("修正过程中音频或歌词发生了变化，请重新运行", 3600);
      return;
    }

    setCorrProgress(1, "对齐字块…");
    await sleep(20);
    const result = lf.LyricAlign.plan(projectRef, analysis, {
      strength: opts.strength,
      anchorManual: opts.anchorManual,
      lineIds: opts.scope === "line" && opts.lineId ? [opts.lineId] : null,
      minConf: 0.5,
      useLineShift: false
    });
    if (!result || !result.updates) throw new Error("没有生成修正结果");
    if (corrCancel) {
      finishCorrectionCancel();
      return;
    }
    if (engine.buffer !== audioBuffer || st().project !== projectRef) {
      failCorrection("修正过程中音频或歌词发生了变化，请重新运行", 3600);
      return;
    }
    corrRunning = false;
    setState({ corrRunning: false, corrProgress: null });
    openPreviewFromResult(result, opts);
  } catch (err: any) {
    if (corrCancel) {
      finishCorrectionCancel();
      return;
    }
    failCorrection("修正失败：" + (err && err.message ? err.message : err), 4400);
  }
}

async function runHQCorrection(opts: CorrectionOpts): Promise<void> {
  const ctrl = new AbortController();
  hqAbort = ctrl;
  let timer = 0;
  try {
    setCorrProgress(0.08, "准备音频…");
    const file = engine.bufferToWavFile("lyricflow-hq.wav");
    if (!file) throw new Error("没有可用的音频");
    const project = {
      title: st().project.title,
      lines: (st().project.lines || []).map((line) => ({
        id: line.id,
        words: (line.words || []).map((w) => ({
          id: w.id,
          text: w.text,
          start: w.start,
          end: w.end,
          locked: !!w.locked,
          manual: !!w.manual
        }))
      }))
    };
    const form = new FormData();
    form.append("audio", file, file.name);
    form.append("project", JSON.stringify(project));
    setCorrProgress(0.22, "发送到本地高精度引擎…");
    timer = window.setTimeout(() => {
      if (!corrCancel) setCorrProgress(0.55, "分离人声并逐字对齐（首次约 10–30 秒）…");
    }, 800);
    let res: Response;
    try {
      res = await fetch(hqBase + "/api/align", {
        method: "POST",
        body: form,
        signal: ctrl.signal
      });
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) {
      let errJson: any = null;
      try {
        errJson = await res.json();
      } catch {
        /* noop */
      }
      throw new Error((errJson && errJson.error) || "本地服务返回 " + res.status);
    }
    const result = await res.json();
    if (!result || !result.updates) throw new Error("没有生成对齐结果");
    if (opts.scope === "line" && opts.lineId) {
      result.updates = result.updates.filter((u: any) => u.lineId === opts.lineId);
      result.repeats = (result.repeats || []).filter((r: any) => r.lineId === opts.lineId);
      result.stats = Object.assign({}, result.stats, { engine: "ctc" });
    }
    if (corrCancel) {
      finishCorrectionCancel();
      return;
    }
    setCorrProgress(1, "完成");
    corrRunning = false;
    hqAbort = null;
    setState({ corrRunning: false, corrProgress: null });
    openPreviewFromResult(result, opts);
  } catch (err: any) {
    clearTimeout(timer);
    if (corrCancel || (err && err.name === "AbortError")) {
      finishCorrectionCancel();
      return;
    }
    failCorrection("高精度修正失败：" + (err && err.message ? err.message : err), 5200);
  }
}

function buildPreviewData(result: any, opts: CorrectionOpts): PreviewData | null {
  const project = st().project;
  const byLine = new Map<string, Array<{ u: any; w: Word }>>();
  const recById = new Map<string, { word: Word; line: Line }>();
  const repeatByLine = new Map<string, any>();

  (result.repeats || []).forEach((r: any) => {
    if (r && r.lineId && r.words && r.words.length) repeatByLine.set(r.lineId, r);
  });
  (project.lines || []).forEach((line) => {
    (line.words || []).forEach((w) => recById.set(w.id, { word: w, line }));
  });
  (result.updates || []).forEach((u: any) => {
    const rec = recById.get(u.id);
    if (!rec) return;
    if (Math.abs(u.start - rec.word.start) < 0.0005 && Math.abs(u.end - rec.word.end) < 0.0005) return;
    const lineId = u.lineId || rec.line.id;
    if (repeatByLine.has(lineId)) return;
    if (!byLine.has(lineId)) byLine.set(lineId, []);
    byLine.get(lineId)!.push({ u, w: rec.word });
  });
  if (!byLine.size && !repeatByLine.size) return null;

  const order = new Map<string, number>();
  project.lines.forEach((l, i) => order.set(l.id, i));
  const lineIds = Array.from(new Set<string>([...Array.from(byLine.keys()), ...Array.from(repeatByLine.keys())])).sort(
    (a, b) => (order.get(a) || 0) - (order.get(b) || 0)
  );

  let changedWords = 0;
  byLine.forEach((list) => {
    changedWords += list.length;
  });
  repeatByLine.forEach((rep) => {
    changedWords += rep.words.length;
  });

  const rows: PreviewRow[] = [];
  lineIds.forEach((lineId) => {
    const line = project.lines.find((l) => l.id === lineId);
    if (!line) return;
    const lineNo = lineNumber(project, line);
    const rep = repeatByLine.get(lineId);
    if (rep) {
      const repeatKey = "repeat:" + lineId;
      const defaultOn = (rep.conf || 0) >= 0.6 && rep.count >= 2;
      rows.push({
        key: repeatKey,
        lineId,
        kind: "repeat",
        lineNo,
        text: lineText(line) || "（空行）",
        count: rep.words.length,
        defaultOn,
        maxShiftMs: 0,
        avgConf: Number(rep.conf) || 0,
        minConf: Number(rep.conf) || 0,
        ctcCount: 0,
        uniCount: 0,
        repeat: {
          kind: rep.kind,
          count: rep.count,
          words: rep.words,
          groups: rep.groups,
          conf: rep.conf
        },
        diffs: [],
        moreCount: 0
      });
      return;
    }
    const list = byLine.get(lineId) || [];
    let maxShift = 0;
    let minConf = 1;
    let sum = 0;
    let ctcCount = 0;
    let uniCount = 0;
    list.forEach((it) => {
      const sh = Math.abs(it.u.shift != null ? it.u.shift : it.u.start - it.w.start);
      if (sh > maxShift) maxShift = sh;
      const c = isFinite(Number(it.u.conf)) ? Number(it.u.conf) : 0.6;
      if (c < minConf) minConf = c;
      sum += c;
      if (it.u.source === "ctc") ctcCount++;
      if (it.u.source === "uniform") uniCount++;
    });
    const avgConf = sum / list.length;
    const defaultOn =
      result.stats && result.stats.engine === "ctc"
        ? uniCount === 0 && avgConf >= 0.6 && maxShift <= 0.3
        : minConf >= 0.55 && maxShift <= 0.3;
    const rowKey = "line:" + lineId;
    const diffs = list.slice(0, 20).map((it, idx) => ({
      key: rowKey + ":" + it.w.id + ":" + idx,
      char: it.w.text,
      oldStart: it.w.start,
      newStart: it.u.start,
      deltaMs: Math.round((it.u.start - it.w.start) * 1000),
      low: it.u.conf != null && Number(it.u.conf) < 0.5
    }));
    rows.push({
      key: rowKey,
      lineId,
      kind: "line",
      lineNo,
      text: lineText(line) || "（空行）",
      count: list.length,
      defaultOn,
      maxShiftMs: Math.round(maxShift * 1000),
      avgConf,
      minConf,
      ctcCount,
      uniCount,
      diffs,
      moreCount: Math.max(0, list.length - 20)
    });
  });

  const isCtc = result.stats && result.stats.engine === "ctc";
  const sourceLabel = isCtc
    ? "本地高精度" + (result.stats.mms ? " · 日语 CTC + 多语种" : " CTC")
    : "浏览器快速分析";
  return {
    sourceLabel,
    changedWords,
    rowCount: rows.length,
    repeatCount: repeatByLine.size,
    uncertain: result.stats && result.stats.uncertain ? Number(result.stats.uncertain) : 0,
    rows
  };
}

function openPreviewFromResult(result: any, opts: CorrectionOpts): void {
  const preview = buildPreviewData(result, opts);
  if (!preview) {
    pendingCorrection = null;
    setState({ dialog: null, preview: null, previewOpts: null, corrRunning: false, corrProgress: null });
    notify("没有检测到需要改动的字", null, 2600);
    return;
  }
  pendingCorrection = { result, opts, preview };
  setState({
    dialog: { type: "preview" },
    preview,
    previewOpts: opts,
    corrRunning: false,
    corrCancelling: false,
    corrProgress: null
  });
}

function applyCorrectionPlan(result: any, opts: any): number {
  const map = new Map<string, any>();
  (result.updates || []).forEach((u: any) => map.set(u.id, u));
  const repeatMap = new Map<string, any>();
  (result.repeats || []).forEach((r: any) => {
    if (r && r.lineId && r.words && r.words.length) repeatMap.set(r.lineId, r);
  });
  const allowed = opts && opts.allowedLineIds ? new Set<string>(opts.allowedLineIds) : null;
  const repeatIds = opts && opts.repeatLineIds ? new Set<string>(opts.repeatLineIds) : null;
  let applied = 0;
  let changed = 0;
  (st().project.lines || []).forEach((line) => {
    const wantRepeat = !!(repeatIds && repeatIds.has(line.id) && repeatMap.has(line.id));
    if (!wantRepeat && allowed && !allowed.has(line.id)) return;
    if (wantRepeat) {
      const rep = repeatMap.get(line.id);
      const oldById = new Map<string, Word>();
      (line.words || []).forEach((w) => oldById.set(w.id, w));
      const expanded: Word[] = rep.words.map((w: any) => {
        const old = w.id ? oldById.get(w.id) : null;
        return {
          id: old ? old.id : uid("w"),
          text: w.text,
          start: w.start,
          end: w.end,
          conf: w.conf,
          locked: old ? !!old.locked : false,
          manual: old ? !!old.manual : false
        };
      });
      line.words = expanded;
      applied += expanded.length;
      changed += expanded.length;
      line.words.sort((a, b) => a.start - b.start || a.end - b.end);
      return;
    }
    (line.words || []).forEach((w) => {
      const u = map.get(w.id);
      if (!u) return;
      applied += 1;
      if (Math.abs(u.start - w.start) >= 0.0005 || Math.abs(u.end - w.end) >= 0.0005) changed += 1;
      w.start = u.start;
      w.end = u.end;
      w.conf = u.conf;
      if (opts && opts.anchorManual === false && w.manual && !w.locked) {
        w.manual = false;
      }
    });
    line.words.sort((a, b) => a.start - b.start || a.end - b.end);
  });
  if (applied) {
    pushHistory();
    bumpProject();
    timeline?.render();
    scheduleSave();
  }
  return changed;
}

function applyPreview(selectedKeys: string[]): void {
  if (!pendingCorrection) {
    setState({ dialog: null, preview: null, previewOpts: null });
    return;
  }
  const { result, opts, preview } = pendingCorrection;
  const lineArr: string[] = [];
  const repeatArr: string[] = [];
  const selected = new Set(selectedKeys);
  preview.rows.forEach((r) => {
    if (!selected.has(r.key)) return;
    if (r.kind === "repeat") repeatArr.push(r.lineId);
    else lineArr.push(r.lineId);
  });
  const changed = applyCorrectionPlan(
    result,
    Object.assign({}, opts, { allowedLineIds: lineArr, repeatLineIds: repeatArr })
  );
  pendingCorrection = null;
  setState({ dialog: null, preview: null, previewOpts: null });
  if (changed) notify("已应用 " + changed + " 字修正 · Ctrl+Z 撤销", "success", 4200);
  else notify("没有应用改动", null, 2200);
}

/* =========================================================
   Line editor dialog
   ========================================================= */

function openLineEditor(lineId: string): void {
  if (!findLine(lineId)) return;
  openDialog({ type: "line-editor", lineId });
}

function applyLineEditor(lineId: string, text: string): void {
  const line = findLine(lineId);
  if (!line) return;
  applyLineText(line, text);
  commitAndRender({ render: true });
  setState({ dialog: null });
  notify("已更新本行", "success");
}

function closeLineEditor(): void {
  setState({ dialog: null });
}

/* =========================================================
   Project title, clear, export
   ========================================================= */

function setProjectTitle(title: string, trim = false): void {
  const value = trim ? title.trim() : title;
  const s = st();
  if (s.project.title === value) return;
  setState({ project: { ...s.project, title: value } });
  scheduleSave();
}

function requestClear(): void {
  const s = st();
  if (!s.project.lines.length && !s.audioReady) return;
  setState({ clearConfirm: true });
}

function cancelClear(): void {
  setState({ clearConfirm: false });
}

function confirmClear(): void {
  if (st().playing) pausePlayback();
  engine.stop();
  engine.buffer = null;
  engine.peaks = null;
  engine.offset = 0;
  alignCache = null;
  stopTicker();
  stopClickNodes();
  clearAudioBlob();
  setState({
    project: makeEmptyProject(),
    audioName: "",
    audioReady: false,
    audioDuration: 0,
    lyricsName: "",
    bpm: 0,
    beatOffset: 0,
    showGrid: true,
    detecting: false,
    selection: { lineId: null, wordId: null },
    playhead: 0,
    playing: false,
    clearConfirm: false
  });
  pushHistory();
  try {
    localStorage.removeItem(LS_KEY);
  } catch {
    /* noop */
  }
  timeline?.render();
  timeline?.scrollToTime(0, 0);
  timeline?.clearSpectrum();
  notify("工程已清空，按 Ctrl+Z 可找回歌词");
}

function downloadFile(filename: string, content: string, mime?: string): void {
  const blob = new Blob([content], { type: mime || "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}

function doExport(format: string): void {
  if (!st().project.lines.length) {
    notify("还没有可导出的歌词", "error");
    return;
  }
  let result: any;
  try {
    result = F.exportProject(st().project, format);
  } catch (err: any) {
    notify(err?.message || "导出失败", "error");
    return;
  }
  const s = st();
  const base =
    (s.project.title || s.audioName.replace(/\.[^.]+$/, "") || "lyrics")
      .replace(/[\\/:*?"<>|]+/g, "-")
      .trim() || "lyrics";
  downloadFile(base + "." + result.extension, result.text, result.mime);
  notify("已导出 " + result.label, "success");
}

/* =========================================================
   File pickers
   ========================================================= */

function pickAudio(): void {
  const el = document.getElementById("audio-input") as HTMLInputElement | null;
  if (el) el.click();
}

function pickLyrics(): void {
  const el = document.getElementById("lyrics-input") as HTMLInputElement | null;
  if (el) el.click();
}

async function onAudioInputChange(event: { target: HTMLInputElement }): Promise<void> {
  const input = event.target;
  const file = input.files && input.files[0];
  if (file) await handleAudioFile(file);
  input.value = "";
}

async function onLyricsInputChange(event: { target: HTMLInputElement }): Promise<void> {
  const input = event.target;
  const file = input.files && input.files[0];
  if (file) await handleLyricsFile(file);
  input.value = "";
}

/* =========================================================
   Global keyboard & drag/drop
   ========================================================= */

function isTypingTarget(target: EventTarget | null): boolean {
  const t = target as HTMLElement | null;
  if (!t) return false;
  const tag = String(t.tagName || "").toLowerCase();
  return tag === "input" || tag === "textarea" || tag === "select" || !!t.isContentEditable;
}

function onGlobalKeyDown(e: KeyboardEvent): void {
  const s = st();
  if (s.dialog || s.clearConfirm) return;
  const target = e.target as HTMLElement | null;
  if (target && target.closest) {
    if (target.closest('[role="menu"], [role="listbox"], [role="slider"], [role="tablist"]')) return;
    if ((e.key === "Enter" || e.key === " ") && target.closest("button, a[href], summary, [role='button']")) {
      return;
    }
  }
  if (isTypingTarget(e.target)) return;

  const mod = e.ctrlKey || e.metaKey;
  const key = String(e.key || "").toLowerCase();

  if (mod && key === "z") {
    e.preventDefault();
    if (e.shiftKey) redo();
    else undo();
    return;
  }
  if (mod && key === "y") {
    e.preventDefault();
    redo();
    return;
  }
  if (key === " ") {
    e.preventDefault();
    togglePlayback();
    return;
  }
  if (key === "arrowleft" || key === "arrowright") {
    e.preventDefault();
    const dir = key === "arrowright" ? 1 : -1;
    if (e.altKey) nudgeSelected(dir * (e.shiftKey ? 0.1 : 0.01));
    else seekTo(st().playhead + dir * (e.shiftKey ? 5 : 1));
    return;
  }
  if (key === "arrowup" || key === "arrowdown") {
    e.preventDefault();
    if (e.ctrlKey) adjustVolume(key === "arrowup" ? 0.05 : -0.05);
    else selectAdjacentLine(key === "arrowdown" ? 1 : -1);
    return;
  }
  if (mod || e.altKey) return;

  switch (key) {
    case "n":
      e.preventDefault();
      addLineAtPlayhead();
      break;
    case "w":
      e.preventDefault();
      splitSelectedWord();
      break;
    case "k":
      e.preventDefault();
      toggleWordLock();
      break;
    case "l":
      e.preventDefault();
      toggleLoopLine();
      break;
    case "m":
      e.preventDefault();
      setMuted(!st().muted);
      break;
    case "p":
      e.preventDefault();
      togglePlayhead();
      break;
    case "x":
      e.preventDefault();
      stopPlayback();
      break;
    case "delete":
    case "backspace":
      e.preventDefault();
      deleteSelection();
      break;
    case "enter": {
      e.preventDefault();
      const rec = currentWord();
      if (rec) timeline?.editWordInline(rec.word.id);
      else {
        const line = currentLine();
        if (line) openLineEditor(line.id);
      }
      break;
    }
    case "home":
      e.preventDefault();
      seekTo(0);
      break;
    case "end":
      e.preventDefault();
      seekTo(progressDuration());
      break;
    case "[":
      e.preventDefault();
      nudgeSelected(-0.05);
      break;
    case "]":
      e.preventDefault();
      nudgeSelected(0.05);
      break;
    case "escape":
      clearSelection();
      break;
    default:
      break;
  }
}

function bindDragAndDrop(): void {
  window.addEventListener("dragenter", (e) => {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes("Files")) return;
    e.preventDefault();
    dragDepth++;
    setState({ dropActive: true });
  });
  window.addEventListener("dragover", (e) => {
    if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files")) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
    }
  });
  window.addEventListener("dragleave", () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) setState({ dropActive: false });
  });
  window.addEventListener("drop", async (e) => {
    e.preventDefault();
    dragDepth = 0;
    setState({ dropActive: false });
    const files = Array.from((e.dataTransfer && e.dataTransfer.files) || []);
    if (!files.length) return;
    const audio = files.find(isAudioFile);
    const lyrics = files.find(isLyricsFile);
    if (!audio && !lyrics) {
      notify("没有识别到音频或歌词文件", "error");
      return;
    }
    if (audio) await handleAudioFile(audio);
    if (lyrics) await handleLyricsFile(lyrics);
  });
}

function bindTimelineFocusRelease(): void {
  document.addEventListener(
    "pointerdown",
    (e) => {
      const target = e.target as HTMLElement | null;
      if (!target || !target.closest || !target.closest("#timeline")) return;
      if (target.closest("input, textarea, .word-editor")) return;
      const active = document.activeElement as HTMLElement | null;
      if (
        active &&
        active !== document.body &&
        typeof active.blur === "function" &&
        active.matches &&
        !(active.closest && active.closest("#timeline")) &&
        active.matches("button, a[href], input, select, textarea, summary, [role='slider']")
      ) {
        active.blur();
      }
    },
    true
  );
}

/* =========================================================
   Timeline mount & controller init
   ========================================================= */

export function mountTimeline(): any {
  const tl = new lf.Timeline({
    getState: () => {
      const s = st();
      return {
        project: s.project,
        zoom: s.zoom,
        duration: songEnd(),
        selection: s.selection,
        playhead: s.playhead,
        playing: s.playing,
        showPlayhead: s.showPlayhead,
        showLyrics: s.showLyrics,
        romaji: s.romaji,
        bpm: s.bpm,
        beatOffset: s.beatOffset,
        showGrid: s.showGrid
      };
    },
    getPeaks: () => (engine.peaks ? { data: engine.peaks, rate: engine.peakRate } : null),
    onSeek: seekTo,
    onSelectWord: selectWord,
    onSelectLine: selectLine,
    onPlayLine: playLine,
    onEditLineText: openLineEditor,
    onWordTimeChange: () => {
      setState({ project: { ...st().project } });
    },
    onCommit: () => {
      pushHistory();
      setState({ project: { ...st().project } });
      timeline?.refreshAfterTimingChange();
      scheduleSave();
    },
    onZoomRequest: (z: number, time: number, x: number) => setZoom(z, time, x),
    onWordTextCommit: (lineId: string, wordId: string, value: string) => applyWordText(lineId, wordId, value),
    onManualTiming: (words: Word[]) => markManual(words)
  });
  timeline = tl;
  try {
    tl.render();
    tl.updatePlayhead(st().playhead);
  } catch {
    /* container may still be laying out */
  }
  return tl;
}

export function initController(): void {
  if (booted) return;
  booted = true;
  restoreSession();
  engine.setVolume(st().muted ? 0 : st().volume);
  engine.setClickVolume(st().metronomeVolume);
  history = [snapshot()];
  histIdx = 0;
  updateHistoryFlags();
  setState({ ready: true });
  timeline?.render();
  timeline?.updatePlayhead(st().playhead);

  if (restoredFromSession) notify("已恢复上次编辑的歌词", "success", 2000);
  void restoreAudio();
  void checkHQ();
  window.addEventListener("beforeunload", saveSession);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") saveSession();
  });
  document.addEventListener("keydown", onGlobalKeyDown);
  bindDragAndDrop();
  bindTimelineFocusRelease();
}

/* =========================================================
   Exported actions
   ========================================================= */

export const actions = {
  init: initController,
  mountTimeline,
  pickAudio,
  pickLyrics,
  onAudioInputChange,
  onLyricsInputChange,
  loadDemo,
  setProjectTitle,
  undo,
  redo,
  openHelp: () => openDialog({ type: "help" }),
  closeDialog,
  restoreDialogFocus,
  openCorrection,
  runCorrection,
  cancelCorrection: requestCancelCorrection,
  applyPreview,
  openLineEditor,
  applyLineEditor,
  closeLineEditor,
  requestClear,
  cancelClear,
  confirmClear,
  togglePlayback,
  stopPlayback,
  seekTo,
  playLine,
  toggleMetronome,
  setMetronomeVolume,
  setVolume,
  setMuted,
  adjustVolume,
  toggleSpectrum,
  toggleLyrics,
  toggleRomaji,
  detectBeats,
  setBpmValue,
  toggleGrid,
  setZoom,
  zoomStep,
  toggleLoopLine,
  togglePlayhead,
  selectWord,
  selectLine,
  clearSelection,
  selectAdjacentLine,
  reviewNext,
  applyWordText,
  splitSelectedWord,
  insertWord,
  toggleJoinNext,
  deleteWord,
  deleteLine,
  deleteSelection,
  nudgeSelected,
  addLineAtPlayhead,
  toggleWordLock,
  toggleLineLock,
  reorderLineWords,
  setWordStartValue,
  setWordEndValue,
  setWordDurationValue,
  setLinePartValue,
  doExport
};

export function getCurrentWordRec(): { line: Line; word: Word; index: number } | null {
  return currentWord();
}

export function getCurrentLineObj(): Line | null {
  return currentLine();
}

export function getNextWordInLine(line: Line, word: Word): Word | null {
  return nextWordInLine(line, word);
}

export function endCorrectionObservation(): void {
  corrRunning = false;
  hqAbort = null;
  corrCancel = false;
}

export function resetUiForTests(): void {
  pendingCorrection = null;
  focusBeforeDialog = null;
}

export type { CorrectionEngine, CorrectionScope, CorrectionStrength };
export { formatClock };
