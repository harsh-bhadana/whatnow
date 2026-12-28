"use client";

import { useTheme } from "next-themes";
import { useState, useEffect, useRef } from "react";
import { Moon, Sun, Check } from "lucide-react";

export function ThemeCustomizer() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
    return () => {
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
    };
  }, []);

  const handleThemeChange = (newTheme: string) => {
    if (newTheme !== theme) {
      document.documentElement.classList.add("theme-transition");
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = setTimeout(() => {
        document.documentElement.classList.remove("theme-transition");
      }, 500);
      setTheme(newTheme);
    }
  };

  if (!mounted) return null;

  return (
    <div className="w-full">
      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-medium text-[var(--color-m3-on-surface-variant)] tracking-wide">
          Appearance
        </h3>
        <div className="flex w-full bg-[var(--color-m3-surface-container-high)] rounded-full p-1 h-12">
          <button
            onClick={() => handleThemeChange("light")}
            aria-pressed={theme === "light"}
            className={`flex-1 flex items-center justify-center gap-2 transition-all rounded-full ${
              theme === "light"
                ? "bg-[var(--color-m3-secondary-container)] text-[var(--color-m3-on-secondary-container)] shadow-sm"
                : "bg-transparent text-[var(--color-m3-on-surface-variant)] hover:text-[var(--color-m3-on-surface)]"
            }`}
          >
            {theme === "light" ? <Check className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            <span className="font-medium text-sm">Light</span>
          </button>
          <button
            onClick={() => handleThemeChange("dark")}
            aria-pressed={theme === "dark"}
            className={`flex-1 flex items-center justify-center gap-2 transition-all rounded-full ${
              theme === "dark"
                ? "bg-[var(--color-m3-secondary-container)] text-[var(--color-m3-on-secondary-container)] shadow-sm"
                : "bg-transparent text-[var(--color-m3-on-surface-variant)] hover:text-[var(--color-m3-on-surface)]"
            }`}
          >
            {theme === "dark" ? <Check className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            <span className="font-medium text-sm">Dark</span>
          </button>
        </div>
      </div>
    </div>
  );
}
