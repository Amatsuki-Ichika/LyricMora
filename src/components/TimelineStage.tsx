import { useEffect } from "react";
import { actions } from "@/app/controller";
import { EmptyState } from "./EmptyState";

export function TimelineStage() {
  useEffect(() => {
    actions.mountTimeline();
  }, []);

  return (
    <div
      id="timeline"
      role="region"
      aria-label="歌词时间轴"
      tabIndex={-1}
      className="relative min-h-0 flex-1 overflow-hidden border-b border-border bg-bg"
    >
      <canvas id="fx-canvas" aria-hidden="true" />
      <canvas id="bg-canvas" aria-hidden="true" />

      <div id="scroller">
        <div id="content">
          <div id="markers" />
          <div id="guides" />
          <div id="lane" />
          <div id="line-progress" aria-hidden="true" />
        </div>
      </div>

      <div id="playhead" aria-hidden="true">
        <span className="ph-cap" />
      </div>
      <div id="scanline" aria-hidden="true" />

      <EmptyState />
    </div>
  );
}
