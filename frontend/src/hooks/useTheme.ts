"use client";

import { useEffect, useState } from "react";
import { ThemeMode } from "@/types";

const KEY = "cc-theme";
const EVENT = "cc-theme-change";
const normalize = (v: string | null): ThemeMode => v === "light" ? "light" : "dark";

function apply(theme: ThemeMode) {
  document.documentElement.setAttribute("data-theme", theme);
  window.dispatchEvent(new Event(EVENT));
}

export function useTheme() {
  const [theme, setTheme] = useState<ThemeMode>("dark");

  useEffect(() => {
    const sync = () => setTheme(normalize(document.documentElement.getAttribute("data-theme")));
    const storage = (e: StorageEvent) => {
      if (e.key === KEY || e.key === null) apply(normalize(e.newValue));
    };
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", storage);
    try {
      const saved = localStorage.getItem(KEY);
      if (saved !== null) apply(normalize(saved));
    } catch { /* blocked storage: preserve the current document theme */ }
    sync();
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", storage);
    };
  }, []);

  const toggle = () => {
    const next: ThemeMode = normalize(document.documentElement.getAttribute("data-theme")) === "dark" ? "light" : "dark";
    try { localStorage.setItem(KEY, next); } catch { /* theme remains usable for this session */ }
    apply(next);
  };

  return { theme, toggle };
}
