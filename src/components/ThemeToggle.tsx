"use client";

import { useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme, type ThemePreference } from "@/components/ThemeProvider";

const LABELS: Record<ThemePreference, string> = {
  system: "Theme: System (click for Light)",
  light: "Theme: Light (click for Dark)",
  dark: "Theme: Dark (click for System)",
};

const subscribe = () => () => {};

export function ThemeToggle({ className = "" }: { className?: string }) {
  const { theme, resolvedTheme, cycleTheme } = useTheme();
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );

  const label = mounted ? LABELS[theme] : "Toggle theme";

  return (
    <button
      type="button"
      onClick={cycleTheme}
      title={label}
      aria-label={label}
      className={`inline-flex items-center justify-center rounded-xl transition-all active:scale-95 ${className}`}
    >
      {!mounted ? (
        <Sun className="w-4 h-4 opacity-70" />
      ) : theme === "system" ? (
        <Monitor className="w-4 h-4" />
      ) : resolvedTheme === "dark" ? (
        <Moon className="w-4 h-4" />
      ) : (
        <Sun className="w-4 h-4" />
      )}
    </button>
  );
}
