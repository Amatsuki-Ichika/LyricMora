import { useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import { useApp } from "@/store";
import { actions } from "@/app/controller";
import type { PreviewData, PreviewRow } from "@/lib/types";
import { fmtShift } from "@/lib/format";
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
import { Badge } from "../ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { CorrectionShiftChart } from "../CorrectionShiftChart";
import { cn } from "@/lib/utils";

function rowMeta(row: PreviewRow): string {
  if (row.kind === "repeat" && row.repeat) {
    const rep = row.repeat;
    if (rep.kind === "tokens") {
      const bits = (rep.groups || []).map((g) => g.text + "×" + g.count).join(" · ");
      return (
        "单字重复展开" +
        (bits ? " · " + bits : "") +
        " · 共 " +
        row.count +
        " 字 · 置信 " +
        Math.round((rep.conf || 0) * 100) +
        "%"
      );
    }
    return (
      "检测到 " +
      rep.count +
      " 次重复 · 展开 " +
      row.count +
      " 字 · 置信 " +
      Math.round((rep.conf || 0) * 100) +
      "%"
    );
  }
  const bits = [row.count + " 字", "最大 " + fmtShift(row.maxShiftMs / 1000)];
  if (row.uniCount) bits.push("整行后移");
  else if (row.ctcCount) bits.push("逐字 CTC");
  bits.push("置信 " + Math.round(row.avgConf * 100) + "%");
  return bits.join(" · ");
}

export interface PreviewDialogViewProps {
  open: boolean;
  preview: PreviewData | null;
  onClose: () => void;
  onApply: (selectedKeys: string[]) => void;
  onPlayLine: (lineId: string) => void;
}

export function PreviewDialogView({ open, preview, onClose, onApply, onPlayLine }: PreviewDialogViewProps) {
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [tab, setTab] = useState("rows");

  useEffect(() => {
    if (preview) {
      const next: Record<string, boolean> = {};
      preview.rows.forEach((r) => {
        if (r.defaultOn) next[r.key] = true;
      });
      setSelected(next);
      setTab("rows");
    }
  }, [preview]);

  const rows = preview?.rows || [];
  const selectedWords = rows.reduce((sum, r) => sum + (selected[r.key] ? r.count : 0), 0);
  const toggle = (key: string, checked: boolean) =>
    setSelected((prev) => ({ ...prev, [key]: checked }));

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent
        className="modal modal-wide corr-preview-modal"
        aria-describedby="corr-preview-desc"
        onCloseAutoFocus={(e) => actions.restoreDialogFocus(e)}
      >
        <DialogHeader>
          <div>
            <DialogTitle>修正预览</DialogTitle>
            <DialogDescription id="corr-preview-desc">
              {preview
                ? `建议改动 ${preview.changedWords} 字 · ${preview.rowCount} 行；勾选要应用的行`
                : "勾选要应用的行"}
            </DialogDescription>
          </div>
        </DialogHeader>

        <DialogBody>
          {preview ? (
            <>
              <div className="corr-preview-summary flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-border bg-bg/50 px-3 py-2 text-[12.5px] text-muted">
                <span>
                  来源：<b className="font-medium text-text-strong">{preview.sourceLabel}</b>
                </span>
                <span>
                  总改动 <b className="font-medium text-text-strong">{preview.changedWords}</b> 字
                </span>
                {preview.uncertain ? (
                  <span>
                    低置信 <b className="font-medium text-amber">{preview.uncertain}</b> 字
                  </span>
                ) : null}
                {preview.repeatCount ? (
                  <span>
                    重复句 <b className="font-medium text-accent">{preview.repeatCount}</b> 行
                  </span>
                ) : null}
              </div>
              <p className="m-0 mb-3 mt-2.5 text-[12.5px] leading-relaxed text-muted">
                默认只勾选证据较强的行；重复句会展开成实际唱出的多遍。整行统一后移的行请先试听再勾选。应用后可用 Ctrl+Z 整体撤销。
              </p>

              <Tabs value={tab} onValueChange={setTab}>
                <TabsList>
                  <TabsTrigger value="rows">逐行改动</TabsTrigger>
                  <TabsTrigger value="chart">位移分布</TabsTrigger>
                </TabsList>

                <TabsContent value="rows">
                  <div className="space-y-2">
                    {rows.map((row, idx) => {
                      const on = !!selected[row.key];
                      const checkboxId = `corr-row-${idx}`;
                      const rep = row.repeat;
                      return (
                        <div
                          key={row.key}
                          data-row-kind={row.kind}
                          className={cn(
                            "corr-preview-line rounded-md border px-3 py-2.5",
                            on ? "border-border-control bg-bg/40" : "border-border bg-bg/15"
                          )}
                        >
                          <div className="flex items-start gap-2.5">
                            <Checkbox
                              id={checkboxId}
                              checked={on}
                              onCheckedChange={(v) => toggle(row.key, !!v)}
                              aria-label={
                                "应用第 " + row.lineNo + " 行" + (row.kind === "repeat" ? "的重复展开" : "的修正")
                              }
                              className="mt-0.5"
                            />
                            <label htmlFor={checkboxId} className="min-w-0 flex-1 cursor-pointer">
                              <div className="corr-preview-title flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                <b className="text-[13px] font-semibold text-text-strong">
                                  第 {row.lineNo} 行
                                  {row.kind === "repeat" ? (
                                    <Badge variant="accent" className="ml-1.5 align-middle">
                                      重复展开
                                    </Badge>
                                  ) : null}
                                </b>
                                <span className="min-w-0 break-words text-[13px] text-text-soft">{row.text}</span>
                              </div>
                              <div className="corr-preview-meta mt-1 text-[12px] text-faint">{rowMeta(row)}</div>
                            </label>
                            <Button
                              variant="secondary"
                              size="sm"
                              className="h-7 flex-none px-2.5"
                              onClick={() => onPlayLine(row.lineId)}
                            >
                              <Play className="size-3 fill-current stroke-none" aria-hidden="true" />
                              试听本行
                            </Button>
                          </div>

                          <details className="corr-preview-diffs ml-[26px] mt-2">
                            <summary className="cursor-pointer select-none text-[12px] font-medium text-accent outline-none hover:underline focus-visible:ring-2 focus-visible:ring-accent/50">
                              {row.kind === "repeat" ? "查看重复展开" : "查看逐字改动"}
                            </summary>
                            <div className="mt-1.5 space-y-1">
                              {row.kind === "repeat" && rep ? (
                                rep.kind === "tokens" ? (
                                  (rep.groups || []).map((g, gi) => (
                                    <div
                                      key={gi}
                                      className="corr-diff flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-sm bg-bg/50 px-2 py-1 text-[12px]"
                                    >
                                      <span className="font-medium text-text-strong">
                                        {g.text} ×{g.count}
                                      </span>
                                      <span className="font-mono tabular-nums text-muted">
                                        {g.start.toFixed(2)}–{g.end.toFixed(2)}
                                      </span>
                                      <span className="text-faint">
                                        展开为 {g.count} 个「{g.text}」
                                      </span>
                                    </div>
                                  ))
                                ) : (
                                  (() => {
                                    const baseCount = Math.max(1, Math.round(rep.words.length / rep.count));
                                    const out = [];
                                    for (let gi = 0; gi < rep.count; gi++) {
                                      const ws = rep.words.slice(gi * baseCount, (gi + 1) * baseCount);
                                      if (!ws.length) break;
                                      out.push(
                                        <div
                                          key={gi}
                                          className="corr-diff flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-sm bg-bg/50 px-2 py-1 text-[12px]"
                                        >
                                          <span className="font-medium text-text-strong">第 {gi + 1} 遍</span>
                                          <span className="font-mono tabular-nums text-muted">
                                            {ws[0].start.toFixed(2)}–{ws[ws.length - 1].end.toFixed(2)}
                                          </span>
                                          <span className="text-faint">
                                            {ws.map((w) => w.text + " " + w.start.toFixed(2)).join(" · ")}
                                          </span>
                                        </div>
                                      );
                                    }
                                    return out;
                                  })()
                                )
                              ) : (
                                <>
                                  {row.diffs.map((d) => (
                                    <div
                                      key={d.key}
                                      className="corr-diff flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-sm bg-bg/50 px-2 py-1 text-[12px]"
                                    >
                                      <span className="min-w-[2.5em] font-medium text-text-strong">{d.char}</span>
                                      <span className="font-mono tabular-nums text-muted">
                                        {d.oldStart.toFixed(2)} → {d.newStart.toFixed(2)}
                                      </span>
                                      <span
                                        className={cn(
                                          "corr-diff-delta font-mono text-[11.5px] tabular-nums",
                                          d.deltaMs >= 0 ? "text-accent" : "text-amber"
                                        )}
                                      >
                                        {fmtShift(d.deltaMs / 1000)}
                                      </span>
                                      {d.low ? (
                                        <span className="corr-diff-low text-[11.5px] font-medium text-amber">
                                          待确认
                                        </span>
                                      ) : null}
                                    </div>
                                  ))}
                                  {row.moreCount > 0 ? (
                                    <div className="corr-diff-more px-2 text-[12px] text-faint">
                                      …另有 {row.moreCount} 字
                                    </div>
                                  ) : null}
                                </>
                              )}
                            </div>
                          </details>
                        </div>
                      );
                    })}
                  </div>
                </TabsContent>

                <TabsContent value="chart">
                  <CorrectionShiftChart rows={rows} />
                </TabsContent>
              </Tabs>
            </>
          ) : null}
        </DialogBody>

        <DialogFooter>
          <span className="mr-auto text-[12px] text-faint">已选 {selectedWords} 字</span>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              id="corr-all"
              variant="secondary"
              size="sm"
              onClick={() => {
                const next: Record<string, boolean> = {};
                rows.forEach((r) => (next[r.key] = true));
                setSelected(next);
              }}
            >
              全选
            </Button>
            <Button
              id="corr-none"
              variant="secondary"
              size="sm"
              onClick={() => setSelected({})}
            >
              全不选
            </Button>
            <Button id="corr-cancel" variant="secondary" size="md" onClick={onClose}>
              取消
            </Button>
            <Button
              id="corr-apply"
              variant="primary"
              size="md"
              disabled={selectedWords === 0}
              onClick={() =>
                onApply(rows.filter((r) => selected[r.key]).map((r) => r.key))
              }
            >
              {selectedWords ? `应用选中（${selectedWords} 字）` : "应用选中"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PreviewDialog() {
  const open = useApp((s) => s.dialog?.type === "preview");
  const preview = useApp((s) => s.preview);
  const lastRef = useRef<PreviewData | null>(null);
  if (preview) lastRef.current = preview;
  const shown = preview || lastRef.current;
  return (
    <PreviewDialogView
      open={open}
      preview={shown}
      onClose={actions.closeDialog}
      onApply={actions.applyPreview}
      onPlayLine={actions.playLine}
    />
  );
}
