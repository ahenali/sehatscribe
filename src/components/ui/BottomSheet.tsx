"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";

export function BottomSheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/40 backdrop-blur-[2px] animate-fade-in"
      />
      <div className="relative w-full max-w-[430px] bg-white dark:bg-[#1B2A25] rounded-t-[24px] px-5 pt-3 pb-7 shadow-[0_-12px_40px_rgba(0,0,0,0.18)] border-t border-black/[0.05] dark:border-white/[0.12] animate-slide-up max-h-[85dvh] overflow-y-auto transition-colors duration-300">
        <div className="w-10 h-1 rounded-full bg-[#D1DDD9] dark:bg-[#2A4741] mx-auto mb-3.5" />
        {title && (
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-[16px] font-bold tracking-tight text-[#12312B] dark:text-[#F3F8F5]">
              {title}
            </h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="w-8 h-8 rounded-full bg-[#F0F5F3] dark:bg-[#263832] hover:bg-[#E2ECE9] dark:hover:bg-[#364F46] flex items-center justify-center text-[#52736D] dark:text-[#8DE0CF] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
