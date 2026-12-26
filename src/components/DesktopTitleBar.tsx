import { useEffect, useRef, useState } from "react";
import { AudioLines } from "lucide-react";
import { useLocale, useT } from "@/lib/useT";

type MenuId = "file" | "view" | "help";

interface MenuItem {
  id: string;
  label: string;
  shortcut?: string;
  dividerBefore?: boolean;
}

const MENU_GROUPS: Array<{ id: MenuId; label: string; items: MenuItem[] }> = [
  {
    id: "file",
    label: "File",
    items: [
      { id: "load-audio", label: "Load audio…", shortcut: "Ctrl+O" },
      { id: "load-lyrics", label: "Load lyrics…", shortcut: "Ctrl+Shift+O" },
      { id: "quit", label: "Quit", dividerBefore: true }
    ]
  },
  {
    id: "view",
    label: "View",
    items: [
      { id: "reload", label: "Reload" },
      { id: "zoom-reset", label: "Actual size", dividerBefore: true },
      { id: "zoom-in", label: "Zoom in interface", shortcut: "Ctrl+=" },
      { id: "zoom-out", label: "Zoom out interface", shortcut: "Ctrl+-" },
      { id: "fullscreen", label: "Toggle fullscreen", shortcut: "F11", dividerBefore: true }
    ]
  },
  {
    id: "help",
    label: "Help",
    items: [
      { id: "help", label: "Keyboard shortcuts & operations", shortcut: "F1" },
      { id: "open-data-dir", label: "Open data directory", dividerBefore: true },
      { id: "open-hq-log", label: "View local service log" },
      { id: "about", label: "About LyricMora", dividerBefore: true }
    ]
  }
];

/** Dark integrated title bar shown only when running inside the Electron shell. */
export function DesktopTitleBar() {
  const bridge = typeof window !== "undefined" ? window.lyricmoraDesktop : undefined;
  const t = useT();
  const locale = useLocale();
  const [openMenu, setOpenMenu] = useState<MenuId | null>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!bridge || typeof bridge.setLocale !== "function") return;
    bridge.setLocale(locale);
  }, [bridge, locale]);

  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) setOpenMenu(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenu(null);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openMenu]);

  if (!bridge) return null;

  const run = (id: string) => {
    setOpenMenu(null);
    bridge.menu(id);
  };

  return (
    <div
      ref={barRef}
      id="desktop-titlebar"
      className="desktop-titlebar"
      style={{ paddingLeft: bridge.platform === "darwin" ? 78 : 8 }}
    >
      <span className="desktop-titlebar-logo" aria-hidden="true">
        <AudioLines className="size-[12px]" />
      </span>
      <nav className="desktop-menubar" aria-label={t("Application menu")}>
        {MENU_GROUPS.map((group) => (
          <div key={group.id} className="desktop-menu-wrap">
            <button
              type="button"
              className="desktop-menu-btn"
              aria-haspopup="menu"
              aria-expanded={openMenu === group.id}
              onClick={() => setOpenMenu((cur) => (cur === group.id ? null : group.id))}
              onMouseEnter={() => {
                if (openMenu && openMenu !== group.id) setOpenMenu(group.id);
              }}
            >
              {t(group.label)}
            </button>
            {openMenu === group.id ? (
              <div className="desktop-menu-popup" role="menu" aria-label={t("{name} menu", { name: t(group.label) })}>
                {group.items.map((item) => (
                  <div key={item.id}>
                    {item.dividerBefore ? <div className="desktop-menu-sep" role="separator" /> : null}
                    <button
                      type="button"
                      role="menuitem"
                      className="desktop-menu-item"
                      onClick={() => run(item.id)}
                    >
                      <span>{t(item.label)}</span>
                      {item.shortcut ? <span className="desktop-menu-shortcut">{item.shortcut}</span> : null}
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ))}
      </nav>
    </div>
  );
}
