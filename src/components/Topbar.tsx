import { AudioLines, CircleHelp, FileText, Music2, Redo2, Undo2 } from "lucide-react";
import { useApp } from "@/store";
import { allWords } from "@/lib/format";
import { actions } from "@/app/controller";
import { Button } from "./ui/button";
import { Tip } from "./ui/tooltip";
import { NumberTicker } from "./magicui/number-ticker";
import { ExportMenu } from "./ExportMenu";
import { cn } from "@/lib/utils";

export function Topbar() {
  const project = useApp((s) => s.project);
  const audioName = useApp((s) => s.audioName);
  const audioReady = useApp((s) => s.audioReady);
  const canUndo = useApp((s) => s.canUndo);
  const canRedo = useApp((s) => s.canRedo);

  const lineCount = project.lines.length;
  const wordCount = allWords(project).filter((w) => String(w.text || "").trim()).length;

  return (
    <header
      id="topbar"
      className="flex h-16 flex-none items-center gap-3 border-b border-border bg-bg-elev px-3 sm:gap-4 sm:px-4"
    >
      <div className="flex flex-none items-center gap-2.5">
        <div
          aria-hidden="true"
          className="grid size-8 place-items-center rounded-md border border-accent-border bg-accent-soft text-accent"
        >
          <AudioLines className="size-[18px]" strokeWidth={2.2} />
        </div>
        <h1 className="brand-name sr-only m-0 text-[16px] font-semibold tracking-[0.01em] text-text-strong lg:not-sr-only">
          LyricFlow
        </h1>
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-center lg:max-w-[400px]">
        <input
          id="project-title"
          className="-ml-1 h-6 w-full rounded-[4px] border border-transparent bg-transparent px-1 text-[15.5px] font-semibold text-text outline-none transition-colors hover:bg-white/5 focus:border-accent-border focus:bg-panel"
          type="text"
          placeholder="未命名工程"
          spellCheck={false}
          autoComplete="off"
          aria-label="工程名称"
          value={project.title}
          onChange={(e) => actions.setProjectTitle(e.target.value)}
          onBlur={(e) => actions.setProjectTitle(e.target.value, true)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              (e.target as HTMLInputElement).blur();
            }
          }}
        />
        <div className="mt-0.5 hidden items-center gap-1.5 whitespace-nowrap text-[12.5px] text-faint sm:flex">
          <span id="project-audio" className="truncate">
            {audioReady ? audioName || "已载入音频" : "未载入音频"}
          </span>
          <span className="opacity-60" aria-hidden="true">
            ·
          </span>
          <span id="project-count" className="flex-none">
            <NumberTicker value={lineCount} /> 行 · <NumberTicker value={wordCount} /> 字
          </span>
        </div>
      </div>

      <div className="topbar-actions flex flex-none items-center gap-1 sm:gap-2">
        <div
          className="top-action-group flex h-9 items-center gap-0.5 rounded-md border border-border bg-panel p-0.5"
          role="group"
          aria-label="载入"
        >
          <Tip label="载入音频，或直接拖入文件">
            <Button
              id="btn-load-audio"
              variant="ghost"
              size="sm"
              className="icon-control h-7 px-2"
              aria-label="音频"
              onClick={actions.pickAudio}
            >
              <Music2 aria-hidden="true" />
              <span className="hidden lg:inline">音频</span>
            </Button>
          </Tip>
          <Tip label="载入歌词：LRC / ELRC / SRT / VTT / TTML / JSON / TXT">
            <Button
              id="btn-load-lyrics"
              variant="ghost"
              size="sm"
              className="icon-control h-7 px-2"
              aria-label="歌词"
              onClick={actions.pickLyrics}
            >
              <FileText aria-hidden="true" />
              <span className="hidden lg:inline">歌词</span>
            </Button>
          </Tip>
        </div>

        <div className="top-action-group subtle hidden items-center gap-0 sm:flex" role="group" aria-label="历史">
          <Tip label="撤销 (Ctrl+Z)">
            <Button
              id="btn-undo"
              variant="ghost"
              size="icon-sm"
              className="icon-control"
              aria-label="撤销"
              aria-keyshortcuts="Control+Z"
              disabled={!canUndo}
              onClick={actions.undo}
            >
              <Undo2 aria-hidden="true" />
            </Button>
          </Tip>
          <Tip label="重做 (Ctrl+Y)">
            <Button
              id="btn-redo"
              variant="ghost"
              size="icon-sm"
              className="icon-control"
              aria-label="重做"
              aria-keyshortcuts="Control+Y"
              disabled={!canRedo}
              onClick={actions.redo}
            >
              <Redo2 aria-hidden="true" />
            </Button>
          </Tip>
        </div>

        <span className="flex-1" />

        <ExportMenu
          onExport={actions.doExport}
          onClear={actions.requestClear}
          disabled={false}
        />

        <Tip label="快捷键与帮助">
          <Button
            id="btn-help"
            variant="secondary"
            size="icon"
            className={cn("icon-control size-9")}
            aria-label="快捷键与帮助"
            onClick={actions.openHelp}
          >
            <CircleHelp aria-hidden="true" />
          </Button>
        </Tip>
      </div>
    </header>
  );
}
