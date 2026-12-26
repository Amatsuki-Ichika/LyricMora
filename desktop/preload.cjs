/*
 * Minimal, sandboxed preload bridge for the desktop shell.
 * Only exposes a whitelisted menu-action channel to the page.
 */
"use strict";

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("lyricmoraDesktop", {
  isDesktop: true,
  platform: process.platform,
  menu(action) {
    if (typeof action === "string") ipcRenderer.send("desktop:menu", action);
  },
  setLocale(locale) {
    if (locale === "en" || locale === "zh") ipcRenderer.send("desktop:locale", locale);
  }
});
