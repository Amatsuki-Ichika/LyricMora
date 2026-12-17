import { useEffect } from "react";
import { AnimatePresence } from "motion/react";
import { useApp } from "@/store";
import { actions } from "@/app/controller";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Topbar } from "@/components/Topbar";
import { TimelineToolbar } from "@/components/TimelineToolbar";
import { LyricsHud } from "@/components/LyricsHud";
import { TimelineStage } from "@/components/TimelineStage";
import { Inspector } from "@/components/Inspector";
import { Player } from "@/components/Player";
import { DropOverlay } from "@/components/DropOverlay";
import { AppToaster } from "@/components/AppToaster";
import { HelpDialog } from "@/components/dialogs/HelpDialog";
import { CorrectionDialog } from "@/components/dialogs/CorrectionDialog";
import { PreviewDialog } from "@/components/dialogs/PreviewDialog";
import { LineEditorDialog } from "@/components/dialogs/LineEditorDialog";
import { ClearConfirmDialog } from "@/components/dialogs/ClearConfirmDialog";

export default function App() {
  const project = useApp((s) => s.project);
  const selection = useApp((s) => s.selection);
  const audioName = useApp((s) => s.audioName);

  useEffect(() => {
    actions.init();
  }, []);

  useEffect(() => {
    const t =
      project.title || (audioName ? audioName.replace(/\.[^.]+$/, "") : "") || "逐字歌词工作台";
    document.title = "LyricFlow · " + t;
  }, [project.title, audioName]);

  const hasInspector =
    !!selection.lineId || !!selection.wordId
      ? project.lines.some((l) => l.id === selection.lineId || l.words.some((w) => w.id === selection.wordId))
      : false;

  return (
    <TooltipProvider delayDuration={380} skipDelayDuration={450} disableHoverableContent>
      <a
        className="skip-link"
        href="#timeline"
        onClick={(e) => {
          e.preventDefault();
          const target = document.getElementById("timeline");
          if (!target) return;
          target.focus({ preventScroll: true });
          target.scrollIntoView({ block: "nearest" });
          try {
            history.replaceState(null, "", "#timeline");
          } catch {
            /* file:// in some browsers may disallow history updates */
          }
        }}
      >
        跳到时间轴
      </a>

      <Topbar />

      <main className="flex min-h-0 flex-1">
        <section id="stage" className="flex min-h-0 min-w-0 flex-1 flex-col">
          <TimelineToolbar />
          <LyricsHud />
          <TimelineStage />
        </section>
        <AnimatePresence initial={false}>
          {hasInspector ? <Inspector key="inspector" /> : null}
        </AnimatePresence>
      </main>

      <Player />

      <input
        type="file"
        id="audio-input"
        accept="audio/*,video/mp4,.mp3,.wav,.ogg,.oga,.m4a,.aac,.flac,.opus,.webm,.aif,.aiff,.mp4"
        hidden
        onChange={(e) => actions.onAudioInputChange(e as unknown as { target: HTMLInputElement })}
      />
      <input
        type="file"
        id="lyrics-input"
        accept=".lrc,.elrc,.srt,.vtt,.ttml,.xml,.json,.txt"
        hidden
        onChange={(e) => actions.onLyricsInputChange(e as unknown as { target: HTMLInputElement })}
      />

      <HelpDialog />
      <CorrectionDialog />
      <PreviewDialog />
      <LineEditorDialog />
      <ClearConfirmDialog />
      <DropOverlay />
      <AppToaster />
    </TooltipProvider>
  );
}
