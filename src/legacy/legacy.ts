// Loads the original zero-dependency engines (formats, romaji, beat detection,
// browser alignment, Web Audio, continuous timeline). They are IIFEs that
// attach their constructors to window, so they are imported for side effects.
import "../../js/formats.js";
import "../../js/romaji.js";
import "../../js/beat.js";
import "../../js/align.js";
import "../../js/audio.js";
import "../../js/timeline.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface LegacyGlobals {
  LyricFormats: any;
  JapaneseRomaji: any;
  BeatDetect: any;
  LyricAlign: any;
  AudioEngine: any;
  Timeline: any;
}

export function getLegacy(): LegacyGlobals {
  const w = window as unknown as Partial<LegacyGlobals>;
  if (!w.AudioEngine || !w.Timeline || !w.LyricFormats) {
    throw new Error("Legacy engine scripts failed to load");
  }
  return w as LegacyGlobals;
}
