import { useEffect, useMemo, useState } from "react";
import { useApp } from "@/store";
import { actions } from "@/app/controller";
import { allWords } from "@/lib/format";
import { useT } from "@/lib/useT";
import type { CorrectionScope } from "@/lib/types";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "../ui/dialog";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { RadioGroup, RadioGroupItem } from "../ui/radio-group";
import { cn } from "@/lib/utils";

function Choice({
  value,
  label,
  hint,
  disabled,
  onPick
}: {
  value: string;
  label: string;
  hint: string;
  disabled?: boolean;
  onPick: (value: string) => void;
}) {
  return (
    <div
      role="presentation"
      aria-disabled={disabled || undefined}
      data-disabled={disabled ? "true" : undefined}
      onClick={() => {
        if (!disabled) onPick(value);
      }}
      className={cn(
        "flex items-start gap-2.5 rounded-md border p-2.5 transition-colors",
        disabled
          ? "cursor-not-allowed border-dashed border-border bg-bg/20"
          : "cursor-pointer border-border bg-bg/40 hover:border-border-control"
      )}
    >
      <RadioGroupItem
        value={value}
        disabled={disabled}
        aria-label={label}
        className="mt-0.5"
        onClick={(e) => e.stopPropagation()}
      />
      <span className="min-w-0">
        <span className="block text-[13px] font-medium leading-snug text-text-strong">{label}</span>
        <small className="mt-0.5 block text-[12px] leading-snug text-faint">{hint}</small>
      </span>
    </div>
  );
}

export function CorrectionDialog() {
  const dialog = useApp((s) => s.dialog);
  const project = useApp((s) => s.project);
  const selection = useApp((s) => s.selection);
  const hqReady = useApp((s) => s.hqReady);
  const hqChecked = useApp((s) => s.hqChecked);
  const corrRunning = useApp((s) => s.corrRunning);
  const corrCancelling = useApp((s) => s.corrCancelling);
  const corrProgress = useApp((s) => s.corrProgress);
  const audioName = useApp((s) => s.audioName);
  const lyricsName = useApp((s) => s.lyricsName);
  const t = useT();

  const open = dialog?.type === "correction";
  const scope: CorrectionScope = dialog?.type === "correction" ? dialog.scope : "all";

  const line = useMemo(() => {
    let lineId = selection.lineId;
    if (!lineId && selection.wordId) {
      for (const l of project.lines) {
        if (l.words.some((w) => w.id === selection.wordId)) {
          lineId = l.id;
          break;
        }
      }
    }
    return lineId ? project.lines.find((l) => l.id === lineId) || null : null;
  }, [project, selection]);

  const lineNo = useMemo(() => {
    if (!line) return 0;
    const ordered = project.lines.slice().sort((a, b) => {
      const sa = Math.min(...a.words.map((w) => w.start));
      const sb = Math.min(...b.words.map((w) => w.start));
      return sa - sb;
    });
    return ordered.findIndex((l) => l.id === line.id) + 1;
  }, [project, line]);

  const counts = useMemo(() => {
    let locked = 0;
    let manual = 0;
    allWords(project).forEach((w) => {
      if (!String(w.text || "").trim()) return;
      if (w.locked) locked++;
      else if (w.manual) manual++;
    });
    return { locked, manual };
  }, [project]);

  const [scopeValue, setScopeValue] = useState<CorrectionScope>("all");
  const [anchorManual, setAnchorManual] = useState(true);

  useEffect(() => {
    if (!open) return;
    setScopeValue(scope === "line" && line ? "line" : "all");
    setAnchorManual(true);
    // Reset only when the dialog opens for a given scope.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, scope]);

  const isDemo =
    lyricsName === t("demo.lyricsName") ||
    lyricsName === "示例歌词" ||
    /示例音轨|Demo track/.test(audioName || "");

  const submit = () => {
    actions.runCorrection({
      scope: scopeValue,
      anchorManual,
      lineId: line ? line.id : null
    });
  };

  const progressPct = corrProgress ? Math.round(corrProgress.pct * 100) : 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) actions.closeDialog();
      }}
    >
      <DialogContent
        className="modal corr-modal"
        aria-describedby="corr-desc"
        onCloseAutoFocus={(e) => actions.restoreDialogFocus(e)}
      >
        <DialogHeader>
          <div>
            <DialogTitle>
              {scope === "line" && line
                ? t("Correct line {n}", { n: lineNo })
                : t("Smart-correct word timing")}
            </DialogTitle>
            <DialogDescription id="corr-desc">
              {t("Calibrate each word's start from vocal onsets while keeping your manual edits")}
            </DialogDescription>
          </div>
        </DialogHeader>

        {corrRunning ? (
          <>
            <DialogBody className="py-6">
              <div className="corr-progress">
                <div className="corr-stage flex items-center justify-between gap-3 text-[13.5px] text-text-soft">
                  <span>{corrProgress?.text || t("Preparing audio…")}</span>
                  <span className="font-mono text-[13px] tabular-nums text-text-strong">{progressPct}%</span>
                </div>
                <div className="corr-bar mt-3 h-1.5 overflow-hidden rounded-full bg-range-track">
                  <div
                    className="corr-bar-fill h-full w-full origin-left rounded-full bg-accent transition-transform duration-150 ease-linear"
                    style={{ transform: `scaleX(${(corrProgress?.pct ?? 0).toFixed(3)})` }}
                  />
                </div>
                <p className="corr-hint m-0 mt-4 text-[12.5px] leading-relaxed text-muted">
                  {t("The local high-accuracy engine separates vocals and aligns each word with Japanese and multilingual acoustic models. Repeated phrases are detected automatically. The first run takes about 10–30 s; later runs reuse the cache. Audio never leaves this machine.")}
                </p>
              </div>
            </DialogBody>
            <DialogFooter>
              <span className="mr-auto text-[12px] text-faint">{t("Closing the window during correction cancels this run")}</span>
              <Button
                id="corr-cancel-run"
                variant="secondary"
                onClick={actions.cancelCorrection}
                disabled={corrCancelling}
              >
                {corrCancelling ? t("Cancelling…") : t("Cancel")}
              </Button>
              <Button variant="primary" disabled>
                {t("Aligning…")}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogBody>
              <p className="corr-lead m-0 mb-3.5 text-[13.5px] leading-relaxed text-muted">
                {t("Calibrate word starts with per-line audio evidence. Correction runs on the local high-accuracy engine (vocal separation + multilingual CTC); results appear in a per-line preview before you apply them. Locked or manually calibrated words stay as anchors.")}
              </p>

              <div className="corr-anchors flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md border border-border bg-bg/50 px-3 py-2 text-[12.5px] text-muted">
                <span>
                  {t("stat.locked")} <b className="font-medium text-text-strong">{counts.locked}</b> {t("words")}
                </span>
                <span>
                  {t("stat.manual")} <b className="font-medium text-text-strong">{counts.manual}</b> {t("words")}
                </span>
                {counts.locked + counts.manual === 0 ? (
                  <span className="text-faint">
                    <em className="not-italic">{t("Tip: lock the lines you already tuned first")}</em>
                  </span>
                ) : null}
              </div>

              {isDemo ? (
                <p className="corr-note m-0 mt-2.5 rounded-md border border-amber/35 bg-amber-soft px-3 py-2 text-[12.5px] leading-relaxed text-amber">
                  {t("This is a synthetic demo track with no real vocals; correction only demonstrates the flow. Try it on your own song for real results.")}
                </p>
              ) : null}

              <div className="corr-group mt-4">
                <div className="mb-1.5 text-[12px] font-medium tracking-[0.02em] text-muted">{t("Correction scope")}</div>
                <RadioGroup
                  value={scopeValue}
                  onValueChange={(v) => setScopeValue(v as CorrectionScope)}
                  className="grid grid-cols-1 gap-2 sm:grid-cols-2"
                >
                  <Choice
                    value="all"
                    label={t("Whole song")}
                    hint={t("Correct all unlocked words")}
                    onPick={(v) => setScopeValue(v as CorrectionScope)}
                  />
                  <Choice
                    value="line"
                    label={t("Current line")}
                    hint={line ? t("Line {n}", { n: lineNo }) : t("Select a line first")}
                    disabled={!line}
                    onPick={(v) => setScopeValue(v as CorrectionScope)}
                  />
                </RadioGroup>
              </div>

              <div className="corr-group mt-4">
                <div className="mb-1.5 text-[12px] font-medium tracking-[0.02em] text-muted">{t("Correction engine")}</div>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-md border border-border bg-bg/40 px-3 py-2.5 text-[13px]">
                  <span
                    aria-hidden="true"
                    className={cn("size-1.5 flex-none rounded-full", hqReady ? "bg-success" : "bg-faint")}
                  />
                  <span className="font-medium text-text-strong">{t("Local high accuracy")}</span>
                  <span className="text-[12px] text-faint">{t("Vocal separation + multilingual CTC · local service on 127.0.0.1")}</span>
                  <span
                    className={cn(
                      "ml-auto text-[12px]",
                      hqReady ? "text-success" : hqChecked ? "text-amber" : "text-faint"
                    )}
                  >
                    {hqReady ? t("Connected") : hqChecked ? t("Not connected") : t("Checking…")}
                  </span>
                </div>
              </div>

              {hqChecked && !hqReady ? (
                <div className="corr-note m-0 mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-amber/35 bg-amber-soft px-3 py-2 text-[12.5px] leading-relaxed text-amber">
                  <span className="min-w-0 flex-1">
                    {t("Local high-accuracy service not found. Start the desktop app or run the local service (python -m uvicorn server:app --host 127.0.0.1 --port 8765 in tools/hq-align), then check again.")}
                  </span>
                  <Button
                    id="corr-recheck"
                    variant="secondary"
                    size="sm"
                    className="h-7 flex-none px-2.5"
                    onClick={() => {
                      void actions.recheckHQ();
                    }}
                  >
                    {t("Check again")}
                  </Button>
                </div>
              ) : null}

              <label
                htmlFor="corr-anchor"
                className="corr-check mt-4 flex cursor-pointer items-start gap-2.5 rounded-md border border-border bg-bg/35 px-3 py-2.5 text-[12.5px] leading-relaxed text-text-soft"
              >
                <Checkbox
                  id="corr-anchor"
                  checked={anchorManual}
                  onCheckedChange={(v) => setAnchorManual(!!v)}
                  className="mt-0.5"
                />
                <span>
                  {t("Treat manually calibrated words as anchors (recommended). Dragging on the timeline or editing timing in the inspector marks a word as manually calibrated.")}
                </span>
              </label>

              <p className="corr-note m-0 mt-3 text-[12px] leading-relaxed text-faint">
                {t("Correction runs on the local service at 127.0.0.1: vocals are separated then aligned word by word; the first run takes about 10–30 s and is cached per song. Audio is never uploaded.")}
              </p>
            </DialogBody>

            <DialogFooter>
              <span className="mr-auto text-[12px] text-faint">{t("Ctrl+Z undoes the whole correction")}</span>
              <Button id="corr-cancel" variant="secondary" onClick={actions.closeDialog}>
                {t("Cancel")}
              </Button>
              <Button id="corr-run" variant="primary" onClick={submit} disabled={!hqReady}>
                {t("Start correction")}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
