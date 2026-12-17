import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AudioWaveform,
  Grid3x3,
  Languages,
  ListMusic,
  Minus,
  Plus,
  ScanLine,
  Sparkles,
  TriangleAlert
} from "lucide-react";
import { useApp } from "@/store";
import { actions, reviewWords } from "@/app/controller";
import { Button } from "./ui/button";
import { Toggle } from "./ui/toggle";
import { Tip } from "./ui/tooltip";
import { Slider } from "./ui/slider";
import { Input } from "./ui/input";
import { cn } from "@/lib/utils";

function BpmInput() {
  const bpm = useApp((s) => s.bpm);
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
      title="BPM（可手动修正）"
    >
      <Input
        id="bpm-input"
        type="number"
        min={40}
        max={240}
        step={0.1}
        placeholder="BPM"
        aria-label="BPM"
        className="h-6 w-[54px] border-0 bg-transparent px-1 text-right font-mono text-[12.5px] [appearance:textfield] focus-visible:ring-0 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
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
  const spectrum = useApp((s) => s.spectrum);
  const showPlayhead = useApp((s) => s.showPlayhead);
  const showGrid = useApp((s) => s.showGrid);
  const bpm = useApp((s) => s.bpm);
  const detecting = useApp((s) => s.detecting);
  const audioReady = useApp((s) => s.audioReady);
  const hqReady = useApp((s) => s.hqReady);
  const zoom = useApp((s) => s.zoom);

  const reviewCount = useMemo(() => reviewWords(project).length, [project]);

  return (
    <div
      id="timeline-toolbar"
      className="flex h-[52px] flex-none items-center gap-1 overflow-x-auto border-b border-border bg-toolbar px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:gap-2.5 sm:px-3.5"
    >
      <Button
        id="btn-add-line"
        variant="secondary"
        size="sm"
        className="icon-control h-8 flex-none gap-1.5 px-2 sm:h-9 sm:px-2.5"
        aria-label="新增行"
        aria-keyshortcuts="N"
        onClick={actions.addLineAtPlayhead}
      >
        <Plus aria-hidden="true" />
        <span className="hidden min-[1520px]:inline">新增行</span>
      </Button>
      <span className="toolbar-hint hidden whitespace-nowrap text-[13px] text-faint min-[1760px]:inline">
        拖动边界联动相邻字 · Alt 断开磁吸
      </span>
      <span className="flex-1" />

      <div
        className="tool-cluster flex h-8 flex-none items-center gap-0.5 rounded-md border border-border bg-panel p-0.5 sm:h-9"
        role="group"
        aria-label="歌词显示"
      >
        <Tip label="显示 / 隐藏罗马音（含汉字的词读音不唯一，默认不显示）">
          <Toggle
            id="btn-romaji"
            size="sm"
            className="icon-control h-7 gap-1.5 px-2"
            pressed={romaji}
            onPressedChange={actions.toggleRomaji}
            aria-label="罗马音"
          >
            <Languages aria-hidden="true" />
            <span className="hidden min-[1520px]:inline">罗马音</span>
          </Toggle>
        </Tip>
        <Tip label={showLyrics ? "隐藏当前字歌词预览（三行）" : "显示当前字歌词预览（三行）"}>
          <Toggle
            id="btn-lyrics"
            size="icon-sm"
            className="icon-control"
            pressed={showLyrics}
            onPressedChange={actions.toggleLyrics}
            aria-label={showLyrics ? "隐藏歌词预览" : "显示歌词预览"}
          >
            <ListMusic aria-hidden="true" />
          </Toggle>
        </Tip>
      </div>

      <div
        className="tool-cluster correction-cluster flex h-8 flex-none items-center gap-0.5 rounded-md border border-border bg-panel p-0.5 sm:h-9"
        role="group"
        aria-label="智能修正"
      >
        <Tip
          label={
            hqReady
              ? "智能修正逐字时间（本地高精度引擎已连接）"
              : "智能修正逐字时间（未连接本地引擎，可使用浏览器快速版）"
          }
        >
          <Button
            id="btn-correct"
            variant="ghost"
            size="sm"
            aria-label="修正"
            className={cn(
              "correct-btn h-7 gap-1.5 bg-accent-soft px-2 text-accent hover:bg-accent/15 hover:text-accent",
              hqReady ? "hq-online" : "hq-offline"
            )}
            onClick={() => actions.openCorrection("all")}
          >
            <Sparkles aria-hidden="true" />
            <span className="hidden min-[1520px]:inline">修正</span>
            <i
              id="hq-dot"
              aria-hidden="true"
              className={cn("size-1.5 flex-none rounded-full", hqReady ? "bg-success" : "bg-faint")}
            />
          </Button>
        </Tip>
        {reviewCount > 0 ? (
          <Tip label={"跳到下一个待确认的字（共 " + reviewCount + " 个）"}>
            <Button
              id="btn-review"
              variant="ghost"
              size="sm"
              aria-label="待确认"
              className="h-7 gap-1.5 bg-amber-soft px-2 text-amber hover:bg-amber/15 hover:text-amber"
              onClick={actions.reviewNext}
            >
              <TriangleAlert aria-hidden="true" className="size-3.5" />
              <span className="hidden min-[1520px]:inline">待确认</span>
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
        aria-label="节拍与网格"
      >
        <Tip label="智能识别节拍并生成网格">
          <Button
            id="btn-detect"
            variant="ghost"
            size="sm"
            className="icon-control h-7 px-2"
            aria-label="识拍"
            disabled={!audioReady || detecting}
            onClick={() => actions.detectBeats(true)}
          >
            <AudioWaveform aria-hidden="true" />
            <span className="hidden min-[1520px]:inline">识拍</span>
          </Button>
        </Tip>
        <BpmInput />
        <Tip label={bpm > 0 ? (showGrid ? "隐藏节拍网格" : "显示节拍网格") : "先识拍或输入 BPM"}>
          <Toggle
            id="btn-grid"
            size="icon-sm"
            pressed={showGrid && bpm > 0}
            disabled={!(bpm > 0)}
            onPressedChange={actions.toggleGrid}
            aria-label={showGrid ? "隐藏节拍网格" : "显示节拍网格"}
          >
            <Grid3x3 aria-hidden="true" />
          </Toggle>
        </Tip>
      </div>

      <div
        className="zoom-wrap hidden h-auto flex-none items-center gap-0.5 px-1 lg:flex"
        title="时间轴缩放 (Ctrl + 滚轮)"
      >
        <span className="zoom-caption hidden text-[12px] text-faint min-[1520px]:inline">缩放</span>
        <Tip label="缩小时间轴">
          <Button
            id="btn-zoom-out"
            variant="ghost"
            size="icon-xs"
            className="icon-control"
            aria-label="缩小时间轴"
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
          aria-label="时间轴缩放"
          className="w-[96px] xl:w-[110px]"
        />
        <Tip label="放大时间轴">
          <Button
            id="btn-zoom-in"
            variant="ghost"
            size="icon-xs"
            className="icon-control"
            aria-label="放大时间轴"
            onClick={() => actions.zoomStep(1.25)}
          >
            <Plus aria-hidden="true" />
          </Button>
        </Tip>
        <span id="zoom-label" className="w-8 text-right font-mono text-[12px] tabular-nums text-muted">
          {Math.round(zoom)}
        </span>
      </div>

      <div
        className="tool-cluster flex h-8 flex-none items-center gap-0.5 rounded-md border border-border bg-panel p-0.5 sm:h-9"
        role="group"
        aria-label="背景与播放头"
      >
        <Tip label={spectrum ? "关闭频谱背景" : "开启频谱背景"}>
          <Toggle
            id="btn-spectrum"
            size="icon-sm"
            pressed={spectrum}
            onPressedChange={actions.toggleSpectrum}
            aria-label={spectrum ? "关闭频谱背景" : "开启频谱背景"}
          >
            <Activity aria-hidden="true" />
          </Toggle>
        </Tip>
        <Tip label={showPlayhead ? "隐藏大播放头" : "显示大播放头"}>
          <Toggle
            id="btn-playhead"
            size="icon-sm"
            pressed={showPlayhead}
            onPressedChange={actions.togglePlayhead}
            aria-label={showPlayhead ? "隐藏大播放头" : "显示大播放头"}
            aria-keyshortcuts="P"
          >
            <ScanLine aria-hidden="true" />
          </Toggle>
        </Tip>
      </div>
    </div>
  );
}
