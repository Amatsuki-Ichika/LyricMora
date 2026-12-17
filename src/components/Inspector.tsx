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
    if (word.locked) return "已锁定";
    return "锁定时间";
  };
  const confInfo = (() => {
    if (!word) return { text: "", cls: "text-muted" };
    if (word.locked) return { text: "锚点 · 修正时保持不动", cls: "text-accent" };
    if (word.manual) return { text: "手动校准 · 作为锚点", cls: "text-accent" };
    if (word.conf != null && isFinite(Number(word.conf))) {
      const c = Number(word.conf);
      return {
        text: (c < 0.5 ? "待确认 " : "置信度 ") + Math.round(c * 100) + "%",
        cls: c < 0.5 ? "text-amber" : c < 0.7 ? "text-[#e4bd82]" : "text-success"
      };
    }
    return { text: "未智能修正", cls: "text-muted" };
  })();
  const lockTip = word?.locked
    ? "点击解锁（解锁后可被智能修正改动）"
    : "锁定后智能修正不会改动这个字的时间 (K)";

  const jr = getLegacy().JapaneseRomaji;

  return (
    <motion.aside
      id="inspector"
      aria-label="属性检查器"
      initial={reduce ? { opacity: 0 } : { opacity: 0, x: 12 }}
      animate={{ opacity: 1, x: 0 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, x: 12 }}
      transition={{ duration: reduce ? 0.12 : 0.18, ease: [0.23, 1, 0.32, 1] }}
      className="insp-head-host z-30 flex w-[340px] flex-none flex-col overflow-y-auto border-l border-border bg-bg-elev max-lg:fixed max-lg:bottom-[62px] max-lg:right-0 max-lg:top-16 max-lg:z-40 max-lg:w-[min(340px,92vw)] max-lg:[box-shadow:var(--shadow-float)] md:max-lg:bottom-[68px]"
    >
      <div className="insp-head sticky top-0 z-10 flex items-center justify-between border-b border-border bg-bg-elev px-4 py-2">
        <span className="text-[12px] font-medium tracking-[0.04em] text-faint">属性</span>
        <Tip label="关闭 (Esc)">
          <Button
            id="insp-close"
            variant="ghost"
            size="icon-sm"
            className="icon-control"
            aria-label="关闭"
            onClick={actions.clearSelection}
          >
            <X aria-hidden="true" />
          </Button>
        </Tip>
      </div>

      {word && rec ? (
        <section id="insp-word" className="border-b border-border px-4 py-3.5" aria-label="字属性">
          <div className="insp-title mb-3 flex items-center gap-2">
            <Badge variant="accent">字</Badge>
            <span id="insp-line-no" className="text-[13px] font-medium text-text-soft">
              第 {num} 行
            </span>
            <span className="flex-1" />
            <span id="insp-word-index" className="font-mono text-[12px] tabular-nums text-faint">
              第 {rec.index + 1} / {line.words.length} 字
            </span>
          </div>

          <div className="mb-2.5">
            <Label htmlFor="insp-text" className={wordFieldLabel}>
              文字
            </Label>
            <CommitInput
              id="insp-text"
              value={word.text}
              placeholder="输入歌词文字"
              spellCheck={false}
              autoComplete="off"
              onCommit={(v) => actions.applyWordText(line.id, word.id, v)}
            />
          </div>

          <div className="mb-2.5 grid grid-cols-2 gap-2">
            <div>
              <Label htmlFor="insp-start" className={wordFieldLabel}>
                开始 (s)
              </Label>
              <CommitNumberInput
                id="insp-start"
                value={word.start}
                min={0}
                ariaLabel="开始时间（秒）"
                onCommit={actions.setWordStartValue}
              />
            </div>
            <div>
              <Label htmlFor="insp-end" className={wordFieldLabel}>
                结束 (s)
              </Label>
              <CommitNumberInput
                id="insp-end"
                value={word.end}
                min={0}
                ariaLabel="结束时间（秒）"
                onCommit={actions.setWordEndValue}
              />
            </div>
          </div>
          <div className="mb-3">
            <Label htmlFor="insp-dur" className={wordFieldLabel}>
              时长 (s)
            </Label>
            <CommitNumberInput
              id="insp-dur"
              value={Math.max(0, word.end - word.start)}
              min={0.02}
              ariaLabel="时长（秒）"
              onCommit={actions.setWordDurationValue}
            />
          </div>

          <div className="btn-row flex gap-1.5">
            <Tip label="在播放头或中点拆字 (W)">
              <Button id="btn-split-word" variant="secondary" size="sm" className="flex-1 px-2" onClick={actions.splitSelectedWord}>
                拆字
              </Button>
            </Tip>
            <Button
              id="btn-insert-word-before"
              variant="secondary"
              size="sm"
              className="flex-1 px-2"
              onClick={() => actions.insertWord(true)}
            >
              前插
            </Button>
            <Button
              id="btn-insert-word-after"
              variant="secondary"
              size="sm"
              className="flex-1 px-2"
              onClick={() => actions.insertWord(false)}
            >
              后插
            </Button>
          </div>
          <div className="btn-row mt-2 flex gap-1.5">
            <Tip label="删除并把时长并入相邻字 (Delete)">
              <Button
                id="btn-del-word-merge"
                variant="danger"
                size="sm"
                className="flex-1 px-2"
                onClick={() => actions.deleteWord("merge")}
              >
                删除并合并
              </Button>
            </Tip>
            <Tip label="删除，留下幽灵空白">
              <Button
                id="btn-del-word-gap"
                variant="danger-ghost"
                size="sm"
                className="flex-1 px-2"
                onClick={() => actions.deleteWord("gap")}
              >
                留白删除
              </Button>
            </Tip>
          </div>
          <div className="btn-row mt-2 flex">
            <Tip
              label={
                !nextWord
                  ? "本行最后一个字没有下一字"
                  : joined
                    ? "在选中字与下一字之间留出 0.1s 空白"
                    : "把下一字及后续字吸附到选中字末尾"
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
                {joined ? "分离留白" : "吸附下一字"}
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

      <section id="insp-line" className="px-4 py-3.5" aria-label="行属性">
        <div className="insp-title mb-3 flex items-center gap-2">
          <Badge>行</Badge>
          <span id="insp-line-title" className="text-[13px] font-medium text-text-soft">
            第 {num} 行
          </span>
          <span className="flex-1" />
          <span id="insp-line-count" className="font-mono text-[12px] tabular-nums text-faint">
            {line.words.length} 字 · {dur.toFixed(2)}s
          </span>
        </div>

        <div className="mb-2.5">
          <Label htmlFor="insp-part" className={wordFieldLabel}>
            段落标签
          </Label>
          <CommitInput
            id="insp-part"
            value={line.part || ""}
            placeholder="如：主歌 / Chorus"
            autoComplete="off"
            onCommit={actions.setLinePartValue}
          />
        </div>

        <div
          id="insp-line-preview"
          className="line-preview mt-2 flex flex-wrap items-center gap-x-1 gap-y-1.5 rounded-md border border-border bg-bg/50 p-2.5 text-[14px] leading-relaxed"
        >
          {sorted.length === 0 ? (
            <span className="text-[12.5px] text-faint">本行还没有字块</span>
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
                  title={(w.text || "空白占位") + " · " + w.start.toFixed(2) + "s → " + w.end.toFixed(2) + "s"}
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

        <div className="btn-row mt-2.5 flex gap-1.5">
          <Button
            id="btn-play-line"
            variant="secondary"
            size="sm"
            className="flex-1 border-accent-border bg-accent-soft px-2 text-accent hover:bg-accent/15 hover:text-accent"
            onClick={() => actions.playLine(line.id)}
          >
            播放本行
          </Button>
          <Tip label={loopActive ? "关闭循环本行" : "循环播放本行"}>
            <Button
              id="btn-loop-line-insp"
              variant="secondary"
              size="sm"
              className={cn("flex-1 px-2", loopActive && "border-accent-border bg-accent-soft text-accent")}
              aria-pressed={loopActive}
              onClick={actions.toggleLoopLine}
            >
              循环本行
            </Button>
          </Tip>
        </div>
        <div className="btn-row mt-2 flex gap-1.5">
          <Tip
            label={
              allLocked
                ? "解锁本行所有字，允许智能修正改动它们"
                : "锁定本行所有字，智能修正不会改动它们"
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
              {allLocked ? "解锁本行" : "锁定本行"}
            </Button>
          </Tip>
          <Tip label={"只智能修正第 " + num + " 行"}>
            <Button
              id="btn-correct-line"
              variant="secondary"
              size="sm"
              className="flex-1 px-2"
              onClick={() => actions.openCorrection("line")}
            >
              修正本行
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
            编辑文本…
          </Button>
          <Button
            id="btn-del-line"
            variant="danger"
            size="sm"
            className="flex-1 px-2"
            onClick={() => actions.deleteLine(line.id)}
          >
            删除本行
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
