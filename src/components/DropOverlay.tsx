import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Download } from "lucide-react";
import { useApp } from "@/store";
import { useT } from "@/lib/useT";

export function DropOverlay() {
  const active = useApp((s) => s.dropActive);
  const reduce = useReducedMotion();
  const t = useT();
  return (
    <AnimatePresence>
      {active ? (
        <motion.div
          key="drop-overlay"
          id="drop-overlay"
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[200] grid place-items-center bg-bg/90 p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0.12 : 0.18, ease: "easeOut" }}
        >
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-accent bg-panel px-10 py-8 text-accent shadow-float">
            <Download className="size-7" aria-hidden="true" />
            <strong className="text-[16px] font-semibold text-text-strong">{t("Drop to load")}</strong>
            <span className="text-[12.5px] text-muted">{t("Audio or lyric files")}</span>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
