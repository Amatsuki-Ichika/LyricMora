import { AudioLines, CircleHelp, FileText, Music2, Sparkles } from "lucide-react";
import { useApp } from "@/store";
import { actions } from "@/app/controller";
import { useT } from "@/lib/useT";
import { Button } from "./ui/button";
import { BlurFade } from "./magicui/blur-fade";
import { BorderBeam } from "./magicui/border-beam";

export interface EmptyStateViewProps {
  onLoadAudio: () => void;
  onLoadLyrics: () => void;
  onDemo: () => void;
  onHelp: () => void;
}

export function EmptyStateView({ onLoadAudio, onLoadLyrics, onDemo, onHelp }: EmptyStateViewProps) {
  const t = useT();
  return (
    <div id="empty-state" className="pointer-events-none absolute inset-0 z-10 grid place-items-center p-4 sm:p-6">
      <BlurFade className="pointer-events-auto w-full max-w-[600px]">
        <div className="relative overflow-hidden rounded-xl border border-border-strong bg-panel p-5 [box-shadow:var(--shadow-float)] sm:p-6">
          <BorderBeam size={90} duration={10} colorFrom="var(--text-soft)" colorTo="var(--border)" />
          <div className="relative">
            <div className="empty-head flex items-start gap-4">
              <div className="empty-icon grid size-10 flex-none place-items-center rounded-lg border border-accent-border bg-accent-soft text-accent">
                <AudioLines className="size-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="m-0 mb-1.5 text-[20px] font-semibold leading-snug text-text-strong [text-wrap:balance] sm:text-[21px]">
                  {t("Put your lyrics on one continuous timeline")}
                </h2>
                <p className="m-0 max-w-[46ch] text-[13px] leading-relaxed text-muted">
                  {t("Load audio and lyrics, drag each word's edges to fine-tune timing, snap neighbors, and click any line to audition. Everything stays in your browser.")}
                </p>
              </div>
            </div>

            <div
              className="empty-formats mt-5 flex flex-wrap gap-2 text-[12px] text-faint"
              aria-label={t("Supported formats")}
            >
              <span className="rounded-full border border-border bg-bg/60 px-3 py-1">{t("Audio: MP3 / WAV / OGG / FLAC / M4A")}</span>
              <span className="rounded-full border border-border bg-bg/60 px-3 py-1">
                {t("Lyrics: LRC / SRT / VTT / TTML / JSON / TXT")}
              </span>
            </div>

            <div className="empty-actions mt-5 flex flex-wrap items-center justify-start gap-2">
              <Button id="empty-load-audio" variant="primary" size="lg" onClick={onLoadAudio}>
                <Music2 aria-hidden="true" />
                {t("Load audio")}
              </Button>
              <Button id="empty-load-lyrics" variant="secondary" size="lg" onClick={onLoadLyrics}>
                <FileText aria-hidden="true" />
                {t("Load lyrics")}
              </Button>
              <Button id="empty-demo" variant="ghost" size="lg" onClick={onDemo}>
                <Sparkles aria-hidden="true" />
                {t("Load demo")}
              </Button>
            </div>

            <button
              id="empty-help"
              type="button"
              className="link-btn mt-4 inline-flex items-center gap-1.5 rounded-sm px-0.5 py-1 text-[12.5px] font-medium text-accent underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-accent/50"
              onClick={onHelp}
            >
              <CircleHelp className="size-3.5" aria-hidden="true" />
              {t("View keyboard shortcuts & help")}
            </button>
          </div>
        </div>
      </BlurFade>
    </div>
  );
}

export function EmptyState() {
  const project = useApp((s) => s.project);
  const audioReady = useApp((s) => s.audioReady);
  if (project.lines.length > 0 || audioReady) return null;
  return (
    <EmptyStateView
      onLoadAudio={actions.pickAudio}
      onLoadLyrics={actions.pickLyrics}
      onDemo={actions.loadDemo}
      onHelp={actions.openHelp}
    />
  );
}
