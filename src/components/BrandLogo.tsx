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
    <div className="select-none shrink-0">
      <Image
        src={`/brand/sehatscribe-logo-${theme}.svg`}
        width={170}
        height={34}
        alt="SehatScribe"
        loading="eager"
        className="w-[136px] min-[390px]:w-[154px] h-auto shrink-0"
      />
    </div>
  );
}
