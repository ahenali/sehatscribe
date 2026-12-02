"use client";

import Image from "next/image";
import { useTheme } from "@/context/ThemeContext";

export function BrandLogo({ compact = false }: { compact?: boolean }) {
  const { theme } = useTheme();

  if (compact) {
    return (
      <Image
        src="/brand/sehatscribe-mark.svg"
        width={32}
        height={32}
        alt="SehatScribe"
        loading="eager"
        className="shrink-0 rounded-[10px] shadow-xs"
      />
    );
  }

  return (
    <div className="select-none">
      <Image
        src={`/brand/sehatscribe-logo-${theme}.svg`}
        width={180}
        height={36}
        alt="SehatScribe"
        loading="eager"
        className="shrink-0"
      />
    </div>
  );
}
