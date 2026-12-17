export interface Word {
  id: string;
  text: string;
  start: number;
  end: number;
  locked?: boolean;
  manual?: boolean;
  conf?: number | null;
}

export interface Line {
  id: string;
  part: string;
  words: Word[];
  anchor?: number | null;
}

export interface Project {
  title: string;
  artist: string;
  lines: Line[];
}

export interface Selection {
  lineId: string | null;
  wordId: string | null;
}

export type CorrectionScope = "all" | "line";
export type CorrectionEngine = "hq" | "browser";
export type CorrectionStrength = "soft" | "normal" | "strong";

export interface CorrectionOpts {
  scope: CorrectionScope;
  engine: CorrectionEngine;
  strength: CorrectionStrength;
  anchorManual: boolean;
  lineId: string | null;
}

export interface CorrectionProgress {
  pct: number;
  text: string;
}

export interface PreviewDiff {
  key: string;
  char: string;
  oldStart: number;
  newStart: number;
  deltaMs: number;
  low: boolean;
}

export interface PreviewRepeatGroup {
  text: string;
  count: number;
  start: number;
  end: number;
}

export interface PreviewRepeat {
  kind?: string;
  count: number;
  words: Array<{ text: string; start: number; end: number; id?: string; conf?: number }>;
  groups?: PreviewRepeatGroup[];
  conf?: number;
}

export interface PreviewRow {
  key: string;
  lineId: string;
  kind: "line" | "repeat";
  lineNo: number;
  text: string;
  count: number;
  defaultOn: boolean;
  maxShiftMs: number;
  avgConf: number;
  minConf: number;
  ctcCount: number;
  uniCount: number;
  repeat?: PreviewRepeat;
  diffs: PreviewDiff[];
  moreCount: number;
}

export interface PreviewData {
  sourceLabel: string;
  changedWords: number;
  rowCount: number;
  repeatCount: number;
  uncertain: number;
  rows: PreviewRow[];
}

export type DialogState =
  | { type: "help" }
  | { type: "correction"; scope: CorrectionScope }
  | { type: "line-editor"; lineId: string }
  | { type: "preview" }
  | null;

export interface AppState {
  project: Project;
  zoom: number;
  playhead: number;
  selection: Selection;
  playing: boolean;
  spectrum: boolean;
  showPlayhead: boolean;
  showLyrics: boolean;
  romaji: boolean;
  bpm: number;
  beatOffset: number;
  showGrid: boolean;
  detecting: boolean;
  loopLine: boolean;
  volume: number;
  muted: boolean;
  metronome: boolean;
  metronomeVolume: number;
  audioName: string;
  audioReady: boolean;
  audioDuration: number;
  lyricsName: string;
  canUndo: boolean;
  canRedo: boolean;
  hqReady: boolean;
  hqChecked: boolean;
  dialog: DialogState;
  clearConfirm: boolean;
  corrRunning: boolean;
  corrCancelling: boolean;
  corrProgress: CorrectionProgress | null;
  preview: PreviewData | null;
  previewOpts: CorrectionOpts | null;
  dropActive: boolean;
  ready: boolean;
}

export interface PreviewSelectionState {
  selected: Record<string, boolean>;
}
