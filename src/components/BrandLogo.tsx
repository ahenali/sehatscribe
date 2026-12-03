import Image from "next/image";

// The wordmark is live text (not the baked SVG) so it uses the app's display
// font and follows light/dark mode without swapping image files.
export function BrandLogo({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <Image
        src="/brand/sehatscribe-mark.svg"
        width={32}
        height={32}
        alt="SehatScribe"
        priority
        className="shrink-0"
      />
    );
  }

  return (
    <div className="flex shrink-0 select-none items-center gap-2.5">
      <Image
        src="/brand/sehatscribe-mark.svg"
        width={30}
        height={30}
        alt=""
        priority
        className="shrink-0"
      />
      <span className="font-display text-[20px] font-semibold tracking-[-0.025em] text-ink">
        SehatScribe
      </span>
    </div>
  );
}
