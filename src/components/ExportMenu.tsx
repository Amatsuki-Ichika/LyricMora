import { useCallback, useEffect, useRef, useState } from "react";
import {
  autoUpdate,
  flip,
  FloatingPortal,
  offset,
  shift,
  size,
  useFloating
} from "@floating-ui/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ChevronDown, Download } from "lucide-react";
import { Button } from "./ui/button";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/useT";

interface ExportMenuProps {
  onExport: (format: string) => void;
  onClear: () => void;
  disabled?: boolean;
}

const GROUPS: Array<{
  label: string;
  items: Array<{ format: string; label: string; ext?: string }>;
}> = [
  {
    label: "Per-word formats",
    items: [
      { format: "elrc", label: "Enhanced LRC", ext: ".lrc" },
      { format: "ttml", label: "TTML (per-word)", ext: ".ttml" },
      { format: "json", label: "Project JSON", ext: ".json" }
    ]
  },
  {
    label: "Line-level formats",
    items: [
      { format: "lrc", label: "LRC", ext: ".lrc" },
      { format: "srt", label: "SRT subtitles", ext: ".srt" },
      { format: "vtt", label: "WebVTT", ext: ".vtt" },
      { format: "txt", label: "Plain text", ext: ".txt" }
    ]
  }
];

/**
 * Export dropdown positioned by Floating UI (offset + flip + shift + size)
 * so it always stays inside the viewport; enter/exit motion is origin-aware.
 */
export function ExportMenu({ onExport, onClear, disabled }: ExportMenuProps) {
  const [open, setOpen] = useState(false);
  const [instant, setInstant] = useState(false);
  const [pendingFocus, setPendingFocus] = useState<"first" | "last" | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const t = useT();

  const { refs, floatingStyles, placement } = useFloating({
    open,
    onOpenChange: setOpen,
    placement: "bottom-end",
    strategy: "fixed",
    middleware: [
      offset(8),
      flip({ padding: 8, fallbackPlacements: ["bottom-end", "top-end", "bottom-start", "top-start"] }),
      shift({ padding: 8 }),
      size({
        padding: 8,
        apply({ availableHeight, availableWidth, elements }) {
          elements.floating.style.maxHeight = `${Math.max(140, Math.floor(availableHeight))}px`;
          elements.floating.style.maxWidth = `${Math.max(180, Math.min(320, Math.floor(availableWidth)))}px`;
        }
      })
    ],
    whileElementsMounted: autoUpdate
  });

  const focusItem = useCallback((which: "first" | "last" | number) => {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') || []
    );
    if (!items.length) return;
    const target =
      typeof which === "number"
        ? items[(which + items.length) % items.length]
        : which === "first"
          ? items[0]
          : items[items.length - 1];
    target?.focus({ preventScroll: true });
  }, []);

  const openMenu = useCallback((keyboard: boolean, focus: "first" | "last" | null) => {
    setInstant(keyboard);
    setPendingFocus(focus);
    setOpen(true);
  }, []);

  const closeMenu = useCallback((returnFocus: boolean) => {
    setOpen(false);
    setPendingFocus(null);
    if (returnFocus) {
      requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }));
    }
  }, []);

  useEffect(() => {
    if (!open || !pendingFocus) return;
    const id = requestAnimationFrame(() => {
      focusItem(pendingFocus);
      setPendingFocus(null);
    });
    return () => cancelAnimationFrame(id);
  }, [open, pendingFocus, focusItem]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (menuRef.current?.contains(target)) return;
      if (triggerRef.current?.contains(target)) return;
      closeMenu(false);
    };
    const onScroll = (e: Event) => {
      const target = e.target as Node | null;
      if (target && menuRef.current?.contains(target)) return;
      closeMenu(false);
    };
    const onResize = () => closeMenu(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeMenu(true);
      } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && document.activeElement === triggerRef.current) {
        e.preventDefault();
        e.stopPropagation();
        focusItem(e.key === "ArrowDown" ? "first" : "last");
      } else if (e.key === "Tab") {
        closeMenu(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open, closeMenu, focusItem]);

  const originX = placement.endsWith("end") ? "right" : placement.endsWith("start") ? "left" : "center";
  const originY = placement.startsWith("top") ? "bottom" : "top";

  const handleMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') || []
    );
    const idx = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      e.stopPropagation();
      items[(idx + 1) % items.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      e.stopPropagation();
      items[(idx - 1 + items.length) % items.length]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      e.stopPropagation();
      items[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      e.stopPropagation();
      items[items.length - 1]?.focus();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closeMenu(true);
    } else if (e.key === "Tab") {
      closeMenu(false);
    }
  };

  const run = (fn: () => void) => {
    fn();
    closeMenu(true);
  };

  return (
    <>
      <Button
        ref={(node) => {
          triggerRef.current = node;
          refs.setReference(node);
        }}
        id="btn-export"
        variant="primary"
        aria-label={t("Export")}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls="export-menu"
        disabled={disabled}
        onClick={(e) => {
          if (open) closeMenu(false);
          else {
            const keyboard = e.detail === 0;
            openMenu(keyboard, keyboard ? "first" : null);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            e.stopPropagation();
            openMenu(true, e.key === "ArrowUp" ? "last" : "first");
          }
        }}
      >
        <Download aria-hidden="true" />
        <span className="hidden sm:inline">{t("Export")}</span>
        <ChevronDown
          aria-hidden="true"
          className={cn("size-3 transition-transform duration-150 ease-out", open && "rotate-180")}
        />
      </Button>
      <FloatingPortal>
        <AnimatePresence>
          {open ? (
            <div
              key="export-menu-positioner"
              ref={refs.setFloating}
              style={floatingStyles}
              className="z-[140]"
            >
              <motion.div
                ref={menuRef}
                id="export-menu"
                role="menu"
                aria-label={t("Export format")}
                data-instant={instant ? "true" : "false"}
                data-state="open"
                onKeyDown={handleMenuKeyDown}
                style={{ transformOrigin: `${originX} ${originY}`, maxHeight: "inherit", maxWidth: "inherit" }}
                initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: placement.startsWith("top") ? 4 : -4 }}
                animate={reduce ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: placement.startsWith("top") ? 2 : -2 }}
                transition={
                  instant || reduce
                    ? { duration: reduce && !instant ? 0.12 : 0 }
                    : { duration: 0.18, ease: [0.23, 1, 0.32, 1] }
                }
                className="flex min-w-[216px] flex-col overflow-y-auto rounded-lg border border-border-strong bg-panel-2 p-1.5 shadow-float"
              >
                {GROUPS.map((group) => (
                  <div key={group.label} role="presentation">
                    <div
                      role="presentation"
                      className="px-2.5 pb-1 pt-2 text-[11.5px] font-medium tracking-[0.02em] text-faint first:pt-1"
                    >
                      {t(group.label)}
                    </div>
                    {group.items.map((item) => (
                      <button
                        key={item.format}
                        type="button"
                        role="menuitem"
                        data-format={item.format}
                        className="flex h-8 w-full items-center justify-between gap-4 rounded-sm px-2.5 text-left text-[13px] text-text-soft outline-none hover:bg-white/5 hover:text-text-strong focus-visible:bg-white/10 focus-visible:text-text-strong focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/55"
                        onClick={() => run(() => onExport(item.format))}
                      >
                        <span>{t(item.label)}</span>
                        {item.ext ? <span className="font-mono text-[11.5px] text-faint">{item.ext}</span> : null}
                      </button>
                    ))}
                  </div>
                ))}
                <div role="separator" className="my-1.5 h-px bg-border" />
                <button
                  id="btn-clear"
                  type="button"
                  role="menuitem"
                  className="flex h-8 w-full items-center rounded-sm px-2.5 text-left text-[13px] text-danger outline-none hover:bg-danger-soft focus-visible:bg-danger-soft focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-danger/45"
                  onClick={() => run(onClear)}
                >
                  {t("Clear project")}
                </button>
              </motion.div>
            </div>
          ) : null}
        </AnimatePresence>
      </FloatingPortal>
    </>
  );
}
