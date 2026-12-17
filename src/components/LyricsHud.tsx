import { useMemo } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useApp } from "@/store";
import { getLegacy } from "@/legacy/legacy";
import type { Line, Project, Word } from "@/lib/types";
import { clamp, lineStart, lineText, needsLyricSpace } from "@/lib/format";

interface HuidLine {
  line: Line;
  index: number;
  words: Word[];
}

function prepareLines(project: Project): HuidLine[] {
  const lines = (project.lines || [])
    .map((line) => ({
      line,
      words: (line.words || [])
        .filter((w) => String(w.text || "").trim())
        .slice()
        .sort((a, b) => a.start - b.start)
    }))
    .filter((entry) => entry.words.length > 0)
    .sort((a, b) => lineStart(a.line) - lineStart(b.line));
  return lines.map((entry, index) => ({ ...entry, index }));
}

export interface LyricsHudViewProps {
  project: Project;
  playhead: number;
  romaji?: boolean;
}

/**
 * Three-line AMLL-style preview (previous / current / next).
 * Rendered in normal document flow above the timeline so it never covers
 * the toolbar, word blocks, inspector or player.
 */
export function LyricsHudView({ project, playhead, romaji = false }: LyricsHudViewProps) {
  const reduce = useReducedMotion();
  const lines = useMemo(() => prepareLines(project), [project]);

  if (!lines.length) return null;

  let activeIndex = 0;
  for (let i = 0; i < lines.length; i++) {
    if (lineStart(lines[i].line) <= playhead + 0.001) activeIndex = i;
    else break;
  }
  const current = lines[activeIndex];
  const prev = activeIndex > 0 ? lines[activeIndex - 1] : null;
  const next = activeIndex < lines.length - 1 ? lines[activeIndex + 1] : null;

  const curLine = current.line;
  const s = lineStart(curLine);
  const e = Math.max(s, ...curLine.words.map((w) => w.end));
  const pct = e > s ? clamp((playhead - s) / (e - s), 0, 1) : playhead >= s ? 1 : 0;
  const label = "第 " + (activeIndex + 1) + " 行" + (curLine.part ? " · " + curLine.part : "");

  const jr = getLegacy().JapaneseRomaji;

  const renderCurrent = () => (
    <>
      {current.words.map((w, wi) => {
        const prevW = wi > 0 ? current.words[wi - 1] : null;
        const dur = w.end - w.start;
        const p = dur > 0 ? clamp((playhead - w.start) / dur, 0, 1) : playhead >= w.start ? 1 : 0;
        const wordSpan = (
          <span className="lh-word hud-word-active" style={{ "--p": p.toFixed(3) } as React.CSSProperties}>
            {w.text}
          </span>
        );
        const romajiText = romaji && jr ? jr.toRomaji(w.text) : "";
        const hasKana = /[ぁ-ゖァ-ヺ]/.test(w.text || "");
        return (
          <span key={w.id}>
            {prevW && needsLyricSpace(prevW, w) ? " " : null}
            {romajiText && hasKana ? (
              <ruby className="lh-ruby [ruby-position:under]">
                {wordSpan}
                <rt className="font-mono text-[11.5px] font-normal tracking-normal text-muted/70 [text-transform:none]">
                  {romajiText}
                </rt>
              </ruby>
            ) : (
              wordSpan
            )}
          </span>
        );
      })}
    </>
  );

  const rowTransition = { duration: reduce ? 0.12 : 0.18, ease: [0.23, 1, 0.32, 1] as const };

  const renderSlot = (slot: "prev" | "current" | "next", entry: HuidLine | null) => {
    const key = entry ? entry.line.id : slot + ":empty";
    const isCurrent = slot === "current";
    const y = reduce ? 0 : slot === "prev" ? -4 : slot === "next" ? 4 : 0;
    return (
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key={key}
          data-slot={"hud-" + slot}
          initial={reduce ? { opacity: 0 } : { opacity: 0, y }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: -y }}
          transition={rowTransition}
          className="absolute inset-0 flex items-center justify-center overflow-hidden px-4"
        >
          {!entry ? (
            <span className="select-none text-transparent" aria-hidden="true">
              &nbsp;
            </span>
          ) : isCurrent ? (
            <div
              className="max-w-full overflow-hidden whitespace-nowrap text-center text-[19px] font-semibold leading-none text-text-strong sm:text-[22px]"
              data-line-id={entry.line.id}
            >
              {renderCurrent()}
            </div>
          ) : (
            <div
              className="max-w-full truncate whitespace-nowrap text-center text-[13.5px] font-medium leading-none text-text/55 sm:text-[15px]"
              aria-hidden="true"
            >
              {lineText(entry.line)}
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    );
  };

  return (
    <section
      id="lyrics-hud"
      role="region"
      aria-label="歌词预览（三行）"
      data-line-count="3"
      className="relative mx-2 mt-2 flex w-[calc(100%-1rem)] flex-none flex-col self-center overflow-hidden rounded-lg border border-border-strong bg-panel [box-shadow:var(--shadow-float)] sm:mx-3 sm:w-[calc(100%-1.5rem)] sm:max-w-[980px]"
    >
      <div className="relative h-6 overflow-hidden sm:h-7">{renderSlot("prev", prev)}</div>
      <div className="relative h-9 overflow-hidden sm:h-10">{renderSlot("current", current)}</div>
      <div className="relative h-6 overflow-hidden sm:h-7">{renderSlot("next", next)}</div>
      <div className="flex h-7 flex-none items-center gap-2.5 border-t border-border bg-white/[0.03] px-3.5">
        <span className="max-w-[44%] truncate text-[12px] text-faint">{label}</span>
        <div className="h-[2px] flex-1 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full w-full origin-left rounded-full bg-accent"
            style={{ transform: `scaleX(${clamp(pct, 0, 1).toFixed(4)})` }}
          />
        </div>
        <span className="w-10 flex-none text-right font-mono text-[12px] tabular-nums text-faint">
          {Math.round(pct * 100)}%
        </span>
      </div>
    </section>
  );
}

export function LyricsHud() {
  const showLyrics = useApp((s) => s.showLyrics);
  const romaji = useApp((s) => s.romaji);
  const project = useApp((s) => s.project);
  const playhead = useApp((s) => s.playhead);
  if (!showLyrics) return null;
  return <LyricsHudView project={project} playhead={playhead} romaji={romaji} />;
}
