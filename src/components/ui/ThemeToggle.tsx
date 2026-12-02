"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/context/ThemeContext";

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-pressed={isDark}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className="grid size-11 shrink-0 place-items-center rounded-full border border-black/[0.07] dark:border-white/[0.12] bg-white dark:bg-[#263832] text-[#0B7A6F] dark:text-[#8DE0CF] shadow-sm transition-[background-color,border-color,color,transform] duration-300 ease-out hover:bg-[#F0F5F3] dark:hover:bg-[#364F46] active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7A6F]/40 motion-reduce:transition-none cursor-pointer"
    >
      <span className="relative grid size-5 place-items-center" aria-hidden="true">
        <Sun
          className={`absolute size-[18px] transition-[transform,opacity] duration-300 ease-out motion-reduce:transition-none ${
            isDark ? "rotate-90 scale-50 opacity-0" : "rotate-0 scale-100 opacity-100"
          }`}
        />
        <Moon
          className={`absolute size-[18px] transition-[transform,opacity] duration-300 ease-out motion-reduce:transition-none ${
            isDark ? "rotate-0 scale-100 opacity-100" : "-rotate-90 scale-50 opacity-0"
          }`}
        />
      </span>
    </button>
  );
}
