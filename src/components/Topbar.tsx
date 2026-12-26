import { AudioLines, CircleHelp, FileText, Languages, Music2, Redo2, Undo2 } from "lucide-react";
import { useApp } from "@/store";
import { allWords } from "@/lib/format";
import { actions } from "@/app/controller";
import { useLocale, useT } from "@/lib/useT";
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
  const t = useT();
  const locale = useLocale();

  const lineCount = project.lines.length;
  const wordCount = allWords(project).filter((w) => String(w.text || "").trim()).length;

  return (
    <header
      id="topbar"
      className="flex h-16 flex-none items-center gap-4 border-b border-border bg-bg-elev px-4"
    >
      <div className="flex flex-none items-center gap-2.5">
        <div
          aria-hidden="true"
          className="grid size-8 flex-none place-items-center rounded-md bg-accent text-on-accent"
        >
          <AudioLines className="size-[18px]" aria-hidden="true" />
        </div>
        <h1 className="brand-name sr-only m-0 text-[16px] font-semibold tracking-[0.01em] text-text-strong lg:not-sr-only">
          LyricMora
        </h1>
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-center lg:max-w-[400px]">
        <input
          id="project-title"
          className="-ml-1 h-6 w-full rounded-[4px] border border-transparent bg-transparent px-1 text-[15.5px] font-semibold text-text outline-none transition-colors hover:bg-white/5 focus:border-accent-border focus:bg-panel"
          type="text"
          placeholder={t("Untitled project")}
          spellCheck={false}
          autoComplete="off"
          aria-label={t("Project name")}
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
            {audioReady ? audioName || t("Audio loaded") : t("No audio loaded")}
          </span>
          <span className="opacity-60" aria-hidden="true">
            ·
          </span>
          <span id="project-count" className="flex-none tabular-nums">
            <NumberTicker value={lineCount} /> {t("lines")} · <NumberTicker value={wordCount} /> {t("words")}
          </span>
        </div>
      </div>

      <div className="topbar-actions ml-auto flex flex-none items-center justify-end gap-1 sm:gap-2">
        <div
          className="top-action-group flex h-9 items-center gap-0.5 rounded-md border border-border bg-panel p-0.5"
          role="group"
          aria-label={t("Load")}
        >
          <Tip label={t("Load audio, or drop a file anywhere")}>
            <Button
              id="btn-load-audio"
              variant="ghost"
              size="sm"
              className="icon-control h-7 px-2"
              aria-label={t("Audio")}
              onClick={actions.pickAudio}
            >
              <Music2 aria-hidden="true" />
              <span className="hidden sm:inline">{t("Audio")}</span>
            </Button>
          </Tip>
          <Tip label={t("Load lyrics: LRC / ELRC / SRT / VTT / TTML / JSON / TXT")}>
            <Button
              id="btn-load-lyrics"
              variant="ghost"
              size="sm"
              className="icon-control h-7 px-2"
              aria-label={t("Lyrics")}
              onClick={actions.pickLyrics}
            >
              <FileText aria-hidden="true" />
              <span className="hidden sm:inline">{t("Lyrics")}</span>
            </Button>
          </Tip>
        </div>

        <div className="top-action-group subtle hidden items-center gap-0 sm:flex" role="group" aria-label={t("History")}>
          <Tip label={t("Undo (Ctrl+Z)")}>
            <Button
              id="btn-undo"
              variant="ghost"
              size="icon-sm"
              className="icon-control"
              aria-label={t("Undo")}
              aria-keyshortcuts="Control+Z"
              disabled={!canUndo}
              onClick={actions.undo}
            >
              <Undo2 aria-hidden="true" />
            </Button>
          </Tip>
          <Tip label={t("Redo (Ctrl+Y)")}>
            <Button
              id="btn-redo"
              variant="ghost"
              size="icon-sm"
              className="icon-control"
              aria-label={t("Redo")}
              aria-keyshortcuts="Control+Y"
              disabled={!canRedo}
              onClick={actions.redo}
            >
              <Redo2 aria-hidden="true" />
            </Button>
          </Tip>
        </div>

        <ExportMenu
          onExport={actions.doExport}
          onClear={actions.requestClear}
          disabled={false}
        />

        <Tip label={t("Switch interface language")}>
          <Button
            id="btn-locale"
            variant="secondary"
            size="sm"
            className="icon-control h-9 gap-1.5 px-2.5"
            aria-label={`${t("Switch interface language")} · ${locale === "zh" ? "EN" : "中文"}`}
            onClick={() => actions.setLocale(locale === "zh" ? "en" : "zh")}
          >
            <Languages aria-hidden="true" />
            <span className="hidden text-[12.5px] font-medium sm:inline">{locale === "zh" ? "EN" : "中文"}</span>
          </Button>
        </Tip>

        <Tip label={t("Keyboard shortcuts & help")}>
          <Button
            id="btn-help"
            variant="secondary"
            size="icon"
            className={cn("icon-control size-9")}
            aria-label={t("Keyboard shortcuts & help")}
            onClick={actions.openHelp}
          >
            <CircleHelp aria-hidden="true" />
          </Button>
        </Tip>
      </div>
    </header>
  );
}
