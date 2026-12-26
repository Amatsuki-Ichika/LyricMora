import { useLayoutEffect, useMemo, useRef } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { getState, subscribe, useApp } from "@/store";
import { getLegacy } from "@/legacy/legacy";
import type { Line, Project, Word } from "@/lib/types";
import { clamp, lineStart, lineText, needsLyricSpace } from "@/lib/format";
import { useT } from "@/lib/useT";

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

/** Cheap per-tick selector: returns the active line id, or "" when no line has text. */
function activeHudLineId(project: Project, playhead: number): string {
  let activeId = "";
  let activeStart = -Infinity;
  let firstId = "";
  let firstStart = Infinity;
  for (const line of project.lines || []) {
    let hasText = false;
    let start = Infinity;
    for (const w of line.words || []) {
      if (String(w.text || "").trim()) hasText = true;
      if (w.start < start) start = w.start;
    }
    if (!hasText) continue;
    if (start < firstStart) {
      firstStart = start;
      firstId = line.id;
    }
    if (start <= playhead + 0.001 && start >= activeStart) {
      activeStart = start;
      activeId = line.id;
    }
  }
  return activeId || firstId;
}

/** Imperative per-frame sync (word progress, footer bar and percentage) so playback never re-renders the HUD tree. */
function syncHudPlayhead(root: HTMLElement | null, playhead: number): void {
  if (!root) return;
  const words = root.querySelectorAll<HTMLElement>("[data-hud-word]");
  for (const el of words) {
    const start = Number(el.dataset.start) || 0;
    const end = Number(el.dataset.end) || 0;
    const dur = end - start;
    const p = dur > 0 ? clamp((playhead - start) / dur, 0, 1) : playhead >= start ? 1 : 0;
    el.style.setProperty("--p", p.toFixed(3));
  }
  const bar = root.querySelector<HTMLElement>("[data-hud-progress]");
  if (!bar) return;
  const s = Number(bar.dataset.start) || 0;
  const e = Number(bar.dataset.end) || 0;
  const pct = e > s ? clamp((playhead - s) / (e - s), 0, 1) : playhead >= s ? 1 : 0;
  bar.style.transform = `scaleX(${pct.toFixed(4)})`;
  const pctLabel = root.querySelector<HTMLElement>("[data-hud-pct]");
  if (pctLabel) pctLabel.textContent = Math.round(pct * 100) + "%";
}

export interface LyricsHudViewProps {
  project: Project;
  playhead: number;
  romaji?: boolean;
  sectionRef?: React.Ref<HTMLElement>;
}

/**
 * Three-line AMLL-style preview (previous / current / next).
 * Rendered in normal document flow above the timeline so it never covers
 * the toolbar, word blocks, inspector or player.
 */
export function LyricsHudView({ project, playhead, romaji = false, sectionRef }: LyricsHudViewProps) {
  const reduce = useReducedMotion();
  const t = useT();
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
  const label = curLine.part
    ? t("Line {n} · {part}", { n: activeIndex + 1, part: curLine.part })
    : t("Line {n}", { n: activeIndex + 1 });

  const jr = getLegacy().JapaneseRomaji;

  const renderCurrent = () => (
    <>
      {current.words.map((w, wi) => {
        const prevW = wi > 0 ? current.words[wi - 1] : null;
        const dur = w.end - w.start;
        const p = dur > 0 ? clamp((playhead - w.start) / dur, 0, 1) : playhead >= w.start ? 1 : 0;
        const wordSpan = (
          <span
            className="lh-word hud-word-active"
            data-hud-word="1"
            data-start={w.start}
            data-end={w.end}
            style={{ "--p": p.toFixed(3) } as React.CSSProperties}
          >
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
      ref={sectionRef}
      id="lyrics-hud"
      role="region"
      aria-label={t("Three-line lyric preview")}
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
            data-hud-progress="1"
            data-start={s}
            data-end={e}
            className="h-full w-full origin-left rounded-full bg-accent"
            style={{ transform: `scaleX(${clamp(pct, 0, 1).toFixed(4)})` }}
          />
        </div>
        <span data-hud-pct="1" className="w-10 flex-none text-right font-mono text-[12px] tabular-nums text-faint">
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
  // Only re-render when the active line changes; per-frame progress is synced imperatively.
  const activeLineId = useApp((s) => activeHudLineId(s.project, s.playhead));
  const ref = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const sync = () => syncHudPlayhead(ref.current, getState().playhead);
    sync();
    return subscribe(sync);
  }, [project, romaji, showLyrics, activeLineId]);

  if (!showLyrics || !activeLineId) return null;
  return (
    <LyricsHudView
      sectionRef={ref}
      project={project}
      playhead={getState().playhead}
      romaji={romaji}
    />
  );
}
