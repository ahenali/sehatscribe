"use client";

import React, { useEffect, useId } from "react";
import { createPortal } from "react-dom";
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
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? titleId : undefined}
    >
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/45 backdrop-blur-[2px] animate-fade-in"
      />
      <div className="relative w-full max-w-[430px] bg-white dark:bg-[#1B2A25] rounded-t-[24px] px-5 pt-3 pb-[calc(1.75rem+env(safe-area-inset-bottom))] shadow-[0_-12px_40px_rgba(0,0,0,0.22)] border-t border-black/[0.05] dark:border-white/[0.12] animate-slide-up max-h-[85dvh] overflow-y-auto transition-colors duration-300">
        <div className="w-10 h-1 rounded-full bg-[#D1DDD9] dark:bg-[#2A4741] mx-auto mb-3.5" />
        {title && (
          <div className="flex items-center justify-between gap-2 mb-4">
            <h3
              id={titleId}
              className="text-[16px] font-bold tracking-tight text-[#12312B] dark:text-[#F3F8F5] truncate"
            >
              {title}
            </h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="w-10 h-10 -mr-1.5 rounded-full bg-[#F0F5F3] dark:bg-[#263832] hover:bg-[#E2ECE9] dark:hover:bg-[#364F46] flex items-center justify-center text-[#52736D] dark:text-[#8DE0CF] transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        {children}
      </div>
    </div>,
    document.body
  );
}
