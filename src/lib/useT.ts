import { useCallback } from "react";
import { useApp } from "@/store";
import { translate, type Locale } from "./i18n";

/** React hook: re-renders when the interface language changes. */
export function useT(): (key: string, vars?: Record<string, string | number>) => string {
  const locale = useApp((s) => s.locale);
  return useCallback((key: string, vars?: Record<string, string | number>) => translate(locale, key, vars), [locale]);
}

export function useLocale(): Locale {
  return useApp((s) => s.locale);
}
