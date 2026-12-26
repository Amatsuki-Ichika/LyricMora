/// <reference types="vite/client" />

interface LyricMoraDesktopBridge {
  isDesktop: boolean;
  platform: string;
  menu(action: string): void;
  setLocale(locale: "en" | "zh"): void;
}

interface LyricMoraI18nBridge {
  t(key: string, vars?: Record<string, string | number>): string;
  getLocale(): "en" | "zh";
}

interface Window {
  lyricmoraDesktop?: LyricMoraDesktopBridge;
  LyricMoraI18n?: LyricMoraI18nBridge;
}
