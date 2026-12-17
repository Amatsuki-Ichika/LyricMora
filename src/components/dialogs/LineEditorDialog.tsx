import { useEffect, useRef, useState } from "react";
import { useApp } from "@/store";
import { actions } from "@/app/controller";
import { lineNumber, lineText } from "@/lib/format";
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
import { Textarea } from "../ui/input";

export function LineEditorDialog() {
  const dialog = useApp((s) => s.dialog);
  const project = useApp((s) => s.project);
  const open = dialog?.type === "line-editor";
  const lineId = dialog?.type === "line-editor" ? dialog.lineId : null;
  const line = lineId ? project.lines.find((l) => l.id === lineId) || null : null;
  const [text, setText] = useState("");
  const areaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open && line) {
      setText(lineText(line));
      const id = requestAnimationFrame(() => {
        areaRef.current?.focus();
        areaRef.current?.select();
      });
      return () => cancelAnimationFrame(id);
    }
    // Only re-seed when opened for a different line.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, lineId]);

  const apply = () => {
    if (!lineId) return;
    actions.applyLineEditor(lineId, text);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) actions.closeDialog();
      }}
    >
      <DialogContent
        className="modal line-editor-modal"
        aria-describedby="line-editor-desc"
        onCloseAutoFocus={(e) => actions.restoreDialogFocus(e)}
      >
        <DialogHeader>
          <div>
            <DialogTitle>编辑第 {line ? lineNumber(project, line) : "?"} 行</DialogTitle>
            <DialogDescription id="line-editor-desc">
              用空格分隔每个字/词；增删文字时会优先保留已有时长
            </DialogDescription>
          </div>
        </DialogHeader>
        <DialogBody>
          <Textarea
            ref={areaRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="输入这一行的歌词…"
            spellCheck={false}
            aria-label="本行歌词文本"
            className="min-h-[132px]"
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                apply();
              }
            }}
          />
        </DialogBody>
        <DialogFooter>
          <span className="mr-auto text-[12px] text-faint">Ctrl+Enter 应用 · 留空则保留一个空白字块</span>
          <Button variant="secondary" onClick={actions.closeDialog}>
            取消
          </Button>
          <Button variant="primary" onClick={apply}>
            应用
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
