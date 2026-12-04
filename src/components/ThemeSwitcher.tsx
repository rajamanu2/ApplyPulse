"use client";

import React, { useEffect, useState } from "react";
import { Palette } from "lucide-react";

const THEMES = [
  { id: "obsidian-gold", label: "Obsidian Gold", dot: "#f59e0b" },
  { id: "arctic-pearl", label: "Arctic Pearl", dot: "#4f46e5" },
  { id: "emerald-studio", label: "Emerald Studio", dot: "#10b981" },
] as const;

export function ThemeSwitcher() {
  const [theme, setTheme] = useState<string>("obsidian-gold");

  useEffect(() => {
    let saved = "obsidian-gold";
    try {
      const stored = window.localStorage.getItem("applypulse_theme");
      if (stored && THEMES.some((t) => t.id === stored)) {
        saved = stored;
      }
    } catch {
      // Ignore storage errors in restricted browsing contexts
    }
    setTheme(saved);
    document.documentElement.setAttribute("data-theme", saved);
  }, []);

  function cycleTheme(nextId: string) {
    setTheme(nextId);
    document.documentElement.setAttribute("data-theme", nextId);
    try {
      window.localStorage.setItem("applypulse_theme", nextId);
    } catch {
      // Ignore storage errors in restricted browsing contexts
    }
  }

  return (
    <div
      className="d-inline-flex align-items-center gap-1 rounded-pill px-2 py-1 border border-secondary border-opacity-25"
      style={{ background: "rgba(255,255,255,0.06)" }}
      title="Switch Color Palette"
    >
      <Palette className="w-3.5 h-3.5 text-warning me-0.5 shrink-0" />
      {THEMES.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => cycleTheme(t.id)}
          title={t.label}
          aria-label={t.label}
          aria-pressed={theme === t.id}
          className="border-0 rounded-circle p-0 cursor-pointer"
          style={{
            width: 14,
            height: 14,
            background: t.dot,
            outline: theme === t.id ? "2px solid #ffffff" : "none",
            outlineOffset: 1.5,
            opacity: theme === t.id ? 1 : 0.55,
            transition: "transform 150ms ease, opacity 150ms ease",
          }}
        />
      ))}
    </div>
  );
}
