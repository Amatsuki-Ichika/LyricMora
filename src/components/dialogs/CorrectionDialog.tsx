import { useEffect, useMemo, useState } from "react";
import { useApp } from "@/store";
import { actions, notify } from "@/app/controller";
import { allWords } from "@/lib/format";
import type { CorrectionEngine, CorrectionScope, CorrectionStrength } from "@/lib/types";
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
  const [engineValue, setEngineValue] = useState<CorrectionEngine>("browser");
  const [strengthValue, setStrengthValue] = useState<CorrectionStrength>("normal");
  const [anchorManual, setAnchorManual] = useState(true);

  useEffect(() => {
    if (!open) return;
    setScopeValue(scope === "line" && line ? "line" : "all");
    setEngineValue(hqReady ? "hq" : "browser");
    setStrengthValue("normal");
    setAnchorManual(true);
    // Reset only when the dialog opens for a given scope.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, scope]);

  const isDemo = lyricsName === "示例歌词" || /示例音轨/.test(audioName || "");
  const effectiveEngine: CorrectionEngine = engineValue === "hq" && !hqReady ? "browser" : engineValue;

  const submit = () => {
    if (effectiveEngine === "hq" && !hqReady) {
      notify("本地高精度服务未连接：先运行 启动高精度修正.bat", "error", 4200);
      return;
    }
    actions.runCorrection({
      scope: scopeValue,
      engine: effectiveEngine,
      strength: strengthValue,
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
              {scope === "line" && line ? "智能修正第 " + lineNo + " 行" : "智能修正逐字时间"}
            </DialogTitle>
            <DialogDescription id="corr-desc">
              按人声起音校准每个字的起点，保持你已校准的部分
            </DialogDescription>
          </div>
        </DialogHeader>

        {corrRunning ? (
          <>
            <DialogBody className="py-6">
              <div className="corr-progress">
                <div className="corr-stage flex items-center justify-between gap-3 text-[13.5px] text-text-soft">
                  <span>{corrProgress?.text || "准备音频…"}</span>
                  <span className="font-mono text-[13px] tabular-nums text-text-strong">{progressPct}%</span>
                </div>
                <div className="corr-bar mt-3 h-1.5 overflow-hidden rounded-full bg-range-track">
                  <div
                    className="corr-bar-fill h-full w-full origin-left rounded-full bg-accent transition-transform duration-150 ease-linear"
                    style={{ transform: `scaleX(${(corrProgress?.pct ?? 0).toFixed(3)})` }}
                  />
                </div>
                <p className="corr-hint m-0 mt-4 text-[12.5px] leading-relaxed text-muted">
                  {effectiveEngine === "hq"
                    ? "本地高精度引擎会先分离人声，再用日语和多语种声学模型逐字对齐；短句在音频里唱了多遍时会自动检测。首次运行需要十几秒，之后同一首歌会直接复用。音频不会离开本机。"
                    : "首次运行会分析整首音频的人声旋律与起音；之后再修正同一首歌会直接复用结果。分析只在本机浏览器中进行。"}
                </p>
              </div>
            </DialogBody>
            <DialogFooter>
              <span className="mr-auto text-[12px] text-faint">修正过程中关闭窗口会取消本次运行</span>
              <Button
                id="corr-cancel-run"
                variant="secondary"
                onClick={actions.cancelCorrection}
                disabled={corrCancelling}
              >
                {corrCancelling ? "正在取消…" : "取消"}
              </Button>
              <Button variant="primary" disabled>
                {effectiveEngine === "hq" ? "对齐中…" : "修正中…"}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogBody>
              <p className="corr-lead m-0 mb-3.5 text-[13.5px] leading-relaxed text-muted">
                用逐行音频证据校准每个字的起点。支持<b className="font-medium text-text-strong">浏览器快速分析</b>与
                <b className="font-medium text-text-strong">本地高精度 CTC</b>
                ；修正结果会先显示
                <b className="font-medium text-text-strong">逐行预览</b>
                ，勾选后再应用。锁定或手动校准过的字会作为锚点保持不动。
              </p>

              <div className="corr-anchors flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md border border-border bg-bg/50 px-3 py-2 text-[12.5px] text-muted">
                <span>
                  锁定 <b className="font-medium text-text-strong">{counts.locked}</b> 字
                </span>
                <span>
                  手动校准 <b className="font-medium text-text-strong">{counts.manual}</b> 字
                </span>
                {counts.locked + counts.manual === 0 ? (
                  <span className="text-faint">
                    <em className="not-italic">建议先锁定你已经对好的行</em>
                  </span>
                ) : null}
              </div>

              {isDemo ? (
                <p className="corr-note m-0 mt-2.5 rounded-md border border-amber/35 bg-amber-soft px-3 py-2 text-[12.5px] leading-relaxed text-amber">
                  当前是合成的示例音轨，没有真实人声；这里的修正只用于演示流程，实际效果请用你的歌曲测试。
                </p>
              ) : null}

              <div className="corr-group mt-4">
                <div className="mb-1.5 text-[12px] font-medium tracking-[0.02em] text-muted">修正范围</div>
                <RadioGroup
                  value={scopeValue}
                  onValueChange={(v) => setScopeValue(v as CorrectionScope)}
                  className="grid grid-cols-1 gap-2 sm:grid-cols-2"
                >
                  <Choice
                    value="all"
                    label="全曲"
                    hint="修正所有未锁定的字"
                    onPick={(v) => setScopeValue(v as CorrectionScope)}
                  />
                  <Choice
                    value="line"
                    label="当前行"
                    hint={line ? "第 " + lineNo + " 行" : "需要先选中一行"}
                    disabled={!line}
                    onPick={(v) => setScopeValue(v as CorrectionScope)}
                  />
                </RadioGroup>
              </div>

              <div className="corr-group mt-4">
                <div className="mb-1.5 text-[12px] font-medium tracking-[0.02em] text-muted">修正引擎</div>
                <RadioGroup
                  value={effectiveEngine}
                  onValueChange={(v) => setEngineValue(v as CorrectionEngine)}
                  className="grid grid-cols-1 gap-2 sm:grid-cols-2"
                >
                  <Choice
                    value="hq"
                    label="本地高精度"
                    hint={hqReady ? "人声分离 + 多语种 CTC · 推荐" : "未连接本地服务"}
                    disabled={!hqReady}
                    onPick={(v) => setEngineValue(v as CorrectionEngine)}
                  />
                  <Choice
                    value="browser"
                    label="浏览器快速"
                    hint="无需本地服务 · 更保守"
                    onPick={(v) => setEngineValue(v as CorrectionEngine)}
                  />
                </RadioGroup>
              </div>

              {effectiveEngine !== "hq" ? (
                <div className="corr-group mt-4">
                  <div className="mb-1.5 text-[12px] font-medium tracking-[0.02em] text-muted">修正力度</div>
                  <RadioGroup
                    value={strengthValue}
                    onValueChange={(v) => setStrengthValue(v as CorrectionStrength)}
                    className="grid grid-cols-1 gap-2 sm:grid-cols-3"
                  >
                    <Choice
                      value="soft"
                      label="保守"
                      hint="只修 0.08s 内的小偏差"
                      onPick={(v) => setStrengthValue(v as CorrectionStrength)}
                    />
                    <Choice
                      value="normal"
                      label="标准"
                      hint="适合已大致对齐的工程"
                      onPick={(v) => setStrengthValue(v as CorrectionStrength)}
                    />
                    <Choice
                      value="strong"
                      label="强力"
                      hint="允许更大范围搜索"
                      onPick={(v) => setStrengthValue(v as CorrectionStrength)}
                    />
                  </RadioGroup>
                </div>
              ) : null}

              {hqChecked && !hqReady ? (
                <p className="corr-note m-0 mt-3.5 rounded-md border border-amber/35 bg-amber-soft px-3 py-2 text-[12.5px] leading-relaxed text-amber">
                  未检测到本地高精度服务。双击项目里的“启动高精度修正.bat”后刷新页面，即可用 CTC 模型逐字修正。浏览器快速版仍可直接使用。
                </p>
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
                  把<b className="font-medium text-text-strong">手动校准过</b>
                  的字也当作锚点（推荐）。之后你在时间轴上拖动或用检查器改时间，都会自动记为手动校准。
                </span>
              </label>

              <p className="corr-note m-0 mt-3 text-[12px] leading-relaxed text-faint">
                浏览器快速版完全在本页分析；本地高精度版连接 127.0.0.1 的本地服务，先分离人声再逐字对齐，首次约 10–30 秒，同一首歌会缓存。两种方式都不会把音频上传到互联网。
              </p>
            </DialogBody>

            <DialogFooter>
              <span className="mr-auto text-[12px] text-faint">Ctrl+Z 可整体撤销本次修正</span>
              <Button id="corr-cancel" variant="secondary" onClick={actions.closeDialog}>
                取消
              </Button>
              <Button id="corr-run" variant="primary" onClick={submit}>
                开始修正
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
