import { useLayoutEffect, useRef, useState } from "react";
import {
  Metronome,
  Pause,
  Play,
  Repeat2,
  Square,
  Volume2,
  VolumeX
} from "lucide-react";
import { getState, subscribe, useApp } from "@/store";
import { actions } from "@/app/controller";
import { clamp, extent, formatClock } from "@/lib/format";
import { useT } from "@/lib/useT";
import { Button } from "./ui/button";
import { Toggle } from "./ui/toggle";
import { Slider } from "./ui/slider";
import { Tip } from "./ui/tooltip";
import { cn } from "@/lib/utils";

function PlaybackProgress({ duration }: { duration: number }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const playheadRef = useRef(getState().playhead);
  const draggingRef = useRef(false);
  const [dragging, setDragging] = useState(false);
  const t = useT();
  const initial = getState().playhead;
  const ratio = duration > 0 ? clamp(initial / duration, 0, 1) : 0;

  // Playhead ticks update the bar, knob and ARIA values directly; no React render per frame.
  useLayoutEffect(() => {
    const apply = () => {
      const playhead = getState().playhead;
      playheadRef.current = playhead;
      const r = duration > 0 ? clamp(playhead / duration, 0, 1) : 0;
      if (fillRef.current) fillRef.current.style.transform = `scaleX(${r.toFixed(4)})`;
      if (knobRef.current) knobRef.current.style.transform = `translate(-50%, -50%) translateX(${(r * 100).toFixed(3)}cqw)`;
      const root = rootRef.current;
      if (root) {
        root.setAttribute("aria-valuenow", String(Math.round(r * 100)));
        root.setAttribute("aria-valuetext", formatClock(playhead) + " / " + formatClock(duration));
      }
    };
    apply();
    return subscribe(apply);
  }, [duration]);

  const seekFromPointer = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const r = clamp((clientX - rect.left) / rect.width, 0, 1);
    actions.seekTo(r * Math.max(0, duration));
  };

  return (
    <div
      ref={rootRef}
      id="progress"
      role="slider"
      tabIndex={0}
      aria-label={t("Playback progress")}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(ratio * 100)}
      aria-valuetext={formatClock(initial) + " / " + formatClock(duration)}
      title={t("Drag to seek, or use Left / Right arrow keys")}
      data-dragging={dragging ? "true" : "false"}
      className="group relative flex h-7 min-w-[60px] flex-1 cursor-pointer touch-none items-center outline-none focus-visible:ring-2 focus-visible:ring-accent/50 focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        draggingRef.current = true;
        setDragging(true);
        e.currentTarget.setPointerCapture(e.pointerId);
        seekFromPointer(e.clientX);
        (e.currentTarget as HTMLElement).focus({ preventScroll: true });
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current) return;
        e.preventDefault();
        seekFromPointer(e.clientX);
      }}
      onPointerUp={(e) => {
        if (!draggingRef.current) return;
        draggingRef.current = false;
        setDragging(false);
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          /* noop */
        }
      }}
      onPointerCancel={() => {
        draggingRef.current = false;
        setDragging(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          e.stopPropagation();
          const d = (e.key === "ArrowRight" ? 1 : -1) * (e.shiftKey ? 5 : 1);
          actions.seekTo(playheadRef.current + d);
        } else if (e.key === "Home") {
          e.preventDefault();
          e.stopPropagation();
          actions.seekTo(0);
        } else if (e.key === "End") {
          e.preventDefault();
          e.stopPropagation();
          actions.seekTo(duration);
        }
      }}
    >
      <div ref={trackRef} className="relative h-[5px] w-full overflow-visible rounded-full bg-range-track [container-type:inline-size]">
        <div
          ref={fillRef}
          className="absolute inset-y-0 left-0 w-full origin-left rounded-full bg-accent"
          style={{ transform: `scaleX(${ratio.toFixed(4)})` }}
        />
        <div
          ref={knobRef}
          className={cn(
            "absolute left-0 top-1/2 size-[11px] rounded-full border-2 border-accent bg-text-strong",
            dragging && "ring-2 ring-accent/35"
          )}
          style={{ transform: `translate(-50%, -50%) translateX(${(ratio * 100).toFixed(3)}cqw)` }}
        />
      </div>
    </div>
  );
}

function TimeReadout({ duration }: { duration: number }) {
  const currentRef = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const apply = () => {
      if (currentRef.current) currentRef.current.textContent = formatClock(getState().playhead);
    };
    apply();
    return subscribe(apply);
  }, []);
  return (
    <div className="time-readout hidden flex-none items-center gap-1.5 font-mono text-[13.5px] tabular-nums sm:flex">
      <span ref={currentRef} id="time-current" className="text-text-strong">
        {formatClock(getState().playhead)}
      </span>
      <span className="text-faint" aria-hidden="true">
        /
      </span>
      <span id="time-total" className="text-[12.5px] text-muted">
        {duration > 0 ? formatClock(duration) : "00:00.00"}
      </span>
    </div>
  );
}

export function Player() {
  const playing = useApp((s) => s.playing);
  const audioReady = useApp((s) => s.audioReady);
  const audioDuration = useApp((s) => s.audioDuration);
  const project = useApp((s) => s.project);
  const loopLine = useApp((s) => s.loopLine);
  const volume = useApp((s) => s.volume);
  const muted = useApp((s) => s.muted);
  const metronome = useApp((s) => s.metronome);
  const metronomeVolume = useApp((s) => s.metronomeVolume);
  const t = useT();

  const duration = audioReady ? audioDuration : extent(project);
  const mutedVisual = muted || volume <= 0.001;

  return (
    <footer
      id="player"
      className="flex h-[62px] flex-none items-center gap-2 border-t border-border bg-bg-elev px-3 sm:gap-3 sm:px-4 md:h-[68px]"
    >
      <div className="transport flex flex-none items-center gap-1">
        <Tip label={playing ? t("Pause (Space)") : t("Play (Space)")}>
          <Button
            id="btn-play"
            variant="primary"
            size="play"
            className="icon-control"
            aria-label={playing ? t("Pause") : t("Play")}
            aria-keyshortcuts="Space"
            onClick={actions.togglePlayback}
          >
            {playing ? (
              <Pause className="size-[18px] fill-current stroke-none" aria-hidden="true" />
            ) : (
              <Play className="size-[18px] translate-x-[1px] fill-current stroke-none" aria-hidden="true" />
            )}
          </Button>
        </Tip>
        <Tip label={t("Stop (X)")}>
          <Button
            id="btn-stop"
            variant="ghost"
            size="icon-sm"
            className="icon-control"
            aria-label={t("Stop")}
            aria-keyshortcuts="X"
            onClick={actions.stopPlayback}
          >
            <Square className="size-[14px] fill-current stroke-none" aria-hidden="true" />
          </Button>
        </Tip>
        <Tip label={loopLine ? t("Turn off loop current line (L)") : t("Loop current line (L)")}>
          <Toggle
            id="btn-loop-line"
            size="icon-sm"
            className="icon-control"
            pressed={loopLine}
            onPressedChange={actions.toggleLoopLine}
            aria-label={t("Loop current line")}
            aria-keyshortcuts="L"
          >
            <Repeat2 aria-hidden="true" />
          </Toggle>
        </Tip>
      </div>

      <TimeReadout duration={duration} />

      <PlaybackProgress duration={duration} />

      <div
        className="vol-wrap hidden flex-none items-center gap-1.5 lg:flex"
        title={t("Word-by-word metronome: clicks at each word's start; independent volume")}
      >
        <Tip label={metronome ? t("Turn off word metronome") : t("Turn on word metronome")}>
          <Toggle
            id="btn-metronome"
            size="icon-sm"
            className="icon-control"
            pressed={metronome}
            onPressedChange={actions.toggleMetronome}
            aria-label={t("Word metronome")}
          >
            <Metronome aria-hidden="true" />
          </Toggle>
        </Tip>
        <Slider
          id="metronome-volume"
          value={Math.round(metronomeVolume * 100)}
          min={0}
          max={100}
          step={1}
          onValueChange={(v) => actions.setMetronomeVolume(v / 100)}
          aria-label={t("Metronome volume")}
          className="w-[68px] xl:w-[78px]"
        />
        <span id="metronome-label" className="w-6 text-right font-mono text-[12px] tabular-nums text-muted">
          {Math.round(metronomeVolume * 100)}
        </span>
      </div>

      <div className="vol-wrap hidden flex-none items-center gap-1.5 md:flex" title={t("Volume (Ctrl + ↑ / ↓)")}>
        <Tip label={mutedVisual ? t("Unmute (M)") : t("Mute (M)")}>
          <Toggle
            id="btn-mute"
            size="icon-sm"
            className="icon-control"
            pressed={muted}
            onPressedChange={(pressed) => actions.setMuted(pressed)}
            aria-label={mutedVisual ? t("Unmute") : t("Mute")}
            aria-keyshortcuts="M"
          >
            {mutedVisual ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
          </Toggle>
        </Tip>
        <Slider
          id="volume"
          value={Math.round(volume * 100)}
          min={0}
          max={100}
          step={1}
          onValueChange={(v) => actions.setVolume(v / 100)}
          aria-label={t("Volume")}
          className="w-[78px] xl:w-[96px]"
        />
        <span id="vol-label" className="w-6 text-right font-mono text-[12px] tabular-nums text-muted">
          {Math.round(volume * 100)}
        </span>
      </div>
    </footer>
  );
}
