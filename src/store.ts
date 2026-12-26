import { useSyncExternalStore } from "react";
import type { AppState } from "./lib/types";
import { detectLocale, setActiveLocale } from "./lib/i18n";

const initialLocale = detectLocale();
setActiveLocale(initialLocale);

export const initialState: AppState = {
  locale: initialLocale,
  project: { title: "", artist: "", lines: [] },
  zoom: 90,
  playhead: 0,
  selection: { lineId: null, wordId: null },
  playing: false,
  showLyrics: true,
  romaji: false,
  bpm: 0,
  beatOffset: 0,
  showGrid: true,
  detecting: false,
  loopLine: false,
  volume: 0.85,
  muted: false,
  metronome: false,
  metronomeVolume: 0.5,
  audioName: "",
  audioReady: false,
  audioDuration: 0,
  lyricsName: "",
  canUndo: false,
  canRedo: false,
  hqReady: false,
  hqChecked: false,
  dialog: null,
  clearConfirm: false,
  corrRunning: false,
  corrCancelling: false,
  corrProgress: null,
  preview: null,
  previewOpts: null,
  dropActive: false,
  ready: false
};

let state: AppState = initialState;
const listeners = new Set<() => void>();

export function getState(): AppState {
  return state;
}

export function setState(patch: Partial<AppState> | ((s: AppState) => Partial<AppState>)): void {
  const next = typeof patch === "function" ? patch(state) : patch;
  let changed = false;
  for (const key of Object.keys(next) as Array<keyof AppState>) {
    if (!Object.is(state[key], (next as Partial<AppState>)[key])) {
      changed = true;
      break;
    }
  }
  if (!changed) return;
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

export function resetStore(): void {
  state = { ...initialState, project: { title: "", artist: "", lines: [] } };
  listeners.forEach((listener) => listener());
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Selectors must return a stable slice (primitive or a state reference) so
 * useSyncExternalStore can compare snapshots with Object.is.
 */
export function useApp<T>(selector: (s: AppState) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => selector(state),
    () => selector(state)
  );
}

/** Bump the project reference after an in-place mutation. */
export function bumpProject(): void {
  setState({ project: { ...state.project } });
}
