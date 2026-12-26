import { useEffect, useRef, useState } from "react";
import { useApp } from "@/store";
import { actions } from "@/app/controller";
import { lineNumber, lineText } from "@/lib/format";
import { useT } from "@/lib/useT";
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
  const t = useT();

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
            <DialogTitle>{t("Edit line {n}", { n: line ? lineNumber(project, line) : "?" })}</DialogTitle>
            <DialogDescription id="line-editor-desc">
              {t("Separate each word with a space; existing timings are kept when possible")}
            </DialogDescription>
          </div>
        </DialogHeader>
        <DialogBody>
          <Textarea
            ref={areaRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t("Enter the lyrics for this line…")}
            spellCheck={false}
            aria-label={t("Line lyric text")}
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
          <span className="mr-auto text-[12px] text-faint">{t("Ctrl+Enter to apply · leave empty to keep one blank block")}</span>
          <Button variant="secondary" onClick={actions.closeDialog}>
            {t("Cancel")}
          </Button>
          <Button variant="primary" onClick={apply}>
            {t("Apply")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
