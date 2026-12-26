import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { X } from "lucide-react";
import { useApp } from "@/store";
import { actions } from "@/app/controller";
import { getLegacy } from "@/legacy/legacy";
import {
  clamp,
  lineEnd,
  lineNumber,
  lineStart,
  round3
} from "@/lib/format";
import { useT } from "@/lib/useT";
import type { Line, Word } from "@/lib/types";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Tip } from "./ui/tooltip";
import { SortableWordOrder } from "./SortableWordOrder";
import { cn } from "@/lib/utils";

function CommitInput({
  id,
  value,
  onCommit,
  className,
  ...rest
}: {
  id: string;
  value: string;
  onCommit: (value: string) => void;
  className?: string;
  "aria-label"?: string;
  placeholder?: string;
  spellCheck?: boolean;
  autoComplete?: string;
}) {
  const [draft, setDraft] = useState(value);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setDraft(value);
  }, [value]);
  return (
    <Input
      id={id}
      className={className}
      {...rest}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onFocus={() => {
        focused.current = true;
      }}
      onBlur={() => {
        focused.current = false;
        if (draft !== value) onCommit(draft);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          (e.target as HTMLInputElement).blur();
        }
      }}
    />
  );
}

function CommitNumberInput({
  id,
  value,
  onCommit,
  min,
  step = 0.01,
  ariaLabel
}: {
  id: string;
  value: number;
  onCommit: (value: number) => void;
  min?: number;
  step?: number;
  ariaLabel: string;
}) {
  const text = String(round3(value));
  const [draft, setDraft] = useState(text);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setDraft(text);
  }, [text]);
  return (
    <Input
      id={id}
      type="number"
      min={min}
      step={step}
      aria-label={ariaLabel}
      className="font-mono tabular-nums"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onFocus={() => {
        focused.current = true;
      }}
      onBlur={() => {
        focused.current = false;
        const n = Number(draft);
        if (!isFinite(n)) {
          setDraft(text);
          return;
        }
        if (Math.abs(n - value) > 0.0001) onCommit(n);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          (e.target as HTMLInputElement).blur();
        }
      }}
    />
  );
}

const wordFieldLabel = "mb-1.5";

export function Inspector() {
  const project = useApp((s) => s.project);
  const selection = useApp((s) => s.selection);
  const romaji = useApp((s) => s.romaji);
  const loopLine = useApp((s) => s.loopLine);
  const reduce = useReducedMotion();
  const t = useT();

  const rec = useMemo(() => {
    if (!selection.wordId) return null;
    for (const line of project.lines) {
      const index = line.words.findIndex((w) => w.id === selection.wordId);
      if (index >= 0) return { line, word: line.words[index], index };
    }
    return null;
  }, [project, selection.wordId]);

  const line: Line | null = rec
    ? rec.line
    : project.lines.find((l) => l.id === selection.lineId) || null;

  if (!line) return null;

  const word = rec?.word || null;
  const num = lineNumber(project, line);
  const sorted = line.words.slice().sort((a, b) => a.start - b.start);
  const sortedIndex = word ? sorted.findIndex((w) => w.id === word.id) : -1;
  const nextWord =
    sortedIndex >= 0 && sortedIndex < sorted.length - 1 ? sorted[sortedIndex + 1] : null;
  const joined = word && nextWord ? Math.abs(word.end - nextWord.start) <= 0.02 : false;
  const dur = Math.max(0, lineEnd(line) - lineStart(line));
  const textWords = line.words.filter((w) => String(w.text || "").trim());
  const allLocked = textWords.length > 0 && textWords.every((w) => w.locked);
  const loopActive = loopLine && selection.lineId === line.id;

  const lockText = () => {
    if (!word) return "";
    if (word.locked) return t("Locked");
    return t("Lock timing");
  };
  const confInfo = (() => {
    if (!word) return { text: "", cls: "text-muted" };
    if (word.locked) return { text: t("Anchor · unchanged by correction"), cls: "text-accent" };
    if (word.manual) return { text: t("Manual timing · acts as anchor"), cls: "text-accent" };
    if (word.conf != null && isFinite(Number(word.conf))) {
      const c = Number(word.conf);
      const pct = Math.round(c * 100);
      return {
        text: c < 0.5 ? t("Flagged {pct}%", { pct }) : t("Confidence {pct}%", { pct }),
        cls: c < 0.7 ? "text-amber" : "text-success"
      };
    }
    return { text: t("Not corrected yet"), cls: "text-muted" };
  })();
  const lockTip = word?.locked
    ? t("Click to unlock (smart correction may adjust it)")
    : t("Lock to keep this word's timing unchanged during correction (K)");

  const jr = getLegacy().JapaneseRomaji;

  return (
    <motion.aside
      id="inspector"
      aria-label={t("Properties")}
      initial={reduce ? { opacity: 0 } : { opacity: 0, x: 12 }}
      animate={{ opacity: 1, x: 0 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, x: 12 }}
      transition={{ duration: reduce ? 0.12 : 0.18, ease: [0.23, 1, 0.32, 1] }}
      className="insp-head-host absolute inset-y-0 right-0 z-30 flex w-[min(340px,92vw)] flex-none flex-col overflow-y-auto border-l border-border bg-bg-elev shadow-float"
    >
      <div className="insp-head sticky top-0 z-10 flex items-center justify-between border-b border-border bg-bg-elev px-4 py-2">
        <span className="text-[12px] font-medium tracking-[0.04em] text-faint">{t("Properties")}</span>
        <Tip label={t("Close (Esc)")}>
          <Button
            id="insp-close"
            variant="ghost"
            size="icon-sm"
            className="icon-control"
            aria-label={t("Close")}
            onClick={actions.clearSelection}
          >
            <X aria-hidden="true" />
          </Button>
        </Tip>
      </div>

      {word && rec ? (
        <section id="insp-word" className="border-b border-border px-4 py-4" aria-label={t("Word properties")}>
          <div className="insp-title mb-3 flex items-center gap-2">
            <Badge variant="accent">{t("Word")}</Badge>
            <span id="insp-line-no" className="text-[13px] font-medium text-text-soft">
              {t("Line {n}", { n: num })}
            </span>
            <span className="flex-1" />
            <span id="insp-word-index" className="font-mono text-[12px] tabular-nums text-faint">
              {t("Word {i} / {n}", { i: rec.index + 1, n: line.words.length })}
            </span>
          </div>

          <div className="mb-2">
            <Label htmlFor="insp-text" className={wordFieldLabel}>
              {t("Text")}
            </Label>
            <CommitInput
              id="insp-text"
              value={word.text}
              placeholder={t("Enter lyric text")}
              spellCheck={false}
              autoComplete="off"
              onCommit={(v) => actions.applyWordText(line.id, word.id, v)}
            />
          </div>

          <div className="mb-2 grid grid-cols-2 gap-2">
            <div>
              <Label htmlFor="insp-start" className={wordFieldLabel}>
                {t("Start (s)")}
              </Label>
              <CommitNumberInput
                id="insp-start"
                value={word.start}
                min={0}
                ariaLabel={t("Start time (s)")}
                onCommit={actions.setWordStartValue}
              />
            </div>
            <div>
              <Label htmlFor="insp-end" className={wordFieldLabel}>
                {t("End (s)")}
              </Label>
              <CommitNumberInput
                id="insp-end"
                value={word.end}
                min={0}
                ariaLabel={t("End time (s)")}
                onCommit={actions.setWordEndValue}
              />
            </div>
          </div>
          <div className="mb-3">
            <Label htmlFor="insp-dur" className={wordFieldLabel}>
              {t("Duration (s)")}
            </Label>
            <CommitNumberInput
              id="insp-dur"
              value={Math.max(0, word.end - word.start)}
              min={0.02}
              ariaLabel={t("Duration seconds (s)")}
              onCommit={actions.setWordDurationValue}
            />
          </div>

          <div className="btn-row flex gap-1.5">
            <Tip label={t("Split at playhead or midpoint (W)")}>
              <Button id="btn-split-word" variant="secondary" size="sm" className="flex-1 px-2" onClick={actions.splitSelectedWord}>
                {t("Split")}
              </Button>
            </Tip>
            <Button
              id="btn-insert-word-before"
              variant="secondary"
              size="sm"
              className="flex-1 px-2"
              onClick={() => actions.insertWord(true)}
            >
              {t("Insert before")}
            </Button>
            <Button
              id="btn-insert-word-after"
              variant="secondary"
              size="sm"
              className="flex-1 px-2"
              onClick={() => actions.insertWord(false)}
            >
              {t("Insert after")}
            </Button>
          </div>
          <div className="btn-row mt-2 flex gap-1.5">
            <Tip label={t("Delete and merge timing into the neighbor (Delete)")}>
              <Button
                id="btn-del-word-merge"
                variant="danger"
                size="sm"
                className="flex-1 px-2"
                onClick={() => actions.deleteWord("merge")}
              >
                {t("Delete & merge")}
              </Button>
            </Tip>
            <Tip label={t("Delete and leave an empty gap")}>
              <Button
                id="btn-del-word-gap"
                variant="danger-ghost"
                size="sm"
                className="flex-1 px-2"
                onClick={() => actions.deleteWord("gap")}
              >
                {t("Delete as gap")}
              </Button>
            </Tip>
          </div>
          <div className="btn-row mt-2 flex">
            <Tip
              label={
                !nextWord
                  ? t("The last word in this line has no next word")
                  : joined
                    ? t("Insert a 0.1s gap between the selected word and the next")
                    : t("Snap the next word and everything after it to the selected word's end")
              }
            >
              <Button
                id="btn-join-next"
                variant="secondary"
                size="sm"
                className="flex-1 px-2"
                disabled={!nextWord}
                onClick={actions.toggleJoinNext}
              >
                {joined ? t("Separate gap") : t("Snap next word")}
              </Button>
            </Tip>
          </div>
          <div className="lock-row mt-2 flex items-center gap-2">
            <Tip label={lockTip}>
              <Button
                id="btn-lock-word"
                variant="secondary"
                size="sm"
                className={cn(
                  "min-w-[104px] flex-none px-2.5",
                  word.locked && "border-accent-border bg-accent-soft text-accent hover:bg-accent/15 hover:text-accent"
                )}
                aria-pressed={!!word.locked}
                onClick={actions.toggleWordLock}
              >
                {lockText()}
              </Button>
            </Tip>
            <span id="insp-conf" className={cn("conf-readout text-[12px] leading-tight", confInfo.cls)}>
              {confInfo.text}
            </span>
          </div>
        </section>
      ) : null}

      <section id="insp-line" className="px-4 py-4" aria-label={t("Line properties")}>
        <div className="insp-title mb-3 flex items-center gap-2">
          <Badge>{t("Line")}</Badge>
          <span id="insp-line-title" className="text-[13px] font-medium text-text-soft">
            {t("Line {n}", { n: num })}
          </span>
          <span className="flex-1" />
          <span id="insp-line-count" className="font-mono text-[12px] tabular-nums text-faint">
            {t("{count} words · {dur}s", { count: line.words.length, dur: dur.toFixed(2) })}
          </span>
        </div>

        <div className="mb-2">
          <Label htmlFor="insp-part" className={wordFieldLabel}>
            {t("Section label")}
          </Label>
          <CommitInput
            id="insp-part"
            value={line.part || ""}
            placeholder={t("e.g. Verse / Chorus")}
            autoComplete="off"
            onCommit={actions.setLinePartValue}
          />
        </div>

        <div
          id="insp-line-preview"
          className="line-preview mt-2 flex flex-wrap items-center gap-x-1 gap-y-1.5 rounded-md border border-border bg-bg/50 p-2.5 text-[14px] leading-relaxed"
        >
          {sorted.length === 0 ? (
            <span className="text-[12.5px] text-faint">{t("No word blocks in this line yet")}</span>
          ) : (
            sorted.map((w) => {
              const romajiText = romaji && jr ? jr.toRomaji(w.text) : "";
              const hasKana = /[ぁ-ゖァ-ヺ]/.test(w.text || "");
              const tok = (
                <button
                  key={w.id}
                  type="button"
                  className={cn(
                    "tok inline-block rounded-[3px] px-1 outline-none transition-colors hover:bg-accent-soft focus-visible:ring-2 focus-visible:ring-accent/50",
                    w.id === selection.wordId && "hl bg-accent-soft text-text-strong",
                    !String(w.text || "").trim() && "opacity-45"
                  )}
                  onClick={() => actions.selectWord(line.id, w.id)}
                  title={(w.text || t("Blank slot")) + " · " + w.start.toFixed(2) + "s → " + w.end.toFixed(2) + "s"}
                >
                  {w.text || "·"}
                </button>
              );
              if (romajiText && hasKana) {
                return (
                  <ruby key={w.id} className="tok-ruby [ruby-position:under]">
                    {tok}
                    <rt className="font-mono text-[11px] font-normal text-faint">{romajiText}</rt>
                  </ruby>
                );
              }
              return tok;
            })
          )}
        </div>

        <div className="btn-row mt-2 flex gap-1.5">
          <Button
            id="btn-play-line"
            variant="secondary"
            size="sm"
            className="flex-1 border-accent-border bg-accent-soft px-2 text-accent hover:bg-accent/15 hover:text-accent"
            onClick={() => actions.playLine(line.id)}
          >
            {t("Play line")}
          </Button>
          <Tip label={loopActive ? t("Turn off line loop") : t("Loop this line")}>
            <Button
              id="btn-loop-line-insp"
              variant="secondary"
              size="sm"
              className={cn("flex-1 px-2", loopActive && "border-accent-border bg-accent-soft text-accent")}
              aria-pressed={loopActive}
              onClick={actions.toggleLoopLine}
            >
              {t("Loop line")}
            </Button>
          </Tip>
        </div>
        <div className="btn-row mt-2 flex gap-1.5">
          <Tip
            label={
              allLocked
                ? t("Unlock all words in this line so smart correction can adjust them")
                : t("Lock all words in this line so smart correction leaves them unchanged")
            }
          >
            <Button
              id="btn-lock-line"
              variant="secondary"
              size="sm"
              className={cn("flex-1 px-2", allLocked && "border-accent-border bg-accent-soft text-accent")}
              aria-pressed={allLocked}
              onClick={actions.toggleLineLock}
            >
              {allLocked ? t("Unlock line") : t("Lock line")}
            </Button>
          </Tip>
          <Tip label={t("Only correct line {n}", { n: num })}>
            <Button
              id="btn-correct-line"
              variant="secondary"
              size="sm"
              className="flex-1 px-2"
              onClick={() => actions.openCorrection("line")}
            >
              {t("Correct line")}
            </Button>
          </Tip>
        </div>
        <div className="btn-row mt-2 flex gap-1.5">
          <Button
            id="btn-edit-line"
            variant="secondary"
            size="sm"
            className="flex-1 px-2"
            onClick={() => actions.openLineEditor(line.id)}
          >
            {t("Edit text…")}
          </Button>
          <Button
            id="btn-del-line"
            variant="danger"
            size="sm"
            className="flex-1 px-2"
            onClick={() => actions.deleteLine(line.id)}
          >
            {t("Delete line")}
          </Button>
        </div>

        <SortableWordOrder
          lineId={line.id}
          words={line.words}
          selectedWordId={selection.wordId}
          onSelect={(wordId) => actions.selectWord(line.id, wordId)}
        />
      </section>
    </motion.aside>
  );
}
