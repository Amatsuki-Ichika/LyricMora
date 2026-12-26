import { useApp } from "@/store";
import { actions } from "@/app/controller";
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

const COLUMNS: Array<{ title: string; rows: Array<[string, string]> }> = [
  {
    title: "Playback",
    rows: [
      ["Play / Pause", "Space"],
      ["Stop", "X"],
      ["Loop current line", "L"],
      ["Mute", "M"],
      ["Volume", "Ctrl + ↑ / ↓"],
      ["Word metronome", "Bottom metronome button"],
      ["Metronome volume", "Independent of music"],
      ["Seek", "← / → (Shift ±5s)"],
      ["Lyric preview / Romaji", "Toolbar"]
    ]
  },
  {
    title: "Editing",
    rows: [
      ["Add line", "N"],
      ["Split selected word", "W"],
      ["Delete word / line", "Delete"],
      ["Nudge selected word", "Alt + ← / →"],
      ["Lock / unlock current word", "K"],
      ["Undo / redo", "Ctrl + Z / Y"],
      ["Edit text", "Enter"],
      ["Boundary snapping", "On by default"],
      ["Break snapping", "Alt + drag edge"],
      ["Disable snapping", "Shift + drag"],
      ["Reorder words", "Inspector drag handle"]
    ]
  },
  {
    title: "Timeline",
    rows: [
      ["Drag word edges", "Linked to neighbors"],
      ["Drag word middle", "Move whole word"],
      ["Double-click word", "Edit word text"],
      ["Click line marker", "Play from that line"],
      ["Double-click line marker", "Edit whole line"],
      ["Smart-correct whole song", "Toolbar “Correct”"],
      ["Smart-correct this line", "Inspector"],
      ["High-accuracy CTC + multilingual", "Local service"],
      ["Correction preview", "Tick rows, then apply"],
      ["Repeat expansion", "Tick detected repeats"],
      ["Flagged words", "Amber dashed border + toolbar badge"],
      ["Separate / snap", "Inspector buttons"],
      ["Beat detection / BPM", "Toolbar"],
      ["Beat grid", "Toolbar"],
      ["Zoom", "Ctrl + wheel"]
    ]
  },
  {
    title: "Formats",
    rows: [
      ["Audio", "MP3 / WAV / OGG / FLAC / M4A"],
      ["Per-word lyrics", "ELRC / TTML / JSON"],
      ["Line-level lyrics", "LRC / SRT / VTT / TXT"],
      ["Export", "Top bar “Export”"],
      ["Autosave", "Local browser"],
      ["Gaps", "Space between words is ghost timing"]
    ]
  }
];

export function HelpDialog() {
  const open = useApp((s) => s.dialog?.type === "help");
  const t = useT();
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) actions.closeDialog();
      }}
    >
      <DialogContent
        className="modal modal-wide help-modal"
        aria-describedby="help-desc"
        onCloseAutoFocus={(e) => actions.restoreDialogFocus(e)}
      >
        <DialogHeader>
          <div>
            <DialogTitle>{t("Keyboard shortcuts")}</DialogTitle>
            <DialogDescription id="help-desc">{t("LyricMora · continuous-timeline per-word lyric workbench")}</DialogDescription>
          </div>
        </DialogHeader>
        <DialogBody>
          <div className="help-grid grid grid-cols-1 gap-x-7 gap-y-5 sm:grid-cols-2">
            {COLUMNS.map((col) => (
              <section key={col.title} aria-label={t(col.title)}>
                <h3 className="m-0 mb-2 text-[13.5px] font-semibold text-text-strong">{t(col.title)}</h3>
                <div className="space-y-0.5">
                  {col.rows.map(([label, key]) => (
                    <div
                      key={label}
                      className="flex items-center justify-between gap-3 border-b border-border/60 py-1.5 text-[12.5px] last:border-b-0"
                    >
                      <span className="text-text-soft">{t(label)}</span>
                      <kbd className="whitespace-nowrap rounded border border-border bg-panel-2 px-1.5 py-0.5 font-mono text-[11.5px] text-text-soft">
                        {t(key)}
                      </kbd>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
          <p className="m-0 mt-5 text-[12.5px] leading-relaxed text-muted">
            {t("While playing, the three-line lyric preview appears below the toolbar: previous / current / next line. The current line is centered and lights up word by word; the preview occupies its own flow area and never covers the timeline, transport or player. Toolbar “Romaji” transliterates kana; words containing kanji have ambiguous readings and are hidden by default — write 「漢字(かんじ)」 for explicit readings. Toolbar “Detect” analyzes the first 120 s of audio to estimate BPM; the grid draws one line per beat and every 4 beats, and BPM can be edited manually. “Correct” uses the local high-accuracy engine: start the desktop app or the local service first to separate vocals and align word by word; repeated phrases or repeated single tokens are listed separately in the preview with their expansions. Correction results open in a per-line preview to tick before applying; locked and manually edited words always stay as anchors, and low-confidence words are flagged. The metronome button at the bottom clicks at the start of every word (or English word) with an independent volume. Drag the handle in the inspector's “Word order” list to reorder words; timing slots are reassigned in the new order.")}
          </p>
        </DialogBody>
        <DialogFooter>
          <span className="mr-auto text-[12px] text-faint">
            {t("Everything runs locally; the high-accuracy mode only talks to the local service on 127.0.0.1, never the internet.")}
          </span>
          <Button variant="primary" size="md" onClick={actions.closeDialog}>
            {t("Got it")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
