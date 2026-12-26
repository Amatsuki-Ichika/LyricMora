import type { Line, Project, Word } from "./types";
import { t } from "./i18n";

let idSeq = 1;

export function uid(prefix: string): string {
  idSeq += 1;
  return prefix + "_" + Date.now().toString(36).slice(-4) + idSeq.toString(36);
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

export function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

export function pad2(n: number): string {
  return n < 10 ? "0" + n : String(n);
}

export function formatClock(sec: number): string {
  sec = Math.max(0, Number(sec) || 0);
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  let ss = s.toFixed(2);
  if (s < 10) ss = "0" + ss;
  return pad2(m) + ":" + ss;
}

export function formatDurationText(sec: number): string {
  sec = Math.max(0, Number(sec) || 0);
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return t("{m} min {s} s", { m, s: pad2(s) });
}

export function fmtShift(v: number): string {
  const ms = Math.round((Number(v) || 0) * 1000);
  return (ms > 0 ? "+" : "") + ms + "ms";
}

export function allWords(project: Project): Word[] {
  const out: Word[] = [];
  (project.lines || []).forEach((line) => {
    (line.words || []).forEach((w) => out.push(w));
  });
  return out;
}

export function extent(project: Project): number {
  let max = 0;
  (project.lines || []).forEach((line) => {
    (line.words || []).forEach((w) => {
      if (w.end > max) max = w.end;
    });
  });
  return max;
}

export function lineStart(line: Line): number {
  let min = Infinity;
  (line.words || []).forEach((w) => {
    if (w.start < min) min = w.start;
  });
  if (!isFinite(min)) return line.anchor != null ? line.anchor : 0;
  return min;
}

export function lineEnd(line: Line): number {
  let max = 0;
  (line.words || []).forEach((w) => {
    if (w.end > max) max = w.end;
  });
  return max;
}

export function lineText(line: Line | null | undefined): string {
  if (!line) return "";
  const lf = (window as unknown as { LyricFormats?: { joinWords?: (w: Word[]) => string } }).LyricFormats;
  if (lf && lf.joinWords) return lf.joinWords((line.words || []).filter((w) => String(w.text || "").trim()));
  return (line.words || []).map((w) => String(w.text || "").trim()).filter(Boolean).join(" ");
}

export function needsLyricSpace(a: Word, b: Word): boolean {
  const prev = String(a.text || "").slice(-1);
  const first = String(b.text || "").charAt(0);
  const cjk = /[぀-ヿ㐀-䶿一-鿿豈-﫿가-힯]/;
  const attach = /^[\p{P}\p{S}]/u.test(first) || /[\p{P}\p{S}]$/u.test(prev);
  return !(cjk.test(prev) || cjk.test(first) || attach);
}

export function orderedLines(project: Project): Line[] {
  return (project.lines || []).slice().sort((a, b) => lineStart(a) - lineStart(b));
}

export function lineNumber(project: Project, line: Line | null | undefined): number {
  if (!line) return 0;
  const arr = orderedLines(project);
  for (let i = 0; i < arr.length; i++) if (arr[i].id === line.id) return i + 1;
  return 0;
}

export function sanitizeProject(raw: any): Project {
  const out: Project = {
    title: String(raw && raw.title ? raw.title : ""),
    artist: String(raw && raw.artist ? raw.artist : ""),
    lines: []
  };
  const lines: any[] = raw && Array.isArray(raw.lines) ? raw.lines : [];
  lines.forEach((line) => {
    if (!line || typeof line !== "object") return;
    const words: Word[] = [];
    const rawWords: any[] = Array.isArray(line.words) ? line.words : [];
    rawWords.forEach((w) => {
      if (!w || typeof w !== "object") return;
      let s = Number(w.start);
      let e = Number(w.end);
      if (!isFinite(s)) s = 0;
      if (!isFinite(e) || e <= s + 0.005) e = s + 0.2;
      const item: Word = {
        id: w.id || uid("w"),
        text: String(w.text == null ? "" : w.text),
        start: Math.max(0, round3(s)),
        end: Math.max(0.02, round3(e))
      };
      if (w.locked) item.locked = true;
      if (w.manual) item.manual = true;
      const c = Number(w.conf != null ? w.conf : w.confidence);
      if (isFinite(c)) item.conf = round3(clamp(c, 0, 1));
      words.push(item);
    });
    words.sort((a, b) => a.start - b.start);
    if (!words.length) return;
    const outLine: Line = {
      id: line.id || uid("l"),
      part: String(line.part || ""),
      words
    };
    if (line.anchor != null && isFinite(Number(line.anchor))) outLine.anchor = Number(line.anchor);
    out.lines.push(outLine);
  });
  return out;
}

export function makeEmptyProject(): Project {
  return { title: "", artist: "", lines: [] };
}
