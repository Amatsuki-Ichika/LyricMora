import { useEffect, useMemo, useRef, useState } from "react";
import {
  AudioWaveform,
  Grid3x3,
  Languages,
  ListMusic,
  Minus,
  Plus,
  Sparkles,
  TriangleAlert
} from "lucide-react";
import { useApp } from "@/store";
import { actions, reviewWords } from "@/app/controller";
import { useT } from "@/lib/useT";
import { Button } from "./ui/button";
import { Toggle } from "./ui/toggle";
import { Tip } from "./ui/tooltip";
import { Slider } from "./ui/slider";
import { Input } from "./ui/input";
import { cn } from "@/lib/utils";

function BpmInput() {
  const bpm = useApp((s) => s.bpm);
  const t = useT();
  const [draft, setDraft] = useState(bpm > 0 ? bpm.toFixed(1) : "");
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setDraft(bpm > 0 ? bpm.toFixed(1) : "");
  }, [bpm]);
  const commit = () => {
    const raw = draft.trim();
    actions.setBpmValue(raw === "" ? 0 : Number(raw));
  };
  return (
    <label
      className="ml-0.5 hidden h-6 items-center gap-1 border-l border-border pl-2 md:flex"
      title={t("BPM (editable)")}
    >
      <Input
        id="bpm-input"
        type="number"
        min={40}
        max={240}
        step={0.1}
        placeholder="BPM"
        aria-label="BPM"
        className="h-6 w-[54px] border-0 bg-transparent px-1 text-right font-mono text-[12.5px] tabular-nums [appearance:textfield] focus-visible:ring-0 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onFocus={() => {
          focused.current = true;
        }}
        onBlur={() => {
          focused.current = false;
          commit();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            (e.target as HTMLInputElement).blur();
          }
        }}
      />
      <span className="text-[11.5px] text-faint">BPM</span>
    </label>
  );
}

export function TimelineToolbar() {
  const project = useApp((s) => s.project);
  const romaji = useApp((s) => s.romaji);
  const showLyrics = useApp((s) => s.showLyrics);
  const showGrid = useApp((s) => s.showGrid);
  const bpm = useApp((s) => s.bpm);
  const detecting = useApp((s) => s.detecting);
  const audioReady = useApp((s) => s.audioReady);
  const hqReady = useApp((s) => s.hqReady);
  const zoom = useApp((s) => s.zoom);
  const t = useT();

  const reviewCount = useMemo(() => reviewWords(project).length, [project]);

  return (
    <div
      id="timeline-toolbar"
      className="flex h-[52px] flex-none items-center gap-1 overflow-x-auto border-b border-border bg-toolbar px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:gap-2 sm:px-4"
    >
      <Button
        id="btn-add-line"
        variant="secondary"
        size="sm"
        className="icon-control h-8 flex-none gap-1.5 px-2 sm:h-9 sm:px-2.5"
        aria-label={t("Add line")}
        aria-keyshortcuts="N"
        onClick={actions.addLineAtPlayhead}
      >
        <Plus aria-hidden="true" />
        <span className="hidden min-[900px]:inline">{t("Add line")}</span>
      </Button>
      <span className="toolbar-hint hidden whitespace-nowrap text-[13px] text-faint min-[1760px]:inline">
        {t("Drag boundaries to link neighbors · Hold Alt to break snapping")}
      </span>
      <span className="flex-1" />

      <div
        className="tool-cluster flex h-8 flex-none items-center gap-0.5 rounded-md border border-border bg-panel p-0.5 sm:h-9"
        role="group"
        aria-label={t("Lyric display")}
      >
        <Tip label={t("Show / hide romaji (kanji readings are ambiguous and hidden by default)")}>
          <Toggle
            id="btn-romaji"
            size="sm"
            className="icon-control h-7 gap-1.5 px-2"
            pressed={romaji}
            onPressedChange={actions.toggleRomaji}
            aria-label={t("Romaji")}
          >
            <Languages aria-hidden="true" />
            <span className="hidden min-[900px]:inline">{t("Romaji")}</span>
          </Toggle>
        </Tip>
        <Tip label={showLyrics ? t("Hide current-line preview (three lines)") : t("Show current-line preview (three lines)")}>
          <Toggle
            id="btn-lyrics"
            size="icon-sm"
            className="icon-control"
            pressed={showLyrics}
            onPressedChange={actions.toggleLyrics}
            aria-label={showLyrics ? t("Hide lyric preview") : t("Show lyric preview")}
          >
            <ListMusic aria-hidden="true" />
          </Toggle>
        </Tip>
      </div>

      <div
        className="tool-cluster correction-cluster flex h-8 flex-none items-center gap-0.5 rounded-md border border-border bg-panel p-0.5 sm:h-9"
        role="group"
        aria-label={t("Smart correction")}
      >
        <Tip
          label={
            hqReady
              ? t("Correct word timing (local high-accuracy engine connected)")
              : t("Correct word timing (local high-accuracy service not connected)")
          }
        >
          <Button
            id="btn-correct"
            variant="ghost"
            size="sm"
            aria-label={t("Correct")}
            className={cn(
              "correct-btn h-7 gap-1.5 bg-accent-soft px-2 text-accent hover:bg-accent/15 hover:text-accent",
              hqReady ? "hq-online" : "hq-offline"
            )}
            onClick={() => actions.openCorrection("all")}
          >
            <Sparkles aria-hidden="true" />
            <span className="hidden min-[900px]:inline">{t("Correct")}</span>
            <i
              id="hq-dot"
              aria-hidden="true"
              className={cn("size-1.5 flex-none rounded-full", hqReady ? "bg-success" : "bg-faint")}
            />
          </Button>
        </Tip>
        {reviewCount > 0 ? (
          <Tip label={t("Jump to next flagged word ({count} total)", { count: reviewCount })}>
            <Button
              id="btn-review"
              variant="ghost"
              size="sm"
              aria-label={t("Flagged")}
              className="h-7 gap-1.5 bg-amber-soft px-2 text-amber hover:bg-amber/15 hover:text-amber"
              onClick={actions.reviewNext}
            >
              <TriangleAlert aria-hidden="true" className="size-3.5" />
              <span className="hidden min-[900px]:inline">{t("Flagged")}</span>
              <b id="review-count" className="font-mono text-[12px] font-semibold">
                {reviewCount}
              </b>
            </Button>
          </Tip>
        ) : null}
      </div>

      <div
        className="tool-cluster rhythm-cluster flex h-8 flex-none items-center gap-0.5 rounded-md border border-border bg-panel p-0.5 sm:h-9"
        role="group"
        aria-label={t("Beat & grid")}
      >
        <Tip label={t("Detect tempo and build grid")}>
          <Button
            id="btn-detect"
            variant="ghost"
            size="sm"
            className="icon-control h-7 px-2"
            aria-label={t("Detect")}
            disabled={!audioReady || detecting}
            onClick={() => actions.detectBeats(true)}
          >
            <AudioWaveform aria-hidden="true" />
            <span className="hidden min-[900px]:inline">{t("Detect")}</span>
          </Button>
        </Tip>
        <BpmInput />
        <Tip label={bpm > 0 ? (showGrid ? t("Hide beat grid") : t("Show beat grid")) : t("Detect beats or enter BPM first")}>
          <Toggle
            id="btn-grid"
            size="icon-sm"
            pressed={showGrid && bpm > 0}
            disabled={!(bpm > 0)}
            onPressedChange={actions.toggleGrid}
            aria-label={showGrid ? t("Hide beat grid") : t("Show beat grid")}
          >
            <Grid3x3 aria-hidden="true" />
          </Toggle>
        </Tip>
      </div>

      <div
        className="zoom-wrap hidden h-auto flex-none items-center gap-0.5 px-1 md:flex"
        title={t("Timeline zoom (Ctrl + wheel)")}
      >
        <span className="zoom-caption hidden text-[12px] text-faint min-[1080px]:inline">{t("Zoom")}</span>
        <Tip label={t("Zoom out timeline")}>
          <Button
            id="btn-zoom-out"
            variant="ghost"
            size="icon-xs"
            className="icon-control"
            aria-label={t("Zoom out timeline")}
            onClick={() => actions.zoomStep(0.8)}
          >
            <Minus aria-hidden="true" />
          </Button>
        </Tip>
        <Slider
          id="zoom"
          value={Math.round(zoom)}
          min={30}
          max={420}
          step={1}
          onValueChange={(v) => actions.setZoom(v)}
          aria-label={t("Timeline zoom")}
          className="w-[72px] xl:w-[110px]"
        />
        <Tip label={t("Zoom in timeline")}>
          <Button
            id="btn-zoom-in"
            variant="ghost"
            size="icon-xs"
            className="icon-control"
            aria-label={t("Zoom in timeline")}
            onClick={() => actions.zoomStep(1.25)}
          >
            <Plus aria-hidden="true" />
          </Button>
        </Tip>
        <span id="zoom-label" className="w-8 text-right font-mono text-[12px] tabular-nums text-muted">
          {Math.round(zoom)}
        </span>
      </div>
    </div>
  );
}
